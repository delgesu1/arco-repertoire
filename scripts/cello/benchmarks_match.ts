/**
 * Which reference work is each benchmark? (docs/cello-plan.md, phase 1)
 *
 * Proposes a match from the composer's surname and the catalogue number or title words, and keeps what a person has
 * settled: data/cello/benchmarks/reference-match.json maps a benchmark key to a reference key, or to null ("not on any
 * syllabus"). Run it, read the proposals it prints, correct the file by hand, run it again.
 *
 * Reads   data/cello/benchmarks/proposed.json, data/cello/reference/works.json, data/cello/benchmarks/reference-match.json
 * Writes  data/cello/benchmarks/reference-match.json   (adds proposals for benchmarks it does not hold yet)
 *         data/cello/benchmarks/exams.json             benchmark key → "ABRSM Gr 8 (mvt) · RCM 9", for the review page
 *         data/cello/benchmarks/syllabus.json          benchmark key → {level, boards}: the syllabus level
 *
 *   npx tsx scripts/cello/benchmarks_match.ts [--print]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const DIR = join(ROOT, "data/cello/benchmarks");
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
interface Ref {
  key: string;
  composer: string;
  title: string;
  catalogue: string | null;
  kind: string;
  syllabus: { level: number; boards: number } | null;
  placements: { label: string; part: string; movement?: string }[];
}
const benchmarks: { key: string; composer: string; title: string; set: string | null; proposed: number }[] = read("data/cello/benchmarks/proposed.json");
const refs: Ref[] = read("data/cello/reference/works.json");
const file = join(DIR, "reference-match.json");
const match: Record<string, string | null> = existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {};

const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const surname = (c: string) => fold(c.split(",")[0]).replace(/[^a-z]+/g, "");
/** "Op. 5 No. 2", "BWV 1007", "Hob. VIIb:1" → "op5n2", "bwv1007", "hobviib1" */
const cat = (s: string) => {
  const m = fold(s).match(/\b(op|bwv|rv|hob|woo|wq|k|d|g|h|l|fp|m|b|sz|fwv)\.?\s*([ivxlc]*[a-z]?:?\s*\d+[a-z]?)(?:\s*(?:no|nr)\.?\s*(\d+))?/);
  return m ? `${m[1]}${m[2].replace(/[\s:]+/g, "")}${m[3] ? "n" + m[3] : ""}` : "";
};
const STOP = new Set(["in", "for", "the", "a", "and", "of", "from", "major", "minor", "cello", "piano", "solo", "no", "arr", "version", "op"]);
const words = (s: string) => new Set(fold(s).replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w.length > 1 && !STOP.has(w)));
const overlap = (a: Set<string>, b: Set<string>) => [...a].filter((w) => b.has(w)).length / Math.max(1, Math.min(a.size, b.size));

const bySurname = new Map<string, Ref[]>();
for (const r of refs) bySurname.set(surname(r.composer), [...(bySurname.get(surname(r.composer)) ?? []), r]);
let proposed = 0;
for (const b of benchmarks) {
  if (b.key in match) continue;
  const full = `${b.title} ${b.set ?? ""}`;
  const c = cat(full);
  const scored = (bySurname.get(surname(b.composer)) ?? [])
    .map((r) => ({ r, s: (c && cat(`${r.title} ${r.catalogue ?? ""}`) === c ? 2 : 0) + overlap(words(full), words(r.title)) }))
    .filter((x) => x.s >= 0.75)
    .sort((x, y) => y.s - x.s);
  match[b.key] = scored[0]?.r.key ?? null;
  proposed++;
}
writeFileSync(file, JSON.stringify(match, null, 1) + "\n");

const byKey = new Map(refs.map((r) => [r.key, r]));
const exams: Record<string, string> = {};
const syllabus: Record<string, { level: number; boards: number }> = {};
const order = ["ABRSM", "Trinity", "RCM", "Henle", "UIL", "Suzuki"];
for (const b of benchmarks) {
  const r = match[b.key] ? byKey.get(match[b.key]!) : undefined;
  if (!r) continue;
  // one mention per placement and part, boards in a fixed order
  const seen = new Set<string>();
  const labels = r.placements
    .map((p) => `${p.label}${p.part === "part" ? " (mvt)" : p.part === "set" ? " (choice)" : ""}`)
    .filter((l) => (seen.has(l) ? false : (seen.add(l), true)))
    .sort((x, y) => order.indexOf(x.split(" ")[0]) - order.indexOf(y.split(" ")[0]) || x.localeCompare(y, "en", { numeric: true }));
  exams[b.key] = labels.join(" · ");
  if (r.syllabus) syllabus[b.key] = r.syllabus;
}
writeFileSync(join(DIR, "exams.json"), JSON.stringify(exams, null, 1) + "\n");
writeFileSync(join(DIR, "syllabus.json"), JSON.stringify(syllabus, null, 1) + "\n");
console.log(`${benchmarks.length} benchmarks: ${Object.values(match).filter(Boolean).length} matched to the reference list (${proposed} newly proposed), ${Object.keys(syllabus).length} with a syllabus level`);
if (process.argv.includes("--print"))
  for (const b of benchmarks) {
    const r = match[b.key] ? byKey.get(match[b.key]!) : undefined;
    const s = syllabus[b.key];
    console.log(`${b.key} L${b.proposed}${s ? ` S${s.level}${Math.abs(s.level - b.proposed) >= 2 ? "!!" : s.level !== b.proposed ? "!" : ""}` : ""} ${b.composer.split(",")[0]}: ${b.title.slice(0, 48)}  →  ${r ? `${r.key} ${r.title.slice(0, 50)} [${exams[b.key].slice(0, 70)}]` : "–"}`);
  }
