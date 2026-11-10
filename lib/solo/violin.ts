import type { SoloConfig } from "./config";

/** The violin section (/violin): the catalogue the site began with. */
export const VIOLIN: SoloConfig = {
  key: "violin",
  instrument: "violin",
  programName: "Violin",
  dataUrl: "/data/catalogue.json",
  intro: "Arco Atlas is a free and open catalogue of violin works, searchable every way you’d want.",
  settings: [
    { key: "solo", label: "Unaccompanied", short: "Solo" },
    { key: "piano", label: "With piano", short: "Piano" },
    { key: "orchestra", label: "With orchestra", short: "Orchestra" },
    { key: "duo", label: "Two or more violins", short: "Violins" },
    { key: "continuo", label: "With continuo", short: "Continuo" },
    { key: "other", label: "Other ensembles", short: "Other" },
  ],
  settingPhrase: {
    solo: { lead: "for", noun: "solo violin" },
    piano: { lead: "with", noun: "piano" },
    orchestra: { lead: "with", noun: "orchestra" },
    duo: { lead: "for", noun: "two or more violins" },
    continuo: { lead: "with", noun: "continuo" },
    other: { lead: "for", noun: "other ensembles" },
  },
  searchOptional: ["violin"],
  searchExample: "“op 35”",
  knownTitle: "Only the works most violinists know",
  meta: {
    title: (total) => `Arco Atlas · An interactive library of ${total} graded violin works`,
    description:
      "Organized by level, character, instrumentation and more. An AI advisor helps you discover your next piece based on what you’re already working on.",
    heading: "Arco Atlas: graded violin repertoire",
  },
  backLabel: "All repertoire",
  peek: "Teaching or learning violin?",
  studySets: { kreutzer: "Kreutzer", rode: "Rode", dont: "Dont", gavinies: "Gaviniès", fiorillo: "Fiorillo" },
  ask: {
    section: "violin",
    store: "advisor-v1",
    starters: [
      "Just finished the Mendelssohn Concerto. What could come next?",
      "Something lyrical and unaccompanied around level 6",
      "A recital opener under 4 minutes, not too hard",
      "Lesser-known pieces by women composers, level 3–5",
    ],
    // open questions first (what next, an occasion, a mood), which the filters can't answer; filtering second. Written for
    // teachers and players alike
    dock: "Ask me anything, from a short recital opener to what to play after the Mendelssohn Concerto.",
    dockPlaceholder: "A lyrical encore for a recital…",
    intro:
      "Ask me about what to play next, music for a recital or occasion, a mood or a technique to work on, or anything else you have in mind. My picks appear in the main list.",
  },
};
