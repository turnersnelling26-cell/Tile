"""Stage 7: manufacturability check and risk scoring.

Works on any layout graph: a piece file, or a planar map (regions treated as
pieces, useful to see what segmentation still has to fix).

Hard rules (violations): minimum area, maximum size, maximum aspect ratio
(the bounding-box ratio, and slenderness = area / inscribed width², which also
catches curved strips), minimum piece width (the widest circle that fits),
no holes (a tile may not enclose another tile),
minimum feature width, tool-rounded corners that open a gap (or interfere)
by more than the joint clearance, and machine bed size.

Corner check, per backend, on the piece after the clearance inset:
- plaster pocket mold: the cast piece is the pocket, which a round bit can
  only cut as the *opening* of the outline by the bit radius, so outward
  corners pull back and leave gaps;
- direct clay cut: the bit runs outside the outline, giving the *closing*,
  so inward corners keep extra clay that pushes into the neighbor.
The bit radius is converted to fired size with the clay's shrinkage.
"""

from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass, field

import shapely
from shapely.geometry import Point
from shapely.ops import polylabel

from .geometry import Corner, loop_corners, loop_points
from .issues import Issue, warning
from .models.common import BACKEND_CNC_MATERIAL
from .models.config import ClayCalibration, CncProfile, FabricationRules, GlazeLibrary, PrinterProfile

QUAD_SEGS = 32
NARROW_DEPTH_FOR_POINTS = 0.3
# A corner of angle θ loses r(1/sin(θ/2) − 1) to an opening of radius r = w/2; that passes NARROW_DEPTH·w
# below θ* = 2·asin(1 / (1 + 2·NARROW_DEPTH)) ≈ 77.4°. Corners sharper than θ* + a margin are points, not
# necks, so a plain corner is never reported as a narrow part.
SHARP_POINT_DEG = math.degrees(2 * math.asin(1 / (1 + 2 * NARROW_DEPTH_FOR_POINTS))) + 3.0
NARROW_DEPTH = NARROW_DEPTH_FOR_POINTS  # residue deeper than this × min feature width is a narrow feature
ACUTE_DEG, VERY_ACUTE_DEG = 45.0, 30.0
NOTCH_DEFICIENCY = 0.3  # 1 − area / convex-hull area


@dataclass
class Violation:
    face: str
    rule: str
    message: str
    point: tuple[float, float] | None = None

    def __str__(self) -> str:
        at = f" at ({self.point[0]:.1f}, {self.point[1]:.1f})" if self.point else ""
        return f"{self.face}: {self.rule}: {self.message}{at}"


@dataclass
class FaceRisk:
    score: float
    level: str
    factors: list[str]
    spares: int
    metrics: dict[str, float]


@dataclass
class CheckResult:
    backend: str | None
    tool_radius_mm: float | None
    violations: list[Violation] = field(default_factory=list)
    risks: dict[str, FaceRisk] = field(default_factory=dict)
    notes: list[Issue] = field(default_factory=list)

    @property
    def passed(self) -> bool:
        return not self.violations


@dataclass
class CheckContext:
    rules: FabricationRules
    backend: str | None = None
    machine: PrinterProfile | CncProfile | None = None
    clay: ClayCalibration | None = None
    glazes: GlazeLibrary | None = None


def _components(geom) -> list:
    if geom.is_empty:
        return []
    return [g for g in getattr(geom, "geoms", [geom]) if g.geom_type == "Polygon" and g.area > 1e-6]


def _deepest(component, reference) -> tuple[float, tuple[float, float]]:
    """Largest distance from the component's vertices to `reference`, and where."""
    best, where = 0.0, None
    rings = [component.exterior, *component.interiors]
    for ring in rings:
        for x, y in ring.coords:
            d = reference.distance(Point(x, y)) if not reference.is_empty else math.inf
            if d > best:
                best, where = d, (x, y)
    return best, where


def inscribed_width(poly) -> float:
    """Diameter of the widest circle that fits inside the shape (holes respected)."""
    if poly.is_empty or poly.area <= 0:
        return 0.0
    p = polylabel(poly, tolerance=0.1)
    return 2 * poly.boundary.distance(p)


def slenderness(poly) -> float:
    """Area / inscribed width² of the outer outline (holes filled): about length/width for any strip,
    straight or curved; 1 for a square. Holes are left out so a plate with a hole is not called thin;
    `inscribed_width` (with holes) still catches a ring that is too narrow."""
    outline = shapely.Polygon(poly.exterior) if poly.geom_type == "Polygon" else poly
    d = inscribed_width(outline)
    return outline.area / (d * d) if d > 0 else math.inf


def _mrr_sides(poly) -> tuple[float, float]:
    rect = poly.minimum_rotated_rectangle
    if rect.geom_type != "Polygon":
        return (poly.length / 2, 0.0)
    c = list(rect.exterior.coords)
    a, b = math.dist(c[0], c[1]), math.dist(c[1], c[2])
    return (max(a, b), min(a, b))


def check_layout(model, ctx: CheckContext) -> CheckResult:
    rules = ctx.rules
    tol = rules.chord_tolerance_mm
    clearance = rules.joint_clearance_mm
    edges = {e.id: e for e in model.edges}
    faces = model.faces

    # Tool radius in fired size
    r_tool = None
    shrink = (0.0, 0.0)
    if ctx.clay is not None:
        shrink = (ctx.clay.shrinkage_x or 0.0, ctx.clay.shrinkage_y or 0.0)
    result = CheckResult(backend=ctx.backend, tool_radius_mm=None)
    if ctx.backend in BACKEND_CNC_MATERIAL and isinstance(ctx.machine, CncProfile):
        bit = ctx.machine.smallest_bit_for(BACKEND_CNC_MATERIAL[ctx.backend])
        r_tool = bit / 2 * (1 - min(shrink))
        result.tool_radius_mm = r_tool
    elif ctx.backend is None:
        result.notes.append(warning("check", "no backend given; tool-corner and bed checks skipped"))
    elif ctx.backend.startswith("print_"):
        result.notes.append(warning("check", "printed tools form corners to nozzle size; corner gaps not checked"))
    if ctx.clay is None and ctx.backend is not None:
        result.notes.append(warning("check", "no clay calibration; bed sizes use fired size and the bit is not scaled"))

    # Edge usage, outer edges, junctions
    usage: dict[str, int] = defaultdict(int)
    for f in faces:
        for loop in [f.boundary, *f.holes]:
            for eid, _ in loop:
                usage[eid] += 1
    degree: dict[str, int] = defaultdict(int)
    for e in model.edges:
        degree[e.from_] += 1
        degree[e.to] += 1
    junctions = [tuple(model.vertices[v]) for v, d in degree.items() if d >= 3]
    internal = shapely.MultiLineString(
        [loop_points([(e.id, 1)], edges, model.vertices, tol) + [tuple(model.vertices[e.to])] for e in model.edges if usage[e.id] >= 2]
    )
    xs = [p[0] for p in model.vertices.values()]
    ys = [p[1] for p in model.vertices.values()]
    layout_corners = [Point(x, y) for x in (min(xs), max(xs)) for y in (min(ys), max(ys))]
    scale = max(1 / (1 - shrink[0]), 1 / (1 - shrink[1]))

    w = rules.min_feature_width_mm
    weights = rules.risk_weights
    for f in faces:
        poly = shapely.Polygon(
            loop_points(f.boundary, edges, model.vertices, tol),
            [loop_points(h, edges, model.vertices, tol) for h in f.holes],
        )
        corners: list[Corner] = []
        for loop in [f.boundary, *f.holes]:
            corners.extend(loop_corners(loop, edges, model.vertices, tol, min_turn=math.radians(1)))
        area = f.area_mm2
        length, width = _mrr_sides(poly)
        aspect = length / width if width > 0 else math.inf
        inner_w = inscribed_width(poly)
        slender = slenderness(poly)
        factors: set[str] = set()
        metrics = {"area_mm2": round(area, 2), "size_mm": round(length, 2), "aspect": round(aspect, 2),
                   "width_mm": round(inner_w, 2), "slenderness": round(slender, 2)}

        def violate(rule, msg, pt=None):
            result.violations.append(Violation(f.id, rule, msg, pt))

        rp = poly.representative_point()
        here = (rp.x, rp.y)
        if area < rules.min_piece_area_mm2:
            violate("min_area", f"{area:.0f} mm² is under the minimum {rules.min_piece_area_mm2:g} mm²", here)
        if length > rules.max_piece_size_mm:
            violate("max_size", f"{length:.0f} mm long; the maximum is {rules.max_piece_size_mm:g} mm", here)
        if aspect > rules.max_aspect_ratio:
            violate("max_aspect", f"aspect ratio {aspect:.1f} exceeds {rules.max_aspect_ratio:g}", here)
        elif slender > rules.max_aspect_ratio:
            violate("max_aspect", f"long and thin: slenderness {slender:.1f} (area / width²) exceeds {rules.max_aspect_ratio:g}", here)
        if f.holes:
            violate("hole", f"has {len(f.holes)} island(s) inside it; a tile must not enclose another tile (cut through to each island)", here)
        if inner_w < rules.min_piece_width_mm:
            violate("min_piece_width", f"only {inner_w:.1f} mm wide at its widest; pieces must hold a {rules.min_piece_width_mm:g} mm circle", here)

        # Narrow features: what an opening by half the minimum width removes
        opened = poly.buffer(-w / 2, quad_segs=QUAD_SEGS).buffer(w / 2, quad_segs=QUAD_SEGS)
        if opened.is_empty:
            violate("min_feature_width", f"narrower than {w:g} mm everywhere", here)
            factors.add("narrow_feature")
        else:
            for comp in _components(poly.difference(opened)):
                depth, pt = _deepest(comp, opened)
                # A filleted tip's arc midpoint sits up to one chord tolerance off the flattened outline.
                at_point = any(
                    c.convex and c.interior_deg < SHARP_POINT_DEG and comp.distance(Point(c.point)) < max(1e-3, 2 * tol)
                    for c in corners
                )
                if not at_point and depth > NARROW_DEPTH * w:
                    violate("min_feature_width", f"part narrower than {w:g} mm", pt)
                    factors.add("narrow_feature")

        # Sharp points and notches
        convex_angles = [c.interior_deg for c in corners if c.convex]
        min_angle = min(convex_angles) if convex_angles else 180.0
        metrics["min_angle_deg"] = round(min_angle, 1)
        if min_angle < VERY_ACUTE_DEG:
            factors.add("very_acute_angle")
        elif min_angle < ACUTE_DEG:
            factors.add("acute_angle")
        hull = poly.convex_hull.area
        deficiency = 1 - poly.area / hull if hull > 0 else 0.0
        metrics["hull_deficiency"] = round(deficiency, 3)
        if deficiency > NOTCH_DEFICIENCY:
            factors.add("deep_concave_notch")

        # Tool-rounded corners
        if r_tool:
            inset = poly.buffer(-clearance / 2, quad_segs=QUAD_SEGS)
            pocket = ctx.backend == "cnc_plaster_mold"
            if pocket:
                produced = inset.buffer(-r_tool, quad_segs=QUAD_SEGS).buffer(r_tool, quad_segs=QUAD_SEGS)
                diff, ref, word = inset.difference(produced), produced, "gap"
            else:
                produced = inset.buffer(r_tool, quad_segs=QUAD_SEGS).buffer(-r_tool, quad_segs=QUAD_SEGS)
                diff, ref, word = produced.difference(inset), inset, "interference"
            worst = 0.0
            if pocket and produced.is_empty:
                violate("corner_gap", f"narrower than the {2 * r_tool:.2f} mm (fired) bit everywhere", here)
                factors.add("corner_gap")
            else:
                for comp in _components(diff):
                    if comp.distance(internal) > clearance + 1e-6:
                        continue  # outer edge only: cosmetic
                    depth, pt = _deepest(comp, ref)
                    worst = max(worst, depth)
                    if depth > clearance:
                        near = min(junctions, key=lambda j: math.dist(j, pt), default=None) if pt else None
                        kind = "junction corner" if near and math.dist(near, pt) < clearance + 2 * r_tool else "corner"
                        violate("corner_gap", f"{kind} {word} {depth:.2f} mm exceeds the {clearance:g} mm clearance", pt)
                        factors.add("corner_gap")
            metrics["max_corner_gap_mm"] = round(worst, 3)

        # Bed size (wet size, with tooling walls)
        if ctx.machine is not None:
            extra = 0.0
            if ctx.backend == "print_cutters":
                extra = 2 * rules.tooling.cutter_wall_mm
            elif ctx.backend == "print_case_molds":
                extra = 2 * rules.tooling.mold_wall_mm
            need = sorted((length * scale + extra, width * scale + extra), reverse=True)
            bed = sorted(ctx.machine.work_area_mm[:2], reverse=True)
            if need[0] > bed[0] or need[1] > bed[1]:
                violate("bed_size", f"needs {need[0]:.0f}×{need[1]:.0f} mm; {ctx.machine.id} has {bed[0]:g}×{bed[1]:g} mm", here)

        # Size-based risk factors
        if area < 2 * rules.min_piece_area_mm2:
            factors.add("small_area")
        if area > 0.5 * rules.max_piece_size_mm**2:
            factors.add("large_area")
        if max(aspect, slender) > 0.75 * rules.max_aspect_ratio:
            factors.add("high_aspect_ratio")
        loops = [f.boundary, *f.holes]
        if any(usage[eid] == 1 for loop in loops for eid, _ in loop):
            factors.add("outer_edge")
            if any(poly.distance(c) < 1e-6 for c in layout_corners):
                factors.add("border_corner")
        if ctx.glazes is not None:
            g = ctx.glazes.get(f.glaze)
            for flag in g.risk_flags if g else []:
                factors.add(f"glaze_{flag}")

        score = 1.0
        for name in factors:
            score *= 1 - getattr(weights, name)
        score = round(1 - score, 3)
        level = rules.risk_level(score)
        result.risks[f.id] = FaceRisk(score, level, sorted(factors), rules.spares_for(level), metrics)
    return result
