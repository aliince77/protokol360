from django.urls import include, path
from rest_framework.routers import SimpleRouter

from apps.institutions.api.views import (
    InstitutionRequestViewSet,
    InstitutionViewSet,
    PublicInstitutionRequestCreateView,
)

requests_router = SimpleRouter()
requests_router.register("", InstitutionRequestViewSet, basename="institution-request")

router = SimpleRouter()
router.register("", InstitutionViewSet, basename="institution")

urlpatterns = [
    path(
        "requests/public/",
        PublicInstitutionRequestCreateView.as_view(),
        name="institution-request-public",
    ),
    path("requests/", include(requests_router.urls)),
] + router.urls
