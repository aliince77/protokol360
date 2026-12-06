from django.db.models.signals import post_delete, post_save
from django.dispatch import receiver

from apps.auditlogs.context import get_audit_context, record_audit_log

TRACKED_MODELS: dict[str, str] = {
    "accounts.User": "Kullanıcı",
    "institutions.Institution": "Kurum",
    "contacts.Contact": "Rehber Kişisi",
    "calls.CallLog": "Arama Kaydı",
    "meetings.Meeting": "Toplantı / Etkinlik",
    "agendas.AgendaItem": "Ajanda Kaydı",
    "tasks.Task": "Görev",
    "official_notes.OfficialNote": "Makam Notu",
}

IGNORED_USER_UPDATE_FIELDS = frozenset(
    {
        "last_seen_at",
        "last_login",
        "email_otp_code",
        "email_otp_expires_at",
    }
)


def _resolve_institution(instance):
    if instance.__class__._meta.label == "institutions.Institution":
        return instance
    inst = getattr(instance, "institution", None)
    if inst is not None:
        return inst
    return None


@receiver(post_save)
def audit_post_save(sender, instance, created, update_fields=None, **kwargs):
    label = sender._meta.label
    if label not in TRACKED_MODELS:
        return

    if (
        not created
        and label == "accounts.User"
        and update_fields is not None
        and set(update_fields).issubset(IGNORED_USER_UPDATE_FIELDS)
    ):
        return

    ctx_user, _, _ = get_audit_context()
    if ctx_user is None:
        # Skip uncontextualized system/fixture/migration writes unless explicitly logged.
        return

    model_label = TRACKED_MODELS[label]
    action = "create" if created else "update"
    obj_repr = str(instance)[:255]
    verb = "oluşturuldu" if created else "güncellendi"
    record_audit_log(
        action=action,
        model_name=model_label,
        object_id=str(instance.pk),
        object_repr=obj_repr,
        description=f"{model_label} ({obj_repr}) {verb}.",
        institution=_resolve_institution(instance),
    )


@receiver(post_delete)
def audit_post_delete(sender, instance, **kwargs):
    label = sender._meta.label
    if label not in TRACKED_MODELS:
        return

    ctx_user, _, _ = get_audit_context()
    if ctx_user is None:
        return

    model_label = TRACKED_MODELS[label]
    obj_repr = str(instance)[:255]
    record_audit_log(
        action="delete",
        model_name=model_label,
        object_id=str(instance.pk),
        object_repr=obj_repr,
        description=f"{model_label} ({obj_repr}) silindi.",
        institution=_resolve_institution(instance),
    )
