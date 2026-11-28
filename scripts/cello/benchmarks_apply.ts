/**
 * The cello benchmarks, settled as far as the machines can settle them (docs/cello-plan.md, phase 1).
 *
 * Level: the median of the proposal and the two blind graders. Where the three are within one level the benchmark is
 * `agreed`; otherwise `disputed`, for the owner and the cellist to decide on the review page. A level that sits two or
 * more from the syllabus level is flagged as well. The fact-checkers' fixes are applied to the other fields, and the
 * cellist's answers (benchmarks/cellist-picks.json, written by review_apply.ts) override the level last.
 *
 * Reads   data/cello/benchmarks/proposed.json, grades/{opus,sonnet}.json, verify/*.json, syllabus.json, cellist-picks.json
 * Writes  data/cello/benchmarks/benchmarks.json, data/cello/benchmarks/composers.json (new composers the checkers described)
 *
 *   npx tsx scripts/cello/benchmarks_apply.ts
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(__dirname, "..", "..", "data/cello/benchmarks");
const read = (f: string) => JSON.parse(readFileSync(join(DIR, f), "utf8"));
type Work = Record<string, unknown> & { key: string; composer: string; title: string; proposed: number };
interface Grade {
  key: string;
  level: number;
  mode: string;
  pace: string;
  character: string[];
  confidence: string;
}
const works: Work[] = read("proposed.json");
const graders = ["opus", "sonnet"].filter((g) => existsSync(join(DIR, "grades", `${g}.json`)));
const grades = new Map<string, Record<string, Grade>>();
for (const g of graders)
  for (const x of read(`grades/${g}.json`).grades as Grade[]) grades.set(x.key, { ...(grades.get(x.key) ?? {}), [g]: x });
const syllabus: Record<string, { level: number; boards: number }> = existsSync(join(DIR, "syllabus.json")) ? read("syllabus.json") : {};
const picks: Record<string, { level: number; by: string; note?: string }> = existsSync(join(DIR, "cellist-picks.json")) ? read("cellist-picks.json") : {};

// the fact-checkers' fixes
const fixes = new Map<string, Record<string, unknown>>();
const doubts: { key: string; note: string }[] = [];
const composers: Record<string, unknown> = {};
const verifyDir = join(DIR, "verify");
for (const f of existsSync(verifyDir) ? readdirSync(verifyDir).filter((x) => x.endsWith(".json")).sort() : []) {
  const v = read(`verify/${f}`) as { results?: { key: string; verdict: string; fixes?: Record<string, unknown>; note?: string }[]; composers?: { name: string }[] };
  for (const r of v.results ?? []) {
    if (r.verdict === "fixed" && r.fixes) fixes.set(r.key, r.fixes);
    if (r.verdict === "doubt") doubts.push({ key: r.key, note: r.note ?? "" });
  }
  for (const c of v.composers ?? []) composers[c.name] = c;
}
const overrides: Record<string, Record<string, unknown>> = existsSync(join(DIR, "overrides.json")) ? read("overrides.json") : {};
const FIXABLE = new Set(["composer", "title", "arranger", "type", "settings", "instruments", "alternatives", "year", "minutes", "set", "notes"]);

const median3 = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)];
const tally: Record<string, number> = {};
const out = works.map((w) => {
  const g = grades.get(w.key) ?? {};
  const levels = graders.map((n) => g[n]?.level).filter((x): x is number => typeof x === "number");
  const all = [w.proposed, ...levels];
  const spread = Math.max(...all) - Math.min(...all);
  const machine = median3(all);
  const s = syllabus[w.key];
  const fixed: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(fixes.get(w.key) ?? {})) if (FIXABLE.has(k)) fixed[k] = v;
  // decisions taken after the fact-check win over it (overrides.json); null removes the field
  for (const [k, v] of Object.entries(overrides[w.key] ?? {})) fixed[k] = v === null ? undefined : v;
  const [a, b] = graders.map((n) => g[n]);
  const pick = picks[w.key];
  const status = pick ? "approved" : levels.length < 2 ? "proposed" : spread <= 1 ? "agreed" : "disputed";
  tally[status] = (tally[status] ?? 0) + 1;
  return {
    ...w,
    ...fixed,
    level: pick?.level ?? machine,
    status,
    grades: levels,
    spread,
    ...(s ? { syllabus: s.level, syllabusBoards: s.boards } : {}),
    ...(s && Math.abs(machine - s.level) >= 2 ? { offSyllabus: true } : {}),
    ...(pick ? { cellist: pick } : {}),
    // tags: what both graders said; the first grader's where they differ on pace; shared characters first
    mode: a && b ? (a.mode === b.mode && a.mode !== "unsure" ? a.mode : null) : null,
    pace: a ? (b && a.pace !== b.pace ? a.pace : a.pace) : null,
    character: a && b ? [...a.character.filter((c) => b.character.includes(c)), ...a.character.filter((c) => !b.character.includes(c)), ...b.character.filter((c) => !a.character.includes(c))].slice(0, 3) : (a?.character ?? []),
  };
});
writeFileSync(join(DIR, "benchmarks.json"), JSON.stringify(out, null, 1) + "\n");
if (Object.keys(composers).length) writeFileSync(join(DIR, "composers.json"), JSON.stringify(composers, null, 1) + "\n");

const dist: Record<number, number> = {};
for (const w of out) dist[w.spread] = (dist[w.spread] ?? 0) + 1;
console.log(`${out.length} benchmarks; graders: ${graders.join(", ") || "none yet"}; ${JSON.stringify(tally)}`);
console.log(`spread of the three levels: ${JSON.stringify(dist)}; ${fixes.size} fixed by the checkers, ${doubts.length} doubts`);
const moved = out.filter((w) => w.level !== w.proposed).length;
const withS = out.filter((w) => "syllabus" in w && (w as { syllabusBoards?: number }).syllabusBoards! >= 2);
const within = withS.filter((w) => Math.abs(w.level - (w as unknown as { syllabus: number }).syllabus) <= 1).length;
console.log(`${moved} levels differ from the proposal; against the syllabus level (two boards or more): ${within} of ${withS.length} within one`);
for (const w of out.filter((x) => x.status === "disputed" || "offSyllabus" in x))
  console.log(`  ${w.key} ${w.status}${"offSyllabus" in w ? " off-syllabus" : ""}: ${String(w.composer).split(",")[0]}, ${String(w.title).slice(0, 50)}: proposed ${w.proposed}, graders ${w.grades.join("/")}${"syllabus" in w ? `, syllabus ${(w as unknown as { syllabus: number }).syllabus}` : ""} → ${w.level}`);
