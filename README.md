<p align="center">
  <img src="docs/brand/protokol360-logo.svg" alt="Protokol360 — Kurumun tüm akışı, tek merkezde." width="560">
</p>

# Protokol360

> **Kurumun tüm akışı, tek merkezde.**

> Kurumlar için modern Özel Kalem, Sekretarya, Protokol, Rehber, Toplantı ve Ajanda Yönetim Sistemi

![Python](https://img.shields.io/badge/Python-3.14-blue)
![Django](https://img.shields.io/badge/Django-5.x-green)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-blue)
![Next.js](https://img.shields.io/badge/Next.js-16-black)
![License](https://img.shields.io/badge/License-MIT-orange)

---

# Proje Hakkında

Protokol360;

Kaymakamlıklar, Valilikler, Belediye Başkanlıkları, Kamu Kurumları, Üniversiteler ve kurumsal yönetim birimlerinin günlük operasyonlarını tek platform üzerinden yönetebilmesi amacıyla geliştirilen kurumsal bir yönetim sistemidir.

Proje;

- Özel Kalem
- Sekretarya
- Yönetici Asistanlığı
- Telefon Trafik Yönetimi
- Toplantı Planlama
- Kurumsal Rehber
- Görev Takibi
- Ajanda Yönetimi

ihtiyaçlarını tek noktada toplamayı hedeflemektedir.

---

## Kurumsal Kimlik

<p align="center">
  <img src="docs/brand/protokol360-mark.svg" alt="Protokol360 amblemi" width="128">
</p>

- **Ana slogan:** Kurumun tüm akışı, tek merkezde.
- **Destekleyici mesaj:** Protokolde düzen, yönetimde bütünlük.
- **Platform tanımı:** Kurumsal yönetim platformu.

| Marka rengi | HEX | Kullanım |
| --- | --- | --- |
| Kurumsal lacivert | `#10243A` | Ana renk ve güven vurgusu |
| Bağlantı turkuazı | `#27A99A` | Etkileşim ve süreklilik |
| Saten altın | `#C5A66A` | Ölçülü vurgu |
| Açık yüzey | `#F7F9FC` | Açık zemin ve kontrast |

Logo dosyaları: [yatay logo](docs/brand/protokol360-logo.svg) · [amblem](docs/brand/protokol360-mark.svg) · [kurumsal kimlik rehberi](docs/brand/brand-guide.md)

---

# Vizyon

Kurum yöneticilerinin günlük iş akışlarını dijitalleştirerek;

- Verimliliği artırmak
- Bilgi kaybını önlemek
- Kurumsal hafıza oluşturmak
- Telefon ve toplantı trafiğini yönetmek
- Görev ve sorumluluk takibini kolaylaştırmak

amacıyla geliştirilmiştir.

---

# Hedef Kullanıcılar

- Valilikler
- Kaymakamlıklar
- Belediyeler
- İl Müdürlükleri
- Üniversiteler
- Kamu Kuruluşları
- Özel Kurumlar
- Genel Müdürlükler
- Yönetim Kurulları

---

# Temel Özellikler

## Kullanıcı Yönetimi

- Kullanıcı yönetimi
- Rol yönetimi
- Yetkilendirme sistemi
- JWT Authentication
- Kurum bazlı erişim kontrolü
- `GET /api/v1/accounts/me/` ile oturum açmış kullanıcının profil ve rol bilgisi

### Uygulama Rolleri

| Rol | Yetki kapsamı |
| --- | --- |
| Sistem Yöneticisi | Tüm kurumlarda tam erişim ve kullanıcı yönetimi |
| Kurum Yöneticisi | Kendi kurumunda tam erişim ve kullanıcı yönetimi |
| Özel Kalem | Kendi kurumunda operasyonel kayıtları yönetme |
| Personel | Kendi kurumundaki kayıtları görüntüleme |
| Görüntüleyici | Salt okunur erişim |

Kullanıcı yönetiminde kayıtlar silinmek yerine devre dışı bırakılır. Geçmiş
rehber ve bağımsız ajanda kayıtlarında kurum sahipliği otomatik atanmaz;
kurum ataması yapılana kadar bu kayıtlar yalnızca Sistem Yöneticisine görünür.
Personelin kendisine atanmış görevlerde durum ve yorum güncelleme kuralı, görev
API'si uygulamaya eklendiğinde devreye alınmalıdır.

---

## Kurum Yönetimi

- Kurum oluşturma
- Kurum güncelleme
- Kurum bazlı kullanıcı yönetimi
- Çoklu kurum desteği

---

## Kurumsal Rehber

- Kişi yönetimi
- Kurum rehberi
- Ünvan yönetimi
- Favori kişiler
- Akıllı arama
- Kategori bazlı filtreleme

---

## Telefon Trafik Yönetimi

- Gelen aramalar
- Giden aramalar
- Arama notları
- Geri arama planlaması
- Çağrı geçmişi

---

## Toplantı Yönetimi

- Toplantı planlama
- Katılımcı yönetimi
- Toplantı notları
- Toplantı sonuçları
- Karar kayıtları
- Kurum kapsamlı yönetim ekranı ve `GET/POST /api/v1/meetings/` API'si
- İptal edilen toplantılar geçmiş için korunur
- İptal işlemi: `POST /api/v1/meetings/{id}/cancel/`

---

## Dijital Ajanda

- Günlük planlama
- Haftalık planlama
- Aylık görünüm
- Yönetici ajandası
- Hatırlatma sistemi

---

## Görev Takibi

- Görev oluşturma
- Görev atama
- Durum takibi
- Öncelik yönetimi

---

## Dashboard

- Günün programı
- Yaklaşan toplantılar
- Bekleyen görevler
- Geri aranacak kişiler
- Kurumsal özet raporlar

---

## Raporlama

- Toplantı raporları
- Telefon raporları
- Kullanıcı raporları
- Kurum raporları

---

# Sistem Mimarisi

```text
┌──────────────────┐
│     Next.js      │
│    Frontend      │
└────────┬─────────┘
         │
         │ REST API
         │ JWT
         ▼
┌──────────────────┐
│      Django      │
│       DRF        │
└────────┬─────────┘
         │
         ▼
┌──────────────────┐
│    PostgreSQL    │
└──────────────────┘
```

---

# Teknoloji Yığını

## Backend

- Python
- Django
- Django REST Framework
- Simple JWT

## Frontend

- Next.js
- React
- TypeScript
- Tailwind CSS
- Shadcn/UI

## Veritabanı

- PostgreSQL

## Cache

- Redis (Planlanıyor)

## Bildirim Sistemi

- Celery (Planlanıyor)

## Container

- Docker
- Docker Compose

---

# Proje Yapısı

```text
protokol360/

├── backend/
│
│   ├── apps/
│   │
│   ├── accounts/
│   ├── institutions/
│   ├── contacts/
│   ├── calls/
│   ├── meetings/
│   ├── agendas/
│   ├── tasks/
│   ├── notifications/
│   └── auditlogs/
│
│   ├── config/
│   └── manage.py
│
├── frontend/
│
├── infrastructure/
│
└── docs/
    └── brand/
        ├── brand-guide.md
        ├── protokol360-logo.svg
        └── protokol360-mark.svg
```

---

# Tamamlanan Modüller

- [x] Django Kurulumu
- [x] Custom User Model
- [x] Kurum Yönetimi
- [x] JWT Authentication
- [x] Django REST Framework
- [x] User-Institution İlişkisi
- [x] Role Management (Groups)
- [x] Audit Log Altyapısı
- [x] Kurumsal Rehber (Temel)

---

# Geliştirme Yol Haritası

## Faz 1

- Kullanıcı Yönetimi
- Kurum Yönetimi
- Rehber Modülü

## Faz 2

- Arama Yönetimi
- Çağrı Geçmişi
- Geri Arama Sistemi

## Faz 3

- Toplantı Yönetimi
- Toplantı Notları
- Yönetici Bilgilendirmeleri

## Faz 4

- Ajandashboard
- Raporlama
- İleri Düzey Yetkilendirme

## Faz 6

- Mobil Uygulama
- Push Notification
- Outlook Entegrasyonu
- Exchange Entegrasyonu
- SMS Entegrasyonu

---

# Güvenlik

- JWT Authentication
- Refresh Token
- Role Based Access Control (RBAC)
- Audit Log
- User Activity Tracking
- Kurum Bazlı Veri İzolasyonu
- Günlük Veritabanı Yedekleme

---

# Lisans

Bu proje aktif geliştirme aşamasındadır.

Copyright © 2026 Protokol360

Tüm hakları saklıdır.

---

# Geliştirici

**Ali ince**

Python • Django • PostgreSQL • Next.js

Protokol ve Kurumsal Yönetim Çözümleri
