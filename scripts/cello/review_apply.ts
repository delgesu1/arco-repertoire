/**
 * The cellist's review of the benchmarks, into the data (docs/cello-plan.md, decision 11).
 *
 * The review page (data/cello/benchmarks/review/, published as a private artifact) keeps each reviewer's answers in
 * its database (collection `reviews`: {name, picks: {b012: {level} | {unknown: true}, note?}}) and, for a reviewer
 * who cannot write there, as text to paste back: a line starting `ATLAS-REVIEW {"v":…,"name":…,"picks":{…}}` where a
 * pick is a level, `[level, "note"]` or "?" (not known). Save either form in data/cello/benchmarks/review/answers/
 * (one file per reviewer: the database document as .json, or the pasted text as .txt), then:
 *
 *   npx tsx scripts/cello/review_apply.ts          writes data/cello/benchmarks/cellist-picks.json
 *   npx tsx scripts/cello/benchmarks_apply.ts      settles the benchmarks with the picks on top
 *
 * Two reviewers who differ on a work: the later file (by name) wins, and the difference is printed.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIR = join(__dirname, "..", "..", "data/cello/benchmarks");
const ANSWERS = join(DIR, "review/answers");
type Pick = { level?: number; unknown?: boolean; note?: string };
const benchmarks = JSON.parse(readFileSync(join(DIR, "benchmarks.json"), "utf8")) as { key: string; composer: string; title: string; level: number; cellist?: unknown }[];
const byKey = new Map(benchmarks.map((b) => [b.key, b]));

function parse(file: string): { name: string; picks: Record<string, Pick> } {
  const text = readFileSync(join(ANSWERS, file), "utf8");
  const line = text.split("\n").find((l) => l.trim().startsWith("ATLAS-REVIEW "));
  if (line) {
    const d = JSON.parse(line.trim().slice("ATLAS-REVIEW ".length)) as { name?: string; picks: Record<string, number | "?" | [number, string]> };
    const picks: Record<string, Pick> = {};
    for (const [k, v] of Object.entries(d.picks)) picks[k] = v === "?" ? { unknown: true } : Array.isArray(v) ? { level: v[0], note: v[1] } : { level: v };
    return { name: d.name || file.replace(/\.\w+$/, ""), picks };
  }
  const d = JSON.parse(text) as { name?: string; picks?: Record<string, Pick>; data?: { name?: string; picks?: Record<string, Pick> } };
  const doc = d.picks ? d : (d.data ?? {});
  return { name: doc.name || file.replace(/\.\w+$/, ""), picks: doc.picks ?? {} };
}

const out: Record<string, { level: number; by: string; note?: string }> = {};
const files = existsSync(ANSWERS) ? readdirSync(ANSWERS).filter((f) => /\.(json|txt)$/.test(f)).sort() : [];
if (!files.length) {
  console.log("no answers yet: save a reviewer's database document (.json) or pasted text (.txt) in data/cello/benchmarks/review/answers/");
  process.exit(0);
}
for (const f of files) {
  const { name, picks } = parse(f);
  let agreed = 0;
  let changed = 0;
  let unknown = 0;
  for (const [k, p] of Object.entries(picks)) {
    const b = byKey.get(k);
    if (!b) {
      console.log(`  ${f}: no benchmark ${k}, skipped`);
      continue;
    }
    if (p.unknown || typeof p.level !== "number" || p.level < 1 || p.level > 10) {
      unknown++;
      continue;
    }
    if (out[k] && out[k].level !== p.level) console.log(`  two reviewers differ on ${k} ${b.composer}: ${b.title}: ${out[k].by} ${out[k].level}, ${name} ${p.level} (the later one is kept)`);
    out[k] = { level: p.level, by: name, ...(p.note ? { note: p.note } : {}) };
    if (p.level === b.level) agreed++;
    else changed++;
  }
  console.log(`${f} (${name}): ${agreed} agreed, ${changed} changed, ${unknown} not known, ${benchmarks.length - agreed - changed - unknown} not checked`);
}
writeFileSync(join(DIR, "cellist-picks.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`${Object.keys(out).length} picks → data/cello/benchmarks/cellist-picks.json; now run benchmarks_apply.ts, grading.ts prep a (the anchors) and import.ts`);
