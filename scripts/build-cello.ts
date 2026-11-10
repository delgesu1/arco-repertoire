/**
 * Turns the cello section's data into the site's cello catalogue, in the `Piece` shape the violin explorer reads.
 *
 *   data/cello/works.json         the works the cello section owns (source of truth; `npx tsx scripts/cello/check.ts`)
 *   data/cello/cross-listed.json  works another section owns that the cello list shows too, by id: the cello part's level,
 *                                 type and settings
 *   data/cello/composers.json     metadata for composers found neither in the violin rows nor in data/chamber/composers.json
 *   data/build/catalogue.json     the violin catalogue: composer metadata, and the violin works the cello section lists
 *   data/build/chamber.json       the chamber catalogue: the chamber works the cello section lists (ensembles of cellos)
 *   data/chamber/composers.json   metadata for chamber-only composers
 *   data/source/levels.json       level names / exam equivalents
 *
 * Writes data/build/cello.json (server), public/data/cello.json (client) and the composers with cello works only
 * (lib/solo/cello-only-composers.ts). Run it after scripts/build-data.ts and scripts/build-chamber.ts.
 * Composer metadata comes from one pool in one order (the violin rows, then the chamber composers, then the cello ones),
 * so the sections never disagree. A cross-listed work keeps its owner's id, address, recording and record; the cello
 * section adds only its own level, type and settings, and "cello" to its sections.
 *
 *   npx tsx scripts/build-cello.ts
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ChamberCatalogue, ChamberComposer } from "../lib/chamber/types";
import { section, sectionOfId, type SectionKey } from "../lib/sections";
import type { CrossListed, SoloComposer, SoloWork } from "../lib/solo/types";
import type { Catalogue, EraKey, Piece } from "../lib/types";
import { fame } from "./fame";
import { firstLast, slugify, surname } from "./names";
import { assertNoExcludedPerformers } from "./recording-rules";

const ROOT = join(__dirname, "..");
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const readIf = <T>(p: string, empty: T): T => (existsSync(join(ROOT, p)) ? read(p) : empty);

const works: SoloWork[] = read("data/cello/works.json");
const crossListed: Record<string, CrossListed> = readIf("data/cello/cross-listed.json", {});
const celloComposers: Record<string, SoloComposer> = readIf("data/cello/composers.json", {});
const violin = (read("data/build/catalogue.json") as Catalogue).pieces;
const chamber = (read("data/build/chamber.json") as ChamberCatalogue).pieces;
const chamberComposers: Record<string, ChamberComposer> = read("data/chamber/composers.json");
const levels = read("data/source/levels.json");

const errors: string[] = [];
const err = (w: { id: number; title?: string }, m: string) => errors.push(`${w.id} ${w.title ?? ""}: ${m}`);

// one pool of composer metadata: the violin rows (their era: the one most of their rows have), then chamber, then cello
const fromViolin = new Map<string, { dates: string; nationality: string; gender: Piece["gender"]; eras: Map<EraKey, number> }>();
for (const p of violin) {
  const c = fromViolin.get(p.composer) ?? { dates: p.dates, nationality: p.nationality, gender: p.gender, eras: new Map() };
  c.eras.set(p.era, (c.eras.get(p.era) ?? 0) + 1);
  fromViolin.set(p.composer, c);
}
const composerMeta = (name: string): SoloComposer | null => {
  const v = fromViolin.get(name);
  if (v) return { dates: v.dates, nationality: v.nationality, gender: v.gender, era: [...v.eras].sort((a, b) => b[1] - a[1])[0][0] };
  return chamberComposers[name] ?? celloComposers[name] ?? null;
};

const CELLO = section("cello");
const pieces: Piece[] = [];
const seen = new Set<number>();

for (const w of works) {
  const meta = composerMeta(w.composer);
  if (!meta) err(w, `composer "${w.composer}" is in none of the violin rows, data/chamber/composers.json, data/cello/composers.json`);
  if (sectionOfId(w.id) !== CELLO) err(w, `id ${w.id} is not a cello id (${CELLO.ids.first}–${CELLO.ids.last})`);
  if (seen.has(w.id)) err(w, `duplicate id ${w.id}`);
  seen.add(w.id);
  const arranger = w.arranger?.trim();
  const key = w.title.match(/\bin [A-G](?:-flat|-sharp)? (major|minor)\b/)?.[1] as "major" | "minor" | undefined;
  const examBoards = w.examBoards ?? [];
  pieces.push({
    id: w.id,
    slug: slugify(`${surname(w.composer)} ${w.title}`),
    composer: w.composer,
    composerName: firstLast(w.composer),
    composerSlug: slugify(w.composer),
    title: w.title,
    ...(arranger ? { arranger } : {}),
    level: w.level,
    type: w.type,
    settings: w.settings,
    // the violin catalogue's raw Sheet text; the cello data has settings and a scoring instead
    accompaniment: "",
    instruments: w.instruments,
    ...(w.alternatives ? { alternatives: w.alternatives } : {}),
    ...(w.optional ? { optional: w.optional } : {}),
    ...(w.partLevels ? { partLevels: w.partLevels } : {}),
    era: w.era ?? meta?.era ?? "20th-century",
    dates: meta?.dates ?? "",
    nationality: meta?.nationality ?? "",
    gender: meta?.gender ?? "",
    minutes: w.minutes,
    notes: w.notes,
    exams: w.exams ?? "",
    examBoards,
    ...(w.imslpPage ? { imslpPage: w.imslpPage } : {}),
    set: w.set,
    setKey: w.set ? slugify(`${surname(w.composer)} ${w.set}`) : null,
    mode: w.mode ?? key ?? null,
    pace: w.pace ?? null,
    character: w.character ?? [],
    popularity: w.popularity,
    fame: fame({ id: w.id, popularity: w.popularity, views: 0, examBoards: examBoards.length, benchmark: w.benchmark === "approved" }),
    // recordings come later (docs/new-instrument-playbook.md, phase 8)
    recording: null,
    sections: ["cello", ...(w.sections ?? []).filter((s) => s !== "cello")],
    ...(w.aka?.length ? { alsoTitled: w.aka } : {}),
  });
}

// works another section owns: their record as the owner has it, with the cello part's level, type and settings
const violinById = new Map(violin.map((p) => [p.id, p]));
const chamberById = new Map(chamber.map((p) => [p.id, p]));
for (const [rawId, x] of Object.entries(crossListed)) {
  const id = Number(rawId);
  const owner = sectionOfId(id)?.key;
  const v = owner === "violin" ? violinById.get(id) : undefined;
  const c = chamberById.get(id);
  const base = v ?? (owner === "chamber" ? c : undefined);
  if (!base) {
    err({ id }, `cross-listed id ${id} is in neither the violin nor the chamber catalogue`);
    continue;
  }
  if (seen.has(id)) err({ id, title: base.title }, `duplicate id ${id}`);
  seen.add(id);
  const sections: SectionKey[] = [...new Set<SectionKey>([...(base.sections ?? ["violin"]), ...(c ? (["chamber"] as const) : []), "cello"])];
  const scoring = v ?? { instruments: c!.chamber.instruments, alternatives: c!.chamber.alternatives, optional: c!.chamber.optional };
  pieces.push({
    ...base,
    level: x.level,
    type: x.type,
    settings: x.settings,
    // the owner's accompaniment text and exam listings are about its own instrument's part
    accompaniment: "",
    exams: "",
    examBoards: [],
    instruments: scoring.instruments,
    ...(scoring.alternatives ? { alternatives: scoring.alternatives } : {}),
    ...(scoring.optional ? { optional: scoring.optional } : {}),
    sections,
  });
}

if (errors.length) {
  console.error(`Cello build failed with ${errors.length} problem(s):\n  ` + errors.slice(0, 40).join("\n  "));
  process.exit(1);
}

assertNoExcludedPerformers(pieces); // docs/recording-rules.md

pieces.sort((a, b) => a.id - b.id);
const version = createHash("sha1").update(JSON.stringify(pieces)).digest("hex").slice(0, 10);
const catalogue: Catalogue = { version, levels: levels.levels, levelNote: levels.note, pieces };
const json = JSON.stringify(catalogue);
for (const dir of ["data/build", "public/data"]) mkdirSync(join(ROOT, dir), { recursive: true });
writeFileSync(join(ROOT, "data/build/cello.json"), json);
writeFileSync(join(ROOT, "public/data/cello.json"), json);

// the header treats their composer pages as cello pages (lib/sections.ts sectionOfPath); it ships to the browser, so it
// holds the slugs alone
const otherSlugs = new Set([...violin, ...chamber].map((p) => p.composerSlug));
const celloOnly = [...new Set(pieces.map((p) => p.composerSlug))].filter((s) => !otherSlugs.has(s)).sort();
writeFileSync(
  join(ROOT, "lib/solo/cello-only-composers.ts"),
  `// Generated by scripts/build-cello.ts — do not edit.\n/** the composers with cello works only (no violin or chamber entries) */\n` +
    `export const CELLO_ONLY_COMPOSERS: string[] = ${JSON.stringify(celloOnly)};\n`,
);

console.log(
  `cello ${version}: ${pieces.length} works (${Object.keys(crossListed).length} listed from other sections), ` +
    `${celloOnly.length} composers with cello works only, ${(json.length / 1024).toFixed(0)} KB`,
);
