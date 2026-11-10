import cello from "../../data/build/cello.json";
import { catalogue } from "../catalogue";
import type { SoloKey } from "../sections";
import type { Catalogue, Piece } from "../types";

/** Server-side access to each solo section's catalogue (static JSON imports, used for prerendered pages). */
export const SOLO_CATALOGUES: Record<SoloKey, Catalogue> = { violin: catalogue, cello: cello as unknown as Catalogue };

const byId = Object.fromEntries(
  Object.entries(SOLO_CATALOGUES).map(([k, c]) => [k, new Map(c.pieces.map((p) => [p.id, p]))]),
) as Record<SoloKey, Map<number, Piece>>;
/** a work as a solo section lists it: its own, or one it lists from another section, with this section's level, type and settings */
export const getSoloPiece = (key: SoloKey, id: number | string) => byId[key].get(Number(id)) ?? null;
