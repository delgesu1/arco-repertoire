import data from "../../data/build/chamber.json";
import type { ChamberCatalogue, ChamberPiece } from "./types";

/** Server-side access to the chamber catalogue (static JSON import, used for prerendered pages). */
export const chamberCatalogue = data as unknown as ChamberCatalogue;
export const chamberPieces: ChamberPiece[] = chamberCatalogue.pieces;

const byId = new Map(chamberPieces.map((p) => [p.id, p]));
export const getChamberPiece = (id: number | string) => byId.get(Number(id)) ?? null;

/**
 * the works the chamber section owns (no violin or cello entry): they get their own piece pages, in the sitemap from
 * launch (the others keep the page of the section that owns them, under its id: lib/sections.ts)
 */
export const chamberOnly = chamberPieces.filter((p) => p.sections.length === 1);

/** a composer's chamber works, easiest first */
export const chamberWorksBy = (slug: string) =>
  chamberPieces.filter((p) => p.composerSlug === slug).sort((a, b) => a.level - b.level || a.title.localeCompare(b.title));
