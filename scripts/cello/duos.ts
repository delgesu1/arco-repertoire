/**
 * Cello duos in the chamber section (docs/cello-plan.md, decisions 6 and 7, phase 7): cello-catalogue works for two players
 * that are chamber music by convention, listed in both sections as one entry, as scripts/chamber/duos.ts did for the violin.
 * The record stays in data/cello/works.json, and the cello section keeps the cello part's level; the chamber section shows
 * the level of the hardest part, so the partner's part is graded blind by two graders (a third where they differ). Its
 * chamber entry points at the cello record (`celloId`): the build takes the id, address, notes, IMSLP page and recording
 * from there, and scripts/chamber/check.ts holds the composer, title and cello part's level to it.
 *
 *   npx tsx scripts/cello/duos.ts prep     # candidates → data/cello/duos/to-grade/dNN.json, anchors.json, cross-listing.json
 *   npx tsx scripts/cello/duos.ts third    # the items graders A and B disagree on → to-grade/cNN.json
 *   npx tsx scripts/cello/duos.ts apply    # combine the grades → entries in data/chamber/works.json (+ result.json)
 *   npx tsx scripts/cello/duos.ts concertos  # violin double/triple concertos with no cello level → data/cello/grading/to-grade/xa1.json, xb1.json
 *   npx tsx scripts/cello/duos.ts crosslist  # → data/cello/cross-listed-extra.json, then run scripts/cello/import.ts
 *
 * `crosslist` lists in the cello section, by id, what other sections own and research did not cross-list: the violin and
 * cello duos (the cello level from chamber's partLevels), the chamber ensembles of cellos (the harder cello part), the
 * records TWINS names (cello records dropped as the same work), and the concertos once the two blind graders of
 * data/cello/grading/grades/xa1.json and xb1.json have answered (within one level: the higher; further apart: left for the
 * owner). The importer merges the file into data/cello/cross-listed.json, with the settings the owner's scoring gives.
 *
 * Candidates (each still has to pass the grader's partnership and floor test):
 *   sonata   sonatas for cello and one keyboard (piano, or the obbligato harpsichord or organ of the Baroque sonatas)
 *   piano    other cello-and-keyboard works the catalogue calls a duet, or whose title and length suggest a duo
 *            (variations, fantasy pieces, suites, sonatinas, sets of pieces of eight minutes or more)
 *   strings  cello with violin, viola or double bass
 *   plucked  cello with guitar or harp
 *   cellos   two cellos alone
 *   trio     two cellos and piano (in the chamber section's 3–9 scope)
 * Left out: études, technique, showpieces, works with orchestra or ensemble, arrangements (other than the three in
 * STANDARD_ARRANGEMENTS, which are duo repertoire in their own right), keyboard parts a cello may play instead (a bass line), works the chamber section already lists, and cello
 * records that duplicate a violin or chamber record (written to cross-listing.json for the owner, never graded twice).
 * Graders write data/cello/duos/grades/<a|b|c>-<chunk>.json (brief: data/cello/duos/BRIEF.md).
 *
 * `prep` also writes data/cello/duos/cross-listing.json: phase 7's inventory of the works other sections own that have a
 * cello part (violin and cello duos, double and triple concertos, ensembles of cellos), with the cello level each has or
 * lacks. It is a list for the owner and the cello graders; nothing reads it.
 * `apply` writes data/chamber/works.json, data/chamber/id-registry.json and data/cello/duos/result.json. Re-running it
 * replaces the entries it made before for the graded works and leaves every other work as it was.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ChamberWork, FormKey, InstrumentKey, Instrumentation } from "../../lib/chamber/types";
import { formationFor, instrumentList, partNames, playersFor } from "../../lib/chamber/vocab";
import type { CrossListed, SoloWork } from "../../lib/solo/types";
import type { Catalogue, Piece } from "../../lib/types";

const ROOT = join(__dirname, "..", "..");
const read = <T>(p: string): T => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const readIf = <T>(p: string, empty: T): T => (existsSync(join(ROOT, p)) ? read<T>(p) : empty);
const write = (p: string, v: unknown) => writeFileSync(join(ROOT, p), JSON.stringify(v, null, 1) + "\n");
const DIR = "data/cello/duos";
const CHUNK = 100;

const cello = read<SoloWork[]>("data/cello/works.json");
const works = read<ChamberWork[]>("data/chamber/works.json");
const violin = read<Catalogue>("data/build/catalogue.json").pieces;
const crossListed = readIf<Record<string, CrossListed>>("data/cello/cross-listed.json", {});
const listed = new Set(works.filter((w) => w.celloId != null).map((w) => w.celloId));

type Group = "sonata" | "piano" | "strings" | "plucked" | "cellos" | "trio";
const GROUPS: Group[] = ["sonata", "piano", "strings", "plucked", "cellos", "trio"];
const KEYBOARD = new Set(["piano", "harpsichord", "organ"]);
const DUO_TITLE =
  /\b(duo|duet|fantas|phantas|sonatin|variation|rondo|suite|partita|divertiment|nocturne|po[eè]me|poem|ballade|rhapsod|elegy|élégie|romance|pieces|stücke|pezzi)/i;
/**
 * Arrangements that are duo repertoire in their own right (decision 2's evidence, and concert practice): Delsart's Franck,
 * Maréchal's Falla, Klengel's Brahms Op. 78. Every other arrangement stays in the cello section only. (Stravinsky's own
 * Suite italienne with Piatigorsky, 200847, is an original; 202355 is the same work entered twice, left for the fact-check.)
 */
const STANDARD_ARRANGEMENTS = new Set([200314, 200275, 201976]);
const isArrangement = (w: SoloWork) => !!w.arranger || /\((?:arr|trans)\.|\barranged\b|\btranscri/i.test(w.title);

// a cello record that is the same work as a violin or chamber record (decision 6: one entry): same composer, and the same
// catalogue number or the same title once the scoring words are taken out
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const plainTitle = (t: string) =>
  fold(t)
    .replace(/\((?:violin|cello|version)[^)]*\)/g, "")
    .replace(/\bfor (?:violin|viola|cello|piano|orchestra|and|,|\s)+/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
const catNo = (t: string) =>
  t.match(/\b(Op\.|BWV|K\.|Hob\.|RV|HWV|WoO|H\.|M\.|D\.|Sz\.)\s?([\w:.-]*\d[\w:.-]*?)(?:,? No\. (\d+))?(?=[\s,)]|$)/)?.slice(1).filter(Boolean).join(" ") ?? null;
const otherRecords = [
  ...violin.map((p) => ({ section: "violin", id: p.id, composer: p.composer, title: p.title, instruments: p.instruments as Record<string, number> })),
  ...works
    .filter((w) => w.violinId == null && w.celloId == null)
    .map((w) => ({ section: "chamber", id: w.id, composer: w.composer, title: w.title, instruments: w.instruments as Record<string, number> })),
];
const sameParts = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => k in b);
/**
 * The same scoring too (the violin sonata of the same title is another work; a version for another instrument is its own
 * entry, decision 6), or a violin record that names a cello in its title but lost it from its scoring.
 */
const twinOf = (w: SoloWork) =>
  otherRecords.find(
    (o) =>
      o.composer === w.composer &&
      (plainTitle(o.title) === plainTitle(w.title) || (catNo(w.title) != null && catNo(o.title) === catNo(w.title))) &&
      (sameParts(o.instruments, w.instruments) ||
        (!!(w.instruments as Record<string, number>).violin && !o.instruments.cello && /\bcellos?\b/i.test(o.title) && !/orig\. cello/i.test(o.title))),
  ) ?? null;

const keysOf = (ins: Instrumentation) => Object.keys(ins) as InstrumentKey[];
function groupOf(w: SoloWork): Group | null {
  if (listed.has(w.id) || w.type === "etude" || w.type === "technique" || w.type === "showpiece") return null;
  if (isArrangement(w) && !STANDARD_ARRANGEMENTS.has(w.id)) return null;
  const s = w.instruments as Instrumentation;
  const keys = keysOf(s);
  // a chamber-music instrument for every part: no orchestra, string orchestra, ensemble or continuo
  if (keys.some((k) => !["cello", "piano", "harpsichord", "organ", "violin", "viola", "double-bass", "guitar", "harp"].includes(k))) return null;
  if (Object.values(w.alternatives ?? {}).flat().some((k) => ["orchestra", "string-orchestra", "ensemble"].includes(k))) return null;
  // a keyboard part a cello may play instead is a bass line (the Baroque sonatas published "with piano or cello"): continuo
  if (Object.entries(w.alternatives ?? {}).some(([k, alts]) => KEYBOARD.has(k) && (alts as string[]).includes("cello"))) return null;
  const only = (...ks: string[]) => keys.length === ks.length && ks.every((k) => k in s);
  if (s.cello === 1 && keys.length === 2 && keys.some((k) => KEYBOARD.has(k)) && Object.values(s).every((n) => n === 1)) {
    if (w.type === "sonata") return "sonata";
    return w.type === "duet" || (DUO_TITLE.test(w.title) && (w.minutes ?? 0) >= 8) ? "piano" : null;
  }
  if (s.cello === 1 && keys.length === 2 && Object.values(s).every((n) => n === 1) && (only("cello", "violin") || only("cello", "viola") || only("cello", "double-bass")))
    return "strings";
  if (s.cello === 1 && keys.length === 2 && Object.values(s).every((n) => n === 1) && (only("cello", "guitar") || only("cello", "harp"))) return "plucked";
  if (only("cello") && s.cello === 2) return "cellos";
  if (only("cello", "piano") && s.cello === 2 && s.piano === 1) return "trio";
  return null;
}
/** the part the cello catalogue's level already describes: the solo cello, or the first of two */
const celloPart = (ins: Instrumentation) => ((ins.cello ?? 0) > 1 ? "cello 1" : "cello");

const cmd = process.argv[2];
mkdirSync(join(ROOT, DIR, "to-grade"), { recursive: true });
mkdirSync(join(ROOT, DIR, "grades"), { recursive: true });

if (cmd === "prep") {
  const twins: { cello: string; twin: string }[] = [];
  const items = cello
    .map((w) => ({ w, g: groupOf(w) }))
    .filter((x): x is { w: SoloWork; g: Group } => x.g != null)
    .filter(({ w }) => {
      const t = twinOf(w);
      if (t) twins.push({ cello: `${w.id} ${w.composer}: ${w.title}`, twin: `${t.section} ${t.id} ${t.title}` });
      return !t;
    })
    .sort((a, b) => a.w.composer.localeCompare(b.w.composer) || a.w.id - b.w.id)
    .map(({ w, g }) => {
      const ins = w.instruments as Instrumentation;
      const given = celloPart(ins);
      return {
        key: String(w.id),
        group: g,
        composer: w.composer,
        title: w.title,
        ...(w.arranger ? { arranger: w.arranger } : {}),
        scoring: instrumentList(ins, { alternatives: w.alternatives, optional: w.optional } as never),
        celloLevel: w.level,
        celloPart: given,
        grade: partNames(ins).filter((k) => k !== given),
        catalogueType: w.type,
        minutes: w.minutes ?? 0,
        popularity: w.popularity ?? "",
        set: w.set,
        notes: w.notes,
      };
    });
  // a fresh run replaces the old chunks (the graders' files are kept)
  for (const f of readdirSync(join(ROOT, DIR, "to-grade")).filter((f) => /^d\d+\.json$/.test(f))) unlinkSync(join(ROOT, DIR, "to-grade", f));
  const chunks = Math.ceil(items.length / CHUNK);
  for (let i = 0; i < chunks; i++)
    write(`${DIR}/to-grade/d${String(i + 1).padStart(2, "0")}.json`, { chunk: `d${String(i + 1).padStart(2, "0")}`, items: items.slice(i * CHUNK, (i + 1) * CHUNK) });

  // the graders' calibration: the chamber duo graders' anchors, the cello benchmarks (the cello part's scale) and the
  // violin duos' settled partner levels, the closest thing to the answers asked for here
  const chamberAnchors = read<Record<string, unknown>>("data/chamber/grading/anchors.json");
  const celloAnchors = read<{ celloBenchmarks: string[] }>("data/cello/grading/anchors.json");
  const byViolinId = new Map(violin.map((p) => [p.id, p]));
  const violinDuos = works
    .filter((w) => w.violinId != null && w.partLevels && w.players === 2)
    .map((w) => ({ w, p: byViolinId.get(w.violinId!) }))
    .filter((x): x is { w: ChamberWork; p: Piece } => x.p != null)
    .sort((a, b) => (a.p.popularity === "well-known" ? 0 : 1) - (b.p.popularity === "well-known" ? 0 : 1) || a.w.id - b.w.id)
    .slice(0, 120)
    .sort((a, b) => a.w.level - b.w.level || a.w.composer.localeCompare(b.w.composer))
    .map(({ w }) => `${w.level} | ${w.composer}: ${w.title} (${Object.entries(w.partLevels!).map(([k, v]) => `${k} ${v}`).join(", ")}; hardest: ${w.hardestPart})`);
  write(`${DIR}/to-grade/anchors.json`, {
    levels: chamberAnchors.levels,
    definition: chamberAnchors.definition,
    violinAnchors: chamberAnchors.violinAnchors,
    chamberBenchmarks: chamberAnchors.chamberBenchmarks,
    celloBenchmarks: celloAnchors.celloBenchmarks,
    violinDuos,
  });

  // phase 7's inventory: works other sections own with a cello part, and the cello level each has or lacks
  const ENS = new Set(["orchestra", "string-orchestra", "ensemble"]);
  const line = (id: number, composer: string, title: string, extra: string) => `${id} ${composer}: ${title} — ${extra}`;
  const celloTwins = new Map<number, string>(); // other section's id → the cello record that duplicates it
  for (const w of cello) {
    const t = twinOf(w);
    if (t && Object.keys(w.instruments).length > 1) celloTwins.set(t.id, `${w.id} ${w.title}`);
  }
  const chamberOf = new Map(works.filter((w) => w.violinId != null).map((w) => [w.violinId!, w]));
  const violinDuosHave: string[] = [], violinDuosReady: string[] = [], concertosHave: string[] = [], concertosNeed: string[] = [], disagree: string[] = [];
  for (const p of violin) {
    const ins = p.instruments as Record<string, number>;
    const namesCello = /\bcellos?\b/i.test(p.title) && !/orig\. cello|trans\. for violin/i.test(p.title);
    if (!ins.cello && !namesCello) continue;
    const x = crossListed[String(p.id)];
    const cw = chamberOf.get(p.id);
    const chamberCello = cw?.partLevels?.cello ?? cw?.partLevels?.["cello 1"];
    const twin = celloTwins.get(p.id);
    const players = Object.entries(ins).reduce((n, [k, c]) => n + (ENS.has(k) ? 0 : c), 0);
    const concerto = Object.keys(ins).some((k) => ENS.has(k)) || !ins.cello;
    if (!concerto && players > 2) continue; // the cello one voice among equals: chamber only (decision 1)
    if (x && chamberCello != null && chamberCello !== x.level) disagree.push(line(p.id, p.composer, p.title, `cello section ${x.level}, chamber partLevels ${chamberCello}`));
    if (!concerto) {
      if (x) violinDuosHave.push(line(p.id, p.composer, p.title, `cello ${x.level}`));
      else violinDuosReady.push(line(p.id, p.composer, p.title, chamberCello != null ? `chamber partLevels.cello ${chamberCello}` : "no cello level anywhere"));
    } else if (x) concertosHave.push(line(p.id, p.composer, p.title, `cello ${x.level}${ins.cello ? "" : "; violin scoring has no cello"}`));
    else concertosNeed.push(line(p.id, p.composer, p.title, `${twin ? `duplicated by cello ${twin}; ` : ""}${ins.cello ? "" : `scoring has no cello (${p.accompaniment})`}`));
  }
  const ensembles = works.filter((w) => w.violinId == null && w.celloId == null && w.instruments.cello && keysOf(w.instruments).every((k) => ["cello", "continuo", "percussion", "electronics"].includes(k)));
  write(`${DIR}/cross-listing.json`, {
    note: "Written by scripts/cello/duos.ts prep: works other sections own with a cello part, for phase 7 (docs/cello-plan.md). Ids are the owner's.",
    violinDuosInCello: violinDuosHave,
    violinDuosNotInCello: violinDuosReady,
    concertosInCello: concertosHave,
    concertosNotInCello: concertosNeed,
    celloEnsemblesInCello: ensembles.filter((w) => crossListed[String(w.id)]).map((w) => line(w.id, w.composer, w.title, `cello ${crossListed[String(w.id)].level}`)),
    celloEnsemblesNotInCello: ensembles
      .filter((w) => !crossListed[String(w.id)])
      .map((w) => line(w.id, w.composer, w.title, `${instrumentList(w.instruments)}; chamber level ${w.level}, hardest ${w.hardestPart}`)),
    levelDisagreements: disagree,
    celloRecordsDuplicatingOthers: twins.map((t) => `${t.cello} = ${t.twin}`),
  });

  const by = (g: Group) => items.filter((x) => x.group === g).length;
  console.log(`${items.length} candidates in ${chunks} chunks: ` + GROUPS.map((g) => `${g} ${by(g)}`).join(", "));
  console.log(`${twins.length} candidates left out as duplicates of a violin or chamber record (cross-listing.json)`);
  console.log(
    `cross-listing.json: violin duos ${violinDuosHave.length} in cello, ${violinDuosReady.length} not; concertos ${concertosHave.length} in cello, ` +
      `${concertosNeed.length} not; cello ensembles ${ensembles.filter((w) => crossListed[String(w.id)]).length} in cello, ` +
      `${ensembles.filter((w) => !crossListed[String(w.id)]).length} not; ${disagree.length} level disagreements`,
  );
  process.exit(0);
}

// ---------- the cello section's listing of works other sections own (phase 7) ----------
// What research cross-listed (data/cello/sources.json marks it `crossListed`) stays as the importer made it. The rest
// comes from here: data/cello/cross-listed-extra.json, which scripts/cello/import.ts merges into cross-listed.json.
const ENSEMBLE_PARTS = new Set(["orchestra", "string-orchestra", "ensemble"]);
/**
 * Cello records that were the same work as another section's record (decision 6), dropped through data/cello/exclude.json:
 * the owner's id → the cello record's id, whose blind-graded level (data/cello/grading/levels.json) is the cello part's
 * where the owner has no cello part level of its own.
 */
const TWINS: Record<number, number> = {
  104866: 201518, 4324: 201870, 466: 201902, 5007: 201963, 4864: 202051, 4807: 202314, 4545: 202441, 4847: 202606,
  4595: 202813, 5020: 202648, 4326: 202737,
};
const CONCERTO_CHUNKS = ["xa1", "xb1"]; // data/cello/grading/to-grade: one chunk, under a name per grader
/** violin records with a cello soloist beside the violin, and no cello level yet: graded blind for the cello part */
function concertosToGrade(researched: Set<number>) {
  return violin.filter((p) => {
    const ins = p.instruments as Record<string, number>;
    return (
      ins.cello &&
      Object.keys(ins).some((k) => ENSEMBLE_PARTS.has(k)) &&
      (ins.violin ?? 0) <= 2 && // Vivaldi's concertos for four violins and cello: the cello is one of five, not a principal soloist
      !researched.has(p.id) &&
      TWINS[p.id] == null
    );
  });
}

if (cmd === "concertos") {
  const sources = read<Record<string, { crossListed?: boolean }>>("data/cello/sources.json");
  const researched = new Set(Object.keys(sources).filter((k) => sources[k].crossListed).map(Number));
  const items = concertosToGrade(researched).map((p) => ({
    key: String(p.id),
    composer: p.composer,
    title: p.title,
    kind: !/concert/i.test(p.title) ? "Concert piece" : (p.instruments as Record<string, number>).piano ? "Triple concerto" : "Double concerto",
    // as scripts/cello/grading.ts writes a scoring ("violin, cello, orchestra")
    scoring: Object.entries(p.instruments).map(([k, n]) => ((n ?? 1) > 1 ? `${n} ${k.replace("-", " ")}s` : k.replace("-", " "))).join(", "),
    year: "",
    minutes: p.minutes ?? 0,
    set: p.set ?? "",
    notes: "Grade the CELLO soloist's part (the violin soloist's part is graded elsewhere).",
  }));
  for (const name of CONCERTO_CHUNKS) write(`data/cello/grading/to-grade/${name}.json`, { chunk: name, items });
  console.log(`${items.length} concertos → data/cello/grading/to-grade/${CONCERTO_CHUNKS.join(".json, ")}.json`);
  process.exit(0);
}

if (cmd === "crosslist") {
  const sources = read<Record<string, { crossListed?: boolean }>>("data/cello/sources.json");
  const researched = new Set(Object.keys(sources).filter((k) => sources[k].crossListed).map(Number));
  const graded = readIf<Record<string, { level: number }>>("data/cello/grading/levels.json", {});
  const extra: Record<string, { level: number; type: "duet"; basis: string }> = {};
  const notes: string[] = [];
  const add = (id: number, level: number | undefined, basis: string, label: string) => {
    if (researched.has(id)) return;
    if (level == null) notes.push(`${id} ${label}: no cello level (${basis})`);
    else extra[id] = { level, type: "duet", basis };
  };
  const celloParts = (pl?: Record<string, number>) => {
    const xs = Object.entries(pl ?? {}).filter(([k]) => k === "cello" || k.startsWith("cello ")).map(([, v]) => v);
    return xs.length ? Math.max(...xs) : undefined;
  };
  // violin and cello duos the violin section owns: the cello part's level as the chamber duo graders gave it
  const chamberOf = new Map(works.filter((w) => w.violinId != null).map((w) => [w.violinId!, w]));
  for (const p of violin) {
    const ins = p.instruments as Record<string, number>;
    if (!ins.cello || Object.keys(ins).some((k) => ENSEMBLE_PARTS.has(k)) || Object.values(ins).reduce((a, b) => a + b, 0) !== 2) continue;
    add(p.id, celloParts(chamberOf.get(p.id)?.partLevels), "chamber partLevels", p.title);
  }
  // ensembles of cellos the chamber section owns (alone, with continuo or percussion): the harder cello part, which is
  // the chamber level where a cello part is the hardest (it may include a level for holding the ensemble together)
  for (const w of works) {
    if (w.violinId != null || w.celloId != null || !w.instruments.cello) continue;
    const twin = TWINS[w.id];
    const cellosOnly = Object.keys(w.instruments).every((k) => ["cello", "continuo", "percussion", "electronics"].includes(k));
    if (!cellosOnly && twin == null) continue;
    const fromParts = celloParts(w.partLevels);
    const celloHardest = w.hardestPart === "balanced" || w.hardestPart.startsWith("cello");
    const level = fromParts ?? (celloHardest && cellosOnly ? w.level : twin != null ? graded[twin]?.level : undefined);
    add(w.id, level, fromParts != null ? "chamber partLevels" : celloHardest && cellosOnly ? "chamber level (a cello part is the hardest)" : `cello grading of ${twin}`, w.title);
  }
  // concertos: the twins' blind-graded cello level, then the two blind graders of the concerto chunk
  const gradeFile = (name: string) =>
    new Map(readIf<{ grades: { key: string; level: number }[] }>(`data/cello/grading/grades/${name}.json`, { grades: [] }).grades.map((g) => [g.key, g.level]));
  const [ga, gb] = CONCERTO_CHUNKS.map(gradeFile);
  for (const p of violin) {
    const twin = TWINS[p.id];
    if (twin == null || chamberOf.has(p.id)) continue;
    add(p.id, graded[twin]?.level, `cello grading of ${twin}`, p.title);
  }
  for (const p of concertosToGrade(researched)) {
    const a = ga.get(String(p.id)), b = gb.get(String(p.id));
    if (a == null || b == null) notes.push(`${p.id} ${p.title}: waiting for the graders (${CONCERTO_CHUNKS.join(", ")})`);
    else if (Math.abs(a - b) > 1) notes.push(`${p.id} ${p.title}: graders ${a} and ${b} are two or more apart; settle it by hand`);
    else add(p.id, Math.max(a, b), `blind graders ${a}, ${b}`, p.title);
  }
  write("data/cello/cross-listed-extra.json", Object.fromEntries(Object.entries(extra).sort(([a], [b]) => Number(a) - Number(b))));
  console.log(`${Object.keys(extra).length} works for the cello section to list by id → data/cello/cross-listed-extra.json`);
  if (notes.length) console.log(`not listed yet:\n  ${notes.join("\n  ")}`);
  process.exit(0);
}

interface Grade {
  key: string;
  include: boolean;
  why?: string;
  form?: FormKey;
  parts?: Record<string, number>;
  ensemble?: 0 | 1;
  confidence?: "high" | "medium" | "low";
}
const gradesOf = (prefix: string): Map<string, Grade> => {
  const m = new Map<string, Grade>();
  for (const f of readdirSync(join(ROOT, DIR, "grades")).filter((f) => f.startsWith(prefix) && f.endsWith(".json")))
    for (const g of read<{ grades: Grade[] }>(`${DIR}/grades/${f}`).grades) m.set(g.key, g);
  return m;
};
type Item = { key: string; grade: string[]; celloLevel: number; celloPart: string; [k: string]: unknown };
const allItems = (): Item[] =>
  readdirSync(join(ROOT, DIR, "to-grade"))
    .filter((f) => /^d\d+\.json$/.test(f))
    .sort()
    .flatMap((f) => read<{ items: Item[] }>(`${DIR}/to-grade/${f}`).items);
/** the chamber level and hardest part one grader's answer gives */
const outcome = (g: Grade, it: Item) => {
  const lv: Record<string, number> = { [String(it.celloPart)]: it.celloLevel, ...g.parts };
  const top = Math.max(...Object.values(lv));
  const tops = Object.keys(lv).filter((k) => lv[k] === top);
  return `${Math.min(10, top + (g.ensemble ?? 0))}|${tops.length > 1 ? "balanced" : tops[0]}`;
};
/**
 * A and B disagree in a way that matters: on inclusion, or on the chamber level or hardest part their answers give. Other
 * differences (a part below the cello's a level apart, the form) are settled without a third grader: the higher level, A's form.
 */
const differ = (a: Grade, b: Grade, it: Item) => a.include !== b.include || (a.include && outcome(a, it) !== outcome(b, it));

if (cmd === "third") {
  const A = gradesOf("a"), B = gradesOf("b");
  const items = allItems().filter((it) => A.has(it.key) && B.has(it.key) && differ(A.get(it.key)!, B.get(it.key)!, it));
  for (let i = 0; i * CHUNK < items.length; i++)
    write(`${DIR}/to-grade/c${String(i + 1).padStart(2, "0")}.json`, { chunk: `c${String(i + 1).padStart(2, "0")}`, items: items.slice(i * CHUNK, (i + 1) * CHUNK) });
  console.log(`${items.length} items for a third grader in ${Math.ceil(items.length / CHUNK)} chunks`);
  process.exit(0);
}

if (cmd === "apply") {
  const A = gradesOf("a"), B = gradesOf("b"), C = gradesOf("c");
  const median = (xs: number[]) => [...xs].sort((x, y) => x - y)[Math.floor(xs.length / 2)];
  const majority = <T>(xs: T[]) => {
    const n = new Map<T, number>();
    xs.forEach((x) => n.set(x, (n.get(x) ?? 0) + 1));
    return [...n].sort((x, y) => y[1] - x[1])[0][0];
  };
  const registry = read<Record<string, number>>("data/chamber/id-registry.json");
  let nextId = Math.max(...Object.values(registry), ...works.map((w) => w.id)) + 1;
  const byId = new Map(cello.map((w) => [String(w.id), w]));
  const items = allItems();
  // re-running replaces the entries this script made before for these works, and leaves every other work as it was
  const graded = new Set(items.map((it) => Number(it.key)));
  const kept = works.filter((w) => w.celloId == null || !graded.has(w.celloId));
  const keptIds = new Set(kept.map((w) => w.id));
  const added: ChamberWork[] = [];
  const result: Record<string, unknown> = {};
  const missing: string[] = [];
  const problems: string[] = [];
  for (const it of items) {
    const a = A.get(it.key), b = B.get(it.key), c = C.get(it.key);
    if (!a || !b || (differ(a, b, it) && !c)) {
      missing.push(it.key);
      continue;
    }
    const gs = c ? [a, b, c] : [a, b];
    const include = majority(gs.map((g) => g.include));
    const yes = gs.filter((g) => g.include);
    if (!include) {
      result[it.key] = { include: false, why: gs.find((g) => !g.include)?.why ?? "" };
      continue;
    }
    const w = byId.get(it.key);
    if (!w) {
      problems.push(`${it.key}: no longer in data/cello/works.json (run prep again)`);
      continue;
    }
    const ins = w.instruments as Instrumentation;
    // the cello part's level as the cello catalogue has it now, not as it stood at prep
    const partLevels: Record<string, number> = { [celloPart(ins)]: w.level };
    // the median of three, or of two the higher
    for (const k of it.grade) {
      const lv = yes.map((g) => g.parts?.[k]).filter((x): x is number => x != null);
      if (!lv.length) problems.push(`${it.key}: no grader gave the ${k} part a level`);
      else partLevels[k] = median(lv);
    }
    const top = Math.max(...Object.values(partLevels));
    const hardest = Object.keys(partLevels).filter((k) => partLevels[k] === top);
    const ensemble = majority(yes.map((g) => g.ensemble ?? 0));
    const form = majority(yes.map((g) => g.form ?? "work")); // with two graders who differ: A's
    const confidence = majority(yes.map((g) => g.confidence ?? "medium"));
    // keyed by the cello id, which never changes: "composer|title" would collide with the violin duos ("Sonata No. 1"),
    // and the cello fact-check still corrects titles
    const regKey = `cello:${w.id}`;
    const id = registry[regKey] ?? nextId++;
    if (keptIds.has(id)) {
      problems.push(`${it.key}: the chamber registry's id ${id} for "${regKey}" belongs to another chamber work`);
      continue;
    }
    registry[regKey] = id;
    added.push({
      id, // a chamber id, never shown: the build lists the work under its cello id
      composer: w.composer,
      title: w.title,
      ...(w.arranger ? { arranger: w.arranger } : {}),
      formation: formationFor(ins),
      instruments: ins,
      ...(w.alternatives ? { alternatives: w.alternatives as ChamberWork["alternatives"] } : {}),
      ...(w.optional ? { optional: w.optional as ChamberWork["optional"] } : {}),
      players: playersFor(ins),
      form,
      level: Math.min(10, top + ensemble),
      hardestPart: hardest.length > 1 ? "balanced" : hardest[0],
      partLevels,
      year: w.year,
      minutes: w.minutes ? Math.round(w.minutes) : null,
      set: w.set,
      notes: "", // the build shows the cello record's notes
      popularity: w.popularity,
      mode: w.mode,
      pace: w.pace,
      character: w.character,
      celloId: w.id, // the build takes the id, address, IMSLP page and recording from the cello record
    });
    result[it.key] = { include: true, partLevels, ensemble, form, confidence, graders: gs.length };
  }
  if (missing.length) {
    console.error(`${missing.length} items lack grades (run the graders, then \`third\`, first): ${missing.slice(0, 10).join(", ")}…`);
    process.exit(1);
  }
  if (problems.length) {
    console.error(`${problems.length} problem(s), nothing written:\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  write("data/chamber/works.json", [...kept, ...added]);
  write("data/chamber/id-registry.json", registry);
  write(`${DIR}/result.json`, result);
  const raised = added.filter((w) => w.level > byId.get(String(w.celloId))!.level).length;
  console.log(`${added.length} cello duos added (${raised} with a chamber level above the cello level), ${Object.keys(result).length - added.length} left out`);
  console.log("Next: npx tsx scripts/chamber/check.ts, then scripts/build-chamber.ts and scripts/build-cello.ts");
  process.exit(0);
}

throw new Error("usage: duos.ts prep | third | apply");
