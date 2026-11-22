"""Preview SVGs at real scale (1 user unit = 1 mm)."""

from __future__ import annotations

import hashlib
from html import escape

import shapely

from .geometry import loop_points

RISK_COLORS = {"low": "#cfe8cf", "medium": "#f7dc8a", "high": "#f2a19a"}


def fallback_color(glaze: str) -> str:
    h = hashlib.sha256(glaze.encode()).digest()
    return "#" + "".join(f"{80 + b % 140:02x}" for b in h[:3])


def _path(points) -> str:
    return "M " + " L ".join(f"{x:.3f} {y:.3f}" for x, y in points) + " Z"


def face_point(model, face, chord_tol: float = 0.05):
    """A point inside a face, for labels."""
    edges = {e.id: e for e in model.edges}
    poly = shapely.Polygon(
        loop_points(face.boundary, edges, model.vertices, chord_tol),
        [loop_points(h, edges, model.vertices, chord_tol) for h in face.holes],
    )
    return poly.representative_point()


def layout_preview(
    model,
    title: str,
    fills: dict[str, str],
    marks: list[tuple[float, float]] = (),
    labels: dict[str, str] | None = None,
    chord_tol: float = 0.05,
) -> str:
    """Faces filled by id, edges black, junctions red, `marks` circled orange."""
    xs = [p[0] for p in model.vertices.values()]
    ys = [p[1] for p in model.vertices.values()]
    x0, y0, x1, y1 = min(xs), min(ys), max(xs), max(ys)
    w, h = x1 - x0, y1 - y0
    edges = {e.id: e for e in model.edges}
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:g}mm" height="{h:g}mm" viewBox="{x0:g} {y0:g} {w:g} {h:g}">',
        f"<title>{escape(title)}</title>",
        f'<g transform="matrix(1 0 0 -1 0 {y0 + y1:g})">',
    ]
    for f in model.faces:
        d = " ".join(_path(loop_points(l, edges, model.vertices, chord_tol)) for l in [f.boundary, *f.holes])
        fill = fills.get(f.id, "#ddd")
        out.append(f'<path id="{f.id}" d="{d}" fill="{fill}" fill-rule="evenodd"><title>{f.id} {escape(f.glaze)} {f.area_mm2:.0f} mm²</title></path>')
    out.append('<g fill="none" stroke="#111" stroke-width="0.35" stroke-linejoin="round">')
    for e in model.edges:
        pts = loop_points([(e.id, 1)], edges, model.vertices, chord_tol) + [model.vertices[e.to]]
        out.append(f'<path d="M {" L ".join(f"{x:.3f} {y:.3f}" for x, y in pts)}"><title>{e.id}</title></path>')
    out.append("</g>")
    degree: dict[str, int] = {}
    for e in model.edges:
        degree[e.from_] = degree.get(e.from_, 0) + 1
        degree[e.to] = degree.get(e.to, 0) + 1
    out.append('<g fill="#d0021b">')
    for v, (x, y) in model.vertices.items():
        if degree.get(v, 0) >= 3:
            out.append(f'<circle cx="{x:.3f}" cy="{y:.3f}" r="1.2"><title>{v} junction</title></circle>')
    out.append("</g>")
    out.append('<g fill="none" stroke="#f5a623" stroke-width="0.8">')
    for x, y in marks:
        out.append(f'<circle cx="{x:.3f}" cy="{y:.3f}" r="3"/>')
    out.append("</g></g>")
    out.append('<g font-family="sans-serif" font-size="5" text-anchor="middle" fill="#111" stroke="#fff" stroke-width="0.6" paint-order="stroke">')
    for f in model.faces:
        p = face_point(model, f)
        text = (labels or {}).get(f.id, f.id)
        lines = text.split("\n")
        for i, line in enumerate(lines):
            out.append(f'<text x="{p.x:.2f}" y="{y0 + y1 - p.y + (i - (len(lines) - 1) / 2) * 5.5:.2f}">{escape(line)}</text>')
    out.append("</g></svg>")
    return "\n".join(out) + "\n"


def planar_preview(pm, colors: dict[str, str], marks: list[tuple[float, float]] = ()) -> str:
    fills = {r.id: colors.get(r.glaze) or fallback_color(r.glaze) for r in pm.regions}
    return layout_preview(pm, f"{pm.source} — planar map", fills, marks)
