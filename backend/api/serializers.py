from django.contrib.auth.models import User
from django.db import transaction
from django.utils.translation import gettext_lazy as _
from rest_framework import serializers

from accounts import email_change
from accounts.models import Account
from accounts.permissions import can_approve
from accounts.permissions import can_change_user
from accounts.permissions import can_delete_user
from accounts.permissions import can_reset_security
from accounts.security import second_factors
from accounts.serializers import AccountSerializer
from accounts.serializers import email_taken
from helper.serializers import AddressSerializer
from referee.models import highest_license
from referee.models import linked_licenses
from referee.serializers import RefereeSerializer


class UserSerializer(serializers.ModelSerializer):
    """
    The full profile: the user, their referee profile and their account
    state (see AccountSerializer).
    """

    referee = RefereeSerializer(many=False, read_only=False)
    account = AccountSerializer(required=False)
    permissions = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "first_name",
            "last_name",
            "username",
            "email",
            "password",
            "referee",
            "permissions",
            "is_staff",
            "account",
        ]
        extra_kwargs = {
            "password": {"write_only": True},
            "is_staff": {"read_only": True},
        }

    def _own_profile(self) -> bool:
        request = self.context.get("request")
        return request is not None and request.user == self.instance

    def validate_email(self, email):
        if email and email_taken(email, exclude=self.instance):
            raise serializers.ValidationError(
                _("This e-mail address is already in use.")
            )
        if not email and self._own_profile() and self.instance.email:
            raise serializers.ValidationError(
                _("You cannot remove your e-mail address, only replace it.")
            )
        return email

    def _value(self, attrs, field):
        if field in attrs:
            return attrs[field]
        return getattr(self.instance, field, "")

    def _validate_account(self, attrs):
        account = attrs.get("account", {})
        if account.get("onboarded"):
            missing = {
                field: [_("This field is required.")]
                for field in ("first_name", "last_name")
                if not str(self._value(attrs, field)).strip()
            }
            if missing:
                raise serializers.ValidationError(missing)
        notifications = account.get("approval_notifications")
        if notifications not in (
            None,
            Account.Notifications.NEVER,
        ) and not can_approve(self.instance):
            raise serializers.ValidationError(
                {
                    "account": {
                        "approval_notifications": [
                            _("Only those who may approve accounts get these e-mails.")
                        ]
                    }
                }
            )

    def validate(self, attrs):
        self._validate_account(attrs)
        # A referee's address is personal: nothing else may use it.
        address = attrs.get("referee", {}).get("address")
        referee = getattr(self.instance, "referee", None)
        if address is not None and address.is_used(except_referee=referee):
            raise serializers.ValidationError(
                {"referee": {"address": [_("This address is used elsewhere.")]}}
            )
        return attrs

    def get_permissions(self, user) -> list[str]:
        """Model permissions, e.g. "competition.add_event", for the frontend."""
        return sorted(user.get_all_permissions())

    @staticmethod
    def _update_referee(user, referee_data):
        # The referee profile is created with the user (referee.signals).
        referee = user.referee
        for field, value in referee_data.items():
            setattr(referee, field, value)
        referee.save()

    @transaction.atomic
    def create(self, validated_data):
        validated_data.pop("account", None)
        referee_data = validated_data.pop("referee", None)
        user = User.objects.create_user(**validated_data)
        if referee_data:
            self._update_referee(user, referee_data)
        return user

    @transaction.atomic
    def update(self, instance, validated_data):
        referee_data = validated_data.pop("referee", None)
        account_data = validated_data.pop("account", None)
        password = validated_data.pop("password", None)
        if "email" in validated_data and self._own_profile():
            # A confirmed address stays until the new one is confirmed.
            if email_change.request_change(instance, validated_data["email"]):
                validated_data.pop("email")
        for field, value in validated_data.items():
            setattr(instance, field, value)
        if password:
            instance.set_password(password)
        instance.save()
        if referee_data:
            self._update_referee(instance, referee_data)
        if account_data:
            account = instance.account
            for field, value in account_data.items():
                setattr(account, field, value)
            account.save()
        return instance


class ProfileSerializer(serializers.ModelSerializer):
    """
    A user as other users see them. Each piece of personal information (the
    e-mail address, phone number, mobile phone number, date of birth and
    personal address) is null unless the user shares it; the IBAN and
    permissions are never shown. The highest license the user passed an
    exam for is always shown, null without one. `can_change` and
    `can_delete` tell whether the requester may edit or delete the user
    (see ManagedUserSerializer).

    A list of profiles passes the licenses (see linked_licenses) in the
    context and prefetches the passed exams as `passed_exam_list`, so that
    each profile takes no further queries.
    """

    name = serializers.SerializerMethodField()
    email = serializers.SerializerMethodField()
    phone = serializers.SerializerMethodField()
    mobile = serializers.SerializerMethodField()
    dob = serializers.SerializerMethodField()
    address = serializers.SerializerMethodField()
    highest_license = serializers.SerializerMethodField()
    can_change = serializers.SerializerMethodField()
    can_delete = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "first_name",
            "last_name",
            "name",
            "highest_license",
            "email",
            "phone",
            "mobile",
            "dob",
            "address",
            "can_change",
            "can_delete",
        ]
        read_only_fields = fields

    def _requester(self):
        request = self.context.get("request")
        return request.user if request is not None else None

    def get_can_change(self, user) -> bool:
        return can_change_user(self._requester(), user)

    def get_can_delete(self, user) -> bool:
        return can_delete_user(self._requester(), user)

    @staticmethod
    def _referee(user):
        return getattr(user, "referee", None)

    def _shared(self, user, flag):
        """The referee profile if it shares the given flag, else None."""
        referee = self._referee(user)
        if referee is not None and getattr(referee, flag):
            return referee
        return None

    def get_name(self, user) -> str:
        full = " ".join([user.first_name, user.last_name]).strip()
        return full or user.username

    def get_email(self, user) -> str | None:
        return user.email if self._shared(user, "share_email") else None

    def get_phone(self, user) -> str | None:
        referee = self._shared(user, "share_phone")
        return referee.phone if referee else None

    def get_mobile(self, user) -> str | None:
        referee = self._shared(user, "share_mobile")
        return referee.mobile if referee else None

    def get_dob(self, user) -> str | None:
        referee = self._shared(user, "share_dob")
        if referee is None or referee.dob is None:
            return None
        return referee.dob.isoformat()

    def get_address(self, user) -> dict | None:
        referee = self._shared(user, "share_address")
        if referee is None or referee.address is None:
            return None
        return AddressSerializer(referee.address).data

    def get_highest_license(self, user) -> dict | None:
        referee = self._referee(user)
        if referee is None:
            return None
        exams = getattr(referee, "passed_exam_list", None)
        if exams is None:
            exams = referee.passed_exams
        licenses = self.context.get("licenses")
        if licenses is None:
            licenses = linked_licenses()
        highest = highest_license(licenses[exam.license_id] for exam in exams)
        if highest is None:
            return None
        return {"id": highest.pk, "name": highest.name}


class ManagedUserSerializer(serializers.ModelSerializer):
    """
    What those who may change other users edit from the user list: the
    name, username, e-mail address, phone numbers and date of birth, shared
    or not, and the language of their e-mails. The address, IBAN, sharing
    choices, password and permissions stay with the user and the admin.

    Staff members also see which second factors the user set up (security),
    to reset them; for others it is null.
    """

    phone = serializers.CharField(
        source="referee.phone", max_length=25, allow_blank=True, required=False
    )
    mobile = serializers.CharField(
        source="referee.mobile", max_length=25, allow_blank=True, required=False
    )
    dob = serializers.DateField(source="referee.dob", allow_null=True, required=False)
    language = serializers.ChoiceField(
        Account.Language.choices,
        source="account.language",
        allow_blank=True,
        required=False,
    )
    security = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "first_name",
            "last_name",
            "email",
            "phone",
            "mobile",
            "dob",
            "language",
            "security",
        ]
        read_only_fields = ["id"]

    def get_security(self, obj):
        request = self.context.get("request")
        if request is None or not can_reset_security(request.user, obj):
            return None
        return second_factors(obj)

    def validate_email(self, email):
        if email and email_taken(email, exclude=self.instance):
            raise serializers.ValidationError(
                _("This e-mail address is already in use.")
            )
        return email

    @transaction.atomic
    def update(self, instance, validated_data):
        referee_data = validated_data.pop("referee", {})
        account_data = validated_data.pop("account", {})
        for field, value in validated_data.items():
            setattr(instance, field, value)
        instance.save()
        if referee_data:
            UserSerializer._update_referee(instance, referee_data)
        if "language" in account_data:
            instance.account.language = account_data["language"]
            instance.account.save(update_fields=["language"])
        return instance
