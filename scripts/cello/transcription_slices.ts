/**
 * The transcription track's slices (docs/cello-plan.md, phase 4): IMSLP's arrangement leads cut by composer for
 * research subagents (brief: data/cello/transcriptions/AGENT_BRIEF.md).
 *
 * Reads   data/cello/census/arrangements.jsonl   pages that only have an arrangement for cello
 *         data/cello/census/candidates.jsonl     … and pages with an original cello scoring that also carry one
 *         data/cello/works.json                  arrangements the section already holds
 * Writes  data/cello/transcriptions/groups.json, data/cello/transcriptions/input/<slice>.json (git-ignored)
 *
 *   npx tsx scripts/cello/transcription_slices.ts [slices]
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { SoloWork } from "../../lib/solo/types";

const ROOT = join(__dirname, "..", "..");
const jsonl = <T>(p: string): T[] => readFileSync(join(ROOT, p), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as T);
interface Lead {
  composer: string;
  title: string;
  arrGroups: string[];
  arrs?: { heading: string; arrangers: string[]; nfiles: number }[];
  signals: string[];
}
const leads = [...jsonl<Lead>("data/cello/census/arrangements.jsonl"), ...jsonl<Lead>("data/cello/census/candidates.jsonl").filter((c) => c.arrGroups.length)]
  .filter((l) => !/^(Anonymous|Various|Traditional)$/.test(l.composer))
  .sort((a, b) => a.composer.localeCompare(b.composer) || a.title.localeCompare(b.title));
const works: SoloWork[] = JSON.parse(readFileSync(join(ROOT, "data/cello/works.json"), "utf8"));
const existing = works.filter((w) => w.arranger || /\(arr\./.test(w.title));
const known = new Set<string>([
  ...(JSON.parse(readFileSync(join(ROOT, "data/build/catalogue.json"), "utf8")).pieces as { composer: string }[]).map((p) => p.composer),
  ...Object.keys(JSON.parse(readFileSync(join(ROOT, "data/chamber/composers.json"), "utf8"))),
  ...Object.keys(JSON.parse(readFileSync(join(ROOT, "data/cello/composers.json"), "utf8"))),
]);

const n = Number(process.argv[2]) || 5;
const target = leads.length / n;
const slices: Lead[][] = [[]];
for (const l of leads) {
  const cur = slices[slices.length - 1];
  // a composer is never split across slices
  if (cur.length >= target && cur[cur.length - 1].composer !== l.composer && slices.length < n) slices.push([]);
  slices[slices.length - 1].push(l);
}
const DIR = join(ROOT, "data/cello/transcriptions");
mkdirSync(join(DIR, "input"), { recursive: true });
mkdirSync(join(DIR, "out"), { recursive: true });
const ARRANGERS = ["Casals", "Cassadó", "Piatigorsky", "Feuermann", "Fournier", "Rose", "Starker", "Rostropovich", "Shafran", "Maisky", "Isserlis", "Piatti", "Grützmacher", "Popper", "Davydov", "Klengel", "Becker", "Delsart", "Salmon", "Bazelaire", "Maréchal", "Tortelier", "Gendron", "Navarra", "Stutschewsky", "Silva", "Trowell", "Squire"];
const groups: Record<string, { composers: number; leads: number; from: string; to: string }> = {};
slices.forEach((s, i) => {
  const surname = (c: string) => c.split(",")[0].normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]+/g, "").slice(0, 5);
  const name = `a${String(i + 1).padStart(2, "0")}_${surname(s[0].composer)}-${surname(s[s.length - 1].composer)}`;
  const composers = new Set(s.map((l) => l.composer));
  groups[name] = { composers: composers.size, leads: s.length, from: s[0].composer, to: s[s.length - 1].composer };
  writeFileSync(
    join(DIR, "input", `${name}.json`),
    JSON.stringify(
      {
        slice: name,
        arrangers: ARRANGERS,
        composers: [...composers].map((name) => ({ name, inCatalogue: known.has(name) })),
        leads: s.map((l) => ({ composer: l.composer, title: l.title, arrGroups: l.arrGroups, arrs: (l.arrs ?? []).map((a) => ({ heading: a.heading, arrangers: a.arrangers })), recorded: l.signals.includes("recorded") })),
        existing: existing.filter((w) => composers.has(w.composer)).map((w) => ({ id: w.id, composer: w.composer, title: w.title, arranger: w.arranger })),
      },
      null,
      1,
    ) + "\n",
  );
});
writeFileSync(join(DIR, "groups.json"), JSON.stringify(groups, null, 1) + "\n");
console.log(`${leads.length} leads in ${slices.length} slices: ${Object.entries(groups).map(([k, v]) => `${k} (${v.leads})`).join(", ")}`);
