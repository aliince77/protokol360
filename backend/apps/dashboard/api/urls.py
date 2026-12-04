from django.urls import path
from .views import DashboardAPIView, DashboardCalendarAPIView

urlpatterns = [
    path(
        "",
        DashboardAPIView.as_view(),
        name="dashboard"
    ),
    path(
        "calendar/",
        DashboardCalendarAPIView.as_view(),
        name="dashboard-calendar"
    ),
]
