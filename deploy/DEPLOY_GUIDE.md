# Protokol360 Canlıya Alma Rehberi (Ubuntu 24.04 VDS)

Bu rehber, **Protokol360** uygulamasını `protokol360.com.tr` alan adı altında yüksek güvenlikli, SSL sertifikalı ve 7/24 otomatik yedeklemeli olarak canlıya almanız için hazırlanmıştır.

---

## 1. Sunucu (VDS) Gereksinimleri
- **İşletim Sistemi:** Ubuntu 24.04 LTS (Türkiye lokasyonlu VDS önerilir)
- **Minimum Donanım:** 4 vCPU, 8 GB RAM, 60+ GB NVMe SSD
- **Açık Portlar:** Yalnızca `22` (SSH), `80` (HTTP), `443` (HTTPS)

## 2. Natro Alan Adı (DNS) Ayarları
Natro DNS panelinden (veya Cloudflare üzerinden) şu kayıtları ekleyin:
- `A` kaydı: `@` → `SUNUCU_IP_ADRESINIZ`
- `A` kaydı: `www` → `SUNUCU_IP_ADRESINIZ`
- E-posta OTP maillerinin spama düşmemesi için Natro panelindeki **SPF, DKIM ve DMARC** kayıtlarını aktif edin.

## 3. Sunucu Güvenlik Sıkılaştırması ve Docker Kurulumu
Sunucuya SSH ile bağlanıp aşağıdaki komutları çalıştırın:

```bash
# Sistem güncellemesi ve güvenlik duvarı
apt update && apt upgrade -y
apt install -y ufw fail2ban git curl

ufw allow 22/tcp
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable

systemctl enable --now fail2ban

# Docker kurulumu
curl -fsSL https://get.docker.com | sh
```

## 4. Projeyi İndirme ve `.env.prod` Hazırlama
```bash
mkdir -p /opt/protokol360
cd /opt/protokol360
git clone https://github.com/aliince77/protokol360.git .

cp .env.prod.example .env.prod
# Güçlü bir SECRET_KEY üretmek için:
python3 -c "import secrets; print(secrets.token_urlsafe(50))"

# .env.prod dosyasını düzenleyin (SECRET_KEY, POSTGRES_PASSWORD, SMTP şifresi):
nano .env.prod
```

## 5. SSL Sertifikası Alma (Let's Encrypt) ve Başlatma
İlk SSL sertifikasını almak için geçici olarak 80 portu üzerinden certbot çalıştırın:

```bash
docker run --rm -it -p 80:80 \
  -v protokol360_certbot_conf:/etc/letsencrypt \
  certbot/certbot certonly --standalone \
  -d protokol360.com.tr -d www.protokol360.com.tr
```

Ardından tüm sistemi ayağa kaldırın:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

## 6. İlk Sistem Yöneticisi Hesabını Oluşturma
```bash
docker compose -f docker-compose.prod.yml exec backend \
  python manage.py createsuperuser
```

## 7. Günlük Bakım ve Güncelleme
- **Otomatik Yedekler:** `db_backup` servisi her gün veritabanını sıkıştırıp `/opt/protokol360/backups/` klasörüne kaydeder (14 günlük geçmiş tutulur).
- **Yeni Güncelleme Yayınlama:**
  ```bash
  cd /opt/protokol360
  git pull
  docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
  ```
- **SSL Yenileme (3 ayda bir cron):**
  ```bash
  0 3 * * 1 docker compose -f /opt/protokol360/docker-compose.prod.yml stop nginx && \
    docker run --rm -p 80:80 -v protokol360_certbot_conf:/etc/letsencrypt certbot/certbot renew --quiet && \
    docker compose -f /opt/protokol360/docker-compose.prod.yml start nginx
  ```
