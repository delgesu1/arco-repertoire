import type { Metadata } from "next";
import { Suspense } from "react";
import { ChamberExplorer } from "@/components/chamber/ChamberExplorer";
import { composers } from "@/lib/catalogue";
import { chamberCatalogue, chamberPieces } from "@/lib/chamber/catalogue";
import { section } from "@/lib/sections";
import { CHAMBER_INTRO } from "@/lib/chamber/vocab";
import { Ledger } from "@/components/Ledger";

const TOTAL = chamberPieces.length.toLocaleString("en");
const COMPOSERS = new Set(chamberPieces.map((p) => p.composer)).size;

export const metadata: Metadata = {
  title: "Chamber music",
  description: `${TOTAL} graded chamber works for two to nine players, from duos to octets, sorted by ensemble, level and character.`,
  alternates: { canonical: "/chamber" },
  // hidden until launch (lib/sections.ts)
  ...(section("chamber").live ? {} : { robots: { index: false, follow: false } }),
};

// composer pages exist for the violin catalogue's composers; at launch they list chamber works too, and chamber-only composers get one
const violinComposers = new Set(composers.map((c) => c.slug));
const composerPages = [...new Set(chamberPieces.map((p) => p.composerSlug))].filter((s) => section("chamber").live || violinComposers.has(s));

export default function ChamberHome() {
  return (
    <main className="wrap">
      <h1 className="sr-only">Arco Atlas: graded chamber music</h1>
      <Suspense fallback={<ChamberSkeleton />}>
        <ChamberExplorer
          version={chamberCatalogue.version}
          levels={chamberCatalogue.levels}
          total={chamberPieces.length}
          composers={COMPOSERS}
          composerPages={composerPages}
        />
      </Suspense>
    </main>
  );
}

function ChamberSkeleton() {
  return (
    <>
      <section className="hero">
        <Ledger works={chamberPieces.length} label="chamber works" composers={COMPOSERS} intro={CHAMBER_INTRO} />
        <div className="finder" />
      </section>
      <div className="list" style={{ marginTop: 60 }}>
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="skeleton-row" />
        ))}
      </div>
    </>
  );
}
