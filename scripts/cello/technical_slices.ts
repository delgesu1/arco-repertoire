/**
 * The technical track's slices (docs/cello-plan.md, phase 4): by tradition and by topic, as the violin section's
 * technical expansion was cut (docs/technical-materials-2026-10.md). Writes each researcher's input.
 *
 * Reads   data/cello/census/candidates.jsonl       the pages the census flagged as study material
 *         data/cello/benchmarks/benchmarks.json    the technical benchmarks: anchors, and never to be listed twice
 * Writes  data/cello/technical/groups.json         the slices and their authors
 *         data/cello/technical/input/<group>.json  (git-ignored)
 *
 *   npx tsx scripts/cello/technical_slices.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { Catalogue } from "../../lib/types";

const ROOT = join(__dirname, "..", "..");
const read = (p: string) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
interface Page {
  composer: string;
  title: string;
  opus: string;
  year: number | null;
  instrumentation: string;
  signals: string[];
  flags: string[];
  studies: number;
}
const pages = (readFileSync(join(ROOT, "data/cello/census/candidates.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) as Page[]).filter((c) => c.flags.includes("technical"));
const benchmarks: { key: string; composer: string; title: string; type: string; set: string | null; level: number }[] = read("data/cello/benchmarks/benchmarks.json");
const technical = benchmarks.filter((b) => b.type === "etude" || b.type === "technique");
const known = new Set((read("data/build/catalogue.json") as Catalogue).pieces.map((p) => p.composer).concat(Object.keys(read("data/chamber/composers.json"))));

const GROUPS: { group: string; about: string; authors: string[]; individual?: string[] }[] = [
  {
    group: "popper",
    about: "David Popper's studies. Every one of the 40 studies of the Hohe Schule des Violoncello-Spiels, Op. 73 is its own entry; Op. 76 and Op. 76a are books.",
    authors: ["Popper, David"],
    individual: ["Hohe Schule des Violoncello-Spiels, Op. 73 (40 studies)"],
  },
  {
    group: "sets",
    about: "Three sets that teachers assign by number, every study its own entry, and their authors' other study material.",
    authors: ["Duport, Jean-Louis", "Piatti, Alfredo", "Lee, Sebastian"],
    individual: ["Duport: 21 Études", "Piatti: 12 Caprices, Op. 25", "Lee: 40 Melodic and Progressive Studies, Op. 31"],
  },
  {
    group: "german_a",
    about: "The Dresden school and its neighbours, to about 1870.",
    authors: ["Dotzauer, Friedrich", "Kummer, Friedrich August", "Romberg, Bernhard", "Merk, Joseph", "Grützmacher, Friedrich", "Cossmann, Bernhard", "Schuberth, Carl", "Fröhlich, Franz Joseph", "Bockmühl, Robert Emile", "Baumgärtner, Johann Baptist", "Stiastny, Bernard", "Gross, Johann Benjamin", "Goltermann, Georg", "Goltermann, Julius", "Voigt, Carl Ludwig", "Kauer, Ferdinand", "Hünerfürst, F.W.", "Uber, Alexander", "Mahr, Franz Ernst"],
  },
  {
    group: "german_b",
    about: "German, Austrian and Czech authors from about 1870, and the German-language 20th century (Becker, Klengel, Grümmer, Mantel and whoever the list lacks).",
    authors: ["Werner, Josef", "Schröder, Carl", "Klengel, Julius", "Becker, Hugo", "Nölck, August", "Stransky, Josef", "Büchler, Ferdinand", "Fitzenhagen, Wilhelm", "Fuchs, Carl", "Heberlein, Hermann", "Hegner, Anton", "Lebell, Ludwig", "Jeral, Wilhelm", "Szuk, Leopold", "Grünberg, Max", "Schlemüller, Hugo", "Hegenbart, Franz", "Brückner, Oscar", "Bürger, Sigmund", "Wendel, Bruno", "Michelsohn, Hermann", "Rüdinger, Fritz Albert Christian", "Albrecht, Ludwig", "Bödecker, Louis", "Sádlo, Karel Pravoslav", "Körner, Norbert", "Hammer, Xaver", "Schiffer, Adolf", "Kletzer, Feri"],
  },
  {
    group: "franco_belgian",
    about: "The French and Belgian schools, from the 18th-century methods to Feuillard, Bazelaire, Maréchal, Tortelier, Navarra and Gendron.",
    authors: ["Franchomme, Auguste", "Servais, Adrien-François", "Swert, Jules de", "Battanchon, Félix", "Baudiot, Charles Nicolas", "Bréval, Jean-Baptiste", "Liégeois, Cornélis", "Muntz-Berger, Joseph", "Aubert, Pierre François Olivier", "Baillot, Pierre", "Bazelaire, Paul", "Feuillard, Louis R.", "Chevillard, Alexandre", "Corrette, Michel", "Offenbach, Jacques", "Vaslin, Olive-Charlier", "Tillière, Joseph Bonaventure", "Raoul, Jean Marie", "Cupis de Camargo, Jean-Baptiste de", "Hus-Desforges, Pierre Louis", "Platel, Nicolas-Joseph", "Jacquard, Léon", "Hekking, André", "Abbiate, Louis", "Depas, Ernest", "Alexanian, Diran", "Seligmann, Prosper", "Franco-Mendès, Jacques", "Nathan, Ernest", "Boissaux, Joachim", "Munck, Ernest de", "Barbier, Jean", "Coutan, Paul", "Durier, Amand Charles", "Gruet, Albert", "Lepin, Henry-Noël", "Raynal, Adrien", "Cornette, Victor", "Choron, Alexandre-Étienne", "Kastner, Jean-Georges", "Dancla, Arnaud", "Dunkler, Emile", "Alday, Francisque", "Habeneck, François Antoine", "Lier, Jacques van", "Rooijen, N. F. van", "Frank, Maurits"],
  },
  {
    group: "italian_russian_east",
    about: "Italy, Spain, Russia and the Soviet schools (Davydov, Kozolupov, Sapozhnikov, Mardirosian, Yampolsky's scale book), Poland, Hungary and the Balkans (Matz).",
    authors: ["Davydov, Karl", "Bukinik, Mikhail", "Bilstin, Yuri", "Rosenthal, Yakov", "Paschalski, Konstanty", "Kotynia, Szymon", "Vidal, Pablo", "Quarenghi, Guglielmo", "Braga, Gaetano", "Casella, César A. de", "Cuccoli, Arturo", "Forino, Luigi", "Francesconi, Gino", "Giorgetti, Ferdinando", "Moja, Leonardo", "Picchianti, Luigi", "Rachelle, Pietro", "Uberti, V.", "Benito, Cosme José de", "Supriani, Francesco Paolo", "Lanzetti, Salvatore", "Dall'Abaco, Joseph", "Mattei, Tiziano", "Bedetti, Tiziano", "Strelezki, Anton"],
  },
  {
    group: "british_american",
    about: "Britain and North America, from Gunn and Crome to Whitehouse, Schroeder, Starker, Rose, Krane, Benoy and Sutton, Mooney, Minsky and today's studio books.",
    authors: ["Gunn, John", "Crome, Robert", "Reinagle, Joseph", "Lindley, Robert", "Peile, John", "Macdonald, John", "Whitehouse, William Edward", "Squire, William Henry", "Trowell, Arnold", "Earnshaw, Alfred H.", "Farmer, Henry", "Langey, Otto", "Moffat, Alfred", "Straeten, Edmund S J van der", "Schroeder, Alwin", "De'Ak, Stephen", "Holyoke, Samuel", "Mollenhauer, Eduard", "Michael, Paul", "Alexander, Joseph", "Bornschein, Franz Carl", "Fischer, Carl", "Hsu, Ethan"],
  },
  {
    group: "topics",
    about: "A sweep by technique topic (thumb position, shifting, bowing, double stops, scales and arpeggios, left-hand agility, harmonics), exam-board technical books, and every flagged page no other group has: check what the other groups' files hold first, then add what is missing.",
    authors: [],
  },
];

const assigned = new Map<string, string>();
for (const g of GROUPS) for (const a of g.authors) assigned.set(a, g.group);
const dir = join(ROOT, "data/cello/technical");
mkdirSync(join(dir, "input"), { recursive: true });
for (const g of GROUPS) {
  const mine = pages.filter((p) => (g.group === "topics" ? !assigned.has(p.composer) : assigned.get(p.composer) === g.group));
  const authors = [...new Set([...g.authors, ...mine.map((p) => p.composer)])].map((name) => ({ name, inCatalogue: known.has(name) }));
  writeFileSync(
    join(dir, "input", `${g.group}.json`),
    JSON.stringify(
      {
        group: g.group,
        about: g.about,
        authors,
        individual: g.individual ?? [],
        pages: mine.map((p) => ({ composer: p.composer, title: p.title, opus: p.opus, year: p.year, instrumentation: p.instrumentation, studies: p.studies, signals: p.signals })),
        anchors: technical.map((b) => ({ composer: b.composer, title: b.title, set: b.set, level: b.level })),
        existing: technical.filter((b) => (g.group === "topics" ? true : authors.some((a) => a.name === b.composer))).map((b) => ({ key: b.key, composer: b.composer, title: b.title, set: b.set })),
      },
      null,
      1,
    ) + "\n",
  );
  console.log(`${g.group}: ${authors.length} authors, ${mine.length} IMSLP pages`);
}
writeFileSync(join(dir, "groups.json"), JSON.stringify(GROUPS.map(({ group, about, authors, individual }) => ({ group, about, authors, individual })), null, 1) + "\n");
