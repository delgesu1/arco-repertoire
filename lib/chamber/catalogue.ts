import { createHash } from "node:crypto";
import data from "../../data/build/chamber.json";
import { section, sectionOfId } from "../sections";
import type { ChamberCatalogue, ChamberPiece } from "./types";

const full = data as unknown as ChamberCatalogue;

/**
 * The cello section's duos (scripts/cello/duos.ts: the chamber entries that point at a cello record, under its id) exist in
 * the chamber section only once the cello section has launched (NEXT_PUBLIC_CELLO_LIVE=1 at build time: lib/sections.ts).
 * Before it, chamber reads as if they were not there: its list and its data file (app/data/chamber.json/route.ts), counts,
 * search, composer pages, sitemap and advisor (lib/advisor/chamber-catalogue-text.ts) never see them.
 */
export const CELLO_DUOS_LISTED = section("cello").live;
const celloOwned = (p: ChamberPiece) => sectionOfId(p.id)?.key === "cello";

/** Server-side access to the chamber catalogue (static JSON import, used for prerendered pages). */
export const chamberCatalogue: ChamberCatalogue = CELLO_DUOS_LISTED
  ? full
  : (() => {
      const pieces = full.pieces.filter((p) => !celloOwned(p));
      // its own version, so a browser never mixes the two in its cache (scripts/build-chamber.ts hashes the same way)
      const version = createHash("sha1").update(JSON.stringify(pieces)).digest("hex").slice(0, 10);
      return { ...full, version, pieces };
    })();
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
