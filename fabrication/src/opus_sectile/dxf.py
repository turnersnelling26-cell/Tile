"""Arc fitting and a small DXF R12 writer for CAM (Carbide Create, Fusion CAM).

Outlines reach this module as dense polylines (curves flattened, insets and
shrinkage applied). `fit_arcs` turns runs of points back into straight lines
and circular arcs within a tolerance, so CAM gets a few clean segments
instead of thousands of tiny ones. Arcs are written as DXF bulges (tan of a
quarter of the included angle, positive counter-clockwise), the same
convention as the piece file's polyline edges.

R12 is used because every CAM program reads it and it needs no handles.
Units are millimetres, y up, and numbers have a fixed format, so the same
input always gives the same bytes.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from pathlib import Path
from typing import Sequence

Point = tuple[float, float]

MAX_RUN = 400  # longest run of points tried as one segment
MAX_SWEEP = math.pi  # arcs are kept to 180° or less
MAX_RADIUS = 1e5


def _turn(a: Point, b: Point, c: Point) -> float:
    a1 = math.atan2(b[1] - a[1], b[0] - a[0])
    a2 = math.atan2(c[1] - b[1], c[0] - b[0])
    return abs((a2 - a1 + math.pi) % (2 * math.pi) - math.pi)


def _fits_line(pts: Sequence[Point], tol: float) -> bool:
    (x0, y0), (x1, y1) = pts[0], pts[-1]
    L = math.hypot(x1 - x0, y1 - y0)
    if L < 1e-12:
        return False
    ux, uy = (x1 - x0) / L, (y1 - y0) / L
    for x, y in pts[1:-1]:
        t = (x - x0) * ux + (y - y0) * uy
        if t < -tol or t > L + tol or abs((x - x0) * uy - (y - y0) * ux) > tol:
            return False
    return True


def _circle(a: Point, b: Point, c: Point) -> tuple[float, float, float] | None:
    d = 2 * (a[0] * (b[1] - c[1]) + b[0] * (c[1] - a[1]) + c[0] * (a[1] - b[1]))
    if abs(d) < 1e-12:
        return None
    a2, b2, c2 = a[0] ** 2 + a[1] ** 2, b[0] ** 2 + b[1] ** 2, c[0] ** 2 + c[1] ** 2
    cx = (a2 * (b[1] - c[1]) + b2 * (c[1] - a[1]) + c2 * (a[1] - b[1])) / d
    cy = (a2 * (c[0] - b[0]) + b2 * (a[0] - c[0]) + c2 * (b[0] - a[0])) / d
    return cx, cy, math.hypot(a[0] - cx, a[1] - cy)


def _fits_arc(pts: Sequence[Point], tol: float) -> float | None:
    """Signed sweep of the arc through the first, middle and last point, if it fits.

    Every vertex must lie within tol of the arc and every chord midpoint within
    2·tol (a polyline flattened at tol already sags up to tol off the true curve).
    """
    if len(pts) < 3:
        return None
    circ = _circle(pts[0], pts[len(pts) // 2], pts[-1])
    if circ is None:
        return None
    cx, cy, r = circ
    if r > MAX_RADIUS:
        return None
    sweep = 0.0
    sign = 0
    prev = math.atan2(pts[0][1] - cy, pts[0][0] - cx)
    for i in range(1, len(pts)):
        x, y = pts[i]
        if abs(math.hypot(x - cx, y - cy) - r) > tol:
            return None
        mx, my = (pts[i - 1][0] + x) / 2, (pts[i - 1][1] + y) / 2
        if abs(math.hypot(mx - cx, my - cy) - r) > 2 * tol:
            return None
        ang = math.atan2(y - cy, x - cx)
        step = (ang - prev + math.pi) % (2 * math.pi) - math.pi
        s = 1 if step > 0 else -1
        if sign and s != sign:
            return None
        sign = s
        sweep += step
        prev = ang
    if abs(sweep) > MAX_SWEEP + 1e-9 or abs(sweep) < 1e-9:
        return None
    return sweep


def _fit_from(pts: list[Point], start: int, tol: float) -> list[tuple[Point, float]]:
    seq = pts[start:] + pts[:start] + [pts[start]]
    out: list[tuple[Point, float]] = []
    i, last = 0, len(seq) - 1
    while i < last:
        best_j, best_bulge = i + 1, 0.0
        j = i + 2
        line_ok = arc_ok = True
        while j <= min(last, i + MAX_RUN) and (line_ok or arc_ok):
            run = seq[i : j + 1]
            if line_ok:
                line_ok = _fits_line(run, tol)
                if line_ok:
                    best_j, best_bulge = j, 0.0
            if arc_ok and not line_ok:
                sweep = _fits_arc(run, tol)
                if sweep is None:
                    arc_ok = False
                else:
                    best_j, best_bulge = j, math.tan(sweep / 4)
            j += 1
        out.append((seq[i], best_bulge))
        i = best_j
    return out


def fit_arcs(ring: Sequence[Point], tol: float) -> list[tuple[Point, float]]:
    """Closed ring (first point not repeated) → [(start point, bulge)], one per segment, closing back to the first.

    Greedy: from each point, takes the longest run that fits a line or an arc
    within `tol` (see `_fits_arc`). A closed ring has no natural start, so two
    are tried — the sharpest corner, and the biggest change in turning (where
    a straight run meets a curve) — and the result with fewer segments wins.
    """
    pts = [(float(x), float(y)) for x, y in ring]
    if len(pts) > 1 and math.dist(pts[0], pts[-1]) < 1e-12:
        pts.pop()
    n = len(pts)
    if n < 3:
        return [(p, 0.0) for p in pts]
    turns = [round(_turn(pts[i - 1], pts[i], pts[(i + 1) % n]), 9) for i in range(n)]
    sharpest = max(range(n), key=lambda i: (turns[i], -i))
    tangent = max(range(n), key=lambda i: (round(abs(turns[i] - turns[i - 1]), 9), -i))
    best = _fit_from(pts, sharpest, tol)
    if tangent != sharpest:
        other = _fit_from(pts, tangent, tol)
        if len(other) < len(best):
            best = other
    return best


def bulge_points(path: Sequence[tuple[Point, float]], closed: bool, chord_tol: float) -> list[Point]:
    """Flatten a bulge path back to points (for previews and tests)."""
    from .geometry import flatten_bulge

    out: list[Point] = []
    n = len(path)
    for k in range(n if closed else n - 1):
        a, bulge = path[k]
        b = path[(k + 1) % n][0]
        out.extend(flatten_bulge(a, b, bulge, chord_tol)[:-1])
    if not closed and path:
        out.append(path[-1][0])
    return out


# --------------------------------------------------------------------------
# DXF R12
# --------------------------------------------------------------------------


@dataclass
class DxfPath:
    layer: str
    points: list[tuple[Point, float]]  # (vertex, bulge to the next vertex)
    closed: bool = True


@dataclass
class DxfDocument:
    layers: dict[str, int] = field(default_factory=dict)  # name -> ACI color
    paths: list[DxfPath] = field(default_factory=list)
    comments: list[str] = field(default_factory=list)

    def add(self, layer: str, points: list[tuple[Point, float]], closed: bool = True) -> None:
        if layer not in self.layers:
            raise KeyError(f"layer {layer} is not defined")
        if len(points) >= 2:
            self.paths.append(DxfPath(layer, points, closed))


def _num(v: float) -> str:
    s = f"{v:.4f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def _bulge(v: float) -> str:
    s = f"{v:.9f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def dxf_text(doc: DxfDocument) -> str:
    lines: list[str] = []

    def g(code: int, value) -> None:
        lines.append(str(code))
        lines.append(str(value))

    for c in doc.comments:
        g(999, c.replace("\n", " "))
    xs = [p[0][0] for path in doc.paths for p in path.points] or [0.0]
    ys = [p[0][1] for path in doc.paths for p in path.points] or [0.0]
    g(0, "SECTION"); g(2, "HEADER")
    g(9, "$ACADVER"); g(1, "AC1009")
    g(9, "$INSUNITS"); g(70, 4)
    g(9, "$MEASUREMENT"); g(70, 1)
    g(9, "$EXTMIN"); g(10, _num(min(xs))); g(20, _num(min(ys))); g(30, 0)
    g(9, "$EXTMAX"); g(10, _num(max(xs))); g(20, _num(max(ys))); g(30, 0)
    g(0, "ENDSEC")
    g(0, "SECTION"); g(2, "TABLES")
    g(0, "TABLE"); g(2, "LTYPE"); g(70, 1)
    g(0, "LTYPE"); g(2, "CONTINUOUS"); g(70, 0); g(3, "Solid line"); g(72, 65); g(73, 0); g(40, 0)
    g(0, "ENDTAB")
    g(0, "TABLE"); g(2, "LAYER"); g(70, len(doc.layers))
    for name, color in doc.layers.items():
        g(0, "LAYER"); g(2, name); g(70, 0); g(62, color); g(6, "CONTINUOUS")
    g(0, "ENDTAB")
    g(0, "ENDSEC")
    g(0, "SECTION"); g(2, "ENTITIES")
    for path in doc.paths:
        g(0, "POLYLINE"); g(8, path.layer); g(66, 1); g(10, 0); g(20, 0); g(30, 0); g(70, 1 if path.closed else 0)
        for (x, y), bulge in path.points:
            g(0, "VERTEX"); g(8, path.layer); g(10, _num(x)); g(20, _num(y)); g(30, 0)
            if bulge:
                g(42, _bulge(bulge))
        g(0, "SEQEND"); g(8, path.layer)
    g(0, "ENDSEC")
    g(0, "EOF")
    return "\n".join(lines) + "\n"


def write_dxf(path: str | Path, doc: DxfDocument) -> None:
    Path(path).write_bytes(dxf_text(doc).encode("ascii", errors="replace"))


def read_dxf_paths(text: str) -> list[DxfPath]:
    """Read back the POLYLINE entities this module writes (for tests and checks)."""
    toks = text.split("\n")
    pairs = [(int(toks[i].strip()), toks[i + 1].strip()) for i in range(0, len(toks) - 1, 2)]
    out: list[DxfPath] = []
    cur: DxfPath | None = None
    vtx: dict | None = None

    def flush_vertex():
        nonlocal vtx
        if vtx is not None and cur is not None:
            cur.points.append(((vtx.get(10, 0.0), vtx.get(20, 0.0)), vtx.get(42, 0.0)))
        vtx = None

    mode = None
    for code, value in pairs:
        if code == 0:
            flush_vertex()
            if value == "POLYLINE":
                cur, mode = DxfPath("", [], False), "poly"
            elif value == "VERTEX" and cur is not None:
                vtx, mode = {}, "vertex"
            elif value == "SEQEND" and cur is not None:
                out.append(cur)
                cur, mode = None, None
            else:
                mode = None
        elif mode == "poly" and cur is not None:
            if code == 8:
                cur.layer = value
            elif code == 70:
                cur.closed = bool(int(value) & 1)
        elif mode == "vertex" and vtx is not None and code in (10, 20, 42):
            vtx[code] = float(value)
    return out
