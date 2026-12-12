# BAÜN Game Jam Yönetim Platformu

Balıkesir Üniversitesi Teknokent'te düzenlenen **Oyun Geliştirme Kampı ve Game Jam** organizasyonunun tüm sürecini tek yerden yöneten web platformu. Başvurudan eğitimlere, takım oluşturmadan 48 saatlik jam'e, jüri değerlendirmesinden Demo Day ödüllerine, sertifikalardan arşive kadar her adım kapsanır.

> İleri İnternet Programlama dönem projesi. Projedeki tüm kişisel veriler **sentetiktir**.

## Öne çıkanlar

- **Her şey yapılandırılabilir:** kontenjanlar (varsayılan 16 yazılımcı + 8 tasarımcı), takım kuralı (2 yazılımcı + 1 tasarımcı), tarihler, form alanları, seçim ve jüri kriterleri, e-posta şablonları, tema, SSS. Kodda sabit etkinlik bilgisi yoktur.
- **Çoklu ve etkinlik bazlı roller:** organizatör, eğitmen, yardımcı, jüri, katılımcı. Bir kişi bir etkinlikte jüri, diğerinde eğitmen olabilir.
- **Uçtan uca akış:** BAÜN e-postasıyla doğrulamalı başvuru → ağırlıklı puanlama ve sınıf önceliği → asil/yedek listesi → tek kullanımlık aktivasyon → QR yoklama → eğitmen hakedişleri → dengeli takım dağıtımı → tema otomatik açılışı → sürümlü oyun teslimi → bağımsız jüri puanlama → ödüller → QR doğrulamalı PDF sertifika → arşiv.
- **Güvenlik öncelikli:** OWASP Top 10'a göre tasarlandı. Ayrıntılar [docs/threat-model.md](docs/threat-model.md).
- **Yeni nesil arayüz:** açık/koyu tema, cam efektli kartlar, canlı geri sayım, her etkinliğe özel renk ve yazı tipi teması, mobil uyumlu, klavye ile erişilebilir.

## Teknoloji

| Katman | Seçim | Neden |
|---|---|---|
| Uygulama | Next.js 16 (App Router, Server Actions), React 19, TypeScript (strict) | Sunucu tarafı işleme, yerleşik CSRF korumalı form eylemleri, tek dilde uçtan uca tip güvenliği |
| Veritabanı | PostgreSQL 16 + Prisma 7 | İlişkisel bütünlük, transaction ve satır kilidi (`SELECT … FOR UPDATE`), migration |
| Stil | Tailwind CSS v4 | Tema değişkenleriyle etkinlik bazlı renklendirme |
| Kimlik | argon2id, veritabanı oturumları | Sunucu tarafında anında iptal edilebilir oturumlar |
| Doğrulama | Zod | Tüm girdiler hem istemcide hem sunucuda şemayla doğrulanır |
| Dosya | file-type, sharp, pdf-lib | İçerik bazlı tür tespiti, görsellerin yeniden kodlanması, sertifika üretimi |
| Test | Vitest (birim + entegrasyon), Playwright (duman testi) | |

## Hızlı başlangıç (yerel)

Gereksinimler: Node.js 22+, PostgreSQL 16+.

```bash
npm ci
cp .env.example .env            # DATABASE_URL ve AUTH_SECRET'i doldurun (openssl rand -hex 32)
npx prisma migrate deploy       # şemayı kurar
npm run db:seed                 # sentetik demo verisi + 4 örnek etkinlik
npm run dev                     # http://localhost:3000
npm run worker                  # ayrı terminalde: e-posta kuyruğu, hatırlatmalar, otomatik işlemler
```

### Demo hesapları

Tüm demo hesaplarının parolası `SEED_PASSWORD` değişkeni (boşsa `DemoSifre2026`). Canlı ortamda seed yalnızca `ALLOW_PROD_SEED=1` ile çalışır; demo parolasını mutlaka değiştirin.

| Rol | E-posta |
|---|---|
| Sistem yöneticisi | admin@demo.gamejam.test |
| Organizatör | organizator@demo.gamejam.test, organizator2@demo.gamejam.test |
| Eğitmen | egitmen@demo.gamejam.test, egitmen2@demo.gamejam.test |
| Yardımcı | yardimci@demo.gamejam.test |
| Jüri | juri@, juri2@, juri3@demo.gamejam.test |
| Katılımcı | katilimci@ogr.balikesir.edu.tr |

### Örnek etkinlikler

| Etkinlik | Durum |
|---|---|
| Game Jam 2025 | Arşivlendi (sonuçlar, oyunlar ve sertifikalar görüntülenebilir) |
| Game Jam 2026 Bahar | Tamamlandı |
| Game Jam 2026 Güz | Jam aşamasında (takımlar, görevler, devlog, oynanabilir HTML5 oyun) |
| Game Jam 2027 | Başvurular açık |

## Komutlar

| Komut | Açıklama |
|---|---|
| `npm run dev` / `npm run build && npm start` | Geliştirme / üretim sunucusu |
| `npm run worker` | Arka plan işçisi (e-posta kuyruğu, hatırlatma, süresi geçen davetler, otomatik final sürüm) |
| `npm test` | Birim + entegrasyon testleri (ayrı `gamejam_test` veritabanını sıfırlar) |
| `npm run test:smoke` | Gerçek tarayıcıda 6 rol ile ~40 sayfa duman testi (`BASE_URL`, `CHROME_PATH`) |
| `npm run lint`, `npm run typecheck` | Statik kontroller |
| `npm run db:backup [klasör]` / `npm run db:restore -- <db.dump> [files.tar.gz]` | Yedekleme ve geri yükleme ([docs/backup.md](docs/backup.md)) |

## Canlıya alma

Uygulama durumsuz bir Node.js süreci + bir işçi süreci + PostgreSQL + kalıcı bir dosya klasöründen oluşur.

1. Sunucuda PostgreSQL kurun, uygulamaya **yalnızca kendi veritabanında yetkili** bir kullanıcı açın.
2. Ortam değişkenlerini `.env` veya servis yöneticisi üzerinden verin (`APP_URL` https olmalı, `AUTH_SECRET` en az 32 karakter rastgele, `SMTP_URL` gerçek posta sunucusu, ters vekil arkasında `TRUST_PROXY=1`).
3. `npm ci && npm run build && npx prisma migrate deploy`
4. İki süreci systemd/pm2 ile başlatın: `npm start` ve `npm run worker`.
5. Önüne TLS sonlandıran bir ters vekil (Caddy, nginx) koyun; istek gövdesi sınırını 110 MB yapın (oyun ZIP'leri için).
6. `STORAGE_DIR` klasörünü kalıcı diske bağlayın ve `npm run db:backup`'ı günlük cron ile çalıştırın.

Üretimde `__Host-` önekli Secure çerez, HSTS ve nonce tabanlı katı CSP otomatik devreye girer.

## Dokümantasyon

| Belge | İçerik |
|---|---|
| [docs/architecture.md](docs/architecture.md) | Mimari, klasör yapısı, modül → kod eşlemesi |
| [docs/er-diagram.md](docs/er-diagram.md) | Veritabanı ER diyagramı ve bütünlük kısıtları |
| [docs/permissions.md](docs/permissions.md) | Rol / yetki matrisi |
| [docs/api.md](docs/api.md) | Sunucu eylemleri ve HTTP uç noktaları |
| [docs/threat-model.md](docs/threat-model.md) | Tehdit analizi, OWASP Top 10 eşlemesi |
| [docs/test-report.md](docs/test-report.md) | Test raporu ve 24 kabul senaryosunun sonuçları |
| [docs/backup.md](docs/backup.md) | Yedekleme ve geri yükleme prosedürü |
| [docs/limitations.md](docs/limitations.md) | Bilinen sınırlamalar ve geliştirme önerileri |
