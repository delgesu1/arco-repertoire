"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import type { Catalogue, LevelInfo, Piece } from "@/lib/types";
import { hasComposerPage, section } from "@/lib/sections";
import type { SoloConfig } from "@/lib/solo/config";
import { soloVocab } from "@/lib/solo/vocab";
import { facetCounts, groupResults, matches, sortPieces, type Filters } from "@/lib/filter";
import { indexPieces, search, soloOptional, type IndexedPiece } from "@/lib/search";
import { filtersFromParams, paramsFromFilters, writeUrl } from "@/lib/url-state";
import { Finder } from "./Finder";
import { Toolbar } from "./Toolbar";
import { Ledger } from "./Ledger";
import { LevelsInfo } from "./LevelsInfo";
import { Results, type RowStyle } from "./Results";
import { Sheet } from "./Sheet";
import { AskPanel, type AskRequest } from "./AskPanel";
import { Row } from "./Row";
import { useSolo } from "./SoloScope";

const PAGE = 80;

// one fetch per catalogue (a visit may open more than one solo list)
const cache = new Map<string, Promise<Catalogue>>();
const loadCatalogue = (url: string, version: string) => {
  if (!cache.has(url)) cache.set(url, fetch(`${url}?v=${version}`).then((r) => r.json() as Promise<Catalogue>));
  return cache.get(url)!;
};

export type Counts = Map<string, number>;

/** A solo list's rows: the type and setting in its section's words (the rows read the section from SoloScope). */
function soloRows(solo: SoloConfig): RowStyle<Piece> {
  const { settingLabel, typeSingular } = soloVocab(solo);
  return {
    columns: ["Work", "Type", "Length", "Character", "Level", ""],
    row: (p, o) => (
      <Row piece={p} onOpen={o.onOpen} onPlay={(x) => o.onOpen(x, true)} showComposer={o.showComposer} member={o.member} />
    ),
    setMeta: (ps) => (
      <>
        <b>{typeSingular(ps[0].type)}</b>
        {settingLabel(ps[0].settings[0])}
      </>
    ),
    composerHref: (p) => (hasComposerPage(p.composerSlug) ? `/composer/${p.composerSlug}` : null),
  };
}

/** A solo section's list below the header (/violin): the instrument and its catalogue come from its config (lib/solo). */
export function Explorer({ version, levels, total, composers }: { version: string; levels: LevelInfo[]; total: number; composers: number }) {
  const solo = useSolo();
  const vocab = soloVocab(solo);
  const rowStyle = useMemo(() => soloRows(solo), [solo]);
  // the Ask dock, its panel and "Ask about this piece", where the section has an advisor
  const askCopy = section(solo.key).advisor ? solo.ask : undefined;
  const sp = useSearchParams();
  const [data, setData] = useState<{ pieces: Piece[]; index: IndexedPiece[] } | null>(null);
  const [shown, setShown] = useState(PAGE);
  const [autoplay, setAutoplay] = useState(false);
  const pushedSheet = useRef(false);
  const [picks, setPicks] = useState<{ title: string; items: { piece: Piece; reason: string }[] } | null>(null);
  const [askRequest, setAskRequest] = useState<AskRequest | null>(null);
  const ask = useCallback((text: string) => setAskRequest({ text, nonce: Date.now() }), []);

  useEffect(() => {
    loadCatalogue(solo.dataUrl, version).then((c) => setData({ pieces: c.pieces, index: indexPieces(c.pieces, solo) }));
  }, [solo, version]);

  const f = useMemo(() => filtersFromParams(new URLSearchParams(sp.toString())), [sp]);
  const openId = Number(sp.get("piece")) || null;

  const update = useCallback((patch: Partial<Filters>) => {
    const cur = new URLSearchParams(window.location.search);
    writeUrl(paramsFromFilters({ ...filtersFromParams(cur), ...patch }, cur));
    setShown(PAGE);
  }, []);

  const openPiece = useCallback((p: Piece, play = false) => {
    setAutoplay(play);
    const params = new URLSearchParams(window.location.search);
    const alreadyOpen = params.has("piece");
    params.set("piece", String(p.id));
    writeUrl(params, !alreadyOpen);
    if (!alreadyOpen) pushedSheet.current = true;
  }, []);
  const closePiece = useCallback(() => {
    if (pushedSheet.current) {
      pushedSheet.current = false;
      window.history.back();
    } else {
      const p = new URLSearchParams(window.location.search);
      p.delete("piece");
      writeUrl(p);
    }
  }, []);

  // ── derived data ────────────────────────────────────────────────────
  const all = useMemo(() => data?.pieces ?? [], [data]);
  const queried = useMemo(() => (data ? search(data.index, f.q, soloOptional(solo)) : []), [data, f.q, solo]);
  const filtered = useMemo(() => queried.filter((r) => matches(r.piece, f)), [queried, f]);
  const sorted = useMemo(() => sortPieces([...filtered], f.sort).map((r) => r.piece), [filtered, f.sort]);
  const setTotals = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of all) if (p.setKey) m.set(p.setKey, (m.get(p.setKey) ?? 0) + 1);
    return m;
  }, [all]);
  const rows = useMemo(() => groupResults(sorted, setTotals), [sorted, setTotals]);
  const composerTotals = useMemo(() => {
    const m = new Map<string, number>();
    for (const p of all) m.set(p.composer, (m.get(p.composer) ?? 0) + 1);
    return m;
  }, [all]);
  const grouping = f.sort === "composer" ? "composer" : f.sort === "level" ? "level" : null;
  const qPieces = useMemo(() => queried.map((r) => r.piece), [queried]);
  const counts = useMemo(
    () => ({
      type: facetCounts(qPieces, f, "type", (p) => p.type) as Counts,
      setting: facetCounts(qPieces, f, "setting", (p) => p.settings) as Counts,
      level: facetCounts(qPieces, f, "level", (p) => String(p.level)) as Counts,
      mode: facetCounts(qPieces, f, "mode", (p) => p.mode) as Counts,
      pace: facetCounts(qPieces, f, "pace", (p) => p.pace) as Counts,
      popularity: facetCounts(qPieces, f, "popularity", (p) => p.popularity) as Counts,
      era: facetCounts(qPieces, f, "era", (p) => p.era) as Counts,
      gender: facetCounts(qPieces, f, "gender", (p) => p.gender || null) as Counts,
      board: facetCounts(qPieces, f, "board", (p) => p.examBoards) as Counts,
      character: (() => {
        const m: Counts = new Map();
        for (const r of filtered) for (const c of r.piece.character) m.set(c, (m.get(c) ?? 0) + 1);
        return m;
      })(),
    }),
    [qPieces, f, filtered],
  );
  const byId = useMemo(() => new Map(all.map((p) => [p.id, p])), [all]);
  const openPieceData = openId ? byId.get(openId) ?? null : null;

  const getContext = useCallback(() => {
    const cur = filtersFromParams(new URLSearchParams(window.location.search));
    const bits = [
      cur.q && `search "${cur.q}"`,
      cur.type && `type ${cur.type}`,
      cur.setting && `setting ${cur.setting}`,
      cur.level != null && `level ${cur.exact ? "" : "around "}${cur.level}`,
      cur.mode,
      cur.pace,
      ...cur.character,
      cur.popularity,
    ].filter(Boolean);
    const open = Number(new URLSearchParams(window.location.search).get("piece"));
    const op = open ? byId.get(open) : null;
    return [bits.length ? `filters: ${bits.join(", ")}` : "", op ? `viewing [[${op.id}]] ${op.composerName}: ${op.title}` : ""]
      .filter(Boolean)
      .join("; ");
  }, [byId]);
  const applyAdvisorFilters = useCallback((params: Record<string, string>) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(params)) p.set(k, v);
    writeUrl(p);
    setPicks(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, []);
  const showPicks = useCallback((r: { title: string; items: { piece: Piece; reason: string }[] }) => {
    setPicks(r);
    requestAnimationFrame(() => document.getElementById("advisor-picks")?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }, []);

  const clearAll = () => {
    const p = new URLSearchParams(window.location.search);
    for (const k of ["q", "type", "set", "lv", "exact", "mode", "pace", "ch", "pop", "min", "max", "era", "g", "board"]) p.delete(k);
    writeUrl(p);
  };

  return (
    <>
      <section className="hero">
        <Ledger works={all.length || total} label="graded works" composers={composers} intro={solo.intro} />
        <Finder
          f={f}
          update={update}
          levels={levels}
          counts={counts}
          info={<LevelsInfo levels={levels} onPick={(level) => update({ level })} />}
        />
      </section>

      <Toolbar
        f={f}
        update={update}
        counts={counts}
        total={sorted.length}
        clearAll={clearAll}
        example={solo.searchExample}
        knownTitle={solo.knownTitle}
      />

      {picks && (
        <section id="advisor-picks" className="picks" aria-label="Suggested by the advisor">
          <div className="rhead">
            <h2>
              {picks.title} <span>· suggested by the advisor</span>
            </h2>
            <button className="clear-all" onClick={() => setPicks(null)}>
              Clear suggestions
            </button>
          </div>
          <div className="list">
            {picks.items.map(({ piece, reason }) => (
              <Row key={piece.id} piece={piece} note={reason} onOpen={openPiece} onPlay={(x) => openPiece(x, true)} />
            ))}
          </div>
        </section>
      )}

      <Results
        loading={!data}
        rows={rows}
        total={sorted.length}
        shown={shown}
        more={() => setShown((n) => n + PAGE)}
        f={f}
        heading={vocab.resultsHeading(f.type, f.setting)}
        rowStyle={rowStyle}
        grouping={grouping}
        levels={levels}
        composerTotals={composerTotals}
        onOpen={openPiece}
      />

      {openPieceData && (
        <Sheet
          piece={openPieceData}
          all={all}
          levels={levels}
          autoplay={autoplay}
          onClose={closePiece}
          onOpen={openPiece}
          // the sheet closes so the advisor panel (and the picks in the main list) aren't hidden behind it
          onAsk={
            askCopy
              ? (p) => {
                  closePiece();
                  ask(
                    `Tell me about [[${p.id}]] ${p.composerName}: ${p.title}. Background, movements, what it develops, where it fits in a recital, and what could come before and after it.`,
                  );
                }
              : undefined
          }
        />
      )}

      {data && askCopy && (
        <AskPanel
          copy={askCopy}
          byId={byId}
          request={askRequest}
          getContext={getContext}
          onResults={showPicks}
          onFilters={applyAdvisorFilters}
          onOpenPiece={(p) => openPiece(p)}
        />
      )}
    </>
  );
}
