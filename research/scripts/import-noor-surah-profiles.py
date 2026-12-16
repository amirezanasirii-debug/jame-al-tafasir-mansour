#!/usr/bin/env python3
"""Import the public Quran surah introductions for offline reading in Mansour."""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import time

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "dist" / "noor-corpus" / "surah-profiles"
TOOL = ROOT / "tools" / "noor" / "scripts" / "noor.py"


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    temp = path.with_suffix(".json.tmp")
    temp.write_text(json.dumps(value, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    os.replace(temp, path)


def read(path):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def refresh():
    ids = [i for i in range(1, 115) if (read(OUT / f"{i}.json") or {}).get("complete")]
    write(OUT / "manifest.json", {"format": "mansour-noor-surah-profiles-v1",
        "completeCount": len(ids), "complete": len(ids) == 114, "completeIds": ids})
    return len(ids)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--start", type=int, default=1)
    args = parser.parse_args()
    if args.limit < 0 or not 1 <= args.start <= 114:
        parser.error("Invalid limit or start")
    spec = importlib.util.spec_from_file_location("mansour_noor", TOOL)
    tool = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(tool)
    tried = 0
    try:
        for surah in range(args.start, 115):
            path = OUT / f"{surah}.json"
            if (read(path) or {}).get("complete"):
                continue
            if args.limit and tried >= args.limit:
                break
            tried += 1
            request = json.loads(json.dumps(tool.PRESETS["quran-about-surah"]))
            request["params"]["id"] = surah
            result = tool.request(request, timeout=30)
            response = result.get("response") or {}
            sections = response.get("Data") if isinstance(response, dict) else None
            complete = bool(result.get("ok") and isinstance(sections, list) and sections and
                            all(isinstance(row, dict) and isinstance(row.get("Text"), str)
                                for row in sections))
            write(path, {"format": "mansour-noor-surah-profile-v1", "surah": surah,
                "complete": complete, "sections": sections if complete else [],
                "url": result["request"]["url"], "sha256": result.get("sha256"),
                "retrievedAt": result["retrieved_at"],
                "issues": [] if complete else result.get("issues", ["Missing sections"])})
            print(json.dumps({"surah": surah, "complete": complete,
                "sections": len(sections) if complete else 0}, ensure_ascii=False), flush=True)
            if not complete and result.get("http_status") is None:
                raise SystemExit("Transport unavailable; resume later")
            time.sleep(0.1)
    finally:
        print(json.dumps({"completeSurahs": refresh()}), flush=True)


if __name__ == "__main__":
    main()
