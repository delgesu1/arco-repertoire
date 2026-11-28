import type { Metadata } from "next";
import { composers } from "@/lib/catalogue";
import { chamberOnly } from "@/lib/chamber/catalogue";
import { section } from "@/lib/sections";
import { SOLO_CATALOGUES } from "@/lib/solo/catalogue";

export const metadata: Metadata = {
  title: "Composers",
  // from the cello section's launch (lib/sections.ts) the list counts its works too
  description: section("cello").live
    ? `Every composer in Arco Atlas, with their graded ${section("chamber").live ? "violin, chamber and cello" : "violin and cello"} works.`
    : "Every composer in Arco Atlas, with their graded violin works.",
  alternates: { canonical: "/composers" },
};

type Entry = { slug: string; sortName: string; gender: string; violin: number; chamber: number; cello: number };

/** the violin catalogue's composers; from each other section's launch (lib/sections.ts), its works and composers too */
function entries(): Entry[] {
  const m = new Map<string, Entry>(
    composers.map((c) => [
      c.slug,
      { slug: c.slug, sortName: c.sortName, gender: c.gender, violin: c.pieces.length, chamber: 0, cello: 0 },
    ]),
  );
  if (section("chamber").live)
    for (const p of chamberOnly) {
      const e = m.get(p.composerSlug) ?? { slug: p.composerSlug, sortName: p.composer, gender: p.gender, violin: 0, chamber: 0, cello: 0 };
      e.chamber++;
      m.set(e.slug, e);
    }
  // the cello list, cross-listed works included (a composer's Brahms Double counts as a violin and a cello work)
  if (section("cello").live)
    for (const p of SOLO_CATALOGUES.cello.pieces) {
      const e = m.get(p.composerSlug) ?? { slug: p.composerSlug, sortName: p.composer, gender: p.gender, violin: 0, chamber: 0, cello: 0 };
      e.cello++;
      m.set(e.slug, e);
    }
  return [...m.values()].sort((a, b) => a.sortName.localeCompare(b.sortName));
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");

/** "12 violin · 3 chamber": what the composer has in each section */
const counts = (e: Entry) =>
  [e.violin && `${e.violin} violin`, e.chamber && `${e.chamber} chamber`, e.cello && `${e.cello} cello`].filter(Boolean).join(" · ");

export default function ComposersPage() {
  const all = entries();
  const byLetter = new Map<string, Entry[]>();
  for (const c of all) {
    const k = c.sortName.normalize("NFKD").charAt(0).toUpperCase();
    byLetter.set(k, [...(byLetter.get(k) ?? []), c]);
  }
  // A to Z, each linked when someone starts with it; a name beginning with anything else gets its own stop at the end
  const jump = [...ALPHABET, ...[...byLetter.keys()].filter((k) => !ALPHABET.includes(k))];
  return (
    <main className="wrap">
      <div className="page-head">
        <h1>Composers</h1>
        <p>
          {all.length} composers, {all.filter((c) => c.gender === "F").length} of them women.
        </p>
      </div>
      <nav className="letter-jump" aria-label="Jump to a letter">
        {jump.map((k) =>
          byLetter.has(k) ? (
            <a key={k} href={`#letter-${k}`}>
              {k}
            </a>
          ) : (
            <span key={k} aria-hidden="true">
              {k}
            </span>
          ),
        )}
      </nav>
      <div className="composer-index">
        {[...byLetter.entries()].map(([letter, cs]) => (
          <section key={letter} id={`letter-${letter}`}>
            <h2 className="label">{letter}</h2>
            <ul>
              {cs.map((c) => (
                <li key={c.slug}>
                  <a href={`/composer/${c.slug}`}>{c.sortName}</a>
                  <span>{counts(c)}</span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </main>
  );
}
