from .serializers import ContactSerializer
from apps.accounts.rbac import (
    CanManageContacts,
    IsApplicationUser,
    is_system_admin,
    scope_to_institution,
)
from apps.contacts.models import Contact, ContactCategory
from apps.institutions.models import Institution
from rest_framework import serializers, status, viewsets
from rest_framework.permissions import SAFE_METHODS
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
    permission_classes = [IsApplicationUser]

    def get_permissions(self):
        permissions = super().get_permissions()
        if self.request.method not in SAFE_METHODS:
            permissions.append(CanManageContacts())
        return permissions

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
            if not is_system_admin(request.user):
                return Response(
                    {
                        "detail": (
                            "Kurum kaydı oluşturma yetkisi yalnızca "
                            "Sistem Yöneticisindedir."
                        )
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )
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
    queryset = Contact.objects.select_related(
        "institution", "owner_institution"
    ).all()
    serializer_class = ContactSerializer

    def get_permissions(self):
        permissions = [IsApplicationUser()]
        if self.request.method not in SAFE_METHODS:
            permissions.append(CanManageContacts())
        return permissions

    def get_queryset(self):
        return scope_to_institution(
            super().get_queryset(),
            self.request.user,
            "owner_institution_id",
        )

    def perform_create(self, serializer):
        if is_system_admin(self.request.user):
            serializer.save()
        else:
            serializer.save(owner_institution=self.request.user.institution)

    def perform_update(self, serializer):
        if is_system_admin(self.request.user):
            serializer.save()
        else:
            serializer.save(owner_institution=self.request.user.institution)
