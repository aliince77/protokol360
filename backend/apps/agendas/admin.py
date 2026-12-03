from django.contrib import admin

from .models import AgendaItem


@admin.register(AgendaItem)
class AgendaItemAdmin(admin.ModelAdmin):
    list_display = ['title', 'start_datetime',
                    'end_datetime', 'priority', 'completed']
    list_filter = ['priority', 'completed']
    search_fields = ['title', 'description']
