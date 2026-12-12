# Yedekleme ve geri yükleme

## Ne yedeklenir

1. **PostgreSQL veritabanı**: `pg_dump` özel biçimde (sıkıştırılmış, seçici geri yüklenebilir).
2. **Yüklenen dosyalar**: `STORAGE_DIR` klasörü (transkriptler, görseller, oyun yapıları) `tar.gz` olarak.
3. Her yedek için `SHA256SUMS-<zaman>` bütünlük dosyası.

Yedekler kişisel veri içerdiğinden yalnızca sahibinin okuyabileceği izinlerle (`umask 077`) oluşturulur. 14 günden eski yedekler otomatik silinir.

## Yedek alma

```bash
npm run db:backup                 # ./backups altına
npm run db:backup -- /yedek/yolu  # başka klasöre
```

Önerilen cron (her gece 03:00, ayrıca yedekleri sunucu dışına kopyalayın):

```
0 3 * * *  cd /srv/gamejam && npm run db:backup -- /var/backups/gamejam >> /var/log/gamejam-backup.log 2>&1
```

## Geri yükleme

```bash
# Uygulamayı ve worker'ı durdurun, sonra:
npm run db:restore -- backups/db-20261212T030000Z.dump backups/files-20261212T030000Z.tar.gz
# Etkileşimsiz: CONFIRM=yes npm run db:restore -- ...
```

Betik önce SHA-256 bütünlüğünü kontrol eder, onay ister, veritabanını tek transaction içinde geri yükler (`--clean --if-exists --single-transaction`; hata olursa yarım kalmaz) ve arşivde yol kaçışı varsa dosya geri yüklemeyi reddeder.

Geri yüklemeden sonra `npx prisma migrate deploy` çalıştırarak şemanın güncel olduğundan emin olun.

## Doğrulama

Bu prosedür boş bir veritabanına geri yüklenerek denendi: etkinlik sayısı ve dosya klasörleri kaynakla aynı çıktı. Dönemde en az bir kez, yedeği ayrı bir veritabanına geri yükleyip uygulamayı ona bağlayarak deneme yapılması önerilir.
