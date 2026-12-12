# Bilinen sınırlamalar ve geliştirme önerileri

| Konu | Mevcut durum | Öneri |
|---|---|---|
| Antivirüs taraması | Dosyalar içerik türü, yapı ve tehlikeli içerik açısından denetleniyor, ancak imza tabanlı virüs taraması yok. | Yükleme sonrası ClamAV (`clamd`) taraması ve karantina durumu eklenebilir. |
| Oyun izolasyonu | Oyunlar aynı alan adında, sandbox CSP ve `allow-same-origin` içermeyen iframe ile opak kökende çalışıyor. | En güçlü izolasyon için oyunlar ayrı bir alan adından (ör. `oyun-cdn.ornek.edu.tr`) sunulabilir. |
| Öğrenci doğrulama | OBS entegrasyonu olmadığı varsayıldı (PDF gereği); öğrencilik, BAÜN e-posta doğrulaması + transkript + organizatörün elle "doğrulandı" işaretiyle sağlanıyor. | Üniversite OBS/SSO API'si sağlanırsa eklenebilir. |
| Dosya depolama | Yerel disk. Tek sunucu için uygun. | Birden fazla sunucuda S3 uyumlu nesne depolamaya geçilmeli (`storage.ts` tek arayüz). |
| Hız sınırı | Veritabanı tabanlı sabit pencere; ters vekil arkasında `TRUST_PROXY=1` ayarlanmazsa IP bazlı sınırlar vekil IP'sine uygulanır. | Yüksek trafikte Redis tabanlı kayan pencere. |
| E-posta | Geliştirmede `SMTP_URL` boşsa e-postalar gönderilmek yerine `storage/mail-dev/` klasörüne JSON olarak yazılır. Üretimde `SMTP_URL` yoksa gönderim hata verir ve e-postalar kuyrukta bekler (panelde görünür). | Canlıda gerçek SMTP sunucusu tanımlanmalı. |
| İki faktörlü doğrulama | Yok. | Organizatör ve admin hesapları için TOTP eklenebilir. |
| Gerçek zamanlı güncelleme | Etkinlik duvarı ve QR ekranı periyodik yenileme ile güncelleniyor (WebSocket yok). | Gerekirse Server-Sent Events. |
| Erişilebilirlik | Klavye ile gezinme, odak halkaları, ARIA etiketleri ve renk kontrastı gözetildi; otomatik erişilebilirlik denetimi (axe) yapılmadı. | CI'a axe-core eklenebilir. |
| Canlı yayın | Canlı adres, sunucu ve alan adı bilgisi proje sahibince sağlanmalı; README'deki adımlar hazır. | |
