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
    manager_first_name = models.CharField(max_length=150, blank=True)
    manager_last_name = models.CharField(max_length=150, blank=True)
    manager_title = models.CharField(max_length=150, blank=True)
    manager_phone = models.CharField(max_length=20, blank=True)
    manager_email = models.EmailField(blank=True)
    sysadmin_first_name = models.CharField(max_length=150, blank=True)
    sysadmin_last_name = models.CharField(max_length=150, blank=True)
    sysadmin_title = models.CharField(max_length=150, blank=True)
    sysadmin_phone = models.CharField(max_length=20, blank=True)
    sysadmin_email = models.EmailField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    is_active = models.BooleanField(default=True, db_index=True)

    class Meta:
        db_table = "institutions"
        ordering = ['name']

    def __str__(self):
        return self.short_name or self.name
