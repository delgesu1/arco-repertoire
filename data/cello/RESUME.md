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

## State, Saturday 2026-11-28
- **Catalogue: 3,247 works of its own plus 148 listed from the violin and chamber sections (3,395 on `/cello`)**: all graded and fact-checked, 704 with exam placements, about 2,150 with a recording, 576 also listed in chamber (9,735 works there). Importer, cello and chamber checks (no errors), the three data builds, `tsc` and 604 tests pass.
- **2026-11-28:** main merged into `cello` (one conflict in `app/api/advisor/route.ts`, both sides kept). The owner's keeps in `zz-resolved.json` (Lee Op. 76, Fitzenhagen Op. 28, Hermann's Concerto, Seiber's Tango) had not taken effect because an earlier file's removal could not be undone; the importer now lets a later keep restore a removed work. Tricklir's C major concerto lost its doubtful "Op. 1 No. 1"; Piatti's Notturno and Rimembranze are both Op. 20 in the sources, and the checker accepts that pair. IMSLP footnote marks ("**") are stripped from details.
- **Advisor tested live** (results in `docs/cello-advisor-test.md`): every id resolves, all 14 answers good after one fix to the violin advisor's cello line. **The chat-log table takes `cello`** (migration `atlas_advisor_turns_allow_cello`, `docs/chat-log.md`). **Seen in a browser:** `/cello`, piece, composer, `/levels`, chamber linking to cello duos, phone width; launch entry `cello` in the main checkout's `.claude/launch.json` (port 3220, flag on; `.env.local` is a symlink to the main checkout's).
- **Gaps filled (2026-11-28, owner: "fill gaps first"):** every work in the catalogue has a blind grade (the importer's "26 on the researcher's estimate" are works the fact-check later removed). The 220 benchmarks are approved by the owner as they stand (`benchmarks/owner-approved.json`). Score links: `scripts/cello/imslp_links.py` added 108 (violin's matching rules, arrangements only where IMSLP has a cello version, Sonnet judges for 362 unclear ones; brief `data/cello/imslp-links/BRIEF.md`), and every linked page, old and new, was checked to exist: 1,830 of 3,395 (54%); about 1,000 of the rest are by composers IMSLP does not host. Recordings: a third search pass (`collect_recordings3.py`, `recordings.ts export3/apply3`, Sonnet judges) added 82: 2,310 of 3,395 (68%), concert repertoire 2,096 of 2,884 (73%).
- **Known, shared with violin:** an excerpt ("The Swan, from The Carnival of the Animals") shows the whole parent work's IMSLP details (all movements, its premiere); violin pages do the same.
- **Doubts:** 9 still open (`verify/doubts.json`).

### For the owner
- **Launched 2026-11-28:** `main` pushed (6da8f90) with `NEXT_PUBLIC_CELLO_LIVE=1` set on Vercel production first; https://atlas.arco.app/cello is live (3,395 works), the cello advisor answers there, and Cello is in the section menu.
- **The cellist's review** of the 226 proposed benchmarks (page https://claude.ai/artifact/AzJDy1QsBgVYWxtRkQjHmi; no answers yet). When answers come: `review_apply.ts`, `benchmarks_apply.ts`, `grading.ts prep a`, import, re-grade works near moved benchmarks.
- (Done 2026-11-28: the IMSLP parser fixes now live in the shared `scripts/parse_imslp_details.py` for all sections: 662 violin and chamber works corrected, no empty "()" in movement names, no year shown as a dedicatee, no stray markup.) Whether an excerpt should show its parent work's details under the parent's name. The 9 open doubts. Whether chamber should have its own address for duos owned by another section. Vivaldi's concertos for four violins and cello are not listed in the cello section.

## Findings worth keeping
- The site's scale sits low: violin Bach A minor = 3, Mozart No. 3 = 6, Bruch and Mendelssohn = 7, Beethoven = 8, Brahms and Tchaikovsky = 9. Blind graders pull lesser-known works toward the middle of the scale; the syllabus level is evidence for placed works (`grading.ts apply`), and only whole-work placements count (`placements.ts`).
- Research from IMSLP and from modern concert music misses the teaching repertoire that exam boards set: the first coverage measure found the graded lists 60% covered. A reference list kept from the researchers is what showed it.
- Surname matching must fold ł, ø and friends and allow for transliterations (Rachmaninov, Rakhmaninov): `coverage2.ts` has both.
- Audit researchers sometimes enter a pastiche under the composer it imitates (Casadesus's "J. C. Bach" concerto, Cassadó's "Frescobaldi" Toccata) and skip recorded works as unrecorded: the fact-check and a second look caught these.
- Re-running a slicing script after its inputs changed renames undone slices: never re-cut while agents run. A blind grader or judge takes about two minutes and 110–170K tokens per chunk; a fact-check chunk of 50 takes 6–15 minutes and about 200K; launch freely within the usage rules.
