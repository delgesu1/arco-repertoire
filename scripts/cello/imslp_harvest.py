#!/usr/bin/env python3
"""Cello census, step 1 (docs/cello-plan.md, phases 1 and 3): harvest IMSLP by scoring category.

Lists every page in the cello scoring categories below, originals and arrangements ("(arr)") kept apart, and keeps the
full facts of every page (work info, files, the arrangement headings with their arrangers, categories).

Reuses  scripts/expand/imslp_harvest_all.py            members(), fetch(): the page parser of the earlier harvests
        scripts/chamber/fetch_throttled.py             every request goes through the shared host clock and cache
        data/cache/imslp-chamber/signals/*.json        whole-site floor signals (commercial recordings, first editions …)
Writes  data/cache/cello-imslp/members/<cat>.json      [[title, pageid], …] per category
        data/cache/cello-imslp/pages.jsonl             {title, pageid, info, nfiles, arrs, cats}: one row per page
        data/cello/census/harvest.json                 the categories with their sizes and the totals (kept in git)

  python3 scripts/cello/imslp_harvest.py [members|pages|summary]     (no argument: all three in order)

Resumable: members files are kept and titles already in pages.jsonl are skipped. `touch data/cello/PAUSE` stops it
between requests.
"""
import datetime as dt
import json
import sys
import urllib.parse
from pathlib import Path

HERE = Path(__file__).resolve()
sys.path.insert(0, str(HERE.parents[1] / "expand"))
sys.path.insert(0, str(HERE.parents[1] / "chamber"))
import imslp_harvest_all as base  # noqa: E402
from fetch_throttled import fetch as throttled  # noqa: E402

ROOT = base.ROOT
CACHE = ROOT / "data/cache/cello-imslp"
OUT = ROOT / "data/cello/census"
PAUSE = ROOT / "data/cello/PAUSE"


def call(params):
    """the earlier harvest's API call, through the shared clock and cache"""
    url = "https://imslp.org/api.php?" + urllib.parse.urlencode({**params, "format": "json"})
    d = json.loads(throttled(url))
    if d.get("error"):
        raise RuntimeError(f"IMSLP API error: {d['error']}")
    return d


base.call = call  # members() and fetch() in the earlier harvest now use it

# group → the scoring categories (without "For "); every one is also harvested with " (arr)"
GROUPS = {
    "solo": ["cello", "violoncello piccolo", "bass instrument"],
    "piano": ["cello, piano", "bass instrument, piano", "cello, keyboard"],
    "orchestra": ["cello, orchestra", "cello, strings", "cello, strings, continuo", "cello, wind ensemble",
                  "cello, harpsichord, strings", "cello, piano, orchestra", "cello, organ, orchestra"],
    "continuo": ["cello, continuo", "cello and continuo", "bass instrument, continuo", "cello, harpsichord",
                 "cello, harpsichord, continuo"],
    "organ-harp-guitar": ["cello, organ", "cello, harmonium", "cello, harp", "harp, cello", "cello, guitar",
                          "guitar, cello", "cello and guitar", "cello and harp"],
    "two-cellos": ["2 cellos", "2 cellos, piano", "2 cellos, continuo", "2 cellos, orchestra", "2 cellos, strings",
                   "2 cellos, strings, continuo", "cello duo"],
    "string-duo": ["violin, cello", "viola, cello", "cello, double bass", "cello, bass instrument",
                   "cello and double bass"],
    "several-soloists": ["violin, cello, orchestra", "violin, cello, strings", "violin, cello, strings, continuo",
                         "violin, viola, cello, orchestra", "2 violins, cello, orchestra",
                         "violin, cello, piano, orchestra", "cello, double bass, orchestra"],
}
CATEGORIES = [{"group": g, "name": "For " + n + suffix, "arr": bool(suffix)}
              for g, names in GROUPS.items() for n in names for suffix in ("", " (arr)")]


def member_file(cat):
    return CACHE / "members" / f"{base.slug(cat)}.json"


def jsonl(path):
    return [json.loads(line) for line in path.read_text().splitlines() if line.strip()] if path.exists() else []


def step_members():
    (CACHE / "members").mkdir(parents=True, exist_ok=True)
    for c in CATEGORIES:
        f = member_file(c["name"])
        if f.exists():
            continue
        if PAUSE.exists():
            print("paused", flush=True)
            return
        mem = base.members("Category:" + c["name"])
        f.write_text(json.dumps(mem, ensure_ascii=False))
        print(f"{c['name']}: {len(mem)} pages", flush=True)


def all_members():
    out = {}
    for c in CATEGORIES:
        f = member_file(c["name"])
        if f.exists():
            for t, pid in json.loads(f.read_text()):
                out.setdefault(t, pid)
    return out


def step_pages():
    have = {r["title"] for r in jsonl(CACHE / "pages.jsonl")}
    todo = sorted((t, pid) for t, pid in all_members().items() if t not in have)
    print(f"pages: {len(have)} kept, {len(todo)} to fetch", flush=True)
    with open(CACHE / "pages.jsonl", "a") as out:
        for i in range(0, len(todo), 20):
            if PAUSE.exists():
                print("paused", flush=True)
                return
            for r in base.fetch(todo[i:i + 20]):
                out.write(json.dumps(r, ensure_ascii=False) + "\n")
            out.flush()
            if (i // 20) % 25 == 0:
                print(f"  pages {i + 20}/{len(todo)}", flush=True)


def step_summary():
    OUT.mkdir(parents=True, exist_ok=True)
    rows = {r["title"] for r in jsonl(CACHE / "pages.jsonl")}
    cats, seen = [], {}
    for c in CATEGORIES:
        f = member_file(c["name"])
        mem = json.loads(f.read_text()) if f.exists() else None
        if mem:
            for t, _ in mem:
                seen.setdefault(t, set()).add("arr" if c["arr"] else "original")
        if mem is None or mem:
            cats.append({**c, "pages": None if mem is None else len(mem)})
    both = sum(1 for v in seen.values() if len(v) == 2)
    report = {
        "generated": dt.date.today().isoformat(),
        "note": "IMSLP category memberships; a page can sit in several categories. Empty categories are left out.",
        "uniquePages": len(seen),
        "originalOnly": sum(1 for v in seen.values() if v == {"original"}),
        "arrOnly": sum(1 for v in seen.values() if v == {"arr"}),
        "both": both,
        "pagesFetched": len(rows & set(seen)),
        "categories": cats,
    }
    (OUT / "harvest.json").write_text(json.dumps(report, ensure_ascii=False, indent=1) + "\n")
    print(json.dumps({k: v for k, v in report.items() if k != "categories"}), flush=True)


def main():
    CACHE.mkdir(parents=True, exist_ok=True)
    steps = {"members": step_members, "pages": step_pages, "summary": step_summary}
    for s in [a for a in sys.argv[1:] if a in steps] or list(steps):
        steps[s]()
    print("done", flush=True)


if __name__ == "__main__":
    main()
