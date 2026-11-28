# Finding a cello work's IMSLP page (brief for a judge)

Each item in your chunk (`data/cello/imslp-links/to-judge/iNNN.json`) is a work in the Arco Atlas cello section that has
no "Score" link yet, with up to eight IMSLP pages by the same composer that came closest by title and number
(`candidates`). The site's Score button opens the page you choose, so a wrong page is worse than none.

For each item, decide which candidate page, if any, holds **this** work:

- It does if the page is the same work, perhaps under another title, language or numbering ("Le carnaval des animaux"
  for "The Swan, from The Carnival of the Animals"; "Cello Sonata No.1, Op.38" for "Sonata No. 1 in E minor, Op. 38"), or a
  collection or set page that contains it ("6 Cello Sonatas, Op.1" for "Sonata in C major, Op. 1 No. 1").
- It does not if it is a different work by the composer: another opus, another key, another number in a series, a
  different genre, or a work the cello piece only shares a word with.
- **An arrangement** (`"arrangement": true`, "arr. for cello", "version for cello"): the original work's page is right
  only if IMSLP has a cello version of it there. `has_cello_version: true` means the page carries cello scores (original
  or arranged). When it is false, answer `null` unless you open the page and see a cello arrangement of this work.
- When none of the candidates fits but you know or can quickly confirm the work's own IMSLP page (search
  `site:imslp.org <composer> <title>` or open `https://imslp.org/wiki/Category:<Surname>,_<Given>`), you may give that
  page's exact title with `"found": true`. Only do this when the page clearly is this work.
- When unsure, answer `null`. Do not guess.

Open IMSLP pages (`https://imslp.org/wiki/<page title with spaces as underscores>`) whenever the title alone does not
settle it; you do not need to open the PDFs or accept any notice.

Write `data/cello/imslp-links/choices/iNNN.json` (same chunk name), one entry per item id:

```json
{
  "200772": { "page": "Le carnaval des animaux (Saint-Saëns, Camille)", "note": "No. 13 is Le cygne" },
  "201234": { "page": null, "note": "candidates are other sonatas (Op. 2, Op. 5); no page for Op. 9 found" },
  "201555": { "page": "Cello Sonata in G major (Smith, John)", "found": true, "note": "category page lists it; G major matches" }
}
```

`page` is the exact page title as written in `candidates` (or, with `found`, as IMSLP shows it, composer in brackets).
Keep `note` short. Every item gets an entry.
