from django.utils.translation import gettext_lazy as _
from rest_framework import serializers


class KeysSerializer(serializers.Serializer):
    p256dh = serializers.CharField(max_length=200)
    auth = serializers.CharField(max_length=100)


class PushSubscriptionSerializer(serializers.Serializer):
    """A subscription as the browser gives it (PushSubscription.toJSON())."""

    endpoint = serializers.URLField(max_length=1000)
    keys = KeysSerializer()

    def validate_endpoint(self, endpoint: str) -> str:
        if not endpoint.startswith("https://"):
            raise serializers.ValidationError(
                _("Push services are reached over https.")
            )
        return endpoint
