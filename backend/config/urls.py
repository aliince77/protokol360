"""
URL configuration for config project.

The `urlpatterns` list routes URLs to views. For more information please see:
    https://docs.djangoproject.com/en/6.1/topics/http/urls/
Examples:
Function views
    1. Add an import:  from my_app import views
    2. Add a URL to urlpatterns:  path('', views.home, name='home')
Class-based views
    1. Add an import:  from other_app.views import Home
    2. Add a URL to urlpatterns:  path('', Home.as_view(), name='home')
Including another URLconf
    1. Import the include() function: from django.urls import include, path
    2. Add a URL to urlpatterns:  path('blog/', include('blog.urls'))
"""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import path, include

from rest_framework_simplejwt.views import TokenRefreshView

from apps.accounts.api.views import LoginTokenView

urlpatterns = [
    path('api/health/', lambda request: JsonResponse({"status": "ok"})),
    path('admin/', admin.site.urls),
    path('api/token/', LoginTokenView.as_view(), name='token_obtain_pair'),
    path('api/token/refresh/', TokenRefreshView.as_view(), name='token_refresh'),
    path('api/v1/accounts/', include('apps.accounts.api.urls')),
    path('api/v1/institutions/', include('apps.institutions.api.urls')),
    path('api/v1/contacts/', include('apps.contacts.api.urls')),
    path('api/v1/calls/', include('apps.calls.api.urls')),
    path('api/v1/meetings/', include('apps.meetings.api.urls')),
    path('api/v1/visits/', include('apps.visits.api.urls')),
    path('api/v1/tasks/', include('apps.tasks.api.urls')),
    path('api/v1/chat/', include('apps.chat.api.urls')),
    path('api/v1/agendas/', include('apps.agendas.api.urls')),
    path('api/v1/official-notes/', include('apps.official_notes.api.urls')),
    path('api/v1/notifications/', include('apps.notifications.api.urls')),
    path('api/v1/dashboard/', include('apps.dashboard.api.urls')),
    path('api/v1/auditlogs/', include('apps.auditlogs.api.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
