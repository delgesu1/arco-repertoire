#!/usr/bin/env python3
"""Coverage audit, recording lookups (docs/cello-plan.md, phase 5).

For every reference item the script could not match (data/cello/reference/coverage/match.json) that comes from a list
without grades (Wikipedia, competitions, auditions), ask Deezer's track search once whether a recording exists:
"<surname> <title words> cello". The agents who judge the misses read the hits; a hit is a lead, not proof.

Writes data/cache/cello-coverage/<ref>.json  {ref, query, hits: [{title, artist, album}]}   (git-ignored, resumable)

  python3 scripts/cello/coverage_lookup.py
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
OUT = ROOT / "data/cache/cello-coverage"
PAUSE = ROOT / "data/cello/PAUSE"


def fold(s):
    return "".join(c for c in unicodedata.normalize("NFKD", s) if not unicodedata.combining(c)).lower()


def main():
    items = json.loads((ROOT / "data/cello/reference/coverage/match.json").read_text())
    todo = [x for x in items if not x["match"] and x["source"] != "graded"]
    OUT.mkdir(parents=True, exist_ok=True)
    done = 0
    for i, x in enumerate(todo):
        f = OUT / (x["ref"].replace(":", "-") + ".json")
        if f.exists():
            continue
        if PAUSE.exists():
            print("paused", flush=True)
            return
        surname = x["composer"].split(",")[0].split("/")[0].strip()
        title = re.sub(r"\([^)]*\)", " ", x["title"])
        title = " ".join(re.sub(r"[^\w\s'-]", " ", title).split()[:7])
        q = f"{surname} {title} cello"
        rec = {"ref": x["ref"], "query": q, "hits": None}
        try:
            d = json.loads(fetch("https://api.deezer.com/search?" + urllib.parse.urlencode({"q": q, "limit": 6})))
            sn = fold(surname)
            rec["hits"] = [
                {"title": t.get("title"), "artist": t.get("artist", {}).get("name"), "album": t.get("album", {}).get("title")}
                for t in d.get("data", [])
                if sn in fold(f"{t.get('title', '')} {t.get('artist', {}).get('name', '')} {t.get('album', {}).get('title', '')}")
            ][:4]
        except (FetchError, ValueError) as e:
            rec["error"] = str(e)[:160]
        f.write_text(json.dumps(rec, ensure_ascii=False) + "\n")
        done += 1
        if done % 100 == 0:
            print(f"{i + 1}/{len(todo)}", flush=True)
    print("done", flush=True)


if __name__ == "__main__":
    main()
