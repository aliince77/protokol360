from .serializers import ContactSerializer
from apps.contacts.models import Contact
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated


class ContactViewSet(viewsets.ModelViewSet):
    queryset = Contact.objects.select_related("institution").all()
    serializer_class = ContactSerializer
    permission_classes = [IsAuthenticated]
