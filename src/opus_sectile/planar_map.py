"""Stage 5: design shapes → clean color regions → shared-edge planar map.

1. Node every shape outline (plus the canvas edge) on a 1 µm grid and
   polygonize: the faces tile the canvas exactly and share identical edges.
2. Give each face the glaze of the topmost shape covering it.
3. Regions = connected faces of one glaze. Regions under the minimum area are
   merged into the neighbor they share the longest edge with (repeat until none).
4. Region boundaries become chains between junctions; closed rings get two
   anchor vertices so no edge starts and ends at the same point.
5. Optional smoothing, then two-region corners are filleted on the shared
   chain, so both neighbors get the identical arc (stored as polyline bulges).
6. Faces of the final map are traced with a half-edge walk.

Everything is deterministic: no randomness, and every ordering is explicit.
"""

from __future__ import annotations

import math
from collections import defaultdict
from dataclasses import dataclass, field

import shapely
import shapely.affinity
from shapely.geometry import LineString, box
from shapely.geometry.polygon import orient
from shapely.ops import polygonize

from . import __version__
from .color import ciede2000, srgb8_to_lab
from .geometry import loop_area, loop_points
from .issues import Issue, error, warning
from .models.graph import Edge, LineGeom, PolylineGeom
from .models.planar import PlanarMap, Region
from .frame import Frame
from .svg_import import SvgDesign

GRID_MM = 1e-3
OUT_DECIMALS = 4
OUTSIDE = -1
SHARP_DEG = 20.0  # deflection at or above this is a "corner"; below, a curve point

Pt = tuple[float, float]


@dataclass
class PlanarOptions:
    min_area_mm2: float
    min_feature_width_mm: float
    corner_radius_mm: float
    chord_tol_mm: float
    simplify_mm: float = 0.0
    background: str | None = None
    max_delta_e: float = 10.0
    seed: int = 0
    pieces_from_shapes: bool = False  # each design shape stays its own region (manual segmentation)


@dataclass
class PlanarReport:
    issues: list[Issue] = field(default_factory=list)
    color_matches: dict[str, tuple[str, float | None]] = field(default_factory=dict)
    shapes: int = 0
    faces: int = 0
    specks_merged: int = 0
    fillets: int = 0
    reduced_corners: list[tuple[Pt, float]] = field(default_factory=list)
    tight_curve_points: int = 0
    tightest_curve_mm: float | None = None
    junctions: int = 0
    pinch_points: list[Pt] = field(default_factory=list)  # shapes meeting at a single point (an error)


# --------------------------------------------------------------------------
# Colors
# --------------------------------------------------------------------------


def resolve_glazes(design: SvgDesign, palette: list[str], fired_labs: dict[str, tuple], opts: PlanarOptions, report: PlanarReport) -> list[str | None]:
    """Glaze per shape: a `data-glaze` attribute wins, else the nearest measured palette color."""
    out: list[str | None] = []
    candidates = [(g, fired_labs[g]) for g in palette if g in fired_labs]
    for s in design.shapes:
        if s.glaze:
            if palette and s.glaze not in palette:
                report.issues.append(error(s.label, f"data-glaze {s.glaze} is not in the project palette"))
            out.append(s.glaze)
            report.color_matches.setdefault(s.fill, (s.glaze, None))
            continue
        if not candidates:
            report.issues.append(
                error(s.label, f"fill {s.fill} has no data-glaze and no palette glaze has a measured color to match")
            )
            out.append(None)
            continue
        lab = srgb8_to_lab(tuple(int(s.fill[i : i + 2], 16) for i in (1, 3, 5)))
        best, de = min(((g, ciede2000(lab, gl)) for g, gl in candidates), key=lambda t: (t[1], t[0]))
        if de > opts.max_delta_e:
            report.issues.append(error(s.label, f"fill {s.fill} is ΔE {de:.1f} from the nearest palette glaze {best}"))
        out.append(best)
        report.color_matches.setdefault(s.fill, (best, round(de, 2)))
    return out


# --------------------------------------------------------------------------
# Faces and regions
# --------------------------------------------------------------------------


class _Faces:
    """Faces of the arrangement; `labels[k]` = (glaze, group) decides which faces join."""

    def __init__(self, faces: list[shapely.Polygon], labels: list[tuple]):
        self.polys = faces
        self.labels = labels
        self.area = [f.area for f in faces]
        self.absorbed = [0] * len(faces)
        self.owner: dict[tuple[Pt, Pt], int] = {}
        for k, f in enumerate(faces):
            f = orient(f, 1.0)
            for ring in (f.exterior, *f.interiors):
                cs = list(ring.coords)[:-1]
                for i, a in enumerate(cs):
                    self.owner[(a, cs[(i + 1) % len(cs)])] = k
        # face adjacency with shared length
        self.shared: dict[int, dict[int, float]] = defaultdict(lambda: defaultdict(float))
        for (a, b), k in self.owner.items():
            other = self.owner.get((b, a), OUTSIDE)
            if other != OUTSIDE:
                self.shared[k][other] += math.dist(a, b)

    def components(self) -> list[int]:
        parent = list(range(len(self.polys)))

        def find(x):
            while parent[x] != x:
                parent[x] = parent[parent[x]]
                x = parent[x]
            return x

        for k, nbrs in self.shared.items():
            for j in nbrs:
                if self.labels[k] == self.labels[j]:
                    a, b = find(k), find(j)
                    if a != b:
                        parent[max(a, b)] = min(a, b)
        return [find(k) for k in range(len(self.polys))]


def _is_border(label: tuple) -> bool:
    return isinstance(label[1], tuple) and label[1][0] == "border"


def _merge_specks(faces: _Faces, min_area: float, report: PlanarReport) -> list[int]:
    """Merge small design regions into neighbors. Border pieces are never merged away, and only
    take in a speck that touches nothing else."""
    while True:
        comp = faces.components()
        area: dict[int, float] = defaultdict(float)
        members: dict[int, list[int]] = defaultdict(list)
        for k, c in enumerate(comp):
            area[c] += faces.area[k]
            members[c].append(k)
        shared: dict[int, dict[int, float]] = defaultdict(lambda: defaultdict(float))
        for k, nbrs in faces.shared.items():
            for j, length in nbrs.items():
                if comp[k] != comp[j]:
                    shared[comp[k]][comp[j]] += length
        fixed = {c: _is_border(faces.labels[members[c][0]]) for c in members}
        specks = sorted((area[c], c) for c in area if area[c] < min_area and shared.get(c) and not fixed[c])
        if not specks:
            return comp
        _, c = specks[0]
        target = max(shared[c].items(), key=lambda t: (not fixed[t[0]], t[1], -t[0]))[0]
        if fixed[target]:
            report.issues.append(warning("design", "a speck touching only the border was merged into a border piece"))
        glaze = faces.labels[members[target][0]]
        sink = members[target][0]
        for k in members[c]:
            faces.labels[k] = glaze
            faces.absorbed[sink] += faces.absorbed[k]
            faces.absorbed[k] = 0
        faces.absorbed[sink] += 1
        report.specks_merged += 1


# --------------------------------------------------------------------------
# Chains
# --------------------------------------------------------------------------


def _turn(a: Pt, b: Pt, c: Pt) -> float:
    ux, uy = b[0] - a[0], b[1] - a[1]
    vx, vy = c[0] - b[0], c[1] - b[1]
    return math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)


def _drop_collinear(pts: list[Pt]) -> list[Pt]:
    out = [pts[0]]
    for i in range(1, len(pts) - 1):
        if abs(_turn(out[-1], pts[i], pts[i + 1])) > 1e-9:
            out.append(pts[i])
    out.append(pts[-1])
    return out


@dataclass
class _Chain:
    pts: list[Pt]
    left: int
    right: int
    bulges: list[float] = field(default_factory=list)


def _extract_chains(faces: _Faces, comp: list[int]) -> tuple[list[_Chain], set[Pt]]:
    def region_of(face: int) -> int:
        return OUTSIDE if face == OUTSIDE else comp[face]

    left_of: dict[tuple[Pt, Pt], int] = {}
    for (a, b), k in faces.owner.items():
        r_left = comp[k]
        r_right = region_of(faces.owner.get((b, a), OUTSIDE))
        if r_left != r_right:
            left_of[(a, b)] = r_left
            left_of.setdefault((b, a), r_right)
    incident: dict[Pt, list[Pt]] = defaultdict(list)
    for a, b in left_of:
        incident[a].append(b)  # each undirected segment appears once from each end

    def pair(a, b):
        return frozenset((left_of[(a, b)], left_of[(b, a)]))

    nodes = {p for p, nb in incident.items() if len(nb) != 2 or pair(p, nb[0]) != pair(p, nb[1])}

    visited: set[tuple[Pt, Pt]] = set()
    chains: list[_Chain] = []

    def walk(start: Pt, nxt: Pt) -> list[Pt]:
        pts = [start, nxt]
        visited.update({(start, nxt), (nxt, start)})
        prev, cur = start, nxt
        while cur not in nodes:
            a, b = incident[cur]
            nn = b if a == prev else a
            if (cur, nn) in visited:
                break
            visited.update({(cur, nn), (nn, cur)})
            pts.append(nn)
            prev, cur = cur, nn
        return pts

    for p in sorted(nodes):
        for q in sorted(incident[p]):
            if (p, q) not in visited:
                pts = walk(p, q)
                chains.append(_Chain(pts, left_of[(pts[0], pts[1])], left_of[(pts[1], pts[0])]))

    # Closed rings with no junction: add two anchors at segment midpoints.
    for p in sorted(incident):
        for q in sorted(incident[p]):
            if (p, q) in visited:
                continue
            ring = walk(p, q)  # returns to p
            if ring[-1] == ring[0]:
                ring = ring[:-1]
            n = len(ring)
            segs = [(ring[i], ring[(i + 1) % n]) for i in range(n)]
            lengths = [math.dist(a, b) for a, b in segs]
            i0 = max(range(n), key=lambda i: (lengths[i], [-c for c in _mid(*segs[i])]))
            half = sum(lengths) / 2
            acc, i1 = lengths[i0] / 2, i0
            while acc < half:
                i1 = (i1 + 1) % n
                acc += lengths[i1]
            if i1 == i0:
                i1 = (i0 + n // 2) % n
            a0, a1 = _mid(*segs[i0]), _mid(*segs[i1])
            nodes.update({a0, a1})
            seq = [a0] + [ring[(i0 + 1 + k) % n] for k in range(n)]  # a0, then ring points in order
            j = (i1 - i0) % n  # ring points before a1
            first = seq[: j + 1] + [a1]
            second = [a1] + seq[j + 1 :] + [a0]
            for part in (first, second):
                chains.append(_Chain(part, left_of[(segs[i0][0], segs[i0][1])], left_of[(segs[i0][1], segs[i0][0])]))
    for c in chains:
        c.pts = _drop_collinear(c.pts)
        c.bulges = [0.0] * (len(c.pts) - 1)
    return chains, nodes


def _mid(a: Pt, b: Pt) -> Pt:
    return ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)


# --------------------------------------------------------------------------
# Corner fillets on two-region chains
# --------------------------------------------------------------------------


def _fillet(chain: _Chain, radius: float, tol: float, report: PlanarReport) -> None:
    pts = chain.pts
    n = len(pts)
    if n < 3 or radius <= 0:
        return
    seg = [math.dist(pts[i], pts[i + 1]) for i in range(n - 1)]
    out, bulges = [pts[0]], []
    for i in range(1, n - 1):
        phi = _turn(pts[i - 1], pts[i], pts[i + 1])
        half = abs(phi) / 2
        if radius * (1 / math.cos(half) - 1) <= tol:
            out.append(pts[i])
            bulges.append(0.0)
            continue
        avail = min(seg[i - 1], seg[i]) / 2
        t, r = radius * math.tan(half), radius
        if t > avail:
            t, r = avail, avail / math.tan(half)
            if math.degrees(abs(phi)) >= SHARP_DEG:
                report.reduced_corners.append((pts[i], r))
            else:
                report.tight_curve_points += 1
                report.tightest_curve_mm = r if report.tightest_curve_mm is None else min(report.tightest_curve_mm, r)
        ux, uy = (pts[i][0] - pts[i - 1][0]) / seg[i - 1], (pts[i][1] - pts[i - 1][1]) / seg[i - 1]
        vx, vy = (pts[i + 1][0] - pts[i][0]) / seg[i], (pts[i + 1][1] - pts[i][1]) / seg[i]
        t1 = (pts[i][0] - ux * t, pts[i][1] - uy * t)
        t2 = (pts[i][0] + vx * t, pts[i][1] + vy * t)
        if math.dist(t1, out[-1]) > 1e-9:
            out.append(t1)
            bulges.append(0.0)
        out.append(t2)
        bulges.append(math.tan(phi / 4))
        if math.degrees(abs(phi)) >= SHARP_DEG:
            report.fillets += 1
    out.append(pts[-1])
    bulges.append(0.0)
    chain.pts, chain.bulges = out, bulges


def _round_chain(chain: _Chain) -> None:
    pts = [(round(x, OUT_DECIMALS), round(y, OUT_DECIMALS)) for x, y in chain.pts]
    out, bulges = [pts[0]], []
    for p, b in zip(pts[1:], chain.bulges):
        if p == out[-1]:
            continue
        out.append(p)
        bulges.append(b)
    chain.pts, chain.bulges = out, bulges


def _reverse(chain: _Chain) -> None:
    chain.pts.reverse()
    chain.bulges = [-b for b in reversed(chain.bulges)]
    chain.left, chain.right = chain.right, chain.left


# --------------------------------------------------------------------------
# Build
# --------------------------------------------------------------------------


def build_planar_map(
    design: SvgDesign,
    palette: list[str],
    fired_labs: dict[str, tuple],
    opts: PlanarOptions,
    frame: Frame | None = None,
) -> tuple[PlanarMap | None, PlanarReport]:
    """Build the planar map. With a `frame`, the design is fitted into the frame's inner area
    (clipped to its shape) and the border pieces join the same map."""
    report = PlanarReport(issues=list(design.issues), shapes=len(design.shapes))
    if frame is not None:
        report.issues.extend(frame.issues)
    if any(i.level == "error" for i in report.issues):
        return None, report
    glazes = resolve_glazes(design, palette, fired_labs, opts, report)
    if any(i.level == "error" for i in report.issues):
        return None, report

    border = frame.pieces if frame is not None else []
    if frame is None:
        canvas = box(0, 0, design.width_mm, design.height_mm)
        inner = canvas
        geoms = [s.geom for s in design.shapes]
    else:
        canvas, inner = frame.outer, frame.inner
        x0, y0, x1, y1 = inner.bounds
        sx, sy = (x1 - x0) / design.width_mm, (y1 - y0) / design.height_mm
        if abs(sx / sy - 1) > 0.01:
            report.issues.append(
                error(
                    "design",
                    f"design is {design.width_mm:g}x{design.height_mm:g} mm but the inner area is "
                    f"{x1 - x0:g}x{y1 - y0:g} mm; the proportions differ by more than 1%",
                )
            )
            return None, report
        if abs(sx - 1) > 1e-3:
            report.issues.append(warning("design", f"design scaled by {sx * 100:.1f}% to fit the inner area"))
        geoms = [shapely.affinity.affine_transform(s.geom, [sx, 0, 0, sy, x0, y0]).intersection(inner) for s in design.shapes]
    lines = [canvas.exterior]
    if border:
        lines.append(inner.exterior)
        lines += [bp.polygon.boundary for bp in border]
    lines += [g.boundary for g in geoms if not g.is_empty]
    noded = shapely.unary_union(lines, grid_size=GRID_MM)
    polys = [p for p in polygonize(noded) if p.area > 0]
    polys.sort(key=lambda p: (round(p.bounds[0], 6), round(p.bounds[1], 6), round(p.area, 6)))
    report.faces = len(polys)

    prepared = geoms
    for g in prepared:
        shapely.prepare(g)
    border_polys = [bp.polygon for bp in border]
    for g in border_polys:
        shapely.prepare(g)
    labels: list[tuple] = []
    face_shape: list[int] = []
    uncovered = 0.0
    for p in polys:
        rp = p.representative_point()
        bi = next((i for i, g in enumerate(border_polys) if g.contains(rp)), None) if border else None
        if bi is not None:
            face_shape.append(-2)
            labels.append((border[bi].glaze, ("border", bi)))
            continue
        top = next((i for i in range(len(prepared) - 1, -1, -1) if prepared[i].contains(rp)), -1)
        glaze = glazes[top] if top >= 0 else opts.background
        if glaze is None:
            uncovered += p.area
        face_shape.append(top)
        labels.append((glaze, top if opts.pieces_from_shapes else None))
    if uncovered > 0:
        report.issues.append(
            error("design", f"{uncovered:.1f} mm² of the canvas is not covered by any filled shape (use --background)")
        )
        return None, report

    faces = _Faces(polys, labels)
    comp = _merge_specks(faces, opts.min_area_mm2, report)

    # Region geometry (for ordering and thin checks) and ids in reading order
    members: dict[int, list[int]] = defaultdict(list)
    for k, c in enumerate(comp):
        members[c].append(k)
    region_geom = {c: shapely.union_all([polys[k] for k in ks], grid_size=GRID_MM) for c, ks in members.items()}

    def is_border(c):
        return _is_border(faces.labels[members[c][0]])

    def reading_key(c):
        if is_border(c):
            return (1, border[faces.labels[members[c][0]][1][1]].order, 0.0)
        rp = region_geom[c].representative_point()
        return (0, -round(rp.y, 3), round(rp.x, 3))

    order = sorted(members, key=reading_key)
    rid = {c: f"R-{i:03d}" for i, c in enumerate(order, 1)}
    for c in order:
        if is_border(c):
            continue
        g = region_geom[c]
        if g.buffer(-opts.min_feature_width_mm / 2).is_empty:
            report.issues.append(warning(rid[c], f"narrower than min_feature_width ({opts.min_feature_width_mm} mm) everywhere"))

    chains, nodes = _extract_chains(faces, comp)
    if opts.simplify_mm > 0:
        for ch in chains:
            simple = LineString(ch.pts).simplify(opts.simplify_mm, preserve_topology=False)
            ch.pts = [tuple(c) for c in simple.coords]
            ch.bulges = [0.0] * (len(ch.pts) - 1)
    for ch in chains:
        if ch.left != OUTSIDE and ch.right != OUTSIDE:
            _fillet(ch, opts.corner_radius_mm, opts.chord_tol_mm, report)
        _round_chain(ch)

    # Vertex ids by position; edges from lower to higher vertex id
    node_pts = sorted({ch.pts[0] for ch in chains} | {ch.pts[-1] for ch in chains})
    vidx = {p: i for i, p in enumerate(node_pts, 1)}
    vid = {p: f"V-{i:04d}" for p, i in vidx.items()}
    for ch in chains:
        if vidx[ch.pts[0]] > vidx[ch.pts[-1]]:
            _reverse(ch)
    chains.sort(key=lambda ch: (vidx[ch.pts[0]], vidx[ch.pts[-1]], ch.pts[1:-1] or [(math.inf, math.inf)], ch.bulges))
    report.junctions = sum(1 for p in node_pts if sum((ch.pts[0] == p) + (ch.pts[-1] == p) for ch in chains) >= 3)

    edges: list[Edge] = []
    for i, ch in enumerate(chains, 1):
        geom = (
            LineGeom(type="line")
            if len(ch.pts) == 2 and ch.bulges[0] == 0
            else PolylineGeom(type="polyline", points=ch.pts[1:-1], bulges=ch.bulges)
        )
        edges.append(Edge.model_validate({"id": f"E-{i:04d}", "from": vid[ch.pts[0]], "to": vid[ch.pts[-1]], "geom": geom}))
    vertices = {vid[p]: p for p in node_pts}
    edge_by_id = {e.id: e for e in edges}

    # Half-edge walk: next(h) = outgoing edge just clockwise of h's twin at h's end vertex
    out_at: dict[str, list[tuple[float, str, int]]] = defaultdict(list)
    for e, ch in zip(edges, chains):
        a0, a1 = ch.pts[0], ch.pts[1]
        b0, b1 = ch.pts[-1], ch.pts[-2]
        out_at[e.from_].append((math.atan2(a1[1] - a0[1], a1[0] - a0[0]), e.id, 1))
        out_at[e.to].append((math.atan2(b1[1] - b0[1], b1[0] - b0[0]), e.id, -1))
    for v in out_at:
        out_at[v].sort()
    left = {}
    for e, ch in zip(edges, chains):
        left[(e.id, 1)], left[(e.id, -1)] = ch.left, ch.right

    def next_half(h):
        eid, d = h
        end = edge_by_id[eid].to if d == 1 else edge_by_id[eid].from_
        ring = out_at[end]
        idx = next(i for i, (_, e2, d2) in enumerate(ring) if e2 == eid and d2 == -d)
        _, e3, d3 = ring[idx - 1]
        return (e3, d3)

    seen = set()
    loops: dict[int, list[list[tuple[str, int]]]] = defaultdict(list)
    for e in edges:
        for d in (1, -1):
            h = (e.id, d)
            if h in seen or left[h] == OUTSIDE:
                continue
            cycle = []
            while h not in seen:
                seen.add(h)
                cycle.append(h)
                h = next_half(h)
            owners = {left[x] for x in cycle}
            if len(owners) != 1:
                report.issues.append(error("planar", "internal: a face cycle crosses regions"))
                return None, report
            k = min(range(len(cycle)), key=lambda i: cycle[i])
            loops[owners.pop()].append(cycle[k:] + cycle[:k])

    regions: list[Region] = []
    neighbors: dict[int, set[int]] = defaultdict(set)
    for ch in chains:
        if ch.left != OUTSIDE and ch.right != OUTSIDE:
            neighbors[ch.left].add(ch.right)
            neighbors[ch.right].add(ch.left)
    for c in order:
        outer = [l for l in loops[c] if loop_area(l, edge_by_id, vertices) > 0]
        holes = sorted([l for l in loops[c] if loop_area(l, edge_by_id, vertices) < 0])
        if len(outer) != 1:
            report.issues.append(error(rid[c], f"region has {len(outer)} outer boundaries"))
            return None, report
        area = sum(loop_area(l, edge_by_id, vertices) for l in outer + holes)
        regions.append(
            Region(
                id=rid[c],
                glaze=faces.labels[members[c][0]][0],
                part="border" if is_border(c) else "design",
                label=(
                    border[faces.labels[members[c][0]][1][1]].label
                    if is_border(c)
                    else _region_label(design, [face_shape[k] for k in members[c]], [faces.area[k] for k in members[c]])
                ),
                boundary=[list(h) for h in outer[0]],
                holes=[[list(h) for h in l] for l in holes],
                neighbors=sorted(rid[n] for n in neighbors[c]),
                area_mm2=round(area, OUT_DECIMALS),
                merged_specks=sum(faces.absorbed[k] for k in members[c]),
            )
        )
        poly = shapely.Polygon(
            loop_points(outer[0], edge_by_id, vertices, opts.chord_tol_mm),
            [loop_points(h, edge_by_id, vertices, opts.chord_tol_mm) for h in holes],
        )
        if not poly.is_valid:
            # A loop that passes the same vertex twice: shapes of other regions meet at a single point
            # there, leaving this region two zero-angle spikes. Not makeable; report where.
            seen: dict[str, int] = defaultdict(int)
            for loop in outer + holes:
                for eid, d in loop:
                    e = edge_by_id[eid]
                    seen[e.to if d == 1 else e.from_] += 1
            pinches = sorted(tuple(vertices[v]) for v, n in seen.items() if n > 1)
            if pinches:
                report.pinch_points.extend(pinches)
                where = ", ".join(f"({x:.1f}, {y:.1f})" for x, y in pinches)
                report.issues.append(error(rid[c], f"shapes meet at a single point at {where}; overlap them or move them apart"))
            else:
                report.issues.append(error(rid[c], f"region outline is invalid after rounding: {shapely.is_valid_reason(poly)}"))

    pm = PlanarMap(
        kind="planar_map",
        source=design.path.name,
        canvas_mm=(
            (round(design.width_mm, OUT_DECIMALS), round(design.height_mm, OUT_DECIMALS))
            if frame is None
            else tuple(round(v, OUT_DECIMALS) for v in frame.size)
        ),
        corner_radius_mm=opts.corner_radius_mm,
        generator={"version": __version__, "seed": opts.seed},
        vertices=vertices,
        edges=edges,
        regions=regions,
    )
    return pm.canonical(), report


def _region_label(design: SvgDesign, shapes: list[int], areas: list[float]) -> str | None:
    by_shape: dict[int, float] = defaultdict(float)
    for i, a in zip(shapes, areas):
        by_shape[i] += a
    top = max(by_shape.items(), key=lambda t: (t[1], -t[0]))[0]
    return design.shapes[top].element_id if top >= 0 else None
