from django.contrib.auth.models import User
from django.db import models
from django.utils.translation import gettext_lazy as _


class PushSubscription(models.Model):
    """
    A browser or installed app a user turned push notifications on for: the
    address its push service accepts messages at (endpoint) and the keys
    the messages are encrypted with. A device belongs to the user who turned
    them on there last, and logging out turns them off again. Subscriptions
    the push service no longer knows are deleted when a message to them
    bounces (see push.tasks).
    """

    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name="push_subscriptions",
        verbose_name=_("User"),
    )
    endpoint = models.URLField(max_length=1000, unique=True, verbose_name=_("Endpoint"))
    p256dh = models.CharField(max_length=200, verbose_name=_("Public key"))
    auth = models.CharField(max_length=100, verbose_name=_("Authentication secret"))
    user_agent = models.CharField(max_length=300, blank=True, verbose_name=_("Browser"))
    created = models.DateTimeField(auto_now_add=True, verbose_name=_("Created"))

    class Meta:
        verbose_name = _("Push subscription")
        verbose_name_plural = _("Push subscriptions")

    def __str__(self) -> str:
        return f"{self.user} ({self.user_agent or self.endpoint[:50]})"

    @property
    def info(self) -> dict:
        """The subscription as the browser gave it, for pywebpush."""
        return {
            "endpoint": self.endpoint,
            "keys": {"p256dh": self.p256dh, "auth": self.auth},
        }
