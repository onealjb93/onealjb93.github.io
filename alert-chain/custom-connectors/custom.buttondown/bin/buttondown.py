#!/usr/bin/env python3
"""Buttondown client for the GitHub Actions alert chain (alert-chain/).

Drop-in replacement for the Muse connector helper of the same name,
exposing the identical API surface the alert scripts and the combiner
import (BASE, _open, get, _write, post, delete, create_email, get_email,
delete_email). The scripts place this module on sys.path by inserting
/home/hatch/workspace/custom-connectors/custom.buttondown/bin, which the
Actions jobs recreate as a symlink to this file's directory.

Modes (env BUTTONDOWN_SHIM_MODE):
  "shadow" (default) — NOTHING is sent and nothing in the Buttondown
    account is mutated. Every mutating call is appended as one JSON
    line to the shadow log (env BUTTONDOWN_SHIM_LOG, default
    ./buttondown-shadow-log.jsonl) and answered with a synthetic
    success, so the chain composes exactly as a live run would and the
    log IS the set of would-be sends. Reads are served from the
    synthetic fixture below (the repository is public — no real
    subscriber data ever enters it), unless BUTTONDOWN_API_KEY is set,
    in which case GETs pass through to the real API.
  "live" — every call passes through to the real Buttondown API with
    Authorization: Token <BUTTONDOWN_API_KEY> (the repository Actions
    secret). Only for the post-cutover workflows; the shadow workflows
    in this repo never set it.

The API key is never written to the shadow log or to stdout.
"""
import hashlib
import io
import json
import os
import sys
import urllib.error
import urllib.request
from datetime import datetime, timezone

BASE = "https://api.buttondown.com/v1"
PROVIDER = "custom.buttondown"
HOSTS = ["api.buttondown.com"]

MODE = os.environ.get("BUTTONDOWN_SHIM_MODE", "shadow").strip().lower()
API_KEY = os.environ.get("BUTTONDOWN_API_KEY", "").strip()
LOG_PATH = os.environ.get("BUTTONDOWN_SHIM_LOG",
                          "./buttondown-shadow-log.jsonl")

# ----------------------------------------------------------------------
# Synthetic fixture (shadow reads). Tag names are the real ones the
# scripts resolve by name; ids are synthetic. The two regular
# subscribers mirror the tag sets of the real list's composed
# subscribers on 2026-12-01 (all four topics; bitcoin+finance+
# politicians) so shadow compositions are directly comparable to the
# local system's; the third exercises the no-matching-sections path.
# ----------------------------------------------------------------------
_TAGS = [
    {"id": "sub_tag_shadow_bitcoin000000000", "name": "bitcoin"},
    {"id": "sub_tag_shadow_finance000000000", "name": "finance"},
    {"id": "sub_tag_shadow_politicians00000", "name": "politicians"},
    {"id": "sub_tag_shadow_insiders00000000", "name": "insiders"},
]

_SUBSCRIBERS = [
    {"id": "sub_shadow_all00000000000000000001",
     "email_address": "shadow-all@example.invalid",
     "type": "regular",
     "tags": ["bitcoin", "finance", "politicians", "insiders"]},
    {"id": "sub_shadow_btcpol00000000000000002",
     "email_address": "shadow-btcpol@example.invalid",
     "type": "regular",
     "tags": ["bitcoin", "finance", "politicians"]},
    {"id": "sub_shadow_finonly0000000000000003",
     "email_address": "shadow-finonly@example.invalid",
     "type": "regular",
     "tags": ["finance"]},
]

_emails = {}   # id -> stored email record (shadow)
_counter = [0]


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise RuntimeError("redirect refused, verify the endpoint")


def _now():
    return datetime.now(timezone.utc).isoformat()


def _record(entry):
    entry = dict(entry)
    entry["ts"] = _now()
    entry["mode"] = MODE
    try:
        with open(LOG_PATH, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry, sort_keys=True) + "\n")
    except OSError as exc:
        print("SHIM WARNING: could not write shadow log: %s" % exc,
              file=sys.stderr)


class _FakeResponse(io.BytesIO):
    def __init__(self, payload, status=200):
        super().__init__(json.dumps(payload).encode("utf-8"))
        self.status = status


def _real_request(request):
    """Pass a request through to the real API with the env key."""
    if not API_KEY:
        raise RuntimeError("BUTTONDOWN_API_KEY is not set")
    request.add_header("Authorization", "Token " + API_KEY)
    return urllib.request.build_opener(NoRedirect()).open(
        request, timeout=90)


def _fixture_get(path):
    """(status, payload) for a GET path, from the synthetic fixture."""
    if path == "/tags":
        return 200, {"results": list(_TAGS), "next": None}
    if path.startswith("/subscribers?page="):
        page = path.rsplit("=", 1)[-1]
        if page == "1":
            return 200, {"results": [{"id": s["id"]}
                                     for s in _SUBSCRIBERS],
                         "next": None}
        return 200, {"results": [], "next": None}
    if path.startswith("/subscribers/"):
        sid = path.split("/")[2]
        for s in _SUBSCRIBERS:
            if s["id"] == sid:
                return 200, dict(s)
        return 404, {"detail": "shadow fixture: no such subscriber"}
    if path.startswith("/emails/"):
        eid = path.split("/")[2]
        rec = _emails.get(eid)
        if rec is not None:
            return 200, dict(rec)
        return 404, {"detail": "shadow: no such email"}
    return 404, {"detail": "shadow fixture: unhandled GET " + path}


def _shadow_write(method, path, payload):
    """Record a mutating call; return the synthetic (status, body)."""
    if method == "POST" and path == "/emails":
        _counter[0] += 1
        eid = "shadow-email-%04d" % _counter[0]
        rec = {"id": eid, "subject": payload.get("subject"),
               "body": payload.get("body"),
               "status": payload.get("status", "draft")}
        if payload.get("template"):
            rec["template"] = payload["template"]
        if payload.get("filters"):
            rec["filters"] = payload["filters"]
        _emails[eid] = rec
        _record({"kind": "create_email", "email_id": eid,
                 "subject": rec["subject"], "body": rec["body"],
                 "status": rec["status"],
                 "template": rec.get("template"),
                 "filters": rec.get("filters")})
        return 201, {"id": eid, "status": rec["status"]}
    if method == "PATCH" and path.startswith("/emails/"):
        eid = path.split("/")[2]
        rec = _emails.get(eid)
        if rec is not None and payload.get("status") == "about_to_send":
            # The finalize poll reads the email back as sent.
            rec["status"] = "sent"
        _record({"kind": "patch_email", "email_id": eid,
                 "payload": payload})
        return 200, {"id": eid,
                     "status": (rec or {}).get("status", "sent")}
    if method == "POST" and path.startswith("/subscribers/") \
            and "/emails/" in path:
        parts = path.strip("/").split("/")
        _record({"kind": "send", "subscriber": parts[1],
                 "email_id": parts[3], "payload": payload})
        return 201, {}
    if method == "DELETE":
        _record({"kind": "delete", "path": path})
        return 204, {}
    _record({"kind": "write", "method": method, "path": path,
             "payload": payload})
    return 200, {}


# ----------------------------------------------------------------------
# API surface — identical signatures to the connector helper.
# ----------------------------------------------------------------------

def _open(request):
    url = request.full_url
    path = url[len(BASE):] if url.startswith(BASE) else url
    method = request.get_method()
    if MODE == "live":
        return _real_request(request)
    if method == "GET":
        if API_KEY:
            return _real_request(request)
        status, payload = _fixture_get(path)
        return _FakeResponse(payload, status)
    if method == "POST" and path == "/images":
        body = request.data or b""
        digest = hashlib.sha256(body).hexdigest()
        _record({"kind": "image_upload", "sha256": digest,
                 "bytes": len(body)})
        return _FakeResponse(
            {"image": "https://shadow.invalid/images/%s.png" % digest},
            201)
    # Any other mutating request routed through _open (the
    # per-subscriber send endpoint): parse a JSON body if present.
    payload = {}
    if request.data:
        try:
            payload = json.loads(request.data.decode("utf-8"))
        except Exception:
            payload = {"raw_bytes": len(request.data)}
    status, resp = _shadow_write(method, path, payload)
    return _FakeResponse(resp, status)


def get(path):
    request = urllib.request.Request(BASE + path)
    if MODE == "live" or API_KEY:
        try:
            with _real_request(request) as response:
                raw = response.read().decode("utf-8", "replace")
                try:
                    parsed = json.loads(raw) if raw.strip() else {}
                except json.JSONDecodeError:
                    parsed = {"raw": raw[:500]}
                return response.status, parsed
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "replace")
            try:
                parsed = json.loads(raw) if raw.strip() else {}
            except json.JSONDecodeError:
                parsed = {"raw": raw[:500]}
            return e.code, parsed
    status, payload = _fixture_get(path)
    return status, payload


def _write(method, path, payload, headers=None):
    if MODE == "live":
        data = json.dumps(payload).encode("utf-8")
        request = urllib.request.Request(BASE + path, data=data,
                                         method=method)
        request.add_header("Content-Type", "application/json")
        for name, value in (headers or {}).items():
            request.add_header(name, value)
        try:
            response = _real_request(request)
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8", "replace")
            try:
                parsed = json.loads(raw) if raw.strip() else {}
            except json.JSONDecodeError:
                parsed = {"raw": raw[:500]}
            return e.code, parsed
        with response:
            raw = response.read().decode("utf-8", "replace")
            try:
                parsed = json.loads(raw) if raw.strip() else {}
            except json.JSONDecodeError:
                parsed = {"raw": raw[:500]}
            return response.status, parsed
    return _shadow_write(method, path, payload)


def post(path, payload, headers=None):
    return _write("POST", path, payload, headers=headers)


def delete(path):
    if MODE == "live":
        request = urllib.request.Request(BASE + path, method="DELETE")
        with _real_request(request) as response:
            raw = response.read().decode("utf-8", "replace")
            try:
                parsed = json.loads(raw) if raw.strip() else {}
            except json.JSONDecodeError:
                parsed = {"raw": raw[:500]}
            return response.status, parsed
    return _shadow_write("DELETE", path, {})


def create_email(subject, body, status, template=None, filters=None):
    """Mirror of the connector helper, including the send-confirmation
    header rule (attached only on the send route, and only in live
    mode does it leave the machine)."""
    headers = None
    if status == "about_to_send":
        headers = {"X-Buttondown-Live-Dangerously": "true"}
    payload = {"subject": subject, "body": body, "status": status}
    if template:
        payload["template"] = template
    if filters:
        payload["filters"] = filters
    return post("/emails", payload, headers=headers)


def get_email(email_id):
    return get("/emails/" + email_id)


def delete_email(email_id):
    return delete("/emails/" + email_id)
