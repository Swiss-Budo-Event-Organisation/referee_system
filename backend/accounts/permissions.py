"""
Who may handle registrations awaiting approval.

The approve permission (accounts.approve_account) lets a user see the
registrations, approve them with groups and examinations, delete them and
subscribe to the e-mail about them. The view permission
(accounts.view_account) only lets them see the registrations. Neither lets
them edit other users' profiles.

Who may manage other users from the user list: Django's add_user,
change_user and delete_user permissions (auth.add_user, auth.change_user,
auth.delete_user), granted to a user directly or by a group. Deleting only
marks the account deleted (see accounts.deletion); every user may delete
their own account from their profile. Only staff members deactivate and
reactivate other users. Only superusers may manage superusers.

Only staff members may reset another user's login security: remove their
second factors or send them a link to set a new password. Only staff
members who may change users may assign other users to groups, which
grants them the groups' permissions.
"""

from django.contrib.auth.models import Permission
from django.contrib.auth.models import User
from django.db.models import Q

APPROVE = "accounts.approve_account"
VIEW = "accounts.view_account"


def is_privileged(user) -> bool:
    """
    Is the user an active member of the commission (a staff member) or a
    superuser? They act in every category, beyond their groups.
    """
    return bool(
        user is not None
        and user.is_authenticated
        and user.is_active
        and (user.is_staff or user.is_superuser)
    )


def can_approve(user) -> bool:
    return bool(user and user.is_authenticated and user.has_perm(APPROVE))


def can_view_pending(user) -> bool:
    """Approving includes seeing the registrations."""
    return can_approve(user) or bool(
        user and user.is_authenticated and user.has_perm(VIEW)
    )


def approvers():
    """Active users with the approve permission, directly or by a group."""
    permission = Permission.objects.filter(
        content_type__app_label="accounts", codename="approve_account"
    ).first()
    return (
        User.objects.filter(is_active=True)
        .filter(
            Q(is_superuser=True)
            | Q(user_permissions=permission)
            | Q(groups__permissions=permission)
        )
        .distinct()
    )


ADD_USERS = "auth.add_user"
CHANGE_USERS = "auth.change_user"
DELETE_USERS = "auth.delete_user"


def _may_touch(user, other) -> bool:
    """Only superusers may manage superusers."""
    if not (user and user.is_authenticated and user.is_active):
        return False
    return user.is_superuser or not other.is_superuser


def can_change_user(user, other) -> bool:
    """
    Whether the user may edit another user's name, username and contact
    details from the user list (the change_user permission).
    """
    return _may_touch(user, other) and user.has_perm(CHANGE_USERS)


def can_delete_user(user, other) -> bool:
    """
    Whether the user may delete another user (the delete_user permission).
    Nobody deletes their own account this way: they do it from their
    profile.
    """
    return (
        _may_touch(user, other) and user.pk != other.pk and user.has_perm(DELETE_USERS)
    )


def can_set_active(user, other) -> bool:
    """
    Whether the user may deactivate or reactivate another user: staff
    members, for others than themselves.
    """
    return _may_touch(user, other) and user.is_staff and user.pk != other.pk


def can_add_users(user) -> bool:
    """
    Whether the user may create users (the add_user permission). They are
    approved at once and invited to set a password.
    """
    return bool(
        user and user.is_authenticated and user.is_active and user.has_perm(ADD_USERS)
    )


def can_reset_security(user, other) -> bool:
    """
    Whether the user may remove another user's second factors (authenticator
    app, recovery codes and passkeys) and send them a link to set a new
    password: staff members, for others than themselves, who change their
    own in their account settings.
    """
    return _may_touch(user, other) and user.is_staff and user.pk != other.pk


def can_assign_groups(user, other) -> bool:
    """
    Whether the user may set another user's groups from the user list: staff
    members with the change_user permission, for others than themselves, so
    nobody raises their own permissions this way.
    """
    return can_change_user(user, other) and user.is_staff and user.pk != other.pk


def can_list_groups(user) -> bool:
    """Those who assign groups on approval or from the user list see them."""
    return can_approve(user) or bool(
        user
        and user.is_authenticated
        and user.is_active
        and user.is_staff
        and user.has_perm(CHANGE_USERS)
    )
