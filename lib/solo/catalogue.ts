import { catalogue } from "../catalogue";
import type { SoloKey } from "../sections";
import type { Catalogue } from "../types";

/** Server-side access to each solo section's catalogue (static JSON imports, used for prerendered pages). */
export const SOLO_CATALOGUES: Record<SoloKey, Catalogue> = { violin: catalogue };
