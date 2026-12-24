"""A small local server (127.0.0.1 only) for the hand-drawn design flow. Standard library only.

GET  /                      the page
GET  /api/state             project, measured glazes, drawings and their checks, layout summary
GET  /files/<root>/<path>   files under the project's drawing/, designs/ and runs/ folders
POST /api/palette           {"glazes": [...]}                  set the project's palette
POST /api/template          write drawing/<id>.template.svg and drawing/<id>.palette.gpl
POST /api/drawing/upload    {"name": "x.svg", "svg": "<svg ..."}  save a drawing into drawing/
POST /api/drawing/check     {"name": "x.svg"}                  check a drawing in drawing/
POST /api/drawing/use       {"name": "x.svg"}                  gate 1: it becomes the project's design
POST /api/layout/build      tiles, cuts for oversized tiles, auto-fixes, check, spares
POST /api/layout/approve    gate 2

Drawings are named, never given as paths: only files directly inside the
project's drawing/ folder can be checked or used.
"""

from __future__ import annotations

import json
import mimetypes
import re
import threading
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote, urlparse

from ..workflow import (Workspace, approve_layout, build_layout, check_drawing, measured_glazes, set_palette,
                        use_design, write_template)

PAGE = Path(__file__).with_name("index.html")
NAME = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._ -]{0,120}\.svg$")
MAX_BODY = 25 * 1024 * 1024  # a drawing upload


class UnknownAction(Exception):
    pass


class App:
    def __init__(self, ws: Workspace):
        self.ws = ws
        self.lock = threading.Lock()  # one step at a time

    @property
    def drawing_dir(self) -> Path:
        return self.ws.base / "drawing"

    def drawing(self, name) -> Path:
        if not isinstance(name, str) or not NAME.match(name) or ".." in name:
            raise ValueError("a drawing name is a plain file name ending in .svg")
        return self.drawing_dir / name

    def state(self) -> dict:
        ws = self.ws
        p = ws.project
        pid = p.project_id
        drawings = []
        if self.drawing_dir.is_dir():
            for f in sorted(self.drawing_dir.glob("*.svg")):
                if f.name.endswith(".template.svg") or not NAME.match(f.name):
                    continue
                chk = ws.runs / "design" / f"{f.stem}.check.json"
                check = json.loads(chk.read_text(encoding="utf-8")) if chk.exists() else None
                if check is not None:
                    check["stale"] = chk.stat().st_mtime < f.stat().st_mtime
                drawings.append({"name": f.name, "check": check})
        template = self.drawing_dir / f"{pid}.template.svg"
        layout = ws.runs / "layout" / "layout.json"
        return {
            "project": p.model_dump(by_alias=True),
            "glazes": measured_glazes(ws),
            "colors": ws.colors(),
            "template": f"drawing/{template.name}" if template.exists() else None,
            "palette_file": f"drawing/{pid}.palette.gpl" if (self.drawing_dir / f"{pid}.palette.gpl").exists() else None,
            "drawings": drawings,
            "layout": json.loads(layout.read_text(encoding="utf-8")) if layout.exists() else None,
        }

    def post(self, route: str, body: dict) -> dict:
        ws = self.ws
        with self.lock:
            if route == "/api/palette":
                set_palette(ws, body["glazes"])
                return {"ok": True}
            if route == "/api/template":
                svg, gpl = write_template(ws)
                return {"template": f"drawing/{svg.name}", "palette_file": f"drawing/{gpl.name}"}
            if route == "/api/drawing/upload":
                dest = self.drawing(body["name"])
                if dest.name.endswith(".template.svg"):
                    raise ValueError("rename the drawing: .template.svg is kept for the blank template")
                text = body["svg"]
                if not isinstance(text, str) or "<svg" not in text[:4096]:
                    raise ValueError("not an SVG file")
                dest.parent.mkdir(parents=True, exist_ok=True)
                dest.write_bytes(text.encode("utf-8"))
                return {"name": dest.name}
            if route == "/api/drawing/check":
                return {"check": check_drawing(ws, self.drawing(body["name"]))}
            if route == "/api/drawing/use":
                p = use_design(ws, self.drawing(body["name"]))
                return {"design": p.approved_design}
            if route == "/api/layout/build":
                res = build_layout(ws)
                return {"summary": res.summary, "issues": [str(i) for i in res.issues]}
            if route == "/api/layout/approve":
                approve_layout(ws)
                return {"ok": True}
        raise UnknownAction(route)


def make_handler(app: App):
    roots = {"runs": lambda: app.ws.base / "runs", "designs": lambda: app.ws.base / "designs",
             "drawing": lambda: app.ws.base / "drawing"}

    class Handler(BaseHTTPRequestHandler):
        def log_message(self, fmt, *args):  # quiet
            pass

        def _local(self) -> bool:
            """Only requests addressed to this machine by name: blocks DNS-rebinding pages."""
            port = self.server.server_address[1]
            allowed = {f"127.0.0.1:{port}", f"localhost:{port}"}
            if self.headers.get("Host") not in allowed:
                self._send(403, b"forbidden", "text/plain")
                return False
            return True

        def _send(self, code: int, data: bytes, ctype: str, download: str | None = None) -> None:
            self.send_response(code)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            if download:
                self.send_header("Content-Disposition", f'attachment; filename="{download}"')
            self.end_headers()
            self.wfile.write(data)

        def _json(self, code: int, obj) -> None:
            self._send(code, json.dumps(obj).encode("utf-8"), "application/json")

        def do_GET(self):
            if not self._local():
                return
            url = urlparse(self.path)
            path = unquote(url.path)
            if path == "/":
                return self._send(200, PAGE.read_bytes(), "text/html; charset=utf-8")
            if path == "/api/state":
                try:
                    return self._json(200, app.state())
                except Exception as exc:  # report, keep serving
                    return self._json(500, {"error": str(exc)})
            if path.startswith("/files/"):
                parts = path[len("/files/") :].split("/", 1)
                if len(parts) == 2 and parts[0] in roots:
                    base = roots[parts[0]]().resolve()
                    target = (base / parts[1]).resolve()
                    if base in target.parents and target.is_file():
                        ctype = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
                        if target.suffix == ".gpl":
                            ctype = "text/plain; charset=utf-8"
                        download = target.name if "download" in url.query else None
                        return self._send(200, target.read_bytes(), ctype, download)
                return self._send(404, b"not found", "text/plain")
            return self._send(404, b"not found", "text/plain")

        def do_POST(self):
            if not self._local():
                return
            path = urlparse(self.path).path
            if self.headers.get("Origin") not in (None, f"http://{self.headers.get('Host')}"):
                return self._json(403, {"error": "cross-origin request refused"})
            length = int(self.headers.get("Content-Length") or 0)
            if length > MAX_BODY:
                return self._json(413, {"error": "too large"})
            try:
                body = json.loads(self.rfile.read(length) or b"{}")
                if not isinstance(body, dict):
                    raise ValueError("the request body must be a JSON object")
                return self._json(200, app.post(path, body))
            except UnknownAction as exc:
                return self._json(404, {"error": f"unknown action {exc}"})
            except KeyError as exc:
                return self._json(400, {"error": f"missing field {exc}"})
            except Exception as exc:
                traceback.print_exc()
                return self._json(400, {"error": str(exc)})

    return Handler


def serve(ws: Workspace, port: int = 8765) -> None:
    app = App(ws)
    httpd = ThreadingHTTPServer(("127.0.0.1", port), make_handler(app))
    print(f"opus UI for {ws.project.project_id}: http://127.0.0.1:{port}/  (Ctrl+C to stop)")
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        pass
