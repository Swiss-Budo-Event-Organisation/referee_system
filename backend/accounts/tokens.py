"""
Signed links that confirm a user's e-mail address, and the links that let
an invited user set their first password.

The token holds the user and the address it was sent to, so it no longer
works once the address changes. A password link also holds a fingerprint
of the current password hash, so it works only once.
"""

from datetime import timedelta

from django.conf import settings
from django.contrib.auth.models import User
from django.core import signing
from django.utils.crypto import salted_hmac

SALT = "accounts.confirm-email"
MAX_AGE = timedelta(days=14)


def make_token(user: User) -> str:
    return signing.dumps({"user": user.pk, "email": user.email.lower()}, salt=SALT)


def confirmation_url(user: User) -> str:
    return f"{settings.FRONTEND_URL}/confirm-email?token={make_token(user)}"


def check_token(token: str) -> User | None:
    """The active user the token confirms the current address of, else None."""
    try:
        data = signing.loads(token, salt=SALT, max_age=MAX_AGE)
    except signing.BadSignature:
        return None
    user = User.objects.filter(pk=data.get("user"), is_active=True).first()
    if user is None or user.email.lower() != data.get("email"):
        return None
    return user


PASSWORD_SALT = "accounts.set-password"


def _password_fingerprint(user: User) -> str:
    return salted_hmac(PASSWORD_SALT, user.password).hexdigest()[:20]


def make_password_token(user: User) -> str:
    return signing.dumps(
        {
            "user": user.pk,
            "email": user.email.lower(),
            "password": _password_fingerprint(user),
        },
        salt=PASSWORD_SALT,
    )


def set_password_url(user: User) -> str:
    return f"{settings.FRONTEND_URL}/set-password?token={make_password_token(user)}"


def check_password_token(token: str) -> User | None:
    """
    The active user the token lets set a password, else None: the link is
    invalid, expired, for another address, or the password was set since.
    """
    try:
        data = signing.loads(token, salt=PASSWORD_SALT, max_age=MAX_AGE)
    except signing.BadSignature:
        return None
    user = User.objects.filter(pk=data.get("user"), is_active=True).first()
    if user is None or user.email.lower() != data.get("email"):
        return None
    if data.get("password") != _password_fingerprint(user):
        return None
    return user
