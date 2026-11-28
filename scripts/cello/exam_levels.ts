/**
 * Exam grade → level, read from the violin catalogue's own placements (docs/cello-plan.md, phase 1, "Exam table").
 *
 * The 1–10 scale means the same exam grade on every instrument, and the only place where grades and levels meet is the
 * violin catalogue: 1,157 works carry placements beside a level the owner set. This script turns them into a table,
 * placement → median level, separately for a complete work and for a movement or selection (a movement set at Grade 8
 * says less about the whole sonata than the sonata set whole). Applied to a cello work's placements it gives the work's
 * **syllabus level**: an outside estimate that is exact for about half the works and within one level for about nine
 * in ten (the self-check below prints the figures), so it finds a level that is two or more off but cannot set one.
 *
 * UIL and NYSSMA are left out (their top classes span most of the scale), as are Suzuki books and one-off lists.
 *
 * Reads   data/build/catalogue.json
 * Writes  data/cello/reference/exam-levels.json   the table, with how many violin works stand behind each line
 *
 *   npx tsx scripts/cello/exam_levels.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const OUT = join(ROOT, "data/cello/reference/exam-levels.json");
export const CALIBRATED = /^(ABRSM|RCM|Trinity|AMEB|ASTA|Henle) /;
const MIN = 8; // violin works behind a line before it is trusted

/** "part": a named movement. "set": a choice within a set ("any one of the 24"), which says where the set sits, not
 * where this piece sits, so it calibrates nothing and gives no level */
export type Part = "whole" | "part" | "set";
export interface Placement {
  label: string; // "ABRSM Gr 8", "Henle 4–5"
  part: Part;
}
interface Cell {
  level: number;
  n: number;
}
export interface ExamTable {
  note: string;
  min: number;
  table: Record<string, { whole?: Cell; part?: Cell; all: Cell }>;
  fallback: Record<string, number>;
}

/** what the scale says where the violin catalogue has too few placements (data/source/levels.json, extended by one
 * step at each end; Henle runs one level above its number in the violin data: Henle 4 → 5, 5 → 6, 6 → 7, 7 → 8) */
const FALLBACK: Record<string, number> = {
  "ABRSM Gr 3": 1, "ABRSM Gr 4": 1, "ABRSM Gr 5": 2, "ABRSM Gr 6": 3, "ABRSM Gr 7": 4, "ABRSM Gr 8": 5,
  "ABRSM ARSM": 6, "ABRSM DipABRSM": 7, "ABRSM LRSM": 8, "ABRSM FRSM": 9,
  "RCM 4": 1, "RCM 5": 1, "RCM 6": 2, "RCM 7": 3, "RCM 8": 4, "RCM 9": 5, "RCM 10": 6, "RCM ARCT": 7, "RCM LRCM": 8,
  "Trinity Gr 3": 1, "Trinity Gr 4": 1, "Trinity Gr 5": 2, "Trinity Gr 6": 3, "Trinity Gr 7": 4, "Trinity Gr 8": 5,
  "Trinity ATCL": 7, "Trinity LTCL": 8, "Trinity FTCL": 9,
  "AMEB Gr 3": 1, "AMEB Gr 4": 2, "AMEB Gr 5": 3, "AMEB Gr 6": 4, "AMEB Gr 7": 5, "AMEB Gr 8": 5,
  "AMEB CertPerf": 6, "AMEB AMusA": 6, "AMEB LMusA": 8,
  "ASTA CAP 3": 1, "ASTA CAP 4": 1, "ASTA CAP 5": 2, "ASTA CAP 6": 3, "ASTA CAP 7": 4, "ASTA CAP 8": 5, "ASTA CAP 9": 6,
  "ASTA CAP 10": 6,
  "Henle 1": 2, "Henle 2": 3, "Henle 3": 4, "Henle 4": 5, "Henle 5": 6, "Henle 6": 7, "Henle 7": 8, "Henle 8": 9,
  "Henle 9": 10,
};

/** the violin catalogue's "ABRSM Gr 8 (mvt) · From set: RCM 9 · Henle 5" → placements */
export function parseExams(exams: string): Placement[] {
  return exams
    .split("·")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const fromSet = s.startsWith("From set:");
      const note = s.match(/\(([^)]*)\)\s*$/)?.[1] ?? "";
      const label = s.replace(/^From set:\s*/, "").replace(/\s*\([^)]*\)\s*$/, "").trim();
      return { label, part: fromSet || /one of|any one/.test(note) ? "set" : /mvt/.test(note) ? "part" : "whole" } as Placement;
    });
}

const median = (xs: number[]) => {
  const a = [...xs].sort((x, y) => x - y);
  const mid = (a[Math.floor((a.length - 1) / 2)] + a[Math.ceil((a.length - 1) / 2)]) / 2;
  return mid;
};
/** a level from several estimates: the median, a tie between two levels going to the lower */
const settle = (xs: number[]) => Math.floor(median(xs));

export function buildTable(pieces: { level: number; exams: string }[]): ExamTable {
  const seen: Record<string, { whole: number[]; part: number[] }> = {};
  for (const p of pieces)
    for (const pl of parseExams(p.exams ?? "")) {
      if (!CALIBRATED.test(pl.label) || /–/.test(pl.label) || pl.part === "set") continue; // ranges ("Henle 4–5") calibrate nothing
      (seen[pl.label] ??= { whole: [], part: [] })[pl.part].push(p.level);
    }
  const table: ExamTable["table"] = {};
  const cell = (xs: number[]): Cell | undefined => (xs.length ? { level: settle(xs), n: xs.length } : undefined);
  for (const [label, v] of Object.entries(seen).sort((a, b) => a[0].localeCompare(b[0], "en", { numeric: true })))
    table[label] = { whole: cell(v.whole), part: cell(v.part), all: cell([...v.whole, ...v.part])! };
  return {
    note:
      "Exam placement → the median level of the violin works that carry it (scripts/cello/exam_levels.ts). `whole`: the " +
      "complete work is set; `part`: a movement or a selection. A line with fewer than `min` works falls back to `all`, " +
      "then to `fallback` (the scale's stated meaning). UIL, NYSSMA and Suzuki are not calibrated.",
    min: MIN,
    table,
    fallback: FALLBACK,
  };
}

/** one placement's level by the table; null when the board is not calibrated or the label is unknown */
export function placementLevel(t: ExamTable, pl: Placement): number | null {
  if (!CALIBRATED.test(pl.label) || pl.part === "set") return null;
  const range = pl.label.match(/^(\S+(?: Gr| CAP)?) (\S+)–(\S+)$/); // "Henle 4–5", "RCM 5–8"
  if (range) {
    const ends = [range[2], range[3]].map((g) => placementLevel(t, { label: `${range[1]} ${g}`, part: pl.part }));
    return ends[0] == null || ends[1] == null ? null : Math.round((ends[0] + ends[1]) / 2);
  }
  const row = t.table[pl.label];
  const own = row?.[pl.part];
  if (own && own.n >= t.min) return own.level;
  // too few violin works of its own kind: a whole work takes the scale's stated meaning (the pooled line is mostly
  // movements of bigger works and would read too high); a movement takes the pooled line
  if (pl.part === "whole" && t.fallback[pl.label] != null) return t.fallback[pl.label];
  if (row && row.all.n >= t.min) return row.all.level;
  return t.fallback[pl.label] ?? null;
}

/** a work's syllabus level from all its placements: one estimate per board (its median), then the median of the boards */
export function syllabusLevel(t: ExamTable, placements: Placement[]): { level: number; boards: number } | null {
  const byBoard: Record<string, number[]> = {};
  for (const pl of placements) {
    const l = placementLevel(t, pl);
    if (l != null) (byBoard[pl.label.split(" ")[0]] ??= []).push(l);
  }
  const boards = Object.values(byBoard).map(median);
  return boards.length ? { level: settle(boards), boards: boards.length } : null;
}

if (require.main === module) {
  const pieces = JSON.parse(readFileSync(join(ROOT, "data/build/catalogue.json"), "utf8")).pieces as { level: number; exams: string }[];
  const t = buildTable(pieces);
  mkdirSync(join(ROOT, "data/cello/reference"), { recursive: true });
  writeFileSync(OUT, JSON.stringify(t, null, 1) + "\n");
  // self-check: how well the table gives back the violin levels it was read from (in-sample, so a little flattering)
  const tally = (min: number) => {
    let n = 0, exact = 0, near = 0;
    for (const p of pieces) {
      const s = syllabusLevel(t, parseExams(p.exams ?? ""));
      if (!s || s.boards < min) continue;
      n++;
      if (s.level === p.level) exact++;
      if (Math.abs(s.level - p.level) <= 1) near++;
    }
    return `${n} works, exact ${Math.round((100 * exact) / n)}%, within one ${Math.round((100 * near) / n)}%`;
  };
  console.log(`${Object.keys(t.table).length} placements calibrated → ${OUT.replace(ROOT + "/", "")}`);
  console.log(`one board or more: ${tally(1)}`);
  console.log(`two boards or more: ${tally(2)}`);
  for (const [label, r] of Object.entries(t.table))
    if (r.all.n >= MIN)
      console.log(`  ${label.padEnd(16)} whole ${r.whole ? `${r.whole.level} (${r.whole.n})` : "–"}  part ${r.part ? `${r.part.level} (${r.part.n})` : "–"}  all ${r.all.level} (${r.all.n})`);
}
