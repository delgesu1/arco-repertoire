import { chamberCatalogue } from "@/lib/chamber/catalogue";

/**
 * The chamber list's catalogue (components/chamber/ChamberExplorer.tsx), written at build time from data/build/chamber.json
 * as lib/chamber/catalogue.ts reads it: without the cello section's duos until the cello section launches. It is served
 * from here rather than from public/ so that a build with the cello section hidden never ships them.
 */
export const dynamic = "force-static";

export function GET() {
  return new Response(JSON.stringify(chamberCatalogue), { headers: { "Content-Type": "application/json" } });
}
