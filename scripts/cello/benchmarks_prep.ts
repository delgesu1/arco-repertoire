/**
 * The blind graders' file for the cello benchmarks (docs/cello-plan.md, phase 1): the works without their proposed
 * levels, the scale, what a level means for a cello work, and the anchors that fix the scale (violin works with their
 * settled levels, and cello parts the chamber graders already graded).
 *
 * Reads   data/cello/benchmarks/proposed.json, data/build/catalogue.json, data/source/levels.json
 * Writes  data/cello/benchmarks/to-grade.json
 *
 *   npx tsx scripts/cello/benchmarks_prep.ts
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Catalogue } from "../../lib/types";
import { SOLO } from "../../lib/solo/config";
import { soloVocab } from "../../lib/solo/vocab";
import { CHARACTER, PACE } from "../../lib/vocab";

const { typeSingular } = soloVocab(SOLO.cello);

const ROOT = join(__dirname, "..", "..");
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const violin = (read("data/build/catalogue.json") as Catalogue).pieces;
const works: { key: string; composer: string; title: string; arranger?: string; type: string; instruments: Record<string, number>; alternatives?: Record<string, string[]>; year: string; minutes: number | null; set: string | null }[] =
  read("data/cello/benchmarks/proposed.json");

// violin works every string player knows, across the scale: they say what each level means
const ANCHORS = [
  /^Rieding.*Op\. 35/, /^Seitz.*No\. 2/, /^Vivaldi.*Op\. 3 No\. 6/, /^Wohlfahrt.*Op\. 45/, /^Accolay.*No\. 1/, /^Kayser.*Op\. 20/, /^Kreutzer.*No\. (2|13|8|32|42) /,
  /^Bach, Johann Sebastian.*Concerto in A minor/, /^Elgar.*Salut d'amour/, /^Fauré.*(Berceuse|Après un rêve)/, /^Handel.*Sonata in (F|D) major, HWV 37[01]/,
  /^Mazas.*Op\. 36 Book [123]/, /^Dvořák.*(Sonatina in G|Romance in F minor|Concerto in A minor)/, /^Haydn.*Concerto in (G|C) major/, /^Massenet.*Méditation/,
  /^Mozart.*Sonata in (E minor, K\. 304|B-flat major, K\. 378|B-flat major, K\. 454)/, /^Schubert.*Sonatina No\. 1/, /^Tchaikovsky.*(Mélodie|Sérénade mélancolique|Valse-Scherzo|Concerto in D)/,
  /^Beethoven.*(Romance No\. 2|Sonata No\. 5 in F|Sonata No\. 7 in C minor|Sonata No\. 9|Concerto in D major)/, /^Corelli.*La Folia/, /^Kreisler.*(Liebesleid|Praeludium|Tambourin chinois)/,
  /^Monti.*Csárdás/, /^Rachmaninoff.*Vocalise/, /^Kabalevsky.*Concerto in C/, /^Mozart.*Concerto No\. [35] /, /^Rode.*Caprice No\. 1 /, /^Schumann.*Sonata No\. 1/,
  /^Wieniawski.*(Légende|Concerto No\. 2|Scherzo-Tarantelle|Polonaise brillante No\. 2)/, /^Bach, Johann Sebastian.*(Partita No\. [23]|Sonata No\. 1) for Solo Violin.*complete/,
  /^Barber.*Concerto/, /^Bloch.*Nigun/, /^Brahms.*(Sonata No\. [13] |Concerto in D)/, /^Bruch.*Concerto No\. 1/, /^Fauré.*Sonata No\. 1/, /^Franck.*Sonata in A/,
  /^Mendelssohn.*Concerto in E minor/, /^Saint-Saëns.*(Concerto No\. 3|Havanaise|Introduction and Rondo)/, /^Vitali.*Chaconne/, /^Chausson.*Poème/, /^Debussy.*Sonata/,
  /^Lalo.*Symphonie espagnole/, /^Paganini.*(Caprice No\. (13|24) |Concerto No\. 1)/, /^Prokofiev.*(Sonata No\. [12] |Concerto No\. [12] )/, /^Ravel.*(Sonata No\. 2|Tzigane)/,
  /^Sarasate.*(Zigeunerweisen|Carmen)/, /^Stravinsky.*Suite italienne/, /^Elgar.*Concerto in B minor/, /^Shostakovich.*Concerto No\. 1/, /^Sibelius.*Concerto/, /^Bartók.*Sonata for Solo Violin/,
  /^Ševčík.*Op\. 1 Part [1234]/,
];
const seen = new Set<number>();
const anchorsViolin = ANCHORS.flatMap((re) => violin.filter((p) => re.test(`${p.composer} ${p.title}`)).slice(0, 2))
  .filter((p) => (seen.has(p.id) ? false : (seen.add(p.id), true)))
  .sort((a, b) => a.level - b.level || a.composer.localeCompare(b.composer))
  .map((p) => ({ composer: p.composer, title: p.title, accompaniment: p.accompaniment, level: p.level }));
// cello parts already graded on this scale (duos the chamber graders graded part by part), except the benchmarks themselves
const taken = new Set(works.map((w) => `${w.composer}|${w.title}`));
const anchorsCello = violin
  .filter((p) => p.partLevels?.cello != null && !taken.has(`${p.composer}|${p.title}`))
  .map((p) => ({ composer: p.composer, title: p.title, celloPartLevel: p.partLevels!.cello }));

const NAMES: Record<string, string> = {
  cello: "cello", violin: "violin", viola: "viola", "double-bass": "double bass", piano: "piano", continuo: "continuo",
  orchestra: "orchestra", "string-orchestra": "string orchestra",
};
const scoring = (w: (typeof works)[number]) => {
  const parts = Object.entries(w.instruments).map(([k, n]) => (n > 1 ? `${n} ${NAMES[k] ?? k}s` : (NAMES[k] ?? k)));
  const alt = Object.entries(w.alternatives ?? {}).map(([k, v]) => `${NAMES[k] ?? k} or ${v.map((x) => NAMES[x] ?? x).join(" or ")}`);
  return parts.join(", ") + (alt.length ? ` (${alt.join("; ")})` : "");
};
const out = {
  levels: read("data/source/levels.json").levels,
  definition:
    "A cello work's level is the level, on this 1–10 scale, that the CELLO PART asks of its player in the whole work as usually performed: not its single hardest bar, and not the pianist's or the orchestra's part. " +
    "Read the scale as the same exam grade on the cello as on the violin: level 5 is what a cellist at ABRSM Grade 8 plays, level 7 a diploma cellist. " +
    "A work that exam boards set only one movement at a time is usually a level or so above that grade as a whole. " +
    "A study is graded at the level of the player it is normally given to, played up to tempo; a book of studies or exercises at the level of the bulk of it. " +
    "A duo or double concerto is graded for its cello part alone.",
  vocabulary: { mode: ["major", "minor", "unsure"], pace: [...PACE], character: [...CHARACTER] },
  anchors: { violin: anchorsViolin, celloParts: anchorsCello },
  items: works.map((w) => ({
    key: w.key,
    composer: w.composer,
    title: w.title,
    ...(w.arranger ? { arranger: w.arranger } : {}),
    kind: typeSingular(w.type as Parameters<typeof typeSingular>[0]),
    scoring: scoring(w),
    year: w.year,
    minutes: w.minutes ?? 0,
    set: w.set ?? "",
  })),
};
writeFileSync(join(ROOT, "data/cello/benchmarks/to-grade.json"), JSON.stringify(out, null, 1) + "\n");
console.log(`${out.items.length} items, ${anchorsViolin.length} violin anchors, ${anchorsCello.length} cello-part anchors → data/cello/benchmarks/to-grade.json`);
