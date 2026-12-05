from rest_framework.routers import SimpleRouter

from apps.official_notes.api.views import OfficialNoteViewSet

router = SimpleRouter()
router.register("", OfficialNoteViewSet, basename="official-note")

urlpatterns = router.urls
