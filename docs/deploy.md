# Canlıya alma

## Seçenek A: Vercel (ücretsiz, canlı demo burada çalışıyor)

Uygulama Vercel'e hazırdır: `vercel.json` ve `npm run vercel-build` derleme sırasında veritabanı migration'larını uygular ve istenirse demo verisini yükler.

| Parça | Vercel'deki karşılığı |
|---|---|
| Uygulama | Next.js (sunucusuz fonksiyonlar, `fra1` bölgesi) |
| Veritabanı | Neon Postgres (Vercel Marketplace, ücretsiz katman). `DATABASE_URL` ve `DATABASE_URL_UNPOOLED` otomatik eklenir. |
| Dosyalar | Vercel Blob, **özel (private)** erişim. Dosyalar URL ile açılamaz, yalnızca yetki kontrollü rotalardan sunulur. `BLOB_READ_WRITE_TOKEN` otomatik eklenir. |
| Arka plan işleri | E-postalar, yanıt gönderildikten hemen sonra işlenir (`after`). Diğer zamanlanmış işler her gün Vercel Cron ile `/api/cron` üzerinden çalışır (`CRON_SECRET` ile korunur). |

### Kurulum

1. [vercel.com](https://vercel.com/signup) adresinde **GitHub ile** ücretsiz (Hobby) hesap aç.
2. **Add New → Project** ile `GameJam-Donem-Odevi` reposunu içe aktar. Proje adı varsayılan olarak repo adından gelir, adres `https://gamejam-donem-odevi.vercel.app` olur. **Henüz Deploy'a basma.**
3. Projede **Storage** sekmesinden **Neon (Postgres)** ekle ve projeye bağla.
4. Yine **Storage** sekmesinden **Blob** deposu oluştur, erişimi **Private** seç ve projeye bağla.
5. **Settings → Environment Variables** bölümüne şunları ekle:

| Değişken | Değer |
|---|---|
| `AUTH_SECRET` | `openssl rand -hex 32` ile üretilmiş rastgele değer |
| `CRON_SECRET` | başka bir rastgele değer (en az 16 karakter) |
| `SEED_PASSWORD` | demo hesapların güçlü şifresi |
| `DEMO_MODE`, `DEMO_SEED`, `DEMO_RESET`, `MAIL_DEV_FILES` | hepsi `1` |

6. **Deployments → Redeploy** (ya da ilk Deploy). Derleme 3 ila 5 dakika sürer.

Repoya gönderilen her değişiklik otomatik olarak yeniden yayınlanır.

### Vercel ücretsiz planının sınırları

- Bir istekte yüklenebilecek dosya yaklaşık 4 MB. Büyük oyun ZIP'leri için kendi sunucunu (Seçenek B) kullan.
- Cron işleri günde bir kez çalışır. E-postalar bundan bağımsız olarak hemen gönderilir.
- `DEMO_RESET=1` olduğunda demo verisi her yayında sıfırdan kurulur.

## Ortam değişkenleri (demo ve tanıtım)

| Değişken | Anlamı |
|---|---|
| `DEMO_MODE=1` | Giriş sayfasında şifresiz demo düğmeleri görünür. Demo hesaplar hiçbir veriyi değiştiremez. Gerçek etkinlikte kapalı tutulmalıdır. |
| `DEMO_SEED=1` + `SEED_PASSWORD` | Veritabanı boşsa sentetik demo verisini yükler. Şifre zorunludur, bilinen varsayılan şifre kullanılmaz. |
| `DEMO_RESET=1` | Her yayında (Vercel) veya açılışta demo verisini sıfırdan kurar. Gerçek etkinlikte kullanma. |
| `MAIL_DEV_FILES=1` | SMTP yoksa e-postalar gönderilmez, depoya dosya olarak yazılır. |

## Seçenek B: Kendi sunucun (Docker)

Bu yöntemde tek bir Linux sunucuda dört konteyner çalışır: PostgreSQL, web uygulaması, arka plan işçisi (e-postalar, hatırlatmalar) ve Caddy. Caddy alan adın için **HTTPS sertifikasını otomatik alır ve yeniler**. Bu düzen bu projede uçtan uca denendi: migration, demo verisi, HTTPS, güvenli çerez ve CSP sorunsuz çalıştı.

> Gerçek bir etkinlikte büyük oyun ZIP'leri (100 MB'a kadar) yükleneceği için bu yöntem önerilir. Vercel'de tek istekte yüklenebilecek dosya boyutu yaklaşık 4 MB ile sınırlıdır.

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
