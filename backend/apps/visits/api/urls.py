from rest_framework.routers import SimpleRouter

from apps.visits.api.views import VisitViewSet

router = SimpleRouter()
router.register("", VisitViewSet, basename="visit")

urlpatterns = router.urls
