import { describe, expect, it } from "vitest";
import { queryTokens, soloOptional } from "../search";
import type { SettingKey } from "../types";
import { SETTING_KEYS } from "../vocab";
import { CELLO } from "./cello";
import { soloPieceHref } from "./config";
import { soloVocab } from "./vocab";

const { finderSentence, resultsHeading, settingLabel } = soloVocab(CELLO);

// the wording is written out here on purpose, not derived from the code under test
const SETTING_WORDS: Record<SettingKey, string> = {
  solo: "for solo cello",
  piano: "with piano",
  orchestra: "with orchestra",
  duo: "for two or more cellos",
  continuo: "with continuo",
  other: "for other ensembles",
};

describe("the cello's finder sentence", () => {
  it("has wording for every setting", () => {
    expect(CELLO.settings.map((s) => s.key).sort()).toEqual([...SETTING_KEYS].sort());
  });

  for (const setting of SETTING_KEYS)
    it(`Show me any piece ${SETTING_WORDS[setting]} around level 4`, () => {
      expect(finderSentence(null, setting, 4, false)).toBe(`Show me any piece ${SETTING_WORDS[setting]} around level 4`);
    });

  it("reads like the violin's elsewhere", () => {
    expect(finderSentence(null, null, null, false)).toBe("Show me any piece in any setting at any level");
    expect(finderSentence("concerto", "orchestra", 9, true)).toBe("Show me concertos with orchestra at level 9");
    expect(finderSentence("etude", "solo", 6, false)).toBe("Show me études & caprices for solo cello around level 6");
  });

  it("names the cello in the results heading and the setting labels", () => {
    expect(resultsHeading(null, "solo")).toBe("Pieces for solo cello");
    expect(resultsHeading("suite", "duo")).toBe("Suites & sets for two or more cellos");
    expect(settingLabel("duo")).toBe("Two or more cellos");
  });
});

describe("the cello list", () => {
  it("lets a search leave out the instrument, in either spelling", () => {
    expect(queryTokens("elgar cello concerto", soloOptional(CELLO))).toEqual(["elgar", "concerto"]);
    expect(queryTokens("violoncello sonata", soloOptional(CELLO))).toEqual(["sonata"]);
    // the violin is a word like any other here
    expect(queryTokens("violin cello sonata", soloOptional(CELLO))).toEqual(["violin", "sonata"]);
  });

  it("links its own works to their page, and another section's to the cello's view of it", () => {
    expect(soloPieceHref(CELLO, { id: 200003, slug: "dvorak-concerto-in-b-minor-op-104" } as never)).toBe(
      "/piece/200003/dvorak-concerto-in-b-minor-op-104",
    );
    expect(soloPieceHref(CELLO, { id: 440, slug: "brahms-double-concerto" } as never)).toBe("/cello/piece/440/brahms-double-concerto");
  });
});
