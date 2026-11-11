/**
 * Blind grading of the cello catalogue (docs/cello-plan.md, phase 6).
 *
 * A work's level is the median of three opinions: the researcher's estimate (data/cello/sources.json, never shown to
 * graders), grader A and grader B. Where the researcher and grader A agree, grader B cannot move the median, so B
 * grades only the works where they differ. Benchmarks are not graded again: they are the anchors.
 *
 *   npx tsx scripts/cello/grading.ts prep pilot   one chunk (p01) of ~200 works that carry a syllabus level: the gate
 *   npx tsx scripts/cello/grading.ts prep a       chunks for grader A: every work no chunk holds yet
 *   npx tsx scripts/cello/grading.ts prep b       chunks for grader B: works where grader A differs from the researcher
 *   npx tsx scripts/cello/grading.ts apply        → data/cello/grading/levels.json (read by scripts/cello/import.ts)
 *
 * Writes data/cello/grading/anchors.json (the scale, the definition, violin anchors, the cello benchmarks) and
 * data/cello/grading/to-grade/<chunk>.json; graders write data/cello/grading/grades/<chunk>.json
 * (brief: data/cello/grading/GRADER_BRIEF.md).
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { SOLO } from "../../lib/solo/config";
import type { SoloWork } from "../../lib/solo/types";
import { soloVocab } from "../../lib/solo/vocab";
import type { Catalogue } from "../../lib/types";
import { CHARACTER, PACE } from "../../lib/vocab";

const ROOT = join(__dirname, "..", "..");
const read = <T>(p: string): T => JSON.parse(readFileSync(join(ROOT, p), "utf8"));
const readIf = <T>(p: string, empty: T): T => (existsSync(join(ROOT, p)) ? read<T>(p) : empty);
const DIR = "data/cello/grading";
const CHUNK = 250;
const { typeSingular } = soloVocab(SOLO.cello);

const works = read<SoloWork[]>("data/cello/works.json");
const sources = read<Record<string, { levelGuess?: number }>>("data/cello/sources.json");
interface Grade {
  key: string;
  level: number;
  mode: string;
  pace: string;
  character: string[];
  confidence: string;
}
// grades so far, by grader: chunks p… and a… are grader A's, b… grader B's
const gradesOf = (prefixes: string[]) => {
  const out = new Map<number, Grade>();
  const dir = join(ROOT, DIR, "grades");
  for (const f of existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith(".json") && prefixes.includes(x[0])) : [])
    for (const g of (JSON.parse(readFileSync(join(dir, f), "utf8")).grades ?? []) as Grade[]) out.set(Number(g.key), g);
  return out;
};
const chunked = () => {
  const out = new Map<number, string>();
  const dir = join(ROOT, DIR, "to-grade");
  for (const f of existsSync(dir) ? readdirSync(dir).filter((x) => x.endsWith(".json")) : [])
    for (const it of JSON.parse(readFileSync(join(dir, f), "utf8")).items as { key: string }[]) out.set(Number(it.key), f.replace(/\.json$/, ""));
  return out;
};
// the syllabus level of a catalogue work, through the coverage audit's matches (script matches, and agents' "present")
function syllabusLevels() {
  const refs = new Map(readIf<{ key: string; syllabus: { level: number; boards: number } | null }[]>("data/cello/reference/works.json", []).map((r) => [r.key, r.syllabus]));
  const out = new Map<number, { level: number; boards: number }>();
  for (const m of readIf<{ ref: string; match: { id: number } | null }[]>("data/cello/reference/coverage/match.json", [])) {
    const s = m.ref.startsWith("graded:") ? refs.get(m.ref.slice(7)) : null;
    if (s && m.match) out.set(m.match.id, s);
  }
  const cov = join(ROOT, "data/cello/reference/coverage");
  for (const f of existsSync(cov) ? readdirSync(cov).filter((x) => /^out-\d+\.json$/.test(x)) : [])
    for (const v of JSON.parse(readFileSync(join(cov, f), "utf8")).verdicts as { ref: string; verdict: string; id?: number }[]) {
      const s = v.ref.startsWith("graded:") ? refs.get(v.ref.slice(7)) : null;
      if (s && v.verdict === "present" && v.id) out.set(v.id, s);
    }
  return out;
}

const NAMES: Record<string, string> = { "double-bass": "double bass", "string-orchestra": "string orchestra" };
const scoring = (w: SoloWork) => {
  const parts = Object.entries(w.instruments).map(([k, n]) => ((n ?? 1) > 1 ? `${n} ${NAMES[k] ?? k}s` : (NAMES[k] ?? k)));
  const alt = Object.entries(w.alternatives ?? {}).map(([k, v]) => `${NAMES[k] ?? k} or ${(v ?? []).map((x) => NAMES[x] ?? x).join(" or ")}`);
  return parts.join(", ") + (alt.length ? ` (${alt.join("; ")})` : "");
};
const item = (w: SoloWork) => ({
  key: String(w.id),
  composer: w.composer,
  title: w.title,
  ...(w.arranger ? { arranger: w.arranger } : {}),
  kind: typeSingular(w.type),
  scoring: scoring(w),
  year: w.year,
  minutes: w.minutes ?? 0,
  set: w.set ?? "",
  notes: w.notes,
});

const [cmd, pass] = process.argv.slice(2);
mkdirSync(join(ROOT, DIR, "to-grade"), { recursive: true });
mkdirSync(join(ROOT, DIR, "grades"), { recursive: true });
if (cmd === "prep") {
  const violin = read<Catalogue>("data/build/catalogue.json");
  const benchmarks = read<{ composer: string; title: string; set: string | null; type: string; level: number }[]>("data/cello/benchmarks/benchmarks.json");
  const seen = new Set<string>();
  const violinAnchors = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].flatMap((lv) =>
    violin.pieces
      .filter((p) => p.level === lv && p.popularity === "well-known")
      .sort((a, b) => b.fame - a.fame)
      .filter((p) => (seen.has(p.composer) ? false : (seen.add(p.composer), true)))
      .slice(0, 8)
      .map((p) => `${p.level} | ${p.composer}: ${p.title} (${p.accompaniment})`),
  );
  writeFileSync(
    join(ROOT, DIR, "anchors.json"),
    JSON.stringify(
      {
        levels: violin.levels,
        definition:
          "A cello work's level is the level, on this 1–10 scale, that the CELLO PART asks of its player in the whole work as usually performed: not its single hardest bar, and not the pianist's or the orchestra's part. " +
          "Read the scale as the same exam grade on the cello as on the violin: level 5 is what a cellist at ABRSM Grade 8 plays, level 7 a diploma cellist. " +
          "A study is graded at the level of the player it is normally given to, played up to tempo; a book of studies or exercises at the level of the bulk of it. " +
          "A duo or double concerto is graded for its cello part alone. An arrangement is graded as the cello version asks, not as the original does.",
        vocabulary: { mode: ["major", "minor", "unsure"], pace: [...PACE], character: [...CHARACTER] },
        violinAnchors,
        celloBenchmarks: benchmarks
          .sort((a, b) => a.level - b.level || a.composer.localeCompare(b.composer))
          .map((b) => `${b.level} | ${b.composer}: ${b.title}${b.set ? ` (${b.set})` : ""} [${typeSingular(b.type as SoloWork["type"]).toLowerCase()}]`),
      },
      null,
      1,
    ) + "\n",
  );
  const had = chunked();
  const gradedA = gradesOf(["p", "a"]);
  let todo: SoloWork[];
  let prefix: string;
  if (pass === "pilot") {
    const syl = syllabusLevels();
    // spread over the levels, so that the gate tests the whole scale
    const pool = works.filter((w) => !w.benchmark && syl.has(w.id) && !had.has(w.id));
    const byLevel = new Map<number, SoloWork[]>();
    for (const w of pool) byLevel.set(syl.get(w.id)!.level, [...(byLevel.get(syl.get(w.id)!.level) ?? []), w]);
    todo = [];
    for (let round = 0; todo.length < 200 && round < 200; round++) for (const xs of byLevel.values()) if (xs[round] && todo.length < 200) todo.push(xs[round]);
    prefix = "p";
  } else if (pass === "a") {
    todo = works.filter((w) => !w.benchmark && !had.has(w.id));
    prefix = "a";
  } else if (pass === "b") {
    const gradedB = gradesOf(["b"]);
    todo = works.filter((w) => {
      const a = gradedA.get(w.id);
      const r = sources[w.id]?.levelGuess;
      return !w.benchmark && a && typeof r === "number" && a.level !== r && !gradedB.has(w.id) && !(had.get(w.id) ?? "").startsWith("b");
    });
    prefix = "b";
  } else throw new Error("usage: grading.ts prep pilot|a|b");
  todo.sort((a, b) => a.composer.localeCompare(b.composer) || a.title.localeCompare(b.title));
  const existing = new Set([...had.values()].filter((c) => c.startsWith(prefix)));
  let n = existing.size;
  const names: string[] = [];
  for (let i = 0; i < todo.length; i += CHUNK) {
    n++;
    const name = `${prefix}${String(n).padStart(2, "0")}`;
    writeFileSync(join(ROOT, DIR, "to-grade", `${name}.json`), JSON.stringify({ chunk: name, items: todo.slice(i, i + CHUNK).map(item) }, null, 1) + "\n");
    names.push(name);
  }
  console.log(`${todo.length} works in ${names.length} chunk(s): ${names.join(", ")}`);
} else if (cmd === "apply") {
  const a = gradesOf(["p", "a"]);
  const b = gradesOf(["b"]);
  const syl = syllabusLevels();
  const median = (xs: number[]) => [...xs].sort((x, y) => x - y)[Math.floor((xs.length - 1) / 2)];
  const out: Record<string, unknown> = {};
  const spread: Record<number, number> = {};
  let agreed = 0;
  let near = 0;
  let exact = 0;
  let withS = 0;
  let pilotNear = 0;
  let pilotN = 0;
  const pilotKeys = new Set([...chunked()].filter(([, c]) => c.startsWith("p")).map(([k]) => k));
  for (const w of works) {
    if (w.benchmark) continue;
    const ga = a.get(w.id);
    if (!ga) continue;
    const r = sources[w.id]?.levelGuess;
    const gb = b.get(w.id);
    const votes = [typeof r === "number" ? r : undefined, ga.level, gb?.level].filter((x): x is number => typeof x === "number");
    // without grader B yet where A and the researcher differ, the level stays the lower middle of the two until B arrives
    const level = median(votes);
    const sp = Math.max(...votes) - Math.min(...votes);
    spread[sp] = (spread[sp] ?? 0) + 1;
    if (ga.level === r) agreed++;
    const character = gb ? [...ga.character.filter((c) => gb.character.includes(c)), ...ga.character.filter((c) => !gb.character.includes(c)), ...gb.character.filter((c) => !ga.character.includes(c))].slice(0, 3) : ga.character.slice(0, 3);
    out[w.id] = {
      level,
      votes: { researcher: r ?? null, a: ga.level, b: gb?.level ?? null },
      spread: sp,
      pending: !gb && typeof r === "number" && ga.level !== r,
      mode: ga.mode === "unsure" || (gb && gb.mode !== ga.mode) ? null : ga.mode,
      pace: ga.pace,
      character: character.filter((c) => (CHARACTER as readonly string[]).includes(c)),
      confidence: ga.confidence,
    };
    const s = syl.get(w.id);
    if (s) {
      withS++;
      if (level === s.level) exact++;
      if (Math.abs(level - s.level) <= 1) near++;
      if (pilotKeys.has(w.id)) {
        pilotN++;
        if (Math.abs(level - s.level) <= 1) pilotNear++;
      }
    }
  }
  writeFileSync(join(ROOT, DIR, "levels.json"), JSON.stringify(out, null, 1) + "\n");
  const n = Object.keys(out).length;
  console.log(`${n} works graded by A (${agreed} agree with the researcher), ${b.size} by B; ${Object.values(out).filter((x) => (x as { pending: boolean }).pending).length} wait for grader B`);
  console.log(`spread of the opinions: ${JSON.stringify(spread)}`);
  if (withS) console.log(`against the syllabus level: ${withS} works, exact ${Math.round((100 * exact) / withS)}%, within one ${Math.round((100 * near) / withS)}%`);
  if (pilotN) console.log(`pilot gate: ${pilotNear} of ${pilotN} within one level of the syllabus level (${Math.round((100 * pilotNear) / pilotN)}%; the gate is 90%)`);
} else {
  console.error("usage: grading.ts prep pilot|a|b | apply");
  process.exit(1);
}
