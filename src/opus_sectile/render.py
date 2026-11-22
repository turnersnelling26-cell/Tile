"""Raster previews of a layout (planar map or piece file) with Pillow: for the design check and the web UI."""

from __future__ import annotations

from PIL import Image, ImageDraw, ImageFont

from .geometry import loop_points


def render_layout(
    model,
    colors: dict[str, str],
    px_per_mm: float = 2.0,
    outlines: bool = True,
    labels: bool = False,
    fills: dict[str, str] | None = None,
    marks: list[tuple[float, float]] = (),
    max_px: int = 1600,
) -> Image.Image:
    """Front view. `colors` maps glaze → hex; `fills` (face id → hex) overrides per face."""
    edges = {e.id: e for e in model.edges}
    # Bounds from the drawn outlines: a straight canvas edge has no vertex at its corners
    outline = [p for f in model.faces for p in loop_points(f.boundary, edges, model.vertices, 0.5)]
    x0, x1 = min(p[0] for p in outline), max(p[0] for p in outline)
    y0, y1 = min(p[1] for p in outline), max(p[1] for p in outline)
    k = min(px_per_mm, max_px / max(x1 - x0, y1 - y0))
    W, H = int((x1 - x0) * k) + 2, int((y1 - y0) * k) + 2
    img = Image.new("RGB", (W, H), "white")
    d = ImageDraw.Draw(img)

    def tr(pts):
        return [((x - x0) * k + 1, (y1 - y) * k + 1) for x, y in pts]

    tol = max(0.02, 0.5 / k)
    # Larger faces first: a hole is always filled by the smaller faces inside it, drawn later.
    for f in sorted(model.faces, key=lambda f: -f.area_mm2):
        color = (fills or {}).get(f.id) or colors.get(f.glaze, "#999999")
        pts = tr(loop_points(f.boundary, edges, model.vertices, tol))
        d.polygon(pts, fill=color, outline="#1a1a1a" if outlines else None)
    if labels:
        font = ImageFont.load_default()
        import shapely

        for f in model.faces:
            poly = shapely.Polygon(loop_points(f.boundary, edges, model.vertices, tol))
            p = poly.representative_point()
            (cx, cy), = tr([(p.x, p.y)])
            d.text((cx, cy), f.id, fill="#000000", font=font, anchor="mm")
    for x, y in marks:
        (cx, cy), = tr([(x, y)])
        d.ellipse((cx - 8, cy - 8, cx + 8, cy + 8), outline="#ff00aa", width=3)
    return img
