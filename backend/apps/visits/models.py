from django.db import models


class Visit(models.Model):
    DIRECTION_INCOMING = "incoming"
    DIRECTION_OUTGOING = "outgoing"
    DIRECTION_CHOICES = [
        (DIRECTION_INCOMING, "Gelen Misafir"),
        (DIRECTION_OUTGOING, "Yapılan Ziyaret"),
    ]

    STATUS_PLANNED = "planned"
    STATUS_COMPLETED = "completed"
    STATUS_CANCELLED = "cancelled"
    STATUS_CHOICES = [
        (STATUS_PLANNED, "Planlandı"),
        (STATUS_COMPLETED, "Gerçekleşti"),
        (STATUS_CANCELLED, "İptal Edildi"),
    ]

    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.CASCADE,
        related_name="visits",
    )
    created_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_visits",
    )
    contact = models.ForeignKey(
        "contacts.Contact",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="visits",
    )
    direction = models.CharField(
        max_length=20,
        choices=DIRECTION_CHOICES,
        default=DIRECTION_INCOMING,
        db_index=True,
    )
    visitor_name = models.CharField(max_length=255)
    visitor_title = models.CharField(max_length=255, blank=True)
    phone = models.CharField(max_length=32, blank=True)
    guest_count = models.PositiveSmallIntegerField(default=1)
    visit_date = models.DateField(db_index=True)
    visit_time = models.TimeField(null=True, blank=True)
    location = models.CharField(max_length=255, blank=True)
    purpose = models.TextField(blank=True)
    notes = models.TextField(blank=True)
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default=STATUS_PLANNED,
        db_index=True,
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "visits"
        ordering = ["visit_date", "visit_time", "-created_at"]

    def __str__(self):
        return f"{self.get_direction_display()} - {self.visitor_name} ({self.visit_date})"
