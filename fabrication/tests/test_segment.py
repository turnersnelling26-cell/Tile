"""Stage 6 segmentation and the shape rules it serves (deterministic, no design tools involved)."""

import math

import numpy as np
import pytest
import shapely

from opus_sectile import canonical
from opus_sectile.check import CheckContext, check_layout
from opus_sectile.geometry import flatten, loop_area
from opus_sectile.io import load, load_configs
from opus_sectile.models.graph import Edge
from opus_sectile.planar_map import PlanarOptions, build_planar_map
from opus_sectile.segment import _Graph, merge_faces, segment, split_edge_geoms, to_piece_file
from opus_sectile.svg_import import load_svg
from opus_sectile.validate import Configs, check_pieces

from .conftest import CONFIG, EXAMPLES

HEX = {"glaze:amaco-po-20": "#2f5f8f", "glaze:mayco-sw-101": "#e8d3b0", "glaze:example-a": "#7a2e2a", "glaze:example-b": "#5f8a3c"}


def opts(**kw):
    base = dict(min_area_mm2=100.0, min_feature_width_mm=8.0, corner_radius_mm=2.0, chord_tol_mm=0.01)
    base.update(kw)
    return PlanarOptions(**base)


def test_pinch_points_are_reported(tmp_path):
    """Two squares touching at one corner leave the background two zero-angle spikes."""
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="200mm" height="200mm" viewBox="0 0 200 200">'
        '<rect width="200" height="200" fill="#2f5f8f" data-glaze="glaze:amaco-po-20"/>'
        '<rect x="40" y="40" width="60" height="60" fill="#7a2e2a" data-glaze="glaze:example-a"/>'
        '<rect x="100" y="100" width="60" height="60" fill="#e8d3b0" data-glaze="glaze:mayco-sw-101"/>'
        "</svg>\n"
    )
    (tmp_path / "p.svg").write_text(svg)
    pm, rep = build_planar_map(load_svg(tmp_path / "p.svg", 0.01), list(HEX), {}, opts(), None)
    assert rep.pinch_points == [(100.0, 100.0)]
    assert any("meet at a single point at (100.0, 100.0)" in i.message for i in rep.issues)


@pytest.fixture(scope="module")
def heron_segmented():
    rules = load_configs(CONFIG).rules
    pm = load(EXAMPLES / "panel-test.json")
    pf, rep = segment(pm, rules, "follow_subject", 0.5, 300.0)
    return pm, pf, rep, rules


def test_segmentation_is_valid_and_conserves_area(heron_segmented):
    pm, pf, rep, rules = heron_segmented
    assert check_pieces(pf, Configs(), "x") == [] or not [i for i in check_pieces(pf, Configs(), "x") if i.level == "error"]
    assert len(pf.pieces) > len(pm.regions) and rep.cuts == len(pf.pieces) - len(pm.regions)
    assert sum(p.area_mm2 for p in pf.pieces) == pytest.approx(sum(r.area_mm2 for r in pm.regions), abs=0.05)
    # every piece came from one region and kept its glaze
    region_glaze = {r.label or r.id: r.glaze for r in pm.regions}
    assert all(region_glaze[p.region] == p.glaze for p in pf.pieces)
    # panels: a 600x400 panel on a 300 mm grid
    assert [p.id for p in pf.panels] == ["A1", "A2", "B1", "B2"] and all(p.panel for p in pf.pieces)


def test_segmentation_meets_size_limits_except_where_reported(heron_segmented):
    pm, pf, rep, rules = heron_segmented
    res = check_layout(pf, CheckContext(rules=rules))
    too_big = {v.face for v in res.violations if v.rule in ("max_size", "max_aspect")}
    regions = {p.id: p.region for p in pf.pieces}
    assert {regions[f] for f in too_big} <= set(rep.unsplittable)


def test_segmentation_cuts_meet_the_outline_steeply(heron_segmented):
    """Cuts are new straight edges whose ends are T-junctions; at both ends the cut is near perpendicular."""
    pm, pf, rep, rules = heron_segmented
    old = {e.id for e in pm.edges}
    angles = []
    edges = {e.id: e for e in pf.edges}
    by_vertex = {}
    for e in pf.edges:
        for v in (e.from_, e.to):
            by_vertex.setdefault(v, []).append(e)
    for e in pf.edges:
        if e.id in old or e.geom.type != "line":
            continue
        for v, other_end in ((e.from_, e.to), (e.to, e.from_)):
            p, q = pf.vertices[v], pf.vertices[other_end]
            cut = math.atan2(q[1] - p[1], q[0] - p[0])
            for f in by_vertex[v]:
                if f.id == e.id:
                    continue
                pts = flatten(f, pf.vertices, 0.01)
                if f.to == v:
                    pts = pts[::-1]
                nxt = next((x for x in pts[1:] if math.dist(x, p) > 0.3), pts[-1])
                d = math.degrees(abs((math.atan2(nxt[1] - p[1], nxt[0] - p[0]) - cut + math.pi) % (2 * math.pi) - math.pi))
                angles.append(min(d, 180 - d))
    assert angles and np.median(angles) > 70


def test_segmentation_is_deterministic(heron_segmented):
    pm, pf, rep, rules = heron_segmented
    again, _ = segment(pm, rules, "follow_subject", 0.5, 300.0)
    assert canonical.dumps(again) == canonical.dumps(pf)


def test_regular_seams(heron_segmented):
    pm, _, _, rules = heron_segmented
    pf, rep = segment(pm, rules, "regular", 0.5, 300.0)
    assert not [i for i in check_pieces(pf, Configs(), "x") if i.level == "error"]


@pytest.mark.parametrize(
    "geom",
    [
        {"type": "line"},
        {"type": "arc", "center": [5.0, 0.0], "ccw": True},
        {"type": "polyline", "points": [[5.0, 5.0]], "bulges": [0.3, -0.2]},
        {"type": "cubic", "c1": [2.0, 6.0], "c2": [8.0, 6.0]},
    ],
)
def test_split_edge_keeps_the_curve(geom):
    vertices = {"V-0001": [0.0, 0.0], "V-0002": [10.0, 0.0]}
    if geom["type"] == "arc":
        vertices["V-0002"] = [10.0, 0.0]
    e = Edge.model_validate({"id": "E-0001", "from": "V-0001", "to": "V-0002", "geom": geom})
    pts = flatten(e, vertices, 0.001)
    mid = pts[len(pts) // 3]
    q, g1, g2 = split_edge_geoms(e, vertices, (mid[0] + 0.01, mid[1] + 0.01))
    assert math.dist(q, mid) < 0.05
    v2 = dict(vertices, **{"V-0003": list(q)})
    e1 = Edge.model_validate({"id": "E-0002", "from": "V-0001", "to": "V-0003", "geom": g1})
    e2 = Edge.model_validate({"id": "E-0003", "from": "V-0003", "to": "V-0002", "geom": g2})
    whole = shapely.LineString(pts)
    halves = shapely.LineString(flatten(e1, v2, 0.001) + flatten(e2, v2, 0.001)[1:])
    assert whole.hausdorff_distance(halves) < 0.01
    from opus_sectile.geometry import area_term

    assert area_term(e1, v2) + area_term(e2, v2) == pytest.approx(area_term(e, vertices), abs=1e-3)


def test_merge_faces_undoes_a_cut(heron_segmented):
    pm, pf, rep, rules = heron_segmented
    G = _Graph(pf, rules.chord_tolerance_mm)
    users = {}
    for fid, f in G.faces.items():
        for eid, _ in f.boundary:
            users.setdefault(eid, []).append(fid)
    a, b = next(v for v in users.values() if len(v) == 2 and G.faces[v[0]].region == G.faces[v[1]].region)
    total = loop_area(G.faces[a].boundary, G.edges, G.vertices) + loop_area(G.faces[b].boundary, G.edges, G.vertices)
    nid = merge_faces(G, a, b)
    merged = G.faces[nid]
    assert loop_area(merged.boundary, G.edges, G.vertices) + sum(loop_area(h, G.edges, G.vertices) for h in merged.holes) == pytest.approx(
        total + sum(loop_area(h, G.edges, G.vertices) for h in merged.holes), abs=1e-3
    )
    out = to_piece_file(G, pf.generator, 0.5, 300.0)
    assert len(out.pieces) == len(pf.pieces) - 1
    assert not [i for i in check_pieces(out, Configs(), "x") if i.level == "error"]



def test_segmentation_on_curved_outlines_is_valid(tmp_path):
    """Cuts through a disc and a ring land on polyline points of the flattened circles."""
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="400mm" height="400mm" viewBox="0 0 400 400">'
        '<rect width="400" height="400" fill="#2f5f8f" data-glaze="glaze:amaco-po-20"/>'
        '<circle cx="200" cy="200" r="150" fill="#e8d3b0" data-glaze="glaze:mayco-sw-101"/>'
        '<circle cx="200" cy="200" r="90" fill="#7a2e2a" data-glaze="glaze:example-a"/>'
        "</svg>\n"
    )
    (tmp_path / "c.svg").write_text(svg)
    pm, rep = build_planar_map(load_svg(tmp_path / "c.svg", 0.01), list(HEX), {}, opts(), None)
    rules = load_configs(CONFIG).rules
    for style in ("follow_subject", "regular"):
        pf, srep = segment(pm, rules, style, 0.5, 300.0)
        assert not [str(i) for i in check_pieces(pf, Configs(), "x") if i.level == "error"], style
        assert sum(p.area_mm2 for p in pf.pieces) == pytest.approx(400 * 400, abs=0.05)
        assert len(pf.pieces) > len(pm.regions)


def test_polyline_split_at_an_existing_point():
    e = Edge.model_validate({"id": "E-0001", "from": "V-0001", "to": "V-0002",
                             "geom": {"type": "polyline", "points": [[5.0, 0.0], [10.0, 5.0]], "bulges": [0.0, 0.2, 0.0]}})
    vertices = {"V-0001": [0.0, 0.0], "V-0002": [10.0, 10.0]}
    q, g1, g2 = split_edge_geoms(e, vertices, (5.0, 0.0))
    assert q == (5.0, 0.0) and g1 == {"type": "line"}
    assert g2["type"] == "polyline" and g2["points"] == [[10.0, 5.0]] and g2["bulges"] == [0.2, 0.0]



def test_slenderness_and_width_measure_curved_strips():
    from opus_sectile.check import inscribed_width, slenderness

    square = shapely.box(0, 0, 50, 50)
    assert inscribed_width(square) == pytest.approx(50, abs=0.2) and slenderness(square) == pytest.approx(1.0, abs=0.02)
    # a curved band 12 mm wide, a half ring of radius ~100: its bounding box is fat, but it is a thin strip
    ring = shapely.Point(0, 0).buffer(106).difference(shapely.Point(0, 0).buffer(94))
    arc = ring.intersection(shapely.box(-200, 0, 200, 200))
    L, W = (lambda r: (max(r), min(r)))([math.dist(*c) for c in zip(list(arc.minimum_rotated_rectangle.exterior.coords)[:2], list(arc.minimum_rotated_rectangle.exterior.coords)[1:3])])
    assert L / W < 3  # the old bounding-box ratio misses it
    assert inscribed_width(arc) == pytest.approx(12, abs=0.3)
    assert slenderness(arc) > 20  # about length / width
    # a plate with a hole is not "thin"
    plate = shapely.box(0, 0, 100, 70).difference(shapely.Point(50, 35).buffer(15))
    assert slenderness(plate) < 4


def test_check_flags_thin_and_slender_pieces(tmp_path):
    rules = load_configs(CONFIG).rules
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="300mm" height="200mm" viewBox="0 0 300 200">'
        '<rect width="300" height="200" fill="#2f5f8f" data-glaze="glaze:amaco-po-20"/>'
        '<path d="M 40 160 A 110 110 0 0 1 260 160 L 248 160 A 98 98 0 0 0 52 160 Z" fill="#e8d3b0" data-glaze="glaze:mayco-sw-101"/>'
        "</svg>\n"
    )
    (tmp_path / "a.svg").write_text(svg)
    pm, rep = build_planar_map(load_svg(tmp_path / "a.svg", 0.01), list(HEX), {}, opts(corner_radius_mm=0), None)
    res = check_layout(pm, CheckContext(rules=rules))
    arc = next(r.id for r in pm.regions if r.glaze == "glaze:mayco-sw-101")
    rules_hit = {v.rule for v in res.violations if v.face == arc}
    assert "max_aspect" in rules_hit  # a 12 mm strip may be narrow, but not this long
    assert "min_piece_width" not in rules_hit  # 12 mm is above the 8 mm floor
    strict = rules.model_copy(update={"min_piece_width_mm": 15.0})
    res = check_layout(pm, CheckContext(rules=strict))
    assert "min_piece_width" in {v.rule for v in res.violations if v.face == arc}



def test_segmentation_cuts_curved_bands_into_compact_pieces(tmp_path):
    from opus_sectile.check import inscribed_width, slenderness

    rules = load_configs(CONFIG).rules
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="300mm" height="200mm" viewBox="0 0 300 200">'
        '<rect width="300" height="200" fill="#2f5f8f" data-glaze="glaze:amaco-po-20"/>'
        '<path d="M 40 170 A 110 110 0 0 1 260 170 L 236 170 A 86 86 0 0 0 64 170 Z" fill="#e8d3b0" data-glaze="glaze:mayco-sw-101"/>'
        "</svg>\n"
    )
    (tmp_path / "b.svg").write_text(svg)
    pm, rep = build_planar_map(load_svg(tmp_path / "b.svg", 0.01), list(HEX), {}, opts(), None)
    pf, srep = segment(pm, rules, "follow_subject", 0.5, 300.0)
    assert not [i for i in check_pieces(pf, Configs(), "x") if i.level == "error"]
    G = _Graph(pf, 0.01)
    band = [G.polygon(f) for f in G.faces.values() if f.glaze == "glaze:mayco-sw-101"]
    assert len(band) >= 4
    for poly in band:
        assert slenderness(poly) <= rules.max_aspect_ratio + 0.05
        assert inscribed_width(poly) >= rules.min_piece_width_mm

