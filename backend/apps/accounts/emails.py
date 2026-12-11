from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.mail import send_mail
from django.db.models import Q
from django.utils import timezone
from django.utils.html import escape

from apps.accounts.rbac import SYSTEM_ADMIN, get_application_role

PUBLIC_SITE_URL = "https://protokol360.com"
PUBLIC_LOGO_URL = f"{PUBLIC_SITE_URL}/icons/icon-192.png"


def render_protokol360_email_html(
    *,
    badge: str,
    title: str,
    greeting: str,
    paragraphs: list[str],
    details: list[tuple[str, str]] | None = None,
    highlight_labels: set[str] | None = None,
    notice: str = "",
    cta_label: str = "",
    cta_url: str = "",
) -> str:
    """Render a responsive, table-based corporate HTML email for Protokol360."""
    highlight_set = highlight_labels or set()

    paragraphs_html = "".join(
        f'<p style="margin:0 0 14px 0;font-size:15px;line-height:1.65;color:#334155;">{escape(p)}</p>'
        for p in paragraphs
        if p
    )

    details_html = ""
    if details:
        rows_html = ""
        for idx, (label, val) in enumerate(details):
            border_top = "border-top:1px solid #e2e8f0;" if idx > 0 else ""
            is_highlight = label in highlight_set
            val_style = (
                "font-family:'Courier New',Courier,monospace;font-size:15px;font-weight:700;"
                "color:#0f766e;background:#ccfbf1;padding:4px 10px;border-radius:6px;display:inline-block;"
                if is_highlight
                else "font-size:14px;font-weight:600;color:#0f172a;"
            )
            rows_html += (
                f'<tr>'
                f'<td style="padding:10px 14px;{border_top}font-size:13px;color:#64748b;width:40%;vertical-align:top;">{escape(label)}</td>'
                f'<td style="padding:10px 14px;{border_top}vertical-align:top;"><span style="{val_style}">{escape(val)}</span></td>'
                f'</tr>'
            )
        details_html = (
            '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" '
            'style="margin:18px 0;background:#f8fafc;border:1px solid #e2e8f0;'
            'border-left:4px solid #16877F;border-radius:10px;border-collapse:separate;">'
            f"{rows_html}"
            "</table>"
        )

    notice_html = ""
    if notice:
        notice_html = (
            '<div style="margin:18px 0;padding:12px 16px;background:#fffbeb;'
            'border:1px solid #fde68a;border-radius:10px;font-size:13px;'
            'line-height:1.55;color:#92400e;">'
            f"{escape(notice)}"
            "</div>"
        )

    cta_html = ""
    if cta_label and cta_url:
        cta_html = (
            '<div style="margin:24px 0 8px 0;text-align:center;">'
            f'<a href="{escape(cta_url)}" target="_blank" '
            'style="display:inline-block;background:#16877F;color:#ffffff;'
            'text-decoration:none;font-size:14px;font-weight:700;'
            'padding:12px 28px;border-radius:10px;">'
            f"{escape(cta_label)}</a>"
            "</div>"
        )

    return f"""<!DOCTYPE html>
<html lang="tr">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1.0" />
  <title>{escape(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#f1f5f9;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellpadding="0" cellspacing="0" style="max-width:600px;width:100%;background-color:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 4px 16px rgba(16,36,58,0.06);">
          <tr>
            <td style="background:linear-gradient(135deg,#10243A 0%,#164e63 100%);background-color:#10243A;padding:24px 28px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="width:54px;vertical-align:middle;">
                    <img src="{PUBLIC_LOGO_URL}" alt="Protokol360" width="44" height="44" style="display:block;border-radius:10px;background:#ffffff;padding:3px;" />
                  </td>
                  <td style="vertical-align:middle;padding-left:12px;">
                    <div style="font-size:20px;font-weight:800;letter-spacing:0.02em;color:#ffffff;">
                      PROTOKOL<span style="color:#2dd4bf;">360</span>
                    </div>
                    <div style="font-size:12px;color:#cbd5e1;margin-top:2px;">
                      Kurumsal Protokol, Görev ve İletişim Platformu
                    </div>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="height:4px;background-color:#16877F;font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <div style="margin-bottom:14px;">
                <span style="display:inline-block;background-color:#f0fdfa;color:#0f766e;border:1px solid #99f6e4;font-size:11px;font-weight:700;padding:4px 12px;border-radius:999px;text-transform:uppercase;letter-spacing:0.05em;">
                  {escape(badge)}
                </span>
              </div>
              <h1 style="margin:0 0 18px 0;font-size:21px;font-weight:700;line-height:1.35;color:#0f172a;">
                {escape(title)}
              </h1>
              <p style="margin:0 0 14px 0;font-size:15px;font-weight:600;color:#0f172a;">
                {escape(greeting)}
              </p>
              {paragraphs_html}
              {details_html}
              {notice_html}
              {cta_html}
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:18px 28px;text-align:center;">
              <div style="font-size:12px;font-weight:600;color:#334155;">
                Protokol360 • Kurumsal Yönetim Sistemi
              </div>
              <div style="font-size:11px;color:#64748b;margin-top:6px;">
                <a href="{PUBLIC_SITE_URL}" style="color:#16877F;text-decoration:none;font-weight:600;">protokol360.com</a>
                &nbsp;•&nbsp;
                <a href="mailto:bilgi.protokol360@gmail.com" style="color:#64748b;text-decoration:none;">bilgi.protokol360@gmail.com</a>
              </div>
              <div style="font-size:11px;color:#94a3b8;margin-top:8px;">
                Bu e-posta sistem tarafından otomatik olarak gönderilmiştir.
              </div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>"""


def send_protokol360_email(
    *,
    subject: str,
    recipient_list: list[str],
    plain_text: str,
    badge: str,
    title: str,
    greeting: str,
    paragraphs: list[str],
    details: list[tuple[str, str]] | None = None,
    highlight_labels: set[str] | None = None,
    notice: str = "",
    cta_label: str = "",
    cta_url: str = "",
    mail_sender=None,
) -> None:
    html_message = render_protokol360_email_html(
        badge=badge,
        title=title,
        greeting=greeting,
        paragraphs=paragraphs,
        details=details,
        highlight_labels=highlight_labels,
        notice=notice,
        cta_label=cta_label,
        cta_url=cta_url,
    )
    sender_fn = mail_sender or send_mail
    sender_fn(
        subject=subject,
        message=plain_text,
        html_message=html_message,
        from_email=getattr(
            settings, "DEFAULT_FROM_EMAIL", "noreply@protokol360.local"
        ),
        recipient_list=recipient_list,
        fail_silently=False,
    )


def get_admin_notification_emails(extra_emails: list[str] | None = None) -> list[str]:
    """Return unique recipient emails for system-administrator notifications."""
    user_model = get_user_model()
    sys_admin_emails = (
        user_model.objects.filter(
            Q(groups__name=SYSTEM_ADMIN) | Q(is_superuser=True),
            is_active=True,
        )
        .values_list("email", flat=True)
        .distinct()
    )
    configured_admin_emails = [
        e.strip()
        for e in (getattr(settings, "ADMIN_NOTIFICATION_EMAIL", "") or "").split(",")
        if e.strip()
    ]
    admin_emails = sorted(
        {email.strip() for email in sys_admin_emails if email and email.strip()}
        | {email.strip() for email in (extra_emails or []) if email and email.strip()}
        | set(configured_admin_emails)
    )
    fallback_admin_email = (getattr(settings, "EMAIL_HOST_USER", "") or "").strip()
    if (
        not admin_emails
        and fallback_admin_email
        and "@" in fallback_admin_email
        and not fallback_admin_email.endswith("@smtp-brevo.com")
    ):
        admin_emails.append(fallback_admin_email)
    return admin_emails


def send_first_login_admin_notification(
    user,
    *,
    method_label: str,
    ip_address: str = "",
    user_agent: str = "",
    login_time=None,
    mail_sender=None,
) -> None:
    """Notify system administrators when a user completes their first login."""
    admin_emails = get_admin_notification_emails()
    if not admin_emails:
        return

    display_name = user.get_full_name().strip() or user.username
    institution_name = user.institution.name if getattr(user, "institution", None) else "-"
    role_name = get_application_role(user) or "-"
    email_text = user.email or "-"
    login_dt = timezone.localtime(login_time or timezone.now()).strftime("%d.%m.%Y %H:%M")

    send_protokol360_email(
        subject=f"İlk Giriş Bildirimi: {display_name}",
        recipient_list=admin_emails,
        plain_text=(
            "Protokol360 sisteminde bir kullanıcı ilk kez giriş yaptı.\n\n"
            f"Kullanıcı: {display_name}\n"
            f"Kullanıcı Adı: {user.username}\n"
            f"E-posta: {email_text}\n"
            f"Kurum: {institution_name}\n"
            f"Rol: {role_name}\n"
            f"Giriş Yöntemi: {method_label}\n"
            f"Giriş Zamanı: {login_dt}\n"
            f"IP Adresi: {ip_address or '-'}\n"
            f"Tarayıcı / Cihaz: {user_agent or '-'}\n"
        ),
        badge="İlk Giriş",
        title=f"Kullanıcı İlk Girişini Yaptı: {display_name}",
        greeting="Sayın Sistem Yöneticisi,",
        paragraphs=[
            f"{display_name} kullanıcısı Protokol360 sistemine ilk kez başarılı şekilde giriş yaptı.",
        ],
        details=[
            ("Kullanıcı", display_name),
            ("Kullanıcı Adı", user.username),
            ("E-posta", email_text),
            ("Kurum", institution_name),
            ("Rol", role_name),
            ("Giriş Yöntemi", method_label),
            ("Giriş Zamanı", login_dt),
            ("IP Adresi", ip_address or "-"),
        ],
        cta_label="Kullanıcı Yönetimine Git →",
        cta_url=f"{PUBLIC_SITE_URL}/users",
        mail_sender=mail_sender,
    )
