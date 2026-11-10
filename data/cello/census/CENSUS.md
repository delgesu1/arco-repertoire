# Cello census (IMSLP)

Generated 2026-11-10 by `npx tsx scripts/cello/imslp_census.ts` from the harvest of `python3 scripts/cello/imslp_harvest.py` (cache in `data/cache/cello-imslp/`, not in git). Phases 1 and 3 of `docs/cello-plan.md`.

## Method
- **Harvest by scoring category**: every page in the 64 cello scoring categories that hold pages (`harvest.json`), originals and arrangements ("(arr)") kept apart. A page with an original cello scoring is a **candidate**; a page that only has an arrangement for cello is a **lead** (`arrangements.jsonl`), admitted one by one under decision 2's evidence rule.
- **Works, not pages.** A page for a whole opus ("6 Sonatas, Op.5") counts as the works it holds, less those that have pages of their own. A set of studies is one page here; decision 5 decides later which sets get a row per study.
- **Floor evidence** comes from IMSLP's own categories: "Pages with commercial recordings" (mostly Naxos Music Library matches), first editions, Hofmeister's Monatsbericht, audio on the page, and "Works not in public domain" (recent uploads, mostly by living composers).
- Ensembles of three or more cellos are not harvested again: the same-instrument expansion of October 2026 covered them, and phase 7 cross-lists its 66 cello ensembles.

## Headline
|  | pages | works |
|---|---:|---:|
| Pages harvested | 6,272 | – |
| … with an original cello scoring (candidates) | 4,382 | 6,065 |
| …… repertoire | 4,053 | 5,705 |
| …… studies, methods and exercises | 329 | – |
| … arrangement only (leads) | 1,298 | – |
| … by composers excluded from the site | 592 | – |
| Candidates already in the violin catalogue | 57 | – |
| Candidates already in the chamber section | 13 | – |

1,808 composers. At the chamber census's measured pass rates per evidence tier, about **2,285 repertoire works** would pass the floor; the cello curation pilot replaces this with its own rates.

## By setting
| setting | repertoire pages | works | IMSLP links a recording | study pages | arrangement-only pages | of them recorded |
|---|---:|---:|---:|---:|---:|---:|
| Unaccompanied | 217 | 239 | 34 | 229 | 104 | 64 |
| With piano | 2,313 | 2,337 | 283 | 53 | 970 | 599 |
| With orchestra or strings | 567 | 588 | 139 | 4 | 13 | 11 |
| With continuo or harpsichord | 264 | 830 | 179 | 2 | 10 | 7 |
| With organ, harmonium, harp or guitar | 54 | 55 | 4 | 0 | 24 | 6 |
| Two cellos | 216 | 799 | 62 | 20 | 104 | 81 |
| With violin, viola or double bass | 356 | 781 | 66 | 21 | 72 | 56 |
| Double and triple concertos | 66 | 76 | 23 | 0 | 1 | 1 |

A page in several settings is counted under the first in this order.

## By era (repertoire works)
| era | works |
|---|---:|
| early-music | 3 |
| baroque | 794 |
| classical | 1,498 |
| early-romantic | 360 |
| late-romantic | 2,027 |
| 20th-century | 563 |
| contemporary | 458 |
| unknown | 2 |

## Floor evidence (repertoire works)
| tier | works | chamber's pass rate |
|---|---:|---:|
| A recorded (IMSLP links a commercial recording) | 790 | 93% |
| B published, no recording found | 2,293 | 33% |
| C not public domain (recent uploads), no recording found | 478 | 0% |
| D manuscript only | 332 | 10% |
| E no publication data | 1,812 | 43% |

## Flags
- 105 candidate pages look pedagogical or easy by their title (checked against the floor in curation).
- 7 look like fragments; 552 are collections or multi-work pages.
- 2,158 carry another original scoring as well ("for violin or cello"): possible duplicates of violin entries.
- Arrangement leads: 1,298 pages, 825 with a linked commercial recording, 935 with a named arranger on a cello heading.

## The composers with most candidates
| composer | works | pages | recorded | study pages | in the catalogue |
|---|---:|---:|---:|---:|---|
| Dotzauer, Friedrich | 131 | 55 | 1 | 22 | yes |
| Yılmaz, Hasan Hüseyin | 87 | 3 | 0 | 0 |  |
| Romberg, Bernhard | 67 | 56 | 2 | 4 | yes |
| Cirri, Giovanni Battista | 65 | 10 | 6 | 0 | yes |
| Lee, Sebastian | 65 | 52 | 2 | 12 |  |
| Bréval, Jean-Baptiste | 57 | 22 | 6 | 3 | yes |
| Kummer, Friedrich August | 52 | 34 | 13 | 6 |  |
| Anonymous | 49 | 23 | 1 | 1 |  |
| Goltermann, Georg | 49 | 49 | 1 | 1 | yes |
| Popper, David | 48 | 48 | 23 | 4 | yes |
| Vivaldi, Antonio | 41 | 36 | 33 | 0 | yes |
| Lanzetti, Salvatore | 40 | 9 | 26 | 1 |  |
| Oudshoorn, Anton | 38 | 38 | 0 | 1 |  |
| Servais, Adrien-François | 36 | 36 | 8 | 4 |  |
| Gross, Johann Benjamin | 35 | 12 | 0 | 1 |  |
| Piatti, Alfredo Carlo | 34 | 31 | 7 | 6 |  |
| Boismortier, Joseph Bodin de | 32 | 6 | 12 | 0 | yes |
| Dall'Abaco, Joseph | 32 | 5 | 0 | 2 |  |
| Danzi, Franz | 32 | 7 | 2 | 0 | yes |
| Franchomme, Auguste | 32 | 32 | 4 | 5 | yes |
| Fesch, Willem de | 30 | 4 | 6 | 0 | yes |
| Klein, Jacob | 30 | 3 | 0 | 0 |  |
| Platti, Giovanni Benedetto | 30 | 19 | 13 | 0 | yes |
| Siprutini, Emanuel | 30 | 5 | 0 | 0 |  |
| Nölck, August | 29 | 28 | 5 | 7 |  |
| Fitzenhagen, Wilhelm | 27 | 27 | 2 | 2 | yes |
| Klengel, Julius | 27 | 27 | 9 | 3 | yes |
| Nichifor, Serban | 27 | 27 | 0 | 0 |  |
| Barrière, Jean-Baptiste | 26 | 6 | 24 | 0 | yes |
| Boccherini, Luigi | 26 | 21 | 20 | 0 | yes |
| Offenbach, Jacques | 26 | 26 | 6 | 3 |  |
| Masse, Jean Baptiste | 25 | 5 | 6 | 0 |  |
| Duport, Jean-Pierre | 24 | 5 | 0 | 0 |  |
| Janson, Jean-Baptiste | 24 | 4 | 6 | 0 |  |
| Stamitz, Carl | 24 | 19 | 8 | 0 | yes |
| Various | 24 | 19 | 1 | 4 |  |
| Cervetto, James | 23 | 6 | 0 | 0 |  |
| Galeotti, Stefano | 23 | 6 | 0 | 0 |  |
| Goens, Daniel Van | 23 | 23 | 1 | 0 |  |
| Marcello, Benedetto | 23 | 4 | 22 | 0 | yes |
