/**
 * Phase 8 (docs/cello-plan.md): picks one YouTube recording per cello work from the candidates of
 * scripts/cello/collect_recordings.py, judged by reviewer agents (no API key; brief: data/cello/recordings/BRIEF.md).
 * Modelled on scripts/chamber/recordings.ts.
 *
 * Reads   data/cello/works.json, data/cache/yt-cello/<id>.json, data/cache/yt-cello-2/ (second pass)
 * Writes  data/cello/recordings/to-judge/jNNN.json, kNNN.json (export, export2), data/cello/recordings-judged.json (apply, apply2)
 *
 *   npx tsx scripts/cello/recordings.ts export [--all]   # works with candidates and no judgement yet -> data/cello/recordings/to-judge/jNNN.json
 *   npx tsx scripts/cello/recordings.ts apply            # data/cello/recordings/choices/jNNN.json -> data/cello/recordings-judged.json
 *
 * Second pass, for the works still without a high- or medium-confidence video (candidates from collect_recordings2.py:
 * a reworded search per work and a search per set; only videos the first pass did not see; brief: BRIEF2.md):
 *   npx tsx scripts/cello/recordings.ts export2 [--all]  # -> data/cello/recordings/to-judge/kNNN.json
 *   npx tsx scripts/cello/recordings.ts apply2           # choices/kNNN.json -> recordings-judged.json (a pick replaces the entry; otherwise it is marked pass2)
 *
 * Third pass (2026-11-28), for the works the second left without a video (candidates from collect_recordings3.py: two more
 * wordings per work; only videos neither earlier pass saw; same brief, BRIEF2.md):
 *   npx tsx scripts/cello/recordings.ts export3          # -> data/cello/recordings/to-judge/mNNN.json
 *   npx tsx scripts/cello/recordings.ts apply3           # choices/mNNN.json -> recordings-judged.json (marked pass3)
 *
 * Export is incremental (it skips works already exported or judged), so it can run while collection is still going; it
 * holds back the last partial chunk while some works are not collected yet, unless called with --all.
 * Books of technique are never searched (collect_recordings.py skips them) and are left out here too. Cross-listed works
 * keep the owner's recording and are not in works.json. Apply checks that each chosen video can be embedded (YouTube
 * oEmbed); scripts/build-cello.ts attaches the high- and medium-confidence picks and drops a video that two works share
 * unless it is a compilation.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { INSTRUMENTS } from "../../lib/chamber/vocab";
import { fold } from "../../lib/search";
import type { SoloWork } from "../../lib/solo/types";
import type { EnsembleKey, PartKey } from "../../lib/types";
import { featuresExcludedPerformer } from "../recording-rules";

const ROOT = join(__dirname, "..", "..");
const CACHE = join(ROOT, "data/cache/yt-cello");
const CACHE2 = join(ROOT, "data/cache/yt-cello-2");
const CACHE3 = join(ROOT, "data/cache/yt-cello-3");
const DIR = join(ROOT, "data/cello/recordings");
const OUT = join(ROOT, "data/cello/recordings-judged.json");
const CHUNK = 100;
const ALL = process.argv.includes("--all"); // write the last partial chunk too

interface Entry {
  id: string;
  title: string | null;
  duration: number | null;
  view_count: number | null;
  channel: string | null;
  channel_is_verified: boolean | null;
  description: string | null;
  live_status: string | null;
}
interface Choice {
  choice: string;
  confidence: "high" | "medium" | "low";
  compilation?: boolean;
  alternates?: string[];
  reason?: string;
}

const works = (JSON.parse(readFileSync(join(ROOT, "data/cello/works.json"), "utf8")) as SoloWork[]).filter((w) => w.type !== "technique");
const firstLast = (n: string) => (n.includes(", ") ? `${n.split(", ").slice(1).join(", ")} ${n.split(", ")[0]}` : n);
const REJECT =
  /\b(lesson|tutorial|how to play|play[- ]?along|accompaniment|backing track|karaoke|sheet music|minus one|slow practice|practice track|#shorts|reaction|unboxing|ai cover|midi|synthesia)\b/i;
// channels whose uploads are computer-played arrangements (notation-software playback), not performances
const REJECT_CHANNEL = /\bmagatagan\b/i;

// "cello, piano", "2 cellos, string orchestra", "cello, piano (or orchestra)", "cello, continuo, organ ad lib."
const ENSEMBLES: Record<EnsembleKey, string> = { orchestra: "orchestra", "string-orchestra": "string orchestra", ensemble: "ensemble" };
const label = (k: PartKey) => (k in ENSEMBLES ? ENSEMBLES[k as EnsembleKey] : (INSTRUMENTS[k as keyof typeof INSTRUMENTS]?.label ?? k));
const named = (k: PartKey, c: number) => {
  if (c <= 1 || k in ENSEMBLES) return label(k);
  const ins = INSTRUMENTS[k as keyof typeof INSTRUMENTS];
  return `${c} ${ins?.plural ?? `${label(k)}s`}`;
};
const or = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} or ${xs[xs.length - 1]}` : xs[0]);
const scoring = (w: SoloWork) =>
  [
    ...(Object.entries(w.instruments) as [PartKey, number][]).map(([k, c]) => {
      const alt = w.alternatives?.[k];
      return alt?.length ? `${named(k, c)} (or ${or(alt.map(label))})` : named(k, c);
    }),
    ...(Object.entries(w.optional ?? {}) as [PartKey, number][]).map(([k, c]) => `${named(k, c)} ad lib.`),
  ].join(", ");

const rawEntries = (f: string): Entry[] => (existsSync(f) ? ((JSON.parse(readFileSync(f, "utf8")) as { entries?: Entry[] }).entries ?? []) : []);

function candidates(w: SoloWork): Entry[] {
  return usable(w, rawEntries(join(CACHE, `${w.id}.json`)));
}

/** collect_recordings2.py's key for a set's search */
const setKey = (w: SoloWork) => createHash("sha1").update(`${w.composer}|${w.set}`).digest("hex").slice(0, 16);

/** second pass: the reworded work search and the set search, without any video the first pass already had */
function candidates2(w: SoloWork): Entry[] {
  const seen = new Set(rawEntries(join(CACHE, `${w.id}.json`)).map((e) => e.id));
  const found = [...rawEntries(join(CACHE2, `${w.id}.json`)), ...(w.set ? rawEntries(join(CACHE2, "sets", `${setKey(w)}.json`)) : [])];
  const out = new Map<string, Entry>();
  for (const e of usable(w, found)) if (!seen.has(e.id) && !out.has(e.id)) out.set(e.id, e);
  return [...out.values()];
}

/** third pass: the two new wordings, without any video either earlier pass had */
function candidates3(w: SoloWork): Entry[] {
  const seen = new Set([
    ...rawEntries(join(CACHE, `${w.id}.json`)),
    ...rawEntries(join(CACHE2, `${w.id}.json`)),
    ...(w.set ? rawEntries(join(CACHE2, "sets", `${setKey(w)}.json`)) : []),
  ].map((e) => e.id));
  const out = new Map<string, Entry>();
  for (const e of usable(w, rawEntries(join(CACHE3, `${w.id}.json`)))) if (!seen.has(e.id) && !out.has(e.id)) out.set(e.id, e);
  return [...out.values()];
}

/** the search results worth showing a judge: the composer named, not a lesson, a live stream or a short clip of a longer work */
function usable(w: SoloWork, entries: Entry[]): Entry[] {
  const names = fold(w.composer).toLowerCase().split(/[^a-z]+/).filter((x) => x.length > 2);
  const surname = fold(w.composer.split(",")[0]).toLowerCase().split(/[^a-z]+/).filter((x) => x.length > 2);
  return entries.filter((e) => {
    // a stream that is on now, announced or still processing (a past stream, "was_live", is a recorded concert and stays)
    if (!e?.id || !e.title || ["is_upcoming", "is_live", "post_live"].includes(e.live_status ?? "")) return false;
    if (REJECT.test(e.title) || REJECT_CHANNEL.test(e.channel ?? "")) return false;
    if (featuresExcludedPerformer(e.title, e.channel, e.description)) return false; // docs/recording-rules.md
    if (e.duration != null && e.duration < 60 && (w.minutes ?? 5) > 2) return false;
    if (e.duration != null && w.minutes && e.duration / 60 < 0.4 * w.minutes) return false; // far too short for the whole work
    const text = fold(`${e.title} ${e.channel ?? ""} ${e.description ?? ""}`).toLowerCase();
    return (surname.length ? surname : names).some((n) => text.includes(n));
  });
}

function judgedIds(): Set<string> {
  const ids = new Set<string>();
  if (existsSync(OUT)) for (const k of Object.keys(JSON.parse(readFileSync(OUT, "utf8")))) ids.add(k);
  const todo = join(DIR, "to-judge");
  if (existsSync(todo)) for (const f of readdirSync(todo)) for (const it of JSON.parse(readFileSync(join(todo, f), "utf8")).items) ids.add(String(it.id));
  return ids;
}

const judgeItem = (w: SoloWork, c: Entry[]) => ({
  id: w.id,
  composer: firstLast(w.composer),
  work: w.title,
  ...(w.arranger ? { arranger: w.arranger } : {}),
  ...(w.aka?.length ? { aka: w.aka } : {}),
  type: w.type,
  scoring: scoring(w),
  year: w.year,
  expected_minutes: w.minutes,
  ...(w.set ? { set: w.set } : {}),
  notes: w.notes,
  candidates: c.map((e) => ({
    id: e.id,
    title: e.title,
    channel: e.channel,
    verified: !!e.channel_is_verified,
    minutes: e.duration != null ? Math.round(e.duration / 60) : null,
    views: e.view_count,
    ...(e.description ? { description: e.description.replace(/\s+/g, " ").trim().slice(0, 200) } : {}),
  })),
});

function exportChunks() {
  mkdirSync(join(DIR, "to-judge"), { recursive: true });
  mkdirSync(join(DIR, "choices"), { recursive: true });
  const done = judgedIds();
  const existing = readdirSync(join(DIR, "to-judge")).filter((f) => /^j\d+\.json$/.test(f)).length;
  const items: unknown[] = [];
  let noCandidates = 0;
  let notCollected = 0;
  for (const w of works) {
    if (done.has(String(w.id))) continue;
    if (!existsSync(join(CACHE, `${w.id}.json`))) {
      notCollected++;
      continue;
    }
    const c = candidates(w);
    if (!c.length) {
      noCandidates++;
      continue;
    }
    items.push(judgeItem(w, c));
  }
  const full = Math.floor(items.length / CHUNK); // keep a partial chunk for the next export, unless nothing is left to collect
  const n = notCollected && !ALL ? full : Math.ceil(items.length / CHUNK);
  for (let i = 0; i < n; i++) {
    const name = `j${String(existing + i + 1).padStart(3, "0")}`;
    writeFileSync(join(DIR, "to-judge", `${name}.json`), JSON.stringify({ chunk: name, items: items.slice(i * CHUNK, (i + 1) * CHUNK) }, null, 1) + "\n");
  }
  console.log(`exported ${Math.min(items.length, n * CHUNK)} works in ${n} new chunks (j${String(existing + 1).padStart(3, "0")}…); ${items.length - Math.min(items.length, n * CHUNK)} held back for a full chunk; ${noCandidates} without usable candidates; ${notCollected} not collected yet`);
}

async function embeddable(id: string): Promise<boolean> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const r = await fetch(`https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=${id}`);
      if (r.status === 429 || r.status >= 500) throw new Error(String(r.status));
      return r.ok;
    } catch {
      await new Promise((res) => setTimeout(res, 2000 * (attempt + 1)));
    }
  }
  return false;
}

async function apply() {
  const out: Record<string, unknown> = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
  const byId = new Map(works.map((w) => [String(w.id), w]));
  const files = readdirSync(join(DIR, "choices")).filter((f) => /^j\d+\.json$/.test(f)).sort();
  let n = 0;
  let picked = 0;
  const jobs: [string, Choice][] = [];
  for (const f of files) for (const [id, ch] of Object.entries(JSON.parse(readFileSync(join(DIR, "choices", f), "utf8")) as Record<string, Choice>)) if (!out[id] && byId.has(id)) jobs.push([id, ch]);
  // a few at a time: oEmbed is polite to a handful of parallel requests
  for (let i = 0; i < jobs.length; i += 6) {
    await Promise.all(
      jobs.slice(i, i + 6).map(async ([id, ch]) => {
        const w = byId.get(id)!;
        const cands = candidates(w);
        const meta = (v: string) => cands.find((e) => e.id === v);
        const ids = [ch.choice, ...(ch.alternates ?? [])].filter((v) => v && v !== "none" && meta(v));
        const ok: string[] = [];
        for (const v of ids) if (await embeddable(v)) ok.push(v);
        const best = ok[0] ? meta(ok[0])! : null;
        out[id] = {
          confidence: ch.choice === "none" ? "none" : ch.confidence,
          reason: ch.reason ?? "",
          video: best ? { id: best.id, title: best.title, channel: best.channel, seconds: best.duration, views: best.view_count } : null,
          alternates: ok.slice(1),
          maxViews: Math.max(0, ...cands.filter((e) => ids.includes(e.id)).map((e) => e.view_count ?? 0)),
          ...(ch.compilation ? { compilation: true } : {}),
        };
        n++;
        if (best) picked++;
      }),
    );
  }
  // works whose search found nothing usable are recorded as such, so they are not exported again
  for (const w of works) if (!out[String(w.id)] && existsSync(join(CACHE, `${w.id}.json`)) && !candidates(w).length) out[String(w.id)] = { confidence: "none", reason: "no usable candidates", video: null, alternates: [], maxViews: 0 };
  writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
  console.log(`applied ${n} judgements, ${picked} with an embeddable video; ${Object.keys(out).length} works recorded in total`);
}

// ── second pass ─────────────────────────────────────────────────────
type Judged = { confidence: string; video: unknown; pass2?: string; pass3?: string } & Record<string, unknown>;
const readJudged = (): Record<string, Judged> => (existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {});
const hasVideo = (j?: Judged) => !!j?.video && (j.confidence === "high" || j.confidence === "medium");

function exportChunks2() {
  mkdirSync(join(DIR, "to-judge"), { recursive: true });
  mkdirSync(join(DIR, "choices"), { recursive: true });
  const judged = readJudged();
  const files = readdirSync(join(DIR, "to-judge")).filter((f) => /^k\d+\.json$/.test(f));
  const exported = new Set(files.flatMap((f) => (JSON.parse(readFileSync(join(DIR, "to-judge", f), "utf8")).items as { id: number }[]).map((it) => String(it.id))));
  // a set's size and total length tell a judge whether an upload of "the set" can hold it all
  const sets = new Map<string, SoloWork[]>();
  for (const w of works) if (w.set) sets.set(setKey(w), [...(sets.get(setKey(w)) ?? []), w]);
  const items: unknown[] = [];
  let none = 0;
  let notCollected = 0;
  for (const w of works) {
    const j = judged[String(w.id)];
    // a work with no judgement at all is the first pass's (collect_recordings2.py searches only judged works)
    if (!j || hasVideo(j) || j.pass2 || exported.has(String(w.id))) continue;
    if (!existsSync(join(CACHE2, `${w.id}.json`))) {
      notCollected++;
      continue;
    }
    const c = candidates2(w);
    if (!c.length) {
      none++;
      continue;
    }
    const members = w.set ? (sets.get(setKey(w)) ?? []) : [];
    const minutes = members.map((m) => m.minutes);
    items.push({
      ...judgeItem(w, c),
      ...(w.set ? { set_works: members.length, set_minutes: minutes.every((m) => m != null) ? minutes.reduce((a, b) => a! + b!, 0) : null } : {}),
    });
  }
  const full = Math.floor(items.length / CHUNK);
  const n = notCollected && !ALL ? full : Math.ceil(items.length / CHUNK);
  for (let i = 0; i < n; i++) {
    const name = `k${String(files.length + i + 1).padStart(3, "0")}`;
    writeFileSync(join(DIR, "to-judge", `${name}.json`), JSON.stringify({ chunk: name, items: items.slice(i * CHUNK, (i + 1) * CHUNK) }, null, 1) + "\n");
  }
  console.log(`exported ${Math.min(items.length, n * CHUNK)} works in ${n} new chunks; ${items.length - Math.min(items.length, n * CHUNK)} held back; ${none} without new usable candidates; ${notCollected} not searched yet`);
}

async function apply2() {
  const out = readJudged();
  const byId = new Map(works.map((w) => [String(w.id), w]));
  const files = readdirSync(join(DIR, "choices")).filter((f) => /^k\d+\.json$/.test(f)).sort();
  const jobs: [string, Choice][] = [];
  for (const f of files)
    for (const [id, ch] of Object.entries(JSON.parse(readFileSync(join(DIR, "choices", f), "utf8")) as Record<string, Choice>))
      if (byId.has(id) && !hasVideo(out[id]) && !out[id]?.pass2) jobs.push([id, ch]);
  let picked = 0;
  for (let i = 0; i < jobs.length; i += 6) {
    await Promise.all(
      jobs.slice(i, i + 6).map(async ([id, ch]) => {
        const cands = candidates2(byId.get(id)!);
        const meta = (v: string) => cands.find((e) => e.id === v);
        const ids = [ch.choice, ...(ch.alternates ?? [])].filter((v) => v && v !== "none" && meta(v));
        const ok: string[] = [];
        if (ch.choice !== "none" && ch.confidence !== "low") for (const v of ids) if (await embeddable(v)) ok.push(v);
        const best = ok[0] ? meta(ok[0])! : null;
        if (best) {
          out[id] = {
            confidence: ch.confidence,
            reason: ch.reason ?? "",
            video: { id: best.id, title: best.title, channel: best.channel, seconds: best.duration, views: best.view_count },
            alternates: ok.slice(1),
            maxViews: Math.max(0, ...cands.filter((e) => ids.includes(e.id)).map((e) => e.view_count ?? 0)),
            ...(ch.compilation ? { compilation: true } : {}),
            pass2: "picked",
          };
          picked++;
        } else out[id] = { ...(out[id] ?? { confidence: "none", video: null, alternates: [], maxViews: 0 }), pass2: ch.choice === "none" ? "none" : "low or not embeddable" };
      }),
    );
  }
  // searched again but nothing new to judge: recorded, so the work is not exported again
  let empty = 0;
  for (const w of works) {
    const j = out[String(w.id)];
    if (j && !hasVideo(j) && !j.pass2 && existsSync(join(CACHE2, `${w.id}.json`)) && !candidates2(w).length) {
      out[String(w.id)] = { ...j, pass2: "no new candidates" };
      empty++;
    }
  }
  writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
  console.log(`second pass: applied ${jobs.length} judgements, ${picked} new videos; ${empty} works had no new candidates`);
}

function exportChunks3() {
  mkdirSync(join(DIR, "to-judge"), { recursive: true });
  mkdirSync(join(DIR, "choices"), { recursive: true });
  const judged = readJudged();
  const files = readdirSync(join(DIR, "to-judge")).filter((f) => /^m\d+\.json$/.test(f));
  const exported = new Set(files.flatMap((f) => (JSON.parse(readFileSync(join(DIR, "to-judge", f), "utf8")).items as { id: number }[]).map((it) => String(it.id))));
  const items: unknown[] = [];
  let none = 0;
  for (const w of works) {
    const j = judged[String(w.id)];
    if (!j || hasVideo(j) || j.pass3 || exported.has(String(w.id)) || !existsSync(join(CACHE3, `${w.id}.json`))) continue;
    const c = candidates3(w);
    if (!c.length) {
      none++;
      continue;
    }
    items.push(judgeItem(w, c));
  }
  const n = Math.ceil(items.length / CHUNK);
  for (let i = 0; i < n; i++) {
    const name = `m${String(files.length + i + 1).padStart(3, "0")}`;
    writeFileSync(join(DIR, "to-judge", `${name}.json`), JSON.stringify({ chunk: name, items: items.slice(i * CHUNK, (i + 1) * CHUNK) }, null, 1) + "\n");
  }
  console.log(`exported ${items.length} works in ${n} new chunks; ${none} without new usable candidates`);
}

async function apply3() {
  const out = readJudged();
  const byId = new Map(works.map((w) => [String(w.id), w]));
  const files = readdirSync(join(DIR, "choices")).filter((f) => /^m\d+\.json$/.test(f)).sort();
  const jobs: [string, Choice][] = [];
  for (const f of files)
    for (const [id, ch] of Object.entries(JSON.parse(readFileSync(join(DIR, "choices", f), "utf8")) as Record<string, Choice>))
      if (byId.has(id) && !hasVideo(out[id]) && !out[id]?.pass3) jobs.push([id, ch]);
  let picked = 0;
  for (let i = 0; i < jobs.length; i += 6) {
    await Promise.all(
      jobs.slice(i, i + 6).map(async ([id, ch]) => {
        const cands = candidates3(byId.get(id)!);
        const meta = (v: string) => cands.find((e) => e.id === v);
        const ids = [ch.choice, ...(ch.alternates ?? [])].filter((v) => v && v !== "none" && meta(v));
        const ok: string[] = [];
        if (ch.choice !== "none" && ch.confidence !== "low") for (const v of ids) if (await embeddable(v)) ok.push(v);
        const best = ok[0] ? meta(ok[0])! : null;
        if (best) {
          out[id] = {
            confidence: ch.confidence,
            reason: ch.reason ?? "",
            video: { id: best.id, title: best.title, channel: best.channel, seconds: best.duration, views: best.view_count },
            alternates: ok.slice(1),
            maxViews: Math.max(0, ...cands.filter((e) => ids.includes(e.id)).map((e) => e.view_count ?? 0)),
            ...(ch.compilation ? { compilation: true } : {}),
            pass3: "picked",
          };
          picked++;
        } else out[id] = { ...(out[id] ?? { confidence: "none", video: null, alternates: [], maxViews: 0 }), pass3: ch.choice === "none" ? "none" : "low or not embeddable" };
      }),
    );
  }
  let empty = 0;
  for (const w of works) {
    const j = out[String(w.id)];
    if (j && !hasVideo(j) && !j.pass3 && existsSync(join(CACHE3, `${w.id}.json`)) && !candidates3(w).length) {
      out[String(w.id)] = { ...j, pass3: "no new candidates" };
      empty++;
    }
  }
  writeFileSync(OUT, JSON.stringify(out, null, 1) + "\n");
  console.log(`third pass: applied ${jobs.length} judgements, ${picked} new videos; ${empty} works had no new candidates`);
}

const cmd = process.argv[2];
if (cmd === "export") exportChunks();
else if (cmd === "apply") apply();
else if (cmd === "export2") exportChunks2();
else if (cmd === "apply2") apply2();
else if (cmd === "export3") exportChunks3();
else if (cmd === "apply3") apply3();
else throw new Error("usage: recordings.ts export|apply|export2|apply2|export3|apply3 [--all]");
