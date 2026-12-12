# Test raporu

**Tarih:** 12 Aralık 2026 · **Ortam:** Node.js 22, PostgreSQL 16, Next.js 16.5 · **Sonuç:** 48/48 otomatik test geçti, tarayıcı duman testi hatasız.

## Nasıl çalıştırılır

```bash
npm test                      # birim + entegrasyon (TEST_DATABASE_URL'deki ayrı veritabanını sıfırlar)
npm run test:smoke            # çalışan sunucuya karşı gerçek tarayıcıda duman testi
npm run lint && npm run typecheck && npm audit
```

JUnit çıktısı `reports/test-report.xml` dosyasına yazılır (CI'da kullanılabilir).

## Kapsam

| Katman | Ne test edilir |
|---|---|
| Birim | Takım oluşturma algoritması (kural, denge, determinizm, yetersiz kontenjan), girdi doğrulama şemaları, CSV/Excel/PDF dışa aktarma ve formül enjeksiyonu |
| Entegrasyon | PDF'teki 24 kritik kabul senaryosu + ek güvenlik senaryoları. Servis katmanı gerçek PostgreSQL üzerinde çalıştırılır; eşzamanlılık senaryoları paralel isteklerle (`Promise.all`) gerçekten yarıştırılır. |
| Uçtan uca (duman) | 6 rol (ziyaretçi, organizatör, katılımcı, eğitmen, jüri, admin) ile 40 sayfa gerçek Chrome'da açılır; HTTP hatası, JavaScript hatası veya CSP ihlali olursa test başarısız olur. Hem geliştirme hem üretim derlemesinde (nonce CSP açıkken) çalıştırıldı. |
| Statik | TypeScript strict (0 hata), ESLint (0 hata; 13 uyarı `<img>` kullanımı, bilinçli: görseller yetkili dosya rotasından geliyor), `npm audit` 0 zafiyet |
| Operasyon | Yedek alma ve ayrı bir veritabanına geri yükleme elle denendi; kayıt sayıları ve dosyalar doğrulandı. |

## Sonuçlar

| Test | Dosya | Sonuç |
|---|---|---|
| 01 Mükerrer başvuru engellenir (aynı öğrenci no, farklı hesap) | acceptance.test.ts | ✓ |
| 01b Üniversite dışı e-posta başvuramaz | acceptance.test.ts | ✓ |
| 02 Son kontenjan için iki eş zamanlı kabul kotayı aşmaz | acceptance.test.ts | ✓ |
| 03 Önceki etkinlikte reddedilen öğrenci tanınır ve öncelik alır | acceptance.test.ts | ✓ |
| 04 E-posta hatasında kabul kaydı korunur ve tekrar gönderilir | acceptance.test.ts | ✓ |
| 05 Geçici kimlik bilgisi (aktivasyon bağlantısı) yeniden kullanılamaz | acceptance.test.ts | ✓ |
| 05b Eş zamanlı tüketimde token yalnızca bir kez kullanılır | acceptance.test.ts | ✓ |
| 06 Başkasının transkriptine erişim engellenir | acceptance.test.ts | ✓ |
| 07 Yetkisiz etkinliğe erişim engellenir | acceptance.test.ts | ✓ |
| 08 Süresi dolmuş QR reddedilir | acceptance.test.ts | ✓ |
| 09 Mükerrer yoklama reddedilir | acceptance.test.ts | ✓ |
| 10 Yetersiz tasarımcıda tutarsız takım üretilmez (servis) | acceptance.test.ts | ✓ |
| 11 Yarışma teması erken okunamaz | acceptance.test.ts | ✓ |
| 12 Ayrılan üyenin yetkileri güncellenir | acceptance.test.ts | ✓ |
| 13 Süre sonrası teslim engellenir; uzatma sonrası kabul edilir | acceptance.test.ts | ✓ |
| 14 Başka jürinin puanı değiştirilemez; onaylı değerlendirme kilitlidir | acceptance.test.ts | ✓ |
| 15 Hatalı ağırlıklar ve aralık dışı puanlar reddedilir | acceptance.test.ts | ✓ |
| 16 Onaylı hakediş tarife değişikliğinden etkilenmez | acceptance.test.ts | ✓ |
| 17 Süre düzeltmesi denetlenir (kayıt + gerekçe zorunlu) | acceptance.test.ts | ✓ |
| 18 Başka kişinin ücreti okunamaz | acceptance.test.ts | ✓ |
| 19 Zararlı / izinsiz dosya reddedilir | acceptance.test.ts | ✓ |
| 20 Yeni görsel tema eski temayı etkilemez | acceptance.test.ts | ✓ |
| 21 GitHub kesintisinde sistem çalışmaya devam eder | acceptance.test.ts | ✓ |
| 22 İptal edilen belge geçersizdir | acceptance.test.ts | ✓ |
| 23 HTML5 oyun izoledir: imzalı oynatma jetonu taklit edilemez / süresi dolar | acceptance.test.ts | ✓ |
| 24 Eş zamanlı oylar tutarlı kalır (kişi başı tek oy) | acceptance.test.ts | ✓ |
| Giriş: kaba kuvvet sonrası hesap kilitlenir, hata mesajı kullanıcı varlığını sızdırmaz | acceptance.test.ts | ✓ |
| Pasif hesap giriş yapamaz | acceptance.test.ts | ✓ |
| Yaratıcı girdiler takım dışından okunamaz | acceptance.test.ts | ✓ |
| Organizatör olmayan dosya: başka kullanıcının özel medya dosyası okunamaz | acceptance.test.ts | ✓ |
| CSV formül enjeksiyonunu etkisizleştirir | export.test.ts | ✓ |
| Excel dosyası üretir | export.test.ts | ✓ |
| Türkçe karakterli PDF üretir ve uzun tabloyu sayfalara böler | export.test.ts | ✓ |
| 16 yazılımcı + 8 tasarımcı → 8 takım, her biri 2+1 | team-builder.test.ts | ✓ |
| [Kabul 10] yetersiz tasarımcıda hiç takım üretilmez | team-builder.test.ts | ✓ |
| dengeli: takım puan toplamları arasındaki fark küçük | team-builder.test.ts | ✓ |
| aynı tohum aynı sonucu, farklı tohum farklı dağılımı verebilir (tekrarlanabilir rastgelelik) | team-builder.test.ts | ✓ |
| fazla katılımcı varsa uyarıyla dağıtılır | team-builder.test.ts | ✓ |
| geçerli başvuru kabul edilir, telefon normalize edilir | validation.test.ts | ✓ |
| GNO 0-4 dışında reddedilir | validation.test.ts | ✓ |
| https olmayan portfolyo reddedilir (javascript: URL vb.) | validation.test.ts | ✓ |
| GitHub URL&apos;si kullanıcı adına indirgenir, geçersiz ad reddedilir | validation.test.ts | ✓ |
| zayıf şifre reddedilir | validation.test.ts | ✓ |
| telefon biçimi | validation.test.ts | ✓ |
| varsayılan yapılandırma geçerli | validation.test.ts | ✓ |
| yinelenen yaratıcı girdi anahtarı reddedilir | validation.test.ts | ✓ |
| CSV formül enjeksiyonu etkisizleştirilir | validation.test.ts | ✓ |
| datetime-local Türkiye saati olarak yorumlanır | validation.test.ts | ✓ |
## Testlerin bulduğu ve düzeltilen hatalar

- Ödeme tarihi veya bütçe tarihi içeren tabloların Excel'e aktarımı tarih biçimi eksikliği nedeniyle hata veriyordu; düzeltildi ve teste bağlandı.
- Geliştirme modunda CSP, satır içi stilleri engelliyordu (duman testi yakaladı); geliştirme ve üretim CSP'leri ayrıldı.
- Bildirim bağlantıları etkinlik kimliği içermiyordu; düzeltildi.
