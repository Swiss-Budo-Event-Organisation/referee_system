from django.db import migrations


class Migration(migrations.Migration):
    dependencies = [
        ("competition", "0013_invited_referee_roles"),
        ("referee", "0010_referee_optional_phone_mobile"),
    ]

    operations = [
        migrations.DeleteModel(
            name="RefereeRole",
        ),
    ]
