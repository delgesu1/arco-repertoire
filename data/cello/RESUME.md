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

## State, 2026-11-11 about 13:40 EST (window 12:10–17:10 at about 78%: nothing more is launched in it; wake-up cron at 17:14; weekly about 80%)
- **Catalogue: 3,273 works** (the second measure's research added 116), **all graded** (A, B, 417 disputes settled in 13 chunks), **all fact-checked** that the tiers call for (54 chunks: 1,625 confirmed, 688 fixed, 270 doubts, 19 rejected), 704 with exam placements, 2,149 with a recording (69% of repertoire works), 584 also listed in chamber (9,743 works there). Both builds and all three checks pass, except the two known same-number conflicts.
- **Nothing is running.** The plan's Status lines for phases 5–8 give figures from an hour earlier (3,159 works, 578 duos): bring them up to these when the write-up is done.
- `duos.ts prep` deletes and re-cuts its `d` chunks and `third` re-cuts `c` chunks: grades are read by key from every `a-*`, `b-*`, `c*` file in `duos/grades/`, so have later graders write to new file names (`a-d08.json`, `c04.json` were used) and never keep two `d` chunks that share an item.
- **Not started:**
  1. Phase 7 remainder (`data/cello/duos/cross-listing.json`): list in the cello section the 26 violin and cello duos chamber already grades (entries in `data/cello/cross-listed.json` come from the importer when a research entry names `violin_id` or `chamber_id`: add a small file such as `data/cello/cross-listed-extra.json` read by the importer, with the cello level taken from chamber's `partLevels.cello`); cello levels for 11 concertos with a cello soloist (one small grading chunk); decide the five one-level disagreements (take the cello section's settled level and write it to chamber's `partLevels.cello`, or the reverse: list both for the owner); the eight cello records that duplicate a violin or chamber record (exclude them and cross-list instead); chamber's group labels that say "Violin & piano" (`lib/chamber/` vocabulary: a wording change on the live chamber section, so show the owner before it ships).
  2. Phase 8 remainder: movements and details for the well-known works; a third recordings effort only if the owner wants more than 70%.
  3. Phase 9: the advisor as a section of the generalized one (its test bills the API key: say so before running), launch preparation (flag, sitemap, composer pages, `/composers`, the switcher, the Ledger line), a look at hidden `/cello` in a browser (needs a launch entry in the main checkout's `.claude/launch.json` or the owner's OK), the write-up in `docs/`.
- **For the owner** (none blocks the work): share the review page with a cellist; stage A of the refactor (`21e6e93`) to `main` (it deploys); the Next.js 16.4.0 security notice the build printed; a launch entry to view `/cello`; the 260 fact-check doubts (`data/cello/verify/doubts.json`); the paid extra usage noted above.

## Findings worth keeping
- The site's scale sits low: violin Bach A minor = 3, Mozart No. 3 = 6, Bruch and Mendelssohn = 7, Beethoven = 8, Brahms and Tchaikovsky = 9. Blind graders pull lesser-known works toward the middle of the scale; the syllabus level is evidence for placed works (`grading.ts apply`), and only whole-work placements count (`placements.ts`).
- Research from IMSLP and from modern concert music misses the teaching repertoire that exam boards set: the first coverage measure found the graded lists 60% covered. A reference list kept from the researchers is what showed it.
- Surname matching must fold ł, ø and friends and allow for transliterations (Rachmaninov, Rakhmaninov): `coverage2.ts` has both.
- Audit researchers sometimes enter a pastiche under the composer it imitates (Casadesus's "J. C. Bach" concerto, Cassadó's "Frescobaldi" Toccata) and skip recorded works as unrecorded: the fact-check and a second look caught these.
- Re-running a slicing script after its inputs changed renames undone slices: never re-cut while agents run. A blind grader or judge takes about two minutes and 110–170K tokens per chunk; a fact-check chunk of 50 takes 6–15 minutes and about 200K; launch freely within the usage rules.
