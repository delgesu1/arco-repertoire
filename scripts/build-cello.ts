/**
 * Turns the cello section's data into the site's cello catalogue, in the `Piece` shape the violin explorer reads.
 *
 *   data/cello/works.json         the works the cello section owns (source of truth; `npx tsx scripts/cello/check.ts`)
 *   data/cello/cross-listed.json  works another section owns that the cello list shows too, by id: the cello part's level,
 *                                 type and settings
 *   data/cello/composers.json     metadata for composers found neither in the violin rows nor in data/chamber/composers.json
 *   data/cello/recordings-judged.json  YouTube picks for the cello section's own works (scripts/cello/recordings.ts); optional
 *   data/build/catalogue.json     the violin catalogue: composer metadata, and the violin works the cello section lists
 *   data/build/chamber.json       the chamber catalogue: the chamber works the cello section lists (ensembles of cellos),
 *                                 and the cello duos it lists too (under their cello id: scripts/cello/duos.ts)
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
import type { Catalogue, EraKey, Piece, Scoring, SettingKey } from "../lib/types";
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
interface Judged {
  confidence: "high" | "medium" | "low" | "none";
  video: { id: string; title: string | null; channel: string | null; seconds: number | null; views?: number | null } | null;
  alternates: string[];
  compilation?: boolean;
}
const judged: Record<string, Judged> = readIf("data/cello/recordings-judged.json", {});
// the works' details (scripts/cello/details.py), as scripts/build-data.ts attaches the violin ones: IMSLP's average duration
// fills a missing length, and the other titles are searched (the piece page reads the rest from data/cello/details/works.json)
const imslpDetails: Record<string, { minutes?: number }> = readIf("data/cello/details/imslp.json", {});
const workDetails: Record<string, { otherTitles?: string[] }> = readIf("data/cello/details/works.json", {});
const alsoTitled = (w: SoloWork): string[] => {
  const seen = new Set<string>();
  return [...(w.aka ?? []), ...(workDetails[String(w.id)]?.otherTitles ?? [])].filter((t) => !seen.has(t.toLowerCase()) && !!seen.add(t.toLowerCase()));
};
// the high- and medium-confidence picks, as scripts/build-chamber.ts attaches them
const recordingOf = (id: number): Piece["recording"] => {
  const j = judged[String(id)];
  return j?.video && (j.confidence === "high" || j.confidence === "medium")
    ? { id: j.video.id, title: j.video.title ?? "", channel: j.video.channel ?? "", seconds: j.video.seconds, alternates: j.alternates }
    : null;
};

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

/**
 * A work's settings with the one its own scoring names first: rows, the sheet and the page's description show only the
 * first ("Concerto · With orchestra"). The cello data lists a concerto for cello and orchestra that has a piano reduction
 * as ["piano", "orchestra"]; the violin catalogue puts the orchestra first ("Orchestra or piano") or leaves the piano out.
 * An orchestra in the scoring comes first; then the other settings the scoring names; then the rest, in their order.
 */
const ORCHESTRA = /orchestra/;
function orderSettings(settings: SettingKey[], instruments: Scoring): SettingKey[] {
  const parts = Object.keys(instruments);
  const others = parts.filter((k) => k !== "cello");
  const named: Record<SettingKey, boolean> = {
    orchestra: parts.some((k) => ORCHESTRA.test(k)),
    piano: "piano" in instruments,
    continuo: "continuo" in instruments || "harpsichord" in instruments,
    duo: (instruments.cello ?? 0) >= 2,
    solo: others.length === 0 && (instruments.cello ?? 0) === 1,
    other: others.some((k) => !ORCHESTRA.test(k) && !["piano", "continuo", "harpsichord"].includes(k)),
  };
  const rank = (s: SettingKey) => (s === "orchestra" && named.orchestra ? 0 : named[s] ? 1 : 2);
  return [...settings].sort((a, b) => rank(a) - rank(b));
}

const chamberById = new Map(chamber.map((p) => [p.id, p]));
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
  // a duo the chamber section lists too (scripts/cello/duos.ts): its sections, and its part levels from the chamber entry
  const inChamber = chamberById.get(w.id);
  const partLevels = w.partLevels ?? inChamber?.partLevels;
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
    settings: orderSettings(w.settings, w.instruments),
    // the violin catalogue's raw Sheet text; the cello data has settings and a scoring instead
    accompaniment: "",
    instruments: w.instruments,
    ...(w.alternatives ? { alternatives: w.alternatives } : {}),
    ...(w.optional ? { optional: w.optional } : {}),
    ...(partLevels ? { partLevels } : {}),
    era: w.era ?? meta?.era ?? "20th-century",
    dates: meta?.dates ?? "",
    nationality: meta?.nationality ?? "",
    gender: meta?.gender ?? "",
    minutes: w.minutes ?? imslpDetails[String(w.id)]?.minutes ?? null,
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
    fame: fame({ id: w.id, popularity: w.popularity, views: judged[String(w.id)]?.video?.views ?? 0, examBoards: examBoards.length, benchmark: w.benchmark === "approved" }),
    recording: recordingOf(w.id),
    sections: ["cello", ...new Set([...(w.sections ?? []), ...(inChamber ? (["chamber"] as const) : [])].filter((s) => s !== "cello"))],
    ...(alsoTitled(w).length ? { alsoTitled: alsoTitled(w) } : {}),
  });
}

// works another section owns: their record as the owner has it, with the cello part's level, type and settings
const violinById = new Map(violin.map((p) => [p.id, p]));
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
  // both solo parts' levels (docs/cello-plan.md, decision 12): a violin work without part levels (a double or triple concerto)
  // has its violin part's level in the violin catalogue and its cello part's here; the parts no section grades stay out
  const partLevels = base.partLevels ?? (v ? { violin: v.level, cello: x.level } : undefined);
  pieces.push({
    ...base,
    ...(partLevels ? { partLevels } : {}),
    level: x.level,
    type: x.type,
    settings: orderSettings(x.settings, scoring.instruments),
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

// a video two of the section's own works share (one search answering two) stays with the work its length fits best, unless
// it is an album or programme that includes both (compilation); cross-listed works keep their owner's recording
{
  const own = new Set(works.map((w) => w.id));
  const byVideo = new Map<string, Piece[]>();
  for (const p of pieces)
    if (p.recording && own.has(p.id) && !judged[String(p.id)]?.compilation) byVideo.set(p.recording.id, [...(byVideo.get(p.recording.id) ?? []), p]);
  let dropped = 0;
  for (const group of byVideo.values()) {
    if (group.length < 2) continue;
    const secs = group[0].recording!.seconds;
    const fit = (p: Piece) => (p.minutes && secs ? Math.abs(Math.log(secs / 60 / p.minutes)) : 9);
    const keep = [...group].sort((a, b) => fit(a) - fit(b))[0];
    for (const p of group)
      if (p !== keep) {
        p.recording = null;
        dropped++;
      }
  }
  if (dropped) console.log(`Recordings: dropped ${dropped} that shared a video with another work`);
}

assertNoExcludedPerformers(pieces); // docs/recording-rules.md

pieces.sort((a, b) => a.id - b.id);
const version = createHash("sha1").update(JSON.stringify(pieces)).digest("hex").slice(0, 10);
const catalogue: Catalogue = { version, levels: levels.levels, levelNote: levels.note, pieces };
const json = JSON.stringify(catalogue);
for (const dir of ["data/build", "public/data"]) mkdirSync(join(ROOT, dir), { recursive: true });
writeFileSync(join(ROOT, "data/build/cello.json"), json);
writeFileSync(join(ROOT, "public/data/cello.json"), json);

// ── the cello advisor's catalogue (lib/advisor/cello-catalogue-text.ts) ─────────────────────────────────
// As scripts/build-data.ts writes the violin advisor's: one compact line per work, grouped under its composer, for the
// best-known works under a character budget that keeps the cached prompt below Haiku's 100K-token price step (the whole
// section is about 200K characters, so it cannot all go in). Ranked by `fame` (renown tier, recording views, exam
// listings: scripts/fame.ts). Every work, those listed from other sections included, stays reachable through the tools
// (lib/advisor/tools.ts over data/build/cello.json). Cello wording: "cc" is two or more cellos, and only well-known works
// are marked (most of the section is lesser-known, so an "L" on nearly every line would only cost characters).
const CELLO_PROMPT_CHARS = Number(process.env.CELLO_PROMPT_CHARS ?? 110_000);
{
  const TYPE_CODE: Record<string, string> = {
    concerto: "co", sonata: "so", short: "sh", showpiece: "vs", concertpiece: "cp",
    suite: "su", solo: "sw", duet: "du", etude: "et", technique: "te",
  };
  const SETTING_CODE: Record<SettingKey, string> = { solo: "un", piano: "pn", orchestra: "or", continuo: "bc", duo: "cc", other: "ot" };
  const line = (p: Piece) =>
    [
      p.id,
      p.title,
      p.level,
      TYPE_CODE[p.type],
      p.settings.map((s) => SETTING_CODE[s]).join("+"),
      p.minutes ?? "",
      /\bin [A-G](?:-flat|-sharp)? (?:major|minor)\b/.test(p.title) ? "" : p.mode === "major" ? "maj" : p.mode === "minor" ? "min" : "",
      p.popularity === "well-known" ? "W" : "",
    ]
      .join("|")
      .replace(/\|+$/, "");
  const listed = new Set<number>();
  let chars = 0;
  const withHeader = new Set<string>();
  for (const p of [...pieces].sort((a, b) => (b.fame ?? 0) - (a.fame ?? 0) || a.id - b.id)) {
    const cost = line(p).length + 1 + (withHeader.has(p.composer) ? 0 : p.composer.length + 12);
    if (chars + cost > CELLO_PROMPT_CHARS) continue;
    chars += cost;
    withHeader.add(p.composer);
    listed.add(p.id);
  }
  const listedBy = new Map<string, Piece[]>();
  const totals = new Map<string, number>();
  for (const p of [...pieces].sort((a, b) => a.composer.localeCompare(b.composer) || a.level - b.level || a.id - b.id)) {
    totals.set(p.composer, (totals.get(p.composer) ?? 0) + 1);
    if (listed.has(p.id)) listedBy.set(p.composer, [...(listedBy.get(p.composer) ?? []), p]);
  }
  const text = [...listedBy.values()]
    .map((ps) => {
      const c = ps[0];
      const more = totals.get(c.composer)! > ps.length ? ` — ${ps.length} of ${totals.get(c.composer)} listed` : "";
      return `# ${c.composer}${c.gender === "F" ? " (woman)" : ""}${more}\n${ps.map(line).join("\n")}`;
    })
    .join("\n");
  writeFileSync(
    join(ROOT, "lib/advisor/cello-catalogue-text.ts"),
    `// Generated by scripts/build-cello.ts — do not edit.\nexport const CELLO_CATALOGUE_VERSION = ${JSON.stringify(version)};\n` +
      `export const CELLO_CATALOGUE_TOTAL = ${pieces.length};\nexport const CELLO_CATALOGUE_LISTED = ${listed.size};\n` +
      `export const CELLO_CATALOGUE_TEXT = ${JSON.stringify(text)};\n`,
  );
  console.log(`cello advisor prompt lists ${listed.size} of ${pieces.length} works (${text.length} chars)`);
}

// the header treats their composer pages as cello pages (lib/sections.ts sectionOfPath); it ships to the browser, so it
// holds the slugs alone
// (a cello duo the chamber section lists does not count: chamber leaves it out until the cello section launches,
// lib/chamber/catalogue.ts, so its composer has no page until then)
const otherSlugs = new Set([...violin, ...chamber.filter((p) => sectionOfId(p.id) !== CELLO)].map((p) => p.composerSlug));
const celloOnly = [...new Set(pieces.map((p) => p.composerSlug))].filter((s) => !otherSlugs.has(s)).sort();
writeFileSync(
  join(ROOT, "lib/solo/cello-only-composers.ts"),
  `// Generated by scripts/build-cello.ts — do not edit.\n/** the composers with cello works only (no violin entries, and no chamber entries but the cello section's duos) */\n` +
    `export const CELLO_ONLY_COMPOSERS: string[] = ${JSON.stringify(celloOnly)};\n`,
);

console.log(
  `cello ${version}: ${pieces.length} works (${Object.keys(crossListed).length} listed from other sections), ` +
    `${celloOnly.length} composers with cello works only, ${(json.length / 1024).toFixed(0)} KB`,
);
