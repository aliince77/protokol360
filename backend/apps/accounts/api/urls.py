from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import MeAPIView, UserManagementViewSet

router = SimpleRouter()
router.register("users", UserManagementViewSet, basename="managed-user")


urlpatterns = [
    path("me/", MeAPIView.as_view(), name="me"),
    *router.urls,
]
