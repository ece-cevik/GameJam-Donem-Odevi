import "dotenv/config";

/** Test veritabanı adresi .env veya ortamdaki TEST_DATABASE_URL'den okunur; adında "test" geçmeyen veritabanı reddedilir. */
export function testDatabaseUrl() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error("TEST_DATABASE_URL tanımlı değil (.env.example'a bakın).");
  if (!/test/.test(new URL(url).pathname)) throw new Error("Testler yalnızca adında 'test' geçen veritabanında çalışır.");
  return url;
}
