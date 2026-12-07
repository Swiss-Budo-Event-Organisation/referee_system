from django.conf import settings
from django.utils.translation import gettext_lazy as _
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from push.models import PushSubscription
from push.notify import enabled
from push.serializers import PushSubscriptionSerializer


class PushKeyView(APIView):
    """
    The public key browsers subscribe with; empty while push notifications
    are off on the server.
    """

    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({"public_key": settings.VAPID_PUBLIC_KEY if enabled() else ""})


class PushSubscriptionView(APIView):
    """
    Turn push notifications on for the device the request comes from (POST),
    or off again (DELETE, with the endpoint). A device belongs to the user
    who turned them on there last.
    """

    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not enabled():
            return Response(
                {"detail": _("Push notifications are not available.")},
                status=status.HTTP_400_BAD_REQUEST,
            )
        serializer = PushSubscriptionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        _subscription, created = PushSubscription.objects.update_or_create(
            endpoint=data["endpoint"],
            defaults={
                "user": request.user,
                "p256dh": data["keys"]["p256dh"],
                "auth": data["keys"]["auth"],
                "user_agent": request.headers.get("User-Agent", "")[:300],
            },
        )
        return Response(
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK
        )

    def delete(self, request):
        PushSubscription.objects.filter(
            user=request.user, endpoint=str(request.data.get("endpoint", ""))
        ).delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
