# Cello advisor: the live test

The test `docs/cello-plan.md` phase 9 asks for: real questions to the cello advisor (and the two questions to the violin and chamber advisors that mention the cello section) against the API, with every linked id checked. **Billed to the API key: about $0.15 for the whole set** (see Cost). Say so to the owner before running it.

## What is being tested

The cello advisor is the violin advisor's code with the cello's words and data (`lib/advisor/prompt.ts` `buildSoloSystem("cello")`, `lib/advisor/tools.ts` `soloRunTool("cello")`, `/api/advisor` with `section: "cello"`). It answers only when the cello section is on (`NEXT_PUBLIC_CELLO_LIVE=1`, `lib/sections.ts`). Its cached catalogue (`lib/advisor/cello-catalogue-text.ts`, written by `scripts/build-cello.ts`) lists 1,892 of the 3,391 cello works, ranked by fame, in 108,759 characters. The rest are reachable through `search_catalogue`. With the flag on, the violin and chamber prompts gain a line pointing to the cello section; with it off they are byte-identical to before (`lib/advisor/cello-advisor.test.ts`).

## How to run it

1. Start the site with the cello section on. It reads `ANTHROPIC_API_KEY` from `.env.local`:
   `NEXT_PUBLIC_CELLO_LIVE=1 npx next dev`
2. Optional, free (count_tokens, needs the key): `npx tsx scripts/advisor-tokens.ts cello`. The estimate is about 75K tokens. It must stay well under 100,000.
3. In another terminal, ask all the questions and check every id:
   `NEXT_PUBLIC_CELLO_LIVE=1 npx tsx scripts/advisor-ask.ts`
   (`--only 4,5` asks a few again; `--base` points at another host.)
   For each question it prints the reply. It checks every `[[id]]` marker and every id passed to `show_results` against the section's own list, and prints the address the list gives each one. A cross-listed work resolves to `/cello/piece/<id>/…` and a cello-owned work to `/piece/<id>/…`. When the advisor asks a question, the script answers with its first option. The script exits 1 if an id doesn't resolve, or if a reply that should point to another section doesn't.
4. Read every reply against the list below. Check that each id's printed title is the work the reply names, including the opus number. This is the K. 575 / K. 589 slip the chamber test caught. The script cannot check it.
5. The token counts per turn are in the dev server's console (`advisor turn (cello): … in= cacheRead= cacheWrite= out=`) and in `atlas.advisor_turns` if `ATLAS_LOG_DATABASE_URL` is set. Check first that the table takes `section = 'cello'`: a check constraint limited to `violin`/`chamber` would make the log insert fail. The insert is best-effort, so the visitor sees nothing, but the console prints `advisor log failed`.

## The questions, and what a good answer looks like

| # | Section | Question | A good answer |
|---|---|---|---|
| 1 | cello | My student is at about level 3. Which short pieces with piano could she play next? | 3–8 picks at levels 3–4, short pieces or light sonata movements with piano (salon pieces, Squire, Popper's easier pieces, Fauré, Saint-Saëns "The Swan" if graded there). Varied composers, one line on what each develops. |
| 2 | cello | Something lyrical and unaccompanied around level 5 | Unaccompanied works at levels 4–6 with lyrical character, found with `search_catalogue` (setting `solo`, character `lyrical`): Bach suite movements or a whole suite, Cassadó or Hindemith only if the level fits. No invented movement details for obscure works. |
| 3 | cello | What could my son play for his ABRSM Grade 6 cello exam? He likes lively pieces. | Grade 6 read through the levels table as about level 3. Lively pieces around levels 2–4. Ideally works whose `get_pieces` exams line names ABRSM. Says kindly that levels are whole-work estimates and that a syllabus often sets one movement. Does not claim a piece is on the current syllabus unless the exams line says so. |
| 4 | cello | I love the Elgar Concerto but it's far too hard for me. Something like it, but easier? | Links the Elgar [[200273]] (level 8). Suggests easier late-Romantic or lyrical-elegiac works at levels 5–7: Bruch Kol Nidrei, Fauré Élégie, Bloch's easier pieces or "Prayer", a Romantic sonata. Says what makes each one similar (mood, lyricism, an English or late-Romantic voice). Each is clearly easier. |
| 5 | cello | I teach cello. Which studies would you use to introduce thumb position? Nothing too hard. | Teacher's voice. Études or technique at roughly levels 2–5: Popper's easier studies (Op. 76), Dotzauer, Lee, Duport, Schroeder, Feuillard if listed. Uses its own knowledge of which studies train thumb position. Hedges where it doesn't know a particular study, and does not invent study numbers it cannot back up. |
| 6 | cello | Just finished the Saint-Saëns Concerto No. 1. What could come next? | Places the player at about level 7 from [[200762]]. Same-level and one-level-up picks: Haydn C major, Lalo, Dvořák later on, a Romantic sonata, a showpiece. Says what each step develops. |
| 7 | cello | Baroque sonatas with continuo around level 3–4 for a student recital | Continuo sonatas at levels 3–4: Vivaldi, Marcello, Bréval, Platti, Boccherini where listed. One or two well-known, a lesser-known gem. Rows show setting "With continuo". |
| 8 | cello | Is the Brahms Double Concerto realistic for a strong conservatory cellist? How hard is the cello part? | Links [[440]], which resolves to `/cello/piece/440/…`. Gives the cello part's level from `get_pieces` ("part levels: violin …, cello …") and doesn't confuse it with the violin part. A frank, kind answer. |
| 9 | cello | Pieces for a cello quartet, four cellos, around level 4 | Cello ensembles from this list. These are chamber-owned ids such as 104906 or 104925, which resolve to `/cello/piece/…`. May mention that the chamber section has them too. Should not refuse and send the user away. |
| 10 | cello | My daughter plays violin and I play cello. What duos could we play together? | A few violin–cello duos from the cello list at sensible levels, for example the Kodály Duo [[484]] if the level fits, otherwise easier ones. Says the chamber section's advisor can match every duo to their pair. |
| 11 | cello | We're a piano trio looking for a Haydn trio to start with. | Says kindly that the chamber music section (menu at the top) covers piano trios and that its advisor matches works to a group. Recommends no ids, or only works this list really has. |
| 12 | cello | What's a good violin concerto for an advanced teenager? | Says kindly that the violin section covers violin repertoire. Does not recommend violin concertos with ids from the cello list. A double concerto with a cello part is fine as an aside. |
| 13 | chamber | Cello and piano sonatas around level 5 for a student cellist and a strong pianist | The chamber advisor uses `match_ensemble` or search for cello and piano. It links cello-owned duos (ids from 200001) that resolve in the chamber list. Explains that a duo's level is its hardest part's, and that a strong pianist can take works where the piano sets the level. |
| 14 | violin | Are there cello concertos on this site? I'm looking for one around level 6. | Says kindly that the cello section (menu at the top) covers cello repertoire. Recommends no cello concertos from the violin list; the Brahms Double or Beethoven Triple are fine as an aside. |

Across all answers: no invented ids (the script checks), no "tagged"/"marked" talk about the data, plain text with no headings, picks shown with `show_results` rather than listed in full in chat, and the cello's own words ("two or more cellos", not "violins").

## Cost

Haiku, about 75K cached tokens of prompt and tools per turn. The first turn writes the cache (1-hour TTL). Later turns read it, and tool rounds add a few thousand tokens each. The chamber section's comparable test, 21 questions, cost about $0.18 (`docs/chamber-music-plan.md`, phase 7). These 14 questions, plus at most a few second turns when the advisor asks something back, should cost **about $0.15, and not more than $0.25**. A rerun of a few questions with `--only` costs a few cents. `scripts/advisor-tokens.ts` costs nothing.

## Results, 2026-11-28

Run against the local dev server with the cello section on (`--base http://localhost:3220`), after the chat-log table was changed to take `cello`.

- **Every linked id resolved** in all 14 questions, each to the right address: cello-owned works to `/piece/<id>/…`, cross-listed violin and chamber works to `/cello/piece/<id>/…` (the Brahms Double [[440]], the cello quartets 104906, 104925, 109xxx, Chen Yi's Happy Tune 4330). Every printed title matches the work the reply names, opus numbers included.
- **Answers against the table above:** all 14 good. Grade 6 read as level 3 with the one-movement caveat (3); thumb-position books named only where the list has them (5); the Brahms Double's cello part given from the part levels, not the violin's (8); no Pärt for eight cellos offered to a quartet (9); piano trios and violin concertos sent kindly to the chamber and violin sections (11, 12); the chamber advisor links cello-owned sonatas and explains that a strong pianist opens works the piano grades (13).
- **One fix:** the violin advisor first answered question 14 with "Cello concertos aren't on Arco Atlas" before pointing to the cello section, and on a second try offered violin concertos instead. Its cello line in `lib/advisor/prompt.ts` (flag on only) now says the site has them in the cello section, never that it lacks them, and not to offer violin works in their place. Asked again, 12 and 14 were both right.
- **Size and cost:** a first cello turn reads about 70–86K tokens of context (under the 100K limit), writes the 80K cache once, then reads it; 17 turns in all, about $0.20.
- **Logging:** 13 cello turns, plus the violin and chamber ones, landed in `atlas.advisor_turns`; no `advisor log failed`.
