#!/usr/bin/env python3
"""The cello section's work details (docs/cello-plan.md, phase 8): movements, year of composition, dedication, first
performance, first publication, average length and other titles, as the violin and chamber sections have them
(scripts/fetch_imslp_details.py, parse_imslp_details.py, details_merge.py), for the works the cello section owns.

  fetch   the IMSLP "work info" block of every cello work's imslpPage, into the shared cache the violin pipeline uses
          (data/cache/imslp-work/<sha1 of the page title>.json); only pages not cached yet, 20 a request, every request
          through scripts/chamber/fetch_throttled.py. Resumable: a page once written is not asked again.
  parse   the blocks → data/cello/details/imslp.json, with the violin parser's rules (scripts/parse_imslp_details.py)
  merge   IMSLP, then research (data/cello/details/research/done/*.json, brief data/details/research/BRIEF.md, notes
          data/cello/details/research/NOTES.md), then data/cello/details/overrides.json →
          data/cello/details/works.json (server: piece pages, advisor) and public/data/cello-details.json (client: the sheet)
  export  what the well-known repertoire works (not studies or technique) still need after IMSLP, for research:
          data/cello/details/research/to-research/cNNN.json (skips ids already exported or done)

    python3 scripts/cello/details.py [fetch|parse|merge|export]      (no argument: fetch, parse, merge)

Reads data/cello/works.json only (never writes it). Ids are the cello range (200001 up), so they never meet the violin
and chamber details in data/details/.
"""
import copy
import hashlib
import json
import re
import sys
import urllib.parse
from pathlib import Path

HERE = Path(__file__).resolve()
ROOT = HERE.parents[2]
sys.path.insert(0, str(HERE.parents[1]))
sys.path.insert(0, str(HERE.parents[1] / "chamber"))
import parse_imslp_details as P  # noqa: E402  the violin parser's rules: fields, movements, prose, clean, year, minutes
from fetch_throttled import fetch as throttled  # noqa: E402

CACHE = ROOT / "data/cache/imslp-work"
DIR = ROOT / "data/cello/details"
RESEARCH = DIR / "research"
BATCH = 20
FIELDS = ("movements", "kind", "composed", "dedication", "firstPerformance", "published", "otherTitles")
NOT_REPERTOIRE = {"etude", "technique"}


def work_info(text):
    """the raw lines between WORK INFO and COMMENTS (scripts/fetch_imslp_details.py's rule)"""
    start, end = text.find("*****WORK INFO*****"), text.find("*****COMMENTS*****")
    return text[start + 19 : end] if start >= 0 and end > start else ""


def key(title):
    return hashlib.sha1(title.encode()).hexdigest()


def works():
    return json.loads((ROOT / "data/cello/works.json").read_text())


def fetch():
    titles = {w["imslpPage"] for w in works() if w.get("imslpPage")}
    CACHE.mkdir(parents=True, exist_ok=True)
    todo = sorted(t for t in titles if not (CACHE / f"{key(t)}.json").exists())
    print(f"{len(titles)} IMSLP pages, {len(todo)} to fetch", flush=True)
    missing = 0
    for i in range(0, len(todo), BATCH):
        batch = todo[i : i + BATCH]
        url = "https://imslp.org/api.php?" + urllib.parse.urlencode(
            {"action": "query", "titles": "|".join(batch), "prop": "revisions", "rvprop": "content", "redirects": 1, "format": "json"})
        q = json.loads(throttled(url)).get("query", {})
        # the API answers under the normalised, redirected title: map it back to the title asked for
        back = {t: t for t in batch}
        for n in q.get("normalized", []):
            back[n["to"]] = back.get(n["from"], n["from"])
        for r in q.get("redirects", []):
            back[r["to"]] = back.get(r["from"], r["from"])
        seen = set()
        for p in q.get("pages", {}).values():
            asked = back.get(p["title"], p["title"])
            seen.add(asked)
            info = work_info(p["revisions"][0]["*"]) if "revisions" in p else ""
            missing += not info
            (CACHE / f"{key(asked)}.json").write_text(json.dumps({"title": asked, "page": p["title"], "info": info}, ensure_ascii=False))
        for t in batch:
            if t not in seen:  # no page came back: recorded, so it is not asked again
                missing += 1
                (CACHE / f"{key(t)}.json").write_text(json.dumps({"title": t, "page": None, "info": ""}))
        print(f"{min(i + BATCH, len(todo))}/{len(todo)} ({missing} without a work-info block)", flush=True)


# Three faults of the shared parser, fixed here only (so the violin and chamber details stay as they are; the owner decides
# whether to carry the fix over): a metronome mark ({{quarter|116}}) leaves "()" in a movement name; {{LinkDed|First|Last|
# 1855|1920}} reads the birth year as the name; and an unknown field after a value ("|SearchKey-scores=…") runs into it.
LINK_YEARS = re.compile(r"\{\{(Link(?:Ded|Name)\|[^|{}]*\|[^|{}]*)(?:\|\d{3,4}(?:\|\d{3,4})?)\}\}", re.I)


def tidy_info(info):
    info = LINK_YEARS.sub(r"{{\1}}", info)
    return re.sub(r"(?m)^\|[A-Za-z]+-[A-Za-z-]+=.*$", "", info)


def tidy_moves(names):
    """names without the empty brackets a metronome mark leaves; None when an item is left without a name"""
    out = []
    for n in names:
        n = re.sub(r"\s*\((?:\s*[.,]?\s*|[a-gA-G][#b]?\.\s*)\)", "", n)
        n = re.sub(r"\(\.\s*\(([^()]*)\)\)", r"(\1)", n)  # "(. (in D minor.))", the mark gone
        n = re.sub(r"\s+", " ", n).strip(" -–")
        if not re.search(r"[A-Za-zÀ-ž]", n):
            return None
        out.append(n)
    return out


def is_collection(w):
    """the cello entry is itself a set of pieces ("12 Caprices", "Six Suites"), not one work of a set"""
    return not w.get("set") and bool(re.match(r"(\d+|[IVX]+|Six|Twelve|Three|Four|Two)\b", w["title"]))


def parse():
    by_page = {}
    for w in works():
        if w.get("imslpPage"):
            by_page.setdefault(w["imslpPage"], []).append(w)
    out = {}
    stats = dict.fromkeys(("pages", "movements", "count only", "dedication", "first performance", "composed", "published", "minutes", "other titles"), 0)
    for title, ws in by_page.items():
        f = CACHE / f"{key(title)}.json"
        if not f.exists():
            continue
        rec = json.loads(f.read_text())
        if not rec["info"]:
            continue
        stats["pages"] += 1
        fl = P.fields(tidy_info(rec["info"]))
        d = {"page": rec["page"]}
        names, kind, count = P.movements(fl.get("Number of Movements/Sections", ""))
        names = tidy_moves(names) if names else None
        if names:
            d["movements"] = names
            stats["movements"] += 1
        elif count:
            stats["count only"] += 1
        if kind:
            d["kind"] = kind
        if count:
            d["count"] = count
        if ded := P.prose(re.sub(r"(?m)^\s*#\s*", "; ", fl.get("Dedication", ""))):
            d["dedication"] = ded
        perf = re.sub(r"\b(1[5-9]\d\d)-(\d\d?)-(\d\d?)\b", lambda m: f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}", fl.get("First Performance", ""))
        if perf := P.prose(perf):
            d["firstPerformance"] = perf
        if comp := P.prose(fl.get("Year/Date of Composition", "")):
            d["composed"] = comp
        if pub := P.year(fl.get("Year of First Publication", "")):
            d["published"] = pub
        if mins := P.minutes(fl.get("Average Duration", "")):
            d["minutes"] = mins
        others = [P.clean(x) for x in re.split(r"<br\s*/?>|;|\n", fl.get("Alternative Title", "") + "\n" + fl.get("Name Translations", "") + "\n" + fl.get("Name Aliases", ""), flags=re.I)]
        for k, label in (("dedication", "dedication"), ("firstPerformance", "first performance"), ("composed", "composed"), ("published", "published"), ("minutes", "minutes")):
            stats[label] += k in d
        stats["other titles"] += any(others)
        # a page about a set lists its works, not movements: those belong to an entry only when the entry is the whole set
        page_is_set = bool(kind) and not re.match(r"(movement|section|part|tempo|variation)", kind)
        for w in ws:
            whole = not page_is_set or is_collection(w)
            entry = {k: v for k, v in d.items() if whole or k not in ("movements", "kind", "count", "minutes")}
            own = [o for o in others if o and o.lower() != w["title"].lower()] if whole else []
            if own:
                entry["otherTitles"] = sorted(set(own))
            if not whole:
                entry["fromSet"] = True
            out[str(w["id"])] = entry
    DIR.mkdir(parents=True, exist_ok=True)
    (DIR / "imslp.json").write_text(json.dumps(dict(sorted(out.items(), key=lambda kv: int(kv[0]))), ensure_ascii=False, indent=1) + "\n")
    print(f"{len(out)} works from {stats['pages']} IMSLP pages: " + ", ".join(f"{k} {v}" for k, v in stats.items() if k != "pages"))


def merge():
    """scripts/details_merge.py's rules: IMSLP wins, research fills the gaps (only with a source), overrides last"""
    imslp = json.loads((DIR / "imslp.json").read_text()) if (DIR / "imslp.json").exists() else {}
    research = {}
    for f in sorted((RESEARCH / "done").glob("*.json")):
        research.update(json.loads(f.read_text()))
    out, counts = {}, {"imslp": 0, "research": 0}
    for pid in sorted(set(imslp) | set(research), key=int):
        i, r = copy.deepcopy(imslp.get(pid, {})), research.get(pid, {})
        d, src = {}, {}
        for x in (i, r):
            if x.get("otherTitles"):
                x["otherTitles"] = [t for t in x["otherTitles"] if len(t) <= 70]
        for k in FIELDS:
            if k == "kind":
                continue
            if i.get(k):
                d[k], src[k] = i[k], "imslp"
                if k == "movements" and i.get("kind"):
                    d["kind"] = i["kind"]
            elif r.get(k) and r.get("sources"):
                d[k], src[k] = r[k], "research"
                if k == "movements":
                    d["kind"] = r.get("kind") or "movements"
        if "movements" not in d and r.get("kind") == "single" and r.get("sources"):
            d["kind"], src["kind"] = "single", "research"
        if not d:
            continue
        for k, v in d.items():
            if isinstance(v, str):
                d[k] = v.replace("**", "")  # IMSLP's footnote marks ("Concerts-Colonne**")
        d["source"] = src
        if "research" in src.values():
            # the cello answers give a source per field ("sourceFor"); the violin format's list stays the fallback
            per = {k: r["sourceFor"][k] for k, s in src.items() if s == "research" and k in r.get("sourceFor", {})}
            d["researchSources"] = per or r.get("sources", [])[:4]
        if i.get("page"):
            d["imslpPage"] = i["page"]
        out[pid] = d
        for s in set(src.values()):
            counts[s] += 1
    overrides = json.loads((DIR / "overrides.json").read_text()) if (DIR / "overrides.json").exists() else {}
    for pid, entry in overrides.items():
        d = copy.deepcopy(out.get(pid, {}))
        src = d.setdefault("source", {})
        for field, value in entry["fields"].items():
            if field not in FIELDS:
                raise ValueError(f"Unknown detail override field: {pid}.{field}")
            if not entry.get("sources", {}).get(field):
                raise ValueError(f"Unsourced detail override: {pid}.{field}")
            if value is None:
                d.pop(field, None)
                src.pop(field, None)
            else:
                d[field], src[field] = value, "override"
        d["overrideSources"] = entry["sources"]
        out[pid] = d
    (DIR / "works.json").write_text(json.dumps(out, ensure_ascii=False, indent=1) + "\n")
    client = {pid: {k: v for k, v in d.items() if k in FIELDS} for pid, d in out.items()}
    (ROOT / "public/data/cello-details.json").write_text(json.dumps(client, ensure_ascii=False, separators=(",", ":")))
    has = lambda k: sum(1 for d in out.values() if d.get(k))  # noqa: E731
    print(f"{len(out)} cello works with details ({counts['imslp']} from IMSLP, {counts['research']} with researched fields); "
          f"movements {has('movements')}, composed {has('composed')}, dedication {has('dedication')}, first performance {has('firstPerformance')}, "
          f"published {has('published')}, other titles {has('otherTitles')}")


def export():
    """the violin research step's needs (scripts/details_prep.py) for the well-known repertoire works, best-known first"""
    imslp = json.loads((DIR / "imslp.json").read_text())
    todo, done = RESEARCH / "to-research", RESEARCH / "done"
    todo.mkdir(parents=True, exist_ok=True)
    done.mkdir(parents=True, exist_ok=True)
    taken = set()
    for f in [*todo.glob("*.json"), *done.glob("*.json")]:
        d = json.loads(f.read_text())
        taken |= {str(x["id"]) for x in d} if isinstance(d, list) else set(d)
    items = []
    for w in works():
        if w.get("popularity") != "well-known" or w["type"] in NOT_REPERTOIRE or str(w["id"]) in taken:
            continue
        i = imslp.get(str(w["id"]), {})
        needs = []
        if not i.get("movements") and w["type"] in ("concerto", "sonata", "suite", "solo", "duet", "concertpiece") or (is_collection(w) and not i.get("movements")):
            needs.append("movements")
        if not i.get("composed"):
            needs.append("composed")
        if not i.get("otherTitles") and not w.get("aka"):
            needs.append("otherTitles")
        if needs:
            it = {"id": w["id"], "composer": w["composer"], "title": w["title"], "scoring": ", ".join(w["instruments"]), "form": w["type"], "needs": needs}
            if w.get("aka"):
                it["aka"] = w["aka"]
            if w.get("year"):
                it["year"] = w["year"]
            items.append(it)
    n = len(list(todo.glob("c*.json")))
    for k in range(0, len(items), 40):
        n += 1
        (todo / f"c{n:03d}.json").write_text(json.dumps(items[k : k + 40], ensure_ascii=False, indent=1) + "\n")
    print(f"{len(items)} well-known works to research, in {(len(items) + 39) // 40} chunks")


if __name__ == "__main__":
    steps = {"fetch": fetch, "parse": parse, "merge": merge, "export": export}
    for s in sys.argv[1:] or ["fetch", "parse", "merge"]:
        steps[s]()
