# Canlıya alma

## Ortam değişkenleri (demo ve tanıtım)

| Değişken | Anlamı |
|---|---|
| `DEMO_MODE=1` | Giriş sayfasında şifresiz demo düğmeleri görünür. Demo hesaplar hiçbir veriyi değiştiremez. Gerçek etkinlikte kapalı tutulmalıdır. |
| `DEMO_SEED=1` + `SEED_PASSWORD` | Veritabanı boşsa sentetik demo verisini yükler. Şifre zorunludur, bilinen varsayılan şifre kullanılmaz. |
| `DEMO_RESET=1` | Her açılışta demo verisini sıfırdan kurar. Yalnızca diski kalıcı olmayan barındırmalarda kullan. |
| `MAIL_DEV_FILES=1` | SMTP yoksa e-postalar gönderilmez, dosyaya yazılır. |

## Seçenek C: Kendi sunucun (Docker)

Bu yöntemde tek bir Linux sunucuda dört konteyner çalışır: PostgreSQL, web uygulaması, arka plan işçisi (e-postalar, hatırlatmalar) ve Caddy. Caddy alan adın için **HTTPS sertifikasını otomatik alır ve yeniler**. Bu düzen bu projede uçtan uca denendi: migration, demo verisi, HTTPS, güvenli çerez ve CSP sorunsuz çalıştı.

> Vercel gibi sunucusuz platformlar bu proje için uygun değildir. Bunun üç nedeni var: yüklenen dosyalar kalıcı diske yazılıyor, oyun ZIP'leri 100 MB'a kadar çıkabiliyor ve sürekli çalışan bir işçi süreci gerekiyor.

## Senin hazırlaman gerekenler

| Ne | Nereden | Not |
|---|---|---|
| **Sunucu** | Teknokent/üniversite sunucusu ya da bir VPS (Hetzner, DigitalOcean, Contabo vb.) | En az 2 GB RAM, 2 vCPU, 40 GB disk, Ubuntu 24.04. Aylık yaklaşık 5 €. GitHub Student Pack'te DigitalOcean kredisi var. |
| **Alan adı** | Üniversiteden alt alan adı (ör. `gamejam.balikesir.edu.tr`) veya kendi alan adın | Alan adının DNS'inde bir **A kaydı** oluşturup sunucunun IP adresine yönlendir. |
| **SMTP (e-posta) bilgisi** | Üniversite bilgi işlem, Gmail "uygulama şifresi" veya Brevo (ücretsiz katmanı var) | Başvuru onayı, aktivasyon ve şifre sıfırlama e-postaları için gerekli. |
| **Açık portlar** | Sunucu güvenlik duvarı | 80 ve 443 açık olmalı. 22 (SSH) yalnızca kendi IP'ne açık kalırsa daha iyi olur. |

## Kurulum adımları (sunucuda)

```bash
# 1) Docker'ı kur
curl -fsSL https://get.docker.com | sh

# 2) Kodu al (private repo için GitHub'da bir deploy key veya kişisel erişim anahtarı kullan)
git clone https://github.com/ece-cevik/GameJam-Donem-Odevi.git gamejam
cd gamejam/deploy

# 3) Ortam değişkenlerini doldur
cp .env.example .env
nano .env          # DOMAIN, POSTGRES_PASSWORD, AUTH_SECRET, SMTP_URL, MAIL_FROM
#   Rastgele değer üretmek için:  openssl rand -hex 32

# 4) Başlat (ilk derleme birkaç dakika sürer)
docker compose up -d --build

# 5) (İsteğe bağlı) Demo verisini yükle: 4 örnek etkinlik ve demo hesaplar
docker compose run --rm -e ALLOW_PROD_SEED=1 -e SEED_PASSWORD='GucluBirDemoSifresi' app npm run db:seed
```

Birkaç dakika sonra `https://ALAN-ADIN` açılır. Durumu `docker compose ps` ile, kayıtları `docker compose logs -f app worker` ile izleyebilirsin.

## Güncelleme

```bash
cd gamejam && git pull && cd deploy && docker compose up -d --build
```

Veritabanı migration'ları her başlatmada otomatik uygulanır.

## Yedekleme

```bash
# Veritabanı yedeği (her gece cron ile çalıştırılması önerilir)
docker compose exec -T db pg_dump -U gamejam -Fc gamejam > ~/yedek/db-$(date +%F).dump
# Yüklenen dosyalar
docker run --rm -v gamejam_storage:/data -v ~/yedek:/yedek alpine tar czf /yedek/files-$(date +%F).tar.gz -C /data .
```

Yedekleri sunucunun dışına da kopyala. Ayrıntılar için [backup.md](backup.md) dosyasına bak.

## Güvenlik kontrol listesi

- [ ] `deploy/.env` dosyası Git'e eklenmedi (`.gitignore` bunu engelliyor).
- [ ] Demo verisi yüklendiyse demo hesapların şifreleri değiştirildi ya da hesaplar admin panelinden kapatıldı.
- [ ] `AUTH_SECRET` ve `POSTGRES_PASSWORD` rastgele üretildi ve başka hiçbir yerde kullanılmıyor.
- [ ] Sunucuda otomatik güvenlik güncellemeleri açık (`unattended-upgrades`).
- [ ] Yedekleme cron'u kuruldu ve bir kez geri yükleme denendi.
