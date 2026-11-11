/**
 * The modern track's slices (docs/cello-plan.md, phase 4): composers IMSLP barely covers, cut by region for research
 * subagents (brief: data/cello/modern/AGENT_BRIEF.md).
 *
 * Who: every composer the site already has who died after 1949 or is living (the violin and chamber sections researched
 * them, and most wrote for the cello too), plus the names in data/cello/modern/extra-composers.json (cello composers the
 * site does not have). Composers who died between 1950 and 1971 are in because their cello works are often missing from
 * IMSLP's cello categories although the curation slices covered what IMSLP holds.
 *
 * Reads   data/build/catalogue.json, data/chamber/composers.json, data/cello/works.json, data/cello/modern/extra-composers.json
 *         data/cache/cello-triage/<slug>.json    recording and work-list lookups made ahead (scripts/cello/triage.py --list)
 * Writes  data/cello/modern/groups.json          the slices
 *         data/cello/modern/composers.txt        one name per line, for triage.py --list
 *         data/cello/modern/input/<slice>.json   (git-ignored)
 *
 *   npx tsx scripts/cello/modern_slices.ts
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { ChamberComposer } from "../../lib/chamber/types";
import type { SoloWork } from "../../lib/solo/types";
import type { Catalogue } from "../../lib/types";

const ROOT = join(__dirname, "..", "..");
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const DIR = join(ROOT, "data/cello/modern");
const CAP = 45;

const violin = (read("data/build/catalogue.json") as Catalogue).pieces;
const chamberComposers: Record<string, ChamberComposer> = read("data/chamber/composers.json");
const works: SoloWork[] = read("data/cello/works.json");
const extra: Record<string, string[]> = existsSync(join(DIR, "extra-composers.json")) ? read("data/cello/modern/extra-composers.json") : {};

interface Who {
  name: string;
  dates: string;
  nationality: string;
  inCatalogue: boolean;
  region: string;
}
const REGIONS: [RegExp, string][] = [
  [/American|Cuban-American|Puerto/, "usa"],
  [/Canadian|Mexican|Argentin|Brazil|Cuban|Chilean|Venezuel|Uruguay|Colombian|Peruvian|Costa Rican|Guatemal|Bolivian/, "americas"],
  [/British|English|Scottish|Welsh|Irish|Australian|New Zealand|South African/, "britain"],
  [/French|Belgian|Swiss|Luxemb/, "france"],
  [/German|Austrian|Dutch|Flemish/, "german"],
  [/Norwegian|Swedish|Danish|Finnish|Icelandic|Estonian|Latvian|Lithuanian/, "nordic-baltic"],
  [/Russian|Soviet|Ukrainian|Georgian|Armenian|Azerbaijani|Belarus|Uzbek|Kazakh|Tatar/, "russia"],
  [/Polish|Czech|Slovak|Hungarian|Romanian|Bulgarian|Serbian|Croatian|Slovenian|Bosnian|Macedonian|Albanian|Greek|Turkish/, "central-east"],
  [/Italian|Spanish|Portuguese|Catalan|Maltese/, "south"],
];
const regionOf = (nat: string) => REGIONS.find(([re]) => re.test(nat))?.[1] ?? "asia-other";

const who = new Map<string, Who>();
const add = (name: string, dates: string, nationality: string, inCatalogue: boolean, region?: string) => {
  if (who.has(name)) return;
  const d = dates.trim();
  const living = /^b\.|[–-]\s*$/.test(d);
  const death = living ? 9999 : Number(d.match(/(\d{4})\D*$/)?.[1] ?? 0);
  if (inCatalogue && death <= 1949) return;
  who.set(name, { name, dates: d, nationality, inCatalogue, region: region ?? regionOf(nationality) });
};
for (const p of violin) add(p.composer, p.dates, p.nationality, true);
for (const [c, v] of Object.entries(chamberComposers)) add(c, v.dates, v.nationality, true);
for (const [region, names] of Object.entries(extra)) if (region !== "_about") for (const n of names) add(n, "", "", false, region);

const mine = new Map<string, { id: number; title: string }[]>();
for (const w of works) mine.set(w.composer, [...(mine.get(w.composer) ?? []), { id: w.id, title: w.title }]);

// slices that already have an output keep their name and composers
const groupsFile = join(DIR, "groups.json");
const prev: Record<string, string[]> = existsSync(groupsFile) ? read("data/cello/modern/groups.json").slices : {};
const outDir = join(DIR, "out");
const done = new Set((existsSync(outDir) ? readdirSync(outDir) : []).map((f) => f.replace(/\.json$/, "")).filter((n) => prev[n]));
const pinned = new Set([...done].flatMap((n) => prev[n]));

const slices: Record<string, string[]> = {};
for (const n of done) slices[n] = prev[n];
const taken = new Set([...done].map((n) => n.split("_")[0]));
let counter = 0;
const byRegion = new Map<string, Who[]>();
for (const w of who.values()) if (!pinned.has(w.name)) byRegion.set(w.region, [...(byRegion.get(w.region) ?? []), w]);
for (const [region, list] of [...byRegion].sort((a, b) => a[0].localeCompare(b[0]))) {
  // composers who already have cello works first (they certainly wrote for the cello), then by name
  list.sort((a, b) => (mine.get(b.name)?.length ?? 0) - (mine.get(a.name)?.length ?? 0) || a.name.localeCompare(b.name));
  const parts = Math.ceil(list.length / CAP);
  const size = Math.ceil(list.length / parts);
  for (let i = 0; i < parts; i++) {
    do counter++;
    while (taken.has(`x${String(counter).padStart(2, "0")}`));
    slices[`x${String(counter).padStart(2, "0")}_${region}${parts > 1 ? `-${i + 1}` : ""}`] = list.slice(i * size, (i + 1) * size).map((w) => w.name);
  }
}
mkdirSync(join(DIR, "input"), { recursive: true });
mkdirSync(outDir, { recursive: true });
writeFileSync(groupsFile, JSON.stringify({ _about: "Modern-track slices (scripts/cello/modern_slices.ts): composers who died after 1949 or are living, by region.", slices }, null, 1) + "\n");
writeFileSync(join(DIR, "composers.txt"), [...who.keys()].sort().join("\n") + "\n");
const slug = (s: string) => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const triage = (name: string) => {
  const f = join(ROOT, "data/cache/cello-triage", `${slug(name)}.json`);
  return existsSync(f) ? JSON.parse(readFileSync(f, "utf8")) : null;
};
for (const [slice, names] of Object.entries(slices)) {
  if (done.has(slice)) continue;
  writeFileSync(
    join(DIR, "input", `${slice}.json`),
    JSON.stringify(
      {
        slice,
        composers: names.map((n) => {
          const w = who.get(n)!;
          const t = triage(n);
          return {
            name: n,
            dates: w?.dates ?? "",
            nationality: w?.nationality ?? "",
            inCatalogue: w?.inCatalogue ?? false,
            existing: mine.get(n) ?? [],
            lookups: t ? { deezer: t.deezer, musicbrainz: t.musicbrainz, apple: t.apple } : null,
          };
        }),
      },
      null,
      1,
    ) + "\n",
  );
}
console.log(`${who.size} composers in ${Object.keys(slices).length} slices: ${Object.entries(slices).map(([k, v]) => `${k} (${v.length})`).join(", ")}`);
