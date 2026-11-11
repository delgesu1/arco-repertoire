/**
 * Coverage audit, second measure (docs/cello-plan.md, phase 5): the catalogue against syllabuses of boards the
 * first reference list did not use (LCM, NZMEB, RIAM, MTB, Edexcel's difficulty list: data/cello/reference/sources/
 * second/*.json, collected after the first audit's additions). The first measure found the graded lists only 60%
 * covered and the misses were added; this says how complete the teaching repertoire is now, on lists nobody used
 * to fill it. Same matching and the same judges' brief as scripts/cello/coverage.ts (reference/coverage/BRIEF.md).
 *
 * Reads   data/cello/reference/sources/second/*.json, the catalogue files, reference/coverage2/out-<n>.json
 * Writes  data/cello/reference/coverage2/{match.json,in-<n>.json}, data/cello/reference/COVERAGE2.md
 *
 *   npx tsx scripts/cello/coverage2.ts match [chunks]
 *   npx tsx scripts/cello/coverage2.ts report
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const DIR = join(ROOT, "data/cello/reference/coverage2");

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
// one item per work a board names: the same line on two boards is one item with both grades
{
  const SECOND = join(ROOT, "data/cello/reference/sources/second");
  const seen = new Map<string, Item & { boards: Set<string>; grades: string[] }>();
  for (const f of readdirSync(SECOND).filter((x) => x.endsWith(".json")).sort()) {
    const d = JSON.parse(readFileSync(join(SECOND, f), "utf8")) as { access?: string; entries?: { composer: string; title: string; catalogue?: string | null; grade: string; arranger?: string | null; kind?: string; scoring?: string | null; movement?: string | null; edition?: string | null }[] };
    const board = f.replace(/\.json$/, "");
    (d.entries ?? []).forEach((e, i) => {
      const title = e.catalogue && !String(e.title).includes(e.catalogue) ? `${e.title}, ${e.catalogue}` : String(e.title ?? "");
      const key = `${surname(e.composer ?? "")}|${[...words(title)].sort().join(" ")}|${catNo(title)}`;
      const had = seen.get(key);
      const label = `${e.grade}${e.movement ? ` (${e.movement})` : ""}${e.edition ? ` [${e.edition}]` : ""}`;
      if (had) {
        had.boards.add(board);
        had.grades.push(label);
      } else
        seen.set(key, {
          ref: `${board}:${i}`,
          source: "second",
          composer: e.composer ?? "",
          title,
          category: e.kind === "study" ? "study" : e.arranger ? "arrangement" : "original",
          boards: new Set([board]),
          grades: [label],
        });
    });
  }
  for (const it of seen.values()) items.push({ ref: it.ref, source: it.boards.size > 1 ? "two boards or more" : "one board", composer: it.composer, title: it.title, category: it.category, detail: `${[...it.boards].join(", ")}: ${it.grades.slice(0, 6).join(" · ")}` });
}

function match(it: Item): { id: number; how: string } | null {
  // syllabuses spell names their own way ("Rachmaninov", "Rakhmaninov", "Tsintdadze"): when the surname is unknown,
  // take the catalogue's surnames within two letters of it (long names only, so that Bach and Back stay apart)
  const sn = surname(it.composer);
  const dist = (a: string, b: string) => {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array<number>(b.length).fill(0)]);
    for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    return d[a.length][b.length];
  };
  const cands = bySurname.get(sn) ?? (sn.length >= 7 ? [...bySurname].filter(([k]) => Math.abs(k.length - sn.length) <= 2 && k[0] === sn[0] && dist(k, sn) <= 2).flatMap(([, v]) => v) : []);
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
  const f = join(ROOT, "data/cache/cello-coverage2", `${ref.replace(":", "-")}.json`);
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
  for (const s of ["two boards or more", "one board"]) {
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
  console.log(`${un.length} unmatched items in ${n - 1} chunks → data/cello/reference/coverage2/in-*.json`);
} else if (cmd === "report") {
  const out = read("data/cello/reference/coverage2/match.json") as (Item & { match: { id: number; how: string } | null })[];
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
    "# Coverage audit, second measure: syllabuses not used before (LCM, NZMEB, RIAM, MTB, Edexcel) against the cello catalogue",
    "",
    `Written by \`npx tsx scripts/cello/coverage.ts report\` on ${new Date().toISOString().slice(0, 10)} (phase 5 of \`docs/cello-plan.md\`). These lists were collected after the first audit's additions and used by nobody to fill the catalogue, so **the hit rate** (present ÷ in scope) says how complete the teaching repertoire is now. "Present" = matched by script or found by an agent under another name; "missing" = belongs in the section and was not there; "out" = out of scope or below the floor; "open" = not yet judged.`,
    "",
    "| | items | present | missing | out | open | blind hit rate |",
    "|---|---:|---:|---:|---:|---:|---:|",
  ];
  lines.push(row("**all**", out));
  for (const s of ["two boards or more", "one board"]) {
    const xs = out.filter((x) => x.source === s);
    lines.push(row(`**${s}**`, xs));
    for (const c of [...new Set(xs.map((x) => x.category))].sort()) lines.push(row(`${s}: ${c}`, xs.filter((x) => x.category === c)));
  }
  writeFileSync(join(ROOT, "data/cello/reference/COVERAGE2.md"), lines.join("\n") + "\n");
  console.log(lines.slice(4).join("\n"));
} else {
  console.error("usage: coverage.ts match [chunks] | report");
  process.exit(1);
}
void existsSync;
