from rest_framework.routers import SimpleRouter

from apps.calls.api.views import CallLogViewSet

router = SimpleRouter()
router.register("", CallLogViewSet, basename="call")

urlpatterns = router.urls
