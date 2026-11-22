"""Checks that need more than one field or more than one file.

Schema-level rules (types, ranges, patterns) are enforced when a file loads.
These functions return a list of Issues: errors block the pipeline, warnings
(mostly placeholders still in use) do not.
"""

from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass
from itertools import combinations

from .color import ciede2000, lab_to_hex
from .geometry import endpoints, loop_area
from .issues import Issue, error, warning
from .models.common import BACKEND_CNC_MATERIAL, BACKEND_MACHINE_TYPE
from .models.config import ClayLibrary, CncProfile, FabricationRules, GlazeLibrary, MachineProfiles
from .models.graph import ArcGeom, PolylineGeom
from .models.pieces import PieceFile
from .models.planar import PlanarMap
from .models.project import Project

ARC_RADIUS_TOL_MM = 1e-3
AREA_TOL_REL = 1e-4
AREA_TOL_ABS_MM2 = 0.01
PALETTE_MIN_DELTA_E = 5.0  # CIEDE2000; closer than this reads as one color across a joint


@dataclass
class Configs:
    glazes: GlazeLibrary | None = None
    clay: ClayLibrary | None = None
    rules: FabricationRules | None = None
    machines: MachineProfiles | None = None


# --------------------------------------------------------------------------
# Single config files
# --------------------------------------------------------------------------


def check_glazes(lib: GlazeLibrary, where: str = "glazes") -> list[Issue]:
    issues: list[Issue] = []
    for g in lib.glazes:
        if not g.fired_colors:
            issues.append(warning(f"{where}:{g.id}", "no fired test tile yet; not offered to designs"))
        for c in g.fired_colors:
            expected = lab_to_hex(c.lab)
            if expected != c.hex:
                issues.append(
                    warning(f"{where}:{g.id}/{c.clay_body}", f"hex {c.hex} does not match lab (expected {expected})")
                )
    return issues


def check_clay(lib: ClayLibrary, where: str = "clay") -> list[Issue]:
    return [
        warning(f"{where}:{e.clay_body}/{e.forming}", "placeholder shrinkage; measure a test bar before making tooling")
        for e in lib.entries
        if e.status == "placeholder"
    ]


def check_rules(rules: FabricationRules, where: str = "fabrication") -> list[Issue]:
    issues: list[Issue] = []
    if rules.status == "placeholder":
        issues.append(warning(where, "placeholder rules; set clearance and limits from fit tests"))
    if rules.tooling.status == "placeholder":
        issues.append(warning(f"{where}:tooling", "shell/mold rules are placeholders (spec decision 2 is open)"))
    return issues


def check_machines(machines: MachineProfiles, rules: FabricationRules | None = None, where: str = "machines") -> list[Issue]:
    issues: list[Issue] = []
    for m in machines.machines:
        if m.status == "placeholder":
            issues.append(warning(f"{where}:{m.id}", "approximate values; confirm against the machine"))
        if isinstance(m, CncProfile):
            for material in ("plaster", "leather_hard_clay"):
                if not m.materials.get(material):
                    issues.append(warning(f"{where}:{m.id}", f"no cut settings for {material}"))
            if rules is not None:
                need = rules.required_corner_radius(min(b.diameter_mm for b in m.bits))
                if rules.min_corner_radius_mm + 1e-9 < need:
                    issues.append(
                        warning(
                            f"{where}:{m.id}",
                            f"min_corner_radius_mm {rules.min_corner_radius_mm} is below {need:.3f} mm "
                            "needed even for the smallest bit; CNC backends will refuse",
                        )
                    )
    return issues


# --------------------------------------------------------------------------
# Project file (cross-checked against configs)
# --------------------------------------------------------------------------


def check_project(p: Project, cfg: Configs, where: str = "project") -> list[Issue]:
    issues: list[Issue] = []
    clay = None
    if cfg.clay is not None:
        clay = cfg.clay.get(p.clay_body, p.forming)
        if clay is None:
            issues.append(
                error(where, f"no clay calibration for {p.clay_body} formed as {p.forming} ({p.forming_method})")
            )
        else:
            if clay.status == "placeholder":
                issues.append(warning(where, f"clay calibration {p.clay_body}/{p.forming} is a placeholder"))
            lo, hi = clay.thickness_range_mm
            if not lo <= p.tile_thickness_mm <= hi:
                issues.append(
                    error(where, f"tile_thickness_mm {p.tile_thickness_mm} is outside {lo}–{hi} mm for {p.clay_body}")
                )

    if cfg.glazes is not None:
        used = [("palette", g) for g in p.palette] + [("border", g) for g in p.border.glazes]
        colors = {}
        for role, gid in used:
            glaze = cfg.glazes.get(gid)
            if glaze is None:
                issues.append(error(where, f"{role} glaze {gid} is not in the glaze library"))
                continue
            fired = glaze.fired_color_for(p.clay_body)
            if fired is None:
                issues.append(error(where, f"{role} glaze {gid} has no fired test tile on {p.clay_body}"))
            else:
                colors[gid] = fired.lab
            if clay is not None and not glaze.fires_at(clay.cone):
                issues.append(
                    error(where, f"{role} glaze {gid} fires at cone {glaze.cone_min}–{glaze.cone_max}, clay at {clay.cone}")
                )
        for a, b in combinations([g for g in p.palette if g in colors], 2):
            de = ciede2000(colors[a], colors[b])
            if de < PALETTE_MIN_DELTA_E:
                issues.append(warning(where, f"palette glazes {a} and {b} are nearly the same color (ΔE {de:.1f})"))

    if cfg.machines is not None:
        machine = cfg.machines.get(p.machine)
        want = BACKEND_MACHINE_TYPE[p.forming_method]
        if machine is None:
            issues.append(error(where, f"machine {p.machine} is not in the machine profiles"))
        elif machine.type != want:
            issues.append(error(where, f"{p.forming_method} needs a {want}, but {p.machine} is a {machine.type}"))
        else:
            if machine.status == "placeholder":
                issues.append(warning(where, f"machine {p.machine} profile is unconfirmed"))
            if isinstance(machine, CncProfile) and cfg.rules is not None:
                material = BACKEND_CNC_MATERIAL[p.forming_method]
                if not machine.materials.get(material):
                    issues.append(warning(where, f"{p.machine} has no cut settings for {material} yet"))
                bit = machine.smallest_bit_for(material)
                need = cfg.rules.required_corner_radius(bit)
                if cfg.rules.min_corner_radius_mm + 1e-9 < need:
                    issues.append(
                        error(
                            where,
                            f"min_corner_radius_mm {cfg.rules.min_corner_radius_mm} is too small for a {bit} mm bit: "
                            f"needs ≥ {need:.3f} mm (bit radius + clearance/2)",
                        )
                    )
    return issues


# --------------------------------------------------------------------------
# Piece file
# --------------------------------------------------------------------------


def _duplicates(ids: list[str]) -> list[str]:
    seen, dupes = set(), set()
    for i in ids:
        (dupes if i in seen else seen).add(i)
    return sorted(dupes)


def check_graph(model, where: str, word: str = "piece") -> list[Issue]:
    """Structural checks shared by planar maps and piece files.

    `model` has `vertices`, `edges` and `faces` (regions or pieces, each with
    id, boundary, holes, neighbors and area_mm2).
    """
    issues: list[Issue] = []
    faces = model.faces
    for kind, ids in (("edge", [e.id for e in model.edges]), (word, [f.id for f in faces])):
        for d in _duplicates(ids):
            issues.append(error(where, f"duplicate {kind} id {d}"))

    # Edges and vertices
    edges = {}
    used_vertices: set[str] = set()
    for e in model.edges:
        bad = [v for v in (e.from_, e.to) if v not in model.vertices]
        if bad:
            issues.append(error(f"{where}:{e.id}", f"unknown vertex {', '.join(bad)}"))
            continue
        used_vertices.update((e.from_, e.to))
        p0, p1 = endpoints(e, model.vertices)
        if math.dist(p0, p1) < 1e-6:
            issues.append(error(f"{where}:{e.id}", "edge starts and ends at the same point"))
            continue
        if isinstance(e.geom, ArcGeom):
            cx, cy = e.geom.center
            r0, r1 = math.dist(p0, (cx, cy)), math.dist(p1, (cx, cy))
            if abs(r0 - r1) > ARC_RADIUS_TOL_MM:
                issues.append(error(f"{where}:{e.id}", f"arc center is not equidistant from both ends ({r0:.4f} vs {r1:.4f} mm)"))
                continue
        if isinstance(e.geom, PolylineGeom):
            pts = [p0, *[tuple(q) for q in e.geom.points], p1]
            if any(math.dist(a, b) < 1e-6 for a, b in zip(pts, pts[1:])):
                issues.append(error(f"{where}:{e.id}", "polyline has a zero-length segment"))
                continue
        edges[e.id] = e
    for v in sorted(set(model.vertices) - used_vertices):
        issues.append(warning(f"{where}:{v}", "vertex is not used by any edge"))

    # Loops: existence, chaining, orientation, area; record edge usage
    usage: dict[str, list[tuple[str, int]]] = defaultdict(list)
    for face in faces:
        fw = f"{where}:{face.id}"
        loops = [("boundary", face.boundary)] + [(f"hole {i + 1}", h) for i, h in enumerate(face.holes)]
        total_area, loops_ok = 0.0, True
        for name, loop in loops:
            missing = [eid for eid, _ in loop if eid not in edges]
            if missing:
                issues.append(error(fw, f"{name} uses unknown or invalid edge {', '.join(missing)}"))
                loops_ok = False
                continue
            for eid, d in loop:
                usage[eid].append((face.id, d))
            chain_ok = True
            for i, (eid, d) in enumerate(loop):
                nid, nd = loop[(i + 1) % len(loop)]
                end = edges[eid].to if d == 1 else edges[eid].from_
                start = edges[nid].from_ if nd == 1 else edges[nid].to
                if end != start:
                    issues.append(error(fw, f"{name} is not closed: {eid} ends at {end} but {nid} starts at {start}"))
                    chain_ok = False
                    break
            if not chain_ok:
                loops_ok = False
                continue
            a = loop_area(loop, edges, model.vertices)
            if name == "boundary" and a <= 0:
                issues.append(error(fw, "boundary must run counter-clockwise (its signed area is not positive)"))
                loops_ok = False
            elif name != "boundary" and a >= 0:
                issues.append(error(fw, f"{name} must run clockwise"))
                loops_ok = False
            total_area += a
        if loops_ok:
            tol = max(AREA_TOL_ABS_MM2, AREA_TOL_REL * total_area)
            if abs(total_area - face.area_mm2) > tol:
                issues.append(error(fw, f"area_mm2 {face.area_mm2} does not match the geometry ({total_area:.4f})"))
        if face.id in face.neighbors:
            issues.append(error(fw, "lists itself as a neighbor"))

    # Shared-edge rule: each edge is walked at most once in each direction, by different faces
    computed: dict[str, set[str]] = defaultdict(set)
    for eid in sorted(edges):
        uses = usage.get(eid, [])
        if not uses:
            issues.append(warning(f"{where}:{eid}", f"edge is not used by any {word}"))
        elif len(uses) > 2:
            issues.append(error(f"{where}:{eid}", f"edge is used {len(uses)} times; a boundary is shared by at most two {word}s"))
        elif len(uses) == 2:
            (pa, da), (pb, db) = uses
            if da == db:
                issues.append(error(f"{where}:{eid}", f"{pa} and {pb} walk this edge the same way; one must use it reversed"))
            elif pa == pb:
                issues.append(error(f"{where}:{eid}", f"{pa} uses this edge on both sides"))
            else:
                computed[pa].add(pb)
                computed[pb].add(pa)
    for face in faces:
        if set(face.neighbors) != computed.get(face.id, set()):
            want = sorted(computed.get(face.id, set()))
            issues.append(error(f"{where}:{face.id}", f"neighbors {sorted(face.neighbors)} do not match shared edges {want}"))
    return issues


def check_planar(pm: PlanarMap, cfg: Configs | None = None, where: str = "planar") -> list[Issue]:
    cfg = cfg or Configs()
    issues = check_graph(pm, where, "region")
    if cfg.glazes is not None:
        for r in pm.regions:
            if cfg.glazes.get(r.glaze) is None:
                issues.append(error(f"{where}:{r.id}", f"glaze {r.glaze} is not in the glaze library"))
    return issues


def check_pieces(pf: PieceFile, cfg: Configs | None = None, where: str = "pieces") -> list[Issue]:
    cfg = cfg or Configs()
    issues = check_graph(pf, where, "piece")
    for d in _duplicates([p.id for p in pf.panels]):
        issues.append(error(where, f"duplicate panel id {d}"))
    panel_ids = {p.id for p in pf.panels}
    for piece in pf.pieces:
        pw = f"{where}:{piece.id}"
        if piece.panel is not None and piece.panel not in panel_ids:
            issues.append(error(pw, f"panel {piece.panel} is not defined"))
        for s in piece.spares:
            if not s.startswith(piece.id + "-S"):
                issues.append(error(pw, f"spare {s} does not belong to {piece.id}"))

    # Against configs
    if cfg.glazes is not None:
        for piece in pf.pieces:
            if cfg.glazes.get(piece.glaze) is None:
                issues.append(error(f"{where}:{piece.id}", f"glaze {piece.glaze} is not in the glaze library"))
    if cfg.rules is not None:
        if abs(pf.joint_clearance_mm - cfg.rules.joint_clearance_mm) > 1e-9:
            issues.append(
                warning(where, f"joint_clearance_mm {pf.joint_clearance_mm} differs from the rules ({cfg.rules.joint_clearance_mm})")
            )
        for piece in pf.pieces:
            if piece.risk is None:
                continue
            level = cfg.rules.risk_level(piece.risk.score)
            if level != piece.risk.level:
                issues.append(warning(f"{where}:{piece.id}", f"risk score {piece.risk.score} is '{level}', not '{piece.risk.level}'"))
            want = cfg.rules.spares_for(piece.risk.level)
            if len(piece.spares) != want:
                issues.append(warning(f"{where}:{piece.id}", f"{piece.risk.level} risk should have {want} spares, has {len(piece.spares)}"))
    return issues
