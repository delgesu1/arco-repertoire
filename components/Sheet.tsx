"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { hasComposerPage } from "@/lib/sections";
import { soloPieceHref } from "@/lib/solo/config";
import type { LevelInfo, Piece, PieceBase } from "@/lib/types";
import { PieceDetail } from "./PieceDetail";
import { ExternalIcon } from "./icons";
import { pieceHref } from "./pieces";
import { useSolo } from "./SoloScope";

export function Sheet({
  piece,
  all,
  levels,
  autoplay,
  onClose,
  onOpen,
  onAsk,
}: {
  piece: Piece;
  all: Piece[];
  levels: LevelInfo[];
  autoplay: boolean;
  onClose: () => void;
  onOpen: (p: Piece) => void;
  onAsk?: (p: Piece) => void;
}) {
  const solo = useSolo();
  return (
    <SheetFrame piece={piece} onClose={onClose} href={soloPieceHref(solo, piece)}>
      <PieceDetail piece={piece} all={all} levels={levels} onOpen={onOpen} onAsk={onAsk} autoplay={autoplay} section={solo.key} composerLink={hasComposerPage(piece.composerSlug)} />
    </SheetFrame>
  );
}

/** The side sheet a piece opens in over the list (focus kept inside, Escape closes); any section's detail goes inside. */
export function SheetFrame({
  piece,
  onClose,
  href = pieceHref(piece),
  children,
}: {
  piece: PieceBase;
  onClose: () => void;
  /** "Open as a page": the work's page, or the list's view of a work another section owns */
  href?: string;
  children: ReactNode;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const returnTo = useRef<Element | null>(null);

  useEffect(() => {
    returnTo.current = document.activeElement;
    panel.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab" && panel.current) {
        const els = panel.current.querySelectorAll<HTMLElement>("a, button, iframe, input");
        if (!els.length) return;
        const first = els[0];
        const last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
      (returnTo.current as HTMLElement | null)?.focus?.();
    };
  }, [onClose]);

  useEffect(() => {
    panel.current?.scrollTo({ top: 0 });
  }, [piece.id]);

  return (
    <>
      <div className="scrim" onClick={onClose} />
      <div className="sheet" role="dialog" aria-modal="true" aria-label={piece.title} ref={panel} tabIndex={-1}>
        <div className="sheet-top">
          <a href={href}>Open as a page <ExternalIcon /></a>
          <button className="close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </div>
        {children}
      </div>
    </>
  );
}
