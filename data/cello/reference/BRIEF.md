# Cello reference list: brief for the collecting agents

Arco Atlas (atlas.arco.app) is a free catalogue of graded repertoire. We are building its cello section
(`docs/cello-plan.md`). Before anyone curates the catalogue we collect a **reference list**: what outside authorities
(exam boards, graded lists, competitions, conservatoires) name as cello repertoire, and at what grade. It is used later as
an independent test of the catalogue's coverage and as the source of each work's exam placements. Accuracy matters more
than volume: a wrong grade becomes a wrong anchor.

You collect the sources named in your task. One JSON file per source in `data/cello/reference/sources/<key>.json`
(keys below). Work from this repository's root; do not touch any other path except `data/cache/cello-reference/`
(downloads, git-ignored).

## Rules

- **Only the source's own current publication** (the board's site or its official PDF). No third-party summaries, forum
  posts or shop listings as the basis of a placement. If the official list is behind a login, a purchase or a members'
  area, do **not** try to get round it, create an account or accept terms: record `access: "none"` or `"partial"`, say
  what is freely readable, and collect only that. A partial official sample (a free sample syllabus, a public
  "repertoire list" page) is fine and is `partial`.
- **Every entry is something you read in the source.** Never fill in from memory what a syllabus "usually" contains.
  If a page or a PDF section cannot be read (scanned image, failed download), say so in `gaps`; do not guess.
- Fetch with `curl -sL -A "Mozilla/5.0 (research; repertoire catalogue)"`; PDFs to `data/cache/cello-reference/`, then
  `pdftotext -layout` (installed). Be polite: no parallel hammering of one host, a second between requests. Send no
  personal data anywhere.
- **Save early and often**: write the file after each grade or section, so nothing is lost if you are stopped. If the
  file already exists when you start, read it and continue from where it stops.
- Scope of grades: from about ABRSM Grade 3 upward (RCM 4, Trinity 3, AMEB 3, ASTA CAP 3, NYSSMA 3, all UIL classes,
  Suzuki book 3, every Henle level), through every diploma. Lower grades are below the catalogue's floor: skip them.
- Collect **pieces, studies and étude lists**. Skip scales, arpeggios, sight-reading, aural tests, orchestral excerpts.
- Where a syllabus allows "any movement of…" or "any one of Nos. 1–12", record one entry with `part: "selection"` and
  the wording in `movement`, not twelve entries.

## File format

```json
{
  "key": "abrsm",
  "source": "ABRSM",
  "edition": "Cello syllabus from 2024 (Grades Initial–8); Performance diplomas repertoire lists 2024",
  "urls": ["https://…"],
  "fetched": "2026-11-10",
  "access": "full",
  "accessNote": "one sentence: what was readable and what was not",
  "gaps": ["Grade 7 list C: PDF page 41 unreadable"],
  "entries": [
    {
      "composer": "Brahms, Johannes",
      "title": "Sonata No. 1 in E minor, Op. 38",
      "catalogue": "Op. 38",
      "part": "movement",
      "movement": "1st movement",
      "placement": "ABRSM Gr 8",
      "list": "B",
      "scoring": "piano",
      "kind": "repertoire",
      "arrangement": false,
      "arranger": null,
      "asPrinted": "Brahms  Allegro non troppo: 1st movt from Sonata in E minor, Op. 38"
    }
  ]
}
```

- `composer`: "Surname, Given names". Anonymous or traditional: "Traditional" / "Anonymous".
- `title`: the **work** (not the movement), in plain English form with key and catalogue number when the source gives
  them or they are beyond doubt. For a piece that only exists in an anthology or tutor (e.g. an arrangement in *Time
  Pieces for Cello*), the piece's own title; put the anthology in `asPrinted`.
- `part`: `whole` (the complete work is set), `movement` (one or more named movements), `selection` (a choice within a
  work or set). `movement`: what is set, in the source's words; null for `whole`.
- `placement`: the board and grade in this exact vocabulary:
  `ABRSM Gr 3` … `ABRSM Gr 8`, `ABRSM ARSM`, `ABRSM DipABRSM`, `ABRSM LRSM`, `ABRSM FRSM` ·
  `RCM 4` … `RCM 10`, `RCM ARCT`, `RCM LRCM` · `Trinity Gr 3` … `Trinity Gr 8`, `Trinity ATCL`, `Trinity LTCL`,
  `Trinity FTCL` · `AMEB Gr 3` … `AMEB Gr 8`, `AMEB CertPerf`, `AMEB AMusA`, `AMEB LMusA` · `ASTA CAP 3` … `ASTA CAP 10`
  · `NYSSMA 3` … `NYSSMA 6` · `UIL Gr 1` (hardest) … `UIL Gr 3` · `Henle 1` … `Henle 9` · `Suzuki Bk 3` … `Suzuki Bk 10`.
- `list`: the syllabus list or group ("A", "B", "Group 1", "Etudes"), or null.
- `scoring`: `solo` (unaccompanied), `piano`, `orchestra` (a concerto, usually played with piano at the exam),
  `continuo`, `2 cellos`, `other` (say which in `asPrinted`).
- `kind`: `repertoire`, `study` (an étude or caprice), `technical` (exercise or method material).
- `arrangement`: true when the piece was not written for cello (a transcription, an arrangement from a song, an opera
  or another instrument); `arranger` when the source names one. Works for viola da gamba or arpeggione played on the
  cello count as arrangements only if the source calls them that.
- `asPrinted`: the source's line, verbatim, short. This is the evidence; always fill it.

## Sources without grades (competitions, auditions, encyclopaedic lists)

Same file format, with `placement: null` and `list` naming where the work stands in the source ("Queen Elisabeth 2022,
semi-final", "Juilliard MM audition", "Wikipedia: List of compositions for cello and piano"). `part` is `whole` unless
the source asks for a movement. For a long encyclopaedic list, parse it by script from the page's own markup (for
Wikipedia: the MediaWiki API, `action=parse` or `prop=revisions`), keep the composer's full name as the page gives it,
and put the page's own line in `asPrinted`. Where a source says "a concerto of the candidate's choice" or names only a
category, record nothing for it. Collect named works only.

## What to return

A short report, not the data: per source, the `access` verdict, the edition and URL used, how many entries by
placement, and anything doubtful. The JSON files are the result.
