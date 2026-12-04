from rest_framework.routers import SimpleRouter

from apps.agendas.api.views import AgendaItemViewSet

router = SimpleRouter()
router.register("", AgendaItemViewSet, basename="agenda")

urlpatterns = router.urls
