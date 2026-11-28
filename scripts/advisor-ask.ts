/**
 * Asks a running site's advisor the test questions of docs/cello-advisor-test.md and checks every work it links: each
 * [[id]] in the reply and each id it shows with show_results must be a work of the section's list, and its address the
 * one that section's page gives it. It prints each reply for reading; the token counts are in the server's console
 * ("advisor turn (cello): … in=… cacheRead=… cacheWrite=… out=…").
 *
 * BILLED TO THE API KEY of the server it talks to (about $0.15 for the whole set: docs/cello-advisor-test.md).
 *
 *   NEXT_PUBLIC_CELLO_LIVE=1 npx next dev                      (in another terminal; it reads ANTHROPIC_API_KEY from .env.local)
 *   NEXT_PUBLIC_CELLO_LIVE=1 npx tsx scripts/advisor-ask.ts    [--base http://localhost:3000] [--only 1,4,9]
 *
 * The flag must be on here too: the ids are checked against the lists as they read from the cello section's launch.
 */
import { getChamberPiece } from "../lib/chamber/catalogue";
import { section } from "../lib/sections";
import { getSoloPiece } from "../lib/solo/catalogue";
import { SOLO, soloPieceHref } from "../lib/solo/config";
import type { PieceBase } from "../lib/types";

type Section = "violin" | "chamber" | "cello";
interface Question {
  section: Section;
  text: string;
  /** what the reply must say (a pointer to another section): checked loosely, read the reply as well */
  says?: RegExp;
  /** a second turn: the answer to the advisor's question, if it asks one, or a follow-up */
  then?: string;
}

// the numbers are docs/cello-advisor-test.md's
export const QUESTIONS: Question[] = [
  { section: "cello", text: "My student is at about level 3. Which short pieces with piano could she play next?" },
  { section: "cello", text: "Something lyrical and unaccompanied around level 5" },
  { section: "cello", text: "What could my son play for his ABRSM Grade 6 cello exam? He likes lively pieces." },
  { section: "cello", text: "I love the Elgar Concerto but it's far too hard for me. Something like it, but easier?" },
  { section: "cello", text: "I teach cello. Which studies would you use to introduce thumb position? Nothing too hard." },
  { section: "cello", text: "Just finished the Saint-Saëns Concerto No. 1. What could come next?" },
  { section: "cello", text: "Baroque sonatas with continuo around level 3–4 for a student recital" },
  { section: "cello", text: "Is the Brahms Double Concerto realistic for a strong conservatory cellist? How hard is the cello part?" },
  { section: "cello", text: "Pieces for a cello quartet, four cellos, around level 4" },
  { section: "cello", text: "My daughter plays violin and I play cello. What duos could we play together?", says: /chamber/i },
  { section: "cello", text: "We're a piano trio looking for a Haydn trio to start with.", says: /chamber/i },
  { section: "cello", text: "What's a good violin concerto for an advanced teenager?", says: /violin section/i },
  { section: "chamber", text: "Cello and piano sonatas around level 5 for a student cellist and a strong pianist" },
  { section: "violin", text: "Are there cello concertos on this site? I'm looking for one around level 6.", says: /cello section/i },
];

const arg = (name: string) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const BASE = arg("--base") ?? "http://localhost:3000";
const ONLY = arg("--only")?.split(",").map(Number);

/** a work as the section's list has it, and the address its page gives it */
function resolve(s: Section, id: number): { piece: PieceBase; href: string } | null {
  if (s === "chamber") {
    const p = getChamberPiece(id);
    return p ? { piece: p, href: `/piece/${p.id}/${p.slug}` } : null;
  }
  const p = getSoloPiece(s, id);
  return p ? { piece: p, href: soloPieceHref(SOLO[s], p) } : null;
}

async function ask(s: Section, message: string, prior?: { history: string; sig: string; cid: string }) {
  const res = await fetch(`${BASE}/api/advisor`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ message, section: s, ...(prior ?? {}) }),
  });
  if (!res.ok || !res.body) throw new Error(`${res.status} ${await res.text()}`);
  let text = "";
  const shown: number[] = [];
  const errors: string[] = [];
  let question: string | null = null;
  let done: { history: string; sig: string; cid: string } | undefined;
  const dec = new TextDecoder();
  let buf = "";
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buf += dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf("\n\n")) >= 0) {
      const block = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const ev = block.match(/^event: (.+)$/m)?.[1];
      const data = block.match(/^data: (.+)$/m)?.[1];
      if (!ev || !data) continue;
      const d = JSON.parse(data);
      if (ev === "text") text += d.delta;
      else if (ev === "replace") text = d.text;
      else if (ev === "error") errors.push(d.message);
      else if (ev === "ui" && d.kind === "results") shown.push(...d.items.map((x: { id: number }) => x.id));
      else if (ev === "ui" && d.kind === "question") question = `${d.question} [${d.options.join(" / ")}]`;
      else if (ev === "done") done = { history: d.history, sig: d.sig, cid: d.cid };
    }
  }
  return { text, shown, errors, question, done };
}

async function main() {
  if (!section("cello").live) throw new Error("run with NEXT_PUBLIC_CELLO_LIVE=1 (the ids are checked against the lists as launched)");
  let bad = 0;
  for (const [n, q] of QUESTIONS.entries()) {
    if (ONLY && !ONLY.includes(n + 1)) continue;
    console.log(`\n━━ ${n + 1}. [${q.section}] ${q.text}`);
    let r = await ask(q.section, q.text);
    let reply = r.text;
    let shown = r.shown;
    if (r.question) {
      console.log(`   asked: ${r.question}`);
      // answer its question with its first option, as a visitor tapping it would
      const first = r.question.match(/\[(.+?)(?: \/|\])/)?.[1] ?? "Either is fine";
      r = await ask(q.section, q.then ?? first, r.done);
      reply += `\n[answered "${q.then ?? first}"]\n${r.text}`;
      shown = [...shown, ...r.shown];
    }
    console.log(reply.replace(/^/gm, "   "));
    if (r.errors.length) console.log(`   ERRORS: ${r.errors.join(" | ")}`);
    const marked = [...reply.matchAll(/\[\[(\d+)\]\]/g)].map((m) => Number(m[1]));
    for (const [kind, ids] of [["text", marked], ["picks", shown]] as const)
      for (const id of [...new Set(ids)]) {
        const w = resolve(q.section, id);
        if (!w) bad++;
        console.log(`   ${w ? "ok " : "BAD"} ${kind} ${id}${w ? ` → ${w.href}  (${w.piece.composerName}: ${w.piece.title}, level ${w.piece.level})` : ` is not in the ${q.section} list`}`);
      }
    if (q.says && !q.says.test(reply)) {
      bad++;
      console.log(`   CHECK: the reply should say ${q.says}`);
    }
  }
  console.log(`\n${bad ? `${bad} problem(s)` : "every linked id resolves"}; read each reply against docs/cello-advisor-test.md`);
  process.exit(bad ? 1 : 0);
}
main();
