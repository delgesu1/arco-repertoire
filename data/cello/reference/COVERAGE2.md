# Coverage audit, second measure: syllabuses not used before (LCM, NZMEB, RIAM, MTB, Edexcel) against the cello catalogue

Written by `npx tsx scripts/cello/coverage.ts report` on 2026-11-13 (phase 5 of `docs/cello-plan.md`). These lists were collected after the first audit's additions and used by nobody to fill the catalogue, so **the hit rate** (present ÷ in scope) says how complete the teaching repertoire is now. "Present" = matched by script or found by an agent under another name; "missing" = belongs in the section and was not there; "out" = out of scope or below the floor; "open" = not yet judged.

| | items | present | missing | out | open | blind hit rate |
|---|---:|---:|---:|---:|---:|---:|
| **all** | 1258 | 872 | 66 | 320 | 0 | 93% |
| **two boards or more** | 115 | 101 | 8 | 6 | 0 | 93% |
| two boards or more: arrangement | 10 | 8 | 2 | 0 | 0 | 80% |
| two boards or more: original | 105 | 93 | 6 | 6 | 0 | 94% |
| **one board** | 1143 | 771 | 58 | 314 | 0 | 93% |
| one board: arrangement | 46 | 16 | 3 | 27 | 0 | 84% |
| one board: original | 1002 | 668 | 51 | 283 | 0 | 93% |
| one board: study | 95 | 87 | 4 | 4 | 0 | 96% |
