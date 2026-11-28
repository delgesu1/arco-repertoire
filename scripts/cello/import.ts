/**
 * The cello section's importer (docs/cello-plan.md, phases 3–4): the curation slices and the benchmarks become
 * data/cello/works.json. It rebuilds the works from the research outputs every time, but never an id: a work keeps the
 * id the registry gave it the first time it appeared, and a new work takes the next free one.
 *
 * Reads   data/cello/curation/out/*.json        the curators' slices (data/cello/curation/AGENT_BRIEF.md)
 *         data/cello/benchmarks/benchmarks.json  the benchmarks: their facts and levels win over a curator's
 *         data/cello/benchmarks/composers.json   new composers the fact-checkers described
 *         data/cello/id-registry.json            "Composer|Title" → id (kept; only ever added to)
 *         data/cello/cross-listed-extra.json  other sections' works research did not cross-list (scripts/cello/duos.ts crosslist)
 *         data/build/catalogue.json, data/chamber/works.json, data/chamber/composers.json
 * Writes  data/cello/works.json          the works the cello section owns (lib/solo/types.ts, SoloWork)
 *         data/cello/cross-listed.json   works another section owns that the cello list shows too
 *         data/cello/composers.json      composers the site did not have
 *         data/cello/sources.json        each work's evidence: slice, sources, floor, confidence, the curator's level
 *         data/cello/id-registry.json
 *         data/cello/import-report.json  what was merged, dropped or needs a decision
 *
 *   npx tsx scripts/cello/import.ts            then: npx tsx scripts/cello/check.ts && npx tsx scripts/build-cello.ts
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ChamberComposer, ChamberWork } from "../../lib/chamber/types";
import type { CrossListed, SoloComposer, SoloWork } from "../../lib/solo/types";
import type { Catalogue, SettingKey, TypeKey } from "../../lib/types";
import { placedWorks } from "./placements";

const ROOT = join(__dirname, "..", "..");
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const readIf = <T>(p: string, empty: T): T => (existsSync(join(ROOT, p)) ? read(p) : empty);
const write = (p: string, v: unknown) => writeFileSync(join(ROOT, p), JSON.stringify(v, null, 1) + "\n");

const TYPES: TypeKey[] = ["concerto", "sonata", "short", "showpiece", "concertpiece", "suite", "solo", "duet", "etude", "technique"];
const SETTINGS: SettingKey[] = ["solo", "piano", "orchestra", "continuo", "duo", "other"];
const PARTS = new Set([
  "cello", "violin", "viola", "double-bass", "viola-da-gamba", "viola-damore", "piano", "harpsichord", "organ", "harmonium", "celesta", "continuo",
  "flute", "recorder", "oboe", "english-horn", "clarinet", "bass-clarinet", "basset-horn", "bassoon", "saxophone", "horn", "trumpet", "trombone",
  "tuba", "harp", "guitar", "lute", "mandolin", "accordion", "percussion", "voice", "electronics", "orchestra", "string-orchestra", "ensemble",
]);

interface Curated {
  composer: string;
  title: string;
  aka?: string[];
  arranger?: string | null;
  type: string;
  settings: string[];
  instruments: Record<string, number>;
  alternatives?: Record<string, string[]>;
  optional?: Record<string, number>;
  set?: string | null;
  year?: string | number | null;
  minutes?: number | null;
  notes?: string;
  popularity?: string | null;
  level_guess?: number;
  level_basis?: string;
  duo_partner?: boolean | null;
  imslpPage?: string | null;
  benchmark_key?: string | null;
  violin_id?: number | null;
  chamber_id?: number | null;
  floor?: Record<string, string>;
  sources?: string[];
  confidence?: string;
  gap?: boolean;
  refs?: string[]; // coverage audit: the reference items this entry answers
}
interface Benchmark {
  key: string;
  composer: string;
  title: string;
  arranger?: string;
  type: TypeKey;
  settings: SettingKey[];
  instruments: Record<string, number>;
  alternatives?: Record<string, string[]>;
  year: string;
  minutes: number | null;
  set: string | null;
  notes: string;
  level: number;
  status: string;
  proposed: number;
  grades?: number[];
  syllabus?: number;
  syllabusBoards?: number;
  cellist?: { level: number; by: string; note?: string };
  mode?: "major" | "minor" | null;
  pace?: "slow" | "moderate" | "lively" | null;
  character?: string[];
}

const violin = (read("data/build/catalogue.json") as Catalogue).pieces;
const chamber: ChamberWork[] = read("data/chamber/works.json");
const chamberComposers: Record<string, ChamberComposer> = read("data/chamber/composers.json");
const benchmarks: Benchmark[] = readIf("data/cello/benchmarks/benchmarks.json", []);
// IMSLP pages found later for works the curators left without one (scripts/cello/imslp_links.py)
const imslpLinks = readIf<Record<string, { page: string }>>("data/cello/imslp-links.json", {});
// the owner approved the benchmarks as they stand (2026-11-28); a cellist's pick still sets the level where one exists
const ownerApproved = readIf<{ date?: string } | null>("data/cello/benchmarks/owner-approved.json", null) != null;
const registry: Record<string, number> = readIf("data/cello/id-registry.json", {});
const violinById = new Map(violin.map((p) => [p.id, p]));
const chamberById = new Map(chamber.map((w) => [w.id, w]));
const chamberByViolinId = new Map(chamber.filter((w) => w.violinId != null).map((w) => [w.violinId as number, w]));
const known = new Set([...violin.map((p) => p.composer), ...Object.keys(chamberComposers)]);

const fold = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const keyOf = (composer: string, title: string) => `${fold(composer)}|${fold(title)}`;
const report = {
  slices: 0,
  curated: 0,
  duplicatesAcrossSlices: [] as string[],
  benchmarksFromSlices: 0,
  benchmarksAdded: [] as string[],
  crossListed: [] as string[],
  crossListedUnknownId: [] as string[],
  dropped: [] as { title: string; why: string }[],
  repaired: [] as string[],
  composersWithoutMetadata: [] as string[],
  graded: 0,
  ungraded: 0,
  verify: { counts: {} as Record<string, number>, fields: {} as Record<string, number>, unreadable: [] as string[] },
  placed: 0,
};
interface Graded {
  level: number;
  votes: { researcher: number | null; a: number; b: number | null };
  graders?: number;
  syllabus?: { level: number; boards: number };
  flag?: string;
  pending?: boolean;
  mode: "major" | "minor" | null;
  pace: "slow" | "moderate" | "lively";
  character: string[];
}
const graded = readIf<Record<number, Graded>>("data/cello/grading/levels.json", {});
const aliases = readIf<Record<string, string>>("data/cello/composer-aliases.json", {});
const setsExtra = readIf<Record<string, string>>("data/cello/sets-extra.json", {});

// ---------- gather ----------
const byBenchmark = new Map(benchmarks.map((b) => [b.key, b]));
const benchmarkByName = new Map(benchmarks.map((b) => [keyOf(b.composer, b.title), b]));
/** "Op. 73 No. 1", "BWV 1007", "Hob. VIIb:1": the catalogue number and the number within it, as one key */
const catNo = (title: string) =>
  title.match(/\b(Op\.|BWV|K\.|Hob\.|RV|HWV|WoO|Wq\.|WD|D\.|TWV|Sz\.|M\.|S\.|G\.|H\.|B\.)\s?([\w:.-]*\d[\w:.-]*?)(?:,? No\. (\d+))?(?=[\s,)]|$)/)?.slice(1).filter(Boolean).join(" ") ?? null;
/** "in D major" → "in d major"; null for a title without a key */
const tonality = (title: string) => title.match(/\bin [A-G](?:-flat|-sharp)? (?:major|minor)\b/)?.[0].toLowerCase() ?? null;
const benchmarkByCat = new Map<string, Benchmark>();
for (const b of benchmarks) {
  const n = catNo(b.title);
  if (n) benchmarkByCat.set(`${fold(b.composer)}|${fold(b.title).split(" ")[0]}|${n}`, b);
  if (n && tonality(b.title)) benchmarkByCat.set(`${fold(b.composer)}|${tonality(b.title)}|${n}`, b);
}
interface Item {
  c: Curated;
  slice: string;
  b?: Benchmark;
}
const items = new Map<string, Item>();
const authors: Record<string, SoloComposer> = {};
// the curators' slices, then the modern track's (same format: data/cello/modern/AGENT_BRIEF.md)
const sliceFiles = ["data/cello/curation/out", "data/cello/modern/out", "data/cello/transcriptions/out", "data/cello/audit/out"].flatMap((d) => (existsSync(join(ROOT, d)) ? readdirSync(join(ROOT, d)).filter((x) => x.endsWith(".json")).sort().map((x) => join(ROOT, d, x)) : []));
for (const path of sliceFiles) {
  const f = path.split("/").pop()!;
  const d = JSON.parse(readFileSync(path, "utf8")) as { works: Curated[]; authors?: (SoloComposer & { name: string })[] };
  report.slices++;
  for (const a of d.authors ?? []) if (a.name && !known.has(a.name)) authors[a.name] = { dates: a.dates ?? "", nationality: a.nationality ?? "", gender: a.gender ?? "", era: a.era };
  for (const c of d.works ?? []) {
    report.curated++;
    // a curator's benchmark key is trusted only while the two titles start from the same number: benchmarks changed
    // after some slices ran (b062 became RV 46), and a stale key must not turn RV 47 into RV 46. A work whose slice
    // ran before its benchmark existed is found by name, then by composer, form and catalogue number
    const first = (t: string) => t.match(/\d+/)?.[0] ?? "";
    const keyed = c.benchmark_key ? byBenchmark.get(c.benchmark_key) : undefined;
    const b =
      (keyed && first(keyed.title) === first(c.title) ? keyed : undefined) ??
      benchmarkByName.get(keyOf(c.composer, c.title)) ??
      (catNo(c.title) ? benchmarkByCat.get(`${fold(c.composer)}|${fold(c.title).split(" ")[0]}|${catNo(c.title)}`) : undefined) ??
      // the same catalogue number and key under another form of the title ("Lied ohne Worte" / "Song without Words")
      (catNo(c.title) && tonality(c.title) ? benchmarkByCat.get(`${fold(c.composer)}|${tonality(c.title)}|${catNo(c.title)}`) : undefined);
    const k = b ? `benchmark:${b.key}` : keyOf(c.composer, c.title);
    const had = items.get(k);
    if (had) {
      // the same work from two slices: keep the better-evidenced one
      report.duplicatesAcrossSlices.push(`${c.composer}: ${c.title} (${had.slice}, ${f.replace(/\.json$/, "")})`);
      const rank = (x: Curated) => ({ high: 3, medium: 2, low: 1 })[x.confidence ?? "low"] ?? 0;
      if (rank(c) <= rank(had.c)) continue;
    }
    items.set(k, { c, slice: f.replace(/\.json$/, ""), b });
  }
}
// the technical track's groups (data/cello/technical/AGENT_BRIEF.md): the same flow, with the fields it names differently
// single entries left out by hand, with the reason (data/cello/exclude.json: "Composer|Title" → why)
const exclude: Record<string, string> = readIf("data/cello/exclude.json", {});
const techDir = join(ROOT, "data/cello/technical/out");
const trim: Record<string, string[]> = readIf("data/cello/technical/trim.json", {});
interface Tech extends Omit<Curated, "popularity" | "settings"> {
  well_known?: boolean;
  edition?: string;
  contents?: string;
}
for (const f of existsSync(techDir) ? readdirSync(techDir).filter((x) => x.endsWith(".json")).sort() : []) {
  const d = JSON.parse(readFileSync(join(techDir, f), "utf8")) as { works: Tech[]; authors?: (SoloComposer & { name: string })[] };
  report.slices++;
  for (const a of d.authors ?? []) if (a.name && !known.has(a.name) && a.era) authors[a.name] = { dates: a.dates ?? "", nationality: a.nationality ?? "", gender: a.gender ?? "", era: a.era };
  for (const t of d.works ?? []) {
    report.curated++;
    // an author cut down to the books in real studio use (data/cello/technical/trim.json)
    if (trim[t.composer] && !trim[t.composer].includes(t.title)) {
      report.dropped.push({ title: `${t.composer}: ${t.title}`, why: "trimmed (technical/trim.json)" });
      continue;
    }
    const b = (t.benchmark_key ? byBenchmark.get(t.benchmark_key) : undefined) ?? benchmarkByName.get(keyOf(t.composer, t.title));
    // a single study's title ("Étude No. 9 in E-flat major") is only unique with its set
    const k = b ? `benchmark:${b.key}` : keyOf(t.composer, `${t.title} ${t.set ?? ""}`);
    if (items.has(k)) {
      report.duplicatesAcrossSlices.push(`${t.composer}: ${t.title} (${items.get(k)!.slice}, tech:${f.replace(/\.json$/, "")})`);
      if (!b) continue;
    }
    const c: Curated = { ...t, settings: [], popularity: t.well_known ? "well-known" : "lesser-known", floor: { published: t.edition ?? "" } };
    if (!(b && items.has(k) && items.get(k)!.slice !== "benchmarks")) items.set(k, { c, slice: `tech:${f.replace(/\.json$/, "")}`, b });
  }
}
for (const [name, a] of Object.entries(readIf<Record<string, SoloComposer & { name?: string }>>("data/cello/benchmarks/composers.json", {})))
  if (!known.has(name)) authors[name] = { dates: a.dates ?? "", nationality: a.nationality ?? "", gender: a.gender ?? "", era: a.era };
// composers described by hand, where no agent did (data/cello/composers-extra.json)
for (const [name, a] of Object.entries(readIf<Record<string, SoloComposer>>("data/cello/composers-extra.json", {}))) if (!known.has(name) && name !== "_about") authors[name] = a;
// benchmarks no slice covered (modern works, studies, works IMSLP lacks)
for (const b of benchmarks)
  if (!items.has(`benchmark:${b.key}`)) {
    report.benchmarksAdded.push(`${b.key} ${b.composer}: ${b.title}`);
    items.set(`benchmark:${b.key}`, { c: { composer: b.composer, title: b.title, type: b.type, settings: b.settings, instruments: b.instruments }, slice: "benchmarks", b });
  } else report.benchmarksFromSlices++;

/**
 * The settings are what the scoring says, plus a curator's setting that a published alternative backs (a concert piece
 * with orchestra that is also published with piano).
 */
function settingsFor(instruments: Record<string, number | undefined>, alternatives: Record<string, string[] | undefined>, given: SettingKey[]): SettingKey[] {
  const alt = new Set(Object.values(alternatives).flatMap((v) => v ?? []));
  const others = Object.keys(instruments).filter((k) => k !== "cello");
  const derived: SettingKey[] = [];
  if (!others.length && instruments.cello === 1) derived.push("solo");
  if ((instruments.cello ?? 0) > 1) derived.push("duo");
  if ("piano" in instruments) derived.push("piano");
  if ("orchestra" in instruments || "string-orchestra" in instruments) derived.push("orchestra");
  if ("continuo" in instruments || "harpsichord" in instruments) derived.push("continuo");
  if (others.some((k) => !["piano", "orchestra", "string-orchestra", "continuo", "harpsichord"].includes(k))) derived.push("other");
  const backed = given.filter(
    (s) => (s === "piano" && alt.has("piano")) || (s === "orchestra" && (alt.has("orchestra") || alt.has("string-orchestra"))) || (s === "continuo" && (alt.has("continuo") || alt.has("harpsichord"))),
  );
  return SETTINGS.filter((s) => derived.includes(s) || backed.includes(s));
}

// ---------- build ----------
const works: SoloWork[] = [];
const crossListed: Record<string, CrossListed> = {};
const sources: Record<string, unknown> = {};
let next = Math.max(200000, ...Object.values(registry)) + 1;
const str = (v: unknown) => (v == null ? "" : String(v));
for (const { c, slice, b } of [...items.values()].sort((x, y) => (x.b?.composer ?? x.c.composer).localeCompare(y.b?.composer ?? y.c.composer) || (x.b?.title ?? x.c.title).localeCompare(y.b?.title ?? y.c.title))) {
  const rawComposer = b?.composer ?? c.composer;
  const composer = aliases[rawComposer] ?? rawComposer; // one spelling per composer (data/cello/composer-aliases.json)
  let title = b?.title ?? c.title;
  const instruments = b?.instruments ?? c.instruments ?? {};
  let type = (b?.type ?? c.type) as TypeKey;
  let settings = (b?.settings ?? c.settings ?? []) as SettingKey[];
  let level = b?.level ?? c.level_guess;
  const label = `${composer}: ${title}`;
  if (!composer || !title) {
    report.dropped.push({ title: label, why: "no composer or title" });
    continue;
  }
  if (!TYPES.includes(type)) {
    report.dropped.push({ title: label, why: `unknown type "${type}"` });
    continue;
  }
  const bad = Object.keys(instruments).filter((k) => !PARTS.has(k));
  if (bad.length || !("cello" in instruments)) {
    report.dropped.push({ title: label, why: bad.length ? `unknown instrument(s) ${bad.join(", ")}` : "no cello in the scoring" });
    continue;
  }
  if (typeof level !== "number" || level < 1 || level > 10) {
    report.dropped.push({ title: label, why: "no level" });
    continue;
  }
  {
    const fixed = settingsFor(instruments, (b ? b.alternatives : c.alternatives) ?? {}, settings);
    if (JSON.stringify([...settings].sort()) !== JSON.stringify([...fixed].sort())) report.repaired.push(`${label}: settings ${JSON.stringify(settings)} → ${JSON.stringify(fixed)}`);
    settings = fixed;
  }
  // a study a curator filed as concert music keeps its benchmark type; nothing else is retyped here
  if (b) type = b.type;

  // a work that needs the other section's player is that section's entry, listed here by id
  const sharedViolin = c.violin_id && violinById.has(c.violin_id) && Object.keys(instruments).some((k) => k === "violin" || k === "viola");
  const sharedChamber = c.chamber_id && chamberById.has(c.chamber_id);
  if (sharedViolin || sharedChamber) {
    const id = (sharedViolin ? c.violin_id : c.chamber_id)!;
    // where chamber lists the work too, its cello part level came from two blind graders: it stands (owner, 2026-11-11)
    const viaChamber = (chamberByViolinId.get(id) ?? chamberById.get(id))?.partLevels?.cello;
    crossListed[id] = { level: typeof viaChamber === "number" ? viaChamber : level, type, settings };
    report.crossListed.push(`${id} ${label}`);
    sources[id] = { slice, crossListed: true, levelGuess: c.level_guess, levelBasis: c.level_basis, confidence: c.confidence, sources: c.sources ?? [] };
    continue;
  }
  if ((c.violin_id && !violinById.has(c.violin_id)) || (c.chamber_id && !chamberById.has(c.chamber_id))) report.crossListedUnknownId.push(`${label}: ${c.violin_id ?? c.chamber_id}`);

  const arranger = b ? b.arranger : (c.arranger ?? undefined);
  if (/\(arr\./.test(title) && !arranger && !/arr\. for cello/.test(title)) title = title.replace(/\s*\(arr\.[^)]*\)/, " (arr. for cello)");
  if (exclude[`${composer}|${title}`]) {
    report.dropped.push({ title: label, why: `excluded: ${exclude[`${composer}|${title}`]}` });
    continue;
  }
  const regKey = `${composer}|${title}`;
  // a work first registered under another spelling of its composer keeps that id
  const id = registry[regKey] ?? (registry[regKey] = registry[`${rawComposer}|${title}`] ?? next++);
  // the graded level (scripts/cello/grading.ts): the median of the researcher and two blind graders, with the syllabus
  // level as evidence; until a work is graded it keeps the researcher's estimate
  const g = b ? undefined : graded[id];
  if (g) {
    level = g.level;
    report.graded++;
  } else if (!b) report.ungraded++;
  // an alternative must replace a part the scoring has: "orchestra" stands for the string orchestra where that is the
  // part, and an alternative for a part that is not there is dropped; an ad lib. part cannot also be a main part
  const alternatives: Record<string, string[]> = {};
  for (const [k, v] of Object.entries((b ? b.alternatives : c.alternatives) ?? {})) {
    const part = k in instruments ? k : k === "orchestra" && "string-orchestra" in instruments ? "string-orchestra" : k === "string-orchestra" && "orchestra" in instruments ? "orchestra" : null;
    const vals = Array.isArray(v) ? v.filter((x) => PARTS.has(x)) : [];
    if (part && vals.length) alternatives[part] = vals;
    else report.repaired.push(`${label}: alternative for "${k}" dropped (no such part, or an instrument the vocabulary lacks)`);
  }
  const optional = Object.fromEntries(Object.entries(c.optional ?? {}).filter(([k]) => !(k in instruments)));
  const w: SoloWork = {
    id,
    composer,
    title,
    ...(arranger ? { arranger } : {}),
    ...(c.aka?.length ? { aka: c.aka } : {}),
    type,
    settings,
    instruments: instruments as SoloWork["instruments"],
    ...(alternatives && Object.keys(alternatives).length ? { alternatives: alternatives as SoloWork["alternatives"] } : {}),
    ...(Object.keys(optional).length ? { optional: optional as SoloWork["optional"] } : {}),
    level,
    year: str(b ? b.year : c.year),
    minutes: (b ? b.minutes : c.minutes) ?? null,
    set: (b ? b.set : c.set) ?? setsExtra[regKey] ?? null,
    notes: str(b ? b.notes : c.notes).slice(0, 120),
    popularity: c.popularity === "well-known" ? "well-known" : b && !c.popularity ? null : "lesser-known",
    ...(b?.mode !== undefined ? { mode: b.mode } : g ? { mode: g.mode } : {}),
    ...(b?.pace ? { pace: b.pace } : g?.pace ? { pace: g.pace } : {}),
    ...(b?.character?.length ? { character: b.character } : g?.character?.length ? { character: g.character } : {}),
    ...(c.imslpPage ? { imslpPage: c.imslpPage } : imslpLinks[String(id)] ? { imslpPage: imslpLinks[String(id)].page } : {}),
    ...(b
      ? {
          benchmark: b.status === "approved" || ownerApproved ? ("approved" as const) : ("proposed" as const),
          basis:
            b.cellist != null
              ? `Set by the reviewing cellist${b.cellist.note ? `: ${b.cellist.note}` : ""}`
              : `Median of the proposal (${b.proposed}) and two blind graders (${(b.grades ?? []).join(", ")})${b.syllabus != null ? `; syllabus level ${b.syllabus} from ${b.syllabusBoards} board${b.syllabusBoards === 1 ? "" : "s"}` : ""}`,
        }
      : {}),
  };
  works.push(w);
  sources[id] = {
    slice,
    ...(b ? { benchmark: b.key } : {}),
    levelGuess: c.level_guess,
    levelBasis: c.level_basis,
    ...(g ? { grading: { votes: g.votes, ...(g.syllabus ? { graders: g.graders, syllabus: g.syllabus } : {}), ...(g.flag ? { flag: g.flag } : {}), ...(g.pending ? { pending: true } : {}) } } : {}),
    confidence: c.confidence ?? (b ? "benchmark" : undefined),
    duoPartner: c.duo_partner ?? null,
    ...(c.gap ? { gap: true } : {}),
    ...(c.refs?.length ? { refs: c.refs } : {}),
    ...(c.violin_id ? { relatedViolinId: c.violin_id } : {}),
    floor: c.floor,
    sources: c.sources ?? [],
  };
}
// the same work entered by two research tracks under two titles ("Berceuse in D major, Op. 16" and "Berceuse, Op. 16
// (arr. for cello)"): same composer, same catalogue number, and titles that share most of their words. The benchmark
// stays, then the curators' entry, then the modern track's, the transcription track's, the technical track's.
{
  const STOP = new Set(["in", "for", "the", "a", "and", "of", "from", "major", "minor", "flat", "sharp", "cello", "piano", "no", "op", "arr", "version"]);
  const main = (t: string) => new Set(fold(t.replace(/\([^)]*\)/g, " ")).split(" ").filter((x) => x.length > 1 && !STOP.has(x) && !/^\d+$/.test(x)));
  const rank = (w: SoloWork) => {
    const sl = String((sources[w.id] as { slice?: string }).slice ?? "");
    return w.benchmark ? 0 : sl.startsWith("tech:") ? 4 : sl.startsWith("a") ? 3 : sl.startsWith("x") ? 2 : 1;
  };
  const groups = new Map<string, SoloWork[]>();
  for (const w of works) {
    const n = catNo(w.title);
    if (n) groups.set(`${w.composer}|${n}`, [...(groups.get(`${w.composer}|${n}`) ?? []), w]);
  }
  const gone = new Set<number>();
  for (const g of groups.values()) {
    if (g.length < 2) continue;
    g.sort((x, y) => rank(x) - rank(y) || x.id - y.id);
    for (let i = 0; i < g.length; i++)
      for (let j = i + 1; j < g.length; j++) {
        if (gone.has(g[i].id) || gone.has(g[j].id) || (g[i].set && g[i].set === g[j].set)) continue;
        const [a, b] = [main(g[i].title), main(g[j].title)];
        const shared = [...a].filter((x) => b.has(x)).length / Math.max(1, Math.min(a.size, b.size));
        if (shared >= 0.6) {
          gone.add(g[j].id);
          report.duplicatesAcrossSlices.push(`${g[j].composer}: "${g[j].title}" merged into "${g[i].title}"`);
        }
      }
  }
  for (let i = works.length - 1; i >= 0; i--)
    if (gone.has(works[i].id)) {
      delete sources[works[i].id];
      works.splice(i, 1);
    }
}
works.sort((a, b) => a.id - b.id);

// ---------- works other sections own that research did not cross-list (scripts/cello/duos.ts crosslist) ----------
// the cello part's level and type from data/cello/cross-listed-extra.json; the settings from the owner's scoring
{
  const extra = readIf<Record<string, { level: number; type: TypeKey; basis?: string }>>("data/cello/cross-listed-extra.json", {});
  for (const [rawId, x] of Object.entries(extra)) {
    const id = Number(rawId);
    if (crossListed[id]) continue; // research's own cross-listing stands
    const owner = violinById.get(id) ?? chamberById.get(id);
    if (!owner || !owner.instruments.cello || !TYPES.includes(x.type)) {
      report.crossListedUnknownId.push(`cross-listed-extra ${id}: ${!owner ? "no such violin or chamber record" : !owner.instruments.cello ? "the owner's scoring has no cello" : `type "${x.type}"`}`);
      continue;
    }
    const ins = owner.instruments as Record<string, number>;
    // the other section's instrument is a part like any other here: the violin of a duo is the cello's partner
    crossListed[id] = { level: x.level, type: x.type, settings: settingsFor(ins, (owner.alternatives ?? {}) as Record<string, string[]>, []) };
    report.crossListed.push(`${id} ${owner.composer}: ${owner.title} (cross-listed-extra)`);
  }
}

// ---------- the fact-check (data/cello/verify/checked/*.json, written by agents after data/cello/verify/BRIEF.md) ----------
// "fixed": the corrected fields replace the researcher's (facts only: never the level or the tags); a changed scoring
// recomputes the settings. "reject": the work leaves the catalogue and is listed in verify/rejected.json with its reason
// (its id stays reserved). "doubt": listed in verify/doubts.json for the owner, the entry unchanged; a later verdict for
// the same work (files in name order, the owner's zz-owner.json last) closes it.
{
  const dir = join(ROOT, "data/cello/verify/checked");
  const FIELDS = new Set(["composer", "title", "arranger", "aka", "type", "instruments", "alternatives", "optional", "year", "minutes", "set", "notes", "imslpPage"]);
  type Result = { id: number; verdict: string; reason?: string; fixes?: Record<string, unknown>; sources?: string[]; note?: string };
  const byId = new Map(works.map((w) => [w.id, w]));
  const rejected: Record<number, unknown> = {};
  const doubts = new Map<number, unknown>();
  const counts: Record<string, number> = {};
  const fields: Record<string, number> = {};
  for (const f of existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith(".json")).sort() : []) {
    const chunk = f.replace(/\.json$/, "");
    let results: Result[] = [];
    try {
      results = (JSON.parse(readFileSync(join(dir, f), "utf8")) as { results?: Result[] }).results ?? [];
    } catch {
      report.verify.unreadable.push(f); // an agent may be half-way through writing it
      continue;
    }
    for (const r of results) {
      if (!byId.has(r.id) && rejected[r.id] && (r.verdict === "confirmed" || r.verdict === "fixed")) {
        // a later file (zz-resolved.json, the owner's calls) keeps a work an earlier check removed
        const kept = { ...(rejected[r.id] as Record<string, unknown>) };
        for (const k of ["rejectReason", "rejectNote", "rejectSources", "chunk"]) delete kept[k];
        byId.set(r.id, kept as unknown as SoloWork);
        delete rejected[r.id];
      }
      const w = byId.get(r.id);
      if (!w) {
        doubts.delete(r.id);
        continue;
      }
      if (w.benchmark) continue;
      counts[r.verdict] = (counts[r.verdict] ?? 0) + 1;
      if (r.verdict === "doubt") doubts.set(r.id, { id: r.id, composer: w.composer, title: w.title, note: r.note ?? "", sources: r.sources ?? [], chunk });
      else doubts.delete(r.id);
      if (r.verdict === "reject") {
        rejected[r.id] = { ...w, rejectReason: r.reason ?? "", rejectNote: r.note ?? "", rejectSources: r.sources ?? [], chunk };
        byId.delete(r.id);
        continue;
      }
      if (r.verdict !== "fixed") continue;
      const rec = w as unknown as Record<string, unknown>;
      for (const [k, v] of Object.entries(r.fixes ?? {})) {
        if (!FIELDS.has(k)) continue;
        if (k === "type" && !TYPES.includes(v as TypeKey)) continue;
        if (k === "instruments" && (typeof v !== "object" || !v || !("cello" in v) || Object.keys(v).some((x) => !PARTS.has(x)))) continue;
        if ((k === "alternatives" || k === "optional") && v && typeof v === "object" && Object.keys(v).some((x) => !PARTS.has(x))) continue;
        if (k === "alternatives" && v && typeof v === "object") {
          // "viola da gamba" → "viola-da-gamba"; an instrument the vocabulary lacks is dropped
          const alt = Object.fromEntries(
            Object.entries(v as Record<string, unknown>)
              .map(([part, xs]) => [part, (Array.isArray(xs) ? xs : []).map((x) => String(x).trim().toLowerCase().replace(/[ ']+/g, "-").replace("d-amore", "damore")).filter((x) => PARTS.has(x))])
              .filter(([, xs]) => (xs as string[]).length),
          );
          fields[k] = (fields[k] ?? 0) + 1;
          if (Object.keys(alt).length) rec[k] = alt;
          else delete rec[k];
          continue;
        }
        fields[k] = (fields[k] ?? 0) + 1;
        const empty = v === null || v === "" || (typeof v === "object" && Object.keys(v as object).length === 0);
        if (empty && ["aka", "alternatives", "optional", "arranger", "imslpPage"].includes(k)) delete rec[k];
        else if (k === "notes") rec[k] = String(v).slice(0, 120);
        else if (k === "year") rec[k] = String(v ?? "");
        else rec[k] = v;
      }
      if (w.optional) {
        // an ad lib. part cannot also be a main part
        const opt = Object.fromEntries(Object.entries(w.optional).filter(([k]) => !(k in w.instruments)));
        if (Object.keys(opt).length) w.optional = opt as SoloWork["optional"];
        else delete w.optional;
      }
      if (r.fixes && ("instruments" in r.fixes || "alternatives" in r.fixes)) w.settings = settingsFor(w.instruments, w.alternatives ?? {}, w.settings);
      (sources[w.id] as Record<string, unknown>).verified = { chunk, sources: r.sources ?? [], note: r.note ?? "" };
    }
  }
  for (let i = works.length - 1; i >= 0; i--) if (!byId.has(works[i].id)) works.splice(i, 1);
  report.verify.counts = counts;
  report.verify.fields = fields;
  if (existsSync(dir)) {
    write("data/cello/verify/rejected.json", Object.values(rejected));
    write("data/cello/verify/doubts.json", [...doubts.values()]);
  }
}

// ---------- exam placements, from the reference list through the coverage audit's matches ----------
{
  const answered = new Map(works.map((w) => [w.id, ((sources[w.id] as { refs?: string[] })?.refs ?? []) as string[]]));
  const placed = placedWorks(works, answered);
  for (const w of works) {
    const p = placed.get(w.id);
    if (!p || !p.exams) continue;
    w.exams = p.exams;
    w.examBoards = p.examBoards;
    report.placed++;
  }
}

// ---------- composers ----------
const composers: Record<string, SoloComposer> = {};
for (const name of [...new Set(works.map((w) => w.composer))].sort()) {
  if (known.has(name)) continue;
  const a = authors[name];
  if (a && a.era) composers[name] = a;
  else report.composersWithoutMetadata.push(name);
}

write("data/cello/works.json", works);
write("data/cello/cross-listed.json", crossListed);
write("data/cello/composers.json", composers);
write("data/cello/sources.json", sources);
write("data/cello/id-registry.json", registry);
write("data/cello/import-report.json", report);
const byLevel: Record<number, number> = {};
for (const w of works) byLevel[w.level] = (byLevel[w.level] ?? 0) + 1;
console.log(`${report.slices} slices, ${report.curated} curated entries → ${works.length} works, ${Object.keys(crossListed).length} cross-listed`);
console.log(`benchmarks: ${report.benchmarksFromSlices} met in the slices, ${report.benchmarksAdded.length} added directly; ${report.duplicatesAcrossSlices.length} duplicates across slices; ${report.dropped.length} dropped; ${report.repaired.length} settings repaired`);
console.log(`composers new to the site: ${Object.keys(composers).length} described, ${report.composersWithoutMetadata.length} without metadata`);
console.log(`levels: ${JSON.stringify(byLevel)}`);
if (Object.keys(report.verify.counts).length) console.log(`fact-check: ${JSON.stringify(report.verify.counts)}; fields fixed: ${JSON.stringify(report.verify.fields)}${report.verify.unreadable.length ? `; unreadable: ${report.verify.unreadable.join(", ")}` : ""}`);
console.log(`graded: ${report.graded}, still on the researcher's estimate: ${report.ungraded}; with an exam placement: ${report.placed}`);
