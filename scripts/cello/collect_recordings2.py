#!/usr/bin/env python3
"""Phase 8 (docs/cello-plan.md), second pass: new YouTube candidates for the cello works the first pass left without a video.

After scripts/chamber/collect_recordings2.py. The first pass (collect_recordings.py) searched "<Given Surname> <title>" once
per work. Here, for every cello work (books of technique aside) whose judgement in data/cello/recordings-judged.json has no
high- or medium-confidence video (a work with candidates but no judgement yet is left to the first pass):
  - one search per set the work belongs to ("<Given Surname> <set>", with "cello" when the set's name doesn't say it), shared
    by the set's members, to find complete-set uploads (an album that includes the work counts, see
    data/cello/recordings/BRIEF.md);
  - one search per work, worded differently: "<Surname> <first aka>" when the work has other names, otherwise
    "<Surname> <title without brackets, key or secondary catalogue numbers> cello" ("cello" only when the title doesn't
    already say it; an arrangement always gets it, its "(arr. for cello)" being dropped with the brackets).
Metadata only, no downloads.

Reads   data/cello/works.json, data/cello/recordings-judged.json
Writes  data/cache/yt-cello-2/<id>.json       {"queries": [...], "entries": [...]}   (git-ignored cache; resumable)
        data/cache/yt-cello-2/sets/<key>.json {"query": ..., "entries": [...]}
    python3 scripts/cello/collect_recordings2.py [--limit N]
"""
import hashlib
import json
import random
import re
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "data" / "cache" / "yt-cello-2"
SETS = CACHE / "sets"
SETS.mkdir(parents=True, exist_ok=True)
N_RESULTS = 12
WORKERS = 3
KEEP = ("id", "title", "duration", "view_count", "channel", "channel_is_verified", "timestamp", "description", "live_status")
CELLO = re.compile(r"cell|violoncell", re.I)
# a catalogue number: "Op. 94", "B. 171", "K. 292/196c", "BWV 1007", "Hob. VIIb:1", "WoO 45", "PB 372", "WW 47/3"
CATALOGUE = re.compile(
    r"\b(?:Opp?|Hob|WoO|Wq|Kk|[A-Z]{1,4})\.?\s*(?:[IVX]+[a-z]?:)?\d+[a-z]?(?:/\d+[a-z]?)?"
    r"(?:\s+No\.\s*\d+)?"
)


def first_last(name):
    last, _, first = name.partition(", ")
    return f"{first} {last}".strip() if first else last


def surname(name):
    return name.partition(", ")[0]


def works():
    return [w for w in json.loads((ROOT / "data/cello/works.json").read_text()) if w["type"] != "technique"]


def search(q):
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
            entries = [{k: e.get(k) for k in KEEP} for e in json.loads(p.stdout).get("entries") or []]
            for e in entries:
                if e.get("description"):
                    e["description"] = e["description"][:200]
            return entries
        time.sleep(5 * (attempt + 1))
    raise RuntimeError(((p.stderr if p else "") or "timeout")[:200])


_shared = None


def name_for(composer):
    """the surname alone, unless another composer in the cello list shares it (Michael and Joseph Haydn)"""
    global _shared
    if _shared is None:
        seen = {}
        for w in json.loads((ROOT / "data/cello/works.json").read_text()):
            seen.setdefault(surname(w["composer"]), set()).add(w["composer"])
        _shared = {s for s, names in seen.items() if len(names) > 1}
    return first_last(composer) if surname(composer) in _shared else surname(composer)


def plain_title(title):
    """no brackets (nicknames, "(arr. for cello)"), no key, only the first catalogue number, no commas"""
    t = re.sub(r"\s*\([^)]*\)|\s*\[[^\]]*\]|[“”\"]", "", title)
    t = re.sub(r"\s+in [A-G](?:-flat|-sharp)? (?:major|minor)\b", "", t)
    refs = list(CATALOGUE.finditer(t))
    for m in reversed(refs[1:]):
        t = t[: m.start()] + t[m.end():]
    if refs:  # "K. 292/196c" -> "K. 292"
        t = re.sub(r"(\d+[a-z]?)/\d+[a-z]?", r"\1", t, count=1)
    t = re.sub(r"\s*,\s*", " ", t)
    return re.sub(r"\s+", " ", t).strip(" ,")


def work_query(w):
    if w.get("aka"):
        return f"{name_for(w['composer'])} {w['aka'][0]}"
    title = plain_title(w["title"])
    if w.get("arranger") or not CELLO.search(title):
        title = f"{title} cello"
    return f"{name_for(w['composer'])} {title}"


def set_query(w):
    s = re.sub(r"[“”\"]", "", w["set"])
    return f"{first_last(w['composer'])} {s}" + ("" if CELLO.search(s) else " cello")


def set_key(w):
    return hashlib.sha1(f"{w['composer']}|{w['set']}".encode()).hexdigest()[:16]


def fetch_set(key, q):
    out = SETS / f"{key}.json"
    if out.exists():
        return key, "cached"
    try:
        out.write_text(json.dumps({"query": q, "entries": search(q)}, ensure_ascii=False))
        return key, "ok"
    except Exception as e:  # noqa: BLE001
        return key, f"failed: {e}"


def fetch_work(w):
    out = CACHE / f"{w['id']}.json"
    if out.exists():
        return w["id"], "cached"
    q = work_query(w)
    try:
        out.write_text(json.dumps({"queries": [q], "entries": search(q)}, ensure_ascii=False))
        return w["id"], "ok"
    except Exception as e:  # noqa: BLE001
        return w["id"], f"failed: {e}"


def misses():
    judged = json.loads((ROOT / "data/cello/recordings-judged.json").read_text())
    ok = lambda j: j.get("video") and j.get("confidence") in ("high", "medium")  # noqa: E731
    return [w for w in works() if str(w["id"]) in judged and not ok(judged[str(w["id"])])]


def run(jobs, label):
    done = failed = 0
    with ThreadPoolExecutor(WORKERS) as ex:
        for f in as_completed([ex.submit(*j) for j in jobs]):
            key, status = f.result()
            done += 1
            if status.startswith("failed"):
                failed += 1
                print(f"{label} {key}: {status}", flush=True)
            if done % 100 == 0:
                print(f"{label}: {done}/{len(jobs)} ({failed} failed)", flush=True)
    print(f"{label} done: {done}, failed: {failed}", flush=True)


def main():
    limit = int(sys.argv[sys.argv.index("--limit") + 1]) if "--limit" in sys.argv else None
    todo = misses()[:limit]
    sets = {}
    for w in todo:
        if w.get("set"):
            sets.setdefault(set_key(w), set_query(w))
    print(f"{len(todo)} works without a video, {len(sets)} sets", flush=True)
    run([(fetch_set, k, q) for k, q in sets.items()], "sets")
    run([(fetch_work, w) for w in todo], "works")


if __name__ == "__main__":
    main()
