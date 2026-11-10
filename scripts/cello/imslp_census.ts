/**
 * Cello census, step 2 (docs/cello-plan.md, phases 1 and 3): turn the IMSLP category harvest into counts and a candidate list.
 *
 * Reads   data/cache/cello-imslp/pages.jsonl, data/cello/census/harvest.json   (scripts/cello/imslp_harvest.py)
 *         data/cache/imslp-chamber/signals/*.json    whole-site floor signals, harvested for the chamber census
 *         data/cache/imslp-all/resolve.json, data/chamber/imslp-composers.json   IMSLP composer names → house spelling
 *         data/chamber/excluded-composers.json, data/chamber/composers.json, data/chamber/works.json, data/build/catalogue.json
 * Writes  data/cello/census/census.json        every count below, machine-readable
 *         data/cello/census/CENSUS.md          the same for reading
 *         data/cello/census/candidates.jsonl   one line per IMSLP page with an original cello scoring (the curators' input)
 *         data/cello/census/arrangements.jsonl one line per page that has only an arrangement for cello (leads, not candidates)
 *
 *   npx tsx scripts/cello/imslp_census.ts
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ChamberComposer, ChamberWork } from "../../lib/chamber/types";
import type { Catalogue, EraKey } from "../../lib/types";

const ROOT = join(__dirname, "..", "..");
const CACHE = join(ROOT, "data/cache/cello-imslp");
const OUT = join(ROOT, "data/cello/census");
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const jsonl = <T>(p: string): T[] =>
  existsSync(p) ? readFileSync(p, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as T) : [];

interface Row {
  title: string;
  pageid: number | null;
  info: Record<string, string>;
  nfiles: number;
  arrs: { heading: string; arrangers: string[]; nfiles: number }[];
  cats: string[];
}

// ---------- the harvested categories ----------
export const GROUPS = [
  { key: "solo", label: "Unaccompanied" },
  { key: "piano", label: "With piano" },
  { key: "orchestra", label: "With orchestra or strings" },
  { key: "continuo", label: "With continuo or harpsichord" },
  { key: "organ-harp-guitar", label: "With organ, harmonium, harp or guitar" },
  { key: "two-cellos", label: "Two cellos" },
  { key: "string-duo", label: "With violin, viola or double bass" },
  { key: "several-soloists", label: "Double and triple concertos" },
] as const;
type GroupKey = (typeof GROUPS)[number]["key"];
const harvest: { categories: { group: GroupKey; name: string; arr: boolean; pages: number | null }[] } = read("data/cello/census/harvest.json");
const groupOf = new Map(harvest.categories.map((c) => [c.name, c]));

// ---------- signals ----------
const signal = (name: string) => {
  const f = join(ROOT, "data/cache/imslp-chamber/signals", `${name}.json`);
  return new Set<string>(existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : []);
};
const RECORDED = signal("pages-with-commercial-recordings");
const FIRST_ED = signal("pages-with-first-editions");
const HOFMEISTER = signal("pages-with-references-to-hofmeister-s-monatsbericht");
const AUDIO = signal("recordings");

// ---------- composers and eras ----------
const violin = (read("data/build/catalogue.json") as Catalogue).pieces;
const chamberWorks: ChamberWork[] = read("data/chamber/works.json");
const chamberComposers: Record<string, ChamberComposer> = read("data/chamber/composers.json");
const resolve: Record<string, { category?: string }> = read("data/cache/imslp-all/resolve.json");
const imslpToCatalogue = new Map<string, string>();
for (const [name, v] of Object.entries(resolve)) if (v.category) imslpToCatalogue.set(v.category, name);
const aliases: Record<string, string> = read("data/chamber/imslp-composers.json");
const celloAliases: Record<string, string> = read("data/cello/imslp-composers.json");
for (const [imslp, name] of [...Object.entries(aliases), ...Object.entries(celloAliases)]) if (imslp !== "_about") imslpToCatalogue.set(imslp, name);
const excluded: Record<string, string> = read("data/chamber/excluded-composers.json");
const composerEra = new Map<string, EraKey>();
{
  const tally = new Map<string, Map<EraKey, number>>();
  for (const p of violin) {
    const m = tally.get(p.composer) ?? new Map();
    m.set(p.era, (m.get(p.era) ?? 0) + 1);
    tally.set(p.composer, m);
  }
  for (const [c, m] of tally) composerEra.set(c, [...m].sort((a, b) => b[1] - a[1])[0][0]);
  for (const [c, v] of Object.entries(chamberComposers)) if (!composerEra.has(c)) composerEra.set(c, v.era);
}
const violinPages = new Map(violin.filter((p) => p.imslpPage).map((p) => [p.imslpPage!, p.id]));
const chamberPages = new Map(chamberWorks.filter((w) => w.imslpPage).map((w) => [w.imslpPage!, w.id]));

const composerOf = (title: string) => {
  const raw = title.match(/\(([^()]+)\)\s*$/)?.[1].trim() ?? "";
  return imslpToCatalogue.get(raw) ?? raw;
};
const yearOf = (info: Record<string, string>) => {
  for (const f of ["Year/Date of Composition", "Year of First Publication"]) {
    const m = info[f]?.match(/1[0-9]{3}|20[0-2][0-9]/);
    if (m) return Number(m[0]);
  }
  return null;
};
type EraBucket = EraKey | "early-music" | "unknown";
const ERA_ORDER: EraBucket[] = ["early-music", "baroque", "classical", "early-romantic", "late-romantic", "20th-century", "contemporary", "unknown"];
function eraOf(composer: string, info: Record<string, string>, year: number | null, upload: boolean): EraBucket {
  const known = composerEra.get(composer);
  if (known) return known;
  if (upload) return year != null && year < 1975 ? "20th-century" : "contemporary";
  const style = info["Piece Style"] ?? "";
  if (/Medieval|Renaissance/.test(style)) return "early-music";
  if (/Baroque/.test(style)) return "baroque";
  if (/Classical/.test(style)) return "classical";
  if (/Romantic/.test(style)) return year != null && year < 1850 ? "early-romantic" : "late-romantic";
  if (/Early 20th/.test(style)) return "20th-century";
  if (/Modern/.test(style)) return year != null && year >= 1975 ? "contemporary" : "20th-century";
  return "unknown";
}
const minutesOf = (d: string | undefined) => {
  if (!d) return null;
  let m = 0;
  const h = d.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h\b)/i);
  if (h) m += Number(h[1]) * 60;
  const r = d.match(/(\d+)\s*[-–]\s*(\d+)\s*(?:min|')/i) ?? d.match(/(\d+)\s*(?:min|')/i);
  if (r) m += r[2] ? (Number(r[1]) + Number(r[2])) / 2 : Number(r[1]);
  return m ? Math.round(m) : null;
};

// ---------- sets, studies and flags ----------
const MULTI = /^(\d+)\s+(?:\w+\s+){0,3}(sonatas?|sonates|sonaten|sonate|concert[io]s?|concertinos?|suites?|duos?|duets?|duetti|duette|divertiment[io]s?|partitas?|ricercar[ei]?)\b/i;
/** how many catalogue works one page holds: "6 Cello Sonatas, Op.5" → 6; a set of pieces or studies stays one */
const worksIn = (title: string) => {
  const m = title.replace(/\s*\([^()]*\)\s*$/, "").match(MULTI);
  return m ? Number(m[1]) : 1;
};
const STUDY = /\b(études?|etudes?|etüden|studi(?:es|en|o|i)?|capric(?:es?|ci|cio|en)|exerci[sc]es?|übungen|esercizi|method|méthode|metodo|schule|school|tutor|scales?|tonleiter|daily|technique|technical)\b/i;
const STUDY_CAT = /^(Studies|Methods|Exercises|Scales|Pedagogical)$/i;
/** the number a set of studies carries in its title: "40 Études, Op.73" → 40 */
const studiesIn = (title: string) => Number(title.match(/^(\d+)\s/)?.[1] ?? 0);
const EASY = /\b(easy|leichte?[nr]?|faciles?|progressive|instructive|for (?:beginners|students|young players|children)|commen[cç]ants|anf[äa]nger|kinder|jugend|first position|erste lage|première position|elementary|élémentaire)\b/i;
const FRAGMENT = /fragment|incomplete|unfinished|sketch/i;
const GENRE_NOISE =
  /^(Works not in public domain|Sibley Mirroring Project|Manuscripts|Recordings|WIMA files|Merton Parts|Work pages with links to recordings|Submission Project|Unknown (arrangement )?tag|NoAutoTag|Works with Braille scores|Gardner Museum Recordings|WorkPD-USonly|Work-PD-US-notrenewed|Anonymous|Collections|Pending)$|^(Manuscripts from|Composers' holographs|Recordings published|Works from the)|Collection$| language$/;

// ---------- classify ----------
interface Candidate {
  title: string;
  composer: string;
  era: EraBucket;
  groups: GroupKey[]; // the in-scope original scorings the page sits in
  arrGroups: GroupKey[]; // … and its arrangement scorings
  alsoFor: string[]; // other original scorings on the page ("violin, piano": often "for violin or cello")
  workTitle: string;
  opus: string;
  key: string;
  year: number | null;
  firstPublished: string;
  instrumentation: string;
  minutes: number | null;
  works: number;
  setsDupe: boolean;
  studies: number; // > 0: a set of studies, with the number its title carries (0 when it carries none: then 1)
  technical: boolean;
  nfiles: number;
  recorded: boolean;
  firstEdition: boolean;
  hofmeister: boolean;
  audio: boolean;
  published: boolean;
  manuscriptOnly: boolean;
  upload: boolean;
  linked: boolean;
  easy: boolean;
  fragment: boolean;
  collection: boolean;
  violinId?: number;
  chamberId?: number;
  arrs: { heading: string; arrangers: string[]; nfiles: number }[]; // the arrangement headings that name the cello
  cats: string[];
}
const rows = new Map<string, Row>();
for (const r of jsonl<Row>(join(CACHE, "pages.jsonl"))) rows.set(r.title, r);

const candidates: Candidate[] = [];
const arrangements: Candidate[] = [];
const excludedPages: { title: string; composer: string }[] = [];
for (const row of rows.values()) {
  const { title, info, cats } = row;
  const mine = cats.map((c) => groupOf.get(c)).filter((c): c is NonNullable<typeof c> => !!c);
  if (!mine.length) continue;
  const composer = composerOf(title);
  if (excluded[composer]) {
    excludedPages.push({ title, composer });
    continue;
  }
  const order = (g: GroupKey) => GROUPS.findIndex((x) => x.key === g);
  const uniq = (gs: GroupKey[]) => [...new Set(gs)].sort((a, b) => order(a) - order(b));
  const groups = uniq(mine.filter((c) => !c.arr).map((c) => c.group));
  const arrGroups = uniq(mine.filter((c) => c.arr).map((c) => c.group));
  const year = yearOf(info);
  const upload = cats.includes("Works not in public domain");
  const technical = STUDY.test(`${title} ${info["Alternative Title"] ?? ""}`) || cats.some((c) => STUDY_CAT.test(c));
  const c: Candidate = {
    title,
    composer,
    era: eraOf(composer, info, year, upload),
    groups,
    arrGroups,
    alsoFor: cats
      .filter((x) => /^For (?!\d+ players?\b)/.test(x) && !/with soloists|with continuo$/.test(x) && !x.endsWith("(arr)") && !groupOf.has(x))
      .map((x) => x.slice(4)),
    workTitle: info["Work Title"] ?? "",
    opus: info["Opus/Catalogue Number"] ?? "",
    key: info.Key ?? "",
    year,
    firstPublished: info["Year of First Publication"] ?? "",
    instrumentation: info.Instrumentation ?? "",
    minutes: minutesOf(info["Average Duration"]),
    works: worksIn(title),
    setsDupe: false,
    studies: technical ? studiesIn(title) || 1 : 0,
    technical,
    nfiles: row.nfiles ?? 0,
    recorded: RECORDED.has(title),
    firstEdition: FIRST_ED.has(title),
    hofmeister: HOFMEISTER.has(title),
    audio: AUDIO.has(title),
    published: !!info["Year of First Publication"] || FIRST_ED.has(title) || HOFMEISTER.has(title),
    manuscriptOnly: !info["Year of First Publication"] && !FIRST_ED.has(title) && !HOFMEISTER.has(title) && cats.includes("Manuscripts"),
    upload,
    linked: cats.includes("Work pages with links to recordings"),
    easy: EASY.test(`${title} ${info["Alternative Title"] ?? ""}`) || cats.some((x) => /^For (beginners|students)$/i.test(x)),
    fragment: FRAGMENT.test(`${title} ${info["Number of Movements/Sections"] ?? ""}`) || cats.includes("Incomplete works"),
    collection: cats.some((x) => /\/(Collections|Collected Works)$/.test(x)) || worksIn(title) > 1,
    violinId: violinPages.get(title),
    chamberId: chamberPages.get(title),
    arrs: (row.arrs ?? []).filter((a) => /cello|violoncell/i.test(a.heading)),
    cats: cats.filter(
      (x) =>
        !/^For |^Scores|^[A-G](-flat|-sharp)? (major|minor)$|style$|^(Baroque|Classical|Romantic|Early 20th century|Modern|Medieval|Renaissance)$|\//.test(x) &&
        !x.includes(",") &&
        !GENRE_NOISE.test(x),
    ),
  };
  (groups.length ? candidates : arrangements).push(c);
}

// a page for a whole opus ("6 Sonatas, Op.5") adds only the works that have no page of their own
{
  const opusNumbers = (c: Candidate) => [...new Set([...`${c.title} ${c.opus}`.matchAll(/\bOp(?:us)?\.?\s*(\d+)/gi)].map((m) => m[1]))];
  const singles = new Map<string, number>();
  for (const c of candidates.filter((c) => !c.collection))
    for (const o of opusNumbers(c)) singles.set(`${c.composer}|${o}`, (singles.get(`${c.composer}|${o}`) ?? 0) + 1);
  for (const c of candidates.filter((c) => c.collection && c.works > 1)) {
    const own = opusNumbers(c).reduce((n, o) => n + (singles.get(`${c.composer}|${o}`) ?? 0), 0);
    if (own) {
      c.setsDupe = true;
      c.works = Math.max(0, c.works - own);
    }
  }
}

// ---------- counts ----------
const W = (c: Candidate) => c.works;
const sum = (xs: Candidate[]) => xs.reduce((s, c) => s + c.works, 0);
const tally = <T>(xs: T[], key: (x: T) => string, weight: (x: T) => number = () => 1) => {
  const out: Record<string, number> = {};
  for (const x of xs) out[key(x)] = (out[key(x)] ?? 0) + weight(x);
  return out;
};
const floorTier = (c: Candidate) =>
  c.recorded
    ? "A recorded (IMSLP links a commercial recording)"
    : c.upload
      ? "C not public domain (recent uploads), no recording found"
      : c.published
        ? "B published, no recording found"
        : c.manuscriptOnly
          ? "D manuscript only"
          : "E no publication data";
const primary = (c: Candidate) => c.groups[0];
const repertoire = candidates.filter((c) => !c.technical);
const technical = candidates.filter((c) => c.technical);
const byGroup = GROUPS.map((g) => {
  const cs = repertoire.filter((c) => primary(c) === g.key);
  const ts = technical.filter((c) => primary(c) === g.key);
  const arr = arrangements.filter((c) => c.arrGroups[0] === g.key);
  return {
    group: g.key,
    label: g.label,
    pages: cs.length,
    works: sum(cs),
    recorded: sum(cs.filter((c) => c.recorded)),
    technicalPages: ts.length,
    arrangementPages: arr.length,
    arrangementsRecorded: arr.filter((c) => c.recorded).length,
  };
});
const byComposer = new Map<string, Candidate[]>();
for (const c of candidates) byComposer.set(c.composer, [...(byComposer.get(c.composer) ?? []), c]);
const composerRows = [...byComposer]
  .map(([composer, cs]) => ({
    composer,
    pages: cs.length,
    works: sum(cs),
    recorded: sum(cs.filter((c) => c.recorded)),
    technical: cs.filter((c) => c.technical).length,
    inCatalogue: composerEra.has(composer),
    era: cs[0].era,
  }))
  .sort((a, b) => b.works - a.works || a.composer.localeCompare(b.composer));

// the chamber census measured, on 120 pages checked against recording catalogues, what share of each tier is recorded;
// until the cello curation pilot gives its own rates these stand in (docs/cello-plan.md, phase 3)
const chamberCensus = existsSync(join(ROOT, "data/chamber/census/census.json")) ? read("data/chamber/census/census.json") : null;
const chamberRates: Record<string, number> = {};
for (const r of (chamberCensus?.floor?.sample ?? []) as { tier: string; passRate: number }[]) chamberRates[r.tier[0]] = r.passRate;
const tiers = tally(repertoire, floorTier, W);
const estimate = Object.keys(chamberRates).length
  ? Math.round(Object.entries(tiers).reduce((s, [t, n]) => s + n * (chamberRates[t[0]] ?? 0), 0))
  : null;

const census = {
  generated: new Date().toISOString().slice(0, 10),
  pagesHarvested: rows.size,
  originalPages: candidates.length,
  originalWorks: sum(candidates),
  repertoirePages: repertoire.length,
  repertoireWorks: sum(repertoire),
  technicalPages: technical.length,
  arrangementOnlyPages: arrangements.length,
  excludedComposerPages: excludedPages.length,
  composers: byComposer.size,
  alreadyInViolin: candidates.filter((c) => c.violinId).length,
  alreadyInChamber: candidates.filter((c) => c.chamberId).length,
  byGroup,
  byEra: Object.fromEntries(ERA_ORDER.map((e) => [e, sum(repertoire.filter((c) => c.era === e))])),
  floorTiers: tiers,
  chamberTierRates: chamberRates,
  estimateAtChamberRates: estimate,
  flags: {
    easy: candidates.filter((c) => c.easy).length,
    fragment: candidates.filter((c) => c.fragment).length,
    collection: candidates.filter((c) => c.collection).length,
    alsoForAnotherInstrument: candidates.filter((c) => c.alsoFor.length).length,
  },
  arrangements: {
    pages: arrangements.length,
    recorded: arrangements.filter((c) => c.recorded).length,
    withNamedArranger: arrangements.filter((c) => c.arrs.some((a) => a.arrangers.length)).length,
  },
  topComposers: composerRows.slice(0, 60),
};

// ---------- write ----------
const compact = (c: Candidate) => {
  const signals = [
    c.recorded && "recorded", c.firstEdition && "first-edition", c.hofmeister && "hofmeister", c.audio && "audio",
    c.linked && "recording-link", c.published && "published", c.manuscriptOnly && "manuscript-only", c.upload && "not-public-domain",
  ].filter(Boolean);
  const flags = [
    c.technical && "technical", c.easy && "easy?", c.fragment && "fragment?", c.collection && "collection", c.setsDupe && "set-also-on-own-pages",
  ].filter(Boolean);
  return {
    title: c.title, composer: c.composer, era: c.era, groups: c.groups, arrGroups: c.arrGroups, alsoFor: c.alsoFor,
    workTitle: c.workTitle, opus: c.opus, key: c.key, year: c.year, firstPublished: c.firstPublished,
    instrumentation: c.instrumentation, minutes: c.minutes, works: c.works, studies: c.studies, nfiles: c.nfiles,
    signals, flags, genre: c.cats, violinId: c.violinId, chamberId: c.chamberId, arrs: c.arrs.length ? c.arrs : undefined,
  };
};
const sorted = (xs: Candidate[]) => [...xs].sort((a, b) => a.composer.localeCompare(b.composer) || a.title.localeCompare(b.title));
writeFileSync(join(OUT, "candidates.jsonl"), sorted(candidates).map((c) => JSON.stringify(compact(c))).join("\n") + "\n");
writeFileSync(join(OUT, "arrangements.jsonl"), sorted(arrangements).map((c) => JSON.stringify(compact(c))).join("\n") + "\n");
writeFileSync(join(OUT, "census.json"), JSON.stringify(census, null, 1) + "\n");

const n = (x: number) => x.toLocaleString("en");
const md: string[] = [];
md.push(`# Cello census (IMSLP)

Generated ${census.generated} by \`npx tsx scripts/cello/imslp_census.ts\` from the harvest of \`python3 scripts/cello/imslp_harvest.py\` (cache in \`data/cache/cello-imslp/\`, not in git). Phases 1 and 3 of \`docs/cello-plan.md\`.

## Method
- **Harvest by scoring category**: every page in the ${harvest.categories.filter((c) => c.pages).length} cello scoring categories that hold pages (\`harvest.json\`), originals and arrangements ("(arr)") kept apart. A page with an original cello scoring is a **candidate**; a page that only has an arrangement for cello is a **lead** (\`arrangements.jsonl\`), admitted one by one under decision 2's evidence rule.
- **Works, not pages.** A page for a whole opus ("6 Sonatas, Op.5") counts as the works it holds, less those that have pages of their own. A set of studies is one page here; decision 5 decides later which sets get a row per study.
- **Floor evidence** comes from IMSLP's own categories: "Pages with commercial recordings" (mostly Naxos Music Library matches), first editions, Hofmeister's Monatsbericht, audio on the page, and "Works not in public domain" (recent uploads, mostly by living composers).
- Ensembles of three or more cellos are not harvested again: the same-instrument expansion of October 2026 covered them, and phase 7 cross-lists its 66 cello ensembles.

## Headline
|  | pages | works |
|---|---:|---:|
| Pages harvested | ${n(census.pagesHarvested)} | – |
| … with an original cello scoring (candidates) | ${n(census.originalPages)} | ${n(census.originalWorks)} |
| …… repertoire | ${n(census.repertoirePages)} | ${n(census.repertoireWorks)} |
| …… studies, methods and exercises | ${n(census.technicalPages)} | – |
| … arrangement only (leads) | ${n(census.arrangementOnlyPages)} | – |
| … by composers excluded from the site | ${n(census.excludedComposerPages)} | – |
| Candidates already in the violin catalogue | ${n(census.alreadyInViolin)} | – |
| Candidates already in the chamber section | ${n(census.alreadyInChamber)} | – |

${n(census.composers)} composers. ${
  estimate != null
    ? `At the chamber census's measured pass rates per evidence tier, about **${n(estimate)} repertoire works** would pass the floor; the cello curation pilot replaces this with its own rates.`
    : "No tier pass rates were found in the chamber census; the curation pilot gives the first estimate of what passes the floor."
}

## By setting
| setting | repertoire pages | works | IMSLP links a recording | study pages | arrangement-only pages | of them recorded |
|---|---:|---:|---:|---:|---:|---:|
${byGroup.map((g) => `| ${g.label} | ${n(g.pages)} | ${n(g.works)} | ${n(g.recorded)} | ${n(g.technicalPages)} | ${n(g.arrangementPages)} | ${n(g.arrangementsRecorded)} |`).join("\n")}

A page in several settings is counted under the first in this order.

## By era (repertoire works)
| era | works |
|---|---:|
${ERA_ORDER.map((e) => `| ${e} | ${n(census.byEra[e])} |`).join("\n")}

## Floor evidence (repertoire works)
| tier | works |${Object.keys(chamberRates).length ? " chamber's pass rate |" : ""}
|---|---:|${Object.keys(chamberRates).length ? "---:|" : ""}
${Object.entries(tiers).sort().map(([t, x]) => `| ${t} | ${n(x)} |${Object.keys(chamberRates).length ? ` ${Math.round((chamberRates[t[0]] ?? 0) * 100)}% |` : ""}`).join("\n")}

## Flags
- ${n(census.flags.easy)} candidate pages look pedagogical or easy by their title (checked against the floor in curation).
- ${n(census.flags.fragment)} look like fragments; ${n(census.flags.collection)} are collections or multi-work pages.
- ${n(census.flags.alsoForAnotherInstrument)} carry another original scoring as well ("for violin or cello"): possible duplicates of violin entries.
- Arrangement leads: ${n(census.arrangements.pages)} pages, ${n(census.arrangements.recorded)} with a linked commercial recording, ${n(census.arrangements.withNamedArranger)} with a named arranger on a cello heading.

## The composers with most candidates
| composer | works | pages | recorded | study pages | in the catalogue |
|---|---:|---:|---:|---:|---|
${composerRows.slice(0, 40).map((c) => `| ${c.composer} | ${n(c.works)} | ${n(c.pages)} | ${n(c.recorded)} | ${n(c.technical)} | ${c.inCatalogue ? "yes" : ""} |`).join("\n")}
`);
writeFileSync(join(OUT, "CENSUS.md"), md.join("\n"));
console.log(`${census.originalPages} candidate pages (${census.originalWorks} works; ${census.technicalPages} study pages), ${census.arrangementOnlyPages} arrangement leads, ${census.composers} composers; estimate ${estimate ?? "–"}`);
