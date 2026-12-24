"""Stage 10 backends for the Shapeoko: plaster batch molds and direct clay cutting.

Shared steps (spec): re-check the machine limits and corners against the bit,
inset each piece by half the joint clearance, nest onto slabs grouped by
glaze, scale by the clay's shrinkage along the slab axes, mark the ID, and
export nested outlines (DXF R12 with fitted arcs, plus an SVG) for CAM.

- `cnc_plaster_mold`: one pocket per piece, routed into a plaster slab and
  slip cast; spares are cast again from the same pocket. The pocket floor
  forms the tile's face (the smooth side), so seen from above the slab shows
  tile backs: pockets are mirrored. The ID is engraved into the plaster next
  to each pocket (the cast tile is marked by hand on its back).
- `cnc_direct_clay`: one outline per tile (spares included), cut out of a
  leather-hard slab. The slab lies face down, so outlines are mirrored too,
  and the ID is engraved on the tile's back. Lay the slab's rolling
  direction along X: that is the axis the X shrinkage was measured on.

Order of operations per piece (also written into the manifest): inset by
clearance/2 in fired size, mirror X, rotate to its narrowest orientation,
scale by 1/(1 − s) per slab axis, then move into place. Scaling after the
rotation is what the spec asks for, so a rotated piece still shrinks right.

Corners: before anything is generated the stage-7 corner check runs against
this backend's smallest bit; any corner gap or interference over the joint
clearance stops the run with the list. Nothing is ever rounded silently.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from pathlib import Path

import shapely
from shapely.affinity import rotate, scale, translate
from shapely.geometry.polygon import orient
from shapely.ops import polylabel

from . import __version__, canonical
from .check import CheckContext, check_layout
from .cutters import piece_polygon
from .determinism import id_sort_key
from .dxf import DxfDocument, bulge_points, fit_arcs, write_dxf
from .font import text_strokes
from .issues import Issue, error, warning
from .models.common import BACKEND_CNC_MATERIAL
from .models.config import ClayCalibration, CncCutSettings, CncProfile, FabricationRules
from .models.pieces import PieceFile
from .models.project import Project
from .nesting import narrowest_angle, shelf_pack

MIN_TEXT_MM = 2.5
TEXT_MARGIN_MM = 1.0
POCKET_STEPOVER = 0.4  # fraction of the bit diameter, for rough pocketing time only
MIN_PLASTER_WALL_MM = 10.0  # placeholder floor for plaster left between pockets
LAYERS = {"SLAB": 8, "POCKET": 1, "CUT": 1, "CUT_INSIDE": 6, "ID": 5, "NOTE": 3}


@dataclass
class Outline:
    id: str  # piece ID, or spare ID such as P-017-S1
    piece: str
    glaze: str
    poly: shapely.Polygon  # slab coordinates, mm (wet size)
    paths: list[list[tuple[tuple[float, float], float]]]  # exterior then holes, fitted (point, bulge)
    angle_deg: float
    offset: tuple[float, float] = (0.0, 0.0)
    slab: int = 0
    id_strokes: list[list[tuple[float, float]]] = field(default_factory=list)
    id_text_mm: float | None = None
    casts: int = 1


@dataclass
class Slab:
    index: int
    glazes: list[str] = field(default_factory=list)
    outlines: list[Outline] = field(default_factory=list)


@dataclass
class CncResult:
    backend: str
    machine: str
    material: str
    bit_mm: float = 0.0
    engrave_bit_mm: float = 0.0
    scale: tuple[float, float] = (1.0, 1.0)
    depth_mm: float = 0.0
    slab_mm: tuple[float, float] = (0.0, 0.0)
    gap_mm: float = 0.0
    outlines: list[Outline] = field(default_factory=list)
    slabs: list[Slab] = field(default_factory=list)
    issues: list[Issue] = field(default_factory=list)
    placeholders: list[str] = field(default_factory=list)
    clay: dict = field(default_factory=dict)
    machine_minutes: float | None = None
    seed: int = 0
    id_depth_mm: float = 0.0

    @property
    def layer(self) -> str:
        return "POCKET" if self.backend == "cnc_plaster_mold" else "CUT"


def _settings(cnc: CncProfile, material: str, bit: float) -> CncCutSettings | None:
    return next((s for s in cnc.materials.get(material) or [] if abs(s.bit_diameter_mm - bit) < 1e-6), None)


def _engrave_width(cnc: CncProfile, depth: float) -> tuple[float, bool]:
    """(stroke width, is V-bit). A V-bit is taken as 90°, so it cuts twice the depth wide; else the smallest flat bit."""
    vbits = [b.diameter_mm for b in cnc.bits if b.style == "vbit"]
    if vbits:
        return min(min(vbits), 2 * depth), True
    flat = [b.diameter_mm for b in cnc.bits if b.style == "flat"]
    return min(flat or [b.diameter_mm for b in cnc.bits]), False


def _strokes_geom(strokes, width: float):
    return shapely.union_all([shapely.LineString(s).buffer(width / 2, quad_segs=4) for s in strokes])


def _place_inside(poly, label: str, h_max: float, width: float):
    """ID strokes inside the outline (direct cut), largest first, flat then turned. None if nothing fits."""
    inner = poly.buffer(-TEXT_MARGIN_MM)
    if inner.is_empty:
        return None
    if inner.geom_type != "Polygon":
        inner = max(inner.geoms, key=lambda g: g.area)
    centers = [c for c in (inner.centroid, polylabel(inner, tolerance=0.05)) if inner.contains(c)]
    h = h_max
    while h >= MIN_TEXT_MM - 1e-9:
        for angle in (0, 90):
            base = [list(rotate(shapely.LineString(s), angle, origin=(0, 0)).coords) for s in text_strokes(label, h)]
            g = _strokes_geom(base, width)
            for c in centers:
                if inner.contains(translate(g, c.x, c.y)):
                    return [[(x + c.x, y + c.y) for x, y in s] for s in base], h
        h = round(h - 0.5, 6)
    return None


def _place_beside(o: Outline, label: str, h_max: float, width: float, gap: float, slab_box, blocked) -> tuple | None:
    """ID strokes in the plaster under a pocket (plaster mold), clear of pockets and other IDs."""
    x0, y0, x1, _ = o.poly.bounds
    cx, cy = (x0 + x1) / 2, y0 - gap / 2
    h = min(h_max, gap - 2 * TEXT_MARGIN_MM - width)
    while h >= MIN_TEXT_MM - 1e-9:
        base = text_strokes(label, h)
        strokes = [[(x + cx, y + cy) for x, y in s] for s in base]
        g = _strokes_geom(strokes, width)
        if slab_box.contains(g) and not g.buffer(TEXT_MARGIN_MM).intersects(blocked):
            return strokes, h, g
        h = round(h - 0.5, 6)
    return None


def build_cnc(
    pf: PieceFile,
    project: Project,
    rules: FabricationRules,
    clay: ClayCalibration,
    cnc: CncProfile,
    backend: str,
) -> CncResult:
    material = BACKEND_CNC_MATERIAL[backend]
    plaster = backend == "cnc_plaster_mold"
    tooling = rules.tooling
    res = CncResult(backend=backend, machine=cnc.id, material=material, seed=project.seed)
    res.clay = {"body": clay.clay_body, "forming": clay.forming, "status": clay.status}

    # --- placeholders and machine settings
    if tooling.status == "placeholder":
        res.placeholders.append("tooling sizes (slab size, gaps, pocket depth, ID depth) are placeholders: spec decision 2")
    if clay.status == "placeholder":
        res.placeholders.append(f"shrinkage for {clay.clay_body}/{clay.forming} is a placeholder; outlines will be the wrong size")
    if cnc.status == "placeholder":
        res.placeholders.append(f"{cnc.id} work area and bits are unconfirmed")
    bit = cnc.smallest_bit_for(material)
    res.bit_mm = bit
    res.engrave_bit_mm, vbit = _engrave_width(cnc, tooling.id_emboss_depth_mm)
    res.id_depth_mm = tooling.id_emboss_depth_mm
    settings = _settings(cnc, material, bit)
    if settings is None:
        res.placeholders.append(f"no {material} cut settings for the {bit:g} mm bit; corners checked against it anyway")
    res.issues += [warning("cnc", p) for p in res.placeholders]

    # --- machine limits
    need = rules.required_corner_radius(bit)
    if rules.min_corner_radius_mm + 1e-9 < need:
        res.issues.append(error("corners", f"min_corner_radius_mm {rules.min_corner_radius_mm:g} is too small for the {bit:g} mm bit: needs ≥ {need:.3f} mm"))
    slab = tooling.plaster_slab_mm if plaster else tooling.clay_slab_mm
    res.slab_mm = (slab[0], slab[1])
    res.gap_mm = tooling.pocket_gap_mm if plaster else tooling.clay_cut_gap_mm
    wx, wy, wz = cnc.work_area_mm
    if not ((slab[0] <= wx and slab[1] <= wy) or (slab[0] <= wy and slab[1] <= wx)):
        res.issues.append(error("slab", f"{slab[0]:g}x{slab[1]:g} mm slab is larger than the {cnc.id} work area {wx:g}x{wy:g} mm"))
    if plaster and res.gap_mm < MIN_PLASTER_WALL_MM:
        res.issues.append(error("slab", f"pocket_gap_mm {res.gap_mm:g} leaves plaster walls under {MIN_PLASTER_WALL_MM:g} mm between pockets"))
    if not plaster and res.gap_mm < bit + 1.0:
        res.issues.append(error("slab", f"clay_cut_gap_mm {res.gap_mm:g} must be at least the {bit:g} mm bit + 1 mm, or cuts run into each other"))
    kx, ky = clay.scale_factors()
    res.scale = (kx, ky)
    s_mean = ((clay.shrinkage_x or 0) + (clay.shrinkage_y or 0)) / 2
    wet_t = project.tile_thickness_mm / (1 - s_mean)
    res.depth_mm = wet_t + (tooling.pocket_depth_extra_mm if plaster else 0.0)
    if res.depth_mm > wz:
        res.issues.append(error("depth", f"{res.depth_mm:.1f} mm deep is more than the {cnc.id} Z travel {wz:g} mm"))
    if plaster and tooling.mold_draft_deg > 0:
        res.issues.append(warning("cnc", f"pockets are cut straight with a flat bit; the {tooling.mold_draft_deg:g}° draft needs a tapered bit or a 3D toolpath in CAM"))
    if not vbit and res.engrave_bit_mm > 0.25 * tooling.id_text_height_mm:
        res.issues.append(warning("cnc", f"engraving IDs with a {res.engrave_bit_mm:g} mm flat bit; add a V-bit to the machine profile for readable IDs"))
    if not plaster and res.id_depth_mm >= 0.5 * wet_t:
        res.issues.append(error("tooling", f"ID engraving {res.id_depth_mm:g} mm deep is too deep for a {wet_t:.1f} mm slab"))

    # --- corners: the stage-7 check for this backend; stop with the list
    chk = check_layout(pf, CheckContext(rules=rules, backend=backend, machine=cnc, clay=clay))
    corner = [v for v in chk.violations if v.rule == "corner_gap"]
    for v in corner:
        at = f" at ({v.point[0]:.1f}, {v.point[1]:.1f})" if v.point else ""
        res.issues.append(error(v.face, f"{v.message}{at} with the {bit:g} mm bit"))
    others = [v for v in chk.violations if v.rule not in ("corner_gap", "bed_size")]
    if others:
        res.issues.append(warning("check", f"{len(others)} other stage-7 violations; run `opus check` before making tooling"))
    if any(i.level == "error" for i in res.issues):
        return res

    # --- outlines in slab axes
    if all(p.risk is None for p in pf.pieces):
        what = "cast" if plaster else "cut"
        res.issues.append(warning("spares", f"no risk scores in the piece file, so no spares are {what}; run `opus check --write` first"))
    half = rules.joint_clearance_mm / 2
    inner_w, inner_h = slab[0] - 2 * res.gap_mm, slab[1] - 2 * res.gap_mm
    items = []
    for piece in pf.pieces:
        poly = piece_polygon(pf, piece, rules.chord_tolerance_mm)
        inset = poly.buffer(-half, quad_segs=16)
        if inset.is_empty or inset.geom_type != "Polygon":
            res.issues.append(error(piece.id, "piece falls apart when inset by half the clearance (too narrow somewhere)"))
            continue
        mirrored = scale(inset, -1, 1, origin=(0, 0))
        angle = narrowest_angle(mirrored)
        for a in (angle, angle + 90):
            g = scale(rotate(mirrored, a, origin=(0, 0)), kx, ky, origin=(0, 0))
            x0, y0, x1, y1 = g.bounds
            if x1 - x0 <= inner_w and y1 - y0 <= inner_h:
                break
        else:
            res.issues.append(error(piece.id, f"{x1 - x0:.0f}x{y1 - y0:.0f} mm (wet) does not fit the {slab[0]:g}x{slab[1]:g} mm slab with {res.gap_mm:g} mm gaps"))
            continue
        g = orient(g, 1.0)
        ids = [piece.id] if plaster else [piece.id, *piece.spares]
        for oid in ids:
            o = Outline(oid, piece.id, piece.glaze, g, [], round(a, 6), casts=1 + len(piece.spares) if plaster else 1)
            items.append((piece.glaze, -round(y1 - y0, 6), id_sort_key(oid), x1 - x0, y1 - y0, o))
    if any(i.level == "error" for i in res.issues):
        return res
    items.sort(key=lambda t: t[:3])
    packed = shelf_pack([(t[3], t[4], t[5]) for t in items], slab[0], slab[1], res.gap_mm, res.gap_mm)
    tol = rules.chord_tolerance_mm
    for pk in packed:
        o = pk.item
        x0, y0, _, _ = o.poly.bounds
        o.offset = (pk.x - x0, pk.y - y0)
        o.poly = translate(o.poly, *o.offset)
        o.slab = pk.bin + 1
        o.paths = [fit_arcs(list(r.coords)[:-1], tol) for r in (o.poly.exterior, *o.poly.interiors)]
        if o.slab > len(res.slabs):
            res.slabs.append(Slab(o.slab))
        s = res.slabs[o.slab - 1]
        s.outlines.append(o)
        if o.glaze not in s.glazes:
            s.glazes.append(o.glaze)
        res.outlines.append(o)

    # --- IDs
    width = res.engrave_bit_mm
    slab_box = shapely.box(0, 0, slab[0], slab[1]).buffer(-TEXT_MARGIN_MM, join_style="mitre")
    for s in res.slabs:
        blocked = shapely.union_all([o.poly.buffer(TEXT_MARGIN_MM) for o in s.outlines])
        for o in s.outlines:
            if plaster:
                placed = _place_beside(o, o.id, tooling.id_text_height_mm, width, res.gap_mm, slab_box, blocked)
                if placed:
                    o.id_strokes, o.id_text_mm, g = placed
                    blocked = blocked.union(g)
            else:
                placed = _place_inside(o.poly, o.id, tooling.id_text_height_mm, width)
                if placed:
                    o.id_strokes, o.id_text_mm = placed
            if not placed:
                res.issues.append(warning(o.id, "no room to engrave the ID; mark this tile by hand"))

    # --- rough machine time, only with real cut settings
    if settings is not None:
        passes = math.ceil(res.depth_mm / settings.depth_per_pass_mm)
        if plaster:
            length = sum(o.poly.area for o in res.outlines) / (POCKET_STEPOVER * bit) + sum(o.poly.length for o in res.outlines)
        else:
            length = sum(o.poly.length + 2 * math.pi * bit / 2 for o in res.outlines)
        res.machine_minutes = length * passes / settings.feed_mm_min
    return res


# --------------------------------------------------------------------------
# Files
# --------------------------------------------------------------------------


def _arrow_strokes(x0: float, y: float, length: float, h: float) -> list[list[tuple[float, float]]]:
    x1 = x0 + length
    return [[(x0, y), (x1, y)], [(x0 + h, y + h), (x0, y), (x0 + h, y - h)], [(x1 - h, y + h), (x1, y), (x1 - h, y - h)]]


def _view(res: CncResult) -> str:
    what = "pockets" if res.backend == "cnc_plaster_mold" else "cut outlines"
    return f"{what} seen from above, mirrored: the slab shows tile backs"


def slab_dxf(res: CncResult, s: Slab) -> DxfDocument:
    W, H = res.slab_mm
    inside = res.backend == "cnc_direct_clay"
    names = ("SLAB", res.layer, "CUT_INSIDE", "ID", "NOTE") if inside else ("SLAB", res.layer, "ID", "NOTE")
    doc = DxfDocument(layers={k: LAYERS[k] for k in names})
    doc.comments = [
        f"opus-sectile {__version__} {res.backend} slab {s.index} for {res.machine}",
        f"units mm; {_view(res)}",
        f"{res.layer}: depth {res.depth_mm:.2f} mm with the {res.bit_mm:g} mm bit; ID: engrave on path {res.id_depth_mm:g} mm deep, {res.engrave_bit_mm:g} mm wide",
    ] + [f"PLACEHOLDER: {p}" for p in res.placeholders]
    doc.add("SLAB", [((0.0, 0.0), 0.0), ((W, 0.0), 0.0), ((W, H), 0.0), ((0.0, H), 0.0)])
    for o in s.outlines:
        for k, path in enumerate(o.paths):
            # Direct cut: holes are profiled inside their line, or the kerf would eat into the tile
            doc.add("CUT_INSIDE" if inside and k > 0 else res.layer, path)
        for st in o.id_strokes:
            doc.add("ID", [(p, 0.0) for p in st], closed=False)
    if res.backend == "cnc_direct_clay":
        for st in _arrow_strokes(W / 2 - 30, -10.0, 60.0, 4.0):
            doc.add("NOTE", [(p, 0.0) for p in st], closed=False)
    return doc


def slab_svg(res: CncResult, s: Slab) -> str:
    W, H = res.slab_mm
    top = 14.0
    bottom = 16.0 if res.backend == "cnc_direct_clay" else 0.0  # room for the rolling-direction arrow
    out = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{W:g}mm" height="{H + top + bottom:g}mm" viewBox="0 {-top:g} {W:g} {H + top + bottom:g}">',
        f"<title>{res.machine} {res.backend} slab {s.index}</title>",
        "<desc>" + "; ".join([_view(res)] + [f"PLACEHOLDER: {p}" for p in res.placeholders]) + "</desc>",
    ]
    note = f"slab {s.index} · {W:g}×{H:g} mm · {res.layer.lower()} depth {res.depth_mm:.1f} mm · {_view(res)}"
    if res.backend == "cnc_direct_clay":
        note += " · rolling direction ↔ along the long arrow"
    out.append(f'<text x="2" y="{-top / 2 + 2:g}" font-family="sans-serif" font-size="5" fill="#111">{note}</text>')
    out.append(f'<rect width="{W:g}" height="{H:g}" fill="#efece4" stroke="#999" stroke-width="0.5"/>')
    out.append(f'<g transform="matrix(1 0 0 -1 0 {H:g})">')
    for o in s.outlines:
        d = []
        for path in o.paths:
            pts = bulge_points(path, True, 0.05)
            d.append("M " + " L ".join(f"{x:.2f} {y:.2f}" for x, y in pts) + " Z")
        out.append(f'<path d="{" ".join(d)}" fill="#cfd8e3" stroke="#a11" stroke-width="0.4" fill-rule="evenodd"/>')
        for st in o.id_strokes:
            out.append('<polyline points="' + " ".join(f"{x:.2f},{y:.2f}" for x, y in st) + f'" fill="none" stroke="#124" stroke-width="{max(res.engrave_bit_mm, 0.3):.2f}" stroke-linecap="round" stroke-linejoin="round"/>')
    if res.backend == "cnc_direct_clay":
        for st in _arrow_strokes(W / 2 - 30, -10.0, 60.0, 4.0):
            out.append('<polyline points="' + " ".join(f"{x:.2f},{y:.2f}" for x, y in st) + '" fill="none" stroke="#363" stroke-width="0.8"/>')
    out.append("</g></svg>")
    return "\n".join(out) + "\n"


def write_cnc(res: CncResult, outdir: str | Path, source: str) -> dict:
    outdir = Path(outdir)
    (outdir / "slabs").mkdir(parents=True, exist_ok=True)
    keep = {f"slab-{s.index:02d}.{ext}" for s in res.slabs for ext in ("dxf", "svg")}
    for f in list((outdir / "slabs").glob("slab-*.dxf")) + list((outdir / "slabs").glob("slab-*.svg")):
        if f.name not in keep:
            f.unlink()
    for s in res.slabs:
        write_dxf(outdir / "slabs" / f"slab-{s.index:02d}.dxf", slab_dxf(res, s))
        (outdir / "slabs" / f"slab-{s.index:02d}.svg").write_bytes(slab_svg(res, s).encode("utf-8"))
    plaster = res.backend == "cnc_plaster_mold"
    manifest = {
        "kind": "cnc_set",
        "generator": {"version": __version__, "seed": res.seed},
        "source": source,
        "backend": res.backend,
        "machine": res.machine,
        "material": res.material,
        "placeholders": res.placeholders,
        "view": _view(res),
        "transform": "inset by clearance/2 (fired), mirror x, rotate angle_deg about the origin, scale by shrink_scale, add offset_mm",
        "clay": res.clay,
        "shrink_scale": list(res.scale),
        "bit_mm": res.bit_mm,
        "engrave_width_mm": res.engrave_bit_mm,
        "id_depth_mm": res.id_depth_mm,
        "depth_mm": res.depth_mm,
        "slab_mm": list(res.slab_mm),
        "gap_mm": res.gap_mm,
        "layers": (
            {"SLAB": "slab outline", "POCKET": "pocket (islands are holes in the tile)", "ID": "engrave on path", "NOTE": "not cut"}
            if plaster
            else {"SLAB": "slab outline", "CUT": "profile outside the line", "CUT_INSIDE": "holes: profile inside the line", "ID": "engrave on path", "NOTE": "not cut"}
        ),
        "machine_minutes_estimate": res.machine_minutes,
        "outlines": [
            {
                "id": o.id,
                "piece": o.piece,
                "glaze": o.glaze,
                "slab": o.slab,
                "angle_deg": o.angle_deg,
                "offset_mm": list(o.offset),
                "size_mm": [o.poly.bounds[2] - o.poly.bounds[0], o.poly.bounds[3] - o.poly.bounds[1]],
                "area_mm2": o.poly.area,
                "perimeter_mm": o.poly.length,
                "segments": sum(len(p) for p in o.paths),
                "id_text_mm": o.id_text_mm,
                **({"casts": o.casts} if plaster else {}),
            }
            for o in res.outlines
        ],
        "slabs": [
            {"slab": s.index, "file": f"slabs/slab-{s.index:02d}.dxf", "glazes": s.glazes, "outlines": [o.id for o in s.outlines]}
            for s in res.slabs
        ],
    }
    canonical.write(outdir / "cnc.json", manifest)
    return manifest
