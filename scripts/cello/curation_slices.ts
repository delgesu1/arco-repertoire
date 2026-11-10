/**
 * Cello curation plan (docs/cello-plan.md, phase 3): cut the census candidates into composer slices for research
 * subagents (brief: data/cello/curation/AGENT_BRIEF.md), and on request write each slice's input file.
 *
 * Reads   data/cello/census/candidates.jsonl, arrangements.jsonl   (scripts/cello/imslp_census.ts)
 *         data/cello/benchmarks/proposed.json, data/build/catalogue.json, data/chamber/works.json, data/chamber/composers.json
 *         data/cache/cello-triage/<composer>.json      recording lookups made ahead for the tail (scripts/cello/triage.py)
 * Writes  data/cello/curation/groups.json              the slices: kind, composers, sizes
 *         data/cello/curation/input/<slice>.json       with --inputs: what one agent gets (not in git)
 *
 *   npx tsx scripts/cello/curation_slices.ts [--inputs]
 *
 * Kinds: core (three or more works IMSLP links to a commercial recording, a benchmark composer, or one of CORE_EXTRA):
 * full curation and a gap check against a standard work list · mid (one or two such works): full curation · tail
 * (none): triage, one recording check per composer first, then only the works that might pass the floor · modern
 * (died after 1955 or living): left to the phase-4 modern track, which gets their IMSLP candidates too. Studies,
 * methods and exercises are left to the phase-4 technical track.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ChamberComposer, ChamberWork } from "../../lib/chamber/types";
import type { Catalogue } from "../../lib/types";

const ROOT = join(__dirname, "..", "..");
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const jsonl = <T>(p: string): T[] => readFileSync(join(ROOT, p), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as T);

interface Cand {
  composer: string;
  title: string;
  era: string;
  groups: string[];
  arrGroups: string[];
  works: number;
  year: number | null;
  signals: string[];
  flags: string[];
  violinId?: number;
  chamberId?: number;
  [k: string]: unknown;
}
const all = jsonl<Cand>("data/cello/census/candidates.jsonl");
const candidates = all.filter((c) => !c.flags.includes("technical"));
const technical = all.filter((c) => c.flags.includes("technical"));
const leads = jsonl<Cand>("data/cello/census/arrangements.jsonl");
const benchmarks: { key: string; composer: string; title: string; proposed: number }[] = read("data/cello/benchmarks/proposed.json");
const violin = (read("data/build/catalogue.json") as Catalogue).pieces;
const chamber: ChamberWork[] = read("data/chamber/works.json");
const chamberComposers: Record<string, ChamberComposer> = read("data/chamber/composers.json");

const CAPACITY = { core: 100, mid: 200, tail: 450, modern: 120 } as const;
type Kind = keyof typeof CAPACITY;
const ERA_ORDER = ["early-music", "baroque", "classical", "early-romantic", "late-romantic", "20th-century", "contemporary", "unknown"];
const ANON = /^(Anonymous|Various|Traditional)$/;
/** standard cello composers whose recordings IMSLP under-counts: core all the same, so that their slices run the gap check */
const CORE_EXTRA = new Set([
  "Romberg, Bernhard", "Goltermann, Georg", "Klengel, Julius", "Grützmacher, Friedrich", "Servais, Adrien-François", "Davydov, Karl",
  "Fitzenhagen, Wilhelm", "Franchomme, Auguste", "Piatti, Alfredo", "Dotzauer, Friedrich", "Kummer, Friedrich August", "Lee, Sebastian",
  "Duport, Jean-Louis", "Duport, Jean-Pierre", "Bréval, Jean-Baptiste", "Cossmann, Bernhard", "Becker, Hugo", "Squire, William Henry",
  "Trowell, Arnold", "Goens, Daniel van", "Offenbach, Jacques", "Lanzetti, Salvatore", "Cervetto, Giacobbe", "Geminiani, Francesco",
  "Porpora, Nicola", "Platti, Giovanni Benedetto", "Leo, Leonardo", "Dall'Abaco, Joseph", "Jacchini, Giuseppe Maria", "Berteau, Martin",
  "Kraft, Anton", "Danzi, Franz", "Wagenseil, Georg Christoph", "Pleyel, Ignaz", "Reicha, Anton", "Ries, Ferdinand", "Hummel, Johann Nepomuk",
  "Onslow, George", "Moscheles, Ignaz", "Rubinstein, Anton", "Reinecke, Carl", "Raff, Joachim", "Volkmann, Robert", "Molique, Bernhard",
  "Lindner, August", "Albert, Eugen d'", "Dohnányi, Ernő", "Enescu, George", "Rimsky-Korsakov, Nikolai", "Arensky, Anton", "Sibelius, Jean",
  "Janáček, Leoš", "Pfitzner, Hans", "Busoni, Ferruccio", "Delius, Frederick", "Stanford, Charles Villiers", "Widor, Charles-Marie",
  "Vierne, Louis", "Magnard, Albéric", "Massenet, Jules", "Godard, Benjamin", "Kiel, Friedrich", "Herzogenberg, Heinrich von", "Fuchs, Robert",
  "Röntgen, Julius", "Gernsheim, Friedrich", "Thuille, Ludwig", "Zemlinsky, Alexander von", "Juon, Paul", "Gretchaninov, Alexander",
  "Hensel, Fanny", "Alkan, Charles-Valentin", "Lachner, Franz Paul", "Cui, César", "Sinding, Christian", "Huré, Jean",
  "Bantock, Granville", "Tovey, Donald Francis", "Foote, Arthur", "Herbert, Victor", "Stiastny, Bernard", "Merk, Joseph",
  "Lübeck, Louis", "Fischer, Adolphe", "Hollman, Joseph", "Popper, David",
]);

// ---------- composers ----------
const deathYear = new Map<string, number | null>();
const dates = new Map<string, string>();
for (const p of violin) if (p.dates && !dates.has(p.composer)) dates.set(p.composer, p.dates);
for (const [c, v] of Object.entries(chamberComposers)) if (v.dates && !dates.has(c)) dates.set(c, v.dates);
for (const [c, d] of dates) {
  const living = /^b\.|–\s*$|[–-]$/.test(d.trim());
  const m = d.match(/(\d{4})\D*$/);
  deathYear.set(c, living ? null : m ? Number(m[1]) : null);
}
const benchmarkComposers = new Set(benchmarks.map((b) => b.composer));
interface Stat {
  name: string;
  works: number;
  pages: number;
  recorded: number;
  uploads: number;
  era: string;
  latest: number;
}
const stats = new Map<string, Stat>();
for (const c of candidates) {
  if (!c.works) continue;
  const s = stats.get(c.composer) ?? stats.set(c.composer, { name: c.composer, works: 0, pages: 0, recorded: 0, uploads: 0, era: c.era, latest: 0 }).get(c.composer)!;
  s.works += c.works;
  s.pages++;
  if (c.signals.includes("recorded")) s.recorded += c.works;
  if (c.signals.includes("not-public-domain")) s.uploads++;
  if (c.year) s.latest = Math.max(s.latest, c.year);
}
for (const s of stats.values()) {
  const eras = new Map<string, number>();
  for (const c of candidates) if (c.composer === s.name) eras.set(c.era, (eras.get(c.era) ?? 0) + Math.max(1, c.works));
  s.era = [...eras].sort((a, b) => b[1] - a[1])[0][0];
}
/** a composer the site already knows who died after 1971 or is living: IMSLP barely covers them, so their work list
 * comes from publishers (phase 4), which gets their IMSLP candidates too. A composer the site does not know stays
 * here: living uploaders go through the tail's triage like anyone else */
const isModern = (s: Stat) => {
  if (!dates.has(s.name)) return false;
  const d = deathYear.get(s.name);
  return d == null || d > 1971;
};
const kindOf = (s: Stat): Kind =>
  ANON.test(s.name)
    ? "tail"
    : isModern(s)
      ? "modern"
      : s.recorded >= 3 || benchmarkComposers.has(s.name) || CORE_EXTRA.has(s.name)
        ? "core"
        : s.recorded >= 1
          ? "mid"
          : "tail";
for (const c of CORE_EXTRA) if (!stats.has(c)) console.error(`CORE_EXTRA: ${c} has no candidates (check the spelling against candidates.jsonl)`);

// ---------- slices ----------
interface Slice {
  slice: string;
  kind: Kind;
  era: string;
  works: number;
  recorded: number;
  composers: string[];
}
const slug = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
const surname = (n: string) => slug(n.split(",")[0]);

// slices that already have an agent's output keep their name and composers when this script runs again
const groupsFile = join(ROOT, "data/cello/curation/groups.json");
const prev: Record<string, Slice> = existsSync(groupsFile) ? JSON.parse(readFileSync(groupsFile, "utf8")).slices : {};
const outDir = join(ROOT, "data/cello/curation/out");
const doneNames = new Set((existsSync(outDir) ? readdirSync(outDir) : []).map((f) => f.replace(/\.json$/, "")).filter((n) => prev[n]));
const pinned = new Set([...doneNames].flatMap((n) => prev[n].composers));

const slices: Slice[] = [];
for (const kind of ["core", "mid", "tail"] as const) {
  const cap = CAPACITY[kind];
  const group = [...stats.values()].filter((s) => kindOf(s) === kind && !pinned.has(s.name));
  group.sort(
    (a, b) =>
      ERA_ORDER.indexOf(a.era) - ERA_ORDER.indexOf(b.era) ||
      (kind === "tail" ? a.name.localeCompare(b.name) : b.recorded - a.recorded || b.works - a.works || a.name.localeCompare(b.name)),
  );
  let cur: Slice | null = null;
  for (const s of group) {
    // eras are kept together except in the tail, where a slice just fills up
    const fits = cur && (kind !== "core" || cur.era === s.era) && cur.works + s.works <= cap;
    if (!fits) {
      cur = { slice: "", kind, era: s.era, works: 0, recorded: 0, composers: [] };
      slices.push(cur);
    }
    cur!.composers.push(s.name);
    cur!.works += s.works;
    cur!.recorded += s.recorded;
  }
}
// a slice under a quarter of the capacity joins the slice before it (same kind)
for (let i = slices.length - 1; i > 0; i--) {
  const [p, s] = [slices[i - 1], slices[i]];
  if (s.kind === p.kind && s.works < CAPACITY[s.kind] / 4) {
    p.composers.push(...s.composers);
    p.works += s.works;
    p.recorded += s.recorded;
    if (p.era !== s.era && !p.era.endsWith(`+${s.era}`)) p.era = `${p.era}+${s.era}`;
    slices.splice(i, 1);
  }
}
const LETTER: Record<Kind, string> = { core: "c", mid: "m", tail: "t", modern: "x" };
const counters: Record<Kind, number> = { core: 0, mid: 0, tail: 0, modern: 0 };
const taken = new Set([...doneNames].map((n) => n.split("_")[0]));
for (const s of slices) {
  do counters[s.kind]++;
  while (taken.has(`${LETTER[s.kind]}${String(counters[s.kind]).padStart(2, "0")}`));
  const n = String(counters[s.kind]).padStart(2, "0");
  const label =
    s.kind !== "core"
      ? `${s.era.split("+")[0]}-${surname(s.composers[0]).slice(0, 4)}-${surname(s.composers[s.composers.length - 1]).slice(0, 4)}`
      : s.composers.slice(0, 3).map(surname).join("-");
  s.slice = `${LETTER[s.kind]}${n}_${label}`;
}
slices.push(...[...doneNames].map((n) => ({ ...prev[n], slice: n })));
slices.sort((a, b) => a.slice.localeCompare(b.slice, "en", { numeric: true }));

const of = (k: Kind) => slices.filter((s) => s.kind === k);
const groups = {
  _about:
    "Composer slices for the cello curation agents (data/cello/curation/AGENT_BRIEF.md), generated by scripts/cello/curation_slices.ts from the census. " +
    "works = IMSLP repertoire works of the slice (studies are left to the technical track); recorded = works IMSLP links to a commercial recording. " +
    "A slice whose output is in data/cello/curation/out/ keeps its name and composers when this script runs again.",
  summary: Object.fromEntries(
    (["core", "mid", "tail"] as const).map((k) => [
      k,
      { slices: of(k).length, composers: of(k).reduce((n, s) => n + s.composers.length, 0), works: of(k).reduce((n, s) => n + s.works, 0), recorded: of(k).reduce((n, s) => n + s.recorded, 0) },
    ]),
  ),
  // known composers who died after 1971 or are living, with their IMSLP works: the phase-4 modern track takes them
  modern: [...stats.values()].filter((s) => kindOf(s) === "modern").sort((a, b) => a.name.localeCompare(b.name)).map((s) => ({ name: s.name, works: s.works, recorded: s.recorded })),
  slices: Object.fromEntries(slices.map((s) => [s.slice, { ...(doneNames.has(s.slice) ? { done: true } : {}), kind: s.kind, era: s.era, works: s.works, recorded: s.recorded, composers: s.composers }])),
};
mkdirSync(join(ROOT, "data/cello/curation"), { recursive: true });
writeFileSync(groupsFile, JSON.stringify(groups, null, 1) + "\n");
console.log(JSON.stringify(groups.summary));

// ---------- inputs ----------
if (process.argv.includes("--inputs")) {
  const inDir = join(ROOT, "data/cello/curation/input");
  rmSync(inDir, { recursive: true, force: true });
  mkdirSync(inDir, { recursive: true });
  const triageDir = join(ROOT, "data/cache/cello-triage");
  const triageOf = (name: string) => {
    const f = join(triageDir, `${slug(name)}.json`);
    return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : undefined;
  };
  const hasCello = (ins: Record<string, number> | undefined) => !!ins && "cello" in ins;
  for (const s of slices) {
    if (doneNames.has(s.slice)) continue;
    const names = new Set(s.composers);
    const strip = (c: Cand) => {
      const { composer, era, ...rest } = c;
      void era;
      return { composer, ...rest };
    };
    const input = {
      slice: s.slice,
      kind: s.kind,
      composers: s.composers.map((name) => {
        const st = stats.get(name)!;
        return {
          name,
          dates: dates.get(name) ?? "",
          works: st.works,
          recorded: st.recorded,
          core: s.kind === "core" || s.kind === "modern",
          inCatalogue: dates.has(name),
          ...(s.kind === "tail" ? { triage: triageOf(name) ?? null } : {}),
        };
      }),
      candidates: candidates.filter((c) => names.has(c.composer)).map(strip),
      // their studies and methods on IMSLP: listed so that nobody researches them here (the technical track does)
      technicalPages: technical.filter((c) => names.has(c.composer)).map((c) => c.title),
      // pages where IMSLP holds an arrangement for cello of one of their other works: leads for the arrangement rule
      arrangementLeads:
        s.kind === "tail"
          ? []
          : leads.filter((c) => names.has(c.composer)).map((c) => ({ title: c.title, arrGroups: c.arrGroups, arrs: c.arrs, signals: c.signals })),
      benchmarks: benchmarks.filter((b) => names.has(b.composer)),
      violin: violin
        .filter((p) => names.has(p.composer) && (hasCello(p.instruments as Record<string, number>) || /cello/i.test(`${p.title} ${p.accompaniment}`)))
        .map((p) => ({ id: p.id, title: p.title, level: p.level, type: p.type, accompaniment: p.accompaniment, imslpPage: p.imslpPage })),
      chamber: chamber
        .filter((w) => names.has(w.composer) && hasCello(w.instruments as Record<string, number>) && (w.players <= 2 || w.formation === "same-instrument"))
        .map((w) => ({ id: w.id, title: w.title, level: w.level, formation: w.formation, instruments: w.instruments, imslpPage: w.imslpPage })),
    };
    writeFileSync(join(inDir, `${s.slice}.json`), JSON.stringify(input, null, 1) + "\n");
  }
  console.log(`inputs written for ${slices.filter((s) => !doneNames.has(s.slice)).length} slices`);
}
