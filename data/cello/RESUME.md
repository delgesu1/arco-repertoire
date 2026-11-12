# Cello section: where the work stands

Read `docs/cello-plan.md` first (decisions, phases, *Status* lines: phases 1–8 carry their results). This file says what
is running and what comes next, so a session that resumes after a usage pause or a context summary can carry on without
redoing anything.

**Standing instruction (owner, 2026-11-10):** keep working until the 5-hour usage window is nearly used up, pause safely
with nothing lost, continue after it resets, and repeat until the section is done.
**Usage rules:** `get_usage` before every launch and while agents run. **Stop launching at about 80% of the 5-hour
window** (on 2026-11-11 the meter showed $4.98 of paid extra usage spent around a pause at 85%: never touch it again).
Weekly limit under about 88%; it resets **Friday 2026-11-13 10:00 EST**; a window run to 80% costs 10–12 weekly points.
On 2026-11-11 13:00 EST the weekly figure was 78%: **after the current window, launch nothing until the weekly reset**
unless the figure is under 80%, then only small pieces. A one-shot `CronCreate` a few minutes after each reset restarts
the work. Sonnet for most agent work, Opus for grader B, arbiters and code agents. The main session's own turns are
costly (large context): batch tool calls, few turns, short replies to notifications.
Nothing is pushed; `main` is not touched without the owner. Never Ray Chen, Sarah Chang, Joshua Bell or Stefan Jackiw.

**Where things are:** worktree `/Users/danielkurganov/DEVELOPMENT/violinrep-cello`, branch `cello`. `data/cache` is a
symlink to the main checkout's cache. Commit with `git add data scripts docs lib public` (not `-A`: a
`.playwright-mcp` log in the tree is not ours). Shell commands that mix a heredoc with git are refused: write helper
scripts with the Write tool into the scratchpad and run them separately.

## The pipeline (every step can be re-run from its files)
| Step | Command | What it does |
|---|---|---|
| Import | `npx tsx scripts/cello/import.ts` | Rebuilds `data/cello/works.json` (never edit it by hand) from `curation/out`, `modern/out`, `transcriptions/out`, `technical/out`, `audit/out`, the benchmarks, `grading/levels.json`, `verify/checked/*.json`, the reference matches (exam placements), `exclude.json`, `composer-aliases.json`, `composers-extra.json`. Never reset `id-registry.json`. |
| Check | `npx tsx scripts/cello/check.ts` | Two known same-number conflicts remain (Piatti Op. 20, Cirri Op. 1 No. 1): for the owner's doubts list. |
| Grading | `npx tsx scripts/cello/grading.ts prep a` / `prep b` / `disputes` / `apply`, then import | Graders A (Sonnet), B (Opus), arbiters (Opus, web); briefs in `data/cello/grading/`. |
| Fact-check | `npx tsx scripts/cello/verify_prep.ts`, agents on `verify/to-check/vNNN.json`, then import | Brief `data/cello/verify/BRIEF.md`; never reshuffles a chunk. |
| Coverage | `coverage.ts match|report` (first reference list), `coverage2.ts match|report` (second list) | `reference/COVERAGE.md`, `COVERAGE2.md`. |
| Audit research | `audit_slices.ts` (u), `audit_second_look.ts` (w), `audit_second_measure.ts` (y) | Inputs `audit/input/`, outputs `audit/out/`; brief `data/cello/audit/AGENT_BRIEF.md`. |
| Duos | `npx tsx scripts/cello/duos.ts prep|third|apply`, then `scripts/chamber/check.ts`, `build-chamber.ts`, `build-cello.ts` | Writes the cello duos into `data/chamber/works.json` (`celloId`). Re-run `apply` after any import that changes cello titles or levels: the chamber check fails on drift. |
| Recordings | `collect_recordings.py`, `collect_recordings2.py`, `recordings.ts export [--all] | apply | export2 [--all] | apply2`, `build-cello.ts` | Briefs `data/cello/recordings/BRIEF.md`, `BRIEF2.md`. |
| Cellist's review | `review_apply.ts`, then `benchmarks_apply.ts`, `grading.ts prep a` (anchors), import | Page https://claude.ai/artifact/AzJDy1QsBgVYWxtRkQjHmi (private until the owner shares it); no answers yet. |

## State, 2026-11-11 about 17:50 EST (weekly usage 84%: PAUSED until the weekly reset; wake-up cron Friday 2026-11-13 10:14 EST)
- **Catalogue: 3,256 works of its own plus 148 listed from the violin and chamber sections (3,404 on `/cello`)**: all graded, all fact-checked that the tiers call for (54 chunks), 704 with exam placements, about 2,150 with a recording, 581 also listed in chamber (9,740 works there). The importer, the cello and chamber checks, all three data builds, `tsc`, the tests (580) and eslint pass; the cello check shows only the two known same-number conflicts.
- **Phase 7 is done**: `duos.ts crosslist` writes `data/cello/cross-listed-extra.json` (26 violin and cello duos, 80 chamber works for two or more cellos, four works that were cello duplicates, six concertos graded for the cello part by two graders: `grading/grades/xa1.json`, `xb1.json`); eleven duplicate cello records are excluded; `scripts/cello/duos_sync.ts` repairs chamber's cello duo entries after an import that respells a composer, retitles or drops a work (run it, then the chamber check, after every import).
- **The site was built with the real data for the first time** (flag on: 19,098 pages; flag off: 18,589; about 50 seconds each). No "undefined"/"null", no broken links with the flag on, recordings and exam placements show, cello wording throughout. Two bugs fixed (the exam filter offered boards the cello has none of; 170 works listed "with piano" before the setting their scoring names). **Nothing is running.**

### Owner's answers, 2026-11-11 evening (done unless marked)
- The five one-level disagreements: chamber's cello part level stands (the importer now takes it for any work chamber also lists). Chamber's group labels now read "Duos with piano" and "Duos with guitar or harp" (`lib/chamber/vocab.ts`; not yet seen in a browser). The cellist's benchmark levels are on their way and do **not** block other work: when they arrive, `review_apply.ts`, `benchmarks_apply.ts`, `grading.ts prep a` (anchors), import, then re-grade the works graded against a benchmark that moved by two or more.
- **The 267 fact-check doubts:** 119 closed by rule (`verify/checked/zz-resolved.json`: study and technique books that exist in print stay under decision 3; recorded or published arrangements with no named arranger stay as "arr. for cello"). **148 real doubts are cut into `verify/to-check/w001–w003.json` and wait for the weekly reset:** launch three Sonnet agents with web, prompt: "Read data/cello/verify/BRIEF.md and follow it exactly, including its section 'Second check of a doubt'. Your chunk is wNNN: input data/cello/verify/to-check/wNNN.json, output data/cello/verify/checked/wNNN.json", with a scratch folder; then import, `duos_sync.ts`, checks, builds. What is still a doubt after that is listed for the owner.

### What launch still needs (phase 9), in order
1. **Blocks merging to `main` with the flag off:** chamber now links to 581 cello duos. Their piece pages exist but carry the cello header, are noindex and link back to the hidden `/cello`; and the 99 composers who exist only in the cello data have no composer page with the flag off, so 155 of those links are dead. Fix before any merge: either chamber leaves the cello-owned duos out of its build until the cello flag is on (smallest: one filter in `scripts/build-chamber.ts` or `lib/chamber/catalogue.ts`, keyed on the same flag), or the pages a chamber visitor reaches get a chamber view. Decision 12 wants the second in the end (a cello-owned duo opened from chamber should show the chamber header): the first is the safe interim.
2. Cello part levels are not shown on works listed from other sections (109 of 148 show none: `components/PieceDetail.tsx` and what `build-cello.ts` passes for cross-listed works).
3. Chamber's group labels still say "Violin & piano" and "Violin & guitar or harp" for groups that now hold cello duos (`lib/chamber/` vocabulary): a wording change on the live chamber section, so show the owner first.
4. `/composers` describes itself as having "violin works"; `/levels` links only to `/violin`. "More by this composer" on a piece page drops every work outside a set when the open work is in none (`components/PieceDetail.tsx:62`, shared code: it affects violin too; ask before changing).
5. The advisor as a section of the generalized one (`lib/advisor/*`, `components/AskPanel.tsx:15` know only violin and chamber; about a day; its test costs about $0.20 of API spend: say so before running).
6. Movements and details for the well-known works (phase 8 remainder); the write-up in `docs/`; bring the plan's Status figures for phases 5–8 up to date (they say 3,159 works and 578 duos).
7. A look in a real browser (the main checkout's `.claude/launch.json` has no entry for this worktree).

### For the owner (none blocks the work)
- Share the review page with a cellist (benchmarks stay "proposed" until then). Stage A of the refactor (`21e6e93`) to `main` (it deploys). The Next.js 16.4.0 security notice (the build suggests `next upgrade --agent=security`; not acted on). A launch entry to view `/cello`. The 267 fact-check doubts (`data/cello/verify/doubts.json`). The $4.98 of paid extra usage.
- Five works where the cello section's cello level and chamber's differ by one (cello / chamber): Ravel's Sonata for violin and cello 8 / 9; duos by Eisler, Honegger, Martinů and Villa-Lobos 6 / 7. Chamber's rest on two graders, the cello section's on one curator's estimate.
- Vivaldi's three concertos for four violins and cello are not listed in the cello section (the cello is not a principal soloist).

## Findings worth keeping
- The site's scale sits low: violin Bach A minor = 3, Mozart No. 3 = 6, Bruch and Mendelssohn = 7, Beethoven = 8, Brahms and Tchaikovsky = 9. Blind graders pull lesser-known works toward the middle of the scale; the syllabus level is evidence for placed works (`grading.ts apply`), and only whole-work placements count (`placements.ts`).
- Research from IMSLP and from modern concert music misses the teaching repertoire that exam boards set: the first coverage measure found the graded lists 60% covered. A reference list kept from the researchers is what showed it.
- Surname matching must fold ł, ø and friends and allow for transliterations (Rachmaninov, Rakhmaninov): `coverage2.ts` has both.
- Audit researchers sometimes enter a pastiche under the composer it imitates (Casadesus's "J. C. Bach" concerto, Cassadó's "Frescobaldi" Toccata) and skip recorded works as unrecorded: the fact-check and a second look caught these.
- Re-running a slicing script after its inputs changed renames undone slices: never re-cut while agents run. A blind grader or judge takes about two minutes and 110–170K tokens per chunk; a fact-check chunk of 50 takes 6–15 minutes and about 200K; launch freely within the usage rules.
