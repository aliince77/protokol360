from rest_framework.routers import SimpleRouter
from django.urls import path
from .views import ContactOptionsAPIView, ContactViewSet


router = SimpleRouter()
router.register(r"", ContactViewSet, basename="contact")

urlpatterns = [
    path("options/", ContactOptionsAPIView.as_view(), name="contact-options"),
    *router.urls,
]
