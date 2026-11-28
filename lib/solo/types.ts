import type { PartLevels } from "../chamber/types";
import type { SectionKey } from "../sections";
import type { EraKey, PartKey, Popularity, Scoring, SettingKey, TypeKey } from "../types";

/**
 * One work as stored in a solo section's source of truth (data/cello/works.json). scripts/build-cello.ts turns it into the
 * `Piece` the explorer reads (lib/types.ts), as scripts/build-data.ts does for the violin catalogue.
 */
export interface SoloWork {
  id: number; // the section's own range (lib/sections.ts): 200001 up for the cello
  composer: string; // "Last, First", spelled as in the violin and chamber data
  title: string; // house style; nickname in ("…") at the end
  arranger?: string; // display name; shown as "Arranged by", as chamber does
  aka?: string[]; // other names people search for
  type: TypeKey; // the violin section's types
  settings: SettingKey[];
  instruments: Scoring; // the whole scoring, the section's instrument included: {cello: 1, piano: 1}, {cello: 1, orchestra: 1}
  alternatives?: Partial<Record<PartKey, PartKey[]>>;
  optional?: Scoring;
  level: number; // 1–10: the level of the section's instrument's part
  partLevels?: PartLevels;
  era?: EraKey; // only when it differs from the composer's
  year: string;
  minutes: number | null;
  set: string | null;
  notes: string;
  popularity: Popularity | null;
  mode?: "major" | "minor" | null;
  pace?: "slow" | "moderate" | "lively" | null;
  character?: string[];
  imslpPage?: string;
  exams?: string; // "ABRSM Gr 8 (mvt) · RCM 10", the violin catalogue's format
  examBoards?: string[];
  sections?: SectionKey[]; // other sections that also list it, e.g. ["chamber"]
  benchmark?: "proposed" | "approved";
  basis?: string;
}

/**
 * A work another section owns that a solo section lists too (data/cello/cross-listed.json, by id): only the facts of this
 * section's part. The record, id, address and recording stay the owner's.
 */
export interface CrossListed {
  level: number; // the section's instrument's part
  type: TypeKey;
  settings: SettingKey[];
}

/** data/cello/composers.json: composers found neither in the violin rows nor in data/chamber/composers.json */
export interface SoloComposer {
  dates: string;
  nationality: string;
  gender: "F" | "M" | "";
  era: EraKey;
}
