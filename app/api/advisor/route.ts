import Anthropic from "@anthropic-ai/sdk";
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { isConversationId, logTurn } from "@/lib/advisor/chat-log";
import { buildChamberSystem } from "@/lib/advisor/chamber-prompt";
import { CHAMBER_TOOLS, runChamberTool } from "@/lib/advisor/chamber-tools";
import { safeLength, stripLeakedCalls } from "@/lib/advisor/leaked-call";
import { MODEL, buildCelloSystem, buildSystem } from "@/lib/advisor/prompt";
import { advisorSection, repeats, type AdvisorKit, type AdvisorSection, type UiEvent } from "@/lib/advisor/shared";
import { CELLO_TOOLS, TOOLS, runCelloTool, runTool } from "@/lib/advisor/tools";

export const maxDuration = 120;

const MAX_MESSAGE = 1200;
const MAX_HISTORY_BYTES = 400_000;
const MAX_USER_TURNS = 24;
const SOFT_TOKEN_LIMIT = 150_000; // suggest a fresh conversation beyond this (the catalogue alone is ~90K)
const MAX_LOOPS = 6;
// sent when a tool call came as text and could not be run as it was, so the model makes the call properly
const MAKE_THE_CALL =
  "(From the site, not the visitor: your last reply wrote a tool call out as text, so the visitor never saw it. Make that call now with the tool itself, and don't write your reply again.)";

// ── tiny per-instance rate limit (the Vercel firewall rule is the real guard) ──
const hits = new Map<string, number[]>();
function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 10 * 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 40;
}

// ── history signing: the client keeps the conversation; we only accept what we produced ──
const secret = () =>
  process.env.ADVISOR_SECRET ?? createHash("sha256").update(`advisor:${process.env.ANTHROPIC_API_KEY ?? ""}`).digest("hex");
const sign = (s: string) => createHmac("sha256", secret()).update(s).digest("base64url");
function verify(s: string, sig: string) {
  const a = Buffer.from(sign(s));
  const b = Buffer.from(sig ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
}

type Body = { history?: string; sig?: string; cid?: string; message?: string; context?: string; section?: string };


// the violin list's advisor, the chamber list's (/chamber), which knows its own catalogue and matches works to a group, and
// the cello list's (/cello: the violin's tools over the cello catalogue, in cello words), once the cello section has one
const KITS: Record<AdvisorSection, AdvisorKit> = {
  violin: { buildSystem, tools: TOOLS, runTool },
  chamber: { buildSystem: buildChamberSystem, tools: CHAMBER_TOOLS, runTool: runChamberTool },
  cello: { buildSystem: buildCelloSystem, tools: CELLO_TOOLS, runTool: runCelloTool },
};

export async function POST(req: Request) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return Response.json({ error: "The advisor isn't switched on yet." }, { status: 503 });
  }
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (limited(ip)) return Response.json({ error: "Too many questions in a short time — try again in a few minutes." }, { status: 429 });

  let body: Body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Bad request" }, { status: 400 });
  }
  const text = (body.message ?? "").trim().slice(0, MAX_MESSAGE);
  if (!text) return Response.json({ error: "Empty message" }, { status: 400 });

  const section = advisorSection(body.section);
  const kit = KITS[section];
  const toolNames = kit.tools.map((t) => t.name);
  // a chamber or cello conversation is signed with its section, so another section's advisor can't continue it
  const signed = (h: string) => (section === "violin" ? h : `${section}:${h}`);

  let history: Anthropic.MessageParam[] = [];
  if (body.history) {
    if (body.history.length > MAX_HISTORY_BYTES || !verify(signed(body.history), body.sig ?? "")) {
      return Response.json({ error: "reset", message: "Let's start a fresh conversation." }, { status: 409 });
    }
    history = JSON.parse(body.history);
  }
  if (history.filter((m) => m.role === "user" && typeof m.content === "string").length >= MAX_USER_TURNS) {
    return Response.json({ error: "reset", message: "This conversation is getting long — start a fresh one?" }, { status: 409 });
  }

  // groups a conversation's turns in the chat log; only continued while the signed history is
  const cid = body.history && isConversationId(body.cid) ? body.cid : randomUUID();

  const context = body.context ? `[Browsing context: ${body.context.slice(0, 600)}]\n\n` : "";
  const messages: Anthropic.MessageParam[] = [...history, { role: "user", content: context + text }];

  const client = new Anthropic();
  const enc = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (event: string, data: unknown) =>
        controller.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`));
      const usage = { input: 0, cacheRead: 0, cacheWrite: 0, output: 0, lastInput: 0 };
      const started = Date.now();
      // the text of each round; a model that wrote its reply before show_results sometimes writes it again after the result
      const rounds: string[] = [];
      let errored = false;
      try {
        for (let loop = 0; loop < MAX_LOOPS; loop++) {
          const s = client.messages.stream(
            {
              model: MODEL,
              max_tokens: 16000,
              system: kit.buildSystem(),
              tools: kit.tools,
              tool_choice: { type: "auto" },
              thinking: { type: "adaptive", display: "summarized" },
              output_config: { effort: "xhigh" },
              cache_control: { type: "ephemeral" },
              messages,
            },
            { signal: req.signal },
          );
          let loopText = "";
          // text that could be the start of a tool call written out as text waits until the round ends (lib/advisor/leaked-call.ts)
          let shown = 0;
          s.on("text", (delta) => {
            loopText += delta;
            const safe = safeLength(loopText, toolNames);
            if (safe > shown) {
              send("text", { delta: loopText.slice(shown, safe) });
              shown = safe;
            }
          });
          s.on("thinking", (delta) => send("thinking", { delta }));
          const msg = await s.finalMessage();
          const leak = stripLeakedCalls(loopText, toolNames);
          let content: Anthropic.ContentBlockParam[] = msg.content;
          if (leak.calls.length) {
            loopText = leak.text;
            content = msg.content
              .map((b) => (b.type === "text" ? { ...b, text: stripLeakedCalls(b.text, toolNames).text } : b))
              .filter((b) => b.type !== "text" || b.text.trim());
            // the history needs some text from this turn when the reply was nothing but the call
            if (!content.some((b) => b.type === "text")) content.push({ type: "text", text: "I've put my picks in the list." });
          }
          if (loopText.length > shown) send("text", { delta: loopText.slice(shown) });
          if (loopText.trim()) {
            const kept = rounds.filter((t) => !repeats(t, loopText));
            if (kept.length < rounds.length) send("replace", { text: [...kept, loopText].map((t) => t.trim()).join("\n\n") });
            rounds.splice(0, rounds.length, ...kept, loopText);
          }
          const u = msg.usage;
          usage.input += u.input_tokens;
          usage.cacheRead += u.cache_read_input_tokens ?? 0;
          usage.cacheWrite += u.cache_creation_input_tokens ?? 0;
          usage.output += u.output_tokens;
          usage.lastInput = u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0);

          if (msg.stop_reason === "refusal") {
            errored = true;
            send("error", { message: "I can't help with that one — try asking about repertoire." });
            messages.push({ role: "assistant", content });
            break;
          }
          const toolUses = msg.content.filter((b): b is Anthropic.ToolUseBlock => b.type === "tool_use");
          messages.push({ role: "assistant", content });
          if (msg.stop_reason === "max_tokens" && toolUses.length) {
            errored = true;
            send("error", { message: "That took too long to work out — could you narrow it down a little?" });
            break;
          }
          if (!toolUses.length) {
            // a call the model wrote out as text: run it as if it had been made; one that can't be run goes back to the model
            let retry = false;
            for (const c of leak.calls) {
              const out = c.input == null ? null : await kit.runTool(c.name, c.input);
              if (!out || out.isError) {
                retry = true;
                continue;
              }
              console.log(`advisor (${section}): ran a ${c.name} call that came as text`);
              if (out.status) send("status", { text: out.status });
              if (out.ui) send("ui", out.ui satisfies UiEvent);
            }
            if (retry && loop < MAX_LOOPS - 1) {
              console.log(`advisor (${section}): asked the model to make a call it wrote as text`);
              messages.push({ role: "user", content: MAKE_THE_CALL });
              if (loopText.trim()) send("text", { delta: "\n\n" });
              continue;
            }
            break;
          }

          const results: Anthropic.ToolResultBlockParam[] = [];
          let endTurn = false;
          for (const t of toolUses) {
            const out = await kit.runTool(t.name, t.input);
            if (out.status) send("status", { text: out.status });
            if (out.ui) send("ui", out.ui satisfies UiEvent);
            if (out.endTurn) endTurn = true;
            results.push({ type: "tool_result", tool_use_id: t.id, content: out.result, ...(out.isError ? { is_error: true } : {}) });
          }
          messages.push({ role: "user", content: results });
          if (endTurn) break;
          if (loopText.trim()) send("text", { delta: "\n\n" });
        }
      } catch (err) {
        const aborted = req.signal.aborted;
        if (!aborted) {
          errored = true;
          console.error("advisor error", err instanceof Anthropic.APIError ? `${err.status} ${err.message}` : String(err));
          send("error", {
            message:
              err instanceof Anthropic.APIError && err.status === 400
                ? "Something went wrong with this conversation — please start a fresh one."
                : "The advisor is busy right now — please try again in a moment.",
            reset: err instanceof Anthropic.APIError && err.status === 400,
          });
        }
      }
      // the console line carries usage only; message text goes to the chat log (lib/advisor/chat-log.ts), never to the logs
      console.log(
        `advisor turn (${section}): ${Date.now() - started}ms in=${usage.input} cacheRead=${usage.cacheRead} cacheWrite=${usage.cacheWrite} out=${usage.output} ctx=${usage.lastInput}`,
      );
      const serialized = JSON.stringify(messages);
      send("done", {
        history: serialized,
        sig: sign(signed(serialized)),
        cid,
        nearLimit: usage.lastInput > SOFT_TOKEN_LIMIT,
      });
      await logTurn({
        conversationId: cid,
        section,
        userMessage: text,
        browsingContext: body.context ?? "",
        assistantMessage: rounds.join("\n\n").trim(),
        errored,
        usage,
        durationMs: Date.now() - started,
      });
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
