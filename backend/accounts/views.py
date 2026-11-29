from django.conf import settings
from django.contrib.auth.models import Group
from django.contrib.auth.models import User
from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework import generics
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.permissions import BasePermission
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import AnonRateThrottle
from rest_framework.views import APIView

from accounts import emails
from accounts.models import pending_users
from accounts.permissions import can_add_users
from accounts.permissions import can_approve
from accounts.permissions import can_reset_security
from accounts.permissions import can_view_pending
from accounts.security import remove_second_factors
from accounts.serializers import ApprovalSerializer
from accounts.serializers import CreateUserSerializer
from accounts.serializers import GroupSerializer
from accounts.serializers import PendingAccountSerializer
from accounts.serializers import RegistrationSerializer
from accounts.serializers import SetPasswordSerializer
from accounts.serializers import TokenSerializer
from accounts.tokens import check_token
from referee.models import RefereeLicense
from referee.permissions import examinable_licenses


class MayViewPendingAccounts(BasePermission):
    message = "You may not see the accounts awaiting approval."

    def has_permission(self, request, view):
        return can_view_pending(request.user)


class MayApproveAccounts(BasePermission):
    message = "You may not approve accounts."

    def has_permission(self, request, view):
        return can_approve(request.user)


class MayAddUsers(BasePermission):
    message = "You may not create users."

    def has_permission(self, request, view):
        return can_add_users(request.user)


class RegistrationThrottle(AnonRateThrottle):
    def get_rate(self):
        return settings.REGISTRATION_THROTTLE_RATE


class RegisterView(generics.CreateAPIView):
    """
    Register a new account. It stays inactive until someone who may approve
    accounts approves it; the user gets an e-mail saying so, and subscribed
    approvers are told how many accounts await approval.
    """

    serializer_class = RegistrationSerializer
    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [RegistrationThrottle]

    @transaction.atomic
    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        emails.registration_received(user)
        emails.notify_staff_now()
        return Response(
            {"detail": "Your registration is awaiting approval."},
            status=status.HTTP_201_CREATED,
        )


class PendingAccountsView(generics.ListAPIView):
    """Registrations awaiting approval, for those who may see or approve them."""

    serializer_class = PendingAccountSerializer
    permission_classes = [MayViewPendingAccounts]

    def get_queryset(self):
        return pending_users().select_related("account")


class PendingAccountDetailView(generics.DestroyAPIView):
    """Delete a registration awaiting approval."""

    permission_classes = [MayApproveAccounts]

    def get_queryset(self):
        return pending_users()


class ApproveAccountView(APIView):
    """
    Approve a registration: the account becomes active, gets the chosen
    groups and examinations, and its owner an e-mail with a link to confirm
    their address and complete their profile.
    """

    permission_classes = [MayApproveAccounts]

    @transaction.atomic
    def post(self, request, pk):
        user = get_object_or_404(pending_users(), pk=pk)
        serializer = ApprovalSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.approve(user, request.user)
        emails.account_approved(user)
        return Response({"detail": "The account has been approved."})


class GroupListView(generics.ListAPIView):
    """The groups that may be assigned on approval."""

    queryset = Group.objects.order_by("name")
    serializer_class = GroupSerializer
    permission_classes = [MayApproveAccounts]


class ConfirmEmailView(APIView):
    """Confirm an e-mail address with the token from a link."""

    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request):
        serializer = TokenSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = check_token(serializer.validated_data["token"])
        if user is None:
            return Response(
                {"detail": "This link is invalid or has expired."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        account = user.account
        account.confirmed_email = user.email
        account.save(update_fields=["confirmed_email"])
        return Response({"detail": "Your e-mail address is confirmed."})


class SendConfirmationView(APIView):
    """Send the logged-in user a link to confirm their e-mail address."""

    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        if not user.email:
            return Response(
                {"detail": "Enter an e-mail address first."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if user.account.email_confirmed:
            return Response({"detail": "Your e-mail address is already confirmed."})
        emails.confirm_email(user)
        return Response({"detail": "We sent you a link to confirm your address."})


class CreateUserView(generics.CreateAPIView):
    """
    Create a user from the name and e-mail address (see
    CreateUserSerializer). The user is approved at once and gets an e-mail
    with a link to set their password.

    GET tells the form what it may offer: the licenses the requester may
    record examinations for with the new user.
    """

    serializer_class = CreateUserSerializer
    permission_classes = [MayAddUsers]

    def get(self, request):
        user = request.user
        licenses = (
            RefereeLicense.objects.all()
            if can_approve(user)
            else examinable_licenses(user)
        )
        return Response(
            {"examinable_licenses": sorted(licenses.values_list("pk", flat=True))}
        )

    @transaction.atomic
    def perform_create(self, serializer):
        user = serializer.save()
        emails.invitation(user, self.request.user)


class SetPasswordView(APIView):
    """
    A user sets a password with the token from an invitation or from a
    link a staff member sent, then logs in with it. Onboarded tells the
    frontend whether the profile still needs completing.
    """

    permission_classes = [AllowAny]
    authentication_classes = []
    throttle_classes = [RegistrationThrottle]

    def post(self, request):
        serializer = SetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        user = serializer.save()
        return Response(
            {
                "detail": "Your password is set.",
                "username": user.username,
                "onboarded": user.account.onboarded,
            }
        )


class MayResetSecurity(BasePermission):
    message = "Only staff members may reset the login security of other users."

    def has_permission(self, request, view):
        return bool(request.user and request.user.is_staff)

    def has_object_permission(self, request, view, obj):
        if obj.pk == request.user.pk:
            self.message = "Change your own login security in your account settings."
        return can_reset_security(request.user, obj)


class SecurityView(generics.GenericAPIView):
    queryset = User.objects.filter(is_active=True).select_related("account")
    permission_classes = [IsAuthenticated, MayResetSecurity]


class RemoveSecondFactorsView(SecurityView):
    """
    Remove another user's authenticator app, recovery codes and passkeys,
    for example when they lost their phone. They then log in with the
    password alone and may set up a second factor again.
    """

    def post(self, request, pk):
        user = self.get_object()
        removed = remove_second_factors(user)
        if not removed:
            return Response({"detail": "The user had no second factor.", "removed": 0})
        return Response(
            {
                "detail": "The second factors were removed. "
                "The user now logs in with the password alone.",
                "removed": removed,
            }
        )


class SendPasswordLinkView(SecurityView):
    """
    Send another user an e-mail with a link to set a new password. Links
    sent before stop working; the current password keeps working until the
    new one is set.
    """

    @transaction.atomic
    def post(self, request, pk):
        user = self.get_object()
        if not user.email:
            return Response(
                {"detail": "The user has no e-mail address to send the link to."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        emails.password_link(user, request.user)
        return Response(
            {"detail": f"A link to set a new password was sent to {user.email}."}
        )
