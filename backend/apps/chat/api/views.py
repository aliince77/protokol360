from django.db import transaction
from django.db.models import Count, Q
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.models import User
from apps.accounts.rbac import IsApplicationUser, SYSTEM_ADMIN
from apps.chat.api.serializers import (
    ChatMessageCreateSerializer,
    ChatMessageSerializer,
    ChatPeerSerializer,
    ChatTemplateSerializer,
)
from apps.chat.models import ChatMessage, ChatTemplate
from apps.notifications.models import Notification
from apps.notifications.push import send_web_push_to_users


def _require_institution(user: User):
    if not user.institution_id:
        raise PermissionDenied(
            "Kurum içi mesajlaşma için hesabınıza bir kurum tanımlanmış olmalıdır."
        )
    return user.institution


class ChatPeersView(APIView):
    permission_classes = [IsApplicationUser]

    def get(self, request):
        institution = _require_institution(request.user)
        peers = (
            User.objects.filter(institution=institution, is_active=True)
            .exclude(pk=request.user.pk)
            .exclude(is_superuser=True)
            .exclude(groups__name=SYSTEM_ADMIN)
            .prefetch_related("groups")
            .order_by("first_name", "last_name", "username")
            .distinct()
        )

        unread_rows = (
            ChatMessage.objects.filter(
                institution=institution,
                is_broadcast=False,
                recipient=request.user,
                is_read=False,
            )
            .values("sender_id")
            .annotate(total=Count("id"))
        )
        unread_map = {row["sender_id"]: row["total"] for row in unread_rows}

        peer_data = ChatPeerSerializer(
            peers, many=True, context={"request": request}
        ).data
        for item in peer_data:
            peer_id = item["id"]
            item["unread_count"] = unread_map.get(peer_id, 0)
            last_msg = (
                ChatMessage.objects.filter(
                    institution=institution,
                    is_broadcast=False,
                )
                .filter(
                    Q(sender=request.user, recipient_id=peer_id)
                    | Q(sender_id=peer_id, recipient=request.user)
                )
                .order_by("-created_at", "-id")
                .first()
            )
            item["last_message"] = last_msg.body[:80] if last_msg else ""
            item["last_message_at"] = (
                last_msg.created_at.isoformat() if last_msg else None
            )

        last_broadcast = (
            ChatMessage.objects.filter(
                institution=institution,
                is_broadcast=True,
            )
            .order_by("-created_at", "-id")
            .first()
        )

        return Response(
            {
                "peers": peer_data,
                "broadcast": {
                    "last_message": last_broadcast.body[:80] if last_broadcast else "",
                    "last_message_at": (
                        last_broadcast.created_at.isoformat()
                        if last_broadcast
                        else None
                    ),
                },
                "total_unread": sum(unread_map.values()),
            }
        )


class ChatMessagesView(APIView):
    permission_classes = [IsApplicationUser]

    def get(self, request):
        institution = _require_institution(request.user)
        channel = (request.query_params.get("channel") or "").strip().lower()
        peer_id = request.query_params.get("peer_id")

        if channel == "broadcast":
            messages = (
                ChatMessage.objects.filter(
                    institution=institution,
                    is_broadcast=True,
                )
                .select_related("sender", "recipient")
                .prefetch_related("sender__groups")
                .order_by("created_at", "id")[:200]
            )
            serializer = ChatMessageSerializer(messages, many=True)
            return Response(serializer.data)

        if not peer_id or not peer_id.isdigit():
            raise ValidationError(
                {"peer_id": "Sohbet kişisi seçilmelidir (peer_id veya channel=broadcast)."}
            )

        peer_pk = int(peer_id)
        if peer_pk == request.user.pk:
            raise ValidationError({"peer_id": "Kendinizle özel sohbet açılamaz."})

        peer_exists = (
            User.objects.filter(pk=peer_pk, institution=institution)
            .exclude(is_superuser=True)
            .exclude(groups__name=SYSTEM_ADMIN)
            .exists()
        )
        if not peer_exists:
            raise PermissionDenied("Bu kullanıcıyla mesajlaşma yetkiniz yok.")

        # Mark incoming direct messages from this peer as read
        ChatMessage.objects.filter(
            institution=institution,
            is_broadcast=False,
            sender_id=peer_pk,
            recipient=request.user,
            is_read=False,
        ).update(is_read=True)

        messages = (
            ChatMessage.objects.filter(
                institution=institution,
                is_broadcast=False,
            )
            .filter(
                Q(sender=request.user, recipient_id=peer_pk)
                | Q(sender_id=peer_pk, recipient=request.user)
            )
            .select_related("sender", "recipient")
            .prefetch_related("sender__groups")
            .order_by("created_at", "id")[:200]
        )
        serializer = ChatMessageSerializer(messages, many=True)
        return Response(serializer.data)

    @transaction.atomic
    def post(self, request):
        institution = _require_institution(request.user)
        serializer = ChatMessageCreateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        body = serializer.validated_data["body"]
        is_broadcast = serializer.validated_data["is_broadcast"]
        is_urgent = serializer.validated_data["is_urgent"]
        recipient_id = serializer.validated_data.get("recipient")
        recipient_ids = serializer.validated_data.get("recipient_ids") or []

        sender_name = (
            f"{request.user.first_name} {request.user.last_name}".strip()
            or request.user.username
        )

        if is_broadcast:
            msg = ChatMessage.objects.create(
                institution=institution,
                sender=request.user,
                recipient=None,
                is_broadcast=True,
                is_urgent=is_urgent,
                body=body,
            )
            peers = (
                User.objects.filter(institution=institution, is_active=True)
                .exclude(pk=request.user.pk)
                .exclude(is_superuser=True)
                .exclude(groups__name=SYSTEM_ADMIN)
                .values_list("id", flat=True)
                .distinct()
            )
            notif_title = (
                "Acil Kurum Duyurusu" if is_urgent else "Kurum İçi Ortak Mesaj"
            )
            Notification.objects.bulk_create(
                [
                    Notification(
                        recipient_id=uid,
                        institution=institution,
                        title=notif_title,
                        message=f"{sender_name}: {body[:140]}",
                        link="/chat",
                    )
                    for uid in peers
                ]
            )
            send_web_push_to_users(
                peers,
                title=notif_title,
                body=f"{sender_name}: {body[:140]}",
                url="/chat",
            )
            return Response(
                ChatMessageSerializer(msg).data,
                status=status.HTTP_201_CREATED,
            )

        target_ids: list[int] = []
        if recipient_id is not None:
            target_ids.append(recipient_id)
        for rid in recipient_ids:
            if rid not in target_ids:
                target_ids.append(rid)

        target_ids = [rid for rid in target_ids if rid != request.user.pk]
        if not target_ids:
            raise ValidationError(
                {"recipient": "En az bir kurum kullanıcısı seçilmelidir."}
            )

        valid_recipients = list(
            User.objects.filter(
                pk__in=target_ids,
                institution=institution,
                is_active=True,
            )
            .exclude(is_superuser=True)
            .exclude(groups__name=SYSTEM_ADMIN)
            .distinct()
        )
        if len(valid_recipients) != len(target_ids):
            raise ValidationError(
                {"recipient": "Seçilen alıcılardan biri kurumunuzda aktif değil."}
            )

        created_messages = [
            ChatMessage.objects.create(
                institution=institution,
                sender=request.user,
                recipient=rec,
                is_broadcast=False,
                is_urgent=is_urgent,
                body=body,
            )
            for rec in valid_recipients
        ]
        notif_title = (
            "Acil Kurum İçi Mesaj" if is_urgent else "Yeni Kurum İçi Mesaj"
        )
        Notification.objects.bulk_create(
            [
                Notification(
                    recipient=rec,
                    institution=institution,
                    title=notif_title,
                    message=f"{sender_name}: {body[:140]}",
                    link="/chat",
                )
                for rec in valid_recipients
            ]
        )
        send_web_push_to_users(
            [rec.pk for rec in valid_recipients],
            title=notif_title,
            body=f"{sender_name}: {body[:140]}",
            url="/chat",
        )

        if len(created_messages) == 1 and not recipient_ids:
            return Response(
                ChatMessageSerializer(created_messages[0]).data,
                status=status.HTTP_201_CREATED,
            )
        return Response(
            ChatMessageSerializer(created_messages, many=True).data,
            status=status.HTTP_201_CREATED,
        )


DEFAULT_CHAT_TEMPLATES = [
    "Şu an neredesiniz, makama ne zaman gelirsiniz? Bekleyen imzalar var.",
    "Bu mesajı Kaymakam/Müdür beye acil iletebilir misiniz?",
    "Anlaşıldı, teşekkürler.",
]


class ChatTemplateViewSet(viewsets.ModelViewSet):
    serializer_class = ChatTemplateSerializer
    permission_classes = [IsApplicationUser]
    pagination_class = None

    def get_queryset(self):
        return ChatTemplate.objects.filter(user=self.request.user)

    def perform_create(self, serializer):
        serializer.save(user=self.request.user)

    @action(detail=False, methods=["post"], url_path="seed-defaults")
    def seed_defaults(self, request):
        existing = set(
            ChatTemplate.objects.filter(user=request.user).values_list("text", flat=True)
        )
        to_create = [
            ChatTemplate(user=request.user, text=tpl)
            for tpl in DEFAULT_CHAT_TEMPLATES
            if tpl not in existing
        ]
        if to_create:
            ChatTemplate.objects.bulk_create(to_create)
        templates = ChatTemplate.objects.filter(user=request.user)
        return Response(
            ChatTemplateSerializer(templates, many=True).data,
            status=status.HTTP_200_OK,
        )
