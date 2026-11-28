import data from "../data/details/works.json";
import cello from "../data/cello/details/works.json";
import type { WorkDetails } from "./details";

type Stored = Record<string, WorkDetails & { source?: unknown; researchSources?: unknown; imslpPage?: string }>;
// the violin and chamber works' details (scripts/details_merge.py), then the cello section's own (scripts/cello/details.py):
// the id ranges never meet (lib/sections.ts)
const all = data as unknown as Stored;
const celloAll = cello as unknown as Stored;

/** A work's details for a prerendered piece page or the advisor: null when nothing is known (the page then doesn't fetch). */
export function workDetails(id: number | string): WorkDetails | null {
  const d = all[String(id)] ?? celloAll[String(id)];
  if (!d) return null;
  const { movements, kind, composed, dedication, firstPerformance, published, otherTitles } = d;
  return { movements, kind, composed, dedication, firstPerformance, published, otherTitles };
}
