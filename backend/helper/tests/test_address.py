from datetime import date

from django.contrib.auth.models import User
from django.core.exceptions import ValidationError
from django.test import TestCase
from django.utils import timezone

from competition.models import Accommodation
from competition.models import Event
from helper.models import Address
from helper.models import Location
from referee.models import Examination
from referee.models import RefereeLicense


def make_address(**kwargs):
    return Address.objects.create(street="Main Street", city="Bern", **kwargs)


def make_referee(username):
    return User.objects.create_user(username=username).referee


class TestAddressText(TestCase):
    def test_all_fields(self):
        address = make_address(house_number="5", area_code="3000", country="CH")
        self.assertEqual(str(address), "Main Street 5, 3000 Bern, CH")

    def test_without_optional_fields(self):
        self.assertEqual(str(make_address()), "Main Street, Bern, ")

    def test_location_with_address(self):
        location = Location.objects.create(name="Dojo", address=make_address())
        self.assertEqual(location.with_address(), "Dojo, Main Street, Bern, ")
        self.assertEqual(Location(name="Hall").with_address(), "Hall")


class TestAddressValidation(TestCase):
    def test_optional_fields_may_be_blank(self):
        address = Address(
            street="Main Street", house_number="", area_code="", city="Bern", country=""
        )
        address.full_clean()

    def test_street_and_city_are_required(self):
        for field in ("street", "city"):
            with self.subTest(field=field):
                address = Address(street="Main Street", city="Bern")
                setattr(address, field, "")
                with self.assertRaises(ValidationError) as raised:
                    address.full_clean()
                self.assertEqual(list(raised.exception.message_dict), [field])


class TestAddressIsUsed(TestCase):
    def setUp(self):
        self.address = make_address()

    def test_unused(self):
        self.assertFalse(self.address.is_used())
        self.assertFalse(self.address.is_personal)

    def test_referee(self):
        referee = make_referee("anna")
        referee.address = self.address
        referee.save()
        self.assertTrue(self.address.is_personal)
        self.assertTrue(self.address.is_used())
        self.assertFalse(self.address.is_used(except_referee=referee))
        self.assertTrue(self.address.is_used(except_referee=make_referee("ben")))

    def test_location(self):
        Location.objects.create(name="Dojo", address=self.address)
        self.assertTrue(self.address.is_used())
        self.assertFalse(self.address.is_personal)

    def test_accommodation(self):
        location = Location.objects.create(name="Dojo", address=make_address())
        event = Event.create(name="Open", start=timezone.now(), location=location)
        Accommodation.objects.create(event=event, name="Hotel", address=self.address)
        self.assertTrue(self.address.is_used())

    def test_examination(self):
        Examination.create(
            make_referee("anna"),
            license=RefereeLicense.objects.get(name="Regional"),
            date=date(2024, 1, 1),
            address=self.address,
        )
        self.assertTrue(self.address.is_used())


class TestDeleteUnused(TestCase):
    def test_deletes_unused_address(self):
        address = make_address()
        Address.objects.delete_unused(address.pk)
        self.assertFalse(Address.objects.filter(pk=address.pk).exists())

    def test_keeps_used_address(self):
        address = make_address()
        Location.objects.create(name="Dojo", address=address)
        Address.objects.delete_unused(address.pk)
        self.assertTrue(Address.objects.filter(pk=address.pk).exists())

    def test_missing_address(self):
        Address.objects.delete_unused(0)
