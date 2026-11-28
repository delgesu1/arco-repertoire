/**
 * Measures an advisor's cached prefix (system prompt + tools) with the real tokenizer (count_tokens: free, but it needs
 * ANTHROPIC_API_KEY). The section is the first argument: violin (the default), chamber or cello.
 *
 *   npx tsx scripts/advisor-tokens.ts cello
 *   NEXT_PUBLIC_CELLO_LIVE=1 npx tsx scripts/advisor-tokens.ts chamber   (the prompts as they read once the cello launches)
 */
import Anthropic from "@anthropic-ai/sdk";
import { buildChamberSystem } from "../lib/advisor/chamber-prompt";
import { CHAMBER_TOOLS } from "../lib/advisor/chamber-tools";
import { buildCelloSystem, buildSystem } from "../lib/advisor/prompt";
import { CELLO_TOOLS, TOOLS } from "../lib/advisor/tools";

const KITS = {
  violin: { system: buildSystem, tools: TOOLS },
  chamber: { system: buildChamberSystem, tools: CHAMBER_TOOLS },
  cello: { system: buildCelloSystem, tools: CELLO_TOOLS },
};

async function main() {
  const key = (process.argv[2] ?? "violin") as keyof typeof KITS;
  const kit = KITS[key];
  if (!kit) throw new Error(`no advisor "${key}": violin, chamber or cello`);
  const client = new Anthropic();
  const res = await client.messages.countTokens({
    model: "claude-haiku-5-5",
    system: kit.system(),
    tools: kit.tools,
    messages: [{ role: "user", content: "Hello" }],
  });
  console.log(`${key} advisor prefix: ${res.input_tokens} tokens (must stay well under 100,000)`);
}
main();
