from datetime import timedelta

from django.utils import timezone
from rest_framework_simplejwt.authentication import JWTAuthentication

from apps.auditlogs.context import get_client_ip, get_user_agent, set_audit_context


class AuditJWTAuthentication(JWTAuthentication):
    """Authenticate JWT requests while populating audit context and last_seen_at."""

    def authenticate(self, request):
        result = super().authenticate(request)
        if result is None:
            return None

        user, token = result
        set_audit_context(
            user=user,
            ip_address=get_client_ip(request),
            user_agent=get_user_agent(request),
        )

        now = timezone.now()
        if user.last_seen_at is None or (now - user.last_seen_at) >= timedelta(seconds=60):
            user.__class__.objects.filter(pk=user.pk).update(last_seen_at=now)
            user.last_seen_at = now

        return user, token
