from django.urls import path
from rest_framework.routers import SimpleRouter

from apps.chat.api.views import (
    ChatMessagesView,
    ChatPeersView,
    ChatTemplateViewSet,
)

router = SimpleRouter()
router.register(r"templates", ChatTemplateViewSet, basename="chat-template")

urlpatterns = [
    path("peers/", ChatPeersView.as_view(), name="chat-peers"),
    path("messages/", ChatMessagesView.as_view(), name="chat-messages"),
    *router.urls,
]
