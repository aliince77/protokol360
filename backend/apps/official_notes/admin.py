from django.contrib import admin

from apps.official_notes.models import OfficialNote


@admin.register(OfficialNote)
class OfficialNoteAdmin(admin.ModelAdmin):
    list_display = (
        "title",
        "institution",
        "priority",
        "is_pinned",
        "is_resolved",
        "remind_at",
        "created_at",
    )
    list_filter = ("priority", "is_pinned", "is_resolved", "institution")
    search_fields = ("title", "content")
