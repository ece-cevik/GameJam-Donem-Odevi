# Mimari

## Genel görünüm

```mermaid
flowchart LR
  B[Tarayıcı] -- HTTPS --> RP[Ters vekil / TLS]
  RP --> N[Next.js sunucusu<br/>proxy.ts: CSP + güvenlik başlıkları]
  N --> SA[Server Actions / Route Handlers]
  SA --> SV[Servis katmanı<br/>yetki + doğrulama + iş kuralları]
  SV --> DB[(PostgreSQL)]
  SV --> FS[(STORAGE_DIR<br/>web kökü dışında)]
  W[Worker süreci] --> DB
  W --> SMTP[SMTP]
  W --> GH[GitHub API]
```

- **Katmanlar:** Sayfa ve eylemler (`src/app`) yalnızca girdiyi toplar ve servis çağırır. Yetki kontrolü, doğrulama ve iş kuralları **servis katmanında** (`src/server/services`) uygulanır; böylece hiçbir giriş noktası kontrolü atlayamaz ve testler doğrudan servisleri sınar.
- **Transaction ve eşzamanlılık:** Kontenjan aşımı, son dakika teslim, takım oluşturma gibi yarış koşulu riskli işlemler `db.$transaction` içinde `SELECT … FOR UPDATE` satır kilidiyle yapılır. Tek kullanımlık token'lar `updateMany where usedAt IS NULL` ile atomik tüketilir.
- **Harici servisler:** E-posta gönderimi **outbox** tablosuna yazılır, worker gönderir; SMTP kesintisinde üstel geri çekilmeyle 6 kez denenir, kalıcı hatalar panelde görünür ve elle yeniden denenebilir. GitHub özeti 5 sn zaman aşımıyla alınır, hata başvuruyu engellemez.
- **Yapılandırma:** Etkinliğe özgü her şey `Event.config` (Zod şemalı JSON), kriter tabloları ve şablon tablolarındadır.

## Klasör yapısı

```
prisma/              şema, migration'lar, sentetik seed
scripts/             worker, yedekleme/geri yükleme, duman testi, ER üretici
src/proxy.ts         nonce CSP ve güvenlik başlıkları (Next 16 "proxy" = eski middleware)
src/app/             sayfalar (Türkçe yollar), actions/ (server actions), api/ (dosya, QR, sertifika, dışa aktarım)
src/server/          yalnızca sunucu: env, db, auth (password/session/authz), rate-limit, audit, storage, mail, export
src/server/services/ iş mantığı (modül başına bir dosya)
src/lib/             paylaşılan saf kod: doğrulama şemaları, etkinlik yapılandırması, takım algoritması, tarih yardımcıları
src/components/      arayüz bileşenleri
tests/               birim ve entegrasyon testleri (24 kabul senaryosu)
docs/                bu belgeler
```

## Modül → kod eşlemesi

| # | PDF modülü | Servis | Ana ekranlar |
|---|---|---|---|
| 01 | Kullanıcı ve roller | `auth.ts`, `events.ts` (assignRole/revokeRole), `auth/authz.ts` | `/giris`, `/hesap`, `/admin`, `/panel/[eid]/ayarlar` |
| 02 | Etkinlik ve tema | `events.ts` | `/panel/[eid]/ayarlar`, `/etkinlik/[slug]?tema=` |
| 03 | Başvuru formu | `applications.ts` | `/basvuru/[slug]` |
| 04 | Değerlendirme | `applications.ts` (saveReview, rankApplications) | `/panel/[eid]/basvurular` |
| 05 | Kabul ve aktivasyon | `applications.ts` (accept/decide/respondInvite/expire) | `/aktivasyon`, `/panel/[eid]/eposta` |
| 06 | Eğitimler | `trainings.ts` | `/panel/[eid]/egitimler` |
| 07 | Eğitmen ücretleri | `trainings.ts` (FeeRate, Payout) | `/panel/[eid]/ucretler` |
| 08 | Yoklama | `trainings.ts` (QR, setAttendance) | `/yoklama`, `/panel/[eid]/egitimler/[tid]?qr=1` |
| 09 | Yaratıcı girdiler | `teams.ts` | `/panel/[eid]/yaratici` |
| 10 | Takım oluşturma | `teams.ts` + `lib/team-builder.ts` | `/panel/[eid]/takimlar` |
| 11 | Jam süreci | `events.ts` (tema, uzatma), `teams.ts` (görev, devlog, destek) | `/panel/[eid]/jam`, `/takim`, `/destek` |
| 12 | Oyun teslimi | `games.ts` | `/panel/[eid]/takim`, `/oyunlar/[slug]`, `/oyna/...` |
| 13 | Jüri | `games.ts` | `/panel/[eid]/juri`, `/sonuclar` |
| 14 | Duyuru ve bildirim | `comms.ts` | `/panel/[eid]/duyurular`, `/panel` |
| 15 | Medya ve sosyal | `media.ts` | `/duvar/[slug]`, `/panel/[eid]/medya` |
| 16 | Sertifika | `certificates.ts` | `/panel/[eid]/sertifikalar`, `/belge-dogrula` |
| 17 | Sponsor, bütçe, envanter | `resources.ts` | `/panel/[eid]/kaynaklar` |
| 18 | Arşiv | `queries.ts` | `/arsiv`, `/etkinlik/[slug]` |
| 19 | Raporlar | `stats.ts`, `export.ts` | `/panel/[eid]/raporlar`, `/api/disa-aktar/...` |
| 20 | Yapılandırılabilirlik | `lib/event-config.ts` | `/panel/[eid]/ayarlar` |
