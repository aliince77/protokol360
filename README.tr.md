<p align="center">
  <img src="docs/brand/protokol360-logo.svg" alt="Protokol360 — Kurumun tüm akışı, tek merkezde." width="540">
</p>

<p align="center">
  <strong><a href="README.md">English</a> &nbsp;|&nbsp; <a href="README.tr.md">Türkçe</a></strong>
</p>

# Protokol360 — Çok Kurumlu Makam, Protokol ve Yönetim Platformu

> **Kaymakamlıklar, Valilikler, Belediyeler, Kamu Kurumları ve kurumsal yönetim birimleri için uçtan uca dijital operasyon platformu.**  
> Canlı Sistem: **[protokol360.com](https://protokol360.com)**

![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
![Django](https://img.shields.io/badge/Django-6.1-092E20?logo=django&logoColor=white)
![DRF](https://img.shields.io/badge/DRF-3.18-A30000)
![Next.js](https://img.shields.io/badge/Next.js-16.5-000000?logo=next.js&logoColor=white)
![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Docker](https://img.shields.io/badge/Docker-Compose-2496ED?logo=docker&logoColor=white)

---

## Proje Özeti

**Protokol360**, kurum yöneticilerinin ve özel kalem birimlerinin günlük iş akışlarını tek merkezde toplamak amacıyla geliştirilmiş çok kurumlu (multi-tenant) bir SaaS yönetim platformudur. Dağınık Excel tablolarını, mesajlaşma gruplarını ve kağıt defterleri; denetim kayıtlı, mobil uyumlu ve anlık bildirim destekli tek bir **Progressive Web App (PWA)** altında birleştirir.

---

## Öne Çıkan Mühendislik ve Güvenlik Özellikleri

- **Kurumlar Arası Tam Veri İzolasyonu:** Tüm modüller ve API sorguları kullanıcının kurumuyla (`scope_to_institution`) sınırlandırılır; kurumlar birbirinin verisine erişemez.
- **6 Seviyeli Rol Bazlı Yetkilendirme (RBAC):** `Sistem Yöneticisi`, `Kurum Yöneticisi`, `Kurum Sistem Admini`, `Özel Kalem`, `Personel` ve `Görüntüleyici` rolleri; silme yerine güvenli pasife alma yaklaşımı.
- **Kimlik Doğrulama & 2FA Güvenliği:**
  - `SimpleJWT` ile otomatik token yenileme ve mobilde uyku modundan uyanırken geçici ağ kesintilerine karşı oturum koruma.
  - İsteğe bağlı **TOTP Authenticator (QR kod)** ve **E-posta OTP** iki aşamalı doğrulama.
  - HTTPS/HSTS zorunluluğu, sıkı CORS ve DRF hız sınırlandırma (`anon`, `user`, `auth`, `public_request`).
- **Çapraz Platform PWA & Web Push Bildirimleri:**
  - **iPhone (Ana Ekrana Ekle)** ve **Android (Chrome WebAPK)** üzerinde uygulama gibi kurulabilir yapı ve Service Worker (`sw.js`).
  - **VAPID Web Push** (`pywebpush`) ile Apple Push, Google FCM ve Windows WNS desteği, benzersiz bildirim etiketleri ve uygulama ikonu rozet sayacı (`setAppBadge`).
- **Denetim Kayıtları & Güvenli Dışa Aktarım:**
  - Kritik işlemlerde ve toplu rehber dışa aktarımlarında `AuditLog` kaydı; Excel/CSV çıktılarında formül enjeksiyonu koruması.
- **CI/CD & Otomatik Yedekleme:**
  - GitHub Actions ile Django testleri + ESLint / TypeScript / Vitest kontrolleri.
  - Günlük otomatik `pg_dump | gzip` PostgreSQL yedeği (14 gün saklama).

---

## Modüller

| Modül | Özellikler |
| :--- | :--- |
| **Yönetim Merkezi & Canlı Ajanda** | Sıradaki toplantı geri sayımı, günlük hatırlatma şeridi, kullanıcıya özel açılıp kapatılabilir kartlar, Aylık/Haftalık/Günlük takvim ve yeni kayıtlarda otomatik canlı güncelleme. |
| **Toplantı & Etkinlik** | İkili tür desteği, kategoriye göre toplu katılımcı ekleme, bitiş saati geçince otomatik tamamlanma, yer geçmişi ve anlık bildirim. |
| **Ziyaret & Misafir Takibi** | **Gelen Misafir** ve **Yapılan Ziyaret** kayıtları, heyet kişi sayısı, rehber bağlantısı, Ajanda entegrasyonu ve Excel/CSV dışa aktarım. |
| **Notlar ve Hatırlatmalar** | Sabitli ve `ACİL` notlar, mesai sonu varsayılan saat, tek tıkla toplantı/etkinliğe dönüştürme ve sonuç notu. |
| **Görev Takibi** | Görev atama, kabul zaman damgası, yüzde ilerleme güncelleme, yorum akışı ve anlık bildirim. |
| **Kurumsal Rehber** | Türkçe karakter uyumlu arama (`İ/I`), favoriler, kategoriler, sütun eşleştirmeli Excel/CSV toplu yükleme ve yöneticiye özel dışa aktarım. |
| **Aramalar & Geri Arama** | Gelen/giden/cevapsız çağrı kayıtları ve sol menüde geri aranacaklar rozeti. |
| **Kurum İçi Mesajlaşma** | Birebir ve tüm kurum ortak kanalı, acil mesaj uyarısı ve kişiselleştirilebilir hazır şablonlar. |
| **Kurum Başvuru & Onay Akışı** | Ön sayfadan Kurum/Firma/Bireysel başvuru formu, yönetici onay/ret akışı ve Brevo SMTP üzerinden bilgilendirme e-postaları. |
| **Geri Bildirim & Değerlendirme** | Yıldızlı değerlendirme, `Ctrl+V` ekran görüntüsü yapıştırmalı istek/öneri/şikayet bildirimi ve yönetici yanıt bildirimi. |
| **5 Tema Seçeneği** | Açık, Koyu (Dark Mode), Okyanus, Zümrüt ve Kehribar temaları. |

---

## Sistem Mimarisi ve Teknoloji Yığını

- **Backend:** Python 3.13, Django 6.1, Django REST Framework 3.18, SimpleJWT 5.5, PyWebPush 2.5, Gunicorn 23
- **Frontend:** Next.js 16.5 (Turbopack, standalone), React 19.3, TypeScript 5, Tailwind CSS v4, Shadcn/UI, Zustand, TanStack Query
- **Veritabanı & Altyapı:** PostgreSQL 16, Docker Compose, Nginx 1.27, Let's Encrypt SSL

---

## Geliştirici

**Ali İnce** — Full-Stack Yazılım Geliştirici (`Python / Django` • `Next.js / TypeScript` • `PostgreSQL` • `Docker`)

Copyright © 2026 Protokol360. Tüm hakları saklıdır.
