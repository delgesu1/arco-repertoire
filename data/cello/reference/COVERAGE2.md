# Coverage audit, second measure: syllabuses not used before (LCM, NZMEB, RIAM, MTB, Edexcel) against the cello catalogue

Written by `npx tsx scripts/cello/coverage.ts report` on 2026-11-11 (phase 5 of `docs/cello-plan.md`). These lists were collected after the first audit's additions and used by nobody to fill the catalogue, so **the hit rate** (present ÷ in scope) says how complete the teaching repertoire is now. "Present" = matched by script or found by an agent under another name; "missing" = belongs in the section and was not there; "out" = out of scope or below the floor; "open" = not yet judged.

| | items | present | missing | out | open | blind hit rate |
|---|---:|---:|---:|---:|---:|---:|
| **all** | 1258 | 759 | 149 | 350 | 0 | 84% |
| **two boards or more** | 115 | 68 | 38 | 9 | 0 | 64% |
| two boards or more: arrangement | 10 | 6 | 4 | 0 | 0 | 60% |
| two boards or more: original | 105 | 62 | 34 | 9 | 0 | 65% |
| **one board** | 1143 | 691 | 111 | 341 | 0 | 86% |
| one board: arrangement | 46 | 13 | 5 | 28 | 0 | 72% |
| one board: original | 1002 | 594 | 99 | 309 | 0 | 86% |
| one board: study | 95 | 84 | 7 | 4 | 0 | 92% |
