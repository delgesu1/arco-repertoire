import type { Metadata } from "next";
import { Suspense } from "react";
import { smartBanner } from "@/lib/arco";
import { SITE_URL } from "@/lib/catalogue";
import { section, type SoloKey } from "@/lib/sections";
import { SOLO_CATALOGUES } from "@/lib/solo/catalogue";
import { SOLO } from "@/lib/solo/config";
import { Explorer } from "./Explorer";
import { Ledger } from "./Ledger";
import { scoped } from "./scoped";

const composerCount = (key: SoloKey) => new Set(SOLO_CATALOGUES[key].pieces.map((p) => p.composer)).size;

/** A solo section's list page (/violin): its metadata, from the section's config (lib/solo). */
export function soloMetadata(key: SoloKey): Metadata {
  const { meta } = SOLO[key];
  const { path, live } = section(key);
  return {
    title: { absolute: meta.title(SOLO_CATALOGUES[key].pieces.length.toLocaleString("en")) },
    description: meta.description,
    alternates: { canonical: path },
    other: smartBanner(`${SITE_URL}${path}`),
    // hidden until launch (lib/sections.ts)
    ...(live ? {} : { robots: { index: false, follow: false } }),
  };
}

export function SoloHome({ section: key }: { section: SoloKey }) {
  const c = SOLO_CATALOGUES[key];
  const composers = composerCount(key);
  return (
    <main className="wrap">
      <h1 className="sr-only">{SOLO[key].meta.heading}</h1>
      <Suspense fallback={<HomeSkeleton section={key} />}>
        {scoped(key, <Explorer version={c.version} levels={c.levels} total={c.pieces.length} composers={composers} />)}
      </Suspense>
    </main>
  );
}

function HomeSkeleton({ section: key }: { section: SoloKey }) {
  return (
    <>
      <section className="hero">
        <Ledger works={SOLO_CATALOGUES[key].pieces.length} label="graded works" composers={composerCount(key)} intro={SOLO[key].intro} />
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
