from django.contrib import admin

from . models import Meeting, MeetingParticipant


class MeetingParticipantInline(admin.TabularInline):
    model = MeetingParticipant
    extra = 1


@admin.register(Meeting)
class MeetingAdmin(admin.ModelAdmin):
    list_display = ('title', 'institution', 'meeting_date',
                    'start_time', 'end_time', 'status')
    list_filter = ('status', 'meeting_date', 'institution')
    search_fields = ('title', 'institution__name',
                     'location', 'agenda', 'notes')
    inlines = [MeetingParticipantInline]


@admin.register(MeetingParticipant)
class MeetingParticipantAdmin(admin.ModelAdmin):
    list_display = ('contact', 'meeting', 'joined_at')
