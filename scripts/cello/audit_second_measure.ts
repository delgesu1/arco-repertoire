/**
 * Coverage audit, step 5 (docs/cello-plan.md, phase 5): the items of the second measure (scripts/cello/coverage2.ts)
 * that judges marked missing go to researchers, in the same form as the first audit's slices.
 *
 * Reads   data/cello/reference/coverage2/{match.json,out-<n>.json}, data/cello/works.json
 * Writes  data/cello/audit/input/y<nn>.json   about SIZE items a slice, by composer; not re-cut once written
 * Researchers follow data/cello/audit/AGENT_BRIEF.md and write data/cello/audit/out/y<nn>.json.
 *
 *   npx tsx scripts/cello/audit_second_measure.ts
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const DIR = join(ROOT, "data/cello/audit");
const COV = join(ROOT, "data/cello/reference/coverage2");
const SIZE = 50;
const fold = (s: string) =>
  s
    .replace(/[łŁ]/g, "l")
    .replace(/[øØ]/g, "o")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const surname = (c: string) => fold(c.split(",")[0].split("/")[0]).replace(/[^a-z]+/g, "");

if (readdirSync(join(DIR, "input")).some((f) => /^y\d+\.json$/.test(f))) {
  console.log("the slices exist already (data/cello/audit/input/y*.json): not re-cut");
  process.exit(0);
}
type M = { ref: string; source: string; composer: string; title: string; category: string; detail?: string; match: unknown };
const match = JSON.parse(readFileSync(join(COV, "match.json"), "utf8")) as M[];
const byRef = new Map(match.map((m) => [m.ref, m]));
const missing: (Omit<M, "match"> & { placements: string; judgeNote?: string })[] = [];
for (const f of readdirSync(COV).filter((x) => /^out-\d+\.json$/.test(x)))
  for (const v of JSON.parse(readFileSync(join(COV, f), "utf8")).verdicts as { ref: string; verdict: string; note?: string }[]) {
    const m = byRef.get(v.ref);
    if (v.verdict !== "missing" || !m || m.match) continue;
    missing.push({ ref: m.ref, source: m.source, composer: m.composer, title: m.title, category: m.category, placements: m.detail ?? "", ...(v.note ? { judgeNote: v.note } : {}) });
  }
const catalogue = JSON.parse(readFileSync(join(ROOT, "data/cello/works.json"), "utf8")) as { id: number; composer: string; title: string }[];
const held = new Map<string, { id: number; composer: string; title: string }[]>();
for (const w of catalogue) held.set(surname(w.composer), [...(held.get(surname(w.composer)) ?? []), w]);
const groups = new Map<string, typeof missing>();
for (const m of missing) groups.set(surname(m.composer) || "unknown", [...(groups.get(surname(m.composer) || "unknown") ?? []), m]);
let n = 0;
let cur: unknown[] = [];
let size = 0;
const flush = () => {
  if (!cur.length) return;
  const name = `y${String(++n).padStart(2, "0")}`;
  writeFileSync(join(DIR, "input", `${name}.json`), JSON.stringify({ slice: name, items: size, groups: cur }, null, 1) + "\n");
  cur = [];
  size = 0;
};
for (const [sn, xs] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
  if (size && size + xs.length > SIZE * 1.15) flush();
  cur.push({ surname: sn, newComposer: !(held.get(sn) ?? []).length, missing: xs, catalogue: (held.get(sn) ?? []).map((k) => ({ id: k.id, composer: k.composer, title: k.title })) });
  size += xs.length;
}
flush();
console.log(`${missing.length} missing items in ${n} slices (y01…)`);
