from django.db import migrations, models


def copy_institution_names(apps, schema_editor):
    Contact = apps.get_model("contacts", "Contact")
    for contact in Contact.objects.select_related("institution").filter(
        institution_id__isnull=False
    ):
        if contact.institution and not contact.institution_name:
            contact.institution_name = contact.institution.name
            contact.save(update_fields=["institution_name"])


class Migration(migrations.Migration):

    dependencies = [
        ("contacts", "0002_contact_owner_institution"),
    ]

    operations = [
        migrations.AddField(
            model_name="contact",
            name="institution_name",
            field=models.CharField(blank=True, max_length=255, null=True),
        ),
        migrations.RunPython(copy_institution_names, migrations.RunPython.noop),
        migrations.RemoveField(
            model_name="contact",
            name="institution",
        ),
    ]
