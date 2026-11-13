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

## State, Friday 2026-11-13 about 11:10 EST (weekly limit reset this morning: 4% used; window 10:15–14:30 at about 30%; wake-up cron at 14:34)
- **Catalogue: 3,243 works of its own plus 148 listed from the violin and chamber sections (3,391 on `/cello`)**: all graded and fact-checked, 704 with exam placements, about 2,150 with a recording, 576 also listed in chamber (9,735 works there). Importer, cello and chamber checks, the three data builds, `tsc`, 596 tests and eslint pass; the cello check shows only the two known same-number conflicts (Piatti Op. 20, Cirri Op. 1 No. 1).
- **Doubts:** of 267, 119 were closed by rule and 148 went to a second check (`verify/checked/w001–w003.json`): 9 are still open (`verify/doubts.json`), 13 works were removed; `zz-resolved.json` keeps two study books, Hermann's Concerto and Seiber's Tango that the second check would have removed.
- **Launch blockers fixed** (commit `a47ed61`): with the cello flag off, chamber leaves the cello-owned duos out everywhere (`lib/chamber/catalogue.ts`; `public/data/chamber.json` is now served by `app/data/chamber.json/route.ts`; the chamber advisor text exists in two variants). At launch: set `NEXT_PUBLIC_CELLO_LIVE=1` on Vercel and redeploy. Shared concertos show both part levels; `/composers` and `/levels` are section-aware; "More by" lists a composer's other works for a work outside a set (it changes that block on 2,789 violin pages too).
- **Advisor built as a third section** (commit `f4aa62a`; flag-gated; violin and chamber byte-identical with the flag off). **Not yet tested against the live API**: `docs/cello-advisor-test.md` has 14 questions and the steps (`scripts/advisor-ask.ts`; about $0.15–0.25 billed to the API key: tell the owner before running). **The chat log table rejects the new section**: `atlas.advisor_turns` has `CHECK (section = ANY (ARRAY['violin','chamber']))` in the Arco Supabase project; before launch it needs a migration adding 'cello' (a change to the production database: ask the owner first).
- **Details done** (`scripts/cello/details.py`, `data/cello/details/`): 1,434 works with IMSLP details (436 with movements); research details answered for all 116 well-known works that needed them. The shared IMSLP parser's two bugs (a stray "()" on about 1,001 violin movement names; a bare year as the dedication on about 196 works) are fixed for cello only: the owner decides whether violin and chamber get the fix.
- **Write-up done:** `docs/cello-section-2026-11.md`. The plan's phase 9 Status is written. The second coverage measure taken again after its misses were researched: 93% (872 of 938).
- **Nothing is running and no wake-up is scheduled: everything that does not need the owner is done** (2026-11-13 about 11:45 EST). What is left is in the list below; when the owner answers, do that item, re-run the checks and builds, and commit.

### For the owner
- **In the order they matter:** (1) the advisor's live test: `docs/cello-advisor-test.md`, about $0.15–0.25 of API spend; (2) the chat-log migration adding 'cello' to `atlas.advisor_turns_section_check`; (3) a look at `/cello` in a real browser (a launch entry for this worktree, or the owner looks at a preview deploy); (4) the cellist's review; (5) merge and push, then the flag.
- Share the review page with a cellist (no answers in its database on 2026-11-13). Stage A of the refactor to `main`, or the whole branch once reviewed (pushing `main` deploys). The advisor's live test (about $0.20) and the chat-log migration. A launch entry to view `/cello` in a browser. The 9 open doubts and the two same-number conflicts. Whether chamber should have its own address for duos owned by another section (today a duo's link goes to the owner's page: violin duos have always worked this way).
- Vivaldi's three concertos for four violins and cello are not listed in the cello section (the cello is not a principal soloist).

## Findings worth keeping
- The site's scale sits low: violin Bach A minor = 3, Mozart No. 3 = 6, Bruch and Mendelssohn = 7, Beethoven = 8, Brahms and Tchaikovsky = 9. Blind graders pull lesser-known works toward the middle of the scale; the syllabus level is evidence for placed works (`grading.ts apply`), and only whole-work placements count (`placements.ts`).
- Research from IMSLP and from modern concert music misses the teaching repertoire that exam boards set: the first coverage measure found the graded lists 60% covered. A reference list kept from the researchers is what showed it.
- Surname matching must fold ł, ø and friends and allow for transliterations (Rachmaninov, Rakhmaninov): `coverage2.ts` has both.
- Audit researchers sometimes enter a pastiche under the composer it imitates (Casadesus's "J. C. Bach" concerto, Cassadó's "Frescobaldi" Toccata) and skip recorded works as unrecorded: the fact-check and a second look caught these.
- Re-running a slicing script after its inputs changed renames undone slices: never re-cut while agents run. A blind grader or judge takes about two minutes and 110–170K tokens per chunk; a fact-check chunk of 50 takes 6–15 minutes and about 200K; launch freely within the usage rules.
