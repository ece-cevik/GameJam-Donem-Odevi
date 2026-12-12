import { describe, expect, it } from "vitest";
import { buildTeams, TeamRuleError, type Candidate } from "@/lib/team-builder";

const make = (p: number, d: number): Candidate[] => [
  ...Array.from({ length: p }, (_, i) => ({ userId: `p${i}`, name: `P${i}`, category: "PROGRAMMER" as const, score: 100 - i * 3 })),
  ...Array.from({ length: d }, (_, i) => ({ userId: `d${i}`, name: `D${i}`, category: "DESIGNER" as const, score: 90 - i * 4 })),
];
const rules = { teamCount: 8, programmersPerTeam: 2, designersPerTeam: 1 };

describe("Takım oluşturma algoritması", () => {
  it("16 yazılımcı + 8 tasarımcı → 8 takım, her biri 2+1", () => {
    const plan = buildTeams(make(16, 8), rules, "s1");
    expect(plan.teams).toHaveLength(8);
    for (const t of plan.teams) {
      expect(t.members.filter((m) => m.category === "PROGRAMMER")).toHaveLength(2);
      expect(t.members.filter((m) => m.category === "DESIGNER")).toHaveLength(1);
    }
    const ids = plan.teams.flatMap((t) => t.members.map((m) => m.userId));
    expect(new Set(ids).size).toBe(24); // herkes tam olarak bir takımda
  });
  it("[Kabul 10] yetersiz tasarımcıda hiç takım üretilmez", () => {
    expect(() => buildTeams(make(16, 7), rules, "s")).toThrow(TeamRuleError);
  });
  it("dengeli: takım puan toplamları arasındaki fark küçük", () => {
    const plan = buildTeams(make(16, 8), rules, "s2");
    const sums = plan.teams.map((t) => t.members.reduce((s, m) => s + m.score, 0));
    expect(Math.max(...sums) - Math.min(...sums)).toBeLessThan(35);
  });
  it("aynı tohum aynı sonucu, farklı tohum farklı dağılımı verebilir (tekrarlanabilir rastgelelik)", () => {
    const eq = make(16, 8).map((c) => ({ ...c, score: 50 }));
    expect(buildTeams(eq, rules, "a")).toEqual(buildTeams(eq, rules, "a"));
    expect(JSON.stringify(buildTeams(eq, rules, "a"))).not.toEqual(JSON.stringify(buildTeams(eq, rules, "b")));
  });
  it("fazla katılımcı varsa uyarıyla dağıtılır", () => {
    const plan = buildTeams(make(17, 8), rules, "x");
    expect(plan.warnings.length).toBe(1);
    expect(plan.teams.flatMap((t) => t.members)).toHaveLength(25);
  });
});
