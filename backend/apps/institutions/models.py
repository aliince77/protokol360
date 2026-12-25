from django.db import models


class Institution(models.Model):
    INSTITUTION_TYPES = (
        ("institution", "Kamu Kurumu / Kuruluş"),
        ("company", "Şirket / Özel Kuruluş"),
        ("individual", "Şahıs / Bireysel"),
    )

    name = models.CharField(max_length=255, unique=True)
    short_name = models.CharField(max_length=100, blank=True)
    institution_type = models.CharField(
        max_length=20,
        choices=INSTITUTION_TYPES,
        default="institution",
        db_index=True,
    )
    phone = models.CharField(max_length=20, blank=True)
    landline_1 = models.CharField(max_length=20, blank=True)
    landline_2 = models.CharField(max_length=20, blank=True)
    email = models.EmailField(blank=True)
    website = models.CharField(max_length=255, blank=True)
    address = models.TextField(blank=True)
    logo = models.ImageField(upload_to="institutions/", blank=True, null=True)
    allow_public_reference = models.BooleanField(default=False, db_index=True)
    last_outreach_at = models.DateTimeField(null=True, blank=True)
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
    website = models.CharField(max_length=255, blank=True)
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


class PlatformReview(models.Model):
    author = models.ForeignKey(
        "accounts.User",
        on_delete=models.CASCADE,
        related_name="platform_reviews",
    )
    institution = models.ForeignKey(
        Institution,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="platform_reviews",
    )
    rating = models.PositiveSmallIntegerField(default=5)
    comment = models.TextField(max_length=600)
    is_published = models.BooleanField(default=False, db_index=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "platform_reviews"
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.author} ({self.rating}/5)"


class SupportFeedback(models.Model):
    TYPE_REQUEST = "request"
    TYPE_SUGGESTION = "suggestion"
    TYPE_COMPLAINT = "complaint"
    TYPE_CHOICES = [
        (TYPE_REQUEST, "İstek"),
        (TYPE_SUGGESTION, "Öneri"),
        (TYPE_COMPLAINT, "Şikayet / Hata"),
    ]

    STATUS_NEW = "new"
    STATUS_REVIEWING = "reviewing"
    STATUS_RESOLVED = "resolved"
    STATUS_DISMISSED = "dismissed"
    STATUS_CHOICES = [
        (STATUS_NEW, "Yeni"),
        (STATUS_REVIEWING, "İnceleniyor"),
        (STATUS_RESOLVED, "Çözüldü"),
        (STATUS_DISMISSED, "Reddedildi"),
    ]

    author = models.ForeignKey(
        "accounts.User",
        on_delete=models.CASCADE,
        related_name="support_feedbacks",
    )
    institution = models.ForeignKey(
        Institution,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="support_feedbacks",
    )
    feedback_type = models.CharField(
        max_length=20,
        choices=TYPE_CHOICES,
        default=TYPE_SUGGESTION,
    )
    subject = models.CharField(max_length=160)
    description = models.TextField(max_length=2000)
    screenshot = models.ImageField(
        upload_to="feedbacks/",
        null=True,
        blank=True,
    )
    status = models.CharField(
        max_length=20,
        choices=STATUS_CHOICES,
        default=STATUS_NEW,
        db_index=True,
    )
    admin_note = models.TextField(max_length=1000, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "support_feedbacks"
        ordering = ["-created_at", "-id"]

    def __str__(self):
        return f"{self.get_feedback_type_display()}: {self.subject}"
