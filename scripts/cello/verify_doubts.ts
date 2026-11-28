/**
 * Phase 6 (docs/cello-plan.md): a second check of the fact-check's open doubts.
 *
 * A checker who could not settle a work left a "doubt" (data/cello/verify/doubts.json, rebuilt by the importer).
 * Doubts that need no change were closed by rule (verify/checked/zz-resolved.json). The rest are real questions (is
 * the work recorded at all, which year, which scoring, is it this work), so a second checker takes each one again,
 * seeing what the first found, and must end with confirmed, fixed or reject wherever the evidence allows.
 *
 * Writes data/cello/verify/to-check/w<nnn>.json (CHUNK works each, by composer; a doubt already in a w chunk is not
 * cut again). Agents follow data/cello/verify/BRIEF.md ("Second check of a doubt") and write
 * data/cello/verify/checked/w<nnn>.json; the importer reads them after the v chunks, so their verdict stands.
 *
 *   npx tsx scripts/cello/verify_doubts.ts
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const DIR = join(ROOT, "data/cello/verify");
const CHUNK = 50;
const doubts = JSON.parse(readFileSync(join(DIR, "doubts.json"), "utf8")) as { id: number; composer: string; title: string; note: string; sources: string[]; chunk: string }[];
const items = new Map<number, Record<string, unknown>>();
const cut = new Set<number>();
const files = readdirSync(join(DIR, "to-check"));
for (const f of files.filter((x) => /^[vw]\d+\.json$/.test(x)))
  for (const it of JSON.parse(readFileSync(join(DIR, "to-check", f), "utf8")).items as { id: number }[]) {
    if (f.startsWith("w")) cut.add(it.id);
    else items.set(it.id, it as Record<string, unknown>);
  }
// the entry as it stands now (the first check may have been followed by an import that changed it)
const works = new Map((JSON.parse(readFileSync(join(ROOT, "data/cello/works.json"), "utf8")) as { id: number }[]).map((w) => [w.id, w as Record<string, unknown>]));
const todo = doubts
  .filter((d) => !cut.has(d.id) && works.has(d.id))
  .sort((a, b) => a.composer.localeCompare(b.composer) || a.id - b.id)
  .map((d) => {
    const now = Object.fromEntries(Object.entries(works.get(d.id)!).filter(([k]) => !["benchmark", "basis", "level", "mode", "pace", "character", "popularity", "exams", "examBoards", "partLevels", "sections"].includes(k)));
    const first = items.get(d.id) ?? {};
    return { ...now, tier: "doubt", track: first.track, evidence: first.evidence, exams: works.get(d.id)!.exams ?? "", firstCheck: { doubt: d.note, sources: d.sources, chunk: d.chunk } };
  });
let n = files.filter((x) => /^w\d+\.json$/.test(x)).length;
const names: string[] = [];
for (let i = 0; i < todo.length; i += CHUNK) {
  const name = `w${String(++n).padStart(3, "0")}`;
  writeFileSync(join(DIR, "to-check", `${name}.json`), JSON.stringify({ chunk: name, items: todo.slice(i, i + CHUNK) }, null, 1) + "\n");
  names.push(name);
}
console.log(`${doubts.length} open doubts, ${todo.length} cut into ${names.length} chunk(s): ${names.join(", ")}`);
