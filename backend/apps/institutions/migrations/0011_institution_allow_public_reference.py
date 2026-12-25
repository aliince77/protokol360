# Generated manually for allow_public_reference

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("institutions", "0010_supportfeedback"),
    ]

    operations = [
        migrations.AddField(
            model_name="institution",
            name="allow_public_reference",
            field=models.BooleanField(db_index=True, default=False),
        ),
    ]
