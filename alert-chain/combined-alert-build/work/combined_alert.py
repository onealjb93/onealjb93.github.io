#!/usr/bin/env python3
"""STAGED CANDIDATE — "The Wire" (2026-12-01). A copy of the combined alert email (Johnny's ruling, 2026-11-30: one
combined email — sections per subscription, one morning send).

The four alert scripts evaluate at their own times and, at their
send step, write their day's verified section to the outbox (see
alert_outbox.py). This combiner runs at 11:00 and 12:45 ET and
turns the outbox into ONE email per subscriber:

  - sections included: those that fired today AND whose tag the
    subscriber carries (tags read from each subscriber's DETAIL
    record — the list endpoint's tags field is empty on this
    account and cannot be trusted);
  - the subject names exactly the sections inside ("Today's
    alerts: Johnny's indicator · Politicians' trades · Dec 1");
    when Bitcoin is the only section, Bitcoin's own subject is
    used verbatim, conventions intact;
  - a subscriber with no fired sections gets no email;
  - sending is per subscriber through Buttondown's finalized-
    email endpoint (POST /subscribers/<id>/emails/<email_id>) —
    never the send-draft review route, whose delivered subject
    carries "[PREVIEW] ". The endpoint refuses drafts (proven
    2026-11-30: 400 email_invalid_status), so each composition
    is first FINALIZED with nobody as its audience: created as a
    draft carrying a filter on a tag id that does not exist, then
    PATCHed to about_to_send (Live-Dangerously header), which
    "sends" it to zero subscribers and leaves it in the finalized
    "sent" state the endpoint accepts. The nobody filter stays on
    the email permanently, so no retry or resend path on
    Buttondown's side can ever broadcast it.

Idempotency is by construction, not care: a per-day ledger
(ledger/<date>.json) records a write-ahead "sending" entry —
with the draft's email id — BEFORE any send call, and "sent"
only on success. A section already claimed in the ledger is
never sent to that subscriber again, by any run. A stuck
"sending" entry blocks a duplicate and is reported in the run
output (a missed send is recoverable; a duplicate cannot be
unsent). A later run the same day sends only sections a
subscriber has not already received, so a section landed by the
second evaluation round (~12:15, for whatever failed or missed
the morning) still reaches its subscribers as a supplement
rather than being dropped.

Modes (config.json, combiner_mode):
  "shadow" — compose every subscriber's email from the real
             outbox and write the compositions to shadow/<date>/;
             ZERO Buttondown writes (reads only). The default,
             and the fail-safe on any config problem.
  "live"   — send, under the ledger, as above.
--preview-wire sends Johnny ONE preview of the day's full
composition (every fired section) via the send-draft review
route, after reading the draft back to prove the one-breath
line and the chart image survived storage (build-time proof;
the delivered subject carries "[PREVIEW] ").
"""
import json
import os
import re
import sys
from datetime import datetime, timezone
from html import escape as _esc
from zoneinfo import ZoneInfo

sys.path.insert(0, "/home/hatch/workspace/custom-connectors/"
                   "custom.buttondown/bin")

import alert_outbox  # noqa: E402
import wire_core  # noqa: E402

BASE = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
LEDGER_DIR = os.path.join(BASE, "ledger")
SHADOW_DIR = os.path.join(BASE, "shadow")
RUNS_DIR = os.path.join(BASE, "runs")
ET_ZONE = ZoneInfo("America/New_York")

JOHNNY_SUBSCRIBER = "sub_2fme9dj81k91h97pwswqsta4tm"
MANAGE_URL = "https://johnny-oneal.com/alert-preferences.html"

# The audience of a combined email at finalize time: a tag id
# that does not exist, so the finalize "send" reaches zero
# subscribers by construction (proven 2026-11-30 on the plumbing
# test email: about_to_send -> sent within seconds, and the
# per-subscriber endpoint then accepted it).
NOBODY_FILTER = {"predicate": "and", "groups": [], "filters": [
    {"field": "subscriber.tags", "operator": "contains",
     "value": "sub_tag_00000000000000000000000000"}]}


def finalize_email(bd, email_id, polls=36):
    """Move a nobody-audience draft to the finalized "sent"
    state the per-subscriber endpoint requires. Returns True
    only when the email reads back as sent."""
    import time
    status, resp = bd._write(
        "PATCH", "/emails/" + email_id,
        {"status": "about_to_send"},
        headers={"X-Buttondown-Live-Dangerously": "true"})
    if status not in (200, 201):
        print("ERROR: finalize PATCH for %s returned %s: %s"
              % (email_id, status, resp))
        return False
    for _ in range(polls):
        _st, email = bd.get_email(email_id)
        state = email.get("status")
        if state == "sent":
            return True
        if state in ("errored", "deleted"):
            print("ERROR: finalize of %s ended in state %s"
                  % (email_id, state))
            return False
        time.sleep(5)
    print("ERROR: finalize of %s did not reach 'sent' in time"
          % email_id)
    return False

_EDITOR_MODE = "<!-- buttondown-editor-mode: fancy -->"
_FONT_STACK = ("-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, "
               "Helvetica, Arial, sans-serif")
_PANEL_BG = "#07090e"
_PANEL_MUTED = "#94a3b8"

_SPACER = ('<table role="presentation" width="100%" cellpadding="0" '
           'cellspacing="0" border="0"><tr><td style="font-size:0;'
           'line-height:0;padding:9px 0;">&nbsp;</td></tr></table>')


def _now_iso():
    return datetime.now(timezone.utc).isoformat()


def _today_et():
    return datetime.now(ET_ZONE).strftime("%Y-%m-%d")


def _short_date(date_str):
    dt = datetime.strptime(date_str, "%Y-%m-%d")
    return dt.strftime("%b ") + str(dt.day)


# ---------------------------------------------------------------------
# Composition
# ---------------------------------------------------------------------

# ------------------------------------------------------------------
# The Wire presentation layer (candidate). The section payloads are
# parsed once per run by wire_core; compositions are pure functions
# of the parsed facts. The collapsible machinery of the production
# combiner is retired here — the Wire body has nothing left worth
# collapsing.
# ------------------------------------------------------------------

_PREPARED = {"facts": {}, "withheld": []}


def _btc_state_closes():
    """The site's published daily-close series (btc-state.json's
    spiral_series — CoinMetrics closes), fetched fresh; a snapshot
    is kept under out/ as evidence of what the chart plotted."""
    import urllib.request
    req = urllib.request.Request(
        "https://johnny-oneal.com/btc-state.json",
        headers={"User-Agent":
                 "Johnny ONeal johnny-website@muse.ai"})
    with urllib.request.urlopen(req, timeout=30) as fh:
        raw = fh.read()
    out_dir = os.path.join(BASE, "out")
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "btc-state-live.json"),
              "wb") as fh:
        fh.write(raw)
    data = json.loads(raw.decode("utf-8"))
    closes = []
    for day, close in data["spiral_series"]["closes"]:
        closes.append((datetime.strptime(day, "%Y-%m-%d")
                       .date(), float(close)))
    return closes


def _upload_image(bd, png_bytes, filename):
    """Host an image through Buttondown's images API — the house
    mechanism, same shape as golden_alert.upload_image."""
    import urllib.error
    import urllib.request
    import uuid
    boundary = "wire-" + uuid.uuid4().hex
    head = ("--" + boundary + "\r\n"
            'Content-Disposition: form-data; name="image"; '
            'filename="' + filename + '"\r\n'
            "Content-Type: image/png\r\n\r\n").encode("utf-8")
    meta = json.dumps({"source": "combined_wire.py (candidate)"})
    mid = ("\r\n--" + boundary + "\r\n"
           'Content-Disposition: form-data; name="metadata"\r\n\r\n'
           + meta + "\r\n").encode("utf-8")
    tail = ("--" + boundary + "--\r\n").encode("utf-8")
    request = urllib.request.Request(
        bd.BASE + "/images", data=head + png_bytes + mid + tail,
        method="POST")
    request.add_header("Content-Type",
                       "multipart/form-data; boundary=" + boundary)
    try:
        with bd._open(request) as response:
            status = response.status
            payload = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", "replace")[:300]
        raise RuntimeError("images API HTTP %s: %s"
                           % (exc.code, detail))
    if status not in (200, 201) or not payload.get("image"):
        raise RuntimeError("images API HTTP %s: %s"
                           % (status, payload))
    return payload["image"]


def prepare_sections(sections, bd=None, chart_mode="local"):
    """Parse every fired section once. A section that does not
    parse is withheld (named, with its reason) — never silently
    dropped, never guessed at. The bitcoin chart: the panel's own
    verified image when it carries one; otherwise the corridor
    chart rendered from the site's published closes, truncated at
    the section's date. chart_mode 'upload' hosts the render
    through Buttondown (preview/live); 'local' writes it under
    out/ and references the path (shadow compositions only —
    never sent)."""
    facts_by_alert, withheld = {}, []
    for section in sections:
        try:
            facts_by_alert[section["alert"]] = \
                wire_core.parse_section(section)
        except wire_core.WireParseError as exc:
            withheld.append({"alert": section["alert"],
                             "reason": str(exc)})
    btc = facts_by_alert.get("bitcoin")
    if btc is not None and not btc.get("chart"):
        try:
            as_of = datetime.strptime(
                btc["date_line"], "%A, %B %d, %Y").date()
            png, chart_facts = wire_core.render_corridor_chart(
                _btc_state_closes(), as_of)
            if chart_mode == "upload":
                if bd is None:
                    raise RuntimeError("upload mode needs the "
                                       "Buttondown module")
                src_url = _upload_image(bd, png,
                                        "wire-corridor.png")
            else:
                out_dir = os.path.join(BASE, "out")
                os.makedirs(out_dir, exist_ok=True)
                path = os.path.join(
                    out_dir, "wire-chart-%s.png"
                    % as_of.isoformat())
                with open(path, "wb") as fh:
                    fh.write(png)
                src_url = path
            last = datetime.strptime(chart_facts["last_date"],
                                     "%Y-%m-%d").date()
            btc["chart"] = {
                "src": src_url,
                "alt": ("The Bitcoin power-law corridor chart — "
                        "daily closes through %s."
                        % last.strftime("%b %-d, %Y")),
                "caption": None}
            btc["chart_link"] = (wire_core.BITCOIN_PAGE
                                 + "#btc-value")
            btc["chart_render_facts"] = chart_facts
        except Exception as exc:  # the section still sends, chartless
            withheld.append({"alert": "bitcoin-chart",
                             "reason": str(exc)})
    _PREPARED["facts"] = facts_by_alert
    _PREPARED["withheld"] = withheld
    return facts_by_alert, withheld


def compose_for(tags, sections, date):
    """(subject, body, included section dicts) for a subscriber
    carrying `tags`, or None when nothing matches. Sections come
    from the run's prepared facts; a withheld section composes
    nothing."""
    facts_by_alert = _PREPARED["facts"]
    included = [s for s in sections
                if s["tag"] in tags
                and s["alert"] in facts_by_alert]
    if not included:
        return None
    subset = [facts_by_alert[s["alert"]] for s in included]
    subject = wire_core.wire_subject(subset, _short_date(date))
    body, _pre = wire_core.wire_body(subset)
    return subject, _EDITOR_MODE + body, included


def fetch_subscribers(bd):
    ids = []
    page = 1
    while True:
        status, data = bd.get("/subscribers?page=%d" % page)
        if status != 200:
            raise RuntimeError("subscriber list failed: HTTP %s"
                               % status)
        ids.extend(s["id"] for s in data.get("results", []))
        if not data.get("next"):
            break
        page += 1
    subscribers = []
    for sid in ids:
        status, rec = bd.get("/subscribers/" + sid)
        if status != 200:
            raise RuntimeError("subscriber %s detail failed: "
                               "HTTP %s" % (sid, status))
        subscribers.append({
            "id": rec["id"],
            "email": rec.get("email_address"),
            "type": rec.get("type"),
            "tags": set(rec.get("tags") or []),
        })
    return subscribers


# ---------------------------------------------------------------------
# Ledger — the idempotency construction.
# ---------------------------------------------------------------------

def _ledger_path(date):
    return os.path.join(LEDGER_DIR, date + ".json")


def load_ledger(date):
    try:
        with open(_ledger_path(date), "r", encoding="utf-8") as fh:
            ledger = json.load(fh)
        if isinstance(ledger, dict) and "subscribers" in ledger:
            return ledger
    except Exception:
        pass
    return {"date": date, "subscribers": {}}


def save_ledger(ledger):
    os.makedirs(LEDGER_DIR, exist_ok=True)
    path = _ledger_path(ledger["date"])
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(ledger, fh, indent=1, sort_keys=True)
    os.replace(tmp, path)


def claimed_sections(ledger, subscriber_id):
    """Sections already sent to — or in flight to — this
    subscriber today. Claimed is claimed: never sent twice."""
    entry = ledger["subscribers"].get(subscriber_id) or {}
    claimed = set()
    for send in entry.get("sends", []):
        claimed.update(send.get("sections", []))
    return claimed


# ---------------------------------------------------------------------
# Runs
# ---------------------------------------------------------------------

def _write_run_record(date, kind, payload):
    os.makedirs(RUNS_DIR, exist_ok=True)
    stamp = datetime.now(ET_ZONE).strftime("%H%M%S")
    path = os.path.join(RUNS_DIR, "%s-%s-%s.json" % (date, kind, stamp))
    with open(path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=1, sort_keys=True)
    return path


def run(date, bd, mode, outbox_dir=None):
    sections = alert_outbox.load_sections(date, outbox_dir=outbox_dir)
    _facts, withheld = prepare_sections(
        sections, bd=bd,
        chart_mode=("upload" if mode == "live" else "local"))
    for w in withheld:
        print("WITHHELD — %s: %s" % (w["alert"], w["reason"]))
    subscribers = fetch_subscribers(bd)
    record = {"date": date, "mode": mode, "started_at": _now_iso(),
              "sections_fired": [s["alert"] for s in sections],
              "withheld": withheld,
              "outcomes": []}
    if not sections:
        print("No sections fired for %s — no emails." % date)
        record["note"] = "no sections fired"
        _write_run_record(date, mode, record)
        return 0

    if mode == "shadow":
        day_dir = os.path.join(SHADOW_DIR, date)
        os.makedirs(day_dir, exist_ok=True)
        for sub in subscribers:
            composed = compose_for(sub["tags"], sections, date)
            if sub["type"] != "regular" or composed is None:
                record["outcomes"].append({
                    "subscriber": sub["id"], "type": sub["type"],
                    "result": "no email (type or no matching "
                              "sections)"})
                continue
            subject, body, included = composed
            path = os.path.join(day_dir, sub["id"] + ".json")
            with open(path, "w", encoding="utf-8") as fh:
                json.dump({"subscriber": sub["id"],
                           "email": sub["email"],
                           "tags": sorted(sub["tags"]),
                           "sections": [s["alert"] for s in included],
                           "subject": subject, "body": body},
                          fh, indent=1, sort_keys=True)
            record["outcomes"].append({
                "subscriber": sub["id"], "result": "composed",
                "sections": [s["alert"] for s in included],
                "subject": subject, "shadow_file": path})
            print("SHADOW — composed for %s: %s"
                  % (sub["id"], subject))
        _write_run_record(date, mode, record)
        print("SHADOW — %s: composed only, nothing sent."
              % date)
        return 0

    # live
    ledger = load_ledger(date)
    drafts = {}
    failures = 0
    for sub in subscribers:
        if sub["type"] != "regular":
            record["outcomes"].append({
                "subscriber": sub["id"], "type": sub["type"],
                "result": "skipped (not a regular subscriber)"})
            continue
        wanted = [s for s in sections if s["tag"] in sub["tags"]]
        claimed = claimed_sections(ledger, sub["id"])
        remaining = [s for s in wanted
                     if s["alert"] not in claimed]
        if not wanted:
            record["outcomes"].append({
                "subscriber": sub["id"],
                "result": "no email (no matching sections)"})
            continue
        if not remaining:
            record["outcomes"].append({
                "subscriber": sub["id"],
                "result": "already received all their sections"})
            continue
        subset_facts = [_PREPARED["facts"][s["alert"]]
                        for s in remaining]
        subject = wire_core.wire_subject(subset_facts,
                                         _short_date(date))
        _wire_body, _pre = wire_core.wire_body(subset_facts)
        body = _EDITOR_MODE + _wire_body
        key = (subject, body)
        email_id = drafts.get(key)
        if email_id is None:
            status, resp = bd.create_email(
                subject, body, "draft", template="naked",
                filters=NOBODY_FILTER)
            if status not in (200, 201):
                print("ERROR: draft create for %s returned %s: %s"
                      % (sub["id"], status, resp))
                record["outcomes"].append({
                    "subscriber": sub["id"],
                    "result": "draft create failed (HTTP %s)"
                              % status})
                failures += 1
                continue
            email_id = resp.get("id")
            if not finalize_email(bd, email_id):
                record["outcomes"].append({
                    "subscriber": sub["id"],
                    "result": "finalize failed for %s" % email_id})
                failures += 1
                continue
            drafts[key] = email_id
        # Write-ahead: the claim exists BEFORE the send call.
        entry = ledger["subscribers"].setdefault(
            sub["id"], {"email": sub["email"], "sends": []})
        send_rec = {"sections": [s["alert"] for s in remaining],
                    "email_id": email_id, "subject": subject,
                    "state": "sending", "at": _now_iso(),
                    "sent_at": None}
        entry["sends"].append(send_rec)
        save_ledger(ledger)
        status, resp = bd.post(
            "/subscribers/%s/emails/%s" % (sub["id"], email_id), {})
        if status in (200, 201, 204):
            send_rec["state"] = "sent"
            send_rec["sent_at"] = _now_iso()
            save_ledger(ledger)
            record["outcomes"].append({
                "subscriber": sub["id"], "result": "sent",
                "sections": send_rec["sections"],
                "email_id": email_id, "subject": subject})
            print("SENT — %s to %s (%s)"
                  % (send_rec["sections"], sub["id"], email_id))
        else:
            print("ERROR: send to %s returned %s: %s — the ledger "
                  "keeps the claim; no retry will duplicate it."
                  % (sub["id"], status, resp))
            record["outcomes"].append({
                "subscriber": sub["id"],
                "result": "SEND FAILED (HTTP %s), claim held"
                          % status,
                "sections": send_rec["sections"],
                "email_id": email_id})
            failures += 1
    _write_run_record(date, mode, record)
    return 1 if failures else 0


def run_wire_preview(date, bd, outbox_dir=None):
    """ONE preview of the day's full composition (every fired
    section), sent to Johnny only via the send-draft review
    route. The draft is read back first: the chart image URL and
    the one-breath line must survive storage, or the preview
    would prove nothing — in that case nothing is sent."""
    sections = alert_outbox.load_sections(date, outbox_dir=outbox_dir)
    if not sections:
        print("WIRE PREVIEW — no sections fired for %s; nothing "
              "sent." % date)
        return 0
    facts_by_alert, withheld = prepare_sections(
        sections, bd=bd, chart_mode="upload")
    if withheld:
        print("ERROR: withheld pieces %s — not sending an "
              "incomplete preview." % (withheld,))
        return 1
    subset = [facts_by_alert[s["alert"]] for s in sections]
    subject = wire_core.wire_subject(subset, _short_date(date))
    body, _pre = wire_core.wire_body(subset)
    body = _EDITOR_MODE + body
    status, resp = bd.create_email(subject, body, "draft",
                                   template="naked")
    if status not in (200, 201):
        print("ERROR: wire preview draft returned %s: %s"
              % (status, resp))
        return 1
    email_id = resp.get("id")
    _st, stored = bd.get_email(email_id)
    stored_body = stored.get("body") or stored.get("html") or ""
    marks = ["Today in one breath"]
    btc = facts_by_alert.get("bitcoin") or {}
    if btc.get("chart"):
        marks.append(btc["chart"]["src"])
    missing = [m for m in marks if m not in stored_body]
    if missing:
        print("ERROR: Buttondown's stored body for draft %s lost "
              "%s — NOT sending." % (email_id, missing))
        return 2
    print("Stored-body check: draft %s kept the one-breath line "
          "and the chart image." % email_id)
    status, resp = bd.post(
        "/emails/%s/send-draft" % email_id,
        {"subscribers": [JOHNNY_SUBSCRIBER]})
    if status not in (200, 201, 204):
        print("ERROR: send-draft returned %s: %s" % (status, resp))
        return 1
    print("WIRE PREVIEW SENT to Johnny only — sections %s; draft "
          "%s; subject (delivered with Buttondown's "
          "\"[PREVIEW] \" prefix): %s"
          % ([s["alert"] for s in sections], email_id, subject))
    return 0


def _opt(argv, name):
    if name in argv:
        return argv[argv.index(name) + 1]
    return None


def main(argv):
    date = _opt(argv, "--date") or _today_et()
    outbox_dir = _opt(argv, "--outbox-dir")
    import buttondown as bd
    if "--preview-wire" in argv:
        return run_wire_preview(date, bd, outbox_dir=outbox_dir)
    cfg = alert_outbox.load_config()
    mode = cfg.get("combiner_mode", "shadow")
    if "--shadow" in argv:
        mode = "shadow"
    if mode not in ("shadow", "live"):
        mode = "shadow"
    print("combined_wire (STAGED CANDIDATE) — date %s, mode %s" % (date, mode))
    return run(date, bd, mode, outbox_dir=outbox_dir)


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
