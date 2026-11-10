# Cello section: where the work stands

Read `docs/cello-plan.md` first (decisions, phases, *Status* lines). This file says what is running and what comes
next, so a session that resumes after a usage pause or a context summary can carry on without redoing anything.

**Standing instruction (owner, 2026-11-10):** keep working until the 5-hour usage window is nearly used up, pause safely
with nothing lost, continue after it resets, and repeat until the section is done. Rules: `get_usage` before every
launch and while agents run; launch only if usage plus what is running stays under ~92%; everything stopped and saved by
~96–97%; a one-shot `CronCreate` a few minutes after the reset restarts the unfinished pieces. Weekly window under ~88%
(a full 5-hour window costs about 10 weekly points; the weekly window resets Friday 2026-11-13 10:00 EST).
At most three heavy agents at a time. Sonnet for most agent work, Opus only for disputes, Haiku for lookups.
Nothing is pushed; `main` is not touched without the owner. Never Ray Chen, Sarah Chang, Joshua Bell or Stefan Jackiw.

**Where things are:** worktree `/Users/danielkurganov/DEVELOPMENT/violinrep-cello`, branch `cello`. `data/cache` is a
symlink to the main checkout's cache. Commit finished pieces to `cello` as they land (own paths only). Agent scratch
folders live in the session scratchpad, not the repository.

## State by piece (2026-11-10, window 1)

| Piece | State | How to continue |
|---|---|---|
| Reference list, graded sources | **Done.** ABRSM, Trinity, RCM, Henle, UIL, Suzuki collected (`reference/sources/`); AMEB, ASTA, NYSSMA unreadable (Cloudflare or paywall), recorded as `access: none`. Merged: `reference/works.json`, 1,548 works, 1,155 with a syllabus level. | `npx tsx scripts/cello/reference_merge.ts apply` rebuilds from `reference/merge/out-*.json` |
| Reference list, ungraded sources | Wikipedia done (3,443 entries). Competitions and auditions: agent running → `reference/sources/{competitions,auditions}.json` | Rerun the same task if a file is missing; these are matched to the catalogue only at the coverage audit (phase 5) |
| Exam table | **Done.** `reference/exam-levels.json` | `npx tsx scripts/cello/exam_levels.ts` |
| IMSLP census | **Done.** 4,382 candidate pages, 6,065 works; `census/CENSUS.md` | `python3 scripts/cello/imslp_harvest.py`, then `npx tsx scripts/cello/imslp_census.ts` |
| Benchmarks | 226 proposed (`benchmarks/proposed.json`, from `scripts/cello/benchmarks_seed.ts`; rows only ever appended, keys `b001`…). Matched to the reference list by hand (`benchmarks/reference-match.json`), syllabus levels in `benchmarks/syllabus.json`. **Blind graders running** (Opus → `grades/opus.json`, Sonnet → `grades/sonnet.json`; brief `benchmarks/GRADER_BRIEF.md`). | Next: `benchmarks_apply.ts` (median of proposal and two graders → `benchmarks/benchmarks.json`), three fact-check agents (`benchmarks/VERIFY_BRIEF.md` → `benchmarks/verify/`), then the review page |
| Cellist review page | Template and generator written (`benchmarks/review/template.html`, `scripts/cello/review_page.ts`); not yet published. Publish `benchmarks/review/index.html` as an Artifact with `capabilities: {db: {}, user: {}}`; answers land in the artifact database, collection `reviews` (one document per reviewer), or come back as pasted text starting `ATLAS-REVIEW`. | After `benchmarks.json` exists: `npx tsx scripts/cello/review_page.ts`, publish, give the owner the link |
| Curation | Brief `curation/AGENT_BRIEF.md`; 31 slices in `curation/groups.json` (22 core, 1 mid, 8 tail); inputs `curation/input/` (git-ignored; `npx tsx scripts/cello/curation_slices.ts --inputs`). Pilot: **c10 done** (25 kept of ~95), **c06 running**. Third pilot slice (one with arrangements: c14) not started. | Fold the pilots' notes on the brief in, then run the rest three at a time; an agent given a slice whose `out/` file exists continues it |
| Tail triage lookups | `python3 scripts/cello/triage.py` running in the background (1,426 composers → `data/cache/cello-triage/`, log `data/cache/cello-triage.log`); resumable. | When done, rerun `curation_slices.ts --inputs` so the tail inputs carry `triage` |
| Refactor | **Done and merged into `cello`** (merge `064095d`). Branch `worktree-agent-a7a5009d52fc86c6b`: stage A (invisible refactor) ends at commit `21e6e93`, stage B (hidden `/cello` over 13 fixture works, `NEXT_PUBLIC_CELLO_LIVE=1` makes it live) is `77e2bdd`. Gate: all 15,176 prerendered pages identical to `main` for stage A, and for stage B with the flag off (`scripts/compare-prerender.ts`; base build kept in the scratchpad under `builds/base1`). Config: `lib/sections.ts`, `lib/solo/{config,violin,cello,vocab,catalogue,types}.ts`; cross-listed works open from the cello list at `/cello/piece/<id>/<slug>`. | **Owner's call:** stage A (`21e6e93`) to `main`; it deploys, so not without their word. To do: replace the fixtures (`data/cello/works.json`, `cross-listed.json`, `composers.json`, `id-registry.json`) through the importer. The build printed a notice that Next.js 16.4.0 has a known vulnerability and suggested an upgrade command; not acted on, reported to the owner. The violin record of the Brahms Double has no cello in its scoring (fix in phase 7). |

## Findings worth keeping
- The site's scale sits lower than a naive reading: violin Bach A minor = 3, Mozart No. 3 = 6, Bruch and Mendelssohn = 7,
  Beethoven = 8, Brahms and Tchaikovsky = 9. First cello proposals ran about one level high for the big sonatas and
  concertos and were corrected (`ADJUST` in `benchmarks_seed.ts`). Graders get the violin anchors for the same reason.
- A whole work with too few violin placements of its own takes the scale's stated meaning, not the pooled table line
  (`exam_levels.ts`); a board that sets a piece which is itself the catalogue entry counts as whole (`reference_merge.ts`).
- Curation pilot c10 asked for rules on: opus pages whose single works are not in the input; benchmark works found only
  as arrangement leads; 18th-century "cello and bass" scoring; mixed-composer discs.

## Not done yet, in order
1. Benchmarks: apply grades, fact-check, publish the review page, record the cellist's answers.
2. Curation: finish the pilot, fix the brief, run the remaining slices; then the importer (`scripts/cello/import.ts`),
   `data/cello/works.json`, ids from 200,001, `scripts/cello/check.ts` (the refactor agent writes a first version).
3. Phase 4 tracks: modern and contemporary (the 50 known modern composers in `groups.json` → `modern`, plus those IMSLP
   lacks), established transcriptions (from `census/arrangements.jsonl` and recordings), technical material
   (329 study pages, decision 5: a row per study where two boards set single numbers).
4. Phase 5 coverage audit against `reference/` (record the blind hit rate first), then grading, verification,
   cross-listing, enrichment, advisor, launch prep: see the plan.
