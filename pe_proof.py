"""In-Actions proof of the WIRED sector P/E path: imports the
repo's real fetch_chart_data.py from main and calls the exact
function build_sector_rotation calls, printing the result. The
full pipeline currently stops earlier (the weekly file's shrink
guard, a pipeline-repair matter), so this proves the P/E leg in
the real environment until publication rides the repair."""
import importlib.util
import json

spec = importlib.util.spec_from_file_location(
    "fetch_chart_data", "fetch_chart_data.py")
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)

pe, pe_asof, source = m.fetch_sector_pe(m.SECTOR_ROTATION_FUNDS)
print("WIRED fetch_sector_pe -> source=%s pe_asof=%s count=%d"
      % (source, pe_asof, len(pe)))
print("PE = %s" % json.dumps(pe, sort_keys=True))
assert len(pe) == len(m.SECTOR_ROTATION_FUNDS), "not all funds priced"
print("PROOF OK: all %d funds priced by the wired route"
      % len(pe))
