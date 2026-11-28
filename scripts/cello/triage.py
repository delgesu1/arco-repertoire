#!/usr/bin/env python3
"""Recording lookups for the tail composers of the cello curation (docs/cello-plan.md, phase 3), made ahead of the agents.

A tail slice holds 80-280 composers with no recording linked on IMSLP. Before anyone curates their works, each composer
gets one check for any commercial recording of their cello music. The chamber agents each wrote that script themselves;
here it runs once, centrally, and the agents read the raw answers (data/cello/curation/AGENT_BRIEF.md, "tail").

Per composer, through scripts/chamber/fetch_throttled.py (shared host clock, cache, back-off):
  Deezer       search/album?q=<Given Surname> cello   albums whose title or artist carries the surname
  MusicBrainz  artist search, then the artist's works with linked recordings
  Apple Music  song search by composer (only when the two above found nothing)

Reads   data/cello/curation/groups.json                 the tail slices, in order
Writes  data/cache/cello-triage/<composer-slug>.json    {name, deezer, musicbrainz, apple, errors}   (git-ignored)

  python3 scripts/cello/triage.py [slice …]      (no argument: every tail slice)

Resumable: a composer with a file is skipped. `touch data/cello/PAUSE` stops it between composers.
"""
import json
import re
import sys
import unicodedata
import urllib.parse
from pathlib import Path

HERE = Path(__file__).resolve()
sys.path.insert(0, str(HERE.parents[1] / "chamber"))
from fetch_throttled import FetchError, fetch  # noqa: E402

ROOT = HERE.parents[2]
OUT = ROOT / "data/cache/cello-triage"
PAUSE = ROOT / "data/cello/PAUSE"
CELLO = re.compile(r"cell[oi]\b|violoncell|sonat|concert|duo|duet|suite|capric|romanz|romance|elegi|élégie|fantas|variation", re.I)


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)).lower()


def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", fold(s)).strip("-")


def display(name):
    """'Surname, Given names' → 'Given names Surname'"""
    if "," not in name:
        return name
    sur, given = [p.strip() for p in name.split(",", 1)]
    return f"{given} {sur}"


def get(url):
    return json.loads(fetch(url))


def deezer(name):
    sur = fold(name.split(",")[0])
    d = get("https://api.deezer.com/search/album?" + urllib.parse.urlencode({"q": f"{display(name)} cello", "limit": 25}))
    out = []
    for a in d.get("data", []):
        text = fold(f"{a.get('title', '')} {a.get('artist', {}).get('name', '')}")
        if sur in text:
            out.append({"title": a.get("title"), "artist": a.get("artist", {}).get("name"), "id": a.get("id")})
    return out


def musicbrainz(name):
    full, sur = fold(display(name)), fold(name.split(",")[0])
    d = get("https://musicbrainz.org/ws/2/artist/?" + urllib.parse.urlencode({"query": f'artist:"{display(name)}"', "fmt": "json", "limit": 5}))
    best = None
    for a in d.get("artists", []):
        names = [fold(a.get("name", "")), fold(a.get("sort-name", ""))] + [fold(x.get("name", "")) for x in a.get("aliases", [])]
        if a.get("score", 0) >= 90 and a.get("type") in ("Person", None) and any(full == n or (sur in n and full.split(" ")[0] in n) for n in names):
            best = a
            break
    if not best:
        return {"artist": None, "works": []}
    w = get(f"https://musicbrainz.org/ws/2/work?artist={best['id']}&inc=recording-rels&limit=100&fmt=json")
    works = [x["title"] for x in w.get("works", []) if any(r.get("target-type") == "recording" for r in x.get("relations", []))]
    return {
        "artist": {"name": best.get("name"), "life": best.get("life-span", {}), "disambiguation": best.get("disambiguation", "")},
        "worksListed": w.get("work-count", len(w.get("works", []))),
        "works": works[:60],
    }


def apple(name):
    d = get("https://itunes.apple.com/search?" + urllib.parse.urlencode(
        {"term": display(name), "media": "music", "entity": "song", "attribute": "composerTerm", "limit": 50}))
    out = []
    for r in d.get("results", []):
        text = f"{r.get('trackName', '')} {r.get('collectionName', '')}"
        if CELLO.search(text):
            out.append({"track": r.get("trackName"), "album": r.get("collectionName"), "artist": r.get("artistName")})
    return out[:20]


def main():
    groups = json.loads((ROOT / "data/cello/curation/groups.json").read_text())["slices"]
    if "--list" in sys.argv:
        # any list of names, one per line (the modern track: data/cello/modern/composers.txt)
        listed = Path(sys.argv[sys.argv.index("--list") + 1])
        names = [line.strip() for line in listed.read_text().splitlines() if line.strip()]
    else:
        wanted = [a for a in sys.argv[1:] if not a.startswith("-")]
        names = [c for k, s in groups.items() if s["kind"] == "tail" and (not wanted or k in wanted) for c in s["composers"]]
    OUT.mkdir(parents=True, exist_ok=True)
    done = 0
    for i, name in enumerate(names):
        if re.match(r"^(Anonymous|Various|Traditional)$", name):
            continue
        f = OUT / f"{slug(name)}.json"
        if f.exists():
            continue
        if PAUSE.exists():
            print("paused", flush=True)
            return
        rec = {"name": name, "deezer": None, "musicbrainz": None, "apple": None, "errors": []}
        for key, fn in (("deezer", deezer), ("musicbrainz", musicbrainz)):
            try:
                rec[key] = fn(name)
            except (FetchError, ValueError, KeyError) as e:
                rec["errors"].append(f"{key}: {e}"[:200])
        found = bool(rec["deezer"]) or bool((rec["musicbrainz"] or {}).get("works"))
        if not found:
            try:
                rec["apple"] = apple(name)
            except (FetchError, ValueError, KeyError) as e:
                rec["errors"].append(f"apple: {e}"[:200])
        f.write_text(json.dumps(rec, ensure_ascii=False, indent=1) + "\n")
        done += 1
        if done % 25 == 0:
            print(f"{i + 1}/{len(names)} composers", flush=True)
    print("done", flush=True)


if __name__ == "__main__":
    main()
