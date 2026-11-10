"use client";

import type { MouseEvent } from "react";
import { hasComposerPage } from "@/lib/sections";
import { soloPieceHref } from "@/lib/solo/config";
import { soloVocab } from "@/lib/solo/vocab";
import type { Piece } from "@/lib/types";
import { ComposerLine, LevelBadge, memberTitle, tagList } from "./pieces";
import { useSolo } from "./SoloScope";

/** True for a plain left click (let modified clicks open links normally). */
export const isPlainClick = (e: MouseEvent) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0);

export function Row({
  piece: p,
  onOpen,
  onPlay,
  showComposer = true,
  maxTags = 3,
  note,
  member = false,
}: {
  piece: Piece;
  onOpen?: (p: Piece) => void;
  onPlay?: (p: Piece) => void;
  showComposer?: boolean;
  maxTags?: number;
  note?: string;
  /** an entry inside an opened set: short name, compact */
  member?: boolean;
}) {
  // the list's section names the type and setting, and links a work it lists from another section to its view of it
  const solo = useSolo();
  const { settingLabel, typeSingular } = soloVocab(solo);
  const href = soloPieceHref(solo, p);
  const tags = tagList(p);
  const visible = [...tags.filter((t) => !t.pop).slice(0, maxTags - (tags.some((t) => t.pop) ? 1 : 0)), ...tags.filter((t) => t.pop)];
  return (
    <div
      className={`row${member ? " member" : ""}`}
      onClick={(e) => {
        if (!onOpen || !isPlainClick(e)) return;
        if ((e.target as HTMLElement).closest("button")) return;
        e.preventDefault();
        onOpen(p);
      }}
    >
      <div>
        <a className="ttl" href={href} onClick={(e) => onOpen && isPlainClick(e) && e.preventDefault()}>
          {member ? memberTitle(p) : p.title}
        </a>
        {showComposer && <ComposerLine p={p} href={hasComposerPage(p.composerSlug) ? `/composer/${p.composerSlug}` : null} />}
        {note && <div className="note">{note}</div>}
      </div>
      <div className="meta">
        {!member && (
          <>
            <b>{typeSingular(p.type)}</b>
            {settingLabel(p.settings[0])}
          </>
        )}
      </div>
      <div className="dur">
        {p.minutes ? (
          <>
            {p.minutes}
            <small> min</small>
          </>
        ) : null}
      </div>
      <div className="tags">
        {!member &&
          visible.map((t) => (
            <span key={t.label} className={`tag${t.pop ? " pop" : ""}`}>
              {t.label}
            </span>
          ))}
      </div>
      <div className="lvcell">
        <LevelBadge level={p.level} />
      </div>
      {onPlay ? (
        <button
          className={`play${p.recording ? "" : " none"}`}
          aria-label={p.recording ? `Listen to ${p.title}` : `Find recordings of ${p.title}`}
          title={p.recording ? "Listen" : "Search recordings"}
          onClick={() => onPlay(p)}
        >
          <i />
        </button>
      ) : (
        <a className={`play${p.recording ? "" : " none"}`} href={`${href}#listen`} aria-label={`Listen to ${p.title}`}>
          <i />
        </a>
      )}
    </div>
  );
}

