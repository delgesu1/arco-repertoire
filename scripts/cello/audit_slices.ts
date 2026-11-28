/**
 * Coverage audit, step 3 (docs/cello-plan.md, phase 5): the reference items judged "missing" go to researchers.
 *
 * Reads   data/cello/reference/coverage/match.json, out-<n>.json   the judges' verdicts
 *         data/cello/reference/works.json                          placements of the graded items
 *         data/cello/works.json                                    what the catalogue holds for each composer
 * Writes  data/cello/audit/input/<slice>.json                      the missing items by composer, about SIZE a slice
 *         data/cello/audit/groups.json                             which composer is in which slice (never re-cut:
 *                                                                  a composer already in a slice stays there)
 * Researchers follow data/cello/audit/AGENT_BRIEF.md and write data/cello/audit/out/<slice>.json in the curation
 * format; scripts/cello/import.ts reads that folder like any other slice.
 *
 *   npx tsx scripts/cello/audit_slices.ts
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const read = <T>(p: string): T => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const SIZE = 60;
const DIR = "data/cello/audit";

const fold = (s: string) =>
  s
    .replace(/[łŁ]/g, "l")
    .replace(/[øØ]/g, "o")
    .replace(/[đĐ]/g, "d")
    .replace(/ß/g, "ss")
    .replace(/[æÆ]/g, "ae")
    .replace(/[œŒ]/g, "oe")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
const surname = (c: string) =>
  fold(c.split(",")[0].split("/")[0])
    .replace(/^(van der|van den|von der|van|von|de la|del|della|de|di|da|le|la)\s+/, "")
    .replace(/[^a-z]+/g, "");

const match = read<{ ref: string; source: string; composer: string; title: string; category: string; detail?: string; match: unknown }[]>("data/cello/reference/coverage/match.json");
const byRef = new Map(match.map((m) => [m.ref, m]));
const refs = new Map(read<{ key: string; arranger: string | null; forCello: boolean; kind: string; scoring: string | null; placements: { label: string; part: string; movement?: string }[] }[]>("data/cello/reference/works.json").map((r) => [r.key, r]));
const cov = join(ROOT, "data/cello/reference/coverage");
interface Missing {
  ref: string;
  source: string;
  composer: string;
  title: string;
  category: string;
  placements?: string;
  arranger?: string;
  detail?: string;
  judgeNote?: string;
}
const missing: Missing[] = [];
for (const f of readdirSync(cov).filter((x) => /^out-\d+\.json$/.test(x)))
  for (const v of read<{ verdicts: { ref: string; verdict: string; note?: string }[] }>(`data/cello/reference/coverage/${f}`).verdicts) {
    if (v.verdict !== "missing") continue;
    const m = byRef.get(v.ref);
    if (!m) continue;
    const r = m.ref.startsWith("graded:") ? refs.get(m.ref.slice(7)) : undefined;
    missing.push({
      ref: m.ref,
      source: m.source,
      composer: m.composer,
      title: m.title,
      category: m.category,
      ...(r ? { placements: r.placements.map((p) => `${p.label}${p.part === "whole" ? "" : ` (${p.movement ?? p.part})`}`).join(" · ") } : {}),
      ...(r?.arranger ? { arranger: r.arranger } : {}),
      ...(!r && m.detail ? { detail: m.detail } : {}),
      ...(v.note ? { judgeNote: v.note } : {}),
    });
  }

const catalogue = read<{ id: number; composer: string; title: string }[]>("data/cello/works.json");
const held = new Map<string, { id: number; composer: string; title: string }[]>();
for (const w of catalogue) held.set(surname(w.composer), [...(held.get(surname(w.composer)) ?? []), w]);

const groups = new Map<string, Missing[]>();
for (const m of missing) groups.set(surname(m.composer) || "unknown", [...(groups.get(surname(m.composer) || "unknown") ?? []), m]);

mkdirSync(join(ROOT, DIR, "input"), { recursive: true });
mkdirSync(join(ROOT, DIR, "out"), { recursive: true });
const assigned: Record<string, string> = existsSync(join(ROOT, DIR, "groups.json")) ? read(`${DIR}/groups.json`) : {};
const slices = new Map<string, string[]>();
for (const [sn, sl] of Object.entries(assigned)) slices.set(sl, [...(slices.get(sl) ?? []), sn]);
let n = slices.size;
let cur: string[] = [];
let size = 0;
const flush = () => {
  if (!cur.length) return;
  const name = `u${String(++n).padStart(2, "0")}`;
  slices.set(name, cur);
  for (const sn of cur) assigned[sn] = name;
  cur = [];
  size = 0;
};
for (const [sn, xs] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
  if (assigned[sn]) continue;
  if (size && size + xs.length > SIZE * 1.15) flush();
  cur.push(sn);
  size += xs.length;
}
flush();
for (const [name, sns] of slices) {
  const body = sns
    .filter((sn) => groups.has(sn))
    .map((sn) => ({
      surname: sn,
      newComposer: !(held.get(sn) ?? []).length,
      missing: groups.get(sn)!,
      catalogue: (held.get(sn) ?? []).map((k) => ({ id: k.id, composer: k.composer, title: k.title })),
    }));
  writeFileSync(join(ROOT, DIR, "input", `${name}.json`), JSON.stringify({ slice: name, items: body.reduce((a, g) => a + g.missing.length, 0), groups: body }, null, 1) + "\n");
}
writeFileSync(join(ROOT, DIR, "groups.json"), JSON.stringify(assigned, null, 1) + "\n");
const bySource: Record<string, number> = {};
for (const m of missing) bySource[m.source] = (bySource[m.source] ?? 0) + 1;
console.log(`${missing.length} missing items (${JSON.stringify(bySource)}) under ${groups.size} surnames, ${[...groups.keys()].filter((sn) => !(held.get(sn) ?? []).length).length} of them new to the catalogue; ${slices.size} slices: ${[...slices.keys()].join(", ")}`);
