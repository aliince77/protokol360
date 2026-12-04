from .serializers import ContactSerializer
from apps.contacts.models import Contact, ContactCategory
from apps.institutions.models import Institution
from rest_framework import serializers, status, viewsets
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView


class ContactOptionCreateSerializer(serializers.Serializer):
    type = serializers.ChoiceField(choices=["institution", "category"])
    name = serializers.CharField(max_length=255, trim_whitespace=True)

    def validate(self, attrs):
        if attrs["type"] == "category" and len(attrs["name"]) > 100:
            raise serializers.ValidationError(
                {"name": "Kategori adı en fazla 100 karakter olabilir."}
            )
        return attrs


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

    def post(self, request):
        serializer = ContactOptionCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        option_type = serializer.validated_data["type"]
        name = serializer.validated_data["name"]

        if option_type == "institution":
            option, created = Institution.objects.get_or_create(
                name__iexact=name,
                defaults={"name": name},
            )
            data = {
                "id": option.pk,
                "name": option.name,
                "is_active": option.is_active,
            }
        else:
            option, created = ContactCategory.objects.get_or_create(
                name__iexact=name,
                defaults={"name": name},
            )
            data = {"id": option.pk, "name": option.name}

        return Response(
            data,
            status=status.HTTP_201_CREATED if created else status.HTTP_200_OK,
        )


class ContactViewSet(viewsets.ModelViewSet):
    queryset = Contact.objects.select_related("institution").all()
    serializer_class = ContactSerializer
    permission_classes = [IsAuthenticated]
