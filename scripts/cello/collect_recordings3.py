#!/usr/bin/env python3
"""Phase 8 (docs/cello-plan.md), third pass (2026-11-28): two more YouTube searches for each cello work that the first two
passes left without a high- or medium-confidence video (books of technique aside, as before).

The first pass searched "<Given Surname> <title> cello" (8 results), the second "<Surname> <aka or plain title> cello" and
the work's set (12 results). This pass words it two other ways, 15 results each:
  - "<Given Surname> <title without brackets or catalogue numbers, key kept> violoncello": uploads that name the key and
    the genre ("Sonata in E minor") but not the opus, and European channels that write "Violoncello";
  - "<Surname> <first catalogue number> cello", only when the title has one: uploads titled by opus alone ("Op. 38 No. 1").
Metadata only, no downloads. scripts/cello/recordings.ts export3/apply3 shows the judges only videos the earlier passes
did not see.

Reads   data/cello/works.json, data/cello/recordings-judged.json
Writes  data/cache/yt-cello-3/<id>.json   {"queries": [...], "entries": [...]}   (git-ignored cache; resumable)
    python3 scripts/cello/collect_recordings3.py [--limit N]
"""
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import collect_recordings2 as P  # noqa: E402  search(), name helpers, CATALOGUE, run()

P.N_RESULTS = 15
CACHE = P.ROOT / "data" / "cache" / "yt-cello-3"
CACHE.mkdir(parents=True, exist_ok=True)


def titled(title):
    """no brackets or quotes, no catalogue numbers, the key kept: "Sonata in E minor", "Concerto No. 2 in D major" """
    t = re.sub(r"\s*\([^)]*\)|\s*\[[^\]]*\]|[“”\"]", "", title)
    t = P.CATALOGUE.sub("", t)
    t = re.sub(r"\s*,\s*", " ", t)
    return re.sub(r"\s+", " ", t).strip(" ,")


def queries(w):
    t = titled(w["title"])
    qs = [f"{P.first_last(w['composer'])} {t}" + ("" if re.search(r"violoncell", t, re.I) else " violoncello")]
    m = P.CATALOGUE.search(re.sub(r"\s*\([^)]*\)", "", w["title"]))
    if m:
        qs.append(f"{P.name_for(w['composer'])} {m.group(0)} cello")
    return qs


def fetch_work(w):
    out = CACHE / f"{w['id']}.json"
    if out.exists():
        return w["id"], "cached"
    try:
        qs = queries(w)
        entries, seen = [], set()
        for q in qs:
            for e in P.search(q):
                if e.get("id") and e["id"] not in seen:
                    seen.add(e["id"])
                    entries.append(e)
        out.write_text(json.dumps({"queries": qs, "entries": entries}, ensure_ascii=False))
        return w["id"], "ok"
    except Exception as e:  # noqa: BLE001
        return w["id"], f"failed: {e}"


def main():
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
    todo = P.misses()[:limit]
    print(f"{len(todo)} works without a video", flush=True)
    P.run([(fetch_work, w) for w in todo], "works")


if __name__ == "__main__":
    main()
