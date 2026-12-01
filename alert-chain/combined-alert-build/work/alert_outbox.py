#!/usr/bin/env python3
"""Combined alert email — the outbox shim at each alert script's
send step (Johnny's ruling, 2026-11-30: one combined email,
sections per subscription, one morning send).

Each alert script (golden / finance / politicians / insiders)
keeps its own evaluation, composition and verification exactly as
built. The ONLY change is at the send step: instead of calling
buttondown.create_email directly, the script calls deliver() here
with the same subject, body and tag id it would have sent with.

deliver() behaves per ~/workspace/combined-alert-build/config.json:

  scripts_mode "individual" (the default, and the fail-safe when
  the config is missing or unreadable): the exact create_email
  call the script has always made — same payload, same tag
  filter. Behaviour is byte-identical to the pre-combiner system.

  scripts_mode "dual" (the shadow stage): the individual send
  exactly as above; on its confirmed success, the day's verified
  section is ALSO written to the dated outbox for the combiner
  to compose from (the combiner sends nothing in shadow mode).
  A failed outbox write never fails the real send — it is logged
  loudly to stderr and to outbox-errors.log for the shadow diff.

  scripts_mode "outbox" (after cutover): no individual send. The
  section is written to the outbox and deliver() returns a
  success tuple, so the script marks its state exactly as it
  does after a confirmed send today (its backup run then stands
  down). If the outbox write fails, deliver() returns a failure
  status: the script leaves its state unmarked and its own
  backup run retries the whole evaluation — fail toward retry,
  never toward loss.

A section reaches the outbox only by passing extract_section():
the panel is lifted out of the script's finished body by
structure (every alert body is editor-mode comment + hidden
preheader + one canvas holding panel then footer) and verified —
no {{ unsubscribe_url }} inside the panel, balanced tables, the
648px panel mark present, exactly one unsubscribe tag in the
footer that was left behind. A section that fails extraction is
WITHHELD: in outbox mode the script errors unmarked (above); the
rest of the morning's sections are unaffected.
"""
import hashlib
import json
import os
import re
import sys
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

BASE = "/home/hatch/workspace/combined-alert-build"
CONFIG_PATH = os.path.join(BASE, "config.json")
OUTBOX_DIR = os.path.join(BASE, "outbox")
ERROR_LOG = os.path.join(BASE, "outbox-errors.log")
ET_ZONE = ZoneInfo("America/New_York")

EDITOR_MODE = "<!-- buttondown-editor-mode: fancy -->"
CANVAS_TD = 'padding:28px 12px 32px;">'
TABLE_OPEN = '<table role="presentation"'

# The morning's canonical order: evaluation order, and the order
# sections stack in the combined email and its subject.
ALERT_ORDER = ("bitcoin", "finance", "politicians", "insiders")
DISPLAY_NAME = {
    "bitcoin": "Bitcoin",
    "finance": "Johnny's indicator",
    "politicians": "Politicians' trades",
    "insiders": "Insiders' trades",
}


def _now_iso():
    return datetime.now(timezone.utc).isoformat()


def _today_et():
    return datetime.now(ET_ZONE).strftime("%Y-%m-%d")


def load_config():
    try:
        with open(CONFIG_PATH, "r", encoding="utf-8") as fh:
            cfg = json.load(fh)
        if isinstance(cfg, dict):
            return cfg
    except Exception:
        pass
    return {}


def scripts_mode():
    mode = load_config().get("scripts_mode", "individual")
    if mode not in ("individual", "dual", "outbox"):
        return "individual"
    return mode


def _error_log_path():
    """The error log lives beside the ACTIVE config. Production
    never redirects CONFIG_PATH, so this is the build's real
    outbox-errors.log exactly as before; a caller running under
    a redirected (test) config logs beside that config instead —
    a test's deliberate failures must never land in the
    production log the shadow diff reads. (Root cause of the
    2026-11-30 false alarm: the unit suite's garbage-body
    negative test logged three "[politicians] body does not
    open with the editor-mode mark" lines to the production
    log while its config and outbox were temp dirs.)"""
    cfg_dir = os.path.dirname(CONFIG_PATH)
    if not cfg_dir:
        return ERROR_LOG
    return os.path.join(cfg_dir, "outbox-errors.log")


def _log_error(alert, message):
    line = "%s [%s] %s\n" % (_now_iso(), alert, message)
    try:
        with open(_error_log_path(), "a", encoding="utf-8") as fh:
            fh.write(line)
    except Exception:
        pass
    print("OUTBOX ERROR [%s]: %s" % (alert, message), file=sys.stderr)


# ---------------------------------------------------------------------
# Section extraction — the combiner's seam into a finished body.
# ---------------------------------------------------------------------

_PREHEADER_RE = re.compile(
    r'<div style="display:none;[^>]*>(.*?)</div>', re.S)


def extract_section(body):
    """Split a finished alert body into (preheader_text, panel_html).

    Raises ValueError on any structural surprise — the caller
    withholds the section rather than guessing.
    """
    if not isinstance(body, str) or not body.startswith(EDITOR_MODE):
        raise ValueError("body does not open with the editor-mode mark")
    rest = body[len(EDITOR_MODE):].lstrip("\n")
    match = _PREHEADER_RE.match(rest)
    if not match:
        raise ValueError("no hidden preheader div at the body's head")
    preheader = match.group(1).strip()
    canvas = rest[match.end():].strip()
    if not canvas.startswith("<table") or 'bgcolor="' not in canvas[:200]:
        raise ValueError("canvas table not found after the preheader")
    td_at = canvas.find(CANVAS_TD)
    if td_at < 0:
        raise ValueError("canvas cell mark not found")
    inner = canvas[td_at + len(CANVAS_TD):]
    closing = "</td></tr></table>"
    if not inner.endswith(closing):
        raise ValueError("canvas does not close as expected")
    inner = inner[:-len(closing)]
    if not inner.startswith(TABLE_OPEN):
        raise ValueError("panel table not found at the canvas head")
    # Panel and footer are both nested table structures, so the
    # seam is the depth scan: the panel is the first TOP-LEVEL
    # table in the canvas cell; the footer is what follows it.
    depth = 0
    split = -1
    for token in re.finditer(r"<table\b|</table>", inner):
        if token.group(0) == "<table":
            depth += 1
        else:
            depth -= 1
            if depth == 0:
                split = token.end()
                break
            if depth < 0:
                break
    if split < 0:
        raise ValueError("panel table never closes in the canvas")
    panel, footer = inner[:split], inner[split:]
    if not footer.startswith(TABLE_OPEN):
        raise ValueError("footer table not found after the panel")
    if "unsubscribe_url" in panel:
        raise ValueError("panel carries an unsubscribe tag — refusing")
    if footer.count("unsubscribe_url") != 1:
        raise ValueError("footer does not carry exactly one "
                         "unsubscribe tag")
    if panel.count("<table") != panel.count("</table>"):
        raise ValueError("panel tables are unbalanced")
    if "max-width:648px" not in panel:
        raise ValueError("panel lacks the 648px mark")
    return preheader, panel


def write_section(alert, subject, body, record=None, date=None):
    """Write one fired section to the dated outbox. Returns the
    section JSON path. Raises on any problem — nothing partial is
    left behind (the write is tmp-then-replace)."""
    if alert not in ALERT_ORDER:
        raise ValueError("unknown alert key: %r" % (alert,))
    preheader, panel = extract_section(body)
    date = date or _today_et()
    day_dir = os.path.join(OUTBOX_DIR, date)
    os.makedirs(day_dir, exist_ok=True)
    section = {
        "date": date,
        "alert": alert,
        "tag": alert,
        "display_name": DISPLAY_NAME[alert],
        "fired": True,
        "subject": subject,
        "preheader": preheader,
        "panel_html": panel,
        "full_body": body,
        "record": record or {},
        "written_at": _now_iso(),
        "body_sha256": hashlib.sha256(body.encode("utf-8")).hexdigest(),
    }
    path = os.path.join(day_dir, alert + ".json")
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as fh:
        json.dump(section, fh, indent=1, sort_keys=True)
    os.replace(tmp, path)
    return path


def load_sections(date, outbox_dir=None):
    """All fired sections for a date, in canonical order. A
    section file that fails validation is withheld (logged to
    stderr) — the rest of the morning still composes."""
    day_dir = os.path.join(outbox_dir or OUTBOX_DIR, date)
    sections = []
    for alert in ALERT_ORDER:
        path = os.path.join(day_dir, alert + ".json")
        if not os.path.exists(path):
            continue
        try:
            with open(path, "r", encoding="utf-8") as fh:
                section = json.load(fh)
            if not section.get("fired"):
                continue
            panel = section["panel_html"]
            if "unsubscribe_url" in panel:
                raise ValueError("panel carries an unsubscribe tag")
            if panel.count("<table") != panel.count("</table>"):
                raise ValueError("panel tables are unbalanced")
            if not section.get("subject"):
                raise ValueError("section has no subject")
            sections.append(section)
        except Exception as exc:
            print("SECTION WITHHELD [%s %s]: %s" % (date, alert, exc),
                  file=sys.stderr)
    return sections


# ---------------------------------------------------------------------
# The send step itself.
# ---------------------------------------------------------------------

def _individual_send(buttondown, tag_id, subject, body):
    """The exact call every alert script has always made."""
    return buttondown.create_email(
        subject, body, "about_to_send", template="naked",
        filters={"predicate": "and", "groups": [], "filters": [
            {"field": "subscriber.tags", "operator": "contains",
             "value": tag_id}]})


def deliver(buttondown, alert, tag_id, subject, body, record=None):
    """Drop-in replacement for a script's create_email send step.

    Returns (status, resp) under the same contract the scripts
    check: 200/201 means "handled" (sent, or sectioned in outbox
    mode) and the script marks its state; anything else means
    failure and the script leaves its state unmarked.
    """
    mode = scripts_mode()
    if mode == "outbox":
        try:
            path = write_section(alert, subject, body, record=record)
        except Exception as exc:
            _log_error(alert, "outbox write failed, send step "
                              "reporting failure so the backup run "
                              "retries: %s" % (exc,))
            return 599, {"error": "outbox write failed: %s" % (exc,)}
        print("SECTION WRITTEN — %s section for %s is in the "
              "outbox (%s); the combined email carries it from "
              "here." % (alert, _today_et(), path))
        return 201, {"id": "outbox:%s:%s" % (alert, _today_et()),
                     "outbox_path": path}
    status, resp = _individual_send(buttondown, tag_id, subject, body)
    if mode == "dual" and status in (200, 201):
        try:
            path = write_section(alert, subject, body, record=record)
            print("OUTBOX (dual) — %s section also written to %s "
                  "for the shadow combiner." % (alert, path))
        except Exception as exc:
            _log_error(alert, "dual-mode outbox write failed (the "
                              "individual send already succeeded): "
                              "%s" % (exc,))
    return status, resp
