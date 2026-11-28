import { afterEach, describe, expect, it, vi } from "vitest";
import { chamberPieces, getChamberPiece } from "../chamber/catalogue";
import { section, sectionOfId } from "../sections";
import { SOLO_CATALOGUES, getSoloPiece } from "../solo/catalogue";
import { SOLO, soloPieceHref } from "../solo/config";
import { CELLO_CATALOGUE_LISTED, CELLO_CATALOGUE_TEXT, CELLO_CATALOGUE_TOTAL } from "./cello-catalogue-text";
import { buildChamberSystem } from "./chamber-prompt";
import { buildCelloSystem, buildSystem } from "./prompt";
import { advisorSection } from "./shared";
import { CELLO_TOOLS, TOOLS, runCelloTool } from "./tools";

const cello = SOLO_CATALOGUES.cello.pieces;
const celloText = buildCelloSystem()[0].text;
const listedIds = [...CELLO_CATALOGUE_TEXT.matchAll(/^(\d+)\|/gm)].map((m) => Number(m[1]));

describe("which advisor answers", () => {
  it("is chamber's for chamber, the cello's only while the cello section has one, else the violin's", () => {
    expect(advisorSection("chamber")).toBe("chamber");
    expect(advisorSection("violin")).toBe("violin");
    expect(advisorSection(undefined)).toBe("violin");
    expect(advisorSection("viola")).toBe("violin");
    expect(advisorSection("cello")).toBe(section("cello").advisor ? "cello" : "violin");
  });

  it("gives the cello its own prompt and the solo tools", () => {
    expect(celloText).not.toBe(buildSystem()[0].text);
    expect(celloText).toMatch(/^You are the cello advisor on Arco Atlas/);
    expect(celloText).toContain(`lists ${CELLO_CATALOGUE_TOTAL.toLocaleString("en")} cello works`);
    expect(celloText).toContain("cc two or more cellos");
    expect(celloText).not.toContain("vv two or more violins");
    expect(celloText.endsWith(CELLO_CATALOGUE_TEXT)).toBe(true);
    // the same tools as the violin's, but for the example heading
    expect(CELLO_TOOLS.map((t) => t.name)).toEqual(TOOLS.map((t) => t.name));
  });

  it("points violin questions to the violin section and mixed groups to chamber", () => {
    expect(celloText).toContain("If someone asks about violin repertoire, say kindly that the violin section");
    expect(celloText).toMatch(/group of three or more .*chamber music section covers it/);
  });
});

describe("the cello advisor's catalogue", () => {
  it("lists only cello ids, each once, and leaves the rest to the tools", () => {
    expect(new Set(listedIds).size).toBe(listedIds.length);
    expect(listedIds.length).toBe(CELLO_CATALOGUE_LISTED);
    expect(listedIds.filter((id) => !getSoloPiece("cello", id))).toEqual([]);
    expect(CELLO_CATALOGUE_TOTAL).toBe(cello.length);
    expect(CELLO_CATALOGUE_LISTED).toBeGreaterThan(1500);
    expect(CELLO_CATALOGUE_LISTED).toBeLessThan(cello.length);
  });

  it("keeps the prompt below Haiku's 100K-token price step", () => {
    // about 0.61 tokens per character with the tools (the violin prompt: ~136K characters, about 83K tokens); measure with
    // `npx tsx scripts/advisor-tokens.ts cello`
    expect(celloText.length + JSON.stringify(CELLO_TOOLS).length).toBeLessThan(130_000);
  });

  it("includes works the section lists from violin and chamber, and its duos chamber lists too", () => {
    const fromOthers = listedIds.filter((id) => sectionOfId(id)?.key !== "cello");
    expect(fromOthers).toContain(440); // the Brahms Double Concerto, owned by the violin section
    expect(listedIds.some((id) => getSoloPiece("cello", id)!.sections?.includes("chamber") && sectionOfId(id)?.key === "cello")).toBe(true);
  });
});

describe("the ids the cello advisor links", () => {
  const crossListed = cello.filter((p) => sectionOfId(p.id)?.key !== "cello");
  const duos = cello.filter((p) => sectionOfId(p.id)?.key === "cello" && p.sections?.includes("chamber"));

  it("resolve in the cello list, each to its section's page", () => {
    expect(crossListed.length).toBe(148);
    for (const p of crossListed) expect(soloPieceHref(SOLO.cello, p)).toBe(`/cello/piece/${p.id}/${p.slug}`);
    expect(duos.length).toBe(576);
    for (const p of duos) expect(soloPieceHref(SOLO.cello, p)).toBe(`/piece/${p.id}/${p.slug}`);
  });

  it("resolve in the chamber list too for the cello duos, once the cello section launches", () => {
    for (const p of duos) expect(Boolean(getChamberPiece(p.id))).toBe(section("cello").live);
    if (!section("cello").live) expect(chamberPieces.some((x) => sectionOfId(x.id)?.key === "cello")).toBe(false);
  });

  it("are checked against their titles before they reach the page", async () => {
    const duo = duos[0];
    const ok = await runCelloTool("show_results", {
      title: "Picks",
      items: [
        { id: 440, title_hint: "Brahms Double Concerto in A minor", reason: "r" },
        { id: duo.id, title_hint: duo.title, reason: "r" },
      ],
    });
    expect(ok.isError).toBeFalsy();
    expect(ok.ui).toMatchObject({ kind: "results", items: [{ id: 440 }, { id: duo.id }] });
    // a violin work the cello section doesn't list is no cello id
    const violinOnly = SOLO_CATALOGUES.violin.pieces.find((p) => !getSoloPiece("cello", p.id))!;
    const bad = await runCelloTool("show_results", { title: "x", items: [{ id: violinOnly.id, title_hint: violinOnly.title, reason: "r" }] });
    expect(bad.isError).toBe(true);
  });
});

describe("the cello advisor's tools", () => {
  it("search the cello catalogue, with the cello as a filler word", async () => {
    const r = await runCelloTool("search_catalogue", { query: "elgar cello concerto" });
    expect(r.isError).toBeFalsy();
    expect(r.result).toMatch(/^\d+ matches/);
    expect(r.result).toContain("Edward Elgar|Concerto in E minor, Op. 85");
    const studies = await runCelloTool("search_catalogue", { type: "etude", query: "popper", limit: 40 });
    expect(studies.status).toBe("Searching études & caprices · “popper”…");
    const ids = [...studies.result.matchAll(/^(\d+)\|/gm)].map((m) => Number(m[1]));
    expect(ids.length).toBeGreaterThan(10);
    expect(ids.every((id) => getSoloPiece("cello", id)?.type === "etude")).toBe(true);
  });

  it("names a setting in cello words", async () => {
    const r = await runCelloTool("search_catalogue", { setting: "duo", level_max: 4 });
    expect(r.status).toBe("Searching two or more cellos · levels 1–4…");
  });

  it("say where a work listed from another section comes from, and each part's level", async () => {
    const r = await runCelloTool("get_pieces", { ids: [440] });
    expect(r.result).toContain("from the violin section; the level here is the cello part's");
    expect(r.result).toMatch(/part levels: violin \d+, cello \d+/);
    expect(r.result).toContain("scoring: violin, cello, orchestra");
  });
});

describe("with the cello section off, the violin and chamber advisors don't know it", () => {
  it("their prompts never mention it", () => {
    if (section("cello").live) return;
    expect(buildSystem()[0].text).not.toMatch(/cello section/);
    expect(buildChamberSystem()[0].text).not.toMatch(/cello section/);
  });
});

describe("with the cello section on", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("the violin and chamber prompts add a pointer to it and change nothing else", async () => {
    vi.stubEnv("NEXT_PUBLIC_CELLO_LIVE", "0");
    vi.resetModules();
    const offViolin = (await import("./prompt")).buildSystem()[0].text;
    const offChamberMod = await import("./chamber-prompt");
    const off = await import("./chamber-catalogue-text");
    const offChamberText = off.CHAMBER_CATALOGUE_TEXT;
    const offChamber = offChamberMod.buildChamberSystem()[0].text.replace(offChamberText, "");
    expect(offViolin).not.toMatch(/cello section/);

    vi.stubEnv("NEXT_PUBLIC_CELLO_LIVE", "1");
    vi.resetModules();
    expect((await import("../sections")).section("cello").advisor).toBe(true);
    const onViolin = (await import("./prompt")).buildSystem()[0].text;
    const on = await import("./chamber-catalogue-text");
    const onChamberText = on.CHAMBER_CATALOGUE_TEXT;
    const onChamber = (await import("./chamber-prompt")).buildChamberSystem()[0].text.replace(onChamberText, "");

    const violinPointer =
      "\n- The site also has a cello section, with its own list and advisor. If someone asks about repertoire for the cello (a cello concerto, sonata or study), say kindly that Arco Atlas has it in its cello section (in the menu at the top of the page), never that the site lacks it, and don't offer violin works in its place; works for violin and cello together (the Brahms Double Concerto, the Kodály Duo) are here too and may be mentioned.";
    expect(onViolin).toContain(violinPointer);
    expect(onViolin.replace(violinPointer, "")).toBe(offViolin);

    expect(onChamber).toContain("say kindly that the violin or cello section");
    // the catalogue's count is the chamber list's, with its cello duos (lib/chamber/catalogue.ts)
    expect(on.CHAMBER_TOTAL - off.CHAMBER_TOTAL).toBe(576);
    const back = onChamber
      .replace(`lists ${on.CHAMBER_TOTAL.toLocaleString("en")} works`, `lists ${off.CHAMBER_TOTAL.toLocaleString("en")} works`)
      .replace("violin or cello and piano sonatas", "violin and piano sonatas")
      .replace("in the site's violin or cello section", "in the site's violin section")
      .replace("harder than the violin's or the cello's", "harder than the violin's")
      .replace(/\n- The site also has violin and cello sections[^\n]*/, "");
    expect(back).toBe(offChamber);
  });
});
