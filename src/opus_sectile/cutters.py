"""Stage 10 backend: printed cookie cutters pressed into a rolled slab.

Shared steps (spec): inset each piece by half the joint clearance, scale up by
the clay's measured shrinkage, apply the machine's limits, mark the ID, and
nest onto print plates grouped by glaze.

Cutter design (all sizes from the fabrication rules' `tooling` block):

- With `press_plate` (default): a plate on the print bed, walls rising to the
  wet tile thickness, so pressing until the plate meets the clay cuts through
  and sets the slab thickness. The piece ID stands up from the plate's inner
  face and is stamped into the back of the tile. The plate's outer face has
  the ID debossed with a ↔ arrow: lay the arrow along the slab's rolling
  direction (that is the axis the X shrinkage was measured on). Vent holes
  through the plate let air in so the tile releases, and take a dowel to
  push it out; they sit clear of the wall and the ID marks, spread apart.
- Without it: an open wall with a stiffening flange; no ID marks.

Orientation: the cutter is printed plate-down. Seen from above on the print
bed it matches the piece as seen from the front of the mosaic; both text
marks are mirrored so they read correctly where they are used.

Scaling is done in the piece's own frame (X = layout X), before nesting, so
rotating a cutter on the print plate never changes which way it shrinks.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np
import shapely
from shapely.affinity import rotate, scale, translate
from shapely.ops import polylabel

from . import __version__, canonical
from .font import double_arrow, min_stroke, text_geometry
from .geometry import loop_points
from .issues import Issue, error, warning
from .mesh import Layer, layered_mesh, transform, write_stl
from .models.config import ClayCalibration, FabricationRules, PrinterProfile
from .models.pieces import PieceFile
from .models.project import Project

PLATE_MARGIN_MM = 5.0
PLATE_GAP_MM = 4.0
TEXT_MARGIN_MM = 1.0
MIN_TEXT_MM = 2.5
VENT_EDGE_MM = 2.0  # from the wall's inner face to the hole's edge
VENT_TEXT_MM = 1.5  # from the ID marks to the hole's edge
VENT_GAP_MM = 3.0  # between holes
VENT_GRID_MM = 0.5


@dataclass
class Cutter:
    piece: str
    glaze: str
    tris: list
    footprint: shapely.Polygon  # local frame, mm, wet size incl. walls
    wet_outline: shapely.Polygon
    height_mm: float
    text_height_mm: float | None
    text_angle_deg: int | None
    vents: list[tuple[float, float]] = field(default_factory=list)


@dataclass
class Placement:
    piece: str
    angle_deg: float
    dx: float
    dy: float


@dataclass
class Plate:
    index: int
    placements: list[Placement] = field(default_factory=list)
    glazes: list[str] = field(default_factory=list)


@dataclass
class CutterResult:
    cutters: list[Cutter] = field(default_factory=list)
    plates: list[Plate] = field(default_factory=list)
    issues: list[Issue] = field(default_factory=list)
    scale: tuple[float, float] = (1.0, 1.0)
    wet_thickness_mm: float = 0.0
    printer: str = ""
    bed_mm: tuple[float, float] = (0.0, 0.0)
    vent_hole_mm: float = 0.0


def piece_polygon(pf: PieceFile, piece, tol: float) -> shapely.Polygon:
    edges = {e.id: e for e in pf.edges}
    return shapely.Polygon(
        loop_points(piece.boundary, edges, pf.vertices, tol),
        [loop_points(h, edges, pf.vertices, tol) for h in piece.holes],
    )


def _marks(label: str, height: float, stroke: float, angle: int):
    """(stamp, block): the mirrored ID turned by `angle`, and the ID plus a ↔ arrow along X under it."""
    text = rotate(text_geometry(label, height, stroke, mirror=True), angle, origin=(0, 0))
    tx0, ty0, tx1, ty1 = text.bounds
    arrow = double_arrow(max(tx1 - tx0, 3 * height), 0.6 * height, stroke)
    ax0, ay0, ax1, ay1 = arrow.bounds
    arrow = translate(arrow, (tx0 + tx1) / 2 - (ax0 + ax1) / 2, ty0 - 0.4 * height - ay1)
    block = shapely.union_all([text, arrow])
    bx0, by0, bx1, by1 = block.bounds
    dx, dy = -(bx0 + bx1) / 2, -(by0 + by1) / 2
    return translate(text, dx, dy), translate(block, dx, dy)


def place_marks(outline, label: str, h_max: float, nozzle: float):
    """Fit the ID and arrow inside the outline, largest text first, flat then turned.

    Returns (stamp, bottom_marks, text_height, angle) or None if even the smallest text won't fit.
    """
    inner = outline.buffer(-TEXT_MARGIN_MM)
    if inner.is_empty:
        return None
    if inner.geom_type != "Polygon":
        inner = max(inner.geoms, key=lambda g: g.area)
    # The centroid suits most shapes; polylabel (the point farthest from the edges) rescues the rest.
    centers = [c for c in (inner.centroid, polylabel(inner, tolerance=0.05)) if inner.contains(c)]
    h = h_max
    while h >= MIN_TEXT_MM - 1e-9:
        stroke = max(min_stroke(nozzle), 0.14 * h)
        for angle in (0, 90):
            stamp, block = _marks(label, h, stroke, angle)
            for center in centers:
                placed = translate(block, center.x, center.y)
                if inner.contains(placed):
                    return translate(stamp, center.x, center.y), placed, h, angle
        h = round(h - 0.5, 6)
    return None


def place_vents(outline, keepout, diameter: float, per_area: float, max_n: int) -> tuple[list[tuple[float, float]], int]:
    """Vent hole centers inside the outline, clear of the wall and of `keepout` (the ID marks).

    One hole per `per_area` mm² (at least 1, at most `max_n`). The first goes where it has the
    most room; each next one as far as possible from those already placed. Returns (centers, wanted).
    """
    if diameter <= 0:
        return [], 0
    r = diameter / 2
    wanted = max(1, min(max_n, math.ceil(outline.area / per_area)))
    usable = outline.buffer(-(VENT_EDGE_MM + r))
    if keepout is not None and not keepout.is_empty:
        usable = usable.difference(keepout.buffer(VENT_TEXT_MM + r))
    if usable.is_empty:
        return [], wanted
    x0, y0, x1, y1 = usable.bounds
    xs = np.arange(x0 + VENT_GRID_MM / 2, x1, VENT_GRID_MM)
    ys = np.arange(y0 + VENT_GRID_MM / 2, y1, VENT_GRID_MM)
    gx, gy = np.meshgrid(xs, ys)
    gx, gy = gx.ravel(), gy.ravel()
    inside = shapely.contains_xy(usable, gx, gy)
    gx, gy = gx[inside], gy[inside]
    if len(gx) == 0:
        rp = usable.representative_point()
        gx, gy = np.array([rp.x]), np.array([rp.y])
    room = shapely.distance(usable.boundary, shapely.points(gx, gy))
    chosen = [int(np.argmax(room))]
    while len(chosen) < wanted:
        d = np.min(np.hypot(gx[:, None] - gx[chosen][None, :], gy[:, None] - gy[chosen][None, :]), axis=1)
        best = int(np.argmax(d))
        if d[best] < diameter + VENT_GAP_MM:
            break
        chosen.append(best)
    return [(float(gx[i]), float(gy[i])) for i in chosen], wanted


def _holes(centers, diameter):
    return shapely.union_all([shapely.Point(x, y).buffer(diameter / 2, quad_segs=8) for x, y in centers])


def build_cutters(
    pf: PieceFile,
    project: Project,
    rules: FabricationRules,
    clay: ClayCalibration,
    printer: PrinterProfile,
) -> CutterResult:
    tooling = rules.tooling
    res = CutterResult(
        printer=printer.id,
        bed_mm=(printer.work_area_mm[0], printer.work_area_mm[1]),
        vent_hole_mm=tooling.vent_hole_mm if tooling.press_plate else 0.0,
    )
    kx, ky = clay.scale_factors()
    res.scale = (kx, ky)
    s_mean = ((clay.shrinkage_x or 0) + (clay.shrinkage_y or 0)) / 2
    wet_t = project.tile_thickness_mm / (1 - s_mean)
    res.wet_thickness_mm = wet_t
    if tooling.status == "placeholder":
        res.issues.append(warning("tooling", "cutter wall, height, plate and text sizes are placeholders (spec decision 2)"))
    if clay.status == "placeholder":
        res.issues.append(warning("clay", f"shrinkage for {clay.clay_body}/{clay.forming} is a placeholder; cutters will be the wrong size"))
    if tooling.cutter_wall_mm < printer.min_cutter_wall_mm:
        res.issues.append(error("tooling", f"cutter wall {tooling.cutter_wall_mm} mm is under {printer.id}'s minimum {printer.min_cutter_wall_mm} mm"))
        return res
    if not tooling.press_plate:
        res.issues.append(warning("tooling", "open cutters (press_plate false) carry no ID; mark tiles by hand"))
        if tooling.cutter_height_mm < wet_t + 2:
            res.issues.append(warning("tooling", f"cutter height {tooling.cutter_height_mm} mm is barely above the {wet_t:.1f} mm wet slab"))

    t = tooling.cutter_wall_mm
    half = rules.joint_clearance_mm / 2
    for piece in pf.pieces:
        poly = piece_polygon(pf, piece, rules.chord_tolerance_mm)
        inset = poly.buffer(-half, quad_segs=16)
        if inset.is_empty or inset.geom_type != "Polygon":
            res.issues.append(error(piece.id, "piece falls apart when inset by half the clearance (too narrow somewhere)"))
            continue
        wet = scale(inset, kx, ky, origin=(0, 0))
        x0, y0, x1, y1 = wet.bounds
        wet = translate(wet, -(x0 + x1) / 2, -(y0 + y1) / 2)
        if tooling.press_plate:
            foot = wet.buffer(t, quad_segs=16)
            wall = foot.difference(wet)
            p, e, d = tooling.plate_thickness_mm, tooling.id_emboss_depth_mm, min(tooling.id_emboss_depth_mm, tooling.plate_thickness_mm / 2)
            marks = place_marks(wet, piece.id, tooling.id_text_height_mm, printer.nozzle_mm)
            keepout = marks[1] if marks else None
            vents, wanted = place_vents(wet, keepout, tooling.vent_hole_mm, tooling.vent_area_mm2, tooling.vent_holes_max)
            if wanted and not vents:
                res.issues.append(warning(piece.id, "no room for a vent hole; this tile may stick in the cutter"))
            plate = foot.difference(_holes(vents, tooling.vent_hole_mm)) if vents else foot
            if marks is None:
                res.issues.append(warning(piece.id, "ID does not fit on the cutter; mark this tile by hand"))
                layers = [Layer(0, p, plate), Layer(p, p + wet_t, wall)]
                th = ta = None
            else:
                stamp, bottom, th, ta = marks
                layers = [
                    Layer(0, d, plate.difference(bottom)),
                    Layer(d, p, plate),
                    Layer(p, p + e, wall.union(stamp)),
                    Layer(p + e, p + wet_t, wall),
                ]
            height = p + wet_t
        else:
            foot = wet.buffer(t + tooling.flange_width_mm, quad_segs=16)
            wall = wet.buffer(t, quad_segs=16).difference(wet)
            fh = tooling.flange_height_mm
            height = tooling.cutter_height_mm
            layers = [Layer(0, fh, foot.difference(wet)), Layer(fh, height, wall)]
            th = ta = None
            vents = []
        res.cutters.append(Cutter(piece.id, piece.glaze, layered_mesh(layers), foot, wet, height, th, ta, vents))

    if any(i.level == "error" for i in res.issues):
        return res
    _nest(res)
    return res


def _nest(res: CutterResult) -> None:
    """Shelf-pack footprints onto plates, glaze by glaze, largest first. Deterministic."""
    W = res.bed_mm[0] - 2 * PLATE_MARGIN_MM
    H = res.bed_mm[1] - 2 * PLATE_MARGIN_MM
    items = []
    for c in res.cutters:
        rect = c.footprint.minimum_rotated_rectangle
        cs = list(rect.exterior.coords)
        e1 = (cs[1][0] - cs[0][0], cs[1][1] - cs[0][1])
        e2 = (cs[2][0] - cs[1][0], cs[2][1] - cs[1][1])
        long = e1 if math.hypot(*e1) >= math.hypot(*e2) else e2
        angle = -math.degrees(math.atan2(long[1], long[0]))
        angle = round((angle + 90) % 180 - 90, 6)
        g = rotate(c.footprint, angle, origin=(0, 0))
        x0, y0, x1, y1 = g.bounds
        if (x1 - x0) > W or (y1 - y0) > H:
            g2 = rotate(g, 90, origin=(0, 0))
            bx0, by0, bx1, by1 = g2.bounds
            if (bx1 - bx0) <= W and (by1 - by0) <= H:
                angle, g, (x0, y0, x1, y1) = angle + 90, g2, g2.bounds
            else:
                res.issues.append(error(c.piece, f"cutter is {x1 - x0:.0f}x{y1 - y0:.0f} mm; {res.printer} plate fits {W:.0f}x{H:.0f} mm"))
                continue
        items.append((c.glaze, -(y1 - y0), c.piece, angle, x0, y0, x1 - x0, y1 - y0))
    if any(i.level == "error" for i in res.issues):
        return
    items.sort(key=lambda t: (t[0], t[1], t[2]))
    plate = Plate(1)
    res.plates = [plate]
    x = y = shelf = 0.0
    for glaze, _, piece, angle, rx0, ry0, w, h in items:
        if x > 0 and x + w > W:
            x, y, shelf = 0.0, y + shelf + PLATE_GAP_MM, 0.0
        if y + h > H:
            plate = Plate(len(res.plates) + 1)
            res.plates.append(plate)
            x = y = shelf = 0.0
        plate.placements.append(Placement(piece, angle, PLATE_MARGIN_MM + x - rx0, PLATE_MARGIN_MM + y - ry0))
        if glaze not in plate.glazes:
            plate.glazes.append(glaze)
        x += w + PLATE_GAP_MM
        shelf = max(shelf, h)


def _plate_svg(res: CutterResult, plate: Plate) -> str:
    W, H = res.bed_mm
    by_id = {c.piece: c for c in res.cutters}
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:g}mm" height="{H:g}mm" viewBox="0 0 {W:g} {H:g}">',
        f"<title>{res.printer} plate {plate.index}</title>",
        f'<rect width="{W:g}" height="{H:g}" fill="#f4f4f0" stroke="#999" stroke-width="0.5"/>',
        f'<g transform="matrix(1 0 0 -1 0 {H:g})">',
    ]
    labels = []
    for pl in plate.placements:
        c = by_id[pl.piece]
        g = translate(rotate(c.footprint, pl.angle_deg, origin=(0, 0)), pl.dx, pl.dy)
        for poly in getattr(g, "geoms", [g]):
            d = " ".join(
                "M " + " L ".join(f"{x:.2f} {y:.2f}" for x, y in ring.coords) + " Z"
                for ring in (poly.exterior, *poly.interiors)
            )
            out.append(f'<path d="{d}" fill="#cfd8e3" stroke="#334" stroke-width="0.4" fill-rule="evenodd"/>')
        a = math.radians(pl.angle_deg)
        for vx, vy in c.vents:
            x = vx * math.cos(a) - vy * math.sin(a) + pl.dx
            y = vx * math.sin(a) + vy * math.cos(a) + pl.dy
            out.append(f'<circle cx="{x:.2f}" cy="{y:.2f}" r="{res.vent_hole_mm / 2:.2f}" fill="#f4f4f0" stroke="#334" stroke-width="0.3"/>')
        rp = g.representative_point()
        labels.append(f'<text x="{rp.x:.1f}" y="{H - rp.y:.1f}">{pl.piece}</text>')
    out.append("</g>")
    out.append('<g font-family="sans-serif" font-size="5" text-anchor="middle" fill="#111">')
    out += labels
    out.append("</g></svg>")
    return "\n".join(out) + "\n"


def write_cutters(res: CutterResult, outdir: str | Path, source: str) -> dict:
    outdir = Path(outdir)
    (outdir / "cutters").mkdir(parents=True, exist_ok=True)
    (outdir / "plates").mkdir(parents=True, exist_ok=True)
    # Remove files from an earlier run that this run no longer writes
    keep = {f"{c.piece}.stl" for c in res.cutters}
    for f in (outdir / "cutters").glob("*.stl"):
        if f.name not in keep:
            f.unlink()
    keep_plates = {f"plate-{p.index:02d}.{ext}" for p in res.plates for ext in ("stl", "svg")}
    for f in list((outdir / "plates").glob("plate-*.stl")) + list((outdir / "plates").glob("plate-*.svg")):
        if f.name not in keep_plates:
            f.unlink()

    by_id = {c.piece: c for c in res.cutters}
    plate_of = {}
    for c in res.cutters:
        write_stl(outdir / "cutters" / f"{c.piece}.stl", c.tris, f"opus-sectile {__version__} cutter {c.piece}")
    for p in res.plates:
        tris = []
        for pl in p.placements:
            tris += transform(by_id[pl.piece].tris, pl.angle_deg, pl.dx, pl.dy)
            plate_of[pl.piece] = (p.index, pl)
        write_stl(outdir / "plates" / f"plate-{p.index:02d}.stl", tris, f"opus-sectile {__version__} {res.printer} plate {p.index}")
        (outdir / "plates" / f"plate-{p.index:02d}.svg").write_bytes(_plate_svg(res, p).encode("utf-8"))

    manifest = {
        "kind": "cutter_set",
        "generator": {"version": __version__},
        "source": source,
        "printer": res.printer,
        "bed_mm": list(res.bed_mm),
        "shrink_scale": list(res.scale),
        "wet_thickness_mm": res.wet_thickness_mm,
        "vent_hole_mm": res.vent_hole_mm,
        "cutters": [
            {
                "piece": c.piece,
                "glaze": c.glaze,
                "file": f"cutters/{c.piece}.stl",
                "plate": plate_of[c.piece][0],
                "plate_angle_deg": plate_of[c.piece][1].angle_deg,
                "plate_offset_mm": [plate_of[c.piece][1].dx, plate_of[c.piece][1].dy],
                "footprint_mm": [c.footprint.bounds[2] - c.footprint.bounds[0], c.footprint.bounds[3] - c.footprint.bounds[1]],
                "height_mm": c.height_mm,
                "id_text_mm": c.text_height_mm,
                "id_text_angle_deg": c.text_angle_deg,
                "vents_mm": [list(v) for v in c.vents],
            }
            for c in res.cutters
        ],
        "plates": [
            {"plate": p.index, "file": f"plates/plate-{p.index:02d}.stl", "glazes": p.glazes, "cutters": [pl.piece for pl in p.placements]}
            for p in res.plates
        ],
    }
    canonical.write(outdir / "cutters.json", manifest)
    return manifest
