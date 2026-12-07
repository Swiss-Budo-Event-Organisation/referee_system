"""
The backend answers in the language the frontend asks for in Accept-Language,
and the German and French catalogues translate every message.

The catalogues have to be compiled first (manage.py compilemessages).
"""

import ast
import gettext
import re
from pathlib import Path

from django.conf import settings
from django.contrib.auth.models import Group
from django.test import SimpleTestCase
from django.urls import reverse
from django.utils import translation
from rest_framework import status
from rest_framework.test import APITestCase

from competition.models import Application
from helper.models import Address
from ref_sys.tests.factories import make_competition
from ref_sys.tests.factories import make_event
from ref_sys.tests.factories import make_user
from referee.models import Referee

PLACEHOLDER = re.compile(r"%\(\w+\)[sdr]")


class TestRequestLanguage(APITestCase):
    def unknown_form(self, language=None):
        headers = {"HTTP_ACCEPT_LANGUAGE": language} if language else {}
        response = self.client.get(
            reverse("form-guard"), {"purpose": "bogus"}, **headers
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        return response

    def test_english_by_default(self):
        response = self.unknown_form()
        self.assertEqual(response.data["detail"], "Unknown form.")
        self.assertEqual(response["Content-Language"], "en-gb")

    def test_german_and_french(self):
        for language, text in [
            ("de", "Unbekanntes Formular."),
            ("de-CH,de;q=0.9,en;q=0.8", "Unbekanntes Formular."),
            ("fr", "Formulaire inconnu."),
            ("fr-BE", "Formulaire inconnu."),
        ]:
            with self.subTest(language=language):
                self.assertEqual(self.unknown_form(language).data["detail"], text)

    def test_unsupported_language_falls_back_to_english(self):
        for language in ["it", "es-ES", "it-CH,rm;q=0.9"]:
            with self.subTest(language=language):
                response = self.unknown_form(language)
                self.assertEqual(response.data["detail"], "Unknown form.")

    def test_validation_errors_and_labels(self):
        admin = make_user("admin")
        admin.groups.add(Group.objects.get(name="Region 1 Admin"))
        self.client.force_authenticate(admin)
        event = make_event("Swiss Open")
        day = make_competition(event, admin.referee, ["Region 1"])
        Application.objects.create(user=admin.referee, competition=day)
        url = reverse("event-applications", args=[event.pk])
        for language, label in [("en", "Applied"), ("de", "Angemeldet")]:
            with self.subTest(language=language):
                response = self.client.get(url, HTTP_ACCEPT_LANGUAGE=language)
                self.assertEqual(response.data[0]["status_display"], label)

        response = self.client.get(
            reverse("event-list-past"),
            {"start_after": "soon"},
            HTTP_ACCEPT_LANGUAGE="fr",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.data["start_after"], ["Saisissez une date au format AAAA-MM-JJ."]
        )

        # Django REST framework's own messages are translated too.
        response = self.client.put(
            reverse("event-edit", args=[event.pk]),
            {"name": "Swiss Open", "competitions": []},
            format="json",
            HTTP_ACCEPT_LANGUAGE="fr",
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.data["competitions"]["non_field_errors"],
            ["Cette liste ne peut pas être vide."],
        )

    def test_login_errors(self):
        # Without a form token, so the login guard answers.
        response = self.client.post(
            "/_allauth/app/v1/auth/login",
            {"username": "nobody", "password": "wrong"},
            format="json",
            HTTP_ACCEPT_LANGUAGE="de",
        )
        error = response.json()["errors"][0]
        self.assertEqual(error["code"], "form_expired")
        self.assertTrue(error["message"].startswith("Dieses Formular ist abgelaufen."))


class TestModelLabels(SimpleTestCase):
    def test_translated_in_active_language(self):
        """The labels are looked up when shown, not when the models load."""
        for model, field, german in (
            (Referee, "dob", "Geburtsdatum"),
            (Address, "street", "Strasse"),
        ):
            label = model._meta.get_field(field).verbose_name
            with translation.override("de"):
                self.assertEqual(str(label), german)


def entries(path: Path):
    """
    The entries of a .po file: msgid, msgid_plural ("" unless plural), the
    translations (one, or one per plural form) and the flags.
    """
    for block in path.read_text(encoding="utf-8").split("\n\n"):
        fields, flags, key = {}, set(), None
        for line in block.splitlines():
            if line.startswith("#,"):
                flags.update(f.strip() for f in line[2:].split(","))
            elif line.startswith("#") or not line.strip():
                continue
            elif line.startswith('"'):
                fields[key] += ast.literal_eval(line)
            else:
                key, value = line.split(" ", 1)
                fields[key] = ast.literal_eval(value)
        if fields.get("msgid"):
            plural = fields.get("msgid_plural", "")
            if plural:
                forms = [
                    v for k, v in sorted(fields.items()) if k.startswith("msgstr[")
                ]
            else:
                forms = [fields.get("msgstr", "")]
            yield fields["msgid"], plural, forms, flags


def compiled_form(msgid, plural, forms):
    """The entry as gettext.GNUTranslations keys it."""
    if plural:
        return {(msgid, n): form for n, form in enumerate(forms)}
    return {msgid: forms[0]}


def catalogue(language, suffix):
    return Path(settings.LOCALE_PATHS[0]) / language / "LC_MESSAGES" / f"django{suffix}"


class TestCatalogues(SimpleTestCase):
    """
    Every message is translated, and the committed .mo files are compiled
    from the current .po files. After changing a text: makemessages, fill in
    the .po files, then compilemessages, and commit both.
    """

    def test_compiled(self):
        for language in ("de", "fr"):
            with self.subTest(language=language):
                with catalogue(language, ".mo").open("rb") as f:
                    compiled = gettext.GNUTranslations(f)._catalog
                compiled = {k: v for k, v in compiled.items() if k}
                expected = {}
                for msgid, plural, forms, _flags in entries(catalogue(language, ".po")):
                    expected.update(compiled_form(msgid, plural, forms))
                self.assertEqual(
                    compiled, expected, "The .mo file is outdated: run compilemessages."
                )

    def test_complete(self):
        for language in ("de", "fr"):
            path = catalogue(language, ".po")
            found = list(entries(path))
            self.assertGreater(len(found), 100, path)
            for msgid, plural, forms, flags in found:
                with self.subTest(language=language, msgid=msgid):
                    self.assertTrue(all(forms), "not translated")
                    self.assertNotIn("fuzzy", flags)
                    for form in forms:
                        self.assertEqual(
                            sorted(PLACEHOLDER.findall(plural or msgid)),
                            sorted(PLACEHOLDER.findall(form)),
                        )
