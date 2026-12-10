from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("institutions", "0008_institution_institution_type_platformreview"),
    ]

    operations = [
        migrations.AddField(
            model_name="institution",
            name="website",
            field=models.CharField(blank=True, max_length=255),
        ),
        migrations.AddField(
            model_name="institutionrequest",
            name="website",
            field=models.CharField(blank=True, max_length=255),
        ),
    ]
