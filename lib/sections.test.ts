import { describe, expect, it } from "vitest";
import { SECTIONS, section, sectionByPath, sectionOfId, sectionOfPath } from "./sections";

const keyOfPath = (path: string) => sectionOfPath(path).key;

describe("sections", () => {
  it("give every id to at most one section", () => {
    for (const a of SECTIONS)
      for (const b of SECTIONS)
        if (a !== b) expect(a.ids.last < b.ids.first || b.ids.last < a.ids.first, `${a.key} and ${b.key} overlap`).toBe(true);
  });

  it("find the section that owns an id", () => {
    expect(sectionOfId(1)?.key).toBe("violin");
    expect(sectionOfId(99999)?.key).toBe("violin");
    expect(sectionOfId(100001)?.key).toBe("chamber");
    expect(sectionOfId(0)).toBeNull();
  });

  it("find a section by its list's path", () => {
    expect(sectionByPath("/violin")?.key).toBe("violin");
    expect(sectionByPath("/chamber")?.key).toBe("chamber");
    expect(sectionByPath("/composers")).toBeNull();
    expect(section("chamber").path).toBe("/chamber");
  });
});

describe("sectionOfPath", () => {
  it("knows the chamber section's pages", () => {
    expect(keyOfPath("/chamber")).toBe("chamber");
    expect(keyOfPath("/piece/100098/schubert-piano-quintet-in-a-major-d-667-trout")).toBe("chamber");
    expect(keyOfPath("/piece/86/accolay-concerto-no-1-in-a-minor")).toBe("violin");
    expect(keyOfPath("/violin")).toBe("violin");
  });

  it("counts the pages of composers with chamber works only", () => {
    expect(keyOfPath("/composer/jenkins-john")).toBe("chamber");
    expect(keyOfPath("/composer/boccherini-luigi")).toBe("violin");
    expect(keyOfPath("/composer/bruch-max")).toBe("violin");
    expect(keyOfPath("/composers")).toBe("violin");
    expect(keyOfPath("/levels")).toBe("violin");
  });
});
