/**
 * The exam placements of catalogue works, from the reference list (docs/cello-plan.md, phases 5 and 6).
 *
 * The coverage audit matched the syllabuses' entries to catalogue works (reference/coverage/match.json by script,
 * out-<n>.json by agents: "present" with an id). This module turns those matches into, per work:
 *   exams, examBoards   what the page shows, in the violin catalogue's format ("ABRSM Gr 8 (mvt) · RCM 10")
 *   syllabus            the level the placements imply, only where the syllabus entry IS the catalogue entry: a single
 *                       study set from a book, or one piece of a set, is shown as a placement "(mvt)" but says nothing
 *                       reliable about the level of the whole book or set
 * Used by grading.ts (the syllabus level as evidence, and the gate) and import.ts (the placements on the works).
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const readIf = <T>(p: string, d: T): T => (existsSync(join(ROOT, p)) ? (JSON.parse(readFileSync(join(ROOT, p), "utf8")) as T) : d);

interface Ref {
  key: string;
  composer: string;
  title: string;
  catalogue: string | null;
  syllabus: { level: number; boards: number } | null;
  placements: { label: string; part: "whole" | "part" | "set" }[];
}
export interface Placed {
  exams: string;
  examBoards: string[];
  syllabus: { level: number; boards: number } | null;
  refs: string[];
}

const BOARDS = ["ABRSM", "Trinity", "RCM", "AMEB", "ASTA", "NYSSMA", "UIL", "Henle", "Suzuki"];
const DIPLOMA: [RegExp, number][] = [
  [/ARSM$/, 20],
  [/(DipABRSM|ATCL|ARCT)$/, 21],
  [/(LRSM|LTCL|LRCM)$/, 22],
  [/(FRSM|FTCL)$/, 23],
];
const rank = (label: string) => {
  const b = BOARDS.indexOf(label.split(" ")[0]);
  const d = DIPLOMA.find(([re]) => re.test(label));
  const n = d ? d[1] : Number(label.match(/(\d+)(?!.*\d)/)?.[1] ?? 0);
  return (b < 0 ? 99 : b) * 100 + n;
};
const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const numbers = (s: string) => new Set([...fold(s).matchAll(/\b(?:no|nr)\.?\s*(\d+)/g)].map((m) => m[1]));
/** the syllabus entry is one numbered item ("Étude No. 17", "No. 3 from …") that the catalogue entry's title does not name */
export const isItemOf = (refTitle: string, workTitle: string) => {
  const have = numbers(workTitle);
  return [...numbers(refTitle)].some((n) => !have.has(n));
};

export function placedWorks(works: { id: number; title: string; set?: string | null }[], answered: Map<number, string[]> = new Map()): Map<number, Placed> {
  const refs = new Map(readIf<Ref[]>("data/cello/reference/works.json", []).map((r) => [r.key, r]));
  const title = new Map(works.map((w) => [w.id, `${w.title} ${w.set ?? ""}`]));
  const pairs: [number, Ref][] = [];
  for (const m of readIf<{ ref: string; match: { id: number } | null }[]>("data/cello/reference/coverage/match.json", [])) {
    const r = m.ref.startsWith("graded:") ? refs.get(m.ref.slice(7)) : undefined;
    if (r && m.match) pairs.push([m.match.id, r]);
  }
  const cov = join(ROOT, "data/cello/reference/coverage");
  for (const f of existsSync(cov) ? readdirSync(cov).filter((x) => /^out-\d+\.json$/.test(x)) : [])
    for (const v of (JSON.parse(readFileSync(join(cov, f), "utf8")).verdicts ?? []) as { ref: string; verdict: string; id?: number }[]) {
      const r = v.ref.startsWith("graded:") ? refs.get(v.ref.slice(7)) : undefined;
      if (r && v.verdict === "present" && v.id) pairs.push([v.id, r]);
    }
  // works the coverage audit added name the reference items they answer (data/cello/audit/out: `refs`)
  for (const [id, rs] of answered)
    for (const ref of rs) {
      const r = ref.startsWith("graded:") ? refs.get(ref.slice(7)) : undefined;
      if (r) pairs.push([id, r]);
    }
  const out = new Map<number, Placed>();
  const labels = new Map<number, Map<string, boolean>>(); // label → every placement of it is of the whole entry
  for (const [id, r] of pairs) {
    const t = title.get(id);
    if (t === undefined) continue;
    const item = isItemOf(r.catalogue && !r.title.includes(r.catalogue) ? `${r.title}, ${r.catalogue}` : r.title, t);
    const ls = labels.get(id) ?? new Map<string, boolean>();
    for (const p of r.placements) {
      const whole = !item && p.part === "whole";
      ls.set(p.label, (ls.get(p.label) ?? false) || whole);
    }
    labels.set(id, ls);
    const cur = out.get(id) ?? { exams: "", examBoards: [], syllabus: null, refs: [] };
    cur.refs.push(r.key);
    if (!item && r.syllabus && (!cur.syllabus || r.syllabus.boards > cur.syllabus.boards)) cur.syllabus = r.syllabus;
    out.set(id, cur);
  }
  for (const [id, p] of out) {
    const ls = [...labels.get(id)!].sort((a, b) => rank(a[0]) - rank(b[0]));
    p.exams = ls.map(([l, whole]) => (whole ? l : `${l} (mvt)`)).join(" · ");
    p.examBoards = BOARDS.filter((b) => ls.some(([l]) => l.split(" ")[0] === b));
  }
  return out;
}
