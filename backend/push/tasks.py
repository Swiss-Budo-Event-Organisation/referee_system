import json
import logging

from celery import shared_task
from django.conf import settings
from pywebpush import WebPushException
from pywebpush import webpush

logger = logging.getLogger(__name__)

# How long a push service keeps a message for a device that is offline.
TIME_TO_LIVE = 24 * 60 * 60

# Answers of a push service for subscriptions that no longer exist.
GONE = {404, 410}


@shared_task
def send_push(subscriptions: list[int], payload: dict) -> int:
    """
    Send the notification to these subscriptions (see push.notify) and
    delete those the push service no longer knows. Returns the number sent.
    """
    from push.models import PushSubscription

    data = json.dumps(payload)
    sent = 0
    for subscription in PushSubscription.objects.filter(pk__in=subscriptions):
        try:
            webpush(
                subscription_info=subscription.info,
                data=data,
                vapid_private_key=settings.VAPID_PRIVATE_KEY,
                # A new dict each time: webpush adds the audience to it.
                vapid_claims={"sub": settings.VAPID_SUBJECT},
                ttl=TIME_TO_LIVE,
            )
        except WebPushException as error:
            response = error.response
            if response is not None and response.status_code in GONE:
                subscription.delete()
            else:
                logger.warning(
                    "Push to subscription %s failed: %s", subscription.pk, error
                )
        else:
            sent += 1
    return sent
