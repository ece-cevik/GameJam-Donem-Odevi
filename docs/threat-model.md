# Tehdit analizi

## Varlıklar ve aktörler

| Varlık | Neden değerli |
|---|---|
| Öğrenci kişisel verileri (ad, öğrenci no, telefon, not ortalaması, transkript) | KVKK kapsamında kişisel veri; sızıntı en yüksek etkili risk |
| Eğitmen ücret ve hakediş bilgileri | Gizli mali veri; yalnızca organizatör ve kişinin kendisi görmeli |
| Seçim sonuçları, jüri puanları, ödüller | Haksız kabul veya ödül manipülasyonu |
| Gizli jam teması | Erken öğrenilirse yarışma adaleti bozulur |
| Teslim edilen oyunlar | Son tarih sonrası değişiklik, başka takımın dosyasına erişim |
| Sertifikalar | Sahte veya iptal edilmiş belge kullanımı |
| Oturumlar ve tek kullanımlık bağlantılar | Hesap ele geçirme |

Tehdit aktörleri: kimliği doğrulanmamış ziyaretçi, başka bir öğrenci (en olası saldırgan; kendi kabulünü veya puanını değiştirmek, başkasının verisini görmek ister), kötü niyetli oyun yükleyen takım, yetkisini aşmaya çalışan eğitmen/jüri.

## Güven sınırları

1. Tarayıcı ↔ sunucu: tüm girdi güvenilmez kabul edilir, Zod şemalarıyla sunucuda yeniden doğrulanır.
2. Sunucu ↔ yüklenen dosyalar: dosya içeriği güvenilmez; içerik tespiti, yeniden kodlama, ayrı ve sandbox'lı sunum.
3. Ana uygulama ↔ HTML5 oyunları: oyun kodu güvenilmez üçüncü taraf kodu gibi ele alınır (aşağıda).
4. Uygulama ↔ harici servisler (SMTP, GitHub): kesinti veya yavaşlık ana akışı bozmaz.

## OWASP Top 10 (2021) eşlemesi

| Risk | Önlem | Kod |
|---|---|---|
| **A01 Bozuk erişim kontrolü / IDOR** | Her servis fonksiyonu etkinlik rolünü ve kaynak sahipliğini kontrol eder; yetki yalnızca istemcideki gizli butonlara bırakılmaz. Kimlikler tahmin edilemez cuid. Yetkisiz erişimde 404 döner, varlık sızdırılmaz. Dosyalar yalnızca `/dosya/[id]` üzerinden yetki kontrolüyle sunulur. | `server/auth/authz.ts`, `services/files.ts`, kabul testleri 06, 07, 12, 14, 18 |
| **A02 Kriptografik hatalar** | Parolalar argon2id. Oturum ve tek kullanımlık token'lar 256 bit rastgele; veritabanında yalnızca SHA-256 özeti saklanır. QR ve oyun oynatma jetonları HMAC-SHA256 ile imzalı ve süreli, sabit zamanlı karşılaştırma. Üretimde HSTS ve `__Host-` önekli Secure çerez. | `server/crypto.ts`, `auth/password.ts` |
| **A03 Enjeksiyon (SQLi, XSS)** | Tüm sorgular Prisma ile parametreli; ham SQL yalnızca etiketli şablon (`$queryRaw\`…\``) ile. React çıktıyı otomatik kaçışlar, `dangerouslySetInnerHTML` yalnızca sabit metinli tema betiği için (kullanıcı verisi içermez). Nonce tabanlı katı CSP (`strict-dynamic`, `object-src 'none'`, `base-uri 'self'`). E-posta şablonlarında değişkenler HTML kaçışlanır. Tema renkleri hex olarak doğrulanır (CSS enjeksiyonu yok). CSV/Excel çıktısında formül enjeksiyonu etkisizleştirilir. | `proxy.ts`, `mail/templates.ts`, `server/export.ts` |
| **A04 Güvensiz tasarım** | Yarış koşulları transaction + satır kilidi ile (son kontenjan, son saniye teslim, takım oluşturma); tek kullanımlık token'lar atomik tüketilir; hakediş oranı anlık görüntü; jüri onayından sonra kilit; gizli tema sunucu saatine göre açılır. | Kabul testleri 02, 05b, 11, 13, 16, 24 |
| **A05 Güvenlik yanlış yapılandırması** | `X-Powered-By` kapalı, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `Cross-Origin-Opener-Policy`. Ortam değişkenleri başlangıçta doğrulanır; eksikse uygulama açılmaz. Hata mesajları iç ayrıntı sızdırmaz. | `proxy.ts`, `next.config.ts`, `server/env.ts`, `server/errors.ts` |
| **A06 Zafiyetli bileşenler** | `npm audit` 0 zafiyet (gerekli yerlerde `overrides`). exceljs, zafiyetli bağımlılıkları nedeniyle write-excel-file ile değiştirildi. | `package.json` |
| **A07 Kimlik doğrulama hataları** | Parola politikası (≥10 karakter, harf + rakam). 5 hatalı denemede 15 dk kilit + IP ve e-posta bazlı hız sınırı. Hata mesajı kullanıcının var olup olmadığını sızdırmaz. Oturum 24 saat hareketsizlikte ve 7 günde sona erer; parola değişince tüm oturumlar iptal edilir; kullanıcı aktif oturumlarını görüp kapatabilir. Organizatörün oluşturduğu hesaplar ilk girişte parola değiştirmeye zorlanır. | `services/auth.ts`, `auth/session.ts` |
| **A08 Yazılım ve veri bütünlüğü** | Sertifikalar sunucuda üretilir, seri numarası + QR ile doğrulanır, iptal anında geçerliliğini yitirir. Oyun sürümleri değişmez kayıt olarak saklanır; final sürüm son tarihten sonra değiştirilemez. | `services/certificates.ts`, `services/games.ts` |
| **A09 Kayıt ve izleme eksikliği** | Kritik işlemler (rol değişikliği, kabul/ret, puan, hakediş düzeltmesi, sertifika iptali, dışa aktarma, giriş hataları) `AuditLog`'a kim, ne zaman, eski/yeni değer ve IP özeti ile yazılır. Organizatör panelinde denetim kaydı ekranı vardır. | `server/audit.ts`, `/panel/[eid]/denetim` |
| **A10 SSRF** | Sunucu kullanıcıdan gelen URL'lere istek atmaz. Tek dış istek GitHub API'sidir; kullanıcı adı `^[a-zA-Z0-9-]{1,39}$` ile doğrulanır ve sabit `api.github.com` adresine 5 sn zaman aşımıyla gönderilir. | `services/applications.ts` |

## CSRF

Form işlemleri Next.js Server Actions ile yapılır: Next, `Origin` başlığını `Host` ile karşılaştırır ve eşleşmeyen istekleri reddeder. Oturum çerezi ayrıca `SameSite=Lax`. GET istekleri durum değiştirmez; e-postadaki tek kullanımlık giriş bağlantısı da sayfa açılınca değil, kullanıcı butona bastığında (POST) tüketilir, böylece e-posta tarayıcılarının bağlantı önizlemesi token'ı yakmaz.

## Dosya yükleme

- Tür, uzantıya değil **dosyanın ilk baytlarına** (magic bytes) göre tespit edilir; amaç başına izinli tür ve boyut sınırı vardır (transkript PDF ≤10 MB, görsel 2–10 MB, eğitim materyali ≤50 MB, oyun ZIP ≤100 MB).
- Görseller sharp ile yeniden kodlanır (EXIF/konum verisi ve gömülü yükler atılır).
- PDF'lerde JavaScript, Launch, EmbeddedFile, OpenAction gibi tehlikeli anahtarlar reddedilir.
- ZIP'ler açılmadan önce incelenir: yol kaçışı (`../`, mutlak yol), sembolik bağlantı, sıkıştırma bombası oranı, dosya sayısı ve uzantı izin listesi.
- Dosyalar rastgele anahtarla web kökü dışında saklanır; özgün ad yalnızca `Content-Disposition` içinde kodlanarak kullanılır. Kullanıcı başına 500 MB kota.
- Sunumda `nosniff`, `sandbox` CSP'si ve resim dışı her şey için `attachment`.

## HTML5 oyun izolasyonu

Teslim edilen oyunlar güvenilmez JavaScript içerir. Önlemler:

1. Oyun `/oyna/<imzalı jeton>/...` yolundan sunulur. Jeton HMAC imzalı, sürüme bağlı ve 6 saat geçerlidir; oturum çerezi gerekmez.
2. Bu yanıtlar `Content-Security-Policy: sandbox allow-scripts …` başlığı taşır ve iframe `sandbox="allow-scripts allow-pointer-lock"` ile, **`allow-same-origin` olmadan** gömülür. Oyun opak bir kökende çalışır: ana sitenin çerezlerini, `localStorage`'ını, DOM'unu okuyamaz, oturum adına istek atamaz.
3. Oyun dosyaları yalnızca yetkili kişilere (yayınlanmış final sürüm herkese; diğerleri takım, organizatör ve jüriye) jeton verilerek açılır.

## Demo modu

`DEMO_MODE=1` tanıtım sitesi içindir. Demo girişi istemciden e-posta almaz; sunucudaki sabit sentetik hesap listesinden birini seçer. Bu giriş IP başına hız sınırına tabidir. Demo hesaplarla açılan oturumlarda bütün sunucu eylemleri merkezi `run()` sarmalayıcısında ve başvuru/şifre eylemlerinde reddedilir (salt okunur). Demo verisi tamamen sentetiktir. Gerçek bir etkinlikte demo modu kapalı tutulmalıdır.

## Kalan riskler

[limitations.md](limitations.md) dosyasına bakın (antivirüs taraması yok, oyunlar için ayrı alan adı önerisi, tek sunucu varsayımı vb.).
