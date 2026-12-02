from django.db import models


class CallLog(models.Model):
    CALL_TYPES = [
        ('incoming', 'Gelen Arama'),
        ('outgoing', 'Giden Arama'),
    ]
    STATUS_CHOICES = [
        ('completed', 'Tamamlandı'),
        ('pending', 'Bekliyor'),
        ('callback', 'Geri Aranacak'),
    ]
    contact = models.ForeignKey(
        'contacts.Contact', on_delete=models.CASCADE, related_name='calls')
    created_by = models.ForeignKey(
        'accounts.User', on_delete=models.PROTECT)

    call_type = models.CharField(max_length=20, choices=CALL_TYPES)
    status = models.CharField(
        max_length=20, choices=STATUS_CHOICES, default='pending')
    subject = models.CharField(max_length=255, blank=True, null=True)
    note = models.TextField(blank=True, null=True)
    callback_at = models.DateTimeField(blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        verbose_name = "Çağrı Kaydı"
        verbose_name_plural = "Çağrı Kayıtları"
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.contact.name} - {self.call_type} - {self.created_at}"
