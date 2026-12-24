"""Exact areas and deterministic flattening for line / arc / cubic edges."""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Mapping, Sequence

from .models.graph import ArcGeom, CubicGeom, Edge, PolylineGeom

Point = tuple[float, float]

# 3-point Gauss–Legendre on [0, 1]: exact for polynomials up to degree 5, and the
# area integrand of a cubic Bézier (x·y' − y·x') is degree 5.
_GL_NODES = (0.5 - 0.5 * math.sqrt(0.6), 0.5, 0.5 + 0.5 * math.sqrt(0.6))
_GL_WEIGHTS = (5 / 18, 8 / 18, 5 / 18)


def endpoints(edge: Edge, vertices: Mapping[str, Sequence[float]]) -> tuple[Point, Point]:
    p0 = vertices[edge.from_]
    p1 = vertices[edge.to]
    return (float(p0[0]), float(p0[1])), (float(p1[0]), float(p1[1]))


def arc_params(edge: Edge, vertices: Mapping[str, Sequence[float]]) -> tuple[float, float, float, float, float]:
    """(cx, cy, radius, start angle, signed sweep) for an arc edge."""
    assert isinstance(edge.geom, ArcGeom)
    (x0, y0), (x1, y1) = endpoints(edge, vertices)
    cx, cy = edge.geom.center
    r = math.hypot(x0 - cx, y0 - cy)
    a0 = math.atan2(y0 - cy, x0 - cx)
    a1 = math.atan2(y1 - cy, x1 - cx)
    two_pi = 2 * math.pi
    sweep = (a1 - a0) % two_pi if edge.geom.ccw else -((a0 - a1) % two_pi)
    return cx, cy, r, a0, sweep


def _cubic(p0: Point, c1: Point, c2: Point, p3: Point, t: float) -> tuple[Point, Point]:
    u = 1 - t
    b = (
        u**3 * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t**3 * p3[0],
        u**3 * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t**3 * p3[1],
    )
    d = (
        3 * u * u * (c1[0] - p0[0]) + 6 * u * t * (c2[0] - c1[0]) + 3 * t * t * (p3[0] - c2[0]),
        3 * u * u * (c1[1] - p0[1]) + 6 * u * t * (c2[1] - c1[1]) + 3 * t * t * (p3[1] - c2[1]),
    )
    return b, d


def area_term(edge: Edge, vertices: Mapping[str, Sequence[float]]) -> float:
    """½∮(x dy − y dx) along the edge from→to. Summed around a loop: signed area."""
    (x0, y0), (x1, y1) = endpoints(edge, vertices)
    geom = edge.geom
    if isinstance(geom, ArcGeom):
        cx, cy, r, _, sweep = arc_params(edge, vertices)
        return 0.5 * (cx * (y1 - y0) - cy * (x1 - x0) + r * r * sweep)
    if isinstance(geom, CubicGeom):
        total = 0.0
        for t, w in zip(_GL_NODES, _GL_WEIGHTS):
            (x, y), (dx, dy) = _cubic((x0, y0), geom.c1, geom.c2, (x1, y1), t)
            total += w * (x * dy - y * dx)
        return 0.5 * total
    if isinstance(geom, PolylineGeom):
        return sum(bulge_area_term(a, b, bulge) for a, b, bulge in polyline_segments(edge, vertices))
    return 0.5 * (x0 * y1 - x1 * y0)


def flatten(edge: Edge, vertices: Mapping[str, Sequence[float]], chord_tol: float) -> list[Point]:
    """Points along the edge from→to, deviating from the true curve by at most chord_tol."""
    p0, p1 = endpoints(edge, vertices)
    geom = edge.geom
    if isinstance(geom, ArcGeom):
        cx, cy, r, a0, sweep = arc_params(edge, vertices)
        if r <= chord_tol:
            return [p0, p1]
        max_step = 2 * math.acos(max(-1.0, 1 - chord_tol / r))
        n = max(1, math.ceil(abs(sweep) / max_step))
        pts = [(cx + r * math.cos(a0 + sweep * i / n), cy + r * math.sin(a0 + sweep * i / n)) for i in range(n + 1)]
        pts[0], pts[-1] = p0, p1
        return pts
    if isinstance(geom, CubicGeom):
        c1, c2 = geom.c1, geom.c2
        m = max(
            math.hypot(p0[0] - 2 * c1[0] + c2[0], p0[1] - 2 * c1[1] + c2[1]),
            math.hypot(c1[0] - 2 * c2[0] + p1[0], c1[1] - 2 * c2[1] + p1[1]),
        )
        # Uniform steps: error ≤ 3·m / (4·n²)
        n = max(1, math.ceil(math.sqrt(3 * m / (4 * chord_tol))))
        pts = [_cubic(p0, c1, c2, p1, i / n)[0] for i in range(n + 1)]
        pts[0], pts[-1] = p0, p1
        return pts
    if isinstance(geom, PolylineGeom):
        pts = [p0]
        for a, b, bulge in polyline_segments(edge, vertices):
            pts.extend(flatten_bulge(a, b, bulge, chord_tol)[1:])
        return pts
    return [p0, p1]


# --------------------------------------------------------------------------
# Bulge segments (polyline edges)
# --------------------------------------------------------------------------


def polyline_segments(edge: Edge, vertices) -> list[tuple[Point, Point, float]]:
    assert isinstance(edge.geom, PolylineGeom)
    p0, p1 = endpoints(edge, vertices)
    pts = [p0] + [(float(x), float(y)) for x, y in edge.geom.points] + [p1]
    return [(pts[i], pts[i + 1], edge.geom.bulges[i]) for i in range(len(pts) - 1)]


def bulge_arc(a: Point, b: Point, bulge: float) -> tuple[Point, float, float, float]:
    """(center, radius, start angle, signed sweep) of a bulge segment; bulge must be non-zero."""
    theta = 4 * math.atan(bulge)
    chord = math.dist(a, b)
    r = chord / (2 * math.sin(abs(theta) / 2))
    mx, my = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2
    ux, uy = (b[0] - a[0]) / chord, (b[1] - a[1]) / chord
    d = r * math.cos(abs(theta) / 2) * (1 if bulge > 0 else -1)
    cx, cy = mx - uy * d, my + ux * d  # left normal for counter-clockwise arcs
    a0 = math.atan2(a[1] - cy, a[0] - cx)
    return (cx, cy), r, a0, theta


def bulge_area_term(a: Point, b: Point, bulge: float) -> float:
    line = 0.5 * (a[0] * b[1] - b[0] * a[1])
    if bulge == 0:
        return line
    theta = 4 * math.atan(bulge)
    r = math.dist(a, b) / (2 * math.sin(abs(theta) / 2))
    segment = 0.5 * r * r * (abs(theta) - math.sin(abs(theta)))
    return line + math.copysign(segment, bulge)


def flatten_bulge(a: Point, b: Point, bulge: float, chord_tol: float) -> list[Point]:
    if bulge == 0:
        return [a, b]
    (cx, cy), r, a0, sweep = bulge_arc(a, b, bulge)
    if r <= chord_tol:
        return [a, b]
    max_step = 2 * math.acos(max(-1.0, 1 - chord_tol / r))
    n = max(1, math.ceil(abs(sweep) / max_step))
    pts = [(cx + r * math.cos(a0 + sweep * i / n), cy + r * math.sin(a0 + sweep * i / n)) for i in range(n + 1)]
    pts[0], pts[-1] = a, b
    return pts


def loop_area(loop: Sequence[tuple[str, int]], edges: Mapping[str, Edge], vertices) -> float:
    return sum(direction * area_term(edges[eid], vertices) for eid, direction in loop)


def loop_points(loop: Sequence[tuple[str, int]], edges: Mapping[str, Edge], vertices, chord_tol: float) -> list[Point]:
    """Closed polyline for a loop (first point not repeated at the end)."""
    out: list[Point] = []
    for eid, direction in loop:
        pts = flatten(edges[eid], vertices, chord_tol)
        if direction == -1:
            pts.reverse()
        out.extend(pts[:-1])
    return out


def polygon_area(points: Sequence[Point]) -> float:
    n = len(points)
    return 0.5 * sum(points[i][0] * points[(i + 1) % n][1] - points[(i + 1) % n][0] * points[i][1] for i in range(n))


# --------------------------------------------------------------------------
# Corners along a loop
# --------------------------------------------------------------------------


@dataclass(frozen=True)
class Corner:
    """A change of direction along a loop, seen from the face on its left.

    `turn` > 0 is a convex corner for that face, < 0 concave. `radius` is 0 for
    a sharp corner, else the arc radius. Interior angle = π − turn.
    """

    point: Point
    turn: float
    radius: float

    @property
    def convex(self) -> bool:
        return self.turn > 0

    @property
    def interior_deg(self) -> float:
        return math.degrees(math.pi - self.turn)


def loop_segments(loop: Sequence[tuple[str, int]], edges: Mapping[str, Edge], vertices, chord_tol: float) -> list[tuple[Point, Point, float]]:
    """(start, end, bulge) segments in walking order; cubics flattened, arcs exact."""
    out: list[tuple[Point, Point, float]] = []
    for eid, direction in loop:
        e = edges[eid]
        geom = e.geom
        if isinstance(geom, PolylineGeom):
            segs = polyline_segments(e, vertices)
        elif isinstance(geom, ArcGeom):
            p0, p1 = endpoints(e, vertices)
            segs = [(p0, p1, math.tan(arc_params(e, vertices)[4] / 4))]
        elif isinstance(geom, CubicGeom):
            pts = flatten(e, vertices, chord_tol)
            segs = [(pts[i], pts[i + 1], 0.0) for i in range(len(pts) - 1)]
        else:
            segs = [(*endpoints(e, vertices), 0.0)]
        if direction == -1:
            segs = [(b, a, -bulge) for a, b, bulge in reversed(segs)]
        out.extend(s for s in segs if math.dist(s[0], s[1]) > 1e-9)
    return out


def _wrap(angle: float) -> float:
    return (angle + math.pi) % (2 * math.pi) - math.pi


def loop_corners(loop, edges, vertices, chord_tol: float, min_turn: float = 1e-6) -> list[Corner]:
    segs = loop_segments(loop, edges, vertices, chord_tol)
    corners: list[Corner] = []
    n = len(segs)
    for i, (a, b, bulge) in enumerate(segs):
        theta = 4 * math.atan(bulge)
        chord = math.atan2(b[1] - a[1], b[0] - a[0])
        if bulge:
            (cx, cy), r, a0, sweep = bulge_arc(a, b, bulge)
            mid = (cx + r * math.cos(a0 + sweep / 2), cy + r * math.sin(a0 + sweep / 2))
            corners.append(Corner(mid, theta, r))
        na, nb, nbulge = segs[(i + 1) % n]
        next_start = math.atan2(nb[1] - na[1], nb[0] - na[0]) - 2 * math.atan(nbulge)
        turn = _wrap(next_start - (chord + theta / 2))
        if abs(turn) > min_turn:
            corners.append(Corner(b, turn, 0.0))
    return corners
