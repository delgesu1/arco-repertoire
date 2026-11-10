/**
 * The cellist's review page (docs/cello-plan.md, decision 11): every benchmark with its level and a one-tap way to
 * agree or correct it. This script fills the page template with the benchmarks; the page is then published as an
 * Artifact whose shared database collects the answers (collection `reviews`, one document per reviewer), and
 * `review_apply.ts` reads them back.
 *
 * Reads   data/cello/benchmarks/benchmarks.json   the benchmarks after blind grading (falls back to proposed.json)
 *         data/cello/benchmarks/exams.json        benchmark key → exam placements, when the reference list is matched
 *         data/source/levels.json
 * Writes  data/cello/benchmarks/review/index.html
 *
 *   npx tsx scripts/cello/review_page.ts
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const DIR = join(ROOT, "data/cello/benchmarks");
const read = (p: string) => JSON.parse(readFileSync(p, "utf8"));

interface Benchmark {
  key: string;
  composer: string;
  title: string;
  arranger?: string;
  type: string;
  notes: string;
  proposed: number;
  level?: number; // after blind grading
  grades?: number[]; // the blind graders' levels
  set?: string | null;
}
const settled = existsSync(join(DIR, "benchmarks.json"));
const works: Benchmark[] = read(join(DIR, settled ? "benchmarks.json" : "proposed.json"));
const exams: Record<string, string> = existsSync(join(DIR, "exams.json")) ? read(join(DIR, "exams.json")) : {};
const levels: { level: number; name: string; exam: string }[] = read(join(ROOT, "data/source/levels.json")).levels;

const GROUPS = [
  { key: "solo", label: "Cello alone", types: ["solo"] },
  { key: "sonata", label: "Sonatas and suites", types: ["sonata", "suite"] },
  { key: "concerto", label: "Concertos and concert pieces", types: ["concerto", "concertpiece"] },
  { key: "short", label: "Short pieces and showpieces", types: ["short", "showpiece"] },
  { key: "duet", label: "Duos and double concertos", types: ["duet"] },
  { key: "study", label: "Studies and technique", types: ["etude", "technique"] },
];
const groupOf = (type: string) => GROUPS.find((g) => g.types.includes(type))?.key ?? "short";
/** "Bach, Johann Sebastian" → "Johann Sebastian Bach" */
const display = (c: string) => (c.includes(",") ? `${c.split(",").slice(1).join(",").trim()} ${c.split(",")[0].trim()}` : c);

const items = works.map((w) => {
  const level = w.level ?? w.proposed;
  const spread = w.grades?.length ? [Math.min(w.proposed, ...w.grades), Math.max(w.proposed, ...w.grades)] : null;
  return {
    key: w.key,
    composer: display(w.composer),
    title: w.set ? `${w.title}, from ${w.set}` : w.title,
    ...(w.arranger ? { arranger: w.arranger } : {}),
    group: groupOf(w.type),
    level,
    ...(w.notes ? { notes: w.notes } : {}),
    ...(exams[w.key] ? { exams: exams[w.key] } : {}),
    ...(spread && spread[1] - spread[0] >= 2 ? { flag: `Our graders disagreed here: between ${spread[0]} and ${spread[1]}` } : {}),
  };
});
const data = {
  version: settled ? "v1" : "draft",
  levels,
  groups: GROUPS.map(({ key, label }) => ({ key, label })),
  items,
};
const template = readFileSync(join(DIR, "review/template.html"), "utf8");
// "</" inside the JSON would end the script element early
const json = JSON.stringify(data).replace(/<\//g, "<\\/");
if (!template.includes("/*DATA*/")) throw new Error("review/template.html has no /*DATA*/ placeholder");
writeFileSync(join(DIR, "review/index.html"), template.replace("/*DATA*/", () => json));
console.log(`${items.length} benchmarks (${settled ? "graded" : "proposed levels only"}) → data/cello/benchmarks/review/index.html, ${items.filter((i) => "flag" in i).length} flagged, ${items.filter((i) => "exams" in i).length} with exam placements`);
