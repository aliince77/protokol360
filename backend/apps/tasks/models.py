from django.db import models


class Task(models.Model):

    PRIORITIES = (
        ('low', 'Düşük'),
        ('medium', 'Orta'),
        ('high', 'Yüksek'),
        ('critical', 'Kritik'),
    )
    STATUS_CHOICES = (
        ('pending', 'Beklemede'),
        ('in_progress', 'Devam Ediyor'),
        ('completed', 'Tamamlandı'),
        ('cancelled', 'İptal Edildi'),
    )

    title = models.CharField(max_length=255)
    description = models.TextField(blank=True, null=True)
    assigned_to = models.ForeignKey(
        'accounts.User', on_delete=models.PROTECT, related_name='assigned_tasks', null=True, blank=True)

    created_by = models.ForeignKey(
        'accounts.User', on_delete=models.PROTECT, related_name='created_tasks')

    institution = models.ForeignKey(
        'institutions.Institution', on_delete=models.PROTECT)

    priority = models.CharField(
        max_length=20, choices=PRIORITIES, default='medium')

    status = models.CharField(
        max_length=20, choices=STATUS_CHOICES, default='pending')

    due_date = models.DateField(null=True, blank=True)
    progress_percent = models.PositiveSmallIntegerField(default=0)
    accepted_at = models.DateTimeField(null=True, blank=True)
    accepted_by = models.ForeignKey(
        'accounts.User',
        on_delete=models.SET_NULL,
        related_name='accepted_tasks',
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = 'Görev'
        verbose_name_plural = 'Görevler'
        ordering = ['status', '-created_at']

    def __str__(self):
        return self.title


class TaskComment(models.Model):
    task = models.ForeignKey(
        Task, on_delete=models.CASCADE, related_name='comments')
    author = models.ForeignKey(
        'accounts.User', on_delete=models.PROTECT, related_name='task_comments')
    parent = models.ForeignKey(
        'self', on_delete=models.SET_NULL, null=True, blank=True, related_name='replies')
    progress_percent = models.PositiveSmallIntegerField(null=True, blank=True)
    comment = models.TextField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = 'Görev Yorumu'
        verbose_name_plural = 'Görev Yorumları'
        ordering = ['-created_at']

    def __str__(self):
        return f'Yorum {self.id} - {self.task.title}'
