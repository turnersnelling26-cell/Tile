"""Stage 6: split planar-map regions into makeable pieces, then group pieces into panels.

Code proposes and enforces the cuts; AI only reviews flagged pieces afterwards
(see ai/review.py). Deterministic: candidates are generated and ranked in a
fixed order, and no randomness is involved.

A region is split while it is longer than the maximum piece size, more
elongated than the maximum aspect ratio, or larger than half a max-size
square (the warp-risk threshold). Each split is one straight line across the
region; candidates are scored on:

- short cuts (less to cut, less to fit),
- meeting the outline near 90° at both ends (junction corners stay at or
  above ~75°, which pocket molds need),
- no slivers: both parts keep the minimum feature width and area,
- balanced parts,
- endpoints clear of existing vertices (no tiny edges), and, for the
  follow_subject seam style, cuts that start in a concave corner of the shape.

Splits are made on the shared-edge graph itself: the edges the cut lands on
are split exactly (lines, arcs, bulge polylines, cubics), the cut becomes a
new straight edge, and the faces are re-traced, so every seam stays stored
once and both neighbors match by construction.
"""

from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass, field

import shapely
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import split as shp_split

from .check import inscribed_width, slenderness
from .determinism import id_sort_key
from .geometry import _cubic, arc_params, bulge_arc, endpoints, flatten, loop_area, loop_points
from .issues import Issue, warning
from .models.config import FabricationRules
from .models.graph import ArcGeom, CubicGeom, Edge, LineGeom, PolylineGeom
from .models.pieces import Panel, Piece, PieceFile
from .models.planar import PlanarMap

Pt = tuple[float, float]

LARGE_AREA_FRACTION = 0.5  # same threshold as the stage-7 large_area risk factor
GOOD_ANGLE_DEG = 75.0
SNAP_MM = 0.75  # cut endpoints this close to a vertex use the vertex
POSITIONS = [0.5, 0.45, 0.55, 0.4, 0.6, 0.35, 0.65, 0.3, 0.7, 0.25, 0.75]
TILTS_DEG = [0, 8, -8, 16, -16, 24, -24, 32, -32]
DECIMALS = 4
MAX_VALIDATED = 80  # candidates checked with the expensive tests, best-ranked first


@dataclass
class SegmentReport:
    cuts: int = 0
    regions_split: int = 0
    unsplittable: list[str] = field(default_factory=list)
    issues: list[Issue] = field(default_factory=list)


@dataclass
class _Face:
    id: str
    glaze: str
    region: str
    part: str
    boundary: list[tuple[str, int]]
    holes: list[list[tuple[str, int]]]


class _Graph:
    def __init__(self, model, tol: float):
        """From a planar map (regions) or a piece file (pieces)."""
        self.tol = tol
        self.vertices: dict[str, Pt] = {k: (float(v[0]), float(v[1])) for k, v in model.vertices.items()}
        self.edges: dict[str, Edge] = {e.id: e for e in model.edges}
        if isinstance(model, PlanarMap):
            faces = [(r.id, r.glaze, r.label or r.id, r.part, r.boundary, r.holes) for r in model.regions]
        else:
            faces = [(p.id, p.glaze, p.region, "border" if p.region.startswith("border") else "design", p.boundary, p.holes) for p in model.pieces]
        self.faces: dict[str, _Face] = {
            fid: _Face(fid, glaze, region, part, [tuple(x) for x in b], [[tuple(x) for x in h] for h in holes])
            for fid, glaze, region, part, b, holes in faces
        }
        self._v = max((int(k.split("-")[1]) for k in self.vertices), default=0)
        self._e = max((int(k.split("-")[1]) for k in self.edges), default=0)
        self._f = 0

    # ---- ids
    def new_vertex(self, p: Pt) -> str:
        self._v += 1
        vid = f"V-{self._v:04d}"
        self.vertices[vid] = (round(p[0], DECIMALS), round(p[1], DECIMALS))
        return vid

    def new_edge(self, a: str, b: str, geom) -> str:
        self._e += 1
        eid = f"E-{self._e:04d}"
        self.edges[eid] = Edge.model_validate({"id": eid, "from": a, "to": b, "geom": geom})
        return eid

    def new_face_id(self) -> str:
        self._f += 1
        return f"F-{self._f:05d}"

    # ---- geometry
    def edge_pts(self, eid: str) -> list[Pt]:
        return flatten(self.edges[eid], self.vertices, self.tol)

    def polygon(self, f: _Face) -> Polygon:
        return Polygon(
            loop_points(f.boundary, self.edges, self.vertices, self.tol),
            [loop_points(h, self.edges, self.vertices, self.tol) for h in f.holes],
        )

    def face_vertices(self, f: _Face) -> set[str]:
        out = set()
        for loop in [f.boundary, *f.holes]:
            for eid, _ in loop:
                e = self.edges[eid]
                out.update((e.from_, e.to))
        return out

    def degree(self) -> dict[str, int]:
        deg: dict[str, int] = defaultdict(int)
        for e in self.edges.values():
            deg[e.from_] += 1
            deg[e.to] += 1
        return deg


# --------------------------------------------------------------------------
# Splitting an edge at a point
# --------------------------------------------------------------------------


def _line_geom():
    return {"type": "line"}


def _arc_geom_from_bulge(a: Pt, b: Pt, bulge: float) -> dict:
    (cx, cy), _, _, _ = bulge_arc(a, b, bulge)
    return {"type": "arc", "center": [cx, cy], "ccw": bulge > 0}


def _poly_geom(pts: list[Pt], bulges: list[float]) -> dict:
    """Geometry for a run of points (first and last are the end vertices)."""
    if len(pts) == 2:
        return _line_geom() if bulges[0] == 0 else _arc_geom_from_bulge(pts[0], pts[1], bulges[0])
    return {"type": "polyline", "points": [list(p) for p in pts[1:-1]], "bulges": bulges}


def _closest_on_segment(a: Pt, b: Pt, p: Pt) -> tuple[Pt, float]:
    ax, ay = a
    dx, dy = b[0] - ax, b[1] - ay
    L2 = dx * dx + dy * dy
    t = 0.0 if L2 == 0 else max(0.0, min(1.0, ((p[0] - ax) * dx + (p[1] - ay) * dy) / L2))
    return (ax + t * dx, ay + t * dy), t


def _closest_on_bulge(a: Pt, b: Pt, bulge: float, p: Pt) -> tuple[Pt, float, float]:
    """Closest point on a bulge arc, the sweep from a to it, and the full sweep."""
    (cx, cy), r, a0, sweep = bulge_arc(a, b, bulge)
    ang = math.atan2(p[1] - cy, p[0] - cx)
    s = ang - a0
    if sweep > 0:
        s %= 2 * math.pi
        s = min(s, sweep) if s <= sweep + (2 * math.pi - sweep) / 2 else 0.0
    else:
        s = -((-s) % (2 * math.pi))
        s = max(s, sweep) if s >= sweep - (2 * math.pi + sweep) / 2 else 0.0
    return (cx + r * math.cos(a0 + s), cy + r * math.sin(a0 + s)), s, sweep


def split_edge_geoms(e: Edge, vertices: dict, p: Pt) -> tuple[Pt, dict, dict]:
    """Exact point on the edge nearest p, and the geometries of the two halves (from→q, q→to)."""
    a, b = endpoints(e, vertices)
    g = e.geom
    if isinstance(g, LineGeom):
        q, _ = _closest_on_segment(a, b, p)
        return q, _line_geom(), _line_geom()
    if isinstance(g, ArcGeom):
        cx, cy, r, a0, sweep = arc_params(e, vertices)
        bulge = math.tan(sweep / 4)
        q, s, _ = _closest_on_bulge(a, b, bulge, p)
        return q, {"type": "arc", "center": list(g.center), "ccw": g.ccw}, {"type": "arc", "center": list(g.center), "ccw": g.ccw}
    if isinstance(g, PolylineGeom):
        pts = [a] + [(float(x), float(y)) for x, y in g.points] + [b]
        best = None
        for k in range(len(pts) - 1):
            if g.bulges[k] == 0:
                q, _ = _closest_on_segment(pts[k], pts[k + 1], p)
                parts = (0.0, 0.0)
            else:
                q, s, sweep = _closest_on_bulge(pts[k], pts[k + 1], g.bulges[k], p)
                parts = (math.tan(s / 4), math.tan((sweep - s) / 4))
            d = math.dist(q, p)
            if best is None or d < best[0]:
                best = (d, k, q, parts)
        _, k, q, (b1, b2) = best
        bul = list(g.bulges)
        # Landing on an existing interior point: split there, or the halves get a zero-length segment
        if k + 1 < len(pts) - 1 and math.dist(q, pts[k + 1]) < 1e-9:
            return pts[k + 1], _poly_geom(pts[: k + 2], bul[: k + 1]), _poly_geom(pts[k + 1 :], bul[k + 1 :])
        if k > 0 and math.dist(q, pts[k]) < 1e-9:
            return pts[k], _poly_geom(pts[: k + 1], bul[:k]), _poly_geom(pts[k:], bul[k:])
        first = pts[: k + 1] + [q]
        second = [q] + pts[k + 1 :]
        return q, _poly_geom(first, bul[:k] + [b1]), _poly_geom(second, [b2] + bul[k + 1 :])
    if isinstance(g, CubicGeom):
        c1, c2 = tuple(g.c1), tuple(g.c2)
        ts = [i / 400 for i in range(401)]
        t = min(ts, key=lambda t: math.dist(_cubic(a, c1, c2, b, t)[0], p))
        for _ in range(20):  # refine by golden-section-free bisection on the distance
            lo, hi = max(0.0, t - 1 / 400), min(1.0, t + 1 / 400)
            t = min((lo + (hi - lo) * i / 20 for i in range(21)), key=lambda t: math.dist(_cubic(a, c1, c2, b, t)[0], p))
        q = _cubic(a, c1, c2, b, t)[0]

        def lerp(u, v, s):
            return (u[0] + (v[0] - u[0]) * s, u[1] + (v[1] - u[1]) * s)

        p01, p12, p23 = lerp(a, c1, t), lerp(c1, c2, t), lerp(c2, b, t)
        p012, p123 = lerp(p01, p12, t), lerp(p12, p23, t)
        return q, {"type": "cubic", "c1": list(p01), "c2": list(p012)}, {"type": "cubic", "c1": list(p123), "c2": list(p23)}
    raise TypeError(type(g))


def split_edge(G: _Graph, eid: str, p: Pt) -> str:
    """Insert a vertex on edge eid near p; every face loop using the edge is updated. Returns the vertex id."""
    e = G.edges[eid]
    q, g1, g2 = split_edge_geoms(e, G.vertices, p)
    v = G.new_vertex(q)
    q = G.vertices[v]
    # arcs: the rounded vertex must stay on the circle; tiny drift is within the output precision
    e1 = G.new_edge(e.from_, v, g1)
    e2 = G.new_edge(v, e.to, g2)
    del G.edges[eid]
    for f in G.faces.values():
        for loop in [f.boundary, *f.holes]:
            for i, (x, d) in enumerate(loop):
                if x == eid:
                    loop[i : i + 1] = [(e1, 1), (e2, 1)] if d == 1 else [(e2, -1), (e1, -1)]
                    break
    return v


# --------------------------------------------------------------------------
# Re-tracing a face after adding cut edges
# --------------------------------------------------------------------------


def _direction(G: _Graph, eid: str, d: int, at_start: bool) -> float:
    """Direction of travel leaving the start vertex (at_start) or arriving at the end vertex, for half-edge (eid, d)."""
    pts = G.edge_pts(eid)
    if d == -1:
        pts = pts[::-1]
    if at_start:
        a = pts[0]
        b = next((q for q in pts[1:] if math.dist(q, a) > 1e-9), pts[-1])
        # look a little further along for a stable tangent
        far = next((q for q in pts[1:] if math.dist(q, a) >= 0.2), b)
        return math.atan2(far[1] - a[1], far[0] - a[0])
    z = pts[-1]
    far = next((q for q in reversed(pts[:-1]) if math.dist(q, z) >= 0.2), pts[-2])
    return math.atan2(z[1] - far[1], z[0] - far[0])


def _retrace(G: _Graph, f: _Face, cuts: list[str]) -> list[tuple[list, list]]:
    """New faces (outer loop, holes) from f's loops plus cut edges walked both ways."""
    half = [h for loop in [f.boundary, *f.holes] for h in loop] + [(c, 1) for c in cuts] + [(c, -1) for c in cuts]

    def start(h):
        e = G.edges[h[0]]
        return e.from_ if h[1] == 1 else e.to

    def end(h):
        e = G.edges[h[0]]
        return e.to if h[1] == 1 else e.from_

    out_at: dict[str, list] = defaultdict(list)
    for h in half:
        out_at[start(h)].append(h)
    leave = {h: _direction(G, h[0], h[1], True) for h in half}
    arrive = {h: _direction(G, h[0], h[1], False) for h in half}

    def nxt(h):
        back = arrive[h] + math.pi
        twin = (h[0], -h[1])
        best, best_cw = None, None
        for c in out_at[end(h)]:
            cw = (back - leave[c]) % (2 * math.pi)
            if c == twin or cw < 1e-9:
                cw = 2 * math.pi
            if best is None or cw < best_cw:
                best, best_cw = c, cw
        return best

    used: set = set()
    loops = []
    for h in half:
        if h in used:
            continue
        loop, cur = [], h
        while cur not in used:
            used.add(cur)
            loop.append(cur)
            cur = nxt(cur)
        loops.append(loop)
    outers = [l for l in loops if loop_area(l, G.edges, G.vertices) > 0]
    holes = [l for l in loops if loop_area(l, G.edges, G.vertices) <= 0]
    result = [(o, []) for o in outers]
    polys = [Polygon(loop_points(o, G.edges, G.vertices, G.tol)) for o in outers]
    for hl in holes:
        p = Point(G.vertices[start(hl[0])])
        k = next((i for i, poly in enumerate(polys) if poly.buffer(1e-6).contains(p)), None)
        if k is None:
            raise ValueError("a hole loop is outside every new face")
        result[k][1].append(hl)
    return result


# --------------------------------------------------------------------------
# Choosing a cut
# --------------------------------------------------------------------------


@dataclass
class _Cut:
    score: float
    segments: list[tuple[Pt, Pt]]
    parts: list[Polygon]


def _needs_split(poly: Polygon, rules: FabricationRules) -> bool:
    L, W = _mrr(poly)
    return (
        len(poly.interiors) > 0  # a tile may not enclose another: cut through each island
        or L > rules.max_piece_size_mm
        or (W > 0 and L / W > rules.max_aspect_ratio)
        or slenderness(poly) > rules.max_aspect_ratio  # curved strips too
        or poly.area > LARGE_AREA_FRACTION * rules.max_piece_size_mm**2
    )


def _mrr(poly) -> tuple[float, float]:
    rect = poly.minimum_rotated_rectangle
    if rect.geom_type != "Polygon":
        return (poly.length / 2, 0.0)
    c = list(rect.exterior.coords)
    a, b = math.dist(c[0], c[1]), math.dist(c[1], c[2])
    return (max(a, b), min(a, b))


def _long_axis(poly) -> tuple[Pt, float, float]:
    """(center, angle of the long axis, its length) from the minimum rotated rectangle."""
    rect = poly.minimum_rotated_rectangle
    c = list(rect.exterior.coords)
    e1 = (c[1][0] - c[0][0], c[1][1] - c[0][1])
    e2 = (c[2][0] - c[1][0], c[2][1] - c[1][1])
    long = e1 if math.hypot(*e1) >= math.hypot(*e2) else e2
    cen = rect.centroid
    return (cen.x, cen.y), math.atan2(long[1], long[0]), math.hypot(*long)


def _boundary_angle(poly: Polygon, p: Pt, direction: float) -> float:
    """Angle (degrees, 0–90) between a cut direction and the outline where the cut meets it."""
    ring = min([poly.exterior, *poly.interiors], key=lambda r: r.distance(Point(p)))
    s = ring.project(Point(p))
    L = ring.length
    a = ring.interpolate((s - 0.5) % L)
    b = ring.interpolate((s + 0.5) % L)
    t = math.atan2(b.y - a.y, b.x - a.x)
    diff = abs(((direction - t) + math.pi / 2) % math.pi - math.pi / 2)
    return math.degrees(diff)


def _candidates(poly: Polygon, rules: FabricationRules, style: str, vertex_pts: list[Pt], reflex: list[Pt]) -> list[_Cut]:
    (cx, cy), ang, L = _long_axis(poly)
    _, W = _mrr(poly)
    diag = math.hypot(*(lambda b: (b[2] - b[0], b[3] - b[1]))(poly.bounds)) + 10
    w = rules.min_feature_width_mm
    lines: list[tuple[Pt, float]] = []
    ux, uy = math.cos(ang), math.sin(ang)
    for f in POSITIONS:
        px, py = cx + (f - 0.5) * L * ux, cy + (f - 0.5) * L * uy
        if style == "regular":
            for a in (0.0, math.pi / 2):
                lines.append(((px, py), a))
            lines.append(((px, py), ang + math.pi / 2))
        else:
            for t in TILTS_DEG:
                lines.append(((px, py), ang + math.pi / 2 + math.radians(t)))
    if style != "regular":
        # cuts out of concave corners, in a fan of directions
        for r in reflex:
            for t in range(0, 180, 15):
                lines.append((r, math.radians(t)))
        # cuts square to the outline, all around it: these cross curved bands the right way
        ring = poly.exterior
        step = max(ring.length / 48, rules.min_feature_width_mm)
        s = step / 2
        while s < ring.length:
            a, b = ring.interpolate(s - 1.0), ring.interpolate(s + 1.0)
            p = ring.interpolate(s)
            lines.append(((p.x, p.y), math.atan2(b.y - a.y, b.x - a.x) + math.pi / 2))
            s += step
    out: list[_Cut] = []
    seen = set()
    for (px, py), a in lines:
        key = (round(px, 2), round(py, 2), round(a % math.pi, 3))
        if key in seen:
            continue
        seen.add(key)
        dx, dy = math.cos(a) * diag, math.sin(a) * diag
        line = LineString([(px - dx, py - dy), (px + dx, py + dy)])
        inter = poly.intersection(line)
        all_segs = [g for g in getattr(inter, "geoms", [inter]) if g.geom_type == "LineString" and g.length > 1e-6]
        if not all_segs:
            continue
        # The whole line (needed to cut a ring in two), and each single chord of it (concave shapes)
        options = [all_segs] + ([[s] for s in all_segs] if len(all_segs) > 1 else [])
        for segs in options:
            cutter = line if segs is all_segs else _extend(segs[0], 1e-3)
            try:
                parts = [g for g in shp_split(poly, cutter).geoms if g.area > 1e-6]
            except (ValueError, shapely.errors.GEOSException):
                continue
            if len(parts) != 2:
                continue
            cut = _score(poly, segs, parts, a, W, rules, style, vertex_pts, reflex)
            if cut is not None:
                out.append(cut)
    out.sort(key=lambda c: (c.score, c.segments))
    return out


def _extend(seg: LineString, d: float) -> LineString:
    (x0, y0), (x1, y1) = seg.coords[0], seg.coords[-1]
    L = math.dist((x0, y0), (x1, y1))
    ux, uy = (x1 - x0) / L, (y1 - y0) / L
    return LineString([(x0 - ux * d, y0 - uy * d), (x1 + ux * d, y1 + uy * d)])


def _residue(poly: Polygon, w: float):
    """What an opening at the feature width removes: narrow necks, slivers and thin tips."""
    opened = poly.buffer(-w / 2, quad_segs=16).buffer(w / 2, quad_segs=16)
    return opened, poly.difference(opened)


def _new_neck(part: Polygon, w: float, existing) -> bool:
    """True if the part has a narrow bit (deeper than a third of the width) that its region did not already have."""
    opened, residue = _residue(part, w)
    if opened.is_empty:
        return True
    near_old = existing.buffer(0.5) if existing is not None and not existing.is_empty else None
    for comp in getattr(residue, "geoms", [residue]):
        if comp.geom_type != "Polygon" or comp.area < 1e-3:
            continue
        if near_old is not None:
            comp = comp.difference(near_old)
            if comp.is_empty or comp.area < 1e-3:
                continue
        pts = [c for g in getattr(comp, "geoms", [comp]) if g.geom_type == "Polygon" for c in g.exterior.coords]
        if max((opened.distance(Point(x, y)) for x, y in pts), default=0.0) > 0.3 * w:
            return True
    return False


def _score(poly, segs, parts, a, W, rules, style, vertex_pts, reflex, existing=None) -> _Cut | None:
    """Cheap tests and a ranking score; `_valid` runs the expensive tests on the best-ranked cuts only."""
    w = rules.min_feature_width_mm
    for part in parts:
        if part.area < rules.min_piece_area_mm2 or _mrr(part)[1] < rules.min_piece_width_mm:
            return None
    cut_len = sum(s.length for s in segs)
    ends = [tuple(c) for s in segs for c in (s.coords[0], s.coords[-1])]
    angles = [_boundary_angle(poly, e, a) for e in ends]
    worst = min(angles)
    score = cut_len / max(W, 1e-6)
    score += sum(max(0.0, 90 - x) / 30 for x in angles) * 0.5
    if worst < GOOD_ANGLE_DEG:
        score += 3.0 + (GOOD_ANGLE_DEG - worst) / 10
    a1, a2 = parts[0].area, parts[1].area
    score += 0.6 * abs(math.log(a1 / a2))
    # prefer compact parts: slender ones would need more cuts, and pieces that stay slender fail stage 7.
    # P²/(4A) − 2 is about length/width for a strip, and cheap.
    score += 0.4 * sum(max(0.0, part.length**2 / (4 * part.area) - 2 - 0.75 * rules.max_aspect_ratio) for part in parts)
    for e in ends:
        dmin = min((math.dist(e, v) for v in vertex_pts), default=math.inf)
        if SNAP_MM < dmin < w:
            score += 1.5 * (1 - dmin / w)
    if style != "regular" and any(min((math.dist(e, r) for r in reflex), default=math.inf) <= SNAP_MM for e in ends):
        score -= 0.8
    return _Cut(round(score, 6), [(tuple(s.coords[0]), tuple(s.coords[-1])) for s in segs], parts)


def _valid(cut: _Cut, rules: FabricationRules, existing) -> bool:
    """The expensive tests: no part thinner than the minimum piece width (the widest circle that fits),
    no part narrower than the feature width everywhere, and no new narrow neck (the test stage 7 applies)."""
    w = rules.min_feature_width_mm
    for part in cut.parts:
        if inscribed_width(part) < rules.min_piece_width_mm:
            return False
        if _new_neck(part, w, existing):
            return False
    return True


def _reflex_points(poly: Polygon) -> list[Pt]:
    out = []
    for ring, sign in [(poly.exterior, 1), *[(r, -1) for r in poly.interiors]]:
        cs = list(ring.coords)[:-1]
        n = len(cs)
        orient = 1 if shapely.LinearRing(cs).is_ccw else -1
        for i in range(n):
            a, b, c = cs[i - 1], cs[i], cs[(i + 1) % n]
            cross = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
            turn = math.degrees(math.atan2(cross, (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1])))
            if orient * sign * turn < -25:  # a real corner turning the "wrong" way
                out.append((round(b[0], 6), round(b[1], 6)))
    return out


def _endpoint_vertex(G: _Graph, f: _Face, p: Pt) -> str:
    verts = sorted(G.face_vertices(f))
    near = min(verts, key=lambda v: (math.dist(G.vertices[v], p), v))
    if math.dist(G.vertices[near], p) <= SNAP_MM:
        return near
    best = None
    for loop in [f.boundary, *f.holes]:
        for eid, _ in loop:
            d = LineString(G.edge_pts(eid)).distance(Point(p))
            if best is None or d < best[0]:
                best = (d, eid)
    return split_edge(G, best[1], p)


def _apply_cut(G: _Graph, fid: str, cut: _Cut) -> list[str]:
    f = G.faces[fid]
    cut_edges = []
    for a, b in cut.segments:
        va = _endpoint_vertex(G, G.faces[fid], a)
        vb = _endpoint_vertex(G, G.faces[fid], b)
        if va == vb:
            raise ValueError("cut collapsed to a point")
        cut_edges.append(G.new_edge(va, vb, _line_geom()))
    f = G.faces[fid]
    new = _retrace(G, f, cut_edges)
    del G.faces[fid]
    ids = []
    for outer, holes in new:
        nid = G.new_face_id()
        G.faces[nid] = _Face(nid, f.glaze, f.region, f.part, outer, holes)
        ids.append(nid)
    return ids


def merge_faces(G: _Graph, a: str, b: str) -> str:
    """Join two faces that share edges; the shared edges disappear. Returns the new face id."""
    fa, fb = G.faces[a], G.faces[b]
    ea = {eid for loop in [fa.boundary, *fa.holes] for eid, _ in loop}
    eb = {eid for loop in [fb.boundary, *fb.holes] for eid, _ in loop}
    shared = ea & eb
    if not shared:
        raise ValueError(f"{a} and {b} do not touch")
    keep = [h for f in (fa, fb) for loop in [f.boundary, *f.holes] for h in loop if h[0] not in shared]
    tmp = _Face("tmp", fa.glaze, fa.region, fa.part, keep, [])
    new = _retrace(G, tmp, [])
    if len(new) != 1:
        raise ValueError("merged shape is not a single piece")
    for eid in shared:
        del G.edges[eid]
    del G.faces[a], G.faces[b]
    nid = G.new_face_id()
    outer, holes = new[0]
    G.faces[nid] = _Face(nid, fa.glaze, fa.region, fa.part, outer, holes)
    return nid


# --------------------------------------------------------------------------
# Panels and output
# --------------------------------------------------------------------------


def _panels(polys: dict[str, Polygon], canvas: tuple[float, float, float, float], size: float) -> tuple[list[Panel], dict[str, str]]:
    x0, y0, x1, y1 = canvas
    cols = max(1, math.ceil((x1 - x0) / size - 1e-9))
    rows = max(1, math.ceil((y1 - y0) / size - 1e-9))
    cw, ch = (x1 - x0) / cols, (y1 - y0) / rows
    cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
    cells = []
    for r in range(rows):  # row A is the top row
        for c in range(cols):
            pid = f"{chr(65 + r)}{c + 1}"
            mx, my = x0 + (c + 0.5) * cw, y1 - (r + 0.5) * ch
            cells.append((round(math.hypot(mx - cx, my - cy), 6), pid, (c, r)))
    cells.sort()
    panels = [Panel(id=pid, order=i) for i, (_, pid, _) in enumerate(cells)]
    where = {}
    for fid, poly in polys.items():
        p = poly.representative_point()
        c = min(cols - 1, max(0, int((p.x - x0) / cw)))
        r = min(rows - 1, max(0, int((y1 - p.y) / ch)))
        where[fid] = f"{chr(65 + r)}{c + 1}"
    return panels, where


def segment(pm: PlanarMap, rules: FabricationRules, seam_style: str, joint_clearance_mm: float, panel_size_mm: float = 300.0) -> tuple[PieceFile, SegmentReport]:
    tol = rules.chord_tolerance_mm
    G = _Graph(pm, tol)
    rep = SegmentReport()
    queue = sorted(G.faces, key=id_sort_key)
    split_regions = set()
    guard = 0
    while queue:
        fid = queue.pop(0)
        guard += 1
        if guard > 20000:
            raise RuntimeError("segmentation did not converge")
        f = G.faces[fid]
        poly = G.polygon(f)
        if not _needs_split(poly, rules):
            continue
        deg = G.degree()
        verts = [G.vertices[v] for v in G.face_vertices(f) if deg[v] >= 3]
        cands = _candidates(poly, rules, seam_style, verts, _reflex_points(poly))
        existing = _residue(poly, rules.min_feature_width_mm)[1]
        applied = None
        tried = 0
        for cut in cands[:MAX_VALIDATED]:
            if not _valid(cut, rules, existing):
                continue
            tried += 1
            if tried > 12:
                break
            snapshot = (dict(G.vertices), dict(G.edges), {k: _Face(v.id, v.glaze, v.region, v.part, list(v.boundary), [list(h) for h in v.holes]) for k, v in G.faces.items()}, G._v, G._e, G._f)
            try:
                applied = _apply_cut(G, fid, cut)
                if len(applied) != 2 or any(not G.polygon(G.faces[n]).is_valid for n in applied):
                    raise ValueError("cut did not give two valid pieces")
                break
            except Exception:  # any failure to make this cut: undo it and try the next candidate
                G.vertices, G.edges, G.faces, G._v, G._e, G._f = snapshot
                applied = None
        if applied is None:
            rep.unsplittable.append(f.region)
            rep.issues.append(warning(f.region, "could not find a clean cut; this part stays too big or too long"))
            continue
        rep.cuts += 1
        split_regions.add(f.region)
        queue = applied + queue
    rep.regions_split = len(split_regions)
    return to_piece_file(G, pm.generator, joint_clearance_mm, panel_size_mm), rep


def to_piece_file(G: _Graph, generator, joint_clearance_mm: float, panel_size_mm: float) -> PieceFile:
    """Piece ids in reading order (top to bottom, left to right, design before border), panels, neighbors, areas."""
    used_vertices = {v for e in G.edges.values() for v in (e.from_, e.to)}
    G.vertices = {k: v for k, v in G.vertices.items() if k in used_vertices}
    polys = {fid: G.polygon(f) for fid, f in G.faces.items()}

    def key(fid):
        f = G.faces[fid]
        p = polys[fid].representative_point()
        return (f.part == "border", -round(p.y, 1), round(p.x, 1), fid)

    order = sorted(G.faces, key=key)
    pid = {fid: f"P-{i:03d}" for i, fid in enumerate(order, 1)}
    canvas = shapely.union_all(list(polys.values())).bounds
    panels, panel_of = _panels(polys, canvas, panel_size_mm)
    users: dict[str, list[str]] = defaultdict(list)
    for fid, f in G.faces.items():
        for loop in [f.boundary, *f.holes]:
            for eid, _ in loop:
                users[eid].append(fid)
    pieces = []
    for fid in order:
        f = G.faces[fid]
        nb = sorted({pid[o] for loop in [f.boundary, *f.holes] for eid, _ in loop for o in users[eid] if o != fid}, key=id_sort_key)
        area = loop_area(f.boundary, G.edges, G.vertices) + sum(loop_area(h, G.edges, G.vertices) for h in f.holes)
        pieces.append(
            Piece(
                id=pid[fid],
                glaze=f.glaze,
                region=f.region,
                panel=panel_of[fid],
                boundary=[list(h) for h in f.boundary],
                holes=[[list(h) for h in l] for l in f.holes],
                neighbors=nb,
                area_mm2=round(area, DECIMALS),
            )
        )
    used_panels = {p.panel for p in pieces}
    pf = PieceFile(
        kind="pieces",
        schema_version=2,
        joint_clearance_mm=joint_clearance_mm,
        generator=generator,
        panels=[p for p in panels if p.id in used_panels],
        vertices={k: list(v) for k, v in G.vertices.items()},
        edges=list(G.edges.values()),
        pieces=pieces,
    )
    return pf.canonical()
