# Cello work details: how to continue

1. IMSLP (done 2026-11-13): `python3 scripts/cello/details.py fetch parse` → `data/cello/details/imslp.json` (blocks cached in
   `data/cache/imslp-work/`, shared with the violin pipeline; fetch asks only for pages not cached, through
   `scripts/chamber/fetch_throttled.py`).
2. Research, the well-known repertoire works only (popularity "well-known", not studies or technique; the owner's October call):
   `python3 scripts/cello/details.py export` wrote `to-research/c001–c003.json` (116 works with a need left after IMSLP).
   Brief: `data/details/research/BRIEF.md`, with these changes: input `data/cello/details/research/to-research/<chunk>.json`,
   output `data/cello/details/research/done/<chunk>.json`, and each answer also gives `"sourceFor": {"<field>": "<url>"}`, one
   source per fact (the merge keeps it as `researchSources`). A field without a source is left null.
3. Merge: `python3 scripts/cello/details.py merge` → `data/cello/details/works.json` and `public/data/cello-details.json`, then
   `npx tsx scripts/build-cello.ts` (other titles are searched; IMSLP's length fills a missing one).

**Status 2026-11-13:** 45 of the 116 answered (`done/c001–c003.json`); the other 71 are the ids in `to-research/` not in
`done/` (mostly years and other titles of baroque works and arrangements, plus movements for Schumann Op. 102, Herbert
Concerto No. 2, Schnittke Nos. 1–2, Weinberg, Panufnik, Chin, Rodrigo, Suite italienne, Boccherini G. 480/482, Marcello,
Tartini, Sammartini, Monn, Romberg). Lookups through Wikipedia's API (en, de) with the throttled fetcher worked; most
"other titles" needs end empty, since few of these works have one.
