from django.test import override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from api.tests.helpers import make_user
from push.models import PushSubscription

KEYS = {
    "VAPID_PUBLIC_KEY": "public-key",
    "VAPID_PRIVATE_KEY": "private-key",
    "VAPID_SUBJECT": "mailto:office@example.ch",
}
ENDPOINT = "https://push.example.com/send/abc"


def subscription(endpoint=ENDPOINT):
    return {"endpoint": endpoint, "keys": {"p256dh": "p256dh-key", "auth": "auth-key"}}


@override_settings(**KEYS)
class TestPushApi(APITestCase):
    def setUp(self):
        self.user = make_user("anna")
        self.client.force_authenticate(self.user)

    def test_public_key(self):
        response = self.client.get(reverse("push-key"))
        self.assertEqual(response.data, {"public_key": "public-key"})

    @override_settings(VAPID_PRIVATE_KEY="")
    def test_no_key_while_push_is_off(self):
        response = self.client.get(reverse("push-key"))
        self.assertEqual(response.data, {"public_key": ""})
        response = self.client.post(
            reverse("push-subscriptions"), subscription(), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(PushSubscription.objects.exists())

    def test_only_for_logged_in_users(self):
        self.client.force_authenticate(None)
        response = self.client.get(reverse("push-key"))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_subscribe(self):
        response = self.client.post(
            reverse("push-subscriptions"),
            subscription(),
            format="json",
            HTTP_USER_AGENT="Firefox",
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        saved = PushSubscription.objects.get()
        self.assertEqual(saved.user, self.user)
        self.assertEqual(
            saved.info,
            {
                "endpoint": ENDPOINT,
                "keys": {"p256dh": "p256dh-key", "auth": "auth-key"},
            },
        )
        self.assertEqual(saved.user_agent, "Firefox")

    def test_device_belongs_to_the_last_user(self):
        other = make_user("bert")
        PushSubscription.objects.create(
            user=other, endpoint=ENDPOINT, p256dh="old", auth="old"
        )
        response = self.client.post(
            reverse("push-subscriptions"), subscription(), format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        saved = PushSubscription.objects.get()
        self.assertEqual(saved.user, self.user)
        self.assertEqual(saved.p256dh, "p256dh-key")

    def test_endpoint_must_be_https(self):
        response = self.client.post(
            reverse("push-subscriptions"),
            subscription("http://push.example.com/send/abc"),
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("endpoint", response.data)

    def test_keys_are_required(self):
        response = self.client.post(
            reverse("push-subscriptions"), {"endpoint": ENDPOINT}, format="json"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("keys", response.data)

    def test_unsubscribe_only_own_devices(self):
        PushSubscription.objects.create(
            user=self.user, endpoint=ENDPOINT, p256dh="a", auth="b"
        )
        other = PushSubscription.objects.create(
            user=make_user("bert"),
            endpoint="https://push.example.com/send/other",
            p256dh="a",
            auth="b",
        )
        for endpoint in (ENDPOINT, other.endpoint):
            response = self.client.delete(
                reverse("push-subscriptions"), {"endpoint": endpoint}, format="json"
            )
            self.assertEqual(response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertEqual(list(PushSubscription.objects.all()), [other])


class TestPreferences(APITestCase):
    def test_saved_on_the_profile(self):
        user = make_user("anna")
        self.client.force_authenticate(user)
        response = self.client.patch(
            reverse("user", args=[user.pk]),
            {"account": {"push_invitations": False}},
            format="json",
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        user.account.refresh_from_db()
        self.assertFalse(user.account.push_invitations)
        self.assertTrue(user.account.push_applications)
        self.assertFalse(response.data["account"]["push_invitations"])
