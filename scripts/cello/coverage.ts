/**
 * Coverage audit, step 1 (docs/cello-plan.md, phase 5): match the reference list against the catalogue.
 *
 * The reference list was kept from the curators, so what the catalogue already holds of it is a blind measure of how
 * complete the research was. This script makes the matches a script can make (same composer, same catalogue number or
 * the same title words and key) and hands the rest to agents (data/cello/reference/coverage/BRIEF.md), who say for
 * each remaining item: it is in the catalogue under another name, it belongs and is missing, or it is out of scope.
 *
 * Reads   data/cello/reference/works.json                          the graded sources, merged
 *         data/cello/reference/sources/{wikipedia,competitions,auditions}.json
 *         data/cello/works.json, data/cello/cross-listed.json, data/build/catalogue.json, data/chamber/works.json
 *         data/cello/reference/coverage/out-<n>.json               (report) the agents' answers
 * Writes  data/cello/reference/coverage/match.json                 every reference item with its match, if any
 *         data/cello/reference/coverage/in-<n>.json                (match) the unmatched items, by surname, for the agents
 *         data/cello/reference/COVERAGE.md                         (report) the blind hit rates and what happened to the misses
 *
 *   npx tsx scripts/cello/coverage.ts match [chunks]
 *   npx tsx scripts/cello/coverage.ts report
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const DIR = join(ROOT, "data/cello/reference/coverage");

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
const catNo = (t: string) => {
  const m = fold(t).match(/\b(op|bwv|rv|hob|woo|wq|wd|twv|hwv|sz|fwv|fp|k|d|g|h|l|m|b)\.?\s*([ivxlc]*[a-z]?:?\s*\d+[a-z]?)(?:,?\s*(?:no|nr)\.?\s*(\d+))?/);
  return m ? `${m[1]}${m[2].replace(/[\s:]+/g, "")}${m[3] ? "n" + m[3] : ""}` : "";
};
const tonality = (t: string) => fold(t).replace(/-/g, " ").match(/\bin ([a-g])( flat| sharp)? (major|minor)\b/)?.[0] ?? "";
const STOP = new Set(["in", "for", "the", "a", "and", "of", "from", "major", "minor", "cello", "violoncello", "piano", "solo", "no", "arr", "version", "op", "et", "pour", "fur", "und", "with", "orchestra", "flat", "sharp"]);
const words = (s: string) => new Set(fold(s).replace(/[^a-z0-9]+/g, " ").split(" ").filter((w) => w.length > 1 && !STOP.has(w)));
const overlap = (a: Set<string>, b: Set<string>) => (a.size && b.size ? [...a].filter((w) => b.has(w)).length / Math.min(a.size, b.size) : 0);

// ---------- the catalogue, by surname ----------
interface Cat {
  id: number;
  composer: string;
  title: string;
  set?: string | null;
}
const own: Cat[] = read("data/cello/works.json");
const crossIds = Object.keys(read("data/cello/cross-listed.json")).map(Number);
const violin: Cat[] = read("data/build/catalogue.json").pieces;
const chamber: Cat[] = read("data/chamber/works.json");
const others = new Map([...violin, ...chamber].map((w) => [w.id, w]));
const catalogue: Cat[] = [...own, ...crossIds.map((id) => others.get(id)).filter((w): w is Cat => !!w)];
const bySurname = new Map<string, Cat[]>();
for (const w of catalogue) bySurname.set(surname(w.composer), [...(bySurname.get(surname(w.composer)) ?? []), w]);

// ---------- the reference items ----------
interface Item {
  ref: string; // "graded:r0123", "wikipedia:451"
  source: string;
  composer: string;
  title: string;
  category: string;
  detail?: string;
}
const items: Item[] = [];
for (const r of read("data/cello/reference/works.json") as { key: string; composer: string; title: string; catalogue: string | null; scoring: string | null; kind: string; forCello: boolean; boards: string[]; placements: { label: string }[] }[])
  items.push({
    ref: `graded:${r.key}`,
    source: "graded",
    composer: r.composer,
    title: r.catalogue && !r.title.includes(r.catalogue) ? `${r.title}, ${r.catalogue}` : r.title,
    category: r.kind !== "repertoire" ? r.kind : r.forCello ? `original, ${r.scoring ?? "?"}` : "arrangement",
    detail: [...new Set(r.placements.map((p) => p.label))].slice(0, 8).join(" · "),
  });
for (const s of ["wikipedia", "competitions", "auditions"]) {
  const d = read(`data/cello/reference/sources/${s}.json`) as { entries: { composer: string; title: string; catalogue?: string | null; scoring?: string | null; list?: string | null; year?: string | number }[] };
  d.entries.forEach((e, i) =>
    items.push({
      ref: `${s}:${i}`,
      source: s,
      composer: e.composer ?? "",
      title: e.catalogue && !String(e.title).includes(e.catalogue) ? `${e.title}, ${e.catalogue}` : String(e.title ?? ""),
      category: e.scoring ?? "?",
      detail: [e.list, e.year].filter(Boolean).join(", "),
    }),
  );
}

function match(it: Item): { id: number; how: string } | null {
  const cands = bySurname.get(surname(it.composer)) ?? [];
  if (!cands.length) return null;
  const c = catNo(it.title);
  const t = tonality(it.title);
  const w = words(it.title);
  let best: { id: number; how: string; s: number } | null = null;
  for (const k of cands) {
    const full = `${k.title} ${k.set ?? ""}`;
    const kc = catNo(full);
    const kt = tonality(k.title);
    const o = overlap(w, words(k.title));
    let s = 0;
    let how = "";
    if (c && kc && c === kc && (!t || !kt || t === kt)) [s, how] = [3 + o, "catalogue number"];
    else if (c && kc && c !== kc) continue; // two different numbers: not the same work
    else if (o >= 0.99 && (!t || !kt || t === kt)) [s, how] = [2 + o, "title"];
    else if (o >= 0.7 && t && t === kt) [s, how] = [1 + o, "title words and key"];
    if (s && (!best || s > best.s)) best = { id: k.id, how, s };
  }
  return best ? { id: best.id, how: best.how } : null;
}

/** the recording lookup made for an unmatched ungraded item (scripts/cello/coverage_lookup.py), if it has run */
const deezer = (ref: string) => {
  const f = join(ROOT, "data/cache/cello-coverage", `${ref.replace(":", "-")}.json`);
  if (!existsSync(f)) return {};
  const d = JSON.parse(readFileSync(f, "utf8")) as { hits: { title: string; artist: string; album: string }[] | null };
  return { deezer: d.hits === null ? "lookup failed" : d.hits.map((h) => `${h.title} | ${h.artist} | ${h.album}`) };
};
const [cmd, arg] = process.argv.slice(2);
mkdirSync(DIR, { recursive: true });
if (cmd === "match") {
  const out = items.map((it) => ({ ...it, match: match(it) }));
  writeFileSync(join(DIR, "match.json"), JSON.stringify(out, null, 1) + "\n");
  const rate = (xs: typeof out) => `${xs.filter((x) => x.match).length} of ${xs.length} (${Math.round((100 * xs.filter((x) => x.match).length) / Math.max(1, xs.length))}%)`;
  for (const s of ["graded", "wikipedia", "competitions", "auditions"]) {
    const xs = out.filter((x) => x.source === s);
    console.log(`${s}: ${rate(xs)} matched by script`);
    const cats = [...new Set(xs.map((x) => x.category))].sort();
    for (const c of cats) console.log(`   ${c}: ${rate(xs.filter((x) => x.category === c))}`);
  }
  // the unmatched, by surname, with what the catalogue holds for that surname
  const un = out.filter((x) => !x.match);
  const groups = new Map<string, typeof un>();
  for (const x of un) groups.set(surname(x.composer) || "unknown", [...(groups.get(surname(x.composer) || "unknown") ?? []), x]);
  const chunks = Number(arg) || 8;
  const target = un.length / chunks;
  let cur: unknown[] = [];
  let size = 0;
  let n = 1;
  const flush = () => {
    if (!cur.length) return;
    writeFileSync(join(DIR, `in-${n}.json`), JSON.stringify({ chunk: n, items: size, groups: cur }, null, 1) + "\n");
    n++;
    cur = [];
    size = 0;
  };
  for (const [sn, xs] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (size && size + xs.length > target * 1.1 && n < chunks) flush();
    cur.push({
      surname: sn,
      items: xs.map((x) => ({ ref: x.ref, composer: x.composer, title: x.title, category: x.category, detail: x.detail, ...deezer(x.ref) })),
      catalogue: (bySurname.get(sn) ?? []).map((k) => ({ id: k.id, composer: k.composer, title: k.title })),
    });
    size += xs.length;
  }
  flush();
  console.log(`${un.length} unmatched items in ${n - 1} chunks → data/cello/reference/coverage/in-*.json`);
} else if (cmd === "report") {
  const out = read("data/cello/reference/coverage/match.json") as (Item & { match: { id: number; how: string } | null })[];
  const verdicts = new Map<string, { verdict: string; id?: number; reason?: string }>();
  for (const f of readdirSync(DIR).filter((x) => /^out-\d+\.json$/.test(x)))
    for (const v of JSON.parse(readFileSync(join(DIR, f), "utf8")).verdicts as { ref: string; verdict: string; id?: number; reason?: string }[]) verdicts.set(v.ref, v);
  const row = (name: string, xs: typeof out) => {
    const present = xs.filter((x) => x.match || verdicts.get(x.ref)?.verdict === "present").length;
    const missing = xs.filter((x) => !x.match && verdicts.get(x.ref)?.verdict === "missing").length;
    const outScope = xs.filter((x) => !x.match && verdicts.get(x.ref)?.verdict === "out").length;
    const open = xs.length - present - missing - outScope;
    const inScope = present + missing;
    return `| ${name} | ${xs.length} | ${present} | ${missing} | ${outScope} | ${open} | ${inScope ? Math.round((100 * present) / inScope) + "%" : "–"} |`;
  };
  const lines = [
    "# Coverage audit: the reference list against the cello catalogue",
    "",
    `Written by \`npx tsx scripts/cello/coverage.ts report\` on ${new Date().toISOString().slice(0, 10)} (phase 5 of \`docs/cello-plan.md\`). The reference list was kept from the curators, so **the blind hit rate** (present ÷ in scope, before any miss was added) says how complete the research was. "Present" = matched by script or found by an agent under another name; "missing" = belongs in the section and was not there; "out" = out of scope or below the floor; "open" = not yet judged.`,
    "",
    "| | items | present | missing | out | open | blind hit rate |",
    "|---|---:|---:|---:|---:|---:|---:|",
  ];
  for (const s of ["graded", "wikipedia", "competitions", "auditions"]) {
    const xs = out.filter((x) => x.source === s);
    lines.push(row(`**${s}**`, xs));
    for (const c of [...new Set(xs.map((x) => x.category))].sort()) lines.push(row(`${s}: ${c}`, xs.filter((x) => x.category === c)));
  }
  writeFileSync(join(ROOT, "data/cello/reference/COVERAGE.md"), lines.join("\n") + "\n");
  console.log(lines.slice(4).join("\n"));
} else {
  console.error("usage: coverage.ts match [chunks] | report");
  process.exit(1);
}
void existsSync;
