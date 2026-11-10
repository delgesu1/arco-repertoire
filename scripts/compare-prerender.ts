/**
 * Compares the prerendered pages of two production builds, to prove a refactor changes nothing a visitor or a crawler sees
 * (docs/new-instrument-playbook.md, decision 6: the existing sections' pages must render unchanged).
 *
 *   npx tsx scripts/compare-prerender.ts <build A> <build B> [--allow-new]
 *
 * A build is a `.next` folder (its `server/app` and `BUILD_ID`), or a copy of one holding `app/` (the contents of
 * `.next/server/app`) and `BUILD_ID`. Every page's HTML, RSC payloads (the page's and its prefetch segments'), route
 * metadata and route bodies (sitemap, robots, icons) are compared.
 *
 * Normalised first, and nothing else: what the bundler names rather than what the page says. The build id (random per
 * build), the hashed file names of JS and CSS chunks, the numeric ids of client modules in the RSC payload
 * ("5:I[70119,…,"Brand"]": the export name stays compared) and the route cache's hash of the page module. Two builds of
 * the same commit compare equal under these rules; a moved module or a new import renames chunks without changing a page.
 *
 * Prints every page that differs (with its first differing line), or is missing from B, or is new in B; exits 1 on any of
 * them. --allow-new lists pages new in B without failing (a hidden section added beside the existing ones).
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const args = process.argv.slice(2);
const allowNew = args.includes("--allow-new");
const [dirA, dirB] = args.filter((a) => !a.startsWith("--"));
if (!dirA || !dirB) {
  console.error("usage: npx tsx scripts/compare-prerender.ts <build A> <build B> [--allow-new]");
  process.exit(2);
}

const FILE = /\.(html|rsc|meta|body)$/;

function open(dir: string) {
  const app = [join(dir, "server", "app"), join(dir, "app")].find((d) => existsSync(d));
  if (!app || !existsSync(join(dir, "BUILD_ID"))) {
    console.error(`${dir}: not a build (no server/app or app, or no BUILD_ID)`);
    process.exit(2);
  }
  const files: string[] = [];
  const walk = (d: string) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) walk(p);
      else if (FILE.test(name)) files.push(relative(app, p));
    }
  };
  walk(app);
  return { app, buildId: readFileSync(join(dir, "BUILD_ID"), "utf8").trim(), files: new Set(files) };
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function normalise(text: string, buildId: string): string {
  return (
    text
      .replace(new RegExp(escape(buildId), "g"), "<build-id>")
      // chunk files are named by a hash of their contents and of how the bundler split the modules
      .replace(/\/_next\/static\/chunks\/[\w.~-]+?\.(js|css)\b/g, "/_next/static/chunks/<chunk>.$1")
      // a client component's module id (the export name after it is still compared); in HTML the payload is escaped
      .replace(/\bI\[\d+,/g, "I[<module>,")
      // the route cache's key holds a hash of the page's module
      .replace(/\/route-cache\/([A-Z_]+)\/[0-9a-f]{16,}\//g, "/route-cache/$1/<hash>/")
  );
}

/** "piece/86/x.segments/_full.segment.rsc" and "piece/86/x.html" are both the page /piece/86/x */
const pageOf = (file: string) => "/" + file.replace(/\.segments\/.*$/, "").replace(FILE, "").replace(/^index$/, "");

const a = open(dirA);
const b = open(dirB);

const differing = new Map<string, string>(); // page → first differing line
const missing = new Set<string>();
const added = new Set<string>();

for (const f of a.files) {
  if (!b.files.has(f)) {
    missing.add(pageOf(f));
    continue;
  }
  const ra = readFileSync(join(a.app, f));
  const rb = readFileSync(join(b.app, f));
  if (ra.equals(rb)) continue;
  // icons and preview images are binary: bytes must match
  const binary = f.endsWith(".body") && !/\.(xml|txt)\.body$/.test(f);
  const ta = binary ? null : normalise(ra.toString("utf8"), a.buildId);
  const tb = binary ? null : normalise(rb.toString("utf8"), b.buildId);
  if (ta !== null && ta === tb) continue;
  const page = pageOf(f);
  if (differing.has(page)) continue;
  let where = `${f}: binary content differs`;
  if (ta !== null && tb !== null) {
    let i = 0;
    while (i < ta.length && ta[i] === tb[i]) i++;
    where = `${f} at ${i}:\n      A …${ta.slice(Math.max(0, i - 60), i + 100)}\n      B …${tb.slice(Math.max(0, i - 60), i + 100)}`;
  }
  differing.set(page, where);
}
for (const f of b.files) if (!a.files.has(f)) added.add(pageOf(f));
for (const p of missing) added.delete(p);

const pagesA = new Set([...a.files].map(pageOf));
console.log(`A ${dirA}: ${pagesA.size} pages (${a.files.size} files)`);
console.log(`B ${dirB}: ${new Set([...b.files].map(pageOf)).size} pages (${b.files.size} files)`);
if (differing.size) {
  console.log(`\n${differing.size} page(s) differ:`);
  for (const [page, where] of differing) console.log(`  ${page}\n    ${where}`);
}
if (missing.size) console.log(`\n${missing.size} page(s) of A missing from B:\n${[...missing].map((p) => `  ${p}`).join("\n")}`);
if (added.size)
  console.log(
    `\n${added.size} page(s) new in B${allowNew ? " (allowed)" : ""}:\n${[...added].sort().slice(0, 200).map((p) => `  ${p}`).join("\n")}` +
      (added.size > 200 ? `\n  … and ${added.size - 200} more` : ""),
  );
const failed = differing.size + missing.size + (allowNew ? 0 : added.size);
console.log(failed ? `\nDIFFERENT: ${failed} page(s)` : `\nIDENTICAL: all ${pagesA.size} pages of A match B`);
process.exit(failed ? 1 : 0);
