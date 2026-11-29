import time
from datetime import timedelta

import altcha
from django.contrib.auth.models import Permission
from django.contrib.auth.models import User
from django.utils import timezone

from accounts import guard
from competition.models import Competition
from competition.models import CompetitionCategory
from competition.models import Event
from helper.models import Address
from helper.models import Location
from referee.models import RefereeLicense


def solved_challenge() -> str:
    """An ALTCHA payload as the widget sends it, for a fresh challenge."""
    challenge = altcha.Challenge.from_dict(guard.new_challenge())
    solution = altcha.solve_challenge(challenge)
    return altcha.Payload(challenge, solution).to_base64()


def guard_fields(purpose, challenge=None):
    """
    What a public form sends besides its fields (see accounts.guard): a form
    token issued a minute ago, the empty honeypot, and for the registration
    a solved challenge.
    """
    fields = {
        "form_token": guard.make_form_token(purpose, issued=time.time() - 60),
        "website": "",
    }
    if challenge is None:
        challenge = purpose == guard.Purpose.REGISTER
    if challenge:
        fields["altcha"] = solved_challenge()
    return fields


def login_data(username="john", password="s3cret-Pa55word", **extra):
    return {
        "username": username,
        "password": password,
        **guard_fields(guard.Purpose.LOGIN),
        **extra,
    }


def make_user(username="john", password="s3cret-Pa55word", **kwargs):
    return User.objects.create_user(username=username, password=password, **kwargs)


def grant(user, *codenames):
    user.user_permissions.add(*Permission.objects.filter(codename__in=codenames))
    # Drop the cached permissions so the new ones are seen.
    return User.objects.get(pk=user.pk)


def make_location(name="Dojo"):
    address = Address.objects.create(street="Main Street", city="Bern")
    return Location.objects.create(name=name, address=address)


def make_event(name="Test Event", start=None, location=None, **kwargs):
    if start is None:
        start = timezone.now() + timedelta(days=30)
    if location is None:
        location = make_location()
    return Event.create(name=name, start=start, location=location, **kwargs)


def make_competition(event, invitor, category_names=("National",), **kwargs):
    fields = {
        "minimum_level": RefereeLicense.objects.get(name="Regional"),
        "desired_level": RefereeLicense.objects.get(name="National B"),
        "start": event.start,
        "duration": timedelta(hours=8),
        "application_open": timezone.now() - timedelta(days=1),
        "application_close": timezone.now() + timedelta(days=10),
        **kwargs,
    }
    competition = Competition.objects.create(event=event, invitor=invitor, **fields)
    competition.category.set(
        CompetitionCategory.objects.filter(name__in=category_names)
    )
    return competition
