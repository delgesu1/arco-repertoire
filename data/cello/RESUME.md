# Cello section: where the work stands

Read `docs/cello-plan.md` first (decisions, phases, *Status* lines). This file says what is running and what comes
next, so a session that resumes after a usage pause or a context summary can carry on without redoing anything.

**Standing instruction (owner, 2026-11-10):** keep working until the 5-hour usage window is nearly used up, pause safely
with nothing lost, continue after it resets, and repeat until the section is done. Rules: `get_usage` before every
launch and while agents run; launch only if usage plus what is running stays under ~92%; everything stopped and saved by
~96–97%; a one-shot `CronCreate` a few minutes after the reset restarts the unfinished pieces. Weekly window under ~88%
(it resets Friday 2026-11-13 10:00 EST; on 2026-11-11 eight points of a 5-hour window cost about one weekly point).
Sonnet for most agent work, Opus only for grader B and disputes, Haiku for lookups. The main session's own turns are
the costly part once its context is large: batch tool calls, few turns.
Nothing is pushed; `main` is not touched without the owner. Never Ray Chen, Sarah Chang, Joshua Bell or Stefan Jackiw.

**Where things are:** worktree `/Users/danielkurganov/DEVELOPMENT/violinrep-cello`, branch `cello`. `data/cache` is a
symlink to the main checkout's cache. Commit finished pieces to `cello` as they land. Agent scratch folders live in the
session scratchpad. Shell commands that mix a heredoc with git are refused: write helper scripts with the Write tool.

## The pipeline (every step can be re-run from its files)
| Step | Command | Reads → writes |
|---|---|---|
| Import | `npx tsx scripts/cello/import.ts` | `curation/out`, `modern/out`, `transcriptions/out`, `technical/out`, `audit/out` (when it exists), `benchmarks/benchmarks.json`, `grading/levels.json`, `verify/checked/*.json`, the reference matches → `works.json`, `cross-listed.json`, `composers.json`, `sources.json`, `id-registry.json` (**never reset it**), `import-report.json`, `verify/{rejected,doubts}.json` |
| Check | `npx tsx scripts/cello/check.ts` | three known same-number conflicts remain (Piatti Op. 20, Cirri Op. 1 No. 1, Castelnuovo-Tedesco Op. 53): they are tier 1 of the fact-check |
| Grading | `npx tsx scripts/cello/grading.ts prep a` / `prep b` / `disputes` / `apply` | `grading/to-grade/`, `grading/grades/`, `grading/disputes/{to-settle,settled}/` → `grading/levels.json`; then run the import |
| Coverage | `npx tsx scripts/cello/coverage.ts match 8` / `report` | reference list → `reference/coverage/{match.json,in-N.json}`; agents write `out-N.json`; `report` → `reference/COVERAGE.md` |
| Fact-check | `npx tsx scripts/cello/verify_prep.ts` | cuts `verify/to-check/vNNN.json` (never reshuffles); agents write `verify/checked/vNNN.json`; the import applies them |
| Cellist's review | `npx tsx scripts/cello/review_apply.ts`, then `benchmarks_apply.ts`, `grading.ts prep a` (anchors), import | answers saved in `benchmarks/review/answers/` → `benchmarks/cellist-picks.json` |

## State, 2026-11-11 about 02:10 EST (window 3: 01:30–06:30 EST; wake-up cron set for 06:33)
- **Research done** (phases 1–4): 2,595 works + 31 cross-listed before the audit (curation 1,441, modern 684, technical 339, transcriptions 111, benchmarks added directly 51).
- **Grading** (phase 6): the pilot (128 syllabus-placed works) put the graders alone within one level of the syllabus level for 77–80%, not the 90% the plan asked. Diagnosis: graders pull lesser-known works toward the middle; and the syllabus level is itself an estimate (92% within one of the owner's levels on violin: `scripts/cello/gate_ceiling.ts`). Fix adopted: (1) the syllabus level is evidence (`grading.ts apply`: within one the graders stand, two apart they meet in the middle, three or more apart two boards pull to within one and a single board is flagged); only whole-entry placements count (`scripts/cello/placements.ts`: one study from a book says nothing about the book); (2) the pilot's works went into the anchors as `placedWorks` and the brief got a paragraph on the compression; (3) works matched to the syllabuses later (by the coverage audit) are an out-of-sample test: `grading.ts apply` prints "gate, later works". **Grader A (Sonnet) done on all 2,375; grader B (Opus) done on the 1,211 where A and the researcher differed.** Spread of two levels or more: 261 works (11%; the plan's target is under 5%), so a **dispute pass** was added: an Opus arbiter with web access settles them (`grading/DISPUTE_BRIEF.md`, chunks d01–d07 of 40). d01 and d02 running as a pilot; then d03–d07.
- **Coverage audit** (phase 5): script match done; `python3 scripts/cello/coverage_lookup.py` (Deezer lookups for the 2,284 unmatched ungraded items) nearly finished. Then: `npx tsx scripts/cello/coverage.ts match 8`, eight judging agents (Sonnet, no web; prompt: "Read data/cello/reference/coverage/BRIEF.md and follow it. Chunk N: input data/cello/reference/coverage/in-N.json, output out-N.json"), `coverage.ts report`, **write the blind hit rates into the plan's phase-5 Status before adding anything**, then research the `missing` items (curation-format output in `data/cello/audit/out/`; add that folder to the importer's `sliceFiles`), grade them (`prep a`, `prep b`), fact-check them.
- **Fact-check** (phase 6): 1,911 works in 39 chunks (tier 1: 36, tier 2: 1,725, tier 3 sample: 150). **Pilot v001, v014, v027 running** (Sonnet, web). Launch prompt: "Read data/cello/verify/BRIEF.md and follow it exactly. Your chunk is vNNN: input data/cello/verify/to-check/vNNN.json, output data/cello/verify/checked/vNNN.json", with a scratch folder. After the pilot: read the results, fix the brief if needed, run the rest four or five at a time.
- **Exam placements**: written onto works by the import from the reference matches (357 works so far; more after the audit agents' "present" verdicts).
- **Cellist's review page**: https://claude.ai/artifact/AzJDy1QsBgVYWxtRkQjHmi (private until the owner shares it). No answers yet. `review_apply.ts` is written.

## Update, window 3 at 65% (about 36 minutes in; the window burns fast because of many agents and a large main context)
- **Grading finished for the present catalogue**: A on 2,374, B on 1,211, all 261 disputes settled (d01–d07). `grading.ts apply` + `import.ts` are run. Works the audit adds need `grading.ts prep a` → Sonnet graders, `prep b` → Opus, `disputes` → Opus arbiters, `apply`, import.
- **Coverage audit judged**: blind hit rates are in the plan (phase 5 Status) and `reference/COVERAGE.md`: competitions 92%, auditions 98%, Wikipedia 81%, graded syllabus lists 60%. 740 missing items → 11 research slices `data/cello/audit/input/u01…u11.json` (`npx tsx scripts/cello/audit_slices.ts`; never re-cuts a composer), brief `data/cello/audit/AGENT_BRIEF.md`, output `data/cello/audit/out/uNN.json` (the importer reads the folder; entries carry `refs`, which link them to their exam placements). **Pilot u01 and u06 running.** Launch prompt: "Read data/cello/audit/AGENT_BRIEF.md and follow it exactly. Your slice is uNN: input data/cello/audit/input/uNN.json, output data/cello/audit/out/uNN.json", Sonnet, with a scratch folder. After the pilot: read two outputs, fix the brief if needed, run u02–u05, u07–u11. Then import, check, `verify_prep.ts` (cuts new chunks for the added works), grade them.
- **Second coverage measure, still to do** (the graded lists were under 90%): one agent collects cello syllabuses of boards not used so far (LCM, NZMEB, Edexcel's difficulty list, AMEB if a readable copy exists) into `reference/sources/second/*.json`; match them against the catalogue after the additions and record that hit rate too.
- **Fact-check**: v001, v014, v027 done (150 works: 103 confirmed, 39 fixed, 7 doubts, 1 reject; a chunk costs about 170–220K tokens and 6–9 minutes). **v002–v009 running.** Then v010–v013, v015–v026, v028–v039, eight at a time.
- **Recording candidates**: `python3 scripts/cello/collect_recordings.py` running in the background (log `data/cache/cello-yt.log`; resumable; rerun after the audit additions for the new works). Then adapt `scripts/chamber/recordings.ts` (export, judges, apply) for cello.

## Update, 2026-11-11 about 02:40 EST (the usage meter restarted a window at about 02:10: it resets 07:10 EST; at 81%; wake-up crons at 06:33 and 07:14)
- **Audit research**: u01–u08, u10, u11 done and imported (about 500 works added; catalogue about 3,080); **u09 still running**. Slices were not re-cut. The agents skipped about 140 items ("not identified", "not performed or recorded"): some skips are wrong (Carter's Elegy, the Sitt concertos, Tal's and Tower's works are recorded). **To do: a second look** at every `skipped` line of `data/cello/audit/out/u*.json` by two or three Sonnet agents with web access (the same brief; input = the skipped lines; output `audit/out/w01….json`).
- The surname fold missed ł, ø, đ (fixed in `coverage.ts` and `audit_slices.ts`), so a few Polish and Scandinavian composers were judged "missing" though present: the importer merged them by registry key; two real duplicates went into `data/cello/exclude.json`. `data/cello/composer-aliases.json` maps variant spellings to one.
- **Grading the added works**: after u09, `npx tsx scripts/cello/grading.ts prep a` (two or three chunks, Sonnet graders, prompt as in the notes above with chunk names), `prep b` (Opus), `disputes` (Opus), `apply`, import. `apply` prints "gate, later works": the out-of-sample figure for the plan.
- **Fact-check**: v001–v020 and v027 applied (634 confirmed, 328 fixed, 103 doubts, 12 rejects). **v021 running.** To launch: v022–v026, v028–v039, then `npx tsx scripts/cello/verify_prep.ts` to cut chunks for the added works (all tier 2) and run those. The doubts (`verify/doubts.json`) are mostly old study books known only from IMSLP scans and single studies whose keys could not be checked: list them for the owner in the write-up.
- **Recording candidates** collected for 2,483 works (rerun `python3 scripts/cello/collect_recordings.py` for the added works: it skips what is cached).
- **Second coverage measure** (see above) still to do, after the additions.

## PAUSED at the owner's request, 2026-11-11 about 02:50 EST (window at about 85%; it resets 07:10 EST; one wake-up cron at 07:14)
Nothing is half-done. All eleven audit slices (u01–u11) are imported: 553 entries, 157 skipped items awaiting a second look; catalogue about 3,130 works. Grader A for the added works: chunks a10, a11, a12 (a12 done; a10 and a11 were finishing when the pause was called: if `grading/grades/a10.json` or `a11.json` is missing or short, relaunch that chunk, the grader continues an existing file). No other agent is running. The YouTube collector for the added works runs in the background without usage (log `data/cache/cello-yt-2.log`; resumable).
**Next, in this order:** (1) `npx tsx scripts/cello/grading.ts apply`, `prep b` → Opus graders, `disputes` → Opus arbiters, `apply`, import; record "gate, later works" in the plan. (2) Fact-check v022–v026 and v028–v039 (Sonnet, eight at a time), then `verify_prep.ts` for the added works. (3) Second look at the audit's skipped items. (4) Second coverage measure against boards not used so far. (5) Phases 7–9 as below.

## Still to do, in order
1. Finish the dispute pass, the coverage audit and the fact-check (above); plan *Status* lines for phases 5 and 6.
2. Phase 7, cross-listing: duo grading for cello and piano (decision 7) with `partLevels`; violin and cello duos, double concertos and cello ensembles gain the `cello` section; nine violin records of double concertos lack a cello in their scoring (`check.ts` warns). All writes to chamber and violin data in this one step. Adapt `scripts/chamber/duos.ts`.
3. Phase 8, enrichment: recordings (adapt `scripts/chamber/collect_recordings*.py`, `recordings.ts`; Sonnet judges, oEmbed check, the excluded-performers rule), IMSLP links (1,593 works have a page), movements and years from IMSLP, details for the well-known works.
4. Phase 9: advisor section, launch preparation (flag, sitemap, composer pages, switcher), write-up in `docs/`. The advisor test bills the API key: say so before running.
5. Look at hidden `/cello` in a browser: the main checkout's `.claude/launch.json` has no entry for this worktree and this session should not edit the main checkout; either the owner allows a launch entry, or build here and inspect the prerendered pages.

## Waiting on the owner (reported, not blocking)
- Share the review page with a cellist. Stage A of the refactor (`21e6e93`) to `main` (it deploys). The Next.js 16.4.0 security notice the build printed. A launch entry for viewing `/cello`.

## Findings worth keeping
- The site's scale sits lower than a naive reading: violin Bach A minor = 3, Mozart No. 3 = 6, Bruch and Mendelssohn = 7, Beethoven = 8, Brahms and Tchaikovsky = 9. First cello proposals ran about one level high for the big sonatas and concertos and were corrected (`ADJUST` in `benchmarks_seed.ts`).
- A whole work with too few violin placements of its own takes the scale's stated meaning, not the pooled table line (`exam_levels.ts`); a board that sets a piece which is itself the catalogue entry counts as whole (`reference_merge.ts`).
- Re-running a slicing script after its inputs changed renames undone slices: never re-cut while agents are running. `grading.ts` and `verify_prep.ts` never reshuffle an existing chunk.
- A blind grader takes under two minutes and about 135K tokens for 250 works; launch all chunks at once.
- Curation slice c21 was overwritten by a second run and lost a few entries (Massenet, Röntgen, Trowell): the coverage audit should bring them back.
