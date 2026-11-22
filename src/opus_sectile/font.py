"""A tiny stroke font for piece IDs (P-017, P-017-S1, R-004) and a double arrow.

Glyphs are polylines on a 4 × 6 grid, thickened to a printable stroke, so IDs
need no font files and come out identical everywhere. S is drawn round so it
never reads as 5.
"""

from __future__ import annotations

import shapely
from shapely.affinity import scale as _scale
from shapely.affinity import translate
from shapely.geometry import LineString

_S = [(4, 5), (3, 6), (1, 6), (0, 5), (0, 4), (1, 3), (3, 3), (4, 2), (4, 1), (3, 0), (1, 0), (0, 1)]

GLYPHS: dict[str, list[list[tuple[float, float]]]] = {
    "0": [[(0, 0), (4, 0), (4, 6), (0, 6), (0, 0)], [(0, 0), (4, 6)]],
    "1": [[(1, 5), (2, 6), (2, 0)], [(1, 0), (3, 0)]],
    "2": [[(0, 6), (4, 6), (4, 3), (0, 3), (0, 0), (4, 0)]],
    "3": [[(0, 6), (4, 6), (4, 0), (0, 0)], [(1, 3), (4, 3)]],
    "4": [[(0, 6), (0, 3), (4, 3)], [(3, 6), (3, 0)]],
    "5": [[(4, 6), (0, 6), (0, 3), (4, 3), (4, 0), (0, 0)]],
    "6": [[(4, 6), (0, 6), (0, 0), (4, 0), (4, 3), (0, 3)]],
    "7": [[(0, 6), (4, 6), (1, 0)]],
    "8": [[(0, 0), (4, 0), (4, 6), (0, 6), (0, 0)], [(0, 3), (4, 3)]],
    "9": [[(0, 0), (4, 0), (4, 6), (0, 6), (0, 3), (4, 3)]],
    "P": [[(0, 0), (0, 6), (4, 6), (4, 3), (0, 3)]],
    "R": [[(0, 0), (0, 6), (4, 6), (4, 3), (0, 3), (4, 0)]],
    "S": [_S],
    "-": [[(0.5, 3), (3.5, 3)]],
}
ADVANCE = 5.5  # glyph width 4 + gap


def min_stroke(nozzle_mm: float) -> float:
    return 2 * nozzle_mm


def text_geometry(text: str, height: float, stroke: float, mirror: bool = False) -> shapely.Geometry:
    """Text as polygons, centered on the origin. Unknown characters raise KeyError."""
    k = height / 6
    parts = []
    for i, ch in enumerate(text):
        for line in GLYPHS[ch]:
            pts = [((x + i * ADVANCE) * k, y * k) for x, y in line]
            parts.append(LineString(pts).buffer(stroke / 2, quad_segs=4))
    geom = shapely.union_all(parts)
    x0, y0, x1, y1 = geom.bounds
    geom = translate(geom, -(x0 + x1) / 2, -(y0 + y1) / 2)
    return _scale(geom, -1, 1, origin=(0, 0)) if mirror else geom


def text_strokes(text: str, height: float, mirror: bool = False) -> list[list[tuple[float, float]]]:
    """Text as centerline polylines, centered on the origin: for engraving along a path (CNC)."""
    k = height / 6
    lines = [[((x + i * ADVANCE) * k, y * k) for x, y in line] for i, ch in enumerate(text) for line in GLYPHS[ch]]
    xs = [x for line in lines for x, _ in line]
    ys = [y for line in lines for _, y in line]
    cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
    sx = -1 if mirror else 1
    return [[(sx * (x - cx), y - cy) for x, y in line] for line in lines]


def double_arrow(length: float, height: float, stroke: float) -> shapely.Geometry:
    """↔ along x, centered on the origin: marks the axis that must follow the slab's rolling direction."""
    h, L = height / 2, length / 2
    lines = [
        [(-L, 0), (L, 0)],
        [(-L + h, h), (-L, 0), (-L + h, -h)],
        [(L - h, h), (L, 0), (L - h, -h)],
    ]
    return shapely.union_all([LineString(l).buffer(stroke / 2, quad_segs=4) for l in lines])
