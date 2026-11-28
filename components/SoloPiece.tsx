import type { Metadata } from "next";
import Link from "next/link";
import { smartBanner } from "@/lib/arco";
import { catalogue, levelInfo, OG_ALT, pieceUrl, SITE_URL } from "@/lib/catalogue";
import { workDetails } from "@/lib/details-server";
import { section, type SoloKey } from "@/lib/sections";
import { SOLO } from "@/lib/solo/config";
import { soloVocab } from "@/lib/solo/vocab";
import type { Piece } from "@/lib/types";
import { PieceDetail } from "./PieceDetail";
import { scoped } from "./scoped";

// a page that sets its own openGraph loses the root segment's card, so piece pages name it (app/opengraph-image.tsx)
export const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: OG_ALT };

/**
 * A solo section's work: its page's metadata. `view`: the page of a work another section owns, as this section shows it
 * (/cello/piece/…), which is never indexed: its canonical address is the owner's page.
 */
export function soloPieceMetadata(p: Piece, key: SoloKey, view = false): Metadata {
  const { typeSingular, settingLabel } = soloVocab(SOLO[key]);
  const l = levelInfo(p.level);
  const description = `${p.composerName}: ${p.title}. ${typeSingular(p.type)}, ${settingLabel(p.settings[0]).toLowerCase()}. Level ${p.level} (${l.name}, about ${l.exam})${p.minutes ? `, about ${p.minutes} minutes` : ""}.${p.notes ? ` ${p.notes}` : ""}`;
  return {
    title: `${p.title} — ${p.composerName}`,
    description,
    alternates: { canonical: pieceUrl(p) },
    openGraph: { title: `${p.composerName}: ${p.title}`, description, images: [OG_IMAGE] },
    other: smartBanner(`${SITE_URL}${pieceUrl(p)}`),
    // hidden until its section launches (lib/sections.ts)
    ...(section(key).live && !view ? {} : { robots: { index: false, follow: false } }),
  };
}

/**
 * A solo section's work: the page, with the section's back link, level and words (`all`: the section's works, for its
 * lists; `composerLink`: whether the composer has a page).
 */
export function SoloPiecePage({ piece: p, all, section: key, composerLink }: { piece: Piece; all: Piece[]; section: SoloKey; composerLink?: boolean }) {
  const solo = SOLO[key];
  const ld = {
    "@context": "https://schema.org",
    "@type": "MusicComposition",
    name: p.title,
    composer: { "@type": "Person", name: p.composerName },
    url: `${SITE_URL}${pieceUrl(p)}`,
    genre: soloVocab(solo).typeSingular(p.type),
    ...(p.minutes ? { timeRequired: `PT${p.minutes}M` } : {}),
    ...(p.mode && /\bin [A-G]/.test(p.title) ? { musicalKey: p.title.match(/in ([A-G](?:-flat|-sharp)? (?:major|minor))/)?.[1] } : {}),
  };

  return (
    <main className="wrap">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <div className="page-detail">
        <Link className="label" href={section(key).path}>
          {`← ${solo.backLabel}`}
        </Link>
        {scoped(
          key,
          <PieceDetail piece={p} all={all} levels={catalogue.levels} details={workDetails(p.id)} section={key} composerLink={composerLink} />,
        )}
      </div>
    </main>
  );
}
