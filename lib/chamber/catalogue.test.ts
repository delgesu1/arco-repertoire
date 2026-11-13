import { describe, expect, it } from "vitest";
import data from "../../data/build/chamber.json";
import { CHAMBER_BY_RENOWN, CHAMBER_TOTAL } from "../advisor/chamber-catalogue-text";
import { sectionOfId } from "../sections";
import { CELLO_DUOS_LISTED, chamberCatalogue, chamberPieces } from "./catalogue";

const celloOwned = (id: number) => sectionOfId(id)?.key === "cello";

// the tests run without NEXT_PUBLIC_CELLO_LIVE, as a deploy before the cello section's launch builds
describe("the chamber catalogue before the cello section launches", () => {
  it("leaves out the cello section's duos, and only them", () => {
    expect(CELLO_DUOS_LISTED).toBe(false);
    const all = data.pieces as { id: number }[];
    expect(all.some((p) => celloOwned(p.id))).toBe(true);
    expect(chamberPieces.some((p) => celloOwned(p.id))).toBe(false);
    expect(chamberPieces.length).toBe(all.filter((p) => !celloOwned(p.id)).length);
    expect(chamberCatalogue.version).not.toBe(data.version);
  });
  it("gives the advisor the same works", () => {
    expect(CHAMBER_TOTAL).toBe(chamberPieces.length);
    expect(CHAMBER_BY_RENOWN.some(celloOwned)).toBe(false);
  });
});
