from django.contrib import admin
from django.contrib import messages
from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _
from django.utils.translation import ngettext

from helper.models import Address
from helper.models import Location

admin.site.register(Address)
admin.site.register(Location)


class SoftDeleteAdmin(admin.ModelAdmin):
    """
    Admin for a SoftDeleteModel: lists the deleted entries too, and lets
    superusers restore them. Deleting in the admin deletes for good, with
    Django's delete permission.
    """

    actions = ["restore"]

    def get_queryset(self, request):
        qs = self.model.all_objects.get_queryset()
        ordering = self.get_ordering(request)
        if ordering:
            qs = qs.order_by(*ordering)
        return qs

    def get_readonly_fields(self, request, obj=None):
        return [*super().get_readonly_fields(request, obj), "deleted_at"]

    def has_restore_permission(self, request) -> bool:
        return request.user.is_superuser

    @admin.action(
        description=_("Restore the selected deleted entries"), permissions=["restore"]
    )
    def restore(self, request, queryset):
        restored = 0
        conflicts = 0
        for entry in queryset.exclude(deleted_at=None):
            entry.deleted_at = None
            try:
                entry.validate_constraints()
            except ValidationError:
                conflicts += 1
                continue
            entry.restore()
            restored += 1
        self.message_user(
            request,
            ngettext(
                "%(count)d entry was restored.",
                "%(count)d entries were restored.",
                restored,
            )
            % {"count": restored},
            messages.SUCCESS,
        )
        if conflicts:
            self.message_user(
                request,
                ngettext(
                    "%(count)d entry was not restored, because it would "
                    "conflict with an existing one.",
                    "%(count)d entries were not restored, because they would "
                    "conflict with existing ones.",
                    conflicts,
                )
                % {"count": conflicts},
                messages.WARNING,
            )
