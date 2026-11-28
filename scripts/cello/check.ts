/**
 * Checks the cello section's data against its schema, its id range and the other sections (in the shape of
 * scripts/chamber/check.ts).
 *
 *   data/cello/works.json         the works the cello section owns (source of truth)
 *   data/cello/cross-listed.json  works another section owns that the cello list shows too
 *   data/cello/composers.json     metadata for composers found neither in the violin rows nor in data/chamber/composers.json
 *   data/cello/id-registry.json   "Composer|Title" → id, so ids never change
 *   data/build/catalogue.json, data/build/chamber.json, data/chamber/composers.json   the other sections
 *
 * Prints a level × type table; exits 1 on any error.
 *   npx tsx scripts/cello/check.ts
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { ChamberCatalogue } from "../../lib/chamber/types";
import { INSTRUMENTS } from "../../lib/chamber/vocab";
import { SECTIONS, section, sectionOfId } from "../../lib/sections";
import type { CrossListed, SoloWork } from "../../lib/solo/types";
import type { Catalogue, EnsembleKey, Scoring, SettingKey } from "../../lib/types";
import { CHARACTER, ERAS, SETTING_KEYS, TYPES } from "../../lib/vocab";

const ROOT = join(__dirname, "..", "..");
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const readIf = <T>(p: string, empty: T): T => (existsSync(join(ROOT, p)) ? read(p) : empty);

const CELLO = section("cello");
const ENSEMBLES: EnsembleKey[] = ["orchestra", "string-orchestra", "ensemble"];
const partKeys = [...Object.keys(INSTRUMENTS), ...ENSEMBLES] as [string, ...string[]];
const keys = <T extends string>(xs: readonly { key: T }[]) => xs.map((x) => x.key) as [T, ...T[]];
const scoring = z.record(z.enum(partKeys), z.number().int().positive());

const Work = z
  .object({
    id: z.number().int().min(CELLO.ids.first).max(CELLO.ids.last),
    composer: z
      .string()
      .regex(/^([^,]+, .+|\p{Lu}\p{Ll}+ \p{Lu}[\p{Ll}-]+|\p{Lu}[\p{Ll}-]+|ABRSM|AMEB|Trinity College London|The Royal Conservatory|Royal Irish Academy of Music)$/u, 'composer must be "Surname, Given names" (or family name first: "Tan Dun", or one name)'),
    title: z.string().min(1),
    arranger: z.string().trim().min(1).optional(),
    aka: z.array(z.string().min(1)).optional(),
    type: z.enum(keys(TYPES)),
    settings: z.array(z.enum(SETTING_KEYS as [SettingKey, ...SettingKey[]])).min(1),
    instruments: scoring,
    alternatives: z.record(z.enum(partKeys), z.array(z.enum(partKeys)).min(1)).optional(),
    optional: scoring.optional(),
    level: z.number().int().min(1).max(10),
    partLevels: z.record(z.string(), z.number().int().min(1).max(10)).optional(),
    era: z.enum(keys(ERAS)).optional(),
    year: z.string(),
    minutes: z.number().int().positive().nullable(),
    set: z.string().min(1).nullable(),
    notes: z.string().max(120),
    popularity: z.enum(["well-known", "lesser-known"]).nullable(),
    mode: z.enum(["major", "minor"]).nullable().optional(),
    pace: z.enum(["slow", "moderate", "lively"]).nullable().optional(),
    character: z.array(z.enum(CHARACTER)).optional(),
    imslpPage: z.string().min(1).optional(),
    exams: z.string().optional(),
    examBoards: z.array(z.string()).optional(),
    sections: z.array(z.enum(keys(SECTIONS))).optional(),
    benchmark: z.enum(["proposed", "approved"]).optional(),
    basis: z.string().min(1).optional(),
  })
  .strict();

const Cross = z
  .object({ level: z.number().int().min(1).max(10), type: z.enum(keys(TYPES)), settings: z.array(z.enum(SETTING_KEYS as [SettingKey, ...SettingKey[]])).min(1) })
  .strict();

const Composer = z.object({ dates: z.string(), nationality: z.string(), gender: z.enum(["F", "M", ""]), era: z.enum(keys(ERAS)) }).strict();

const errors: string[] = [];
const warnings: string[] = [];
const err = (w: { id?: number; title?: string } | null, m: string) => errors.push(w ? `${w.id} ${w.title ?? ""}: ${m}` : m);

const rawWorks: unknown[] = read("data/cello/works.json");
const rawCross: Record<string, unknown> = readIf("data/cello/cross-listed.json", {});
const rawComposers: Record<string, unknown> = readIf("data/cello/composers.json", {});
const registry: Record<string, number> = readIf("data/cello/id-registry.json", {});
const registeredIds = new Set(Object.values(registry));
const violin = (read("data/build/catalogue.json") as Catalogue).pieces;
const chamber = (read("data/build/chamber.json") as ChamberCatalogue).pieces;
const chamberComposers: Record<string, unknown> = read("data/chamber/composers.json");
const violinComposers = new Set(violin.map((p) => p.composer));

// one pool of composer metadata, in one order: the violin rows, then chamber, then cello
for (const [name, c] of Object.entries(rawComposers)) {
  const r = Composer.safeParse(c);
  if (!r.success) err(null, `composers.json "${name}": ${r.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  if (violinComposers.has(name)) err(null, `composers.json "${name}" is in the violin catalogue; take its metadata from there`);
  if (chamberComposers[name]) err(null, `composers.json "${name}" is in data/chamber/composers.json; take its metadata from there`);
}

const works: SoloWork[] = [];
for (const raw of rawWorks) {
  const r = Work.safeParse(raw);
  if (!r.success) err(raw as SoloWork, r.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; "));
  else works.push(r.data as SoloWork);
}

/** what a scoring says about the settings: every setting needs its part, every part (but one cello) its setting */
function settingErrors(settings: SettingKey[], ins: Scoring, alternatives: SoloWork["alternatives"] = {}): string[] {
  const out: string[] = [];
  const all = new Set<string>([...Object.keys(ins), ...Object.values(alternatives).flat()]);
  const others = Object.keys(ins).filter((k) => k !== "cello");
  const needs: Record<SettingKey, () => boolean> = {
    solo: () => (ins.cello ?? 0) === 1 && others.length === 0,
    piano: () => all.has("piano"),
    orchestra: () => all.has("orchestra") || all.has("string-orchestra"),
    continuo: () => all.has("continuo") || all.has("harpsichord"),
    duo: () => (ins.cello ?? 0) >= 2,
    other: () => [...all].some((k) => !["cello", "piano", "orchestra", "string-orchestra", "continuo", "harpsichord"].includes(k)),
  };
  for (const s of settings) if (!needs[s]()) out.push(`setting "${s}" but the scoring is ${JSON.stringify(ins)}`);
  const covered = (k: string) =>
    k === "piano" ? settings.includes("piano") :
    k === "orchestra" || k === "string-orchestra" ? settings.includes("orchestra") :
    k === "continuo" || k === "harpsichord" ? settings.includes("continuo") || settings.includes("other") :
    settings.includes("other");
  for (const k of others) if (!covered(k)) out.push(`the ${k} part has no setting (${settings.join(", ")})`);
  if ((ins.cello ?? 0) >= 2 && !settings.includes("duo")) out.push(`${ins.cello} cellos but no "duo" setting`);
  return out;
}

const seenIds = new Set<number>();
const seenTitles = new Set<string>();
/** "Op. 73 No. 1", "BWV 1007", "Hob. VIIb:1": the catalogue number and the number within it, as one key */
const catalogueNumber = (title: string) =>
  title.match(/\b(Op\.|BWV|K\.|Hob\.|RV|HWV|WoO|Wq\.|WD|D\.|TWV|Sz\.|M\.|S\.|G\.|H\.|B\.)\s?([\w:.-]*\d[\w:.-]*?)(?:,? No\. (\d+))?(?=[\s,)]|$)/)?.slice(1).filter(Boolean).join(" ") ?? null;
// numbers the publishers themselves gave to two works: Piatti's Notturno (Ricordi, 1865) and Rimembranze del
// Trovatore (Siegel, 1865) are both Op. 20 on IMSLP, BnF and Presto, and no source renumbers either
const SAME_NUMBER_IN_SOURCES = new Set(["Piatti, Alfredo|Op. 20"]);
const numbers = new Map<string, SoloWork>();

for (const w of works) {
  if (seenIds.has(w.id)) err(w, "duplicate id");
  seenIds.add(w.id);
  const t = `${w.composer}|${w.title}`;
  if (seenTitles.has(t)) err(w, "duplicate title for this composer");
  seenTitles.add(t);
  // the fact-check may correct a title or a composer's spelling: the id then stays the one registered under the old key
  if (registry[t] !== undefined ? registry[t] !== w.id : !registeredIds.has(w.id)) err(w, registry[t] ? `the id registry has ${registry[t]} for this work` : "not in data/cello/id-registry.json");

  if (!violinComposers.has(w.composer) && !chamberComposers[w.composer] && !rawComposers[w.composer])
    err(w, `composer "${w.composer}" is in none of the violin rows, data/chamber/composers.json, data/cello/composers.json`);

  const ins = w.instruments;
  if (!ins.cello) err(w, "no cello in instruments");
  for (const k of Object.keys(w.optional ?? {})) if (ins[k as keyof Scoring]) err(w, `optional.${k}: an ad lib. part must not also be in instruments`);
  for (const [k, alts] of Object.entries(w.alternatives ?? {})) if (!ins[k as keyof Scoring]) err(w, `alternatives.${k}: there is no ${k} part to replace (${alts.join(", ")})`);
  for (const m of settingErrors(w.settings, ins, w.alternatives)) err(w, m);

  // "(arr. Feuillard)" names its arranger and needs the field; the generic "(arr. for cello)" may stand without one
  // where no source names the arranger (a syllabus arrangement: the notes say so)
  if (/\barr\. (?!for cello)/i.test(w.title) && !w.arranger) err(w, 'the title names an arranger but there is no arranger field');
  if (w.partLevels) {
    if (w.partLevels.cello == null && w.partLevels["cello 1"] == null) err(w, "partLevels has no cello part");
    else if ((w.partLevels.cello ?? w.partLevels["cello 1"]) !== w.level) err(w, `level ${w.level} but partLevels gives the cello ${w.partLevels.cello ?? w.partLevels["cello 1"]}`);
  }
  if (w.sections?.includes("cello")) err(w, 'sections lists the other sections only (not "cello")');
  if (w.benchmark && !w.basis) err(w, "benchmark without a basis");
  if (!w.benchmark && w.basis) err(w, "basis is only for benchmarks");

  // the same catalogue number twice for one composer is one work entered twice, unless both are members of one set
  const n = catalogueNumber(w.title);
  if (n) {
    const k = `${w.composer}|${n}`;
    const other = numbers.get(k);
    if (other && !(other.set && other.set === w.set) && !SAME_NUMBER_IN_SOURCES.has(k)) err(w, `same composer and catalogue number (${n}) as ${other.id} ${other.title}`);
    numbers.set(k, w);
  }
}
for (const [t, id] of Object.entries(registry)) if (!works.some((w) => w.id === id)) warnings.push(`id registry: ${id} (${t}) is not in works.json (ids are never reused)`);

// works another section owns: the id is in that section's catalogue, so its title and composer resolve
const violinById = new Map(violin.map((p) => [p.id, p]));
const chamberById = new Map(chamber.map((p) => [p.id, p]));
for (const [rawId, raw] of Object.entries(rawCross)) {
  const id = Number(rawId);
  const r = Cross.safeParse(raw);
  if (!r.success) err({ id }, `cross-listed: ${r.error.issues.map((i) => `${i.path.join(".")} ${i.message}`).join("; ")}`);
  const owner = sectionOfId(id);
  if (!owner || owner === CELLO) {
    err({ id }, `cross-listed: id ${id} belongs to ${owner ? "the cello section itself" : "no section"}`);
    continue;
  }
  const p = owner.key === "violin" ? violinById.get(id) : owner.key === "chamber" ? chamberById.get(id) : undefined;
  if (!p) {
    err({ id }, `cross-listed: id ${id} is not in the ${owner.key} catalogue`);
    continue;
  }
  if (!p.title || !p.composerName) err({ id }, "cross-listed: the owner's record has no title or composer");
  if (seenIds.has(id)) err({ id, title: p.title }, "cross-listed and in works.json");
  const ins: Scoring = "chamber" in p && p.chamber && !violinById.has(id) ? p.chamber.instruments : (p as Catalogue["pieces"][number]).instruments;
  // the owner's scoring is the work's; one without a cello is a gap in the owner's data, reported, not fixed here
  if (!ins?.cello) warnings.push(`${id} ${p.composerName}: ${p.title}: the ${owner.key} record's scoring has no cello (${JSON.stringify(ins)})`);
  else if (r.success) for (const m of settingErrors(r.data.settings as SettingKey[], ins)) err({ id, title: p.title }, `cross-listed: ${m}`);
}

// level × type table
const pad = (s: string | number, n: number) => String(s).padStart(n);
const cross = Object.values(rawCross) as CrossListed[];
const rows = [...works, ...cross];
console.log(`${"".padEnd(24)}${Array.from({ length: 10 }, (_, i) => pad(i + 1, 5)).join("")}   all`);
for (const t of TYPES) {
  const ws = rows.filter((w) => w.type === t.key);
  if (!ws.length) continue;
  const row = Array.from({ length: 10 }, (_, i) => ws.filter((w) => w.level === i + 1).length);
  console.log(`${t.label.padEnd(24)}${row.map((n) => pad(n || "·", 5)).join("")}${pad(ws.length, 6)}`);
}
console.log(`\n${works.length} works, ${cross.length} cross-listed, ${new Set(works.map((w) => w.composer)).size} composers`);
if (warnings.length) console.log(`\n${warnings.length} warning(s):\n${warnings.map((w) => `  ${w}`).join("\n")}`);

if (errors.length) {
  console.error(`\n${errors.length} error(s):\n${errors.map((e) => `  ${e}`).join("\n")}`);
  process.exit(1);
}
