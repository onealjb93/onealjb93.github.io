#!/usr/bin/env python3
"""Build recipes-count.json from the Cooking page's deck itself.

Why this exists (2026-12-09): the Synthesis homepage card printed
"104 recipes with nutrition scorecards and tips" as static HTML.
The number was true the day it was written and would have silently
become false the day recipe 105 landed — nothing updated it. The
class-sweep audit named it as a latent counts-not-computed-live gap;
Johnny approved the repair the same evening.

The deck's source of truth is recipes.html itself: one
<div class="recipe-content" id="..."> per recipe in the deck
(104 today — the 103 names in the nutrition combiner's list plus
stuffingRecipe, which carries a card but no combiner entry; the
nutrition-data key set is NOT the deck — it splits ice cream into
two variant keys and omits stuffing).

This script counts those cards and writes the count to
recipes-count.json, a ~20-byte same-origin file the homepage reads
live (the footer subscriber count is the pattern: live fetch, the
printed number is the last-true fallback). The count is derived,
never hand-written: landings that change the deck run this script
in the same commit, and .github/workflows/recipe-count.yml
recomputes it on any push that touches recipes.html, so a deck
change that ever lands without it heals on the next push.

Usage:
    python3 build_recipe_count.py           # write recipes-count.json
    python3 build_recipe_count.py --check   # exit 1 if the file is stale
"""

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DECK = ROOT / "recipes.html"
OUT = ROOT / "recipes-count.json"

CARD = re.compile(r'<div class="recipe-content" id="([^"]+)"')


def deck_count() -> int:
    ids = CARD.findall(DECK.read_text(encoding="utf-8"))
    if len(ids) != len(set(ids)):
        raise SystemExit("duplicate recipe-content ids in recipes.html — deck is malformed")
    if not ids:
        raise SystemExit("no recipe-content cards found in recipes.html — deck is malformed")
    return len(ids)


def main() -> int:
    count = deck_count()
    payload = {"count": count}
    if "--check" in sys.argv:
        try:
            current = json.loads(OUT.read_text(encoding="utf-8"))
        except Exception:
            current = None
        if current != payload:
            print(f"recipes-count.json is stale: file={current} deck={payload}", file=sys.stderr)
            return 1
        print(f"recipes-count.json is current: {count} recipes")
        return 0
    OUT.write_text(json.dumps(payload) + "\n", encoding="utf-8")
    print(f"recipes-count.json written: {count} recipes")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
