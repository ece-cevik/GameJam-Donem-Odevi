# Yetki matrisi

Roller **etkinlik bazlıdır** (`EventRole`): bir kullanıcı farklı etkinliklerde farklı rollere, aynı etkinlikte birden çok role sahip olabilir. Sistem yöneticisi (`User.isAdmin`) her etkinlikte organizatör yetkisine sahiptir ve kullanıcı hesaplarını etkinleştirip kapatabilir.

Tüm kontroller sunucuda, servis katmanında yapılır (`requireEventRole`, `requireOrganizer`, kaynak sahipliği kontrolleri). Yetkisiz erişimde kaynağın varlığı sızdırılmaz (404 / "yetkiniz yok").

Kısaltmalar: **O** organizatör, **E** eğitmen, **Y** yardımcı, **J** jüri, **K** katılımcı, **B** başvuru sahibi (giriş yapmış, rolü yok), **Z** ziyaretçi.

| İşlem | O | E | Y | J | K | B | Z |
|---|:-:|:-:|:-:|:-:|:-:|:-:|:-:|
| Yayındaki etkinlik sayfası, arşiv, yayınlanmış oyunlar | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Sertifika doğrulama | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Etkinlik oluşturma/kopyalama, ayarlar, tema, SSS, durum | ✓ | | | | | | |
| Rol atama/geri alma | ✓ | | | | | | |
| Başvuru yapma / güncelleme / geri çekme (kendi) | | | | | | ✓ | |
| Başvuruları görme, puanlama, kabul/ret, dışa aktarma | ✓ | | | | | | |
| Transkript indirme | ✓ | | | | | kendi | |
| Eğitim oluşturma / düzenleme | ✓ | | | | | | |
| Eğitim görüntüleme, materyal indirme | ✓ | ✓ | ✓ | | ✓ | | |
| Materyal ekleme, soru yanıtlama, yoklama alma | ✓ | atandığı | atandığı | | | | |
| QR ile yoklamaya katılma, soru sorma, geri bildirim | | | | | ✓ | | |
| Ücret oranı, hakediş düzeltme/onay/ödeme | ✓ | | | | | | |
| Hakediş görüntüleme | tümü | kendi | kendi | | | | |
| Takım oluşturma, üye taşıma, katılımcı çıkarma | ✓ | | | | | | |
| Takım alanı (görev, devlog, oyun teslimi) | ✓ | | | | kendi takımı | | |
| Destek talebi açma | | | | | ✓ | | |
| Destek taleplerini yanıtlama | ✓ | ✓ | ✓ | | | | |
| Jam teması, süre uzatma | ✓ | | | | | | |
| Gizli tema (açılış zamanından önce) | ✓ | | | | | | |
| Teslim edilen (yayınlanmamış) oyunu oynama | ✓ | | | ✓ | kendi takımı | | |
| Jüri puanlama (kendi değerlendirmesi) | | | | ✓ | | | |
| Jüri kriterleri, ilerleme, sonuç hesaplama, ödül yayınlama | ✓ | | | | | | |
| Halk oylaması (doğrulanmış hesap, kendi takımı hariç, etkinlik başına 1 oy) | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | |
| Duyuru oluşturma | ✓ | | | | | | |
| Duyuru okuma | hedef kitleye göre (rol/takım) |||||||
| Medya paylaşma | ✓ | | | | ✓ | | |
| Beğeni, yorum, şikâyet | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| Medya moderasyonu | ✓ | | | | | | |
| Sertifika şablonu, toplu üretim, iptal | ✓ | | | | | | |
| Kendi sertifikasını indirme | ✓ | ✓ | ✓ | ✓ | ✓ | | |
| Sponsor, bütçe, envanter, yemek, organizasyon görevleri | ✓ | | | | | | |
| İstatistik ve raporlar | ✓ | | | | | | |
| Denetim kaydı | ✓ | | | | | | |
| Kullanıcı etkinleştirme/kapatma | yalnızca sistem yöneticisi |||||||

Notlar:
- Katılımcı rolü geri alındığında (kamptan ayrılma) takım alanına ve teslim işlemlerine erişim anında kesilir (kabul testi 12).
- Jüri, gönderdiği (SUBMITTED) değerlendirmeyi değiştiremez; diğer jürilerin puanlarını göremez.
- Eğitmen yalnızca kendi hakedişini görür (kabul testi 17).
