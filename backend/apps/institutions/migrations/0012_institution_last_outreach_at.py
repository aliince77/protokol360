# Generated manually for last_outreach_at

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("institutions", "0011_institution_allow_public_reference"),
    ]

    operations = [
        migrations.AddField(
            model_name="institution",
            name="last_outreach_at",
            field=models.DateTimeField(blank=True, null=True),
        ),
    ]
