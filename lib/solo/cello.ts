import type { SoloConfig } from "./config";

/** The cello section (/cello): hidden until NEXT_PUBLIC_CELLO_LIVE=1 (lib/sections.ts). No advisor yet. */
export const CELLO: SoloConfig = {
  key: "cello",
  instrument: "cello",
  programName: "Cello",
  dataUrl: "/data/cello.json",
  intro: "Arco Atlas is a free and open catalogue of cello works, searchable every way you’d want.",
  settings: [
    { key: "solo", label: "Unaccompanied", short: "Solo" },
    { key: "piano", label: "With piano", short: "Piano" },
    { key: "orchestra", label: "With orchestra", short: "Orchestra" },
    { key: "duo", label: "Two or more cellos", short: "Cellos" },
    { key: "continuo", label: "With continuo", short: "Continuo" },
    { key: "other", label: "Other ensembles", short: "Other" },
  ],
  settingPhrase: {
    solo: { lead: "for", noun: "solo cello" },
    piano: { lead: "with", noun: "piano" },
    orchestra: { lead: "with", noun: "orchestra" },
    duo: { lead: "for", noun: "two or more cellos" },
    continuo: { lead: "with", noun: "continuo" },
    other: { lead: "for", noun: "other ensembles" },
  },
  // "violoncello" is how many titles and editions name it
  searchOptional: ["cello", "violoncello"],
  searchExample: "“op 104”",
  knownTitle: "Only the works most cellists know",
  meta: {
    title: (total) => `Arco Atlas · An interactive library of ${total} graded cello works`,
    description: "Organized by level, character, instrumentation and more.",
    heading: "Arco Atlas: graded cello repertoire",
  },
  backLabel: "All cello repertoire",
  peek: "Teaching or learning cello?",
  // the boards the cello placements come from (docs/cello-plan.md, phase 1: AMEB, ASTA and NYSSMA could not be read)
  examBoards: ["ABRSM", "Trinity", "RCM", "UIL", "Henle", "Suzuki"],
  studySets: { popper: "Popper", duport: "Duport", franchomme: "Franchomme", piatti: "Piatti" },
};
