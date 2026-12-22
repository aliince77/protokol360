import json

from django.db import transaction
from django.db.models import Count, Q
from django.http import HttpResponse
from .serializers import ContactSerializer
from apps.accounts.formatting import (
    format_tr_phone,
    normalize_tr_title,
    normalize_tr_upper,
)
from apps.accounts.rbac import (
    CanManageContacts,
    IsApplicationUser,
    is_system_admin,
    scope_to_institution,
)
from apps.contacts.importers import (
    MAPPING_TARGETS,
    extract_phones_from_text,
    is_repeated_header_or_non_person,
    normalize_phone_digits,
    parse_uploaded_tabular_file,
    split_full_name,
    suggest_column_mapping,
)
from apps.contacts.models import Contact, ContactCategory
from apps.institutions.models import Institution
from rest_framework import filters, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.permissions import SAFE_METHODS
from rest_framework.response import Response
from rest_framework.views import APIView
from apps.auditlogs.context import get_client_ip, get_user_agent, record_audit_log
from apps.auditlogs.exporters import build_tabular_export_response, build_xlsx_bytes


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

    @action(
        detail=False,
        methods=["get"],
        url_path="export",
        permission_classes=[IsApplicationUser, CanManageContacts],
    )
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
        export_format = (
            request.query_params.get("format")
            or request.query_params.get("export_format")
            or "xlsx"
        ).lower()
        record_audit_log(
            action="export",
            model_name="Rehber Dışa Aktarım",
            object_id="",
            object_repr=f"{len(rows)} kişi ({export_format})",
            description=f"Rehber listesi {export_format} formatında dışa aktarıldı ({len(rows)} kayıt).",
            user=request.user,
            institution=request.user.institution,
            ip_address=get_client_ip(request),
            user_agent=get_user_agent(request),
        )
        return build_tabular_export_response(
            request,
            filename_stem="rehber",
            sheet_title="Rehber",
            headers=headers,
            rows=rows,
        )

    @action(
        detail=False,
        methods=["get"],
        url_path="import-template",
        permission_classes=[IsApplicationUser, CanManageContacts],
    )
    def import_template(self, request):
        headers = [
            "Ad",
            "Soyad",
            "Ünvan",
            "Kurum",
            "Kategori",
            "Sabit Telefon",
            "Cep Telefonu",
            "E-posta",
            "Notlar",
        ]
        sample_rows = [
            [
                "Ahmet",
                "YILMAZ",
                "İlçe Müdürü",
                "Menteşe Kaymakamlığı",
                "Kamu Kurumları",
                "0 (252) 214 12 34",
                "0 (532) 123 45 67",
                "ahmet@ornek.gov.tr",
                "Örnek kayıt (yüklemeden önce silebilirsiniz)",
            ]
        ]
        xlsx_bytes = build_xlsx_bytes("Rehber Şablonu", headers, sample_rows)
        response = HttpResponse(
            xlsx_bytes,
            content_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        )
        response["Content-Disposition"] = 'attachment; filename="rehber_sablon.xlsx"'
        return response

    @action(
        detail=False,
        methods=["post"],
        url_path="import-preview",
        parser_classes=[MultiPartParser, FormParser],
    )
    def import_preview(self, request):
        uploaded_file = request.FILES.get("file")
        if uploaded_file is None:
            return Response(
                {"detail": "Lütfen bir Excel (.xlsx) veya CSV dosyası seçin."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            headers, data_rows = parse_uploaded_tabular_file(uploaded_file)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        raw_mapping = request.data.get("mapping")
        mapping = None
        if raw_mapping:
            try:
                parsed_mapping = json.loads(raw_mapping)
                if isinstance(parsed_mapping, list) and len(parsed_mapping) == len(headers):
                    mapping = [
                        m if m in MAPPING_TARGETS else "ignore" for m in parsed_mapping
                    ]
            except (TypeError, ValueError):
                mapping = None
        if mapping is None:
            mapping = suggest_column_mapping(headers)

        owner_inst_id = request.user.institution_id
        if is_system_admin(request.user):
            inst_param = (request.data.get("owner_institution") or "").strip()
            owner_inst_id = int(inst_param) if inst_param.isdigit() else None

        existing_qs = Contact.objects.all()
        if owner_inst_id is not None:
            existing_qs = existing_qs.filter(owner_institution_id=owner_inst_id)

        existing_by_phone: dict[str, int] = {}
        existing_by_name: dict[str, int] = {}
        for c in existing_qs.only("id", "first_name", "last_name", "phone", "mobile_phone"):
            full_key = f"{c.first_name} {c.last_name or ''}".strip().lower()
            if full_key:
                existing_by_name.setdefault(full_key, c.id)
            for p in (c.mobile_phone, c.phone):
                norm = normalize_phone_digits(p)
                if norm:
                    existing_by_phone.setdefault(norm, c.id)

        seen_phones_in_file: set[str] = set()
        seen_names_in_file: set[str] = set()
        preview_rows = []
        valid_count = 0
        duplicate_count = 0
        warning_count = 0

        for row_idx, row_cells in enumerate(data_rows, start=2):
            buckets: dict[str, list[str]] = {}
            for col_idx, target in enumerate(mapping):
                if target == "ignore":
                    continue
                val = row_cells[col_idx].strip() if col_idx < len(row_cells) else ""
                if val:
                    buckets.setdefault(target, []).append(val)

            first_name = normalize_tr_title(" ".join(buckets.get("first_name", [])))
            last_name = normalize_tr_upper(" ".join(buckets.get("last_name", [])))
            full_name_raw = " ".join(buckets.get("full_name", [])).strip()

            title = normalize_tr_title(" ".join(buckets.get("title", [])))
            institution_name = normalize_tr_title(
                " ".join(buckets.get("institution_name", []))
            )
            category_name = normalize_tr_title(
                " ".join(buckets.get("category_name", []))
            )
            email = " ".join(buckets.get("email", [])).strip().lower()
            note_parts = list(buckets.get("notes", []))

            if not first_name and full_name_raw:
                name_source = full_name_raw
                if " - " in full_name_raw:
                    left, right = [p.strip() for p in full_name_raw.split(" - ", 1)]
                    if left and right:
                        name_source = left
                        note_parts.append(right)
                first_name, parsed_last = split_full_name(name_source)
                if not last_name:
                    last_name = parsed_last

            landline_phone = ""
            mobile_phone = ""
            for p_raw in buckets.get("phone", []):
                l_num, m_num, extras = extract_phones_from_text(p_raw)
                if l_num and not landline_phone:
                    landline_phone = l_num
                elif m_num and not mobile_phone:
                    mobile_phone = m_num
                note_parts.extend(extras)

            for m_raw in buckets.get("mobile_phone", []):
                l_num, m_num, extras = extract_phones_from_text(m_raw)
                if m_num and not mobile_phone:
                    mobile_phone = m_num
                elif l_num and not landline_phone:
                    landline_phone = l_num
                note_parts.extend(extras)

            for a_raw in buckets.get("any_phone", []):
                l_num, m_num, extras = extract_phones_from_text(a_raw)
                if m_num and not mobile_phone:
                    mobile_phone = m_num
                if l_num and not landline_phone:
                    landline_phone = l_num
                note_parts.extend(extras)

            notes = " | ".join(dict.fromkeys(p for p in note_parts if p))[:1000]
            non_person_reason = is_repeated_header_or_non_person(row_cells, first_name)

            duplicate_id = None
            duplicate_reason = None
            phone_keys = [
                k
                for k in (
                    normalize_phone_digits(mobile_phone),
                    normalize_phone_digits(landline_phone),
                )
                if k
            ]
            name_key = f"{first_name} {last_name}".strip().lower()

            for pk in phone_keys:
                if pk in existing_by_phone:
                    duplicate_id = existing_by_phone[pk]
                    duplicate_reason = "Sistemde aynı telefon numarasıyla kayıtlı"
                    break
            if duplicate_id is None and name_key and name_key in existing_by_name:
                duplicate_id = existing_by_name[name_key]
                duplicate_reason = "Sistemde aynı ad soyadla kayıtlı"

            in_file_dup = False
            if duplicate_id is None and not non_person_reason:
                if any(pk in seen_phones_in_file for pk in phone_keys) or (
                    name_key and name_key in seen_names_in_file
                ):
                    in_file_dup = True
                    duplicate_reason = "Dosya içinde tekrarlanan kayıt"

            if not non_person_reason:
                for pk in phone_keys:
                    seen_phones_in_file.add(pk)
                if name_key:
                    seen_names_in_file.add(name_key)

            row_status = "ready"
            selected = True
            warning = non_person_reason
            if non_person_reason:
                row_status = "warning"
                selected = False
                warning_count += 1
            elif duplicate_id is not None or in_file_dup:
                row_status = "duplicate"
                warning = duplicate_reason
                selected = duplicate_id is not None  # in-file duplicate unselected by default
                if in_file_dup:
                    selected = False
                duplicate_count += 1
            else:
                valid_count += 1

            preview_rows.append(
                {
                    "row_number": row_idx,
                    "first_name": first_name[:100],
                    "last_name": last_name[:100],
                    "title": title[:100],
                    "institution_name": institution_name[:255],
                    "category_name": category_name[:100],
                    "phone": landline_phone[:20],
                    "mobile_phone": mobile_phone[:20],
                    "email": email[:254],
                    "notes": notes,
                    "status": row_status,
                    "warning": warning,
                    "duplicate_contact_id": duplicate_id,
                    "selected": selected,
                }
            )

        return Response(
            {
                "headers": headers,
                "mapping": mapping,
                "rows": preview_rows,
                "summary": {
                    "total": len(preview_rows),
                    "ready": valid_count,
                    "duplicates": duplicate_count,
                    "warnings": warning_count,
                },
            }
        )

    @action(detail=False, methods=["post"], url_path="import-commit")
    def import_commit(self, request):
        rows = request.data.get("rows")
        if not isinstance(rows, list) or len(rows) == 0:
            return Response(
                {"detail": "Aktarılacak en az bir kişi seçmelisiniz."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        duplicate_mode = request.data.get("duplicate_mode", "skip")
        if duplicate_mode not in ("skip", "update"):
            duplicate_mode = "skip"

        default_category = None
        default_cat_id = request.data.get("default_category")
        if default_cat_id is not None and str(default_cat_id).isdigit():
            default_category = ContactCategory.objects.filter(
                pk=int(default_cat_id)
            ).first()

        owner_institution_id = request.user.institution_id
        if is_system_admin(request.user):
            req_inst = request.data.get("owner_institution")
            if req_inst is not None and str(req_inst).isdigit():
                owner_institution_id = int(req_inst)
            else:
                owner_institution_id = None

        created_count = 0
        updated_count = 0
        skipped_count = 0
        category_cache: dict[str, ContactCategory] = {}

        with transaction.atomic():
            for row in rows:
                if not isinstance(row, dict):
                    skipped_count += 1
                    continue

                first_name = normalize_tr_title(row.get("first_name") or "")[:100]
                if not first_name:
                    skipped_count += 1
                    continue

                last_name = normalize_tr_upper(row.get("last_name") or "")[:100] or None
                title = normalize_tr_title(row.get("title") or "")[:100] or None
                institution_name = (
                    normalize_tr_title(row.get("institution_name") or "")[:255] or None
                )
                phone = format_tr_phone(row.get("phone") or "")[:20] or None
                mobile_phone = (
                    format_tr_phone(row.get("mobile_phone") or "")[:20] or None
                )
                email = (row.get("email") or "").strip().lower()[:254] or None
                notes = (row.get("notes") or "").strip() or None

                cat_obj = default_category
                cat_name = normalize_tr_title(row.get("category_name") or "")[:100]
                if cat_name:
                    key = cat_name.lower()
                    if key not in category_cache:
                        category_cache[key], _ = ContactCategory.objects.get_or_create(
                            name__iexact=cat_name,
                            defaults={"name": cat_name},
                        )
                    cat_obj = category_cache[key]

                dup_id = row.get("duplicate_contact_id")
                if dup_id:
                    if duplicate_mode == "skip":
                        skipped_count += 1
                        continue
                    existing = Contact.objects.filter(pk=dup_id).first()
                    if existing is not None and (
                        is_system_admin(request.user)
                        or existing.owner_institution_id == request.user.institution_id
                    ):
                        existing.first_name = first_name
                        existing.last_name = last_name
                        if title:
                            existing.title = title
                        if institution_name:
                            existing.institution_name = institution_name
                        if phone:
                            existing.phone = phone
                        if mobile_phone:
                            existing.mobile_phone = mobile_phone
                        if email:
                            existing.email = email
                        if notes:
                            existing.notes = notes
                        if cat_obj is not None:
                            existing.category = cat_obj
                        existing.save()
                        updated_count += 1
                        continue

                Contact.objects.create(
                    first_name=first_name,
                    last_name=last_name,
                    title=title,
                    institution_name=institution_name,
                    category=cat_obj,
                    phone=phone,
                    mobile_phone=mobile_phone,
                    email=email,
                    notes=notes,
                    owner_institution_id=owner_institution_id,
                    is_active=True,
                )
                created_count += 1

            record_audit_log(
                action="create",
                model_name="Rehber Toplu Aktarım",
                object_id="",
                object_repr=f"{created_count} eklendi, {updated_count} güncellendi",
                description=(
                    f"Excel/CSV ile rehbere {created_count} yeni kişi eklendi, "
                    f"{updated_count} kişi güncellendi, {skipped_count} satır atlandı."
                ),
                user=request.user,
                institution=request.user.institution,
                ip_address=get_client_ip(request),
                user_agent=get_user_agent(request),
            )

        return Response(
            {
                "created": created_count,
                "updated": updated_count,
                "skipped": skipped_count,
            },
            status=status.HTTP_200_OK,
        )
