import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChamberRow } from "@/components/chamber/ChamberRow";
import { Row } from "@/components/Row";
import { SoloScope } from "@/components/SoloScope";
import { composers, getComposer } from "@/lib/catalogue";
import { chamberOnly, chamberWorksBy } from "@/lib/chamber/catalogue";
import { section } from "@/lib/sections";
import { compareTitle } from "@/lib/filter";
import { SOLO_CATALOGUES } from "@/lib/solo/catalogue";
import { SOLO } from "@/lib/solo/config";
import { soloVocab } from "@/lib/solo/vocab";
import type { SoloKey } from "@/lib/sections";
import type { Piece, TypeKey } from "@/lib/types";

export const dynamicParams = false;

const { typeLabel } = soloVocab(SOLO.violin);

// from the chamber section's launch (lib/sections.ts) a composer's page lists their chamber works too, and composers
// with chamber works only get a page; before it, composer pages are the violin catalogue's alone
const chamberBy = (slug: string) => (section("chamber").live ? chamberWorksBy(slug) : []);
// the same for the cello section (lib/sections.ts): its works, cross-listed ones included, from its launch
const celloBy = (slug: string) =>
  section("cello").live
    ? SOLO_CATALOGUES.cello.pieces.filter((p) => p.composerSlug === slug).sort((a, b) => a.level - b.level || compareTitle(a.title, b.title))
    : [];

export function generateStaticParams() {
  const slugs = new Set(composers.map((c) => c.slug));
  if (section("chamber").live) for (const p of chamberOnly) slugs.add(p.composerSlug);
  if (section("cello").live) for (const p of SOLO_CATALOGUES.cello.pieces) slugs.add(p.composerSlug);
  return [...slugs].map((slug) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

/** "1 violin work", "253 chamber works" */
const works = (n: number, kind: string) => `${n} ${kind} ${n === 1 ? "work" : "works"}`;
/** "a, b and c" */
const listed = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}` : xs[0]);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const c = getComposer(slug);
  const ch = chamberBy(slug);
  const ce = celloBy(slug);
  if (ce.length) {
    const name = c?.name ?? (ch[0] ?? ce[0]).composerName;
    const dates = c?.dates ?? (ch[0] ?? ce[0]).dates;
    const counts: [number, string][] = [[c?.pieces.length ?? 0, "violin"], [ch.length, "chamber"], [ce.length, "cello"]];
    return {
      title: `${name} — ${listed(counts.filter(([n]) => n).map(([, k]) => k))} works`,
      description: `${listed(counts.filter(([n]) => n).map(([n, k]) => works(n, k)))} by ${name}${dates ? ` (${dates})` : ""}, graded 1–10 for teachers and players.`,
      alternates: { canonical: `/composer/${slug}` },
    };
  }
  if (!c) {
    if (!ch.length) return {};
    const name = ch[0].composerName;
    return {
      title: `${name} — chamber music`,
      description: `${works(ch.length, "chamber")} by ${name}${ch[0].dates ? ` (${ch[0].dates})` : ""}, graded 1–10 for players and teachers.`,
      alternates: { canonical: `/composer/${slug}` },
    };
  }
  return {
    title: `${c.name} — ${ch.length ? "violin and chamber works" : "violin works"}`,
    description: `${works(c.pieces.length, "violin")}${ch.length ? ` and ${works(ch.length, "chamber")}` : ""} by ${c.name}${c.dates ? ` (${c.dates})` : ""}, graded 1–10 for teachers and players.`,
    alternates: { canonical: `/composer/${c.slug}` },
  };
}

export default async function ComposerPage({ params }: Props) {
  const { slug } = await params;
  const c = getComposer(slug);
  const ch = chamberBy(slug);
  const ce = celloBy(slug);
  if (ce.length) return <WithCello c={c} ch={ch} ce={ce} />;
  if (!c) {
    if (!ch.length) notFound();
    return <ChamberOnlyComposer slug={slug} />;
  }
  const groups = new Map<TypeKey, typeof c.pieces>();
  for (const p of [...c.pieces].sort((a, b) => a.level - b.level || compareTitle(a.title, b.title))) {
    groups.set(p.type, [...(groups.get(p.type) ?? []), p]);
  }
  const lo = Math.min(...c.pieces.map((p) => p.level));
  const hi = Math.max(...c.pieces.map((p) => p.level));
  return (
    <main className="wrap">
      <div className="page-head">
        <a className="label" href="/composers">
          ← All composers
        </a>
        <h1 style={{ marginTop: 14 }}>{c.name}</h1>
        <p>
          {[c.dates, c.nationality].filter(Boolean).join(" · ")} — {c.pieces.length} {c.pieces.length === 1 ? "work" : "works"}
          {lo === hi ? `, level ${lo}` : `, levels ${lo}–${hi}`}
          {ch.length > 0 && ` · ${ch.length} chamber ${ch.length === 1 ? "work" : "works"}`}
        </p>
      </div>
      {[...groups.entries()].map(([type, ps]) => (
        <section key={type} style={{ marginTop: 30 }}>
          <div className="rhead">
            <h2>
              {typeLabel(type)} <span>· {ps.length}</span>
            </h2>
          </div>
          <div className="list">
            {ps.map((p) => (
              <Row key={p.id} piece={p} showComposer={false} />
            ))}
          </div>
        </section>
      ))}
      <ChamberWorks pieces={ch} />
    </main>
  );
}

function ChamberWorks({ pieces }: { pieces: ReturnType<typeof chamberWorksBy> }) {
  if (!pieces.length) return null;
  return (
    <section style={{ marginTop: 30 }}>
      <div className="rhead">
        <h2>
          Chamber music <span>· {pieces.length}</span>
        </h2>
      </div>
      <div className="list ch">
        {pieces.map((p) => (
          <ChamberRow key={p.id} piece={p} showComposer={false} />
        ))}
      </div>
    </section>
  );
}

function ChamberOnlyComposer({ slug }: { slug: string }) {
  const ch = chamberBy(slug);
  const p = ch[0];
  const lo = Math.min(...ch.map((x) => x.level));
  const hi = Math.max(...ch.map((x) => x.level));
  return (
    <main className="wrap">
      <div className="page-head">
        <a className="label" href="/composers">
          ← All composers
        </a>
        <h1 style={{ marginTop: 14 }}>{p.composerName}</h1>
        <p>
          {[p.dates, p.nationality].filter(Boolean).join(" · ")} — {ch.length} chamber {ch.length === 1 ? "work" : "works"}
          {lo === hi ? `, level ${lo}` : `, levels ${lo}–${hi}`}
        </p>
      </div>
      <ChamberWorks pieces={ch} />
    </main>
  );
}

/** a composer's works in one solo section, grouped by type in that section's words, easiest first */
function SoloGroups({ pieces, section: key }: { pieces: Piece[]; section: SoloKey }) {
  const { typeLabel } = soloVocab(SOLO[key]);
  const groups = new Map<TypeKey, Piece[]>();
  for (const p of pieces) groups.set(p.type, [...(groups.get(p.type) ?? []), p]);
  return [...groups.entries()].map(([type, ps]) => (
    <section key={type} style={{ marginTop: 30 }}>
      <div className="rhead">
        <h2>
          {typeLabel(type)} <span>· {ps.length}</span>
        </h2>
      </div>
      <div className="list">
        {ps.map((p) => (
          <Row key={p.id} piece={p} showComposer={false} />
        ))}
      </div>
    </section>
  ));
}

/**
 * A composer with cello works, from the cello section's launch: their violin works by type, their chamber works, then their
 * cello works under a heading of their own (the composers without any keep the pages above, unchanged).
 */
function WithCello({ c, ch, ce }: { c: ReturnType<typeof getComposer>; ch: ReturnType<typeof chamberWorksBy>; ce: Piece[] }) {
  const first = c ? null : (ch[0] ?? ce[0]);
  const name = c?.name ?? first!.composerName;
  const facts = [c?.dates ?? first!.dates, c?.nationality ?? first!.nationality].filter(Boolean).join(" · ");
  const range = (ps: { level: number }[]) => {
    const lo = Math.min(...ps.map((p) => p.level));
    const hi = Math.max(...ps.map((p) => p.level));
    return lo === hi ? `level ${lo}` : `levels ${lo}–${hi}`;
  };
  const counts = [
    c && `${works(c.pieces.length, "violin")}, ${range(c.pieces)}`,
    ch.length > 0 && works(ch.length, "chamber"),
    `${works(ce.length, "cello")}, ${range(ce)}`,
  ].filter(Boolean);
  return (
    <main className="wrap">
      <div className="page-head">
        <a className="label" href="/composers">
          ← All composers
        </a>
        <h1 style={{ marginTop: 14 }}>{name}</h1>
        <p>{`${facts} — ${counts.join(" · ")}`}</p>
      </div>
      {c && <SoloGroups pieces={[...c.pieces].sort((a, b) => a.level - b.level || compareTitle(a.title, b.title))} section="violin" />}
      <ChamberWorks pieces={ch} />
      <section style={{ marginTop: 30 }}>
        <div className="rhead">
          <h2>
            Cello <span>· {ce.length}</span>
          </h2>
        </div>
        <SoloScope section="cello">
          <div className="list">
            {ce.map((p) => (
              <Row key={p.id} piece={p} showComposer={false} />
            ))}
          </div>
        </SoloScope>
      </section>
    </main>
  );
}
