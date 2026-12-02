from django.contrib import admin

from .models import CallLog


@admin.register(CallLog)
class CallLogAdmin(admin.ModelAdmin):
    list_display = ('contact', 'call_type', 'status',
                    'subject', 'created_by', 'created_at')
    list_filter = ('call_type', 'status', 'created_by')
    search_fields = ('contact__first_name', 'contact__last_name', 'subject',
                     'note', 'created_by__username')
    date_hierarchy = 'created_at'
