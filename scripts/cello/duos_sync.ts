/**
 * Keeps the chamber section's cello duo entries in step with the cello records they point at (docs/cello-plan.md,
 * phase 7). `duos.ts apply` writes those entries from the grades, but it only rewrites the candidates it is given: a
 * later import that respells a composer, corrects a title or drops a duplicate leaves an entry stale, and the chamber
 * check then fails. This script repairs exactly that and nothing else:
 *   - an entry whose `celloId` is no longer in data/cello/works.json is removed (its chamber id stays reserved in
 *     data/chamber/id-registry.json);
 *   - composer and title are copied from the cello record, which owns them (decision 6).
 * Levels and part levels are not touched: if the cello level changed, run `duos.ts prep` and `apply`.
 *
 *   npx tsx scripts/cello/duos_sync.ts        then scripts/chamber/check.ts and the builds
 */
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(__dirname, "..", "..");
const cello = new Map((JSON.parse(readFileSync(join(ROOT, "data/cello/works.json"), "utf8")) as { id: number; composer: string; title: string }[]).map((w) => [w.id, w]));
const path = join(ROOT, "data/chamber/works.json");
const works = JSON.parse(readFileSync(path, "utf8")) as { id: number; celloId?: number; composer: string; title: string }[];
let removed = 0;
let renamed = 0;
const out = works.filter((w) => {
  if (w.celloId == null) return true;
  const c = cello.get(w.celloId);
  if (!c) {
    console.log(`removed ${w.id} ${w.composer}: ${w.title} (cello ${w.celloId} is gone)`);
    removed++;
    return false;
  }
  if (w.composer !== c.composer || w.title !== c.title) {
    console.log(`${w.id}: "${w.composer}: ${w.title}" → "${c.composer}: ${c.title}"`);
    w.composer = c.composer;
    w.title = c.title;
    renamed++;
  }
  return true;
});
if (removed || renamed) writeFileSync(path, JSON.stringify(out, null, 1) + "\n");
console.log(`${removed} removed, ${renamed} brought in step with the cello record`);
