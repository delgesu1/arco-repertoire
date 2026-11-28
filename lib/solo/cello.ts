import type { SoloConfig } from "./config";

/** The cello section (/cello): hidden until NEXT_PUBLIC_CELLO_LIVE=1 (lib/sections.ts), its advisor with it. */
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
  ask: {
    section: "cello",
    store: "advisor-cello-v1",
    starters: [
      "Just finished the Saint-Saëns Concerto No. 1. What could come next?",
      "Something lyrical and unaccompanied around level 5",
      "Studies to start thumb position, not too hard",
      "Lesser-known pieces by women composers, level 3–5",
    ],
    // as the violin's: open questions first (what next, an occasion, a mood), filtering second
    dock: "Ask me anything, from a short recital opener to what to play after the Saint-Saëns Concerto.",
    dockPlaceholder: "A lyrical encore for a cello recital…",
    intro:
      "Ask me about what to play next, music for a recital or occasion, a mood or a technique to work on, or anything else you have in mind. My picks appear in the main list.",
  },
};
