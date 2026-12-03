"""How django-allauth fits the accounts of this project."""

import base64
import hashlib
from urllib.parse import quote

from allauth.account.adapter import DefaultAccountAdapter
from allauth.core import context
from allauth.mfa.adapter import DefaultMFAAdapter
from cryptography.fernet import Fernet
from cryptography.fernet import MultiFernet
from django.conf import settings
from django.utils import translation
from django.utils.translation import get_language

from accounts.models import user_language


class AccountAdapter(DefaultAccountAdapter):
    def is_open_for_signup(self, request):
        """
        New users register through accounts.views.RegisterView, which holds
        the account for approval, so allauth's own signup stays closed.
        """
        return False

    def send_mail(self, template_prefix, email, context):
        """
        allauth's e-mails to a user, such as a password reset, are written
        in their language, or else in the language of the request. Where an
        HTML template exists, allauth adds it as an alternative; it needs
        frontend_url for the logo header (helper/templates/email/base.html).
        """
        context = {**context, "frontend_url": settings.FRONTEND_URL}
        with translation.override(user_language(context.get("user"), get_language())):
            super().send_mail(template_prefix, email, context)

    def get_reset_password_from_key_url(self, key):
        """The link of a password reset opens the frontend's reset page."""
        return f"{settings.FRONTEND_URL}/reset-password?key={quote(key)}"


def fallback_key() -> str:
    """A Fernet key derived from SECRET_KEY, for development and tests."""
    digest = hashlib.sha256(f"mfa-secrets:{settings.SECRET_KEY}".encode()).digest()
    return base64.urlsafe_b64encode(digest).decode()


def mfa_fernet() -> MultiFernet:
    """
    Encrypts with the first key of MFA_ENCRYPTION_KEYS and decrypts with any
    of them, so a new key can be put first while the old ones still work.
    """
    keys = settings.MFA_ENCRYPTION_KEYS or [fallback_key()]
    return MultiFernet([Fernet(key) for key in keys])


class MFAAdapter(DefaultMFAAdapter):
    def encrypt(self, text: str) -> str:
        """TOTP secrets and recovery code seeds are stored encrypted."""
        return mfa_fernet().encrypt(text.encode()).decode()

    def decrypt(self, encrypted_text: str) -> str:
        return mfa_fernet().decrypt(encrypted_text.encode()).decode()

    def get_public_key_credential_rp_entity(self) -> dict[str, str]:
        """
        The relying party of passkeys is a fixed domain where one is set
        (production), rather than whatever Host header a request carries.
        Passkeys only work for this domain and its subdomains.
        """
        rp_id = (
            settings.MFA_WEBAUTHN_RP_ID or context.request.get_host().partition(":")[0]
        )
        return {"id": rp_id, "name": settings.MFA_TOTP_ISSUER}
