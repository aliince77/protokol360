from django.contrib import admin


from .models import Contact, ContactCategory


@admin.register(Contact)
class ContactAdmin(admin.ModelAdmin):
    list_display = ("first_name", "last_name", "title", "institution_name", "email",
                    "phone", "mobile_phone", "is_favorite", "is_active", "category")
    list_filter = ("is_favorite", "is_active", "category")
    search_fields = ("first_name", "last_name", "institution_name", "mobile_phone", "email")
    ordering = ("last_name", "first_name")


@admin.register(ContactCategory)
class ContactCategoryAdmin(admin.ModelAdmin):
    list_display = ("name",)
    search_fields = ("name",)
