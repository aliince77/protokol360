import uuid

from django.db import models
from django.contrib.auth.models import AbstractUser


class User(AbstractUser):
    uuid = models.UUIDField(
        default=uuid.uuid4,
        editable=False,
        unique=True
    )
    institution = models.ForeignKey(
        'institutions.Institution',
        on_delete=models.PROTECT,
        related_name='users',
        null=True,
        blank=True
    )

    phone = models.CharField(
        max_length=20,
        blank=True,
        null=True
    )
    extension_number = models.CharField(
        max_length=10,
        blank=True
    )
    title = models.CharField(
        max_length=150,
        blank=True
    )
    mobile_phone = models.CharField(
        max_length=20,
        blank=True
    )
    photo = models.ImageField(
        upload_to="users/",
        blank=True,
        null=True
    )
    department = models.CharField(max_length=150, blank=True)
    office_location = models.CharField(max_length=150, blank=True)
    address = models.TextField(blank=True)
    bio = models.TextField(blank=True)
    emergency_contact_name = models.CharField(max_length=150, blank=True)
    emergency_contact_phone = models.CharField(max_length=20, blank=True)
    must_change_password = models.BooleanField(default=False)
    email_otp_enabled = models.BooleanField(default=False)
    email_otp_code = models.CharField(max_length=128, blank=True)
    email_otp_expires_at = models.DateTimeField(null=True, blank=True)
    totp_secret = models.CharField(max_length=64, blank=True)
    totp_enabled = models.BooleanField(default=False)
    dashboard_preferences = models.JSONField(default=dict, blank=True)
    last_seen_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(
        auto_now_add=True
    )

    updated_at = models.DateTimeField(
        auto_now=True
    )

    class Meta:
        db_table = "users"

    def __str__(self):
        return self.get_full_name() or self.username
