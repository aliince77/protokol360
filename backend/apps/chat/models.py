from django.db import models


class ChatMessage(models.Model):
    institution = models.ForeignKey(
        "institutions.Institution",
        on_delete=models.CASCADE,
        related_name="chat_messages",
    )
    sender = models.ForeignKey(
        "accounts.User",
        on_delete=models.PROTECT,
        related_name="sent_chat_messages",
    )
    recipient = models.ForeignKey(
        "accounts.User",
        on_delete=models.PROTECT,
        related_name="received_chat_messages",
        null=True,
        blank=True,
    )
    is_broadcast = models.BooleanField(default=False)
    is_urgent = models.BooleanField(default=False)
    body = models.TextField()
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "chat_messages"
        ordering = ["created_at", "id"]
        indexes = [
            models.Index(fields=["institution", "is_broadcast", "created_at"]),
            models.Index(fields=["institution", "sender", "recipient", "created_at"]),
            models.Index(fields=["recipient", "is_read"]),
        ]

    def __str__(self):
        return f"ChatMessage({self.id}, sender={self.sender_id})"


class ChatTemplate(models.Model):
    user = models.ForeignKey(
        "accounts.User",
        on_delete=models.CASCADE,
        related_name="chat_templates",
    )
    text = models.CharField(max_length=300)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "chat_templates"
        ordering = ["id"]

    def __str__(self):
        return f"ChatTemplate({self.id}, user={self.user_id})"
