from rest_framework import serializers
from apps.contacts.models import Contact


class ContactSerializer(serializers.ModelSerializer):
    institution_name = serializers.CharField(
        source="institution.name",
        read_only=True,
        allow_null=True,
    )

    class Meta:
        model = Contact
        fields = '__all__'
