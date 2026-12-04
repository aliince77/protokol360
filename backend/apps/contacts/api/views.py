from .serializers import ContactSerializer
from apps.contacts.models import Contact, ContactCategory
from apps.institutions.models import Institution
from rest_framework import viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView


class ContactOptionsAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        institutions = Institution.objects.order_by("name").values(
            "id", "name", "is_active"
        )
        categories = ContactCategory.objects.order_by("name").values("id", "name")

        return Response(
            {
                "institutions": list(institutions),
                "categories": list(categories),
            }
        )


class ContactViewSet(viewsets.ModelViewSet):
    queryset = Contact.objects.select_related("institution").all()
    serializer_class = ContactSerializer
    permission_classes = [IsAuthenticated]
