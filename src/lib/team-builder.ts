/** Saf (yan etkisiz) takım oluşturma algoritması – birim testlerle doğrulanır. */
export type Candidate = { userId: string; name: string; category: "PROGRAMMER" | "DESIGNER"; score: number };
export type TeamRules = { teamCount: number; programmersPerTeam: number; designersPerTeam: number };
export type TeamPlan = { teams: { name: string; members: Candidate[] }[]; warnings: string[] };

export function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const seedFrom = (s: string) => [...s].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 7);

function shuffle<T>(arr: T[], rnd: () => number) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

export class TeamRuleError extends Error {}

/**
 * Kurallara uygun, dengeli ve rastgele atama:
 *  1. Kontenjan yetersizse HİÇ takım üretilmez (tutarsız takım yok)
 *  2. Her kategori önce rastgele karıştırılır (eşit puanlılar arasında rastgelelik), sonra puana göre sıralanır
 *  3. "Yılan" (snake) dağıtımıyla takımların toplam puanı dengelenir
 *  4. Fazla kişi varsa en düşük toplamlı takımlara dağıtılır ve uyarı verilir
 */
export function buildTeams(cands: Candidate[], rules: TeamRules, seed: string): TeamPlan {
  const rnd = mulberry32(seedFrom(seed));
  const progs = cands.filter((c) => c.category === "PROGRAMMER");
  const des = cands.filter((c) => c.category === "DESIGNER");
  const needP = rules.teamCount * rules.programmersPerTeam;
  const needD = rules.teamCount * rules.designersPerTeam;
  if (progs.length < needP) throw new TeamRuleError(`Yetersiz yazılımcı: ${progs.length}/${needP}. Takımlar oluşturulmadı.`);
  if (des.length < needD) throw new TeamRuleError(`Yetersiz tasarımcı: ${des.length}/${needD}. Takımlar oluşturulmadı.`);

  const teams = Array.from({ length: rules.teamCount }, (_, i) => ({ name: `Takım ${i + 1}`, members: [] as Candidate[] }));
  const total = (i: number) => teams[i]!.members.reduce((s, m) => s + m.score, 0);
  const warnings: string[] = [];

  const distribute = (pool: Candidate[], perTeam: number) => {
    const sorted = shuffle(pool, rnd).sort((a, b) => b.score - a.score);
    const core = sorted.slice(0, perTeam * rules.teamCount);
    const extra = sorted.slice(perTeam * rules.teamCount);
    for (let round = 0; round < perTeam; round++) {
      // Her turda en düşük toplamlı takım en güçlü adayı alır
      const order = teams.map((_, i) => i).sort((a, b) => total(a) - total(b) || rnd() - 0.5);
      for (const ti of order) teams[ti]!.members.push(core.shift()!);
    }
    for (const c of extra) {
      const ti = teams.map((_, i) => i).sort((a, b) => teams[a]!.members.length - teams[b]!.members.length || total(a) - total(b))[0]!;
      teams[ti]!.members.push(c);
    }
    if (extra.length) warnings.push(`${extra.length} fazla ${pool[0]?.category === "DESIGNER" ? "tasarımcı" : "yazılımcı"} takımlara ek üye olarak dağıtıldı.`);
  };
  distribute(progs, rules.programmersPerTeam);
  distribute(des, rules.designersPerTeam);
  return { teams, warnings };
}
