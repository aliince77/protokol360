from contextvars import ContextVar

_current_user: ContextVar[object | None] = ContextVar("audit_current_user", default=None)
_current_ip: ContextVar[str | None] = ContextVar("audit_current_ip", default=None)
_current_user_agent: ContextVar[str] = ContextVar("audit_current_user_agent", default="")


def get_client_ip(request) -> str | None:
    if request is None:
        return None
    forwarded_for = request.META.get("HTTP_X_FORWARDED_FOR")
    if forwarded_for:
        return forwarded_for.split(",")[0].strip() or None
    return request.META.get("REMOTE_ADDR") or None


def get_user_agent(request) -> str:
    if request is None:
        return ""
    return (request.META.get("HTTP_USER_AGENT") or "")[:255]


def set_audit_context(
    *,
    user=None,
    ip_address: str | None = None,
    user_agent: str | None = None,
) -> None:
    if user is not None:
        _current_user.set(user)
    if ip_address is not None:
        _current_ip.set(ip_address)
    if user_agent is not None:
        _current_user_agent.set(user_agent[:255])


def get_audit_context() -> tuple[object | None, str | None, str]:
    return _current_user.get(), _current_ip.get(), _current_user_agent.get()


def clear_audit_context() -> None:
    _current_user.set(None)
    _current_ip.set(None)
    _current_user_agent.set("")


def record_audit_log(
    *,
    action: str,
    model_name: str,
    object_id: str,
    object_repr: str = "",
    description: str = "",
    user=None,
    institution=None,
    ip_address: str | None = None,
    user_agent: str | None = None,
):
    from apps.auditlogs.models import AuditLog

    ctx_user, ctx_ip, ctx_ua = get_audit_context()
    actor = user if user is not None else ctx_user
    if actor is not None and not getattr(actor, "is_authenticated", True):
        actor = None

    resolved_institution = institution
    if resolved_institution is None and actor is not None:
        resolved_institution = getattr(actor, "institution", None)

    return AuditLog.objects.create(
        user=actor,
        institution=resolved_institution,
        action=action,
        model_name=model_name[:100],
        object_id=str(object_id)[:100],
        object_repr=(object_repr or "")[:255],
        description=description,
        ip_address=ip_address if ip_address is not None else ctx_ip,
        user_agent=(user_agent if user_agent is not None else ctx_ua)[:255],
    )
