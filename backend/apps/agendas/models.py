from django.db import models


class AgendaItem(models.Model):
    PRIORITIES = [
        ('low', 'Low'),
        ('medium', 'Medium'),
        ('high', 'High'),
    ]

    title = models.CharField(max_length=255)
    description = models.TextField(blank=True)
    start_datetime = models.DateTimeField()
    end_datetime = models.DateTimeField(null=True, blank=True)
    priority = models.CharField(
        max_length=10, choices=PRIORITIES, default='medium')
    meeting = models.ForeignKey(
        'meetings.Meeting', on_delete=models.SET_NULL, null=True, blank=True, related_name='agenda_items')
    owner_institution = models.ForeignKey(
        'institutions.Institution',
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='owned_agenda_items',
    )
    completed = models.BooleanField(default=False)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ['start_datetime']

    def __str__(self):
        return self.title
