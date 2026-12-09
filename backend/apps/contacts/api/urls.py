from rest_framework.routers import SimpleRouter
from django.urls import path
from .views import ContactCategoryViewSet, ContactOptionsAPIView, ContactViewSet


router = SimpleRouter()
router.register(r"categories", ContactCategoryViewSet, basename="contact-category")
router.register(r"", ContactViewSet, basename="contact")

urlpatterns = [
    path("options/", ContactOptionsAPIView.as_view(), name="contact-options"),
    *router.urls,
]
