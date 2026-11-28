import type { Metadata } from "next";
import { LevelBadge } from "@/components/pieces";
import { catalogue } from "@/lib/catalogue";
import { SECTIONS, type SoloKey } from "@/lib/sections";
import { SOLO_CATALOGUES } from "@/lib/solo/catalogue";

export const metadata: Metadata = {
  title: "How the levels work",
  description: "The 10 difficulty levels used in Arco Atlas and their approximate exam equivalents.",
  alternates: { canonical: "/levels" },
};

// each launched solo section's works at a level, linked to its list at that level (lib/sections.ts); the violin's alone
// until another solo section launches
const lists = SECTIONS.filter((s) => s.kind === "solo" && s.live).map((s) => {
  const counts = new Map<number, number>();
  for (const p of SOLO_CATALOGUES[s.key as SoloKey].pieces) counts.set(p.level, (counts.get(p.level) ?? 0) + 1);
  return { key: s.key, path: s.path, counts };
});

export default function LevelsPage() {
  return (
    <main className="wrap">
      <div className="page-head">
        <h1>How the levels work</h1>
        <p style={{ maxWidth: "62ch" }}>
          Every work is graded from 1 (early intermediate) to 10 (extreme virtuoso). {catalogue.levelNote} Beginner
          material and method books are not included.
        </p>
      </div>
      <div className="level-table">
        {catalogue.levels.map((l) => (
          <div key={l.level}>
            <LevelBadge level={l.level} />
            <b>{l.name}</b>
            <span>About {l.exam}</span>
            {lists.length === 1 ? (
              <a className="link-underline" href={`${lists[0].path}?lv=${l.level}&exact=1`}>
                {lists[0].counts.get(l.level) ?? 0} works
              </a>
            ) : (
              <span className="level-lists">
                {lists.map((s) => (
                  <a key={s.key} className="link-underline" href={`${s.path}?lv=${l.level}&exact=1`}>
                    {`${s.counts.get(l.level) ?? 0} ${s.key}`}
                  </a>
                ))}
              </span>
            )}
          </div>
        ))}
      </div>
    </main>
  );
}
