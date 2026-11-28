#!/usr/bin/env python3
"""Finds the IMSLP page ("Score" button) for the cello section's own works that have none (2026-11-28).

The violin and chamber finder's rules (scripts/imslp_links.py: `matches`, `composer_pages`) on the cello works:
  1. Every work page in the composer's IMSLP category (the violin harvest's cached lists, data/cache/imslp-all, or the
     category itself, cached in data/cache/imslp-composer-pages/). A work is linked when exactly one page passes the
     check: the composer, every number the page carries (a set's page counts for a work in it), the genre words, and the
     key where both give one.
  2. An arrangement ("arr. for cello", "version for cello") is linked to the original work's page only when IMSLP hosts
     a cello version there (the page is in the cello harvest, data/cache/cello-imslp/pages.jsonl, with "cello" in its
     categories): the button then leads to a page with a cello score.
  3. Anything else whose composer has IMSLP pages goes to a judge with the closest pages (data/cello/imslp-links/
     to-judge/iNNN.json; brief data/cello/imslp-links/BRIEF.md); `apply` reads their answers (choices/iNNN.json).

Writes data/cello/imslp-links.json ({id: {"page", "how"}}), read by scripts/cello/import.ts for works with no page.
    python3 scripts/cello/imslp_links.py match     # steps 1 and 2, and the judges' chunks
    python3 scripts/cello/imslp_links.py apply     # the judges' answers into imslp-links.json
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import imslp_links as V  # noqa: E402  matches(), composer_pages(), norm_title(), ids(), words(), page_parts()

ROOT = Path(__file__).resolve().parents[2]
# the cello section's own IMSLP spellings ("Piatti, Alfredo Carlo" for "Piatti, Alfredo"), besides chamber's
V.HOUSE_TO_IMSLP.update({v: k for k, v in json.loads((ROOT / "data/cello/imslp-composers.json").read_text()).items() if not k.startswith("_")})
OUT = ROOT / "data/cello/imslp-links.json"
DIR = ROOT / "data/cello/imslp-links"
CHUNK = 60
ARR = re.compile(r"\((?:arr\.|version for|transcr)", re.I)
# a page that names another solo instrument ("Violin Concerto No.3") is another work, unless IMSLP lists cello scores on it
OTHER = re.compile(r"\b(violin|viola|flute|oboe|clarinet|bassoon|horn|trumpet|piano|organ|guitar|harp|recorder|saxophone)\b", re.I)


def other_instrument(page, title, cp):
    t = V.page_parts(page)[0]
    return page not in cp and bool(OTHER.search(t)) and not OTHER.search(title)


def cello_pages():
    out = {}
    for line in open(ROOT / "data/cache/cello-imslp/pages.jsonl"):
        r = json.loads(line)
        if any("cello" in c.lower() for c in r.get("cats", [])):
            out[r["title"]] = r
    return out


def close(title, pages, n=8):
    """the composer's pages nearest the title: shared numbers first, then shared words"""
    a = V.norm_title(title)
    ia, wa = V.ids(a), V.words(a)
    scored = []
    for p in pages:
        b = V.norm_title(V.page_parts(p)[0])
        ib, wb = V.ids(b), V.words(b)
        s = 3 * len(ia & ib) + len(wa & wb)
        if s:
            scored.append((s, p))
    return [p for _, p in sorted(scored, key=lambda x: -x[0])[:n]]


def match():
    works = json.loads((ROOT / "data/cello/works.json").read_text())
    links = json.loads(OUT.read_text()) if OUT.exists() else {}
    cp = cello_pages()
    for w in works:
        k = str(w["id"])
        if k in links and links[k]["how"] in ("matched", "arrangement page") and other_instrument(links[k]["page"], w["title"], cp):
            del links[k]
    todo = [w for w in works if not w.get("imslpPage") and str(w["id"]) not in links]
    judged = set()
    if (DIR / "to-judge").exists():
        for f in (DIR / "to-judge").glob("i*.json"):
            judged |= {str(it["id"]) for it in json.loads(f.read_text())["items"]}
    counts = {"matched": 0, "arrangement page": 0, "to judge": 0, "composer has no IMSLP pages": 0, "no close page": 0}
    items = []
    for i, w in enumerate(todo):
        if i % 100 == 0:
            print(f"{i}/{len(todo)}", flush=True)
        pages = V.composer_pages(w["composer"])
        if not pages:
            counts["composer has no IMSLP pages"] += 1
            continue
        arr = bool(ARR.search(w["title"])) or bool(w.get("arranger"))
        title = re.sub(r"\s*\((?:arr\.|version for|transcr)[^)]*\)", "", w["title"])
        hits = [p for p in pages if V.matches(title, w["composer"], p)]
        if arr:
            hits = [p for p in hits if p in cp]
        hits = [p for p in hits if not other_instrument(p, title, cp)]
        if len(hits) == 1:
            links[str(w["id"])] = {"page": hits[0], "how": "arrangement page" if arr else "matched"}
            counts["arrangement page" if arr else "matched"] += 1
            continue
        near = hits if len(hits) > 1 else close(title, pages)
        if not near:
            counts["no close page"] += 1
            continue
        if str(w["id"]) in judged:
            continue
        counts["to judge"] += 1
        items.append({
            "id": w["id"], "composer": w["composer"], "title": w["title"], "type": w["type"],
            "instruments": w["instruments"], "year": w.get("year"), "arrangement": arr,
            "candidates": [{"page": p, "has_cello_version": p in cp} for p in near],
        })
    OUT.write_text(json.dumps(links, ensure_ascii=False, indent=1, sort_keys=True) + "\n")
    (DIR / "to-judge").mkdir(parents=True, exist_ok=True)
    (DIR / "choices").mkdir(parents=True, exist_ok=True)
    start = len(list((DIR / "to-judge").glob("i*.json")))
    for k in range(0, len(items), CHUNK):
        name = f"i{start + k // CHUNK + 1:03d}"
        (DIR / "to-judge" / f"{name}.json").write_text(json.dumps({"chunk": name, "items": items[k:k + CHUNK]}, ensure_ascii=False, indent=1) + "\n")
    print(len(todo), "works without a page:", counts)


def apply():
    links = json.loads(OUT.read_text()) if OUT.exists() else {}
    n = 0
    for f in sorted((DIR / "choices").glob("i*.json")):
        chunk = json.loads((DIR / "to-judge" / f.name).read_text())
        allowed = {str(it["id"]): {c["page"] for c in it["candidates"]} for it in chunk["items"]}
        for wid, ans in json.loads(f.read_text()).items():
            page = ans.get("page")
            # a judge may also give a page it found itself, if it names the work's IMSLP page exactly
            if page and wid in allowed and (page in allowed[wid] or ans.get("found")):
                links[wid] = {"page": page, "how": "judged" if page in allowed[wid] else "found by judge", "note": ans.get("note", "")[:200]}
                n += 1
    OUT.write_text(json.dumps(links, ensure_ascii=False, indent=1, sort_keys=True) + "\n")
    print(f"{n} links from judges; {len(links)} in all")


if __name__ == "__main__":
    {"match": match, "apply": apply}[sys.argv[1]]()
