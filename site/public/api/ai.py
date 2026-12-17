"""Vercel Python Function for the isolated IU POKER AI preview."""
import json
import os
from http.server import BaseHTTPRequestHandler

from api.engine import decide, verify_openspiel, ENGINE_VERSION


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
        if self.path not in ("/api/ai", "/api/ai/"):
            self._send(404, {"error": "NOT_FOUND"})
            return
        try:
            rules = verify_openspiel()
            self._send(200, {"ok": True, "engine_version": ENGINE_VERSION, **rules})
        except Exception:
            self._send(503, {"ok": False, "error": "OPENSPIEL_NOT_READY"})

    def do_POST(self):
        if self.path not in ("/api/ai", "/api/ai/"):
            self._send(404, {"error": "NOT_FOUND"})
            return
        secret = os.environ.get("IU_AI_SHARED_SECRET", "")
        if not secret or self.headers.get("X-IU-AI-KEY") != secret:
            self._send(401, {"error": "UNAUTHORIZED"})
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
