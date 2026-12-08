"""
The e-mails about registrations. Mails to staff members only contain the
number of accounts awaiting approval, never names or addresses.

Each e-mail is written in the language of its recipient (see
accounts.models.user_language).
"""

from django.conf import settings
from django.contrib.auth.models import User
from django.db import transaction
from django.template.loader import render_to_string
from django.utils import translation
from django.utils.translation import gettext_lazy as _

from accounts.models import ANONYMISE_AFTER_DAYS
from accounts.models import PENDING_DAYS
from accounts.models import Account
from accounts.models import notified_approvers
from accounts.models import pending_users
from accounts.models import user_language
from accounts.tokens import confirmation_url
from accounts.tokens import email_change_url
from accounts.tokens import registration_confirmation_url
from accounts.tokens import set_password_url
from accounts.users import display_name


def _queue(template: str, subject: str, to: User, address: str = "", **context) -> None:
    """
    Queues the e-mail to the user, at their address unless another is given:
    the plain text, and the HTML version with the logo header.
    """
    from accounts.tasks import send_plain_mail

    with translation.override(user_language(to)):
        subject = str(subject)
        body = render_to_string(f"accounts/{template}.txt", context)
        html = render_to_string(
            f"accounts/{template}.html",
            {**context, "frontend_url": settings.FRONTEND_URL},
        )
    address = address or to.email
    transaction.on_commit(
        lambda: send_plain_mail.delay(subject, body, [address], html=html)
    )


def _name(user: User) -> str:
    return display_name(user)


def confirm_registration(user: User) -> None:
    """The link a new registration confirms its address with."""
    _queue(
        "confirm_registration",
        _("Please confirm your registration"),
        user,
        name=_name(user),
        url=registration_confirmation_url(user),
        days=PENDING_DAYS,
    )


def account_approved(user: User) -> None:
    if user.email:
        _queue(
            "account_approved",
            _("Your account has been approved"),
            user,
            name=_name(user),
            # Registrations confirmed their address already.
            url=None if user.account.email_confirmed else confirmation_url(user),
            login_url=f"{settings.FRONTEND_URL}/login",
        )


def invitation(user: User, inviter: User) -> None:
    """Invite a user someone created: they set a password, then log in."""
    _queue(
        "invitation",
        _("You have been invited to SwissRef"),
        user,
        name=_name(user),
        inviter=_name(inviter),
        username=user.username,
        url=set_password_url(user),
    )


def password_link(user: User, sender: User) -> None:
    """A staff member sent a user a link to set a new password."""
    _queue(
        "password_link",
        _("Set a new password for SwissRef"),
        user,
        name=_name(user),
        sender=_name(sender),
        username=user.username,
        url=set_password_url(user),
    )


def confirm_email(user: User) -> None:
    if user.email:
        _queue(
            "confirm_email",
            _("Please confirm your e-mail address"),
            user,
            name=_name(user),
            url=confirmation_url(user),
        )


def confirm_email_change(user: User) -> None:
    """The link to the new address, which replaces the current one once confirmed."""
    _queue(
        "confirm_email_change",
        _("Please confirm your new e-mail address"),
        user,
        address=user.account.pending_email,
        name=_name(user),
        url=email_change_url(user),
        current=user.email,
    )


def account_deleted(user: User, by: User | None = None) -> None:
    """
    The user's account was deleted, by a staff member (by) or by themselves.
    """
    _queue(
        "account_deleted",
        _("Your SwissRef account was deleted"),
        user,
        name=_name(user),
        by=_name(by) if by is not None and by.pk != user.pk else None,
        days=ANONYMISE_AFTER_DAYS,
    )


def notify_staff(frequency: str) -> int:
    """
    Tell the staff members subscribed to this frequency how many accounts
    await approval. Nothing is sent while none do. Returns the number of
    e-mails queued.
    """
    count = pending_users().count()
    if count == 0:
        return 0
    staff = list(notified_approvers(frequency))
    for member in staff:
        _queue(
            "pending_accounts",
            _("Accounts awaiting approval"),
            member,
            count=count,
            url=f"{settings.FRONTEND_URL}/users/pending",
        )
    return len(staff)


def notify_staff_now() -> int:
    return notify_staff(Account.Notifications.IMMEDIATE)
