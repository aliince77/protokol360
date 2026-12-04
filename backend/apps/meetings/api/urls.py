from rest_framework.routers import SimpleRouter

from apps.meetings.api.views import MeetingViewSet

router = SimpleRouter()
router.register("", MeetingViewSet, basename="meeting")

urlpatterns = router.urls
