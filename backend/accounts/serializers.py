import re

from django.contrib.auth import password_validation
from django.contrib.auth.models import Group
from django.contrib.auth.models import User
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from django.utils.translation import gettext_lazy as _
from rest_framework import serializers

from accounts.models import Account
from accounts.models import request_language
from accounts.models import unconfirmed_registrations
from accounts.permissions import can_approve
from accounts.tokens import check_password_token
from referee.models import Examination
from referee.models import Referee
from referee.permissions import can_examine


def email_taken(email: str, exclude: User | None = None) -> bool:
    users = User.objects.filter(email__iexact=email)
    if exclude is not None:
        users = users.exclude(pk=exclude.pk)
    return users.exists()


class AccountSerializer(serializers.ModelSerializer):
    """
    The account state in the user's full profile: whether the e-mail address
    is confirmed (a changed address starts unconfirmed), whether the user
    completed the onboarding, for staff members how they want to hear about
    accounts awaiting approval, the language of the interface and the
    e-mails, and the theme of the interface. A new address the user changes
    to waits for confirmation (pending_email).
    """

    email_confirmed = serializers.BooleanField(read_only=True)

    class Meta:
        model = Account
        fields = [
            "onboarded",
            "email_confirmed",
            "pending_email",
            "approval_notifications",
            "language",
            "theme",
        ]
        extra_kwargs = {
            "onboarded": {"required": False},
            "approval_notifications": {"required": False},
            "language": {"required": False},
            "theme": {"required": False},
            "pending_email": {"read_only": True},
        }


class RegistrationSerializer(serializers.ModelSerializer):
    """
    A new user: inactive until a staff member approves them. The password is
    entered twice.

    Registrations whose address is not confirmed do not hold on to their
    username or address: registering again replaces them. So someone who
    lost the link, or whose address a bot registered, can register at once.
    """

    email = serializers.EmailField()
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    password_repeat = serializers.CharField(
        write_only=True, style={"input_type": "password"}
    )

    class Meta:
        model = User
        fields = [
            "username",
            "email",
            "first_name",
            "last_name",
            "password",
            "password_repeat",
        ]
        # Checked below, leaving out unconfirmed registrations.
        extra_kwargs = {"username": {"validators": []}}

    @staticmethod
    def others():
        return User.objects.exclude(pk__in=unconfirmed_registrations().values("pk"))

    def validate_username(self, username):
        for validator in User._meta.get_field("username").validators:
            try:
                validator(username)
            except DjangoValidationError as error:
                raise serializers.ValidationError(list(error.messages)) from error
        if self.others().filter(username__iexact=username).exists():
            raise serializers.ValidationError(_("This username is already in use."))
        return username

    def validate_email(self, email):
        if self.others().filter(email__iexact=email).exists():
            raise serializers.ValidationError(
                _("This e-mail address is already in use.")
            )
        return email

    def validate(self, attrs):
        if attrs["password"] != attrs.pop("password_repeat"):
            raise serializers.ValidationError(
                {"password_repeat": [_("The passwords do not match.")]}
            )
        candidate = User(
            username=attrs["username"],
            email=attrs["email"],
            first_name=attrs["first_name"],
            last_name=attrs["last_name"],
        )
        try:
            password_validation.validate_password(attrs["password"], candidate)
        except DjangoValidationError as error:
            raise serializers.ValidationError(
                {"password": list(error.messages)}
            ) from error
        return attrs

    def create(self, validated_data):
        unconfirmed_registrations().filter(
            Q(username__iexact=validated_data["username"])
            | Q(email__iexact=validated_data["email"])
        ).delete()
        user = User.objects.create_user(is_active=False, **validated_data)
        # E-mails follow the language the person registered in.
        user.account.language = request_language()
        user.account.save(update_fields=["language"])
        return user


class PendingAccountSerializer(serializers.ModelSerializer):
    """A registration as staff members see it in the approval list."""

    expires = serializers.DateTimeField(source="account.expires", read_only=True)

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "first_name",
            "last_name",
            "email",
            "date_joined",
            "expires",
        ]
        read_only_fields = fields


class HeldExaminationSerializer(serializers.ModelSerializer):
    """
    An examination the new user already passed, recorded on approval,
    without a grade.
    """

    class Meta:
        model = Examination
        fields = ["license", "date", "chief_examiner"]
        extra_kwargs = {
            "chief_examiner": {"required": False},
        }


class ApprovalSerializer(serializers.Serializer):
    """Approve a registration, with groups and examinations to record."""

    groups = serializers.PrimaryKeyRelatedField(
        queryset=Group.objects.all(), many=True, required=False
    )
    examinations = HeldExaminationSerializer(many=True, required=False)

    @transaction.atomic
    def approve(self, user: User, approver: User) -> User:
        user.is_active = True
        user.save(update_fields=["is_active"])
        account = user.account
        account.approved = timezone.now()
        account.approved_by = approver
        account.save(update_fields=["approved", "approved_by"])
        groups = self.validated_data.get("groups", [])
        if groups:
            user.groups.add(*groups)
        referee = Referee.objects.get(user=user)
        for exam in self.validated_data.get("examinations", []):
            Examination.objects.create(candidate=referee, passed=True, **exam)
        return user


class GroupSerializer(serializers.ModelSerializer):
    class Meta:
        model = Group
        fields = ["id", "name"]


class TokenSerializer(serializers.Serializer):
    token = serializers.CharField()


def free_username(email: str) -> str:
    """
    A username taken from the e-mail address, e.g. "nina.newbie" for
    nina.newbie@example.com, with a number added while it is taken.
    """
    base = re.sub(r"[^\w.@+-]", "", email.split("@", 1)[0])[:140] or "user"
    username, number = base, 1
    while User.objects.filter(username__iexact=username).exists():
        number += 1
        username = f"{base}{number}"
    return username


class CreateUserSerializer(serializers.ModelSerializer):
    """
    A user created by someone who may add users: only the name and the
    e-mail address are needed. The username is taken from the address
    unless one is given. The user is approved at once, has no password
    until they set one with the link in the invitation, and completes their
    profile on the first login. The invitation is written in the language
    given, or else in the creator's.

    Examinations the user already passed may be recorded with them, as on
    approval, without a grade. The creator must be able to record each of
    them otherwise: as an examiner of its license or as someone who may
    approve accounts.
    """

    email = serializers.EmailField()
    first_name = serializers.CharField(max_length=150)
    last_name = serializers.CharField(max_length=150)
    username = serializers.CharField(max_length=150, required=False, allow_blank=True)
    examinations = HeldExaminationSerializer(many=True, required=False, write_only=True)
    language = serializers.ChoiceField(
        Account.Language.choices, required=False, write_only=True
    )

    class Meta:
        model = User
        fields = [
            "id",
            "username",
            "email",
            "first_name",
            "last_name",
            "examinations",
            "language",
        ]
        read_only_fields = ["id"]
        # The username is checked below, so that it may be left empty.
        extra_kwargs = {"username": {"validators": []}}

    def validate_email(self, email):
        if email_taken(email):
            raise serializers.ValidationError(
                _("This e-mail address is already in use.")
            )
        return email

    def validate_username(self, username):
        username = username.strip()
        if not username:
            return username
        for validator in User._meta.get_field("username").validators:
            try:
                validator(username)
            except DjangoValidationError as error:
                raise serializers.ValidationError(list(error.messages)) from error
        if User.objects.filter(username__iexact=username).exists():
            raise serializers.ValidationError(_("This username is already in use."))
        return username

    def validate_examinations(self, examinations):
        creator = self.context["request"].user
        if can_approve(creator):
            return examinations
        refused = sorted(
            {
                exam["license"].name
                for exam in examinations
                if not can_examine(creator, exam["license"])
            }
        )
        if refused:
            raise serializers.ValidationError(
                _("You may not record examinations for %(licenses)s.")
                % {"licenses": ", ".join(refused)}
            )
        return examinations

    @transaction.atomic
    def create(self, validated_data):
        creator = self.context["request"].user
        examinations = validated_data.pop("examinations", [])
        language = validated_data.pop("language", None) or request_language()
        if not validated_data.get("username"):
            validated_data["username"] = free_username(validated_data["email"])
        user = User.objects.create_user(password=None, **validated_data)
        account = user.account
        account.approved_by = creator
        # Created active, so the signal counted the user as onboarded.
        account.onboarded = False
        account.language = language
        account.save(update_fields=["approved_by", "onboarded", "language"])
        for exam in examinations:
            Examination.objects.create(candidate=user.referee, passed=True, **exam)
        return user


class SetPasswordSerializer(serializers.Serializer):
    """
    A password set with the token from an invitation or from a link a
    staff member sent. Setting it also confirms the e-mail address the link
    was sent to.
    """

    token = serializers.CharField()
    password = serializers.CharField(write_only=True, style={"input_type": "password"})
    password_repeat = serializers.CharField(
        write_only=True, style={"input_type": "password"}
    )

    def validate(self, attrs):
        user = check_password_token(attrs["token"])
        if user is None:
            raise serializers.ValidationError(
                {"token": [_("This link is invalid, has expired or was already used.")]}
            )
        if attrs["password"] != attrs["password_repeat"]:
            raise serializers.ValidationError(
                {"password_repeat": [_("The passwords do not match.")]}
            )
        try:
            password_validation.validate_password(attrs["password"], user)
        except DjangoValidationError as error:
            raise serializers.ValidationError(
                {"password": list(error.messages)}
            ) from error
        attrs["user"] = user
        return attrs

    @transaction.atomic
    def save(self, **kwargs):
        user = self.validated_data["user"]
        user.set_password(self.validated_data["password"])
        user.save(update_fields=["password"])
        account = user.account
        account.confirmed_email = user.email
        account.save(update_fields=["confirmed_email"])
        return user
