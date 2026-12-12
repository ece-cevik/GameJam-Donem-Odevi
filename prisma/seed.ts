/**
 * SENTETİK demo verisi – gerçek öğrenci verisi KULLANILMAZ. İsimler/numaralar rastgele üretilir.
 * 4 örnek etkinlik: başvurusu açık · Game Jam aşamasında · tamamlanmış · arşivlenmiş.
 * Demo şifresi SEED_PASSWORD ortam değişkeninden alınır (yoksa yerel geliştirme için varsayılan).
 */
import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { crc32 } from "node:zlib";
import { createHash, randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "@node-rs/argon2";
import { PrismaClient, type Category, type Prisma } from "../src/generated/prisma/client";
import { defaultEventConfig } from "../src/lib/event-config";
import { buildTeams } from "../src/lib/team-builder";

if (process.env.NODE_ENV === "production" && process.env.ALLOW_PROD_SEED !== "1") {
  console.error("Üretimde seed çalıştırmak için ALLOW_PROD_SEED=1 gerekir.");
  process.exit(1);
}
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }) });
const PASSWORD = process.env.SEED_PASSWORD || "DemoSifre2026";
let rng = 42;
const rnd = () => ((rng = (rng * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)]!;
const H = 3600_000, D = 24 * H;
const now = Date.now();
const at = (days: number, hours = 0) => new Date(now + days * D + hours * H);
const STORAGE = path.resolve(process.env.STORAGE_DIR || "./storage");

const FIRST = ["Ahmet", "Ayşe", "Mehmet", "Zeynep", "Mustafa", "Elif", "Can", "Ece", "Burak", "Selin", "Emre", "Deniz", "Kaan", "İrem", "Oğuz", "Buse", "Yiğit", "Melis", "Arda", "Nehir", "Efe", "Defne", "Baran", "Ceren", "Umut", "Sena", "Tuna", "Gizem", "Onur", "Ilgın"];
const LAST = ["Yılmaz", "Kaya", "Demir", "Şahin", "Çelik", "Yıldız", "Aydın", "Öztürk", "Arslan", "Doğan", "Kılıç", "Aslan", "Çetin", "Koç", "Kurt", "Özdemir", "Polat", "Erdem", "Güneş", "Aksoy"];
const FACULTIES: Record<string, string[]> = {
  "Mühendislik Fakültesi": ["Bilgisayar Mühendisliği", "Elektrik-Elektronik Mühendisliği", "Endüstri Mühendisliği", "Makine Mühendisliği"],
  "Fen-Edebiyat Fakültesi": ["Matematik", "Fizik"],
  "Mimarlık Fakültesi": ["Mimarlık", "İç Mimarlık"],
  "Güzel Sanatlar Fakültesi": ["Grafik Tasarımı", "Resim"],
  "Necatibey Eğitim Fakültesi": ["Bilgisayar ve Öğretim Teknolojileri Eğitimi"],
};

async function storeFile(buf: Buffer, opts: { purpose: string; visibility: "PUBLIC" | "PRIVATE"; mime: string; name: string; ownerId?: string; eventId?: string }) {
  const key = randomBytes(24).toString("base64url");
  await mkdir(path.join(STORAGE, "objects"), { recursive: true });
  await writeFile(path.join(STORAGE, "objects", key), buf);
  return db.fileObject.create({ data: { storageKey: key, purpose: opts.purpose, visibility: opts.visibility, mime: opts.mime, size: buf.length, sha256: createHash("sha256").update(buf).digest("hex"), originalName: opts.name, ownerId: opts.ownerId, eventId: opts.eventId } });
}
const fakePdf = (title: string) => Buffer.from(`%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 100]/Contents 4 0 R/Resources<<>>>>endobj 4 0 obj<</Length 44>>stream\nBT /F1 12 Tf 10 50 Td (SENTETIK ${title.replace(/[()\\]/g, "")}) Tj ET\nendstream endobj\ntrailer<</Root 1 0 R>>\n%%EOF`);

/** Yalnızca "store" yöntemli minimal ZIP yazıcı (demo HTML5 oyunu için) */
function zip(files: Record<string, string>) {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const data = Buffer.from(content), nm = Buffer.from(name), crc = crc32(data);
    const lh = Buffer.alloc(30); lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(data.length, 18); lh.writeUInt32LE(data.length, 22); lh.writeUInt16LE(nm.length, 26);
    parts.push(lh, nm, data);
    const ch = Buffer.alloc(46); ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(data.length, 20); ch.writeUInt32LE(data.length, 24); ch.writeUInt16LE(nm.length, 28); ch.writeUInt32LE(offset, 42);
    central.push(ch, nm);
    offset += 30 + nm.length + data.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(Object.keys(files).length, 8); end.writeUInt16LE(Object.keys(files).length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...parts, cd, end]);
}
const DEMO_GAME = `<!doctype html><html lang="tr"><meta charset="utf-8"><title>Neon Kaçış</title><style>html,body{margin:0;background:#0b0b14;color:#fff;font-family:sans-serif;overflow:hidden}canvas{display:block;margin:auto}</style><body><canvas id="c" width="800" height="450"></canvas><script src="game.js"></script></body></html>`;
const DEMO_JS = `const c=document.getElementById("c"),x=c.getContext("2d");let p={x:100,y:225,vy:0},obs=[],t=0,score=0,over=false;
addEventListener("keydown",e=>{if(e.code==="Space"){if(over){obs=[];score=0;over=false}p.vy=-7}});addEventListener("pointerdown",()=>{if(over){obs=[];score=0;over=false}p.vy=-7});
function loop(){t++;x.fillStyle="#0b0b14";x.fillRect(0,0,800,450);if(!over){p.vy+=.35;p.y+=p.vy;if(t%90===0){const g=140+Math.random()*120;obs.push({x:800,g})}obs.forEach(o=>o.x-=4);obs=obs.filter(o=>o.x>-60);
for(const o of obs){if(p.x+14>o.x&&p.x-14<o.x+50&&(p.y-14<o.g-70||p.y+14>o.g+70))over=true;if(o.x===96)score++}if(p.y>450||p.y<0)over=true}
x.fillStyle="#2f6bff";obs.forEach(o=>{x.fillRect(o.x,0,50,o.g-70);x.fillRect(o.x,o.g+70,50,450)});x.fillStyle="#22d3ee";x.beginPath();x.arc(p.x,p.y,14,0,7);x.fill();
x.fillStyle="#fff";x.font="20px sans-serif";x.fillText("Skor: "+score,20,30);if(over)x.fillText("Oyun bitti – boşluk/tıkla ile yeniden",220,225);requestAnimationFrame(loop)}loop();`;

async function main() {
  console.log("Veritabanı temizleniyor (yalnızca geliştirme)...");
  const tables = await db.$queryRaw<{ tablename: string }[]>`SELECT tablename FROM pg_tables WHERE schemaname='public' AND tablename <> '_prisma_migrations'`;
  await db.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(", ")} CASCADE`);

  const pw = await hash(PASSWORD, { memoryCost: 19456, timeCost: 2, parallelism: 1, algorithm: 2 });
  const depts: { id: string; faculty: string }[] = [];
  for (const [f, ds] of Object.entries(FACULTIES)) {
    const fac = await db.faculty.create({ data: { name: f } });
    for (const d of ds) depts.push({ id: (await db.department.create({ data: { facultyId: fac.id, name: d } })).id, faculty: f });
  }
  const mk = (email: string, name: string, extra: Partial<Prisma.UserCreateInput> = {}) => db.user.create({ data: { email, name, passwordHash: pw, emailVerifiedAt: new Date(), ...extra } });
  const admin = await mk("admin@demo.gamejam.test", "Sistem Yöneticisi", { isSystemAdmin: true });
  const org1 = await mk("organizator@demo.gamejam.test", "Dr. Organizatör Hoca");
  const org2 = await mk("organizator2@demo.gamejam.test", "Arş. Gör. Yardımcı Organizatör");
  const ins1 = await mk("egitmen@demo.gamejam.test", "Eğitmen Unity Uzmanı", { bio: "10 yıllık oyun geliştirici" });
  const ins2 = await mk("egitmen2@demo.gamejam.test", "Eğitmen Pixel Art");
  const asst = await mk("yardimci@demo.gamejam.test", "Yardımcı Eğitmen");
  const jury = [await mk("juri@demo.gamejam.test", "Jüri Üyesi Bir"), await mk("juri2@demo.gamejam.test", "Jüri Üyesi İki"), await mk("juri3@demo.gamejam.test", "Jüri Üyesi Üç")];

  // 40 sentetik öğrenci (ilki demo katılımcı hesabı)
  const students: { id: string; name: string; email: string; no: string }[] = [];
  for (let i = 0; i < 40; i++) {
    const name = i === 0 ? "Demo Katılımcı" : `${pick(FIRST)} ${pick(LAST)}`;
    const no = `20${21 + (i % 5)}${String(100000 + i * 37).slice(-6)}`;
    const email = i === 0 ? "katilimci@ogr.balikesir.edu.tr" : `${no}@ogr.balikesir.edu.tr`;
    const u = await db.user.create({ data: { email, name, passwordHash: pw, emailVerifiedAt: new Date(), phone: `0555${String(1000000 + i).slice(-7)}` } });
    students.push({ id: u.id, name, email, no });
  }

  type Spec = { slug: string; name: string; year: number; status: "PUBLISHED" | "ARCHIVED"; base: number; theme: [string, string, string, string]; jamTheme: string; stage: "APPLICATION" | "JAM" | "DONE" };
  const specs: Spec[] = [
    { slug: "game-jam-2025", name: "BAÜN Game Jam 2025", year: 2025, status: "ARCHIVED", base: -420, theme: ["#1d4ed8", "#38bdf8", "#050b18", "Outfit"], jamTheme: "Zaman Döngüsü", stage: "DONE" },
    { slug: "game-jam-2026-bahar", name: "BAÜN Game Jam 2026 Bahar", year: 2026, status: "PUBLISHED", base: -200, theme: ["#0284c7", "#22d3ee", "#04121c", "Sora"], jamTheme: "Küçük Ama Güçlü", stage: "DONE" },
    { slug: "game-jam-2026-guz", name: "BAÜN Oyun Geliştirme Kampı ve Game Jam 2026 Güz", year: 2026, status: "PUBLISHED", base: -30, theme: ["#2f6bff", "#22d3ee", "#050b18", "Space Grotesk"], jamTheme: "Kayıp Sinyal", stage: "JAM" },
    { slug: "game-jam-2027", name: "BAÜN Game Jam 2027 Bahar", year: 2027, status: "PUBLISHED", base: 0, theme: ["#1f6feb", "#38bdf8", "#050b18", "Space Grotesk"], jamTheme: "Henüz belirlenmedi", stage: "APPLICATION" },
  ];

  for (const sp of specs) {
    const b = sp.base;
    const dates = sp.stage === "APPLICATION"
      ? { applicationStart: at(-5), applicationEnd: at(10), trainingStart: at(15), trainingEnd: at(25), creativeDeadline: at(24), themeRevealAt: at(27, 9), jamStart: at(27, 9), jamEnd: at(29, 17), resultsAt: at(30, 14) }
      : sp.stage === "JAM"
        ? { applicationStart: at(b), applicationEnd: at(b + 7), trainingStart: at(b + 10), trainingEnd: at(-2), creativeDeadline: at(-3), themeRevealAt: at(-1), jamStart: at(-1), jamEnd: at(1, 6), resultsAt: at(3) }
        : { applicationStart: at(b), applicationEnd: at(b + 14), trainingStart: at(b + 20), trainingEnd: at(b + 30), creativeDeadline: at(b + 29), themeRevealAt: at(b + 32), jamStart: at(b + 32), jamEnd: at(b + 34), resultsAt: at(b + 35) };
    const ev = await db.event.create({
      data: {
        slug: sp.slug, name: sp.name, year: sp.year, status: sp.status, location: "Balıkesir Üniversitesi Teknokent, Çağış Kampüsü",
        description: "Balıkesir Üniversitesi öğrencilerine yönelik oyun geliştirme kampı: önce Unity/Godot, oyun tasarımı ve pixel art eğitimleri, ardından 2 yazılımcı + 1 tasarımcıdan oluşan takımlarla 48 saatlik Game Jam ve Demo Day. İlk 3 takım ödül kazanır!",
        contactEmail: "gamejam@demo.gamejam.test", rules: "• Takımlar 2 yazılımcı ve 1 tasarımcıdan oluşur.\n• Oyun Jam süresi içinde geliştirilmelidir; hazır varlıklar lisanslı olmalıdır.\n• Teslimler son tarihe kadar platform üzerinden yapılır.",
        ...dates, votingEnd: dates.resultsAt, config: defaultEventConfig,
        faq: [{ q: "Kimler başvurabilir?", a: "Balıkesir Üniversitesi'nin tüm öğrencileri üniversite e-postalarıyla başvurabilir." }, { q: "Deneyim gerekli mi?", a: "Hayır. Eğitim kampı temel seviyeden başlar; 2. ve 3. sınıflara öncelik verilir." }, { q: "Ücretli mi?", a: "Hayır, etkinlik ücretsizdir; yemek ve ikram sağlanır." }],
        jamTheme: sp.jamTheme, programmerQuota: 16, designerQuota: 8,
      },
    });
    const theme = await db.eventTheme.create({ data: { eventId: ev.id, version: 1, primaryColor: sp.theme[0], accentColor: sp.theme[1], bgColor: sp.theme[2], fontFamily: sp.theme[3], layout: sp.stage === "APPLICATION" ? "CENTERED" : "HERO_LEFT" } });
    if (sp.stage === "DONE") await db.eventTheme.create({ data: { eventId: ev.id, version: 2, primaryColor: "#64748b", accentColor: "#94a3b8", bgColor: "#0f172a", fontFamily: "Inter", layout: "SPLIT" } });
    await db.event.update({ where: { id: ev.id }, data: { activeThemeId: theme.id } });

    const role = (userId: string, r: "ORGANIZER" | "INSTRUCTOR" | "ASSISTANT" | "JURY" | "PARTICIPANT") => db.eventRole.create({ data: { userId, eventId: ev.id, role: r } });
    await role(org1.id, "ORGANIZER"); await role(org2.id, "ORGANIZER"); await role(ins1.id, "INSTRUCTOR"); await role(ins2.id, "INSTRUCTOR"); await role(asst.id, "ASSISTANT");
    for (const j of jury) await role(j.id, "JURY");
    // Aynı kişi birden fazla rol: org2 aynı zamanda jüri
    await role(org2.id, "JURY");

    const sel = [["Motivasyon", 30], ["Teknik yetkinlik", 40], ["Portfolyo / GitHub", 30]] as const;
    const crit = [];
    for (const [i, [n, w]] of sel.entries()) crit.push(await db.selectionCriterion.create({ data: { eventId: ev.id, name: n, weight: w, maxScore: 10, order: i } }));
    const jc = [];
    for (const [i, [n, w]] of ([["Eğlence / oynanış", 30], ["Temaya uygunluk", 25], ["Görsel & ses", 25], ["Teknik başarı", 20]] as const).entries()) jc.push(await db.juryCriterion.create({ data: { eventId: ev.id, name: n, weight: w, minScore: 1, maxScore: 10, order: i } }));
    await db.awardCategory.createMany({ data: [{ eventId: ev.id, name: "Jüri Ödülü", kind: "JURY_RANK", prize: "1.: 15.000₺ · 2.: 10.000₺ · 3.: 5.000₺" }, { eventId: ev.id, name: "Halkın Favorisi", kind: "PUBLIC_FAVORITE", prize: "Oyun kulaklığı" }] });
    await db.sponsor.createMany({ data: [{ eventId: ev.id, name: "Demo Teknoloji A.Ş.", tier: "Altın", cashAmount: 20000, url: "https://example.com" }, { eventId: ev.id, name: "Örnek Yazılım", tier: "Gümüş", cashAmount: 0, inKind: "8 adet çizim tableti" }] });
    await db.budgetItem.createMany({ data: [{ eventId: ev.id, kind: "INCOME", category: "Sponsorluk", amount: 20000, description: "Demo Teknoloji nakdi destek", date: dates.applicationStart }, { eventId: ev.id, kind: "EXPENSE", category: "Yemek", amount: 7500, description: "Jam süresince ikram", date: dates.jamStart }, { eventId: ev.id, kind: "EXPENSE", category: "Ödül", amount: 30000, description: "Ödül havuzu", date: dates.resultsAt }] });
    await db.feeRate.createMany({ data: [{ eventId: ev.id, role: "INSTRUCTOR", hourlyRate: 1500 }, { eventId: ev.id, role: "ASSISTANT", hourlyRate: 600 }, { eventId: ev.id, role: "INSTRUCTOR", userId: ins1.id, hourlyRate: 2000 }] });

    // Başvurular
    const pool = sp.stage === "APPLICATION" ? students.slice(1, 31) : students.slice(0, 36);
    const apps = [];
    for (const [i, s] of pool.entries()) {
      const cat: Category = i % 3 === 2 ? "DESIGNER" : "PROGRAMMER";
      const dept = cat === "DESIGNER" ? pick(depts.filter((d) => /Güzel|Mimarlık/.test(d.faculty))) : pick(depts.filter((d) => /Mühendislik|Eğitim|Fen/.test(d.faculty)));
      const tr = await storeFile(fakePdf(`Transkript ${s.no}`), { purpose: "TRANSCRIPT", visibility: "PRIVATE", mime: "application/pdf", name: "transkript.pdf", ownerId: s.id, eventId: ev.id });
      apps.push(await db.application.create({
        data: {
          eventId: ev.id, userId: s.id, fullName: s.name, studentNo: s.no, phone: "05551234567", email: s.email, departmentId: dept.id, classYear: 1 + Math.floor(rnd() * 4), gpa: (2 + rnd() * 2).toFixed(2),
          category: cat, transcriptFileId: tr.id, github: cat === "PROGRAMMER" && rnd() > 0.4 ? "octocat" : null, tools: cat === "PROGRAMMER" ? "Unity, C#, Godot" : "Figma, Aseprite, Blender",
          motivation: "Oyun geliştirmeyi takım içinde deneyimlemek ve portfolyomu güçlendirmek istiyorum.", studentVerified: sp.stage !== "APPLICATION",
          priorRejected: sp.year === 2026 && i % 7 === 0,
        },
      }));
    }
    // Puanlama (organizatörlerin bağımsız puanları)
    for (const a of apps.slice(0, sp.stage === "APPLICATION" ? 12 : apps.length)) {
      for (const r of [org1, org2]) {
        const scores: Record<string, number> = {};
        let total = 0;
        for (const c of crit) { const v = Math.round((4 + rnd() * 6) * 2) / 2; scores[c.id] = v; total += (v / c.maxScore) * c.weight; }
        await db.review.create({ data: { applicationId: a.id, reviewerId: r.id, scores, total: total.toFixed(2), privateNote: "Sentetik not" } });
      }
    }
    if (sp.stage === "APPLICATION") continue;

    // Seçim: 16 yazılımcı + 8 tasarımcı onaylı, kalanlar yedek/ret
    const progs = apps.filter((a) => a.category === "PROGRAMMER"), des = apps.filter((a) => a.category === "DESIGNER");
    const confirmed = [...progs.slice(0, 16), ...des.slice(0, 8)];
    for (const a of apps) {
      const ok = confirmed.includes(a);
      await db.application.update({ where: { id: a.id }, data: { status: ok ? "CONFIRMED" : sp.year === 2025 ? "REJECTED" : "WAITLISTED", decidedAt: dates.applicationEnd, decisionReason: ok ? "Puan sıralaması – asil" : "Kontenjan dolu" } });
      if (ok) await role(a.userId, "PARTICIPANT");
    }

    // Eğitimler + yoklama + hakediş
    const titles = ["Oyun Tasarımına Giriş", "Unity Temelleri", "Godot ile 2D Oyun", "Pixel Art ve Animasyon", "Ses ve Müzik", "Oyun Hissi (Game Feel)"];
    const tStart = dates.trainingStart.getTime();
    for (const [i, title] of titles.entries()) {
      const startsAt = new Date(tStart + i * 1.5 * D + 10 * H), endsAt = new Date(startsAt.getTime() + 3 * H);
      const done = endsAt.getTime() < now;
      const instr = i % 2 ? ins2 : ins1;
      const t = await db.training.create({ data: { eventId: ev.id, title, description: `${title} – uygulamalı atölye.`, location: "Teknokent Eğitim Salonu", startsAt, endsAt, ...(done ? { actualMinutes: 170 + (i % 3) * 5, actualApprovedAt: endsAt, actualApprovedBy: org1.id } : {}) } });
      await db.trainingStaff.createMany({ data: [{ trainingId: t.id, userId: instr.id, role: "INSTRUCTOR" }, { trainingId: t.id, userId: asst.id, role: "ASSISTANT" }] });
      await db.trainingMaterial.create({ data: { trainingId: t.id, uploaderId: instr.id, title: "Sunum ve kaynaklar", type: "LINK", url: "https://docs.godotengine.org/" } });
      if (done) {
        const mins = 170 + (i % 3) * 5;
        for (const [uid, r, rate] of [[instr.id, "INSTRUCTOR", instr.id === ins1.id ? 2000 : 1500], [asst.id, "ASSISTANT", 600]] as const) {
          await db.payout.create({ data: { eventId: ev.id, trainingId: t.id, userId: uid, role: r, approvedMinutes: mins, hourlyRate: rate, amount: ((rate * mins) / 60).toFixed(2), status: sp.stage === "DONE" ? "PAID" : i < 2 ? "APPROVED" : "PENDING_PAYMENT", paidAt: sp.stage === "DONE" ? dates.resultsAt : null } });
        }
        for (const a of confirmed) {
          const r = rnd();
          const status = r < 0.75 ? "PRESENT" : r < 0.85 ? "LATE" : r < 0.92 ? "EXCUSED" : "ABSENT";
          const att = await db.attendance.create({ data: { trainingId: t.id, userId: a.userId, status, method: r < 0.6 ? "QR" : "MANUAL" } });
          await db.attendanceHistory.create({ data: { attendanceId: att.id, newStatus: status, actorId: org1.id } });
        }
        await db.trainingQuestion.create({ data: { trainingId: t.id, userId: confirmed[0]!.userId, body: "Sunumdaki örnek projeye nereden ulaşabiliriz?", answer: "Materyaller bölümüne ekledim.", answeredById: instr.id, answeredAt: endsAt } });
      }
    }
    // Yaratıcı girdiler
    for (const a of confirmed) await db.creativeInput.create({ data: { eventId: ev.id, userId: a.userId, values: { kavram1: pick(["Uzay", "Orman", "Robot", "Zaman", "Rüya"]), kavram2: pick(["Yalnızlık", "Dostluk", "Kaos", "Denge"]), renk1: pick(["#ff6b6b", "#4ecdc4", "#ffe66d", "#a78bfa"]), renk2: pick(["#1a535c", "#f7fff7", "#ff9f1c", "#2ec4b6"]), cumle: "Her şey bir sinyalle başladı." } } });

    // Takımlar (algoritmayla)
    const plan = buildTeams(confirmed.map((a) => ({ userId: a.userId, name: a.fullName, category: a.category, score: 50 + rnd() * 30 })), defaultEventConfig.teams, `seed-${sp.slug}`);
    const gen = await db.teamGeneration.create({ data: { eventId: ev.id, seed: `seed-${sp.slug}`, preview: plan as unknown as Prisma.InputJsonValue, createdById: org1.id, committedAt: dates.trainingEnd } });
    const names = ["Piksel Korsanları", "Null Pointer", "Kayıp Frame", "Bug Avcıları", "Neon Ninjalar", "Shader Takımı", "Shader Sihirbazları", "Sprite Sürüsü"];
    const teams = [];
    for (const [i, t] of plan.teams.entries()) {
      const team = await db.team.create({ data: { eventId: ev.id, name: names[i]!, bio: "Sentetik demo takımı", githubRepo: "https://github.com/octocat/Hello-World" } });
      await db.teamMember.createMany({ data: t.members.map((m) => ({ teamId: team.id, eventId: ev.id, userId: m.userId, category: m.category })) });
      await db.teamChange.create({ data: { teamId: team.id, action: "GENERATED", reason: `İlk oluşturma (${gen.id.slice(-6)})`, actorId: org1.id } });
      await db.teamTask.createMany({ data: [{ teamId: team.id, title: "Oyun mekaniği prototipi", status: "DONE", assigneeId: t.members[0]!.userId }, { teamId: team.id, title: "Karakter sprite'ları", status: sp.stage === "JAM" ? "DOING" : "DONE", assigneeId: t.members[2]?.userId }, { teamId: team.id, title: "Menü ve ses", status: sp.stage === "JAM" ? "TODO" : "DONE" }] });
      await db.devlog.create({ data: { teamId: team.id, authorId: t.members[0]!.userId, title: "1. gün", body: "Temayı konuştuk, prototipi çıkardık." } });
      teams.push({ team, members: t.members });
    }
    await db.supportRequest.create({ data: { teamId: teams[0]!.team.id, createdById: teams[0]!.members[0]!.userId, title: "Fizik çarpışma sorunu", body: "Karakter duvarlardan geçiyor, yardım rica ediyoruz.", status: sp.stage === "JAM" ? "OPEN" : "RESOLVED" } });

    // Oyunlar
    const genres = ["Platform", "Bulmaca", "Aksiyon", "Roguelike", "Ritim", "Hikâye", "Strateji", "Arcade"];
    const games = [];
    for (const [i, { team, members }] of teams.entries()) {
      if (sp.stage === "JAM" && i >= 5) continue; // Jam devam ediyor: bazı takımlar henüz teslim etmedi
      const game = await db.game.create({ data: { eventId: ev.id, teamId: team.id, slug: `${sp.slug}-${team.name.toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/ş/g, "s").replace(/ğ/g, "g").replace(/ü/g, "u").replace(/ö/g, "o").replace(/ç/g, "c").replace(/[^a-z]+/g, "-")}-${i}`.replace(/-+/g, "-") } });
      let html5: { fileId: string } | null = null;
      if (i === 0) {
        const z = zip({ "index.html": DEMO_GAME, "game.js": DEMO_JS });
        const f = await storeFile(z, { purpose: "GAME_BUILD", visibility: "PRIVATE", mime: "application/zip", name: "neon-kacis.zip", ownerId: members[0]!.userId, eventId: ev.id });
        const dir = path.join(STORAGE, "games", f.id);
        await mkdir(dir, { recursive: true });
        await writeFile(path.join(dir, "index.html"), DEMO_GAME);
        await writeFile(path.join(dir, "game.js"), DEMO_JS);
        html5 = { fileId: f.id };
      }
      let last;
      for (let v = 1; v <= (i % 2) + 1; v++) {
        last = await db.gameVersion.create({
          data: {
            gameId: game.id, versionNo: v, title: i === 0 ? "Neon Kaçış" : `${genres[i]} Oyunu ${i + 1}`, description: `"${sp.jamTheme}" temasıyla geliştirilen ${genres[i]!.toLowerCase()} türünde bir oyun. Sentetik demo içeriği.`,
            genre: genres[i]!, engine: i === 0 ? "HTML5 Canvas" : pick(["Godot", "Unity", "Phaser"]), technologies: "JavaScript, Aseprite", instructions: "Boşluk veya tıklama ile zıpla, engellerden kaç.",
            sourceUrl: "https://github.com/octocat/Hello-World", gameFileId: html5?.fileId ?? null, html5Entry: html5 ? "index.html" : null,
            memberRoles: Object.fromEntries(members.map((m) => [m.userId, m.category === "DESIGNER" ? "Görsel tasarım" : "Programlama"])), submittedById: members[0]!.userId,
            createdAt: new Date(dates.jamEnd.getTime() - (3 - v) * H),
          },
        });
      }
      const done = sp.stage === "DONE";
      await db.game.update({ where: { id: game.id }, data: { finalVersionId: done || i < 3 ? last!.id : null, publishedAt: done ? dates.resultsAt : null } });
      games.push({ game, last: last!, members });
    }

    if (sp.stage === "DONE") {
      // Jüri değerlendirmeleri + oylar + ödüller + sertifikalar
      const jurors = [...jury, org2];
      const results: { gameId: string; score: number }[] = [];
      for (const [gi, g] of games.entries()) {
        let sum = 0;
        for (const j of jurors) {
          const scores: Record<string, number> = {};
          let w = 0;
          for (const c of jc) { const v = Math.max(1, Math.min(10, Math.round(9 - gi * 0.6 + rnd() * 2))); scores[c.id] = v; w += ((v - c.minScore) / (c.maxScore - c.minScore)) * c.weight; }
          await db.juryEvaluation.create({ data: { gameId: g.game.id, juryId: j.id, scores, weighted: w.toFixed(2), status: "SUBMITTED", submittedAt: dates.resultsAt, feedback: "Eğlenceli bir deneyim, görseller tutarlı." } });
          sum += w;
        }
        results.push({ gameId: g.game.id, score: sum / jurors.length });
      }
      results.sort((a, b) => b.score - a.score);
      const voters = students.slice(36, 40).concat([{ id: ins1.id } as never, { id: ins2.id } as never, { id: asst.id } as never]);
      for (const [vi, v] of voters.entries()) await db.publicVote.create({ data: { eventId: ev.id, gameId: games[vi % 3 === 0 ? 1 : 0]!.game.id, userId: v.id } });
      const cats = await db.awardCategory.findMany({ where: { eventId: ev.id } });
      const juryCat = cats.find((c) => c.kind === "JURY_RANK")!, fav = cats.find((c) => c.kind === "PUBLIC_FAVORITE")!;
      for (const [r, x] of results.slice(0, 3).entries()) await db.award.create({ data: { categoryId: juryCat.id, gameId: x.gameId, rank: r + 1, score: x.score.toFixed(2) } });
      await db.award.create({ data: { categoryId: fav.id, gameId: games[0]!.game.id, rank: 1, score: 5 } });
      let n = 0;
      for (const a of confirmed) {
        await db.certificate.create({ data: { eventId: ev.id, userId: a.userId, type: "PARTICIPANT", title: "Katılım Belgesi", body: `${a.fullName}, ${sp.year} yılında düzenlenen ${sp.name} etkinliğini başarıyla tamamlamıştır.`, serial: `GJ-${sp.year}-${String(++n).padStart(4, "0")}${sp.slug.length}DEMO`.slice(0, 15).toUpperCase(), ...(n === 3 ? { revokedAt: dates.resultsAt, revokeReason: "Devam koşulu yeniden hesaplandı (demo)" } : {}) } });
      }
      // Medya
      const img = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
      const album = await db.album.create({ data: { eventId: ev.id, name: "Demo Day" } });
      for (let k = 0; k < 3; k++) {
        const f = await storeFile(img, { purpose: "MEDIA", visibility: "PUBLIC", mime: "image/png", name: "foto.png", ownerId: org1.id, eventId: ev.id });
        await db.mediaPost.create({ data: { eventId: ev.id, authorId: org1.id, albumId: album.id, fileId: f.id, caption: `Demo Day anları #${k + 1}`, visibility: "PUBLIC" } });
      }
    }
    await db.announcement.create({ data: { eventId: ev.id, title: "Hoş geldiniz!", body: "Etkinlik programı ve kurallar etkinlik sayfasında. Sorularınızı panel üzerinden iletebilirsiniz.", audience: [], publishAt: dates.applicationEnd, dispatched: true, createdById: org1.id } });
  }
  console.log("\n✅ Sentetik demo verisi oluşturuldu.");
  console.log(`Demo hesapları (şifre: ${process.env.SEED_PASSWORD ? "SEED_PASSWORD değeri" : PASSWORD}):`);
  for (const e of ["admin@demo.gamejam.test (sistem yöneticisi)", "organizator@demo.gamejam.test", "egitmen@demo.gamejam.test", "yardimci@demo.gamejam.test", "juri@demo.gamejam.test", "katilimci@ogr.balikesir.edu.tr (katılımcı)"]) console.log("  - " + e);
  void admin;
}
main().finally(() => db.$disconnect());
