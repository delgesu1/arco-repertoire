#!/usr/bin/env python3
"""Phase 8 (docs/cello-plan.md): collect YouTube candidates for every cello work with yt-dlp (metadata only, no downloads).

After scripts/chamber/collect_recordings.py. A work is searched as "<Given Surname> <title>", with "cello" added when the
title does not say it ("Brahms Sonata No. 1 in E minor, Op. 38 cello"), the brackets of an arrangement kept ("arr. for
cello") and the quotation marks of a nickname dropped. Books of technique are skipped (nobody records a scale book);
studies are searched. Cross-listed works keep the recording of the section that owns them and are not in works.json.

Reads   data/cello/works.json
Writes  data/cache/yt-cello/<id>.json   {"query": ..., "entries": [...]} (git-ignored cache; resumable)
    python3 scripts/cello/collect_recordings.py [--limit N]
"""
import json
import random
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "data" / "cache" / "yt-cello"
CACHE.mkdir(parents=True, exist_ok=True)
N_RESULTS = 8
WORKERS = 3
KEEP = ("id", "title", "duration", "view_count", "channel", "channel_is_verified", "timestamp", "description", "live_status")


def first_last(name):
    last, _, first = name.partition(", ")
    return f"{first} {last}".strip() if first else last


def query_for(w):
    title = re.sub(r'[“”"]', "", w["title"])
    if not re.search(r"cell|violoncell", title, re.I):
        title += " cello"
    return f"{first_last(w['composer'])} {title}"


def fetch(w):
    out = CACHE / f"{w['id']}.json"
    if out.exists():
        return w["id"], "cached"
    q = query_for(w)
    p = None
    for attempt in range(3):
        time.sleep(random.uniform(0.6, 1.6))
        try:
            p = subprocess.run(
                ["yt-dlp", f"ytsearch{N_RESULTS}:{q}", "--flat-playlist", "-J", "--no-warnings"],
                capture_output=True, text=True, timeout=90,
            )
        except subprocess.TimeoutExpired:
            p = None
        if p is not None and p.returncode == 0 and p.stdout.strip():
            data = json.loads(p.stdout)
            entries = [{k: e.get(k) for k in KEEP} for e in data.get("entries") or []]
            for e in entries:
                if e.get("description"):
                    e["description"] = e["description"][:200]
            out.write_text(json.dumps({"query": q, "entries": entries}, ensure_ascii=False))
            return w["id"], "ok"
        time.sleep(5 * (attempt + 1))
    return w["id"], "failed: " + ((p.stderr if p else "") or "timeout")[:200]


def main():
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
    works = [w for w in json.loads((ROOT / "data/cello/works.json").read_text()) if w["type"] != "technique"]
    todo = [w for w in works if not (CACHE / f"{w['id']}.json").exists()][:limit]
    print(f"{len(works)} works to have candidates, {len(todo)} to search", flush=True)
    done = failed = 0
    with ThreadPoolExecutor(WORKERS) as ex:
        for f in as_completed([ex.submit(fetch, w) for w in todo]):
            pid, status = f.result()
            done += 1
            if status.startswith("failed"):
                failed += 1
                print(f"{pid}: {status}", flush=True)
            if done % 100 == 0:
                print(f"{done}/{len(todo)} ({failed} failed)", flush=True)
    print(f"done: {done}, failed: {failed}", flush=True)


if __name__ == "__main__":
    main()
