import base64
import hashlib
import hmac
import secrets
import struct
import time
from datetime import timedelta
from urllib.parse import quote

from django.conf import settings
from django.core import signing
from apps.accounts.emails import send_protokol360_email
from django.utils import timezone


CHALLENGE_SALT = "accounts-2fa-challenge"
CHALLENGE_MAX_AGE_SECONDS = 600
EMAIL_OTP_TTL_MINUTES = 5


def generate_totp_secret() -> str:
    """Return a 160-bit Base32 secret suitable for Authenticator apps."""
    return base64.b32encode(secrets.token_bytes(20)).decode("ascii").rstrip("=")


def _decode_base32(secret: str) -> bytes:
    cleaned = secret.strip().replace(" ", "").upper()
    padding = (-len(cleaned)) % 8
    return base64.b32decode(cleaned + ("=" * padding), casefold=True)


def get_totp_code(
    secret: str,
    for_time: float | None = None,
    step: int = 30,
    digits: int = 6,
) -> str:
    """Compute an RFC 6238 TOTP code for the given Base32 secret."""
    timestamp = int((for_time if for_time is not None else time.time()) // step)
    key = _decode_base32(secret)
    msg = struct.pack(">Q", timestamp)
    digest = hmac.new(key, msg, hashlib.sha1).digest()
    offset = digest[-1] & 0x0F
    binary = struct.unpack(">I", digest[offset : offset + 4])[0] & 0x7FFFFFFF
    return str(binary % (10**digits)).zfill(digits)


def verify_totp_code(secret: str, code: str, window: int = 1) -> bool:
    """Verify a 6-digit TOTP code allowing +-window 30-second steps."""
    cleaned = (code or "").strip().replace(" ", "")
    if not secret or not cleaned.isdigit() or len(cleaned) != 6:
        return False
    now = time.time()
    for offset in range(-window, window + 1):
        expected = get_totp_code(secret, for_time=now + offset * 30)
        if secrets.compare_digest(cleaned, expected):
            return True
    return False


def build_totp_uri(
    secret: str,
    account_name: str,
    issuer: str = "Protokol360",
) -> str:
    label = quote(f"{issuer}:{account_name}")
    return (
        f"otpauth://totp/{label}"
        f"?secret={quote(secret)}&issuer={quote(issuer)}&digits=6&period=30"
    )


def _hash_otp(code: str) -> str:
    return hashlib.sha256(code.encode("utf-8")).hexdigest()


def _issue_otp(user, prefix: str, subject: str, message_template: str) -> str:
    code = f"{secrets.randbelow(1_000_000):06d}"
    user.email_otp_code = _hash_otp(f"{prefix}{code}")
    user.email_otp_expires_at = timezone.now() + timedelta(minutes=EMAIL_OTP_TTL_MINUTES)
    user.save(update_fields=["email_otp_code", "email_otp_expires_at"])

    recipient_name = user.get_full_name() or user.username
    plain_text = message_template.format(
        recipient=recipient_name,
        code=code,
        ttl=EMAIL_OTP_TTL_MINUTES,
    )
    send_protokol360_email(
        subject=subject,
        recipient_list=[user.email],
        plain_text=plain_text,
        badge="Güvenlik Doğrulaması",
        title=subject,
        greeting=f"Merhaba {recipient_name},",
        paragraphs=[
            "Hesap güvenliğiniz için tek kullanımlık doğrulama kodunuz aşağıdadır.",
        ],
        details=[
            ("Doğrulama Kodu", code),
            ("Geçerlilik Süresi", f"{EMAIL_OTP_TTL_MINUTES} dakika"),
        ],
        highlight_labels={"Doğrulama Kodu"},
        notice="Bu kodu kimseyle paylaşmayın. İşlemi siz başlatmadıysanız bu e-postayı dikkate almayın.",
    )
    return code


def _verify_otp(user, prefix: str, code: str) -> bool:
    cleaned = (code or "").strip().replace(" ", "")
    if (
        not cleaned.isdigit()
        or len(cleaned) != 6
        or not user.email_otp_code
        or not user.email_otp_expires_at
    ):
        return False
    if timezone.now() > user.email_otp_expires_at:
        return False
    if not secrets.compare_digest(_hash_otp(f"{prefix}{cleaned}"), user.email_otp_code):
        return False
    user.email_otp_code = ""
    user.email_otp_expires_at = None
    user.save(update_fields=["email_otp_code", "email_otp_expires_at"])
    return True


def issue_email_otp(user) -> str:
    """Generate, store, and email a 6-digit one-time passcode to the user."""
    return _issue_otp(
        user,
        prefix="",
        subject="Protokol360 Giriş Doğrulama Kodu",
        message_template=(
            "Merhaba {recipient},\n\n"
            "Giriş doğrulama kodunuz: {code}\n"
            "Bu kod {ttl} dakika boyunca geçerlidir."
        ),
    )


def verify_email_otp(user, code: str) -> bool:
    """Verify the user's stored email OTP code and invalidate it on success."""
    return _verify_otp(user, prefix="", code=code)


def issue_password_reset_otp(user) -> str:
    """Generate, store, and email a 6-digit password reset code to the user."""
    return _issue_otp(
        user,
        prefix="reset:",
        subject="Protokol360 Şifre Sıfırlama Kodu",
        message_template=(
            "Merhaba {recipient},\n\n"
            "Şifre sıfırlama kodunuz: {code}\n"
            "Bu kod {ttl} dakika boyunca geçerlidir.\n"
            "Bu talebi siz oluşturmadıysanız bu e-postayı dikkate almayınız."
        ),
    )


def verify_password_reset_otp(user, code: str) -> bool:
    """Verify the user's stored password reset OTP code and invalidate it on success."""
    return _verify_otp(user, prefix="reset:", code=code)


def mask_email(email: str) -> str:
    if "@" not in email:
        return email
    local, domain = email.split("@", 1)
    if len(local) <= 2:
        masked_local = f"{local[0]}***" if local else "***"
    else:
        masked_local = f"{local[0]}***{local[-1]}"
    return f"{masked_local}@{domain}"


def make_2fa_challenge_token(user) -> str:
    return signing.dumps({"uid": user.pk}, salt=CHALLENGE_SALT)


def read_2fa_challenge_token(token: str) -> int | None:
    try:
        payload = signing.loads(
            token, salt=CHALLENGE_SALT, max_age=CHALLENGE_MAX_AGE_SECONDS
        )
        return int(payload["uid"])
    except (signing.BadSignature, KeyError, TypeError, ValueError):
        return None
