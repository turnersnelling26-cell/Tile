"""Read a flat-color design SVG into filled shapes in millimetres (y up).

Only fills matter: each filled element becomes a shape, later elements paint
over earlier ones. Curves are flattened to the chord tolerance; fill-rule
(nonzero / evenodd) and transforms are honored. Strokes are ignored — seams
must be drawn as region boundaries. Elements on a guide layer (the project
template's guides, or any layer named "Guides...") are skipped.
"""

from __future__ import annotations

import re
from dataclasses import dataclass, field
from pathlib import Path

import shapely
from shapely.geometry import LineString, Polygon, box
from shapely.ops import polygonize
from svgelements import SVG, Arc, Close, CubicBezier, Line, Move, Path as SvgPath, QuadraticBezier, Shape

from .geometry import _cubic
from .issues import Issue, error, warning

_PHYSICAL = re.compile(r"^\s*([\d.]+)\s*(mm|cm|in|pt|pc|q)\s*$", re.IGNORECASE)
_MM_PER_UNIT = {"mm": 1.0, "cm": 10.0, "in": 25.4, "pt": 25.4 / 72, "pc": 25.4 / 6, "q": 0.25}


@dataclass
class SvgShape:
    order: int
    label: str
    fill: str  # "#rrggbb"
    glaze: str | None
    geom: shapely.Geometry
    element_id: str | None = None  # Polygon or MultiPolygon, mm, y up, clipped to canvas


@dataclass
class SvgDesign:
    path: Path
    width_mm: float
    height_mm: float
    shapes: list[SvgShape] = field(default_factory=list)
    issues: list[Issue] = field(default_factory=list)


def _flatten_cubic(p0, c1, c2, p3, tol) -> list[tuple[float, float]]:
    m = max(
        ((p0[0] - 2 * c1[0] + c2[0]) ** 2 + (p0[1] - 2 * c1[1] + c2[1]) ** 2) ** 0.5,
        ((c1[0] - 2 * c2[0] + p3[0]) ** 2 + (c1[1] - 2 * c2[1] + p3[1]) ** 2) ** 0.5,
    )
    n = max(1, int(-(-((3 * m / (4 * tol)) ** 0.5) // 1)))
    return [_cubic(p0, c1, c2, p3, i / n)[0] for i in range(1, n + 1)]


def _rings(path: SvgPath, tol_px: float) -> list[list[tuple[float, float]]]:
    rings: list[list[tuple[float, float]]] = []
    current: list[tuple[float, float]] = []

    def finish():
        if len(current) >= 3:
            rings.append(list(current))

    for seg in path:
        if isinstance(seg, Move):
            finish()
            current = [(float(seg.end.x), float(seg.end.y))]
        elif isinstance(seg, Close):
            finish()
            current = []
        elif isinstance(seg, Line):
            current.append((float(seg.end.x), float(seg.end.y)))
        elif isinstance(seg, (CubicBezier, QuadraticBezier, Arc)):
            cubics = [seg] if isinstance(seg, CubicBezier) else None
            if isinstance(seg, QuadraticBezier):
                s, c, e = seg.start, seg.control, seg.end
                c1 = (s.x + 2 / 3 * (c.x - s.x), s.y + 2 / 3 * (c.y - s.y))
                c2 = (e.x + 2 / 3 * (c.x - e.x), e.y + 2 / 3 * (c.y - e.y))
                current.extend(_flatten_cubic((s.x, s.y), c1, c2, (e.x, e.y), tol_px))
                continue
            if isinstance(seg, Arc):
                cubics = list(seg.as_cubic_curves())
            for cb in cubics:
                current.extend(
                    _flatten_cubic(
                        (cb.start.x, cb.start.y),
                        (cb.control1.x, cb.control1.y),
                        (cb.control2.x, cb.control2.y),
                        (cb.end.x, cb.end.y),
                        tol_px,
                    )
                )
    finish()
    return rings


def _winding(pt: tuple[float, float], ring: list[tuple[float, float]]) -> int:
    x, y = pt
    w, n = 0, len(ring)
    for i in range(n):
        x0, y0 = ring[i]
        x1, y1 = ring[(i + 1) % n]
        side = (x1 - x0) * (y - y0) - (x - x0) * (y1 - y0)
        if y0 <= y < y1 and side > 0:
            w += 1
        elif y1 <= y < y0 and side < 0:
            w -= 1
    return w


def _fill_geometry(rings: list[list[tuple[float, float]]], evenodd: bool) -> shapely.Geometry:
    """Exact fill region of a set of rings under the SVG fill rule."""
    if len(rings) == 1:
        poly = Polygon(rings[0])
        if poly.is_valid:
            return poly
    noded = shapely.unary_union([LineString(r + [r[0]]) for r in rings])
    kept = []
    for face in polygonize(noded):
        rp = face.representative_point()
        w = sum(_winding((rp.x, rp.y), r) for r in rings)
        if (w % 2 != 0) if evenodd else (w != 0):
            kept.append(face)
    return shapely.union_all(kept) if kept else Polygon()


def _scale(svg: SVG, width_mm: float | None) -> tuple[float, list[Issue]]:
    raw = str(svg.values.get("width", ""))
    if width_mm is not None:
        return width_mm / float(svg.width), []
    m = _PHYSICAL.match(raw)
    if m:
        # Exact: the declared physical width over the width in user units.
        return float(m.group(1)) * _MM_PER_UNIT[m.group(2).lower()] / float(svg.width), []
    return 0.0, [error("svg", f"width {raw or '(missing)'} has no physical unit; set it in mm or pass --width-mm")]


INKSCAPE_LABEL = "{http://www.inkscape.org/namespaces/inkscape}label"


def is_guide(values: dict) -> bool:
    """Elements on a guide layer are never tiles: the template's own guides (data-opus-guide) and any layer
    or group the maker names starting with "guide" (for example an Inkscape layer called "Guides")."""
    if values.get("data-opus-guide"):
        return True
    label = str(values.get(INKSCAPE_LABEL) or values.get("inkscape:label") or "")
    return label.strip().lower().startswith("guide")


def load_svg(path: str | Path, chord_tol_mm: float, width_mm: float | None = None) -> SvgDesign:
    path = Path(path)
    svg = SVG.parse(str(path), reify=True, ppi=96)
    scale, issues = _scale(svg, width_mm)
    design = SvgDesign(path, float(svg.width) * scale, float(svg.height) * scale, issues=issues)
    if scale == 0:
        return design
    canvas = box(0, 0, design.width_mm, design.height_mm)
    tol_px = chord_tol_mm / scale
    order = 0
    for el in svg.elements():
        if not isinstance(el, Shape) or is_guide(el.values):
            continue
        label = f"<{el.values.get('tag', type(el).__name__.lower())}"
        if el.id:
            label += f" id={el.id}"
        label += ">"
        fill = el.fill
        if fill is None or fill.value is None:
            if el.stroke is not None and el.stroke.value is not None:
                design.issues.append(warning(label, "stroke ignored (no fill); draw seams as region edges"))
            continue
        if el.stroke is not None and el.stroke.value is not None:
            design.issues.append(warning(label, "stroke ignored; only fills are used"))
        opacity = min(float(el.values.get("fill-opacity", 1) or 1), float(el.values.get("opacity", 1) or 1))
        if fill.alpha < 255 or opacity < 1:
            design.issues.append(warning(label, "transparency ignored; fills are treated as opaque"))
        p = SvgPath(el)
        p.reify()
        rings = _rings(p, tol_px)
        if not rings:
            continue
        evenodd = str(el.values.get("fill-rule", "nonzero")).strip() == "evenodd"
        rings_mm = [[(x * scale, design.height_mm - y * scale) for x, y in r] for r in rings]
        geom = _fill_geometry(rings_mm, evenodd).intersection(canvas)
        if geom.is_empty or geom.area <= 0:
            continue
        design.shapes.append(
            SvgShape(
                order=order,
                label=label,
                fill=fill.hex[:7].lower(),
                glaze=el.values.get("data-glaze"),
                geom=geom,
                element_id=el.id or None,
            )
        )
        order += 1
    if not design.shapes:
        design.issues.append(error("svg", "no filled shapes found"))
    return design
