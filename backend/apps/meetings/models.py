from django.db import models
from django.utils import timezone


class Meeting(models.Model):
    ENTRY_TYPES = [
        ('meeting', 'Toplantı'),
        ('event', 'Etkinlik'),
    ]
    STATUS_CHOICES = [
        ('planned', 'Planlandı'),
        ('in_progress', 'Devam Ediyor'),
        ('completed', 'Tamamlanan'),
        ('cancelled', 'İptal Edildi'),
    ]
    entry_type = models.CharField(
        max_length=20, choices=ENTRY_TYPES, default='meeting')
    title = models.CharField(max_length=255)
    institution = models.ForeignKey(
        'institutions.Institution', on_delete=models.SET_NULL, null=True, blank=True, related_name='meetings')
    location = models.CharField(max_length=255, blank=True, null=True)
    agenda = models.TextField(blank=True, null=True)
    notes = models.TextField(blank=True, null=True)
    meeting_date = models.DateField()
    start_time = models.DateTimeField()
    end_time = models.DateTimeField()
    status = models.CharField(
        max_length=20, choices=STATUS_CHOICES, default='planned')
    created_by = models.ForeignKey(
        'accounts.User', on_delete=models.PROTECT, null=True, blank=True, related_name='created_meetings')
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return self.title


class MeetingParticipant(models.Model):
    meeting = models.ForeignKey(
        Meeting, on_delete=models.CASCADE, related_name='participants')
    contact = models.ForeignKey(
        'contacts.Contact', on_delete=models.CASCADE, related_name='meeting_participations')
    joined_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.contact} - {self.meeting}"


def auto_complete_expired_meetings() -> int:
    """Mark planned or in-progress meetings whose end_time has passed as completed."""
    now = timezone.now()
    return Meeting.objects.filter(
        status__in=["planned", "in_progress"],
        end_time__lt=now,
    ).update(status="completed", updated_at=now)
