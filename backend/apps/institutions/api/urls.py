from rest_framework.routers import SimpleRouter

from apps.institutions.api.views import InstitutionViewSet

router = SimpleRouter()
router.register("", InstitutionViewSet, basename="institution")

urlpatterns = router.urls
