from django.contrib import admin
from django.contrib.auth.admin import UserAdmin

from .models import User


@admin.register(User)
class CustomUserAdmin(UserAdmin):
    fieldsets = UserAdmin.fieldsets + (
        ("Kurum Bilgileri", {"fields": ("institution",
                                        "title",
                                        "phone",
                                        "mobile_phone",
                                        "extension_number",)}),)
    list_display = ('username', 'first_name', 'last_name', 'title',
                    'email', 'institution', 'is_active')
    search_fields = ('username', 'first_name', 'last_name',
                     'email', 'institution__name')
    list_filter = ('is_staff', 'is_active', 'institution')
