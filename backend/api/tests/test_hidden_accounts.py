"""Hidden accounts, such as system accounts, are left out of the lists (#85)."""

from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from ref_sys.tests.factories import make_user


class TestHiddenAccounts(APITestCase):
    def setUp(self):
        self.user = make_user("john")
        self.system = make_user("system")
        self.system.account.hidden = True
        self.system.account.save()
        self.client.force_authenticate(self.user)

    def ids(self, url):
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data
        rows = data["results"] if isinstance(data, dict) else data
        return {row["id"] for row in rows}

    def test_not_in_the_profiles(self):
        ids = self.ids(reverse("profile-list"))
        self.assertIn(self.user.pk, ids)
        self.assertNotIn(self.system.pk, ids)

    def test_not_among_the_referees(self):
        ids = self.ids(reverse("referee-list"))
        self.assertIn(self.user.referee.pk, ids)
        self.assertNotIn(self.system.referee.pk, ids)

    def test_its_own_profile_still_loads(self):
        self.client.force_authenticate(self.system)
        response = self.client.get(reverse("user", args=[self.system.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)

    def test_shown_again_once_no_longer_hidden(self):
        self.system.account.hidden = False
        self.system.account.save()
        self.assertIn(self.system.pk, self.ids(reverse("profile-list")))
