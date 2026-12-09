import base64
from io import StringIO

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from django.core.management import call_command
from django.test import SimpleTestCase

from push.management.commands.vapid_keys import new_key_pair


def decode(value: str) -> bytes:
    return base64.urlsafe_b64decode(value + "=" * (-len(value) % 4))


class TestVapidKeys(SimpleTestCase):
    def test_key_pair_belongs_together(self):
        public, private = new_key_pair()
        self.assertNotIn("=", public + private)
        public_bytes, private_bytes = decode(public), decode(private)
        self.assertEqual(len(public_bytes), 65)
        self.assertEqual(len(private_bytes), 32)

        key = ec.derive_private_key(
            int.from_bytes(private_bytes, "big"), ec.SECP256R1()
        )
        derived = key.public_key().public_bytes(
            serialization.Encoding.X962,
            serialization.PublicFormat.UncompressedPoint,
        )
        self.assertEqual(derived, public_bytes)

    def test_every_pair_is_new(self):
        self.assertNotEqual(new_key_pair(), new_key_pair())

    def test_command_prints_the_lines_for_the_env_file(self):
        out = StringIO()
        call_command("vapid_keys", stdout=out)
        lines = out.getvalue().splitlines()
        self.assertEqual(
            [line.split("=", 1)[0] for line in lines],
            ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY"],
        )
        public, private = (line.split("=", 1)[1] for line in lines)
        self.assertEqual(len(decode(public)), 65)
        self.assertEqual(len(decode(private)), 32)
