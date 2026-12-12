import { testDatabaseUrl } from "./test-db";
// Testler YALNIZCA ayrı test veritabanında ve sentetik veriyle çalışır
process.env.DATABASE_URL = testDatabaseUrl();
process.env.AUTH_SECRET ??= "test-secret-test-secret-test-secret-123456";
process.env.APP_URL ??= "http://localhost:3000";
process.env.STORAGE_DIR = "./storage-test";
