import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { SoloPiecePage, soloPieceMetadata } from "@/components/SoloPiece";
import { hasComposerPage, sectionOfId } from "@/lib/sections";
import { SOLO_CATALOGUES, getSoloPiece } from "@/lib/solo/catalogue";

/**
 * A work another section owns (the Brahms Double Concerto, an ensemble of cellos) as the cello list shows it: the cello's
 * header, back link and level ("for the cello part"), the same work otherwise. The cello list links here, so the owner's
 * prerendered page stays as it is; the canonical address is the owner's page, and this one is never indexed.
 */
export const dynamicParams = false;

const listed = SOLO_CATALOGUES.cello.pieces.filter((p) => sectionOfId(p.id)?.key !== "cello");
export function generateStaticParams() {
  return listed.map((p) => ({ id: String(p.id), slug: p.slug }));
}

type Props = { params: Promise<{ id: string; slug: string }> };

const find = (id: string) => (sectionOfId(Number(id))?.key === "cello" ? null : getSoloPiece("cello", id));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = find((await params).id);
  return p ? soloPieceMetadata(p, "cello", true) : {};
}

export default async function CelloView({ params }: Props) {
  const { id, slug } = await params;
  const p = find(id);
  if (!p) notFound();
  if (slug !== p.slug) permanentRedirect(`/cello/piece/${p.id}/${p.slug}`);
  return <SoloPiecePage piece={p} all={SOLO_CATALOGUES.cello.pieces} section="cello" composerLink={hasComposerPage(p.composerSlug)} />;
}
