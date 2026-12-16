import json
import logging

from django.conf import settings

logger = logging.getLogger(__name__)


def is_web_push_enabled() -> bool:
    return bool(
        getattr(settings, "VAPID_PUBLIC_KEY", "")
        and getattr(settings, "VAPID_PRIVATE_KEY", "")
    )


def send_web_push_to_users(user_ids, title: str, body: str = "", url: str = "/chat") -> None:
    """Best-effort Web Push delivery to all registered browsers/PWAs for user_ids."""
    if not is_web_push_enabled():
        return

    ids = [uid for uid in set(user_ids) if uid]
    if not ids:
        return

    try:
        from pywebpush import WebPushException, webpush
    except ImportError:
        logger.debug("pywebpush not installed; skipping web push")
        return

    from django.db.models import Count

    from apps.notifications.models import Notification, PushSubscription

    subscriptions = list(PushSubscription.objects.filter(user_id__in=ids))
    if not subscriptions:
        return

    unread_counts = dict(
        Notification.objects.filter(recipient_id__in=ids, is_read=False)
        .values("recipient_id")
        .annotate(total=Count("id"))
        .values_list("recipient_id", "total")
    )
    vapid_private_key = settings.VAPID_PRIVATE_KEY
    vapid_claims = {"sub": getattr(settings, "VAPID_SUBJECT", "mailto:bilgi.protokol360@gmail.com")}
    stale_ids = []

    for sub in subscriptions:
        payload = json.dumps(
            {
                "title": title,
                "body": body or "Yeni bir bildiriminiz var.",
                "url": url or "/chat",
                "unread_count": unread_counts.get(sub.user_id, 1),
            }
        )
        try:
            webpush(
                subscription_info={
                    "endpoint": sub.endpoint,
                    "keys": {
                        "p256dh": sub.p256dh,
                        "auth": sub.auth,
                    },
                },
                data=payload,
                vapid_private_key=vapid_private_key,
                vapid_claims=dict(vapid_claims),
                ttl=86400,
            )
        except WebPushException as exc:
            status_code = getattr(getattr(exc, "response", None), "status_code", None)
            if status_code in (404, 410):
                stale_ids.append(sub.pk)
            else:
                logger.warning("WebPush failed for user=%s: %s", sub.user_id, exc)
        except Exception as exc:
            logger.warning("Unexpected WebPush error for user=%s: %s", sub.user_id, exc)

    if stale_ids:
        PushSubscription.objects.filter(pk__in=stale_ids).delete()
