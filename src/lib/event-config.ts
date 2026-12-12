import { z } from "zod";

/**
 * Etkinlik yapılandırması: kaynak kodunda sabit değer YOK – hepsi yönetim panelinden
 * düzenlenir ve bu şema ile doğrulanarak Event.config alanına yazılır.
 */
export const creativeInputSpec = z.object({
  key: z.string().regex(/^[a-z0-9_]{1,30}$/),
  label: z.string().min(1).max(80),
  type: z.enum(["text", "color", "sentence"]),
});

export const customFieldSpec = z.object({
  key: z.string().regex(/^[a-z0-9_]{1,30}$/),
  label: z.string().min(1).max(120),
  type: z.enum(["text", "textarea", "select", "url"]),
  required: z.boolean(),
  options: z.array(z.string().max(80)).max(30).optional(),
});

export const eventConfigSchema = z
  .object({
    allowedEmailDomains: z.array(z.string().regex(/^[a-z0-9.-]+\.[a-z]{2,}$/)).min(1).max(5),
    transcriptMaxMb: z.number().int().min(1).max(10),
    // Opsiyonel standart alanların zorunluluk ayarları
    requiredOptional: z.object({
      github: z.boolean(),
      portfolio: z.boolean(),
      experience: z.boolean(),
      tools: z.boolean(),
      motivation: z.boolean(),
    }),
    customFields: z.array(customFieldSpec).max(10),
    selection: z.object({
      classYearBonus: z.record(z.string().regex(/^[1-6]$/), z.number().min(0).max(50)),
      priorRejectedBonus: z.number().min(0).max(50),
    }),
    attendance: z.object({
      thresholdPct: z.number().min(0).max(100),
      lateCountsAsPresent: z.boolean(),
      excusedCountsAsPresent: z.boolean(),
      qrTtlSeconds: z.number().int().min(15).max(600),
      warnBelowPct: z.number().min(0).max(100),
    }),
    creativeInputs: z.array(creativeInputSpec).min(1).max(10),
    teams: z.object({
      teamCount: z.number().int().min(1).max(100),
      programmersPerTeam: z.number().int().min(0).max(10),
      designersPerTeam: z.number().int().min(0).max(10),
    }),
    certificates: z.object({
      participantMinAttendancePct: z.number().min(0).max(100),
      requireSubmission: z.boolean(),
    }),
    visibility: z.object({
      showParticipants: z.boolean(),
      showTrainings: z.boolean(),
      showCountdown: z.boolean(),
    }),
  })
  .superRefine((c, ctx) => {
    const keys = new Set<string>();
    for (const ci of c.creativeInputs) {
      if (keys.has(ci.key)) ctx.addIssue({ code: "custom", message: `Yinelenen girdi anahtarı: ${ci.key}` });
      keys.add(ci.key);
    }
    if (c.teams.programmersPerTeam + c.teams.designersPerTeam < 1)
      ctx.addIssue({ code: "custom", message: "Takım büyüklüğü en az 1 olmalı" });
  });

export type EventConfig = z.infer<typeof eventConfigSchema>;

export const defaultEventConfig: EventConfig = {
  allowedEmailDomains: ["ogr.balikesir.edu.tr"],
  transcriptMaxMb: 10,
  requiredOptional: { github: false, portfolio: false, experience: false, tools: false, motivation: false },
  customFields: [],
  selection: { classYearBonus: { "2": 10, "3": 10 }, priorRejectedBonus: 5 },
  attendance: { thresholdPct: 70, lateCountsAsPresent: true, excusedCountsAsPresent: true, qrTtlSeconds: 60, warnBelowPct: 80 },
  creativeInputs: [
    { key: "kavram1", label: "1. Kavram", type: "text" },
    { key: "kavram2", label: "2. Kavram", type: "text" },
    { key: "renk1", label: "1. Renk", type: "color" },
    { key: "renk2", label: "2. Renk", type: "color" },
    { key: "cumle", label: "Bir cümle", type: "sentence" },
  ],
  teams: { teamCount: 8, programmersPerTeam: 2, designersPerTeam: 1 },
  certificates: { participantMinAttendancePct: 70, requireSubmission: true },
  visibility: { showParticipants: true, showTrainings: true, showCountdown: true },
};

/** DB'den okunan JSON'u doğrular; bozuk/eksik ise varsayılanlarla birleştirir */
export function parseEventConfig(raw: unknown): EventConfig {
  const r = eventConfigSchema.safeParse(raw);
  if (r.success) return r.data;
  const merged = { ...defaultEventConfig, ...(typeof raw === "object" && raw ? raw : {}) };
  const r2 = eventConfigSchema.safeParse(merged);
  return r2.success ? r2.data : defaultEventConfig;
}

export const faqSchema = z.array(z.object({ q: z.string().min(1).max(200), a: z.string().min(1).max(2000) })).max(50);

export const FONT_CHOICES = ["Space Grotesk", "Inter", "Outfit", "JetBrains Mono", "Sora", "Pixelify Sans"] as const;
