import math

import pytest
from pydantic import ValidationError

from opus_sectile.geometry import area_term, flatten, loop_area, loop_points, polygon_area
from opus_sectile.models import PieceFile
from opus_sectile.models.pieces import Edge
from opus_sectile.validate import check_pieces


def errors(pf_data, cfg=None):
    return [i.message for i in check_pieces(PieceFile.model_validate(pf_data), cfg) if i.level == "error"]


def test_example_is_valid(pieces_data, measured_configs):
    issues = check_pieces(PieceFile.model_validate(pieces_data), measured_configs)
    assert issues == []


def test_exact_areas(pieces_data):
    pf = PieceFile.model_validate(pieces_data)
    edges = {e.id: e for e in pf.edges}
    segment = 400 * (math.pi / 2 - 1)  # r² = 800, quarter-circle segment
    left, right = pf.pieces
    assert loop_area(left.boundary, edges, pf.vertices) == pytest.approx(1200 + segment, abs=1e-9)
    assert loop_area(right.boundary, edges, pf.vertices) == pytest.approx(1200 - segment, abs=1e-9)


def test_cubic_area_is_exact():
    verts = {"V-0001": (0.0, 0.0), "V-0002": (10.0, 0.0)}
    e = Edge.model_validate({"id": "E-0001", "from": "V-0001", "to": "V-0002", "geom": {"type": "cubic", "c1": (2, 8), "c2": (9, -5)}})
    exact = area_term(e, verts)
    dense = flatten(e, verts, 1e-6)
    approx = 0.5 * sum(x0 * y1 - x1 * y0 for (x0, y0), (x1, y1) in zip(dense, dense[1:]))
    assert exact == pytest.approx(approx, abs=1e-4)


def test_flatten_respects_chord_tolerance(pieces_data):
    pf = PieceFile.model_validate(pieces_data)
    arc = next(e for e in pf.edges if e.id == "E-0007")
    pts = flatten(arc, pf.vertices, 0.01)
    r = math.sqrt(800)
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        mid = ((x0 + x1) / 2, (y0 + y1) / 2)
        assert r - math.dist(mid, (10, 20)) <= 0.01 + 1e-12
    assert pts[0] == (30.0, 0.0) and pts[-1] == (30.0, 40.0)


def test_flattened_area_close_to_exact(pieces_data):
    pf = PieceFile.model_validate(pieces_data)
    edges = {e.id: e for e in pf.edges}
    p = pf.pieces[0]
    poly = polygon_area(loop_points(p.boundary, edges, pf.vertices, 0.01))
    assert poly == pytest.approx(p.area_mm2, rel=5e-4)


def test_shared_edge_same_direction(pieces_data):
    pieces_data["pieces"][1]["boundary"][3] = ["E-0007", 1]
    errs = errors(pieces_data)
    assert any("is not closed" in m for m in errs)


def test_edge_used_same_way_twice(pieces_data):
    # P-002 traced clockwise with E-0007 forward: closes, but wrong orientation and same direction
    pieces_data["pieces"][1]["boundary"] = [["E-0007", 1], ["E-0004", -1], ["E-0003", -1], ["E-0002", -1]]
    errs = errors(pieces_data)
    assert any("walk this edge the same way" in m for m in errs)
    assert any("counter-clockwise" in m for m in errs)


def test_open_loop(pieces_data):
    del pieces_data["pieces"][0]["boundary"][2]
    assert any("is not closed" in m for m in errors(pieces_data))


def test_arc_center_not_equidistant(pieces_data):
    pieces_data["edges"][6]["geom"]["center"] = [12.0, 18.3]
    assert any("not equidistant" in m for m in errors(pieces_data))


def test_area_mismatch(pieces_data):
    pieces_data["pieces"][0]["area_mm2"] = 1200.0
    assert any("does not match the geometry" in m for m in errors(pieces_data))


def test_wrong_neighbors(pieces_data):
    pieces_data["pieces"][0]["neighbors"] = []
    assert any("do not match shared edges" in m for m in errors(pieces_data))


def test_unknown_edge_and_vertex(pieces_data):
    pieces_data["edges"][0]["to"] = "V-0099"
    errs = errors(pieces_data)
    assert any("unknown vertex V-0099" in m for m in errs)
    assert any("unknown or invalid edge E-0001" in m for m in errs)


def test_edge_used_three_times(pieces_data):
    third = dict(pieces_data["pieces"][1], id="P-003", neighbors=[], spares=[], area_mm2=971.6815)
    pieces_data["pieces"].append(third)
    assert any("used 3 times" in m for m in errors(pieces_data))


def test_spare_must_belong_to_piece(pieces_data):
    pieces_data["pieces"][1]["spares"] = ["P-001-S1"]
    assert any("does not belong to P-002" in m for m in errors(pieces_data))


def test_hole_must_be_clockwise():
    # 20×20 square with a 10×10 square hole
    verts = {f"V-{i:04d}": p for i, p in enumerate([(0, 0), (20, 0), (20, 20), (0, 20), (5, 5), (15, 5), (15, 15), (5, 15)], 1)}
    pairs = [(1, 2), (2, 3), (3, 4), (4, 1), (5, 6), (6, 7), (7, 8), (8, 5)]
    edges = [{"id": f"E-{i:04d}", "from": f"V-{a:04d}", "to": f"V-{b:04d}", "geom": {"type": "line"}} for i, (a, b) in enumerate(pairs, 1)]
    piece = {
        "id": "P-001",
        "glaze": "glaze:x",
        "region": "r",
        "boundary": [[f"E-{i:04d}", 1] for i in (1, 2, 3, 4)],
        "holes": [[[f"E-{i:04d}", -1] for i in (8, 7, 6, 5)]],
        "area_mm2": 300.0,
    }
    data = {"kind": "pieces", "schema_version": 2, "joint_clearance_mm": 0.5, "generator": {"version": "t", "seed": 1}, "vertices": verts, "edges": edges, "pieces": [piece]}
    assert errors(data) == []
    piece["holes"] = [[[f"E-{i:04d}", 1] for i in (5, 6, 7, 8)]]
    assert any("hole 1 must run clockwise" in m for m in errors(data))


def test_schema_rejects_bad_ids(pieces_data):
    pieces_data["pieces"][0]["id"] = "piece-1"
    with pytest.raises(ValidationError):
        PieceFile.model_validate(pieces_data)
    pieces_data["pieces"][0]["id"] = "P-001"
    pieces_data["pieces"][0]["boundary"][0] = ["E-0001", 2]
    with pytest.raises(ValidationError):
        PieceFile.model_validate(pieces_data)


def test_config_cross_checks(pieces_data, measured_configs):
    pieces_data["joint_clearance_mm"] = 0.4
    pieces_data["pieces"][1]["spares"] = []
    pieces_data["pieces"][0]["glaze"] = "glaze:not-owned"
    issues = check_pieces(PieceFile.model_validate(pieces_data), measured_configs)
    text = [i.message for i in issues]
    assert any("differs from the rules" in m for m in text)
    assert any("should have 1 spares, has 0" in m for m in text)
    assert any("glaze:not-owned is not in the glaze library" in m for m in text)
