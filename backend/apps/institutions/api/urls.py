from django.urls import include, path
from rest_framework.routers import SimpleRouter

from apps.institutions.api.views import (
    InstitutionRequestViewSet,
    InstitutionViewSet,
    PlatformReviewViewSet,
    PublicInstitutionRequestCreateView,
    PublicShowcaseAPIView,
    SupportFeedbackViewSet,
)

requests_router = SimpleRouter()
requests_router.register("", InstitutionRequestViewSet, basename="institution-request")

reviews_router = SimpleRouter()
reviews_router.register("", PlatformReviewViewSet, basename="platform-review")

feedbacks_router = SimpleRouter()
feedbacks_router.register("", SupportFeedbackViewSet, basename="support-feedback")

router = SimpleRouter()
router.register("", InstitutionViewSet, basename="institution")

urlpatterns = [
    path(
        "public-showcase/",
        PublicShowcaseAPIView.as_view(),
        name="institution-public-showcase",
    ),
    path(
        "requests/public/",
        PublicInstitutionRequestCreateView.as_view(),
        name="institution-request-public",
    ),
    path("requests/", include(requests_router.urls)),
    path("reviews/", include(reviews_router.urls)),
    path("feedbacks/", include(feedbacks_router.urls)),
] + router.urls
