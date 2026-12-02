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
