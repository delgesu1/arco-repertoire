# Cello section: where the work stands

Read `docs/cello-plan.md` first (decisions, phases, *Status* lines). This file says what is running and what comes
next, so a session that resumes after a usage pause or a context summary can carry on without redoing anything.

**Standing instruction (owner, 2026-11-10):** keep working until the 5-hour usage window is nearly used up, pause safely
with nothing lost, continue after it resets, and repeat until the section is done. Rules: `get_usage` before every
launch and while agents run; launch only if usage plus what is running stays under ~92%; everything stopped and saved by
~96–97%; a one-shot `CronCreate` a few minutes after the reset restarts the unfinished pieces. Weekly window under ~88%.
At most three heavy agents at a time. Sonnet for most agent work, Opus only for disputes, Haiku for lookups.
Nothing is pushed; `main` is not touched without the owner. Never Ray Chen, Sarah Chang, Joshua Bell or Stefan Jackiw.

**Where things are:** worktree `/Users/danielkurganov/DEVELOPMENT/violinrep-cello`, branch `cello`. `data/cache` is a
symlink to the main checkout's cache. Commit finished pieces to `cello` as they land (own paths only).

## Log (newest first)

### 2026-11-10, window 1 (resets 20:20 EST)
- Decisions settled; plan committed (`f9e73d3`).
- **Syllabus agents** (Sonnet, brief `data/cello/reference/BRIEF.md`, output `data/cello/reference/sources/*.json`):
  ABRSM + Trinity; RCM + AMEB + Suzuki; Henle + UIL + NYSSMA + ASTA. Each file is resumable (an agent given the
  same task continues from the file). Not yet collected: competition lists, conservatoire audition lists, Wikipedia's
  three cello lists (`data/cello/reference/sources/{competitions,auditions,wikipedia}.json`).
- **IMSLP harvest** (`python3 scripts/cello/imslp_harvest.py`, log `data/cache/cello-imslp-harvest.log`): resumable;
  then `npx tsx scripts/cello/imslp_census.ts` writes `data/cello/census/`.
- **Exam table** done: `data/cello/reference/exam-levels.json` (`npx tsx scripts/cello/exam_levels.ts`).
- **Refactor agent** (Opus, own worktree and branch off `main`): stage A = invisible solo-section refactor with
  `scripts/compare-prerender.ts` as its gate; stage B = hidden `/cello` over fixtures. When it reports: review the
  diff, merge its branch into `cello`; stage A goes to `main` only with the owner's word (it deploys).

### Next, in order
1. Merge the sources into one reference list (`scripts/cello/reference_merge.ts` → `data/cello/reference/works.json`),
   each work with its placements and syllabus level.
2. Benchmarks: ~160 works with proposed levels (`data/cello/benchmarks/`), two blind graders (Opus, Sonnet), three
   fact-checkers, then the cellist's review page (Artifact with a shared database; decision 11).
3. Census → curation brief and slices → pilot of three slices → the rest.
