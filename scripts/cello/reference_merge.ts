/**
 * The graded sources of the cello reference list, merged into one list of works (docs/cello-plan.md, phase 1).
 *
 * Each board names a work its own way ("Brahms: Allegro non troppo, 1st movt from Sonata in E minor, Op. 38",
 * "Sonata No. 1 in E Minor, op. 38", "Sonata e minor op. 38"), so the same work has to be recognised across them.
 * That is a reading job, not a string match: `prep` cuts the entries into chunks by composer surname, merging agents
 * (brief: data/cello/reference/merge/BRIEF.md) say which entries are the same work, and `apply` writes the list with
 * every work's placements and its syllabus level (scripts/cello/exam_levels.ts).
 *
 * Reads   data/cello/reference/sources/*.json          the sources that carry placements
 *         data/cello/reference/merge/out-<n>.json      (apply) the agents' answers
 * Writes  data/cello/reference/merge/in-<n>.json       (prep) one chunk per agent
 *         data/cello/reference/works.json              (apply) the reference list of graded works
 *
 *   npx tsx scripts/cello/reference_merge.ts prep [chunks]
 *   npx tsx scripts/cello/reference_merge.ts apply
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type ExamTable, type Placement, syllabusLevel } from "./exam_levels";

const ROOT = join(__dirname, "..", "..");
const SRC = join(ROOT, "data/cello/reference/sources");
const DIR = join(ROOT, "data/cello/reference/merge");

interface Entry {
  composer: string;
  title: string;
  catalogue: string | null;
  part: "whole" | "movement" | "selection";
  movement: string | null;
  placement: string | null;
  list: string | null;
  scoring: string | null;
  kind: string;
  arrangement: boolean;
  arranger: string | null;
  asPrinted: string;
}
const fold = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
/** the surname as a grouping key: "Bach, J. S." → "bach", "Saint-Saëns" → "saint-saens", "van Goens" → "goens" */
const surnameKey = (composer: string) =>
  fold(composer.split(",")[0])
    .replace(/^(van der|van den|von der|van|von|de la|del|della|de|di|da|le|la)\s+/, "")
    .replace(/[^a-z-]+/g, " ")
    .trim() || "unknown";

function load() {
  const all: (Entry & { id: string })[] = [];
  for (const f of readdirSync(SRC).sort()) {
    const d = JSON.parse(readFileSync(join(SRC, f), "utf8")) as { key: string; entries?: Entry[] };
    (d.entries ?? []).forEach((e, i) => {
      if (e.placement) all.push({ ...e, id: `${d.key ?? f.replace(/\.json$/, "")}:${i}` });
    });
  }
  return all;
}

const [cmd, arg] = process.argv.slice(2);
if (cmd === "prep") {
  const all = load();
  const groups = new Map<string, typeof all>();
  for (const e of all) groups.set(surnameKey(e.composer), [...(groups.get(surnameKey(e.composer)) ?? []), e]);
  const chunks = Number(arg) || 4;
  const target = all.length / chunks;
  mkdirSync(DIR, { recursive: true });
  let cur: { surname: string; entries: unknown[] }[] = [];
  let size = 0;
  let n = 1;
  const flush = () => {
    if (!cur.length) return;
    writeFileSync(join(DIR, `in-${n}.json`), JSON.stringify({ chunk: n, entries: size, groups: cur }, null, 1) + "\n");
    console.log(`in-${n}.json: ${cur.length} surnames, ${size} entries (${cur[0].surname} … ${cur[cur.length - 1].surname})`);
    n++;
    cur = [];
    size = 0;
  };
  for (const [surname, es] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (size && size + es.length > target * 1.1 && n < chunks) flush();
    cur.push({
      surname,
      entries: es.map((e) => ({
        id: e.id, composer: e.composer, title: e.title, catalogue: e.catalogue ?? undefined, movement: e.movement ?? undefined,
        part: e.part, placement: e.placement, scoring: e.scoring ?? undefined, kind: e.kind,
        arr: e.arrangement ? (e.arranger ?? true) : undefined, asPrinted: e.asPrinted.slice(0, 160),
      })),
    });
    size += es.length;
  }
  flush();
  console.log(`${all.length} graded entries in ${n - 1} chunks`);
} else if (cmd === "apply") {
  const all = new Map(load().map((e) => [e.id, e]));
  const table: ExamTable = JSON.parse(readFileSync(join(ROOT, "data/cello/reference/exam-levels.json"), "utf8"));
  interface Out {
    composer: string;
    title: string;
    catalogue?: string | null;
    scoring?: string | null;
    kind?: string;
    forCello?: boolean;
    arranger?: string | null;
    note?: string;
    ids: string[];
  }
  const works: Out[] = [];
  for (const f of readdirSync(DIR).filter((x) => /^out-\d+\.json$/.test(x)).sort()) works.push(...(JSON.parse(readFileSync(join(DIR, f), "utf8")).works as Out[]));
  const seen = new Map<string, number>();
  const problems: string[] = [];
  works.forEach((w, i) => {
    for (const id of w.ids) {
      if (!all.has(id)) problems.push(`unknown id ${id} (${w.title})`);
      if (seen.has(id)) problems.push(`id ${id} in two works (${w.title} / ${works[seen.get(id)!].title})`);
      seen.set(id, i);
    }
  });
  const missing = [...all.keys()].filter((id) => !seen.has(id));
  if (missing.length) problems.push(`${missing.length} entries in no work: ${missing.slice(0, 12).join(", ")}${missing.length > 12 ? " …" : ""}`);
  const plain = (s: string) => fold(s).replace(/[^a-z0-9]+/g, " ").trim();
  /** a board that sets "Prayer, from From Jewish Life" sets the whole of a work that IS that piece: the movement it
   * names is the work's own title, so the placement counts as whole */
  const partOf = (e: Entry, title: string): Placement["part"] => {
    if (e.part === "whole") return "whole";
    if (e.part === "selection") return "set";
    const m = plain((e.movement ?? "").replace(/\b(no|nr)\.?\s*\d+\b|\(.*?\)|\d+(st|nd|rd|th) (movt|movement)/gi, ""));
    return m.length >= 4 && plain(title).includes(m) ? "whole" : "part";
  };
  const out = works
    .filter((w) => w.ids.some((id) => all.has(id)))
    .sort((a, b) => a.composer.localeCompare(b.composer) || a.title.localeCompare(b.title))
    .map((w, i) => {
      const es = w.ids.map((id) => all.get(id)).filter((e): e is Entry & { id: string } => !!e);
      const placements = es.map((e) => ({ label: e.placement!, part: partOf(e, w.title), movement: e.movement ?? undefined, id: e.id }));
      const s = syllabusLevel(table, placements);
      return {
        key: `r${String(i + 1).padStart(4, "0")}`,
        composer: w.composer,
        title: w.title,
        catalogue: w.catalogue ?? null,
        scoring: w.scoring ?? null,
        kind: w.kind ?? "repertoire",
        forCello: w.forCello ?? true,
        arranger: w.arranger ?? null,
        ...(w.note ? { note: w.note } : {}),
        boards: [...new Set(es.map((e) => e.placement!.split(" ")[0]))],
        syllabus: s,
        placements,
      };
    });
  writeFileSync(join(ROOT, "data/cello/reference/works.json"), JSON.stringify(out, null, 1) + "\n");
  const graded = out.filter((w) => w.syllabus);
  console.log(`${out.length} works from ${all.size} entries; ${graded.length} with a syllabus level, ${graded.filter((w) => w.syllabus!.boards >= 2).length} from two boards or more`);
  if (problems.length) {
    console.error(`${problems.length} problem(s):\n  ${problems.slice(0, 30).join("\n  ")}`);
    process.exit(1);
  }
} else {
  console.error("usage: reference_merge.ts prep [chunks] | apply");
  process.exit(1);
}
void existsSync;
