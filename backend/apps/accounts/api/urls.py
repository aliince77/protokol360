from django.urls import path
from rest_framework.routers import SimpleRouter

from .views import (
    ChangePasswordAPIView,
    MeAPIView,
    PasswordResetConfirmAPIView,
    PasswordResetRequestAPIView,
    TotpDisableAPIView,
    TotpEnableAPIView,
    TotpSetupAPIView,
    TwoFactorResendAPIView,
    TwoFactorStatusAPIView,
    TwoFactorVerifyAPIView,
    UserManagementViewSet,
)

router = SimpleRouter()
router.register("users", UserManagementViewSet, basename="managed-user")


urlpatterns = [
    path("me/", MeAPIView.as_view(), name="me"),
    path("change-password/", ChangePasswordAPIView.as_view(), name="change-password"),
    path("password-reset/request/", PasswordResetRequestAPIView.as_view(), name="password-reset-request"),
    path("password-reset/confirm/", PasswordResetConfirmAPIView.as_view(), name="password-reset-confirm"),
    path("2fa/verify/", TwoFactorVerifyAPIView.as_view(), name="2fa-verify"),
    path("2fa/resend/", TwoFactorResendAPIView.as_view(), name="2fa-resend"),
    path("2fa/status/", TwoFactorStatusAPIView.as_view(), name="2fa-status"),
    path("2fa/totp/setup/", TotpSetupAPIView.as_view(), name="2fa-totp-setup"),
    path("2fa/totp/enable/", TotpEnableAPIView.as_view(), name="2fa-totp-enable"),
    path("2fa/totp/disable/", TotpDisableAPIView.as_view(), name="2fa-totp-disable"),
    *router.urls,
]
