import logging
import secrets

from django.conf import settings
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.core.mail import send_mail
from django.db import transaction
from django.db.models import Q
from django.db.models.deletion import ProtectedError
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.throttling import ScopedRateThrottle
from rest_framework.views import APIView
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer
from rest_framework_simplejwt.tokens import RefreshToken

from apps.accounts.emails import (
    PUBLIC_SITE_URL,
    send_first_login_admin_notification,
    send_protokol360_email,
)
from apps.accounts.models import User
from apps.accounts.rbac import (
    CanManageUsers,
    INSTITUTION_ADMIN,
    INSTITUTION_SYSTEM_ADMIN,
    IsApplicationUser,
    SYSTEM_ADMIN,
    get_application_role,
    is_system_admin,
)
from apps.accounts.two_factor import (
    build_totp_uri,
    generate_totp_secret,
    issue_email_otp,
    issue_password_reset_otp,
    make_2fa_challenge_token,
    mask_email,
    read_2fa_challenge_token,
    verify_email_otp,
    verify_password_reset_otp,
    verify_totp_code,
)
from apps.auditlogs.context import get_client_ip, get_user_agent, record_audit_log
from apps.auditlogs.exporters import build_tabular_export_response
from .serializers import (
    ProfileUpdateSerializer,
    UserManagementSerializer,
    UserSerializer,
    check_user_permanent_delete_eligibility,
)


class MeAPIView(APIView):
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        serializer = UserSerializer(request.user, context={"request": request})
        return Response(serializer.data)

    def patch(self, request):
        serializer = ProfileUpdateSerializer(
            request.user,
            data=request.data,
            partial=True,
        )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(
            UserSerializer(request.user, context={"request": request}).data,
            status=status.HTTP_200_OK,
        )


class ChangePasswordAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        current_password = request.data.get("current_password") or ""
        new_password = request.data.get("new_password") or ""

        if not request.user.check_password(current_password):
            raise ValidationError(
                {"current_password": "Mevcut / geçici şifre hatalı."}
            )
        try:
            validate_password(new_password, request.user)
        except DjangoValidationError as exc:
            raise ValidationError({"new_password": list(exc.messages)})

        request.user.set_password(new_password)
        request.user.must_change_password = False
        request.user.save(update_fields=["password", "must_change_password"])
        return Response({"status": "ok"}, status=status.HTTP_200_OK)


class PasswordResetRequestAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        if not email or "@" not in email:
            raise ValidationError({"email": "Geçerli bir e-posta adresi girin."})

        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user is not None and user.email:
            issue_password_reset_otp(user)

        return Response(
            {
                "status": "ok",
                "detail": (
                    "E-posta adresiniz sistemde kayıtlıysa "
                    "6 haneli şifre sıfırlama kodu gönderildi."
                ),
            },
            status=status.HTTP_200_OK,
        )


class PasswordResetConfirmAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        email = (request.data.get("email") or "").strip().lower()
        code = request.data.get("code") or ""
        new_password = request.data.get("new_password") or ""

        if not email or "@" not in email:
            raise ValidationError({"email": "Geçerli bir e-posta adresi girin."})

        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user is None or not verify_password_reset_otp(user, code):
            raise ValidationError(
                {"code": "Doğrulama kodu geçersiz veya süresi dolmuş."}
            )

        try:
            validate_password(new_password, user)
        except DjangoValidationError as exc:
            raise ValidationError({"new_password": list(exc.messages)})

        user.set_password(new_password)
        user.must_change_password = False
        user.save(update_fields=["password", "must_change_password"])

        record_audit_log(
            action="update",
            model_name="Oturum",
            object_id=str(user.pk),
            object_repr=user.username,
            description="E-posta doğrulaması ile şifre sıfırlandı.",
            user=user,
            institution=user.institution,
            ip_address=get_client_ip(request),
            user_agent=get_user_agent(request),
        )
        return Response({"status": "ok"}, status=status.HTTP_200_OK)


logger = logging.getLogger(__name__)


def _record_login_event(request, user, method_label: str) -> None:
    now = timezone.now()
    is_first_login = (
        User.objects.filter(pk=user.pk, last_login__isnull=True).update(
            last_seen_at=now,
            last_login=now,
        )
        > 0
    )
    if not is_first_login:
        User.objects.filter(pk=user.pk).update(last_seen_at=now, last_login=now)

    ip_address = get_client_ip(request)
    user_agent = get_user_agent(request)
    record_audit_log(
        action="login",
        model_name="Oturum",
        object_id=str(user.pk),
        object_repr=user.username,
        description=f"Sisteme giriş yapıldı ({method_label}).",
        user=user,
        institution=user.institution,
        ip_address=ip_address,
        user_agent=user_agent,
    )
    if is_first_login:
        try:
            send_first_login_admin_notification(
                user,
                method_label=method_label,
                ip_address=ip_address,
                user_agent=user_agent,
                login_time=now,
            )
        except Exception as exc:
            logger.warning(
                "İlk giriş yönetici bildirim e-postası gönderilemedi (%s): %s",
                user.username,
                exc,
            )


class LoginTokenView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        data = request.data.copy() if hasattr(request.data, "copy") else dict(request.data)
        raw_username = (data.get("username") or "").strip()
        if "@" in raw_username:
            data["username"] = raw_username.lower()

        serializer = TokenObtainPairSerializer(data=data, context={"request": request})
        serializer.is_valid(raise_exception=True)
        user = serializer.user

        available_methods = []
        if user.totp_enabled and user.totp_secret:
            available_methods.append("totp")
        if user.email_otp_enabled and user.email:
            available_methods.append("email")

        if not available_methods:
            _record_login_event(request, user, "şifre")
            return Response(serializer.validated_data, status=status.HTTP_200_OK)

        primary_method = "totp" if "totp" in available_methods else "email"
        if primary_method == "email":
            issue_email_otp(user)

        return Response(
            {
                "requires_2fa": True,
                "method": primary_method,
                "available_methods": available_methods,
                "challenge_token": make_2fa_challenge_token(user),
                "masked_email": mask_email(user.email) if user.email else "",
            },
            status=status.HTTP_200_OK,
        )


class TwoFactorVerifyAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        challenge_token = request.data.get("challenge_token") or ""
        code = request.data.get("code") or ""
        user_id = read_2fa_challenge_token(challenge_token)
        if user_id is None:
            raise ValidationError(
                {"detail": "Doğrulama oturumu geçersiz veya süresi dolmuş. Lütfen yeniden giriş yapın."}
            )

        user = User.objects.filter(pk=user_id, is_active=True).first()
        if user is None:
            raise ValidationError({"detail": "Kullanıcı bulunamadı."})

        requested_method = request.data.get("method")
        if requested_method not in ("email", "totp"):
            requested_method = "totp" if user.totp_enabled else "email"

        if requested_method == "totp":
            verified = user.totp_enabled and verify_totp_code(user.totp_secret, code)
        else:
            verified = (
                user.email_otp_enabled
                and bool(user.email)
                and verify_email_otp(user, code)
            )

        if not verified:
            raise ValidationError(
                {"code": "Doğrulama kodu geçersiz veya süresi dolmuş."}
            )

        _record_login_event(
            request,
            user,
            "Authenticator" if requested_method == "totp" else "E-posta OTP",
        )
        refresh = RefreshToken.for_user(user)
        return Response(
            {
                "access": str(refresh.access_token),
                "refresh": str(refresh),
            },
            status=status.HTTP_200_OK,
        )


class TwoFactorResendAPIView(APIView):
    authentication_classes = []
    permission_classes = [AllowAny]
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = "auth"

    def post(self, request):
        challenge_token = request.data.get("challenge_token") or ""
        user_id = read_2fa_challenge_token(challenge_token)
        if user_id is None:
            raise ValidationError(
                {"detail": "Doğrulama oturumu geçersiz veya süresi dolmuş. Lütfen yeniden giriş yapın."}
            )

        user = User.objects.filter(pk=user_id, is_active=True).first()
        if user is None or not user.email or not user.email_otp_enabled:
            raise ValidationError(
                {"detail": "E-posta ile doğrulama kodu gönderilemiyor."}
            )

        issue_email_otp(user)
        return Response(
            {
                "status": "ok",
                "masked_email": mask_email(user.email),
            },
            status=status.HTTP_200_OK,
        )


class TwoFactorStatusAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        return Response(
            {
                "email_otp_enabled": user.email_otp_enabled,
                "totp_enabled": user.totp_enabled,
                "has_email": bool(user.email),
                "email": user.email,
            }
        )

    def patch(self, request):
        user = request.user
        if "email_otp_enabled" in request.data:
            desired = bool(request.data["email_otp_enabled"])
            if not desired and not user.totp_enabled:
                raise ValidationError(
                    {
                        "email_otp_enabled": (
                            "E-posta doğrulamasını kapatmak için önce Authenticator (2FA) etkinleştirilmelidir."
                        )
                    }
                )
            user.email_otp_enabled = desired
            user.save(update_fields=["email_otp_enabled"])
        return self.get(request)


class TotpSetupAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        secret = generate_totp_secret()
        user.totp_secret = secret
        user.totp_enabled = False
        user.save(update_fields=["totp_secret", "totp_enabled"])

        account_name = user.email or user.username
        return Response(
            {
                "secret": secret,
                "otpauth_url": build_totp_uri(secret, account_name),
            },
            status=status.HTTP_200_OK,
        )


class TotpEnableAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        code = request.data.get("code") or ""
        if not user.totp_secret:
            raise ValidationError(
                {"detail": "Önce Authenticator kurulumu başlatılmalıdır."}
            )
        if not verify_totp_code(user.totp_secret, code):
            raise ValidationError(
                {"code": "Authenticator kodu geçersiz. Lütfen saatinizi ve kodu kontrol edin."}
            )
        user.totp_enabled = True
        user.save(update_fields=["totp_enabled"])
        return Response({"totp_enabled": True}, status=status.HTTP_200_OK)


class TotpDisableAPIView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        user = request.user
        password = request.data.get("password") or ""
        if not user.check_password(password):
            raise ValidationError({"password": "Mevcut şifreniz hatalı."})
        user.totp_enabled = False
        user.totp_secret = ""
        user.email_otp_enabled = True
        user.save(update_fields=["totp_enabled", "totp_secret", "email_otp_enabled"])
        return Response(
            {"totp_enabled": False, "email_otp_enabled": True},
            status=status.HTTP_200_OK,
        )


class UserManagementViewSet(viewsets.ModelViewSet):
    serializer_class = UserManagementSerializer
    queryset = User.objects.select_related("institution").prefetch_related("groups").order_by("id")
    http_method_names = ["get", "post", "put", "patch", "delete", "head", "options"]

    def get_permissions(self):
        return [IsApplicationUser(), CanManageUsers()]

    def get_queryset(self):
        queryset = super().get_queryset()
        user = self.request.user
        if is_system_admin(user):
            if self.action in {"list", "retrieve"}:
                queryset = queryset.filter(
                    groups__name__in=[INSTITUTION_ADMIN, INSTITUTION_SYSTEM_ADMIN]
                ).distinct()
            else:
                queryset = queryset.filter(
                    Q(groups__name__in=[INSTITUTION_ADMIN, INSTITUTION_SYSTEM_ADMIN])
                    | Q(pk=user.pk)
                ).distinct()
            inst_param = self.request.query_params.get("institution")
            if inst_param and inst_param.isdigit():
                queryset = queryset.filter(institution_id=int(inst_param))
        elif get_application_role(user) not in {
            INSTITUTION_ADMIN,
            INSTITUTION_SYSTEM_ADMIN,
        }:
            return queryset.none()
        else:
            queryset = (
                queryset.filter(institution_id=user.institution_id)
                .exclude(is_superuser=True)
                .exclude(groups__name=SYSTEM_ADMIN)
                .distinct()
            )

        is_active_param = self.request.query_params.get("is_active")
        if is_active_param in {"true", "false"}:
            queryset = queryset.filter(is_active=(is_active_param == "true"))

        role_param = (self.request.query_params.get("role") or "").strip()
        if role_param:
            queryset = queryset.filter(groups__name=role_param).distinct()

        search_param = (self.request.query_params.get("search") or "").strip()
        if search_param:
            queryset = queryset.filter(
                Q(username__icontains=search_param)
                | Q(email__icontains=search_param)
                | Q(first_name__icontains=search_param)
                | Q(last_name__icontains=search_param)
                | Q(institution__name__icontains=search_param)
            ).distinct()

        return queryset

    def perform_destroy(self, instance):
        if instance.pk == self.request.user.pk:
            raise ValidationError(
                {"detail": "Kendi kullanıcı hesabınızı devre dışı bırakamazsınız."}
            )
        instance.is_active = False
        instance.save(update_fields=["is_active"])

    @action(detail=True, methods=["delete"], url_path="permanent-delete")
    def permanent_delete(self, request, pk=None):
        target_user = self.get_object()
        eligible, reason = check_user_permanent_delete_eligibility(
            request.user, target_user
        )
        if not eligible:
            raise ValidationError({"detail": reason})

        deleted_id = target_user.pk
        deleted_username = target_user.username
        target_institution = target_user.institution

        with transaction.atomic():
            try:
                target_user.delete()
            except ProtectedError as exc:
                raise ValidationError(
                    {
                        "detail": (
                            "Üzerinde işlem veya kayıt bulunduğu için bu kullanıcı "
                            "kalıcı olarak silinemez."
                        )
                    }
                ) from exc

            record_audit_log(
                action="delete",
                model_name="Kullanıcı",
                object_id=str(deleted_id),
                object_repr=deleted_username,
                description=f"{deleted_username} pasif ve boş kullanıcı hesabı kalıcı olarak silindi.",
                user=request.user,
                institution=target_institution,
                ip_address=get_client_ip(request),
                user_agent=get_user_agent(request),
            )

        return Response(status=status.HTTP_204_NO_CONTENT)

    @action(detail=True, methods=["post"], url_path="resend-invite")
    def resend_invite(self, request, pk=None):
        target_user = self.get_object()
        if not target_user.is_active:
            raise ValidationError(
                {"detail": "Pasif kullanıcıya davet gönderilemez."}
            )
        recipient = (target_user.email or "").strip()
        if not recipient:
            raise ValidationError(
                {"detail": "Kullanıcının e-posta adresi tanımlı değil."}
            )

        temp_password = f"P360!{secrets.token_urlsafe(8)}"
        role_label = get_application_role(target_user) or "Kullanıcı"
        institution_name = (
            target_user.institution.name if target_user.institution else "Protokol360"
        )

        with transaction.atomic():
            target_user.set_password(temp_password)
            target_user.must_change_password = True
            target_user.save(update_fields=["password", "must_change_password"])
            try:
                send_protokol360_email(
                    subject="Protokol360 Hesap Daveti ve Geçici Şifre",
                    recipient_list=[recipient],
                    plain_text=(
                        f"Merhaba {target_user.get_full_name() or recipient},\n\n"
                        f"{institution_name} ({role_label}) hesabınız için yeni geçici şifreniz oluşturuldu.\n"
                        f"Kullanıcı adı (E-posta): {target_user.username}\n"
                        f"Geçici şifre: {temp_password}\n\n"
                        "Güvenliğiniz için giriş yaptıktan sonra şifrenizi değiştirmeniz istenecektir."
                    ),
                    badge="Yeni Geçici Şifre",
                    title="Protokol360 Hesap Davetiniz Yenilendi",
                    greeting=f"Merhaba {target_user.get_full_name() or recipient},",
                    paragraphs=[
                        f"{institution_name} ({role_label}) hesabınız için yeni geçici giriş şifreniz oluşturuldu.",
                    ],
                    details=[
                        ("Kurum / Kuruluş", institution_name),
                        ("Yetki Rolü", role_label),
                        ("Kullanıcı Adı (E-posta)", target_user.username),
                        ("Geçici Şifre", temp_password),
                    ],
                    highlight_labels={"Geçici Şifre"},
                    notice="Güvenliğiniz için giriş yaptıktan sonra şifrenizi değiştirmeniz istenecektir.",
                    cta_label="Sisteme Giriş Yap →",
                    cta_url=f"{PUBLIC_SITE_URL}/auth/login",
                )
            except Exception as exc:
                raise ValidationError(
                    {
                        "detail": "E-posta gönderilemedi. Lütfen SMTP ayarlarını kontrol edin."
                    }
                ) from exc

        return Response(
            {
                "detail": "Yeni geçici şifre e-posta ile gönderildi.",
                "email": recipient,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["get"], url_path="export")
    def export(self, request):
        users = self.get_queryset()
        headers = ["Ad Soyad", "E-posta / Kullanıcı Adı", "Kurum", "Rol", "Durum"]
        rows = [
            [
                u.get_full_name() or u.username,
                u.username,
                u.institution.name if u.institution else "Sistem",
                get_application_role(u) or "Rol atanmadı",
                "Aktif" if u.is_active else "Pasif",
            ]
            for u in users
        ]
        return build_tabular_export_response(
            request,
            filename_stem="kullanicilar",
            sheet_title="Kullanıcılar",
            headers=headers,
            rows=rows,
        )
