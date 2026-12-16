#!/usr/bin/env python3
"""Resumable, read-only import of public Noor Quran API content into Mansour.

Each verse/category is stored separately with its original response provenance.
An incomplete or failed page is never marked complete. No authentication, account
operation, CAPTCHA handling, or mutation is performed.
"""
from __future__ import annotations

import argparse
import importlib.util
import json
import os
from pathlib import Path
import time

ROOT = Path(__file__).resolve().parents[1]
TOOL = ROOT / "tools" / "noor" / "scripts" / "noor.py"
OUT = ROOT / "build" / "raw-corpus"
KINDS = {
    "translations": "quran-translations",
    "commentaries": "quran-commentaries",
    "hadith": "quran-hadith",
    "related": "quran-related",
    "words": "quran-words",
    "topics": "quran-topics",
    "names": "quran-names",
}


def noor_tool():
    spec = importlib.util.spec_from_file_location("mansour_noor_tool", TOOL)
    module = importlib.util.module_from_spec(spec)
    assert spec.loader
    spec.loader.exec_module(module)
    return module


def write_json(path: Path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(path.suffix + ".tmp")
    temp.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    os.replace(temp, path)


def read_json(path: Path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except FileNotFoundError:
        return None


def import_surah_index(tool):
    path = OUT / "surahs.json"
    if read_json(path):
        return
    result = tool.request(tool.PRESETS["quran-surahs"], timeout=30)
    response = result.get("response") or {}
    items = response.get("Data") if isinstance(response, dict) else None
    if not result.get("ok") or not isinstance(items, list) or len(items) != 114:
        print(json.dumps({"surahIndex": "unavailable", "issues": result.get("issues", [])}), flush=True)
        return
    write_json(path, {"format": "mansour-noor-surahs-v1", "complete": True,
        "retrievedAt": result["retrieved_at"], "url": result["request"]["url"],
        "sha256": result["sha256"], "items": items})
    print(json.dumps({"surahIndex": 114}), flush=True)


def fetch_category(tool, surah: int, verse: int, kind: str, page_size: int, max_pages: int):
    preset = KINDS[kind]
    rows, pages, facets = [], [], []
    expected = None
    error = None
    for page in range(1, max_pages + 1):
        request = json.loads(json.dumps(tool.PRESETS[preset]))
        request["params"].update(surahId=surah, ayahNumber=verse, pageNumber=page, pageSize=page_size)
        result = tool.request(request, timeout=30)
        response = result.get("response") or {}
        payload = response.get("Data") if isinstance(response, dict) else None
        if kind == "words" and result.get("ok") and isinstance(payload, dict):
            groups = payload.get("DataList")
            if isinstance(groups, list):
                for group in groups:
                    for section in group.get("List", []):
                        for item in section.get("DataList", []):
                            if isinstance(item, dict):
                                rows.append({**item, "WordTitle": group.get("Title", ""),
                                    "WordRoots": group.get("Roots", []),
                                    "BookTitle": item.get("BookTitle") or section.get("DataType", "")})
                pages.append({"url": result["request"]["url"], "sha256": result["sha256"],
                              "retrievedAt": result["retrieved_at"], "count": len(rows)})
                return {"kind": kind, "source": preset, "complete": False,
                    "unverified": True, "expected": None, "received": len(rows),
                    "pages": pages, "facets": payload.get("FacetList", []),
                    "items": rows, "error": {"issues": ["API omitted a total result count"]}}
        page_rows = payload.get("ResultSet1") if isinstance(payload, dict) else None
        if not result.get("ok") or not isinstance(page_rows, list):
            error = {"page": page, "issues": result.get("issues", ["Missing ResultSet1"]),
                     "httpStatus": result.get("http_status")}
            break
        if page == 1:
            facets = payload.get("ResultSet2") if isinstance(payload.get("ResultSet2"), list) else []
            expected = page_rows[0].get("ResultCount") if page_rows else 0
            if not isinstance(expected, int) or expected < 0:
                error = {"page": page, "issues": ["Invalid ResultCount"]}
                break
        elif rows and page_rows and all("RowNum" in row for row in rows + page_rows):
            seen = {row["RowNum"] for row in rows}
            if any(row["RowNum"] in seen for row in page_rows):
                error = {"page": page, "issues": ["Repeated page rows"]}
                break
        pages.append({"url": result["request"]["url"], "sha256": result["sha256"],
                      "retrievedAt": result["retrieved_at"], "count": len(page_rows)})
        rows.extend(page_rows)
        if len(rows) >= expected or not page_rows:
            break
        time.sleep(0.2)
    complete = error is None and expected is not None and len(rows) == expected
    if not complete and error is None:
        error = {"issues": ["Incomplete or inconsistent page count compared with ResultCount"]}
    return {"kind": kind, "source": preset, "complete": complete, "expected": expected,
            "received": len(rows), "pages": pages, "facets": facets, "items": rows,
            "error": error}


def refresh_manifest():
    files = sorted(OUT.glob("[0-9]*/[0-9]*.json"))
    coverage = []
    failed_files = 0
    counts = {kind: {"completeVerses": 0, "items": 0} for kind in KINDS}
    for path in files:
        item = read_json(path)
        if not isinstance(item, dict):
            continue
        if not any(section.get("complete") or section.get("received", 0) > 0
                   for section in item.get("categories", {}).values()):
            failed_files += 1
            continue
        completed = []
        for kind, section in item.get("categories", {}).items():
            if kind not in counts:
                continue
            counts[kind]["items"] += section.get("received", 0)
            if section.get("complete"):
                counts[kind]["completeVerses"] += 1
                completed.append(kind)
        coverage.append({"surah": item["surah"], "verse": item["verse"],
                         "completeKinds": completed})
    full = len(coverage) == 6236 and all(all(kind in item["completeKinds"] for kind in KINDS)
                                        for item in coverage)
    write_json(OUT / "manifest.json", {"format": "mansour-noor-corpus-v1",
        "fullCorpus": full, "source": "Public read-only Noor Quran APIs",
        "coverage": coverage, "failedVerseFiles": failed_files, "counts": counts})
    return len(coverage)


def load_verse(path, surah, verse):
    value = read_json(path)
    if value is None:
        if path.exists():
            raise ValueError(f"Existing null document is not a missing file: {path}")
        return {"format": "mansour-noor-verse-v1", "surah": surah,
                "verse": verse, "categories": {}}
    if (not isinstance(value, dict) or value.get("format") != "mansour-noor-verse-v1"
            or value.get("surah") != surah or value.get("verse") != verse
            or not isinstance(value.get("categories"), dict)):
        raise ValueError(f"Invalid existing verse; preserved without overwrite: {path}")
    for kind, part in value["categories"].items():
        if (kind not in KINDS or not isinstance(part, dict)
                or not isinstance(part.get("items"), list)
                or part.get("received") != len(part["items"])):
            raise ValueError(f"Invalid existing category; preserved: {path} {kind}")
    return value


def pending_kinds(document, kinds):
    return [kind for kind in kinds if not (
        document["categories"].get(kind, {}).get("complete") or
        document["categories"].get(kind, {}).get("unverified"))]


def keep_existing_section(previous, incoming):
    # Never discard previously retrieved text after a failed/partial refresh.
    if not previous:
        return False
    if previous.get("complete") or (previous.get("received", 0) > 0 and not incoming.get("complete")):
        return True
    # A complete response must still contain every exact original record.
    fingerprints = {json.dumps(row, sort_keys=True, ensure_ascii=False) for row in incoming.get("items", [])}
    return any(json.dumps(row, sort_keys=True, ensure_ascii=False) not in fingerprints
               for row in previous.get("items", []))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--all", action="store_true", help="Resume across all 6236 canonical verses")
    parser.add_argument("--surah", type=int, help="One surah, or use --all")
    parser.add_argument("--verse-start", type=int, default=1)
    parser.add_argument("--verse-end", type=int)
    parser.add_argument("--max-verses", type=int, default=0, help="Stop after this many newly attempted verses")
    parser.add_argument("--kinds", nargs="+", choices=KINDS, default=['translations','commentaries','words'])
    parser.add_argument("--page-size", type=int, default=100)
    parser.add_argument("--max-pages", type=int, default=100)
    parser.add_argument("--dry-run", action="store_true", help="Inspect missing coverage without network or file writes")
    args = parser.parse_args()
    if args.all == (args.surah is not None):
        parser.error("Choose exactly one of --all or --surah")
    if not 1 <= args.page_size <= 200 or not 1 <= args.max_pages <= 100:
        parser.error("Invalid pagination limit")
    counts = {s["id"]: s["ayah_count"] for s in
              json.loads((ROOT / "dist" / "content.json").read_text(encoding="utf-8"))["surahs"]}
    if args.surah is not None and (args.surah not in counts or
        not 1 <= args.verse_start <= (args.verse_end or counts[args.surah]) <= counts[args.surah]):
        parser.error("Invalid surah/verse range")
    if args.max_verses < 0:
        parser.error("Invalid max-verses")
    targets = ((surah, verse) for surah in (counts if args.all else [args.surah])
               for verse in range(1 if args.all else args.verse_start,
                                  counts[surah] + 1 if args.all else (args.verse_end or counts[surah]) + 1))
    if args.dry_run:
        summary = {"dryRun": True, "examinedVerses": 0, "plannedVerses": 0,
                   "pendingCategories": 0, "unverifiedCategories": 0,
                   "networkRequests": 0, "fileWrites": 0}
        for surah, verse in targets:
            document = load_verse(OUT / str(surah) / f"{verse}.json", surah, verse)
            pending = pending_kinds(document, args.kinds)
            if pending and args.max_verses and summary["plannedVerses"] >= args.max_verses:
                break
            summary["examinedVerses"] += 1
            summary["plannedVerses"] += bool(pending)
            summary["pendingCategories"] += len(pending)
            summary["unverifiedCategories"] += sum(bool(document["categories"].get(k, {}).get("unverified")) for k in args.kinds)
        print(json.dumps(summary))
        return
    tool = noor_tool()
    import_surah_index(tool)
    attempted = 0
    try:
        for surah, verse in targets:
            path = OUT / str(surah) / f"{verse}.json"
            document = load_verse(path, surah, verse)
            remaining = pending_kinds(document, args.kinds)
            if not remaining:
                continue
            if args.max_verses and attempted >= args.max_verses:
                break
            attempted += 1
            for kind in remaining:
                section = fetch_category(tool, surah, verse, kind, args.page_size, args.max_pages)
                if keep_existing_section(document["categories"].get(kind), section):
                    # Reject separately; never expose failed replacement as published coverage.
                    write_json(OUT / "rejected" / str(surah) / str(verse) / f"{kind}-{time.time_ns()}.json", section)
                    print(json.dumps({"surah": surah, "verse": verse, "kind": kind,
                                      "preservedExisting": True}), flush=True)
                else:
                    document["categories"][kind] = section
                    write_json(path, document)
                print(json.dumps({"surah": surah, "verse": verse, "kind": kind,
                                  "complete": section["complete"], "received": section["received"],
                                  "expected": section["expected"], "error": section["error"]},
                                 ensure_ascii=False), flush=True)
                if (section["error"] and not section.get("unverified") and
                        not section["complete"]):
                    raise SystemExit(f"Transport unavailable at {surah}:{verse} {kind}; resume later")
                time.sleep(0.2)
    finally:
        print(json.dumps({"verseFiles": refresh_manifest()}, ensure_ascii=False))


if __name__ == "__main__":
    main()
