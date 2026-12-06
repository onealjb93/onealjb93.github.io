#!/usr/bin/env python3
"""Per-symbol split of the daily chart file (added 2026-12-06).

finance-chart-daily.json carries every covered instrument's daily
series in one ~54 MB document. The Finance page only ever draws one
instrument at a time, so the chart's non-SPX series ride on a single
54 MB download — the load path that failed on a phone on 2026-12-05
(a cache-write hiccup or a dropped download ended every non-SPX
series for the visit; see the finance-data-fallback report).

This module derives a per-symbol split from the SAME daily document
the builder already produces — it fetches nothing and computes
nothing new:

  daily/<KEY>.json                  one file per covered instrument
  finance-chart-daily-manifest.json the index of the split

Each per-symbol file is an envelope in the fine-rung files' shape
(schema / key / symbol / name / through), carrying the instrument's
monolith entry VERBATIM under "series", so the split can be proven
equal to the monolith entry-for-entry. The manifest records, per
symbol: the file path, the series' own through date (its last bar),
its bar count, its byte size, and the sha256 of the file's bytes —
so a reader can fetch one small file and verify it before use, and
verify_market_data.py can prove the whole split equals the monolith
before anything commits (a failed proof publishes NEITHER file set:
the workflow's commit step never runs).

The monolith is unchanged and remains the chart's data source until
the page's loader adopts the split; the two publish side by side.
Only the monolith's "series" map is split — its other top-level
blocks (nasdaq100, congress, sectors, and on some nights held /
filled) are page-level context, not per-symbol data, and stay in
the monolith alone.

Output is deterministic: the same daily document always produces
byte-identical split files and manifest (no timestamps of our own —
the dates carried are the data's own last_updated / through), so a
checksum recorded in the manifest can be re-derived by anyone.

Run standalone (`python3 split_daily.py [--dir DIR]`) to (re)build
the split from the finance-chart-daily.json on disk; the daily
builder calls build_split_files() in-process on the document it has
just written.
"""

import hashlib
import json
import os
import sys

SCHEMA = "finance-daily/v1"
MANIFEST_SCHEMA = "finance-daily-manifest/v1"
MONOLITH_FILE = "finance-chart-daily.json"
MANIFEST_FILE = "finance-chart-daily-manifest.json"
DAILY_DIR = "daily"


def _dump(obj):
    return json.dumps(obj, separators=(",", ":")).encode("utf-8")


def envelope_for(key, entry, doc):
    """The per-symbol file's document: identity on the outside (so a
    reader can prove the file belongs to the instrument it asked
    for before trusting a single bar), the monolith entry verbatim
    under "series"."""
    bars = entry.get("bars") or []
    return {
        "schema": SCHEMA,
        "key": key,
        "symbol": entry.get("symbol"),
        "name": entry.get("name"),
        "through": bars[-1][0] if bars else None,
        "last_updated": doc.get("last_updated"),
        "source": doc.get("source"),
        "series": entry,
    }


def build_split_files(doc, out_dir, log=print):
    """Write daily/<KEY>.json + the manifest for the daily document
    `doc` into `out_dir`. Returns the manifest dict. Files are
    written via tmp+replace; the manifest is written LAST, so a
    manifest on disk always describes a fully written split. Stale
    per-symbol files (instruments no longer covered) are removed,
    so the directory never carries a series the monolith dropped."""
    series = doc.get("series")
    if not isinstance(series, dict) or not series:
        raise ValueError("daily document carries no series map")
    daily_dir = os.path.join(out_dir, DAILY_DIR)
    os.makedirs(daily_dir, exist_ok=True)

    symbols = {}
    total_bytes = 0
    for key in sorted(series):
        entry = series[key]
        payload = _dump(envelope_for(key, entry, doc))
        rel = "%s/%s.json" % (DAILY_DIR, key)
        tmp_path = os.path.join(daily_dir, key + ".json.tmp")
        with open(tmp_path, "wb") as fh:
            fh.write(payload)
        os.replace(tmp_path, os.path.join(daily_dir, key + ".json"))
        bars = entry.get("bars") or []
        symbols[key] = {
            "path": rel,
            "symbol": entry.get("symbol"),
            "name": entry.get("name"),
            "through": bars[-1][0] if bars else None,
            "bars": len(bars),
            "bytes": len(payload),
            "sha256": hashlib.sha256(payload).hexdigest(),
        }
        total_bytes += len(payload)

    for name in os.listdir(daily_dir):
        if name.endswith(".json") and name[:-5] not in series:
            os.remove(os.path.join(daily_dir, name))
            log("split: removed stale %s/%s (no longer covered)"
                % (DAILY_DIR, name))

    manifest = {
        "schema": MANIFEST_SCHEMA,
        "generated_from": MONOLITH_FILE,
        "last_updated": doc.get("last_updated"),
        "through": doc.get("through"),
        "source": doc.get("source"),
        "series_count": len(symbols),
        "total_bytes": total_bytes,
        "symbols": symbols,
        "note": "Per-symbol split of finance-chart-daily.json's "
                "series map: daily/<KEY>.json carries that "
                "instrument's monolith entry verbatim under "
                "\"series\", with its identity (key, symbol, name, "
                "through) on the envelope. The monolith's other "
                "top-level blocks (nasdaq100, congress, sectors, "
                "and on some nights held / filled) are page-level "
                "context and are not split.",
    }
    payload = _dump(manifest)
    tmp_path = os.path.join(out_dir, MANIFEST_FILE + ".tmp")
    with open(tmp_path, "wb") as fh:
        fh.write(payload)
    os.replace(tmp_path, os.path.join(out_dir, MANIFEST_FILE))
    log("Wrote %s + %d per-symbol files in %s/ (%d bytes of "
        "series data, manifest %d bytes)."
        % (MANIFEST_FILE, len(symbols), DAILY_DIR, total_bytes,
           len(payload)))
    return manifest


def main(argv=None):
    args = list(sys.argv[1:] if argv is None else argv)
    base_dir = os.getcwd()
    i = 0
    while i < len(args):
        if args[i] == "--dir":
            base_dir = args[i + 1]
            i += 2
        else:
            i += 1
    with open(os.path.join(base_dir, MONOLITH_FILE),
              encoding="utf-8") as fh:
        doc = json.load(fh)
    build_split_files(doc, base_dir)
    return 0


if __name__ == "__main__":
    sys.exit(main())
