"""
Settings for the test suite: fast, self-contained and with no outside services.

`manage.py test` selects this module automatically.
"""

from .base import *  # noqa: F403

# Core
# ------------------------------------------------------------------------------
SECRET_KEY = "test-only-insecure-secret-key-not-for-real-use"

DEBUG = False

ALLOWED_HOSTS = ["testserver", "localhost", "127.0.0.1"]

FRONTEND_URL = "http://frontend.test"

# Database
# ------------------------------------------------------------------------------
# SQLite test databases are created in memory, so no Postgres is needed.
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": ":memory:",
        "ATOMIC_REQUESTS": True,
    }
}

# Authentication and passwords
# ------------------------------------------------------------------------------
# Argon2 is deliberately slow; MD5 keeps user-heavy tests fast.
PASSWORD_HASHERS = ["django.contrib.auth.hashers.MD5PasswordHasher"]

# Passkeys over plain http in tests, as in development.
MFA_WEBAUTHN_ALLOW_INSECURE_ORIGIN = True

# REST API
# ------------------------------------------------------------------------------
REGISTRATION_THROTTLE_RATE = None
FORM_GUARD_THROTTLE_RATE = None

# Bot protection
# ------------------------------------------------------------------------------
# Cheap challenges, so the tests can solve them quickly.
ALTCHA_COST = 1

# E-mail
# ------------------------------------------------------------------------------
# Mails go to django.core.mail.outbox instead of the console or SMTP.
EMAIL_BACKEND = "django.core.mail.backends.locmem.EmailBackend"

# Celery
# ------------------------------------------------------------------------------
# Run Celery tasks in-process and without a broker.
CELERY_BROKER_URL = "memory://"
CELERY_TASK_ALWAYS_EAGER = True
CELERY_TASK_EAGER_PROPAGATES = True

# Storage
# ------------------------------------------------------------------------------
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.InMemoryStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
