"""
Who may manage public addresses: those of locations, accommodations and
examinations. A referee's personal address goes with their profile.
"""

from accounts.permissions import is_privileged


def may_manage_addresses(user, action) -> bool:
    """
    Whether the user may add, change or delete (action) public addresses:
    staff members, and those with the matching address permission, which
    category admins have.
    """
    return is_privileged(user) or user.has_perm(f"helper.{action}_address")
