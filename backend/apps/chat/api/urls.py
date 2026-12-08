from django.urls import path

from apps.chat.api.views import ChatMessagesView, ChatPeersView

urlpatterns = [
    path("peers/", ChatPeersView.as_view(), name="chat-peers"),
    path("messages/", ChatMessagesView.as_view(), name="chat-messages"),
]
