/**
 * Phase 6 (docs/cello-plan.md): the tiered fact-check of the catalogue, after scripts/chamber/verify_prep.ts.
 *
 *   tier 1  works whose IMSLP page disagrees with them: catalogue number, key, year or duration, read from the census
 *           harvest of that page (data/cello/census/candidates.jsonl; no network), and works the importer or the
 *           grading flagged (same catalogue number twice, a syllabus level far from the graders')
 *   tier 2  works at medium or low confidence, with only one source, or with no IMSLP page
 *   tier 3  a random sample of SAMPLE of the rest, to measure their error rate
 * Benchmarks (fact-checked in phase 1) are left out.
 *
 *   npx tsx scripts/cello/verify_prep.ts            cut the chunks (never reshuffles a chunk that exists)
 *   npx tsx scripts/cello/verify_prep.ts --count    only print the counts
 * Writes data/cello/verify/to-check/<chunk>.json (CHUNK works each, a composer's works together) and
 * data/cello/verify/imslp-crosscheck.json. Agents follow data/cello/verify/BRIEF.md and write
 * data/cello/verify/checked/<chunk>.json; scripts/cello/import.ts applies them on every run.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { SoloWork } from "../../lib/solo/types";

const ROOT = join(__dirname, "..", "..");
const read = <T>(p: string): T => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const CHUNK = 50;
const SAMPLE = 150;
const countOnly = process.argv.includes("--count");

const works = read<SoloWork[]>("data/cello/works.json");
type Source = { slice: string; confidence?: string; sources?: string[]; floor?: unknown; gap?: boolean; grading?: { flag?: string } };
const sources = read<Record<string, Source>>("data/cello/sources.json");

// ---------- tier 1: the IMSLP page against the entry ----------
interface Page {
  title: string;
  opus: string;
  key: string;
  year: number | null;
  minutes: number | null;
  works: number;
  studies: number;
  flags: string[];
}
const pages = new Map<string, Page>();
for (const line of readFileSync(join(ROOT, "data/cello/census/candidates.jsonl"), "utf8").split("\n"))
  if (line.trim()) {
    const p = JSON.parse(line) as Page;
    pages.set(p.title, p);
  }
const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase();
const CAT = /\b(op|opus|k|kv|d|hob|rv|twv|hwv|bwv|g|b|wq|h|fwv|sz|woo|wk|wd)\.?\s*((?:[ivxlc]+[:.]\s*)?[a-z]?\d+[a-z]?)/gi;
const cats = (s: string) => {
  const out = new Map<string, Set<string>>();
  for (const m of fold(s).matchAll(CAT)) {
    const pre = m[1].replace(/^opus$/, "op").replace(/^kv$/, "k");
    const num = m[2].replace(/\s/g, "").replace(/\./g, ":");
    if (!out.has(pre)) out.set(pre, new Set());
    out.get(pre)!.add(num);
  }
  return out;
};
const keyOf = (title: string) => {
  const m = fold(title).match(/\bin ([a-g])(-flat|-sharp)? (major|minor)\b/);
  return m ? `${m[1]}${m[2] ?? ""} ${m[3]}` : null;
};
// IMSLP writes "D", "g", "Bb", "f#", sometimes "E major"
const imslpKey = (k: string) => {
  const long = fold(k).match(/^([a-g])(?:[- ]?(flat|sharp))? (major|minor)$/);
  if (long) return `${long[1]}${long[2] ? `-${long[2]}` : ""} ${long[3]}`;
  const m = k.trim().match(/^([A-Ga-g])(b|#)?$/);
  if (!m) return null;
  return `${m[1].toLowerCase()}${m[2] === "b" ? "-flat" : m[2] === "#" ? "-sharp" : ""} ${m[1] === m[1].toUpperCase() ? "major" : "minor"}`;
};
// the census joined duration ranges into one number ("3035" for 30–35 minutes)
const minutesRange = (m: number | null): [number, number] => {
  if (!m) return [0, 0];
  const s = String(m);
  if (m > 150 && s.length === 4) return [Number(s.slice(0, 2)), Number(s.slice(2))];
  if (m > 150 && s.length === 3) return [Number(s.slice(0, 1)), Number(s.slice(1))];
  return [m, m];
};
type Flag = { field: string; ours: unknown; imslp: unknown };
const cross: Record<number, { title: string; imslpPage: string; flags: Flag[] }> = {};
let compared = 0;
for (const w of works) {
  if (!w.imslpPage) continue;
  const p = pages.get(w.imslpPage);
  if (!p) continue;
  compared++;
  const collection = p.flags.includes("collection") || p.works > 1 || p.studies > 1;
  const flags: Flag[] = [];
  const ours = cats(w.title);
  const theirs = cats(`${p.opus} ${p.title}`);
  for (const [pre, nums] of ours) {
    const t = theirs.get(pre);
    if (!t || !t.size) continue;
    const ok = [...nums].some((n) => [...t].some((x) => x === n || x.startsWith(`${n}:`) || n.startsWith(`${x}:`)));
    if (!ok && !/[-–]/.test(p.opus)) flags.push({ field: `catalogue ${pre}`, ours: [...nums].join(", "), imslp: p.opus || p.title });
  }
  if (!collection) {
    const k1 = keyOf(w.title);
    const k2 = imslpKey(p.key);
    if (k1 && k2 && k1 !== k2) flags.push({ field: "key", ours: k1, imslp: p.key });
    const [lo, hi] = minutesRange(p.minutes);
    if (w.minutes && lo && (w.minutes < lo - Math.max(3, 0.25 * lo) || w.minutes > hi + Math.max(3, 0.25 * hi))) flags.push({ field: "minutes", ours: w.minutes, imslp: lo === hi ? lo : `${lo}–${hi}` });
    const y = Number(w.year.match(/\d{4}/)?.[0] ?? NaN);
    if (p.year && y && Math.abs(y - p.year) > 3 && !w.year.includes(String(p.year))) flags.push({ field: "year", ours: w.year, imslp: p.year });
  }
  if (flags.length) cross[w.id] = { title: w.title, imslpPage: w.imslpPage, flags };
}
// the importer's and the grading's own flags
const extra = new Map<number, string>();
{
  const seen = new Map<string, SoloWork>();
  for (const w of works) {
    const n = w.title.match(/\b(Op\.|BWV|RV|G\.|Hob\.|WoO)\s?[\w:.]*\d+[a-z]?(, No\. \d+| No\. \d+)?/)?.[0];
    if (!n || w.set) continue;
    const k = `${w.composer}|${n}`;
    const o = seen.get(k);
    if (o && !o.set) {
      extra.set(w.id, `same catalogue number as ${o.id} "${o.title}": one of the two numbers is wrong, or they are one work`);
      extra.set(o.id, `same catalogue number as ${w.id} "${w.title}": one of the two numbers is wrong, or they are one work`);
    } else seen.set(k, w);
  }
  for (const w of works) {
    const f = sources[w.id]?.grading?.flag;
    if (f) extra.set(w.id, `${extra.has(w.id) ? extra.get(w.id) + "; " : ""}exam syllabus and graders disagree (${f}): check that the syllabus entry "${w.exams ?? ""}" really is this work and not an excerpt, an easier arrangement or another work of the same name`);
  }
}

// ---------- the tiers ----------
let seed = 20261111;
const rand = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const tier = (w: SoloWork) => {
  const s = sources[w.id] ?? { slice: "" };
  if (cross[w.id] || extra.has(w.id)) return 1;
  if (s.confidence !== "high" || (s.sources ?? []).length < 2 || !w.imslpPage) return 2;
  return 3;
};
const pool = works.filter((w) => !w.benchmark);
const t1 = pool.filter((w) => tier(w) === 1);
const t2 = pool.filter((w) => tier(w) === 2);
const rest = pool.filter((w) => tier(w) === 3);
const dir = join(ROOT, "data/cello/verify/to-check");
mkdirSync(dir, { recursive: true });
mkdirSync(join(ROOT, "data/cello/verify/checked"), { recursive: true });
// works already in a chunk stay where they are; the tier-3 sample is drawn once and kept
const had = new Map<number, string>();
const files = readdirSync(dir).filter((f) => /^v\d+\.json$/.test(f)).sort();
for (const f of files) for (const it of (JSON.parse(readFileSync(join(dir, f), "utf8")) as { items: { id: number }[] }).items) had.set(it.id, f);
const sampled = files.length ? [] : rest.map((w) => ({ w, r: rand() })).sort((a, b) => a.r - b.r).slice(0, SAMPLE).map((x) => x.w);
const t3ids = new Set(sampled.map((w) => w.id));
const todo = [...t1, ...t2, ...sampled].filter((w) => !had.has(w.id)).sort((x, y) => x.composer.localeCompare(y.composer) || x.id - y.id);
console.log(`${compared} works compared with their IMSLP page; tier 1: ${t1.length} (${Object.keys(cross).length} IMSLP mismatches, ${extra.size} flagged), tier 2: ${t2.length}, tier 3: ${files.length ? "sample already drawn" : `${sampled.length} of ${rest.length}`}`);
console.log(`${had.size} works already in ${files.length} chunks; ${todo.length} to cut into ${Math.ceil(todo.length / CHUNK)} more`);
if (!countOnly) {
  writeFileSync(join(ROOT, "data/cello/verify/imslp-crosscheck.json"), JSON.stringify(cross, null, 1) + "\n");
  let n = files.length;
  for (let i = 0; i < todo.length; i += CHUNK) {
    const name = `v${String(++n).padStart(3, "0")}`;
    const items = todo.slice(i, i + CHUNK).map((w) => {
      // level, popularity and tags are not the checker's job
      const facts = Object.fromEntries(Object.entries(w).filter(([k]) => !["benchmark", "basis", "level", "mode", "pace", "character", "popularity", "exams", "examBoards"].includes(k)));
      const s = sources[w.id] ?? { slice: "" };
      return {
        ...facts,
        tier: cross[w.id] || extra.has(w.id) ? 1 : t3ids.has(w.id) ? 3 : 2,
        track: s.slice.startsWith("tech:") ? "technical" : /^x\d/.test(s.slice) ? "modern" : /^a\d/.test(s.slice) ? "transcription" : "curation",
        evidence: { confidence: s.confidence, sources: s.sources ?? [], floor: s.floor, gapCheck: s.gap },
        ...(cross[w.id] ? { imslpMismatch: cross[w.id].flags } : {}),
        ...(extra.has(w.id) ? { flag: extra.get(w.id) } : {}),
      };
    });
    writeFileSync(join(dir, `${name}.json`), JSON.stringify({ chunk: name, items }, null, 1) + "\n");
  }
}
