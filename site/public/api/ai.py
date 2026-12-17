"""Vercel Python Function for the isolated IU POKER AI preview."""
import json
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler

from api.engine import decide, verify_openspiel, ENGINE_VERSION

SUPABASE_URL = "https://qbwsaahlkovrejwliefv.supabase.co"
SUPABASE_PUBLISHABLE_KEY = "sb_publishable_IUeH0RsYhkHpsBflAPo1WQ_1VVPbsAK"


class handler(BaseHTTPRequestHandler):
    def _send(self, status, payload):
        raw = json.dumps(payload, separators=(",", ":")).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        try:
            rules = verify_openspiel()
            self._send(200, {"ok": True, "engine_version": ENGINE_VERSION, **rules})
        except Exception:
            self._send(503, {"ok": False, "error": "OPENSPIEL_NOT_READY"})

    def do_POST(self):
        if self.path not in ("/api/ai", "/api/ai/"):
            self._send(404, {"error": "NOT_FOUND"})
            return
        authorization = self.headers.get("Authorization", "")
        token = authorization[7:].strip() if authorization.lower().startswith("bearer ") else ""
        if not token:
            self._send(401, {"error": "AUTH_REQUIRED"})
            return
        auth_request = urllib.request.Request(
            SUPABASE_URL + "/auth/v1/user",
            headers={"apikey": SUPABASE_PUBLISHABLE_KEY, "Authorization": "Bearer " + token},
        )
        try:
            with urllib.request.urlopen(auth_request, timeout=5) as auth_response:
                user = json.loads(auth_response.read())
            if not user.get("id"):
                self._send(401, {"error": "INVALID_SESSION"})
                return
        except urllib.error.HTTPError:
            self._send(401, {"error": "INVALID_SESSION"})
            return
        except Exception:
            self._send(503, {"error": "AUTH_SERVICE_UNAVAILABLE"})
            return
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if length < 2 or length > 16384:
                self._send(413, {"error": "INVALID_BODY_SIZE"})
                return
            payload = json.loads(self.rfile.read(length))
            if not isinstance(payload, dict):
                raise ValueError("JSON body must be an object")
            self._send(200, decide(payload))
        except (ValueError, TypeError, KeyError, json.JSONDecodeError) as exc:
            self._send(400, {"error": str(exc)})
        except Exception:
            self._send(500, {"error": "AI_ENGINE_ERROR"})

    def log_message(self, fmt, *args):
        return
