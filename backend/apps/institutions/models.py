from django.db import models


class Institution(models.Model):
    name = models.CharField(max_length=255, unique=True)
    short_name = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    landline_1 = models.CharField(max_length=20, blank=True)
    landline_2 = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    address = models.TextField(blank=True)
    logo = models.ImageField(upload_to="institutions/", blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "institutions"
        ordering = ['name']

    def __str__(self):
        return self.short_name or self.name


class InstitutionRequest(models.Model):
    APPLICANT_TYPES = (
        ("institution", "Kamu Kurumu / Kuruluş"),
        ("company", "Şirket / Özel Kuruluş"),
        ("individual", "Şahıs / Bireysel"),
    )
    STATUS_CHOICES = (
        ("pending", "Beklemede"),
        ("approved", "Onaylandı"),
        ("rejected", "Reddedildi"),
    )

    applicant_type = models.CharField(
        max_length=20, choices=APPLICANT_TYPES, default="institution"
    )
    organization_name = models.CharField(max_length=255)
    short_name = models.CharField(max_length=100, blank=True)
    phone = models.CharField(max_length=20, blank=True)
    landline = models.CharField(max_length=20, blank=True)
    organization_email = models.EmailField(blank=True)
    address = models.TextField(blank=True)

    contact_first_name = models.CharField(max_length=150)
    contact_last_name = models.CharField(max_length=150)
    contact_title = models.CharField(max_length=150, blank=True)
    contact_phone = models.CharField(max_length=20)
    contact_email = models.EmailField()
    notes = models.TextField(blank=True)

    status = models.CharField(
        max_length=20, choices=STATUS_CHOICES, default="pending", db_index=True
    )
    rejection_reason = models.TextField(blank=True)
    created_institution = models.ForeignKey(
        Institution,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="origin_requests",
    )
    reviewed_by = models.ForeignKey(
        "accounts.User",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="reviewed_institution_requests",
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "institution_requests"
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.organization_name} ({self.get_status_display()})"
