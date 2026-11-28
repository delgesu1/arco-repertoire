/**
 * How good a yardstick is the syllabus level? (docs/cello-plan.md, phase 6: the grading gate.)
 *
 * The grading gate compares graded cello levels with the level the exam syllabuses imply. That level is itself an
 * estimate: this script measures it against the owner's own violin levels, by how many boards place the work, how
 * well known it is and what kind of work it is, so the gate can be read against what the yardstick can deliver.
 *
 *   npx tsx scripts/cello/gate_ceiling.ts
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildTable, parseExams, syllabusLevel } from "./exam_levels";

const ROOT = join(__dirname, "..", "..");
const cat = JSON.parse(readFileSync(join(ROOT, "data/build/catalogue.json"), "utf8")) as {
  pieces: { level: number; exams: string; type: string; era: string; popularity: string; title: string; composer: string }[];
};
const pieces = cat.pieces.filter((p) => p.exams);
const t = buildTable(pieces);
const rows = pieces
  .map((p) => ({ p, s: syllabusLevel(t, parseExams(p.exams)) }))
  .filter((x): x is { p: (typeof pieces)[0]; s: { level: number; boards: number } } => !!x.s);
const line = (name: string, xs: typeof rows) => {
  if (xs.length < 8) return;
  const near = xs.filter((x) => Math.abs(x.p.level - x.s.level) <= 1).length;
  const exact = xs.filter((x) => x.p.level === x.s.level).length;
  const bias = xs.reduce((a, x) => a + x.p.level - x.s.level, 0) / xs.length;
  console.log(`${name.padEnd(34)} n=${String(xs.length).padStart(4)}  exact ${String(Math.round((100 * exact) / xs.length)).padStart(3)}%  within one ${String(Math.round((100 * near) / xs.length)).padStart(3)}%  owner − syllabus ${bias >= 0 ? "+" : ""}${bias.toFixed(2)}`);
};
line("all violin works with a syllabus level", rows);
line("one board", rows.filter((x) => x.s.boards === 1));
line("two boards or more", rows.filter((x) => x.s.boards >= 2));
for (const pop of [...new Set(rows.map((x) => x.p.popularity))]) {
  line(`${pop}`, rows.filter((x) => x.p.popularity === pop));
  line(`${pop}, one board`, rows.filter((x) => x.p.popularity === pop && x.s.boards === 1));
}
for (const L of [1, 2, 3, 4, 5, 6, 7, 8, 9]) line(`syllabus level ${L}`, rows.filter((x) => x.s.level === L));
for (const L of [1, 2, 3, 4, 5, 6, 7, 8, 9]) line(`syllabus level ${L}, one board, not well-known`, rows.filter((x) => x.s.level === L && x.s.boards === 1 && x.p.popularity !== "well-known"));
line("baroque sonatas", rows.filter((x) => x.p.era === "baroque" && /sonata/i.test(x.p.type)));
for (const ty of [...new Set(rows.map((x) => x.p.type))]) line(`type ${ty}`, rows.filter((x) => x.p.type === ty));
