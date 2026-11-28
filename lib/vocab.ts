import { VIOLIN } from "./solo/violin";
import type { EraKey, SettingKey, TypeKey } from "./types";

/** the settings a solo work is played in; each solo section names them (lib/solo) */
export const SETTING_KEYS: SettingKey[] = ["solo", "piano", "orchestra", "duo", "continuo", "other"];
/** the violin section's settings, as the violin advisor (lib/advisor/tools.ts) names them */
export const SETTINGS = VIOLIN.settings;

/**
 * The types of solo works; a section's config may relabel one that names its instrument (lib/solo/config.ts typeLabels).
 * `sheet` is the type's name in the violin Sheet's snapshot (scripts/build-data.ts).
 */
export const TYPES: { key: TypeKey; label: string; singular: string; sheet: string }[] = [
  { key: "concerto", label: "Concertos", singular: "Concerto", sheet: "Concerto" },
  { key: "sonata", label: "Sonatas & duos", singular: "Sonata", sheet: "Sonata / Duo (vln & pno)" },
  { key: "short", label: "Short pieces", singular: "Short piece", sheet: "Short Piece" },
  { key: "showpiece", label: "Showpieces", singular: "Showpiece", sheet: "Virtuoso Showpiece" },
  { key: "concertpiece", label: "Concert pieces", singular: "Concert piece", sheet: "Concert Piece (orch.)" },
  { key: "suite", label: "Suites & sets", singular: "Suite", sheet: "Suite / Set" },
  { key: "solo", label: "Solo works", singular: "Solo work", sheet: "Solo Violin" },
  { key: "duet", label: "Duets & doubles", singular: "Duet", sheet: "Duet / Double Concerto" },
  { key: "etude", label: "Études & caprices", singular: "Étude", sheet: "Études & Caprices" },
  { key: "technique", label: "Technique", singular: "Technique", sheet: "Technique & Scales" },
];

export const ERAS: { key: EraKey; label: string; sheet: string }[] = [
  { key: "baroque", label: "Baroque", sheet: "Baroque" },
  { key: "classical", label: "Classical", sheet: "Classical" },
  { key: "early-romantic", label: "Early Romantic", sheet: "Early Romantic" },
  { key: "late-romantic", label: "Late Romantic", sheet: "Late Romantic" },
  { key: "20th-century", label: "20th century", sheet: "20th Century" },
  { key: "contemporary", label: "Contemporary", sheet: "Contemporary" },
];

export const PACE = ["slow", "moderate", "lively"] as const;
export const CHARACTER = [
  "lyrical",
  "dance",
  "virtuosic",
  "playful",
  "dramatic",
  "tender",
  "dark",
  "folk",
  "heroic",
  "humorous",
] as const;

/** "at level 5", "around level 5" (the neighbouring levels count too) or "at any level" */
export const levelPhrase = (level: number | null, exact: boolean): { lead: string; noun: string } =>
  level ? { lead: exact ? "at" : "around", noun: `level ${level}` } : { lead: "at", noun: "any level" };

export const EXAM_BOARDS = ["ABRSM", "Trinity", "RCM", "AMEB", "ASTA", "NYSSMA", "UIL", "Henle"] as const;

export const eraLabel = (k: EraKey) => ERAS.find((e) => e.key === k)?.label ?? k;
