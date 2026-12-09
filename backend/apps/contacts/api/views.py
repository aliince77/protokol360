from django.db.models import Count, Q
from .serializers import ContactSerializer
from apps.accounts.rbac import (
    CanManageContacts,
    IsApplicationUser,
    is_system_admin,
    scope_to_institution,
)
from apps.contacts.models import Contact, ContactCategory
from apps.institutions.models import Institution
from rest_framework import filters, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.auditlogs.exporters import build_tabular_export_response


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


class ContactCategorySerializer(serializers.ModelSerializer):
    contact_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = ContactCategory
        fields = ["id", "name", "contact_count"]

    def validate_name(self, value):
        cleaned = " ".join((value or "").strip().split())
        if not cleaned:
            raise serializers.ValidationError("Kategori adı boş olamaz.")
        qs = ContactCategory.objects.filter(name__iexact=cleaned)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("Bu kategori adı zaten mevcut.")
        return cleaned


class ContactCategoryViewSet(viewsets.ModelViewSet):
    serializer_class = ContactCategorySerializer
    pagination_class = None

    def get_permissions(self):
        permissions = [IsApplicationUser()]
        if self.request.method not in SAFE_METHODS:
            permissions.append(CanManageContacts())
        return permissions

    def get_queryset(self):
        user = self.request.user
        if is_system_admin(user):
            return ContactCategory.objects.annotate(
                contact_count=Count("contact", distinct=True)
            ).order_by("name")
        return ContactCategory.objects.annotate(
            contact_count=Count(
                "contact",
                filter=Q(contact__owner_institution_id=user.institution_id),
                distinct=True,
            )
        ).order_by("name")

    def _ensure_safe_mutation(self, instance):
        user = self.request.user
        if is_system_admin(user):
            return None
        used_by_others = (
            Contact.objects.filter(category=instance)
            .exclude(owner_institution_id=user.institution_id)
            .exists()
        )
        if used_by_others:
            return Response(
                {
                    "detail": (
                        "Bu kategori başka kurumların rehber kayıtlarında "
                        "kullanıldığı için yalnızca Sistem Yöneticisi tarafından "
                        "düzenlenebilir veya silinebilir."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        return None

    def update(self, request, *args, **kwargs):
        instance = self.get_object()
        blocked = self._ensure_safe_mutation(instance)
        if blocked is not None:
            return blocked
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        blocked = self._ensure_safe_mutation(instance)
        if blocked is not None:
            return blocked
        return super().destroy(request, *args, **kwargs)


class ContactViewSet(viewsets.ModelViewSet):
    queryset = Contact.objects.select_related(
        "owner_institution", "category"
    ).all()
    serializer_class = ContactSerializer
    filter_backends = [filters.SearchFilter, filters.OrderingFilter]
    search_fields = [
        "first_name",
        "last_name",
        "title",
        "institution_name",
        "category__name",
        "email",
        "phone",
        "mobile_phone",
    ]
    ordering_fields = [
        "first_name",
        "last_name",
        "title",
        "institution_name",
        "category__name",
        "phone",
        "mobile_phone",
    ]
    ordering = ["first_name", "last_name"]

    def get_permissions(self):
        permissions = [IsApplicationUser()]
        if self.request.method not in SAFE_METHODS:
            permissions.append(CanManageContacts())
        return permissions

    def get_queryset(self):
        queryset = scope_to_institution(
            super().get_queryset(),
            self.request.user,
            "owner_institution_id",
        )
        category_id = (self.request.query_params.get("category") or "").strip()
        if category_id.isdigit():
            queryset = queryset.filter(category_id=int(category_id))
        is_favorite = (self.request.query_params.get("is_favorite") or "").strip().lower()
        if is_favorite == "true":
            queryset = queryset.filter(is_favorite=True)
        elif is_favorite == "false":
            queryset = queryset.filter(is_favorite=False)
        return queryset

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

    @action(detail=False, methods=["get"], url_path="export")
    def export(self, request):
        contacts = self.filter_queryset(self.get_queryset())
        headers = [
            "Ad Soyad",
            "Ünvan",
            "Kurum",
            "Kategori",
            "E-posta",
            "Telefon",
            "Cep Telefonu",
            "Durum",
        ]
        rows = [
            [
                " ".join(filter(None, [c.first_name, c.last_name])) or "-",
                c.title or "",
                c.institution_name or "",
                c.category.name if c.category else "",
                c.email or "",
                c.phone or "",
                c.mobile_phone or "",
                "Aktif" if c.is_active else "Pasif",
            ]
            for c in contacts
        ]
        return build_tabular_export_response(
            request,
            filename_stem="rehber",
            sheet_title="Rehber",
            headers=headers,
            rows=rows,
        )
