/**
 * Coverage audit, step 4 (docs/cello-plan.md, phase 5): a second look at the missing items the first researchers
 * skipped as not identified, not performed or recorded, not checked, or as an arrangement that is not established.
 * Some of those skips are wrong (works that are recorded were skipped as unrecorded), so another researcher tries
 * each once more, seeing what the first one tried.
 *
 * Reads   data/cello/audit/out/u*.json (skipped), data/cello/audit/input/u*.json (the items), data/cello/works.json
 * Writes  data/cello/audit/input/w<nn>.json   about SIZE items a slice, by composer; never re-cut once written
 * Researchers follow data/cello/audit/AGENT_BRIEF.md ("Second look") and write data/cello/audit/out/w<nn>.json.
 *
 *   npx tsx scripts/cello/audit_second_look.ts
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const DIR = join(ROOT, "data/cello/audit");
const SIZE = 55;
const RETRY = /not identified|not performed|not recorded|not checked|arrangement not established|no recording|budget/i;
const fold = (s: string) =>
  s
    .replace(/[łŁ]/g, "l")
    .replace(/[øØ]/g, "o")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const surname = (c: string) => fold(c.split(",")[0].split("/")[0]).replace(/[^a-z]+/g, "");

if (readdirSync(join(DIR, "input")).some((f) => /^w\d+\.json$/.test(f))) {
  console.log("the second-look slices exist already (data/cello/audit/input/w*.json): not re-cut");
  process.exit(0);
}
const items = new Map<string, Record<string, unknown>>();
for (const f of readdirSync(join(DIR, "input")).filter((x) => /^u\d+\.json$/.test(x)))
  for (const g of JSON.parse(readFileSync(join(DIR, "input", f), "utf8")).groups as { missing: { ref: string }[] }[]) for (const m of g.missing) items.set(m.ref, m);
const todo: { ref: string; item: Record<string, unknown>; firstAttempt: { reason: string; evidence: string; slice: string } }[] = [];
const counts: Record<string, number> = {};
for (const f of readdirSync(join(DIR, "out")).filter((x) => /^u\d+\.json$/.test(x)))
  for (const s of (JSON.parse(readFileSync(join(DIR, "out", f), "utf8")).skipped ?? []) as { ref?: string; reason?: string; evidence?: string }[]) {
    const reason = String(s.reason ?? "");
    const kind = RETRY.test(reason) ? "second look" : "left skipped";
    counts[kind] = (counts[kind] ?? 0) + 1;
    if (kind === "second look" && s.ref && items.has(s.ref)) todo.push({ ref: s.ref, item: items.get(s.ref)!, firstAttempt: { reason, evidence: String(s.evidence ?? ""), slice: f.replace(".json", "") } });
  }
const catalogue = JSON.parse(readFileSync(join(ROOT, "data/cello/works.json"), "utf8")) as { id: number; composer: string; title: string }[];
const held = new Map<string, { id: number; composer: string; title: string }[]>();
for (const w of catalogue) held.set(surname(w.composer), [...(held.get(surname(w.composer)) ?? []), w]);
const groups = new Map<string, typeof todo>();
for (const t of todo) {
  const sn = surname(String(t.item.composer ?? "")) || "unknown";
  groups.set(sn, [...(groups.get(sn) ?? []), t]);
}
let n = 0;
let cur: unknown[] = [];
let size = 0;
const flush = () => {
  if (!cur.length) return;
  const name = `w${String(++n).padStart(2, "0")}`;
  writeFileSync(join(DIR, "input", `${name}.json`), JSON.stringify({ slice: name, items: size, secondLook: true, groups: cur }, null, 1) + "\n");
  cur = [];
  size = 0;
};
for (const [sn, xs] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
  if (size && size + xs.length > SIZE * 1.15) flush();
  cur.push({
    surname: sn,
    newComposer: !(held.get(sn) ?? []).length,
    missing: xs.map((x) => ({ ...x.item, firstAttempt: x.firstAttempt })),
    catalogue: (held.get(sn) ?? []).map((k) => ({ id: k.id, composer: k.composer, title: k.title })),
  });
  size += xs.length;
}
flush();
console.log(`${JSON.stringify(counts)}; ${todo.length} items for a second look in ${n} slices (w01…)`);
void existsSync;
