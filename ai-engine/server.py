"""Private HTTP adapter for the experimental IU POKER AI engine."""
from __future__ import annotations

import json
import os
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from engine import decide, verify_openspiel

PORT = int(os.environ.get("PORT", "8080"))
API_KEY = os.environ.get("IU_AI_SHARED_SECRET", "")


class Handler(BaseHTTPRequestHandler):
    def _send(self, status: int, body: dict) -> None:
        raw = json.dumps(body, separators=(",", ":")).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(raw)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:
        if self.path != "/health":
            self._send(404, {"ok": False})
            return
        try:
            status = verify_openspiel()
            self._send(200, {"ok": True, **status})
        except Exception as exc:
            self._send(503, {"ok": False, "error": str(exc)})

    def do_POST(self) -> None:
        if self.path != "/decide":
            self._send(404, {"error": "NOT_FOUND"})
            return
        if not API_KEY or self.headers.get("X-IU-AI-KEY") != API_KEY:
            self._send(401, {"error": "UNAUTHORIZED"})
            return
        try:
            size = int(self.headers.get("Content-Length", "0"))
            if size < 2 or size > 16_384:
                self._send(413, {"error": "INVALID_BODY_SIZE"})
                return
            payload = json.loads(self.rfile.read(size))
            if not isinstance(payload, dict):
                raise ValueError("JSON body must be an object")
            self._send(200, decide(payload))
        except (ValueError, TypeError, KeyError, json.JSONDecodeError) as exc:
            self._send(400, {"error": str(exc)})
        except Exception:
            self._send(500, {"error": "AI_ENGINE_ERROR"})

    def log_message(self, fmt: str, *args) -> None:
        # Avoid logging cards, decisions or user-provided request bodies.
        return


if __name__ == "__main__":
    if not API_KEY:
        raise SystemExit("IU_AI_SHARED_SECRET must be configured before starting the service")
    verify_openspiel()
    ThreadingHTTPServer(("0.0.0.0", PORT), Handler).serve_forever()
