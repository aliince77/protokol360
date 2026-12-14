from django.db import models


class OfficialNote(models.Model):
    PRIORITIES = (
        ("normal", "Normal"),
        ("urgent", "Acil"),
    )

    title = models.CharField(max_length=255)
    content = models.TextField(blank=True, default="")
    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.PROTECT,
        related_name="official_notes",
    )
    created_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.PROTECT,
        related_name="created_official_notes",
    )
    related_contact = models.ForeignKey(
        "contacts.Contact",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="official_notes",
    )
    related_meeting = models.ForeignKey(
        "meetings.Meeting",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="official_notes",
    )
    priority = models.CharField(
        max_length=20, choices=PRIORITIES, default="normal"
    )
    is_pinned = models.BooleanField(default=False)
    is_resolved = models.BooleanField(default=False)
    resolved_at = models.DateTimeField(null=True, blank=True)
    resolution_note = models.CharField(max_length=255, blank=True)
    remind_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Makam Notu"
        verbose_name_plural = "Makam Notları"
        ordering = ["is_resolved", "-is_pinned", "-priority", "-created_at"]

    def __str__(self):
        return self.title
