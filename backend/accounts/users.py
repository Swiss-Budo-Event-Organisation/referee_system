"""Checks of usernames and e-mail addresses shared by the account forms."""

import re

from django.contrib.auth.models import User


def email_taken(email: str, exclude: User | None = None) -> bool:
    users = User.objects.filter(email__iexact=email)
    if exclude is not None:
        users = users.exclude(pk=exclude.pk)
    return users.exists()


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
