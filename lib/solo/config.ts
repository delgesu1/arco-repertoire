import type { AskCopy } from "@/components/AskPanel";
import { section, sectionOfId, type SectionKey, type SoloKey } from "../sections";
import type { PieceBase, SettingKey, TypeKey } from "../types";
import { CELLO } from "./cello";
import { VIOLIN } from "./violin";

/**
 * Everything a solo instrument's section says about its instrument (docs/new-instrument-playbook.md, decision 6). The list,
 * finder, rows, piece pages and search are one module (components/Explorer.tsx and the rest) that reads this; a new
 * instrument is a new config, its data and its section in lib/sections.ts.
 */
export interface SoloConfig {
  key: SoloKey;
  /** the instrument as a part names it: "for the violin part"; a YouTube search adds it to a title that leaves it out */
  instrument: string;
  /** the instrument as a concert program names it before a concerto or sonata the catalogue leaves implicit ("Violin Concerto") */
  programName: string;
  /** the catalogue the list loads in the browser (public/data) */
  dataUrl: string;
  /** what Atlas is, beside the counts at the top of the list (components/Ledger.tsx; the loading skeleton shows it too) */
  intro: string;
  settings: { key: SettingKey; label: string; short: string }[];
  /**
   * How a setting reads in the finder's sentence: "Show me sonatas WITH piano at level 6", "...FOR solo violin around level 4".
   * (The Record type means a new setting cannot be added without saying how it reads.)
   */
  settingPhrase: Record<SettingKey, { lead: "with" | "for"; noun: string }>;
  /** type labels that name the instrument, over the shared ones in lib/vocab.ts TYPES */
  typeLabels?: Partial<Record<TypeKey, { label: string; singular: string }>>;
  /** words a search may leave out, beside the filler words: the instrument itself */
  searchOptional: string[];
  /** what the search box suggests typing, after "composer, title" */
  searchExample: string;
  /** the tooltip on the "Well-known" button */
  knownTitle: string;
  /** the list page's metadata and its heading for screen readers */
  meta: { title: (total: string) => string; description: string; heading: string };
  /** the back link on a piece page: "← All repertoire" */
  backLabel: string;
  /** the return-visit card's question (components/ArcoPeek.tsx) */
  peek: string;
  /** the étude sets listed study by study, by the composer's surname slug: the Arco line names the study (components/ArcoLine.tsx) */
  studySets: Record<string, string>;
  /** the "Exam lists" filter's boards, when they are not the violin's (lib/vocab.ts EXAM_BOARDS) */
  examBoards?: readonly string[];
  /** the advisor's copy, when the section has one (lib/sections.ts `advisor`) */
  ask?: AskCopy;
}

export const SOLO: Record<SoloKey, SoloConfig> = { violin: VIOLIN, cello: CELLO };

/** the solo section of a section key, or null for an ensemble section */
export const soloOf = (key: SectionKey | null | undefined): SoloConfig | null =>
  key && section(key).kind === "solo" ? SOLO[key as SoloKey] : null;

/**
 * The section a solo list reads as when nothing names one: the violin, the site's first section. Its pages carry no scope
 * (components/SoloScope.tsx), so they render as they did before sections were configured.
 */
export const DEFAULT_SOLO: SoloKey = "violin";

/**
 * A work's address from a solo section's list: its own page, or, for a work another section owns (a cello list's Brahms
 * Double Concerto), that page as seen from this section ("/cello/piece/440/…": the same work, this section's header,
 * level and back link; canonical to the owner's page).
 */
export const soloPieceHref = (solo: SoloConfig, p: PieceBase) =>
  `${sectionOfId(p.id)?.key === solo.key ? "" : section(solo.key).path}/piece/${p.id}/${p.slug}`;
