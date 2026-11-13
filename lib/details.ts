import { sectionOfId } from "./sections";
import type { PieceBase } from "./types";

/**
 * What the site knows about a work beyond the catalogue row: its movements, when it was composed, its dedication and
 * first performance, other titles (from IMSLP, then research; scripts/details_merge.py writes public/data/details.json).
 */
export interface WorkDetails {
  movements?: string[];
  /** "movements" (or IMSLP's "sections", "parts" …), "pieces" for a set, "single" for one movement */
  kind?: string;
  composed?: string;
  dedication?: string;
  firstPerformance?: string;
  published?: string;
  otherTitles?: string[];
}

/** movements are numbered I, II, III; the pieces of a set 1, 2, 3 */
export const isMovementList = (d: WorkDetails) => !d.kind || /^(movement|section|part|tempo)/.test(d.kind);

const ROMAN: [number, string][] = [[50, "L"], [40, "XL"], [10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
export function roman(n: number): string {
  let out = "";
  for (const [v, s] of ROMAN)
    while (n >= v) {
      out += s;
      n -= v;
    }
  return out;
}

/**
 * The work's title as a concert program prints it. A solo catalogue leaves its instrument implicit ("Concerto in E minor,
 * Op. 64"); a program says "Violin Concerto in E minor, Op. 64" (`instrument`: the section's programName). Chamber titles
 * already name their ensemble.
 */
export function programTitle(p: PieceBase & { type?: string; settings?: string[] }, instrument: string): string {
  if (!p.type || /\bfor\b/i.test(p.title)) return p.title;
  if (p.type === "concerto" && /^Concerto\b/.test(p.title)) return `${instrument} ${p.title}`;
  if (p.type === "sonata" && /^Sonata\b/.test(p.title) && p.settings?.some((s) => s === "piano" || s === "continuo")) return `${instrument} ${p.title}`;
  return p.title;
}

/** Composer, program title, arranger when credited, then the movements. */
export function programText(p: PieceBase & { type?: string; settings?: string[] }, d: WorkDetails | null | undefined, instrument: string): string {
  const lines = [`${p.composerName}${p.dates ? ` (${p.dates})` : ""}`, programTitle(p, instrument)];
  if (p.arranger) lines.push(`arr. ${p.arranger}`);
  if (d?.movements?.length) {
    const roman_ = isMovementList(d);
    d.movements.forEach((m, i) => lines.push(`${roman_ ? roman(i + 1) : i + 1}. ${m}`));
  }
  return lines.join("\n");
}

// the sheet's copy of the details, fetched once when a piece is first opened: the violin and chamber works' file, or the
// cello section's own for an id in its range (scripts/cello/details.py), so neither section loads the other's
const cache = new Map<string, Promise<Record<string, WorkDetails>>>();
export const detailsFile = (id?: number): string => (id !== undefined && sectionOfId(id)?.key === "cello" ? "/data/cello-details.json" : "/data/details.json");
export function loadDetails(id?: number): Promise<Record<string, WorkDetails>> {
  const file = detailsFile(id);
  let p = cache.get(file);
  if (!p) {
    p = fetch(file)
      .then((r) => (r.ok ? r.json() : {}))
      .catch(() => ({}));
    cache.set(file, p);
  }
  return p;
}
