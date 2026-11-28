import type { SettingKey, TypeKey } from "../types";
import { TYPES, levelPhrase } from "../vocab";
import type { SoloConfig } from "./config";

/** A solo section's words for its types and settings, and the finder's sentence built from them. */
export interface SoloVocab {
  types: { key: TypeKey; label: string; singular: string }[];
  settings: SoloConfig["settings"];
  typeLabel: (k: TypeKey) => string;
  typeSingular: (k: TypeKey) => string;
  settingLabel: (k: SettingKey) => string;
  settingPhrase: (k: SettingKey | null) => { lead: string; noun: string };
  /** the type as a plural noun phrase ("concertos", "études & caprices"), or "any piece" */
  typePhrase: (k: TypeKey | null) => string;
  /** the whole sentence, as plain text (the page renders the same parts as menus) */
  finderSentence: (type: TypeKey | null, setting: SettingKey | null, level: number | null, exact: boolean) => string;
  /** the heading over the results: "Concertos with orchestra", "Pieces for solo violin" (no type chosen → "Pieces") */
  resultsHeading: (type: TypeKey | null, setting: SettingKey | null) => string;
}

const made = new Map<string, SoloVocab>();

/** The vocabulary of one solo section: one place, so the sentence at the top and the results heading under it agree. */
export function soloVocab(solo: SoloConfig): SoloVocab {
  const had = made.get(solo.key);
  if (had) return had;
  const types = TYPES.map((t) => ({ key: t.key, label: t.label, singular: t.singular, ...solo.typeLabels?.[t.key] }));
  const typeLabel = (k: TypeKey) => types.find((t) => t.key === k)?.label ?? k;
  const settingPhrase = (k: SettingKey | null) => (k ? solo.settingPhrase[k] : { lead: "in", noun: "any setting" });
  const typePhrase = (k: TypeKey | null) => (k ? typeLabel(k).toLowerCase() : "any piece");
  const v: SoloVocab = {
    types,
    settings: solo.settings,
    typeLabel,
    typeSingular: (k) => types.find((t) => t.key === k)?.singular ?? k,
    settingLabel: (k) => solo.settings.find((s) => s.key === k)?.label ?? k,
    settingPhrase,
    typePhrase,
    finderSentence: (type, setting, level, exact) => {
      const s = settingPhrase(setting);
      const l = levelPhrase(level, exact);
      return `Show me ${typePhrase(type)} ${s.lead} ${s.noun} ${l.lead} ${l.noun}`;
    },
    resultsHeading: (type, setting) => {
      if (!type && !setting) return "";
      const label = type ? typeLabel(type) : "Pieces";
      return setting ? `${label} ${settingPhrase(setting).lead} ${settingPhrase(setting).noun}` : label;
    },
  };
  made.set(solo.key, v);
  return v;
}
