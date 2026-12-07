from django.contrib import admin

from push.models import Notification
from push.models import PushSubscription


@admin.register(PushSubscription)
class PushSubscriptionAdmin(admin.ModelAdmin):
    list_display = ["user", "user_agent", "created"]
    search_fields = ["user__username", "user__email", "user_agent"]
    raw_id_fields = ["user"]
    readonly_fields = ["endpoint", "p256dh", "auth", "user_agent", "created"]


@admin.register(Notification)
class NotificationAdmin(admin.ModelAdmin):
    list_display = ["name", "key", "channel", "permission"]
    list_filter = ["channel"]
    search_fields = ["name", "key"]
    filter_horizontal = ["subscribers"]
