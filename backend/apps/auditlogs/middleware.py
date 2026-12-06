from apps.auditlogs.context import (
    clear_audit_context,
    get_client_ip,
    get_user_agent,
    set_audit_context,
)


class AuditContextMiddleware:
    """Capture request IP, user agent, and authenticated user for audit logging."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        clear_audit_context()
        user = getattr(request, "user", None)
        set_audit_context(
            user=user if getattr(user, "is_authenticated", False) else None,
            ip_address=get_client_ip(request),
            user_agent=get_user_agent(request),
        )
        try:
            return self.get_response(request)
        finally:
            clear_audit_context()
