"""
Permissions on events and competitions, based on the groups of the
categories assigned to an event.

Use it through Django's permission API, for example
``user.has_perm("competition.change_event", event)``:

- Staff members have every permission on events and competitions.
- Members of the admin group of any category of an event may change and
  delete the event, and add, change and delete its competitions.
- Members of the observer or admin group of any category of an event may
  view the event and its competitions.

Apart from staff, users also need the model permission itself, which the
admin and observer groups grant (see competition.groups).
"""

from django.contrib.auth.backends import BaseBackend
from django.db.models import Exists
from django.db.models import OuterRef
from django.db.models import Q
from django.db.models import QuerySet

from accounts.permissions import is_privileged
from competition.invitations import current_invited_as

from .models import Competition
from .models import CompetitionCategory
from .models import Event
from .models import InvitedReferee

ACTIONS = ("add", "change", "delete", "view")
MODELS = ("event", "competition")
PERMISSIONS = frozenset(
    f"competition.{action}_{model}" for action in ACTIONS for model in MODELS
)


def event_categories(event: Event):
    """Categories assigned to any competition of the event."""
    return CompetitionCategory.objects.filter(competition__event=event).distinct()


def _event_of(obj):
    if isinstance(obj, Event):
        return obj
    if isinstance(obj, Competition):
        return obj.event
    return None


class CategoryPermissionBackend(BaseBackend):
    def get_all_permissions(self, user_obj, obj=None):
        if obj is not None or not user_obj.is_active or user_obj.is_anonymous:
            return set()
        if is_privileged(user_obj):
            return set(PERMISSIONS)
        return set()

    def has_perm(self, user_obj, perm, obj=None):
        if perm not in PERMISSIONS or not user_obj.is_active:
            return False
        if obj is None:
            return perm in self.get_all_permissions(user_obj)
        event = _event_of(obj)
        if event is None or user_obj.is_anonymous:
            return False
        if is_privileged(user_obj):
            return True
        # The model permission granted by the user's groups (ModelBackend).
        if not user_obj.has_perm(perm):
            return False
        groups = user_obj.groups.all()
        allowed = Q(admins__in=groups)
        if perm.split(".")[1].startswith("view_"):
            allowed |= Q(observers__in=groups)
        return event_categories(event).filter(allowed).exists()


def with_category_roles(events: QuerySet[Event], user) -> QuerySet[Event]:
    """
    Annotate whether the user is in the admin group (`user_admins_category`)
    or the observer group (`user_observes_category`) of any category of the
    event, and whether they are an observer in the invitation sent last for
    one of its competitions (`user_invited_observer`), in the same query.
    has_event_perm and competition.grades read them; they are only true for
    this user.
    """
    if not user.is_authenticated:
        return events
    groups = user.groups.all()
    categories = CompetitionCategory.objects.filter(competition__event=OuterRef("pk"))
    invited = current_invited_as(user, InvitedReferee.Role.OBSERVER).filter(
        invitation__competition__event=OuterRef("pk")
    )
    return events.annotate(
        user_admins_category=Exists(categories.filter(admins__in=groups)),
        user_observes_category=Exists(categories.filter(observers__in=groups)),
        user_invited_observer=Exists(invited),
    )


def has_event_perm(user, perm: str, event: Event) -> bool:
    """
    ``user.has_perm(perm, event)``, without a query per event when the event
    comes from with_category_roles for the same user.
    """
    if not hasattr(event, "user_admins_category"):
        return user.has_perm(perm, event)
    if not user.is_active or user.is_anonymous:
        return False
    if user.is_superuser:
        return True
    if perm not in PERMISSIONS:
        return False
    if is_privileged(user):
        return True
    if not user.has_perm(perm):
        return False
    if perm.split(".")[1].startswith("view_"):
        return event.user_admins_category or event.user_observes_category
    return event.user_admins_category
