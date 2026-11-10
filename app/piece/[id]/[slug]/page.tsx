import type { Metadata } from "next";
import Link from "next/link";
import { notFound, permanentRedirect } from "next/navigation";
import { ChamberDetail } from "@/components/chamber/ChamberDetail";
import { OG_IMAGE, SoloPiecePage, soloPieceMetadata } from "@/components/SoloPiece";
import { smartBanner } from "@/lib/arco";
import { catalogue, composers, getPiece, levelInfo, pieceUrl, pieces, SITE_URL } from "@/lib/catalogue";
import { chamberOnly, chamberPieces, getChamberPiece } from "@/lib/chamber/catalogue";
import { workDetails } from "@/lib/details-server";
import type { ChamberPiece } from "@/lib/chamber/types";
import { ensembleLabel, instrumentList } from "@/lib/chamber/vocab";
import { hasComposerPage, section, sectionOfId } from "@/lib/sections";
import { SOLO_CATALOGUES, getSoloPiece } from "@/lib/solo/catalogue";

const CHAMBER_LIVE = section("chamber").live;

export const dynamicParams = false;

// chamber works that are also violin works keep their violin page; the others (ids from 100001) get one of their own, and
// so do the cello's own works (ids from 200001; hidden or not, reachable by address: lib/sections.ts)
const celloOwn = SOLO_CATALOGUES.cello.pieces.filter((p) => sectionOfId(p.id)?.key === "cello");
export function generateStaticParams() {
  return [...pieces, ...chamberOnly, ...celloOwn].map((p) => ({ id: String(p.id), slug: p.slug }));
}

type Props = { params: Promise<{ id: string; slug: string }> };

const violinComposers = new Set(composers.map((c) => c.slug));

function chamberMetadata(p: ChamberPiece): Metadata {
  const l = levelInfo(p.level);
  const c = p.chamber;
  const part = c.hardestPart === "balanced" ? "" : `, for the ${c.hardestPart} part`;
  const description = `${p.composerName}: ${p.title}. ${ensembleLabel(c)}: ${instrumentList(c.instruments, c)}. Level ${p.level} (${l.name}, about ${l.exam})${part}${p.minutes ? `, about ${p.minutes} minutes` : ""}.${p.notes ? ` ${p.notes}` : ""}`;
  return {
    title: `${p.title} — ${p.composerName}`,
    description,
    alternates: { canonical: pieceUrl(p) },
    openGraph: { title: `${p.composerName}: ${p.title}`, description, images: [OG_IMAGE] },
    other: smartBanner(`${SITE_URL}${pieceUrl(p)}`),
    // hidden if the section is switched off (lib/sections.ts)
    ...(CHAMBER_LIVE ? {} : { robots: { index: false, follow: false } }),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const p = getPiece(id);
  if (!p) {
    const cello = sectionOfId(Number(id))?.key === "cello" ? getSoloPiece("cello", id) : null;
    if (cello) return soloPieceMetadata(cello, "cello");
    const cp = getChamberPiece(id);
    return cp ? chamberMetadata(cp) : {};
  }
  return soloPieceMetadata(p, "violin");
}

export default async function PiecePage({ params }: Props) {
  const { id, slug } = await params;
  const p = getPiece(id);
  if (!p) {
    const cello = sectionOfId(Number(id))?.key === "cello" ? getSoloPiece("cello", id) : null;
    if (!cello) return <ChamberPiecePage id={id} slug={slug} />;
    if (slug !== cello.slug) permanentRedirect(pieceUrl(cello));
    return (
      <SoloPiecePage piece={cello} all={SOLO_CATALOGUES.cello.pieces} section="cello" composerLink={hasComposerPage(cello.composerSlug)} />
    );
  }
  if (slug !== p.slug) permanentRedirect(pieceUrl(p));
  return <SoloPiecePage piece={p} all={pieces} section="violin" />;
}

function ChamberPiecePage({ id, slug }: { id: string; slug: string }) {
  const p = getChamberPiece(id);
  if (!p) notFound();
  if (slug !== p.slug) permanentRedirect(pieceUrl(p));

  const ld = {
    "@context": "https://schema.org",
    "@type": "MusicComposition",
    name: p.title,
    composer: { "@type": "Person", name: p.composerName },
    url: `${SITE_URL}${pieceUrl(p)}`,
    genre: ensembleLabel(p.chamber),
    ...(p.chamber.aka?.length ? { alternateName: p.chamber.aka } : {}),
    ...(p.minutes ? { timeRequired: `PT${p.minutes}M` } : {}),
    ...(p.mode && /\bin [A-G]/.test(p.title) ? { musicalKey: p.title.match(/in ([A-G](?:-flat|-sharp)? (?:major|minor))/)?.[1] } : {}),
  };

  return (
    <main className="wrap">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <div className="page-detail">
        <Link className="label" href="/chamber">
          ← Chamber music
        </Link>
        <ChamberDetail
          piece={p}
          all={chamberPieces}
          levels={catalogue.levels}
          composerLink={CHAMBER_LIVE || violinComposers.has(p.composerSlug)}
          details={workDetails(p.id)}
        />
      </div>
    </main>
  );
}
