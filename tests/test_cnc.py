import json
import math
import os
import subprocess
import sys

import pytest
import shapely
from shapely.affinity import rotate, scale, translate

from opus_sectile.cli import main
from opus_sectile.cnc import build_cnc, write_cnc
from opus_sectile.cutters import piece_polygon
from opus_sectile.dxf import DxfDocument, bulge_points, dxf_text, fit_arcs, read_dxf_paths
from opus_sectile.io import load
from opus_sectile.models import PieceFile, Project
from opus_sectile.models.config import CncProfile
from opus_sectile.nesting import shelf_pack

from .conftest import EXAMPLES

PIECES = EXAMPLES / "validation.checked.json"
PROJECT = EXAMPLES / "project-validation.json"


@pytest.fixture
def pieces() -> PieceFile:
    return load(PIECES)


@pytest.fixture
def project() -> Project:
    return load(PROJECT)


def cnc_profile(cfg, bits=None) -> CncProfile:
    m = cfg.machines.get("shapeoko-3-xxl")
    if bits is None:
        return m
    return m.model_copy(update={"bits": [b.model_copy(update={"diameter_mm": d}) for d, b in zip(bits, m.bits * len(bits))]})


def build(cfg, pf, project, backend="cnc_direct_clay", machine=None, rules=None):
    body, forming = ("stoneware-slab-b", "cnc_cut") if backend == "cnc_direct_clay" else ("stoneware-casting-slip-a", "cast")
    return build_cnc(pf, project, rules or cfg.rules, cfg.clay.get(body, forming), machine or cnc_profile(cfg), backend)


def errors(res):
    return [f"{i.where}: {i.message}" for i in res.issues if i.level == "error"]


def with_spares(pf: PieceFile, ids) -> PieceFile:
    pf = pf.model_copy(deep=True)
    for p in pf.pieces:
        p.spares = [f"{p.id}-S1"] if p.id in ids else []
    return pf


# ---------------------------------------------------------------- arc fitting and DXF


def test_fit_arcs_recovers_lines_and_arcs():
    circle = [(50 * math.cos(2 * math.pi * i / 400), 50 * math.sin(2 * math.pi * i / 400)) for i in range(400)]
    fitted = fit_arcs(circle, 0.01)
    assert len(fitted) == 2 and all(b == pytest.approx(1.0) for _, b in fitted)

    rounded = shapely.box(0, 0, 60, 40).buffer(3, quad_segs=16)
    fitted = fit_arcs(list(rounded.exterior.coords)[:-1], 0.01)
    assert len(fitted) == 8  # four sides, four quarter arcs
    assert sum(b == 0 for _, b in fitted) == 4
    back = shapely.Polygon(bulge_points(fitted, True, 0.002))
    assert back.hausdorff_distance(rounded) < 0.02


def test_fit_arcs_handles_an_ellipse_within_tolerance():
    ellipse = scale(shapely.Point(0, 0).buffer(30, quad_segs=64), 1.14, 1.12)
    fitted = fit_arcs(list(ellipse.exterior.coords)[:-1], 0.01)
    assert len(fitted) < 20
    assert shapely.Polygon(bulge_points(fitted, True, 0.002)).hausdorff_distance(ellipse) < 0.02


def test_dxf_round_trip():
    doc = DxfDocument(layers={"CUT": 1, "ID": 5})
    doc.comments = ["test"]
    doc.add("CUT", [((0.0, 0.0), 0.0), ((10.0, 0.0), 1.0), ((10.0, 10.0), 0.0), ((0.0, 10.0), 0.0)])
    doc.add("ID", [((1.0, 1.0), 0.0), ((2.0, 2.0), 0.0)], closed=False)
    text = dxf_text(doc)
    assert text.startswith("999\ntest\n0\nSECTION") and text.endswith("0\nEOF\n")
    assert "$INSUNITS\n70\n4" in text
    paths = read_dxf_paths(text)
    assert [(p.layer, p.closed, len(p.points)) for p in paths] == [("CUT", True, 4), ("ID", False, 2)]
    assert paths[0].points[1] == ((10.0, 0.0), 1.0)
    with pytest.raises(KeyError):
        doc.add("NOPE", [((0.0, 0.0), 0.0), ((1.0, 0.0), 0.0)])


def test_shelf_pack_starts_new_shelves_and_bins():
    items = [(40, 30, "a"), (40, 20, "b"), (40, 20, "c"), (90, 50, "d")]
    packed = shelf_pack(items, 100, 100, 5, 4)
    assert [(p.bin, p.x, p.y, p.item) for p in packed] == [
        (0, 5, 5, "a"), (0, 49, 5, "b"), (0, 5, 39, "c"), (1, 5, 5, "d"),
    ]


# ---------------------------------------------------------------- direct clay cut


def test_direct_cut_validation_tile(shipped_configs, pieces, project):
    res = build(shipped_configs, pieces, project)
    assert errors(res) == []
    assert len(res.outlines) == 7 and len(res.slabs) == 1
    assert res.bit_mm == pytest.approx(3.175)
    assert res.depth_mm == pytest.approx(8 / 0.88)
    assert all(o.id_strokes for o in res.outlines)
    # Holes (the triangle and the circle sit inside other pieces) become inner cuts
    assert sorted(len(o.paths) for o in res.outlines) == [1, 1, 1, 1, 1, 2, 2]
    # Outlines keep their gap from each other and from the slab edge
    polys = [o.poly for o in res.outlines]
    slab = shapely.box(0, 0, *res.slab_mm)
    for i, a in enumerate(polys):
        assert slab.buffer(-res.gap_mm + 1e-6).contains(a)
        for b in polys[i + 1 :]:
            assert a.distance(b) >= res.gap_mm - 1e-6


def test_direct_cut_outline_is_inset_mirrored_rotated_scaled(shipped_configs, pieces, project):
    """Rebuild every outline from the manifest's transform and compare."""
    res = build(shipped_configs, pieces, project)
    kx, ky = res.scale
    half = shipped_configs.rules.joint_clearance_mm / 2
    by_id = {p.id: p for p in pieces.pieces}
    for o in res.outlines:
        poly = piece_polygon(pieces, by_id[o.piece], shipped_configs.rules.chord_tolerance_mm).buffer(-half, quad_segs=16)
        g = scale(rotate(scale(poly, -1, 1, origin=(0, 0)), o.angle_deg, origin=(0, 0)), kx, ky, origin=(0, 0))
        g = translate(g, *o.offset)
        assert g.symmetric_difference(o.poly).area < 1e-6, o.id
        fitted = shapely.Polygon(bulge_points(o.paths[0], True, 0.002), [bulge_points(p, True, 0.002) for p in o.paths[1:]])
        assert fitted.symmetric_difference(o.poly).area < 0.02 * o.poly.length, o.id


def test_direct_cut_mirrors_an_asymmetric_piece(shipped_configs, pieces, project):
    """The 40° point of the validation tile: seen from above the slab shows its back, so it is the mirror image."""
    res = build(shipped_configs, pieces, project)
    region = {p.id: p.region for p in pieces.pieces}
    point = next(o for o in res.outlines if region[o.piece] == "spike")
    x0, _, x1, _ = point.poly.bounds
    fired = piece_polygon(pieces, next(p for p in pieces.pieces if p.id == point.piece), 0.01)
    # Undo offset/scale/rotation; what is left must match the mirror image, not the original, unless symmetric.
    g = translate(point.poly, -point.offset[0], -point.offset[1])
    g = rotate(scale(g, 1 / res.scale[0], 1 / res.scale[1], origin=(0, 0)), -point.angle_deg, origin=(0, 0))
    mirrored = scale(fired.buffer(-0.25, quad_segs=16), -1, 1, origin=(0, 0))
    assert g.symmetric_difference(mirrored).area < 1e-3
    assert x1 > x0


def test_direct_cut_cuts_spares_too(shipped_configs, pieces, project):
    pf = with_spares(pieces, {"P-001", "P-005"})
    res = build(shipped_configs, pf, project)
    ids = sorted(o.id for o in res.outlines)
    assert "P-001-S1" in ids and "P-005-S1" in ids and len(ids) == 9


def test_direct_cut_gap_must_clear_the_bit(shipped_configs, pieces, project, deep):
    rules = shipped_configs.rules.model_copy(deep=True)
    rules.tooling.clay_cut_gap_mm = 3.0
    res = build(shipped_configs, pieces, project, rules=rules)
    assert any("clay_cut_gap_mm" in e for e in errors(res))


def test_slab_too_small_and_larger_than_machine(shipped_configs, pieces, project):
    rules = shipped_configs.rules.model_copy(deep=True)
    rules.tooling.clay_slab_mm = (60.0, 60.0)
    res = build(shipped_configs, pieces, project, rules=rules)
    assert any("does not fit the 60x60 mm slab" in e for e in errors(res))
    rules.tooling.clay_slab_mm = (900.0, 300.0)
    res = build(shipped_configs, pieces, project, rules=rules)
    assert any("larger than the shapeoko-3-xxl work area" in e for e in errors(res))


# ---------------------------------------------------------------- plaster batch mold


def test_plaster_mold_stops_on_junction_gaps_with_the_eighth_inch_bit(shipped_configs, pieces, project):
    """Spec: with a 1/8" bit every 90° junction leaves a 0.58 mm gap, over a 0.5 mm clearance."""
    res = build(shipped_configs, pieces, project, backend="cnc_plaster_mold")
    errs = errors(res)
    assert errs and all("junction corner gap 0.58 mm" in e for e in errs)
    assert res.slabs == [] and res.outlines == []


def test_plaster_mold_with_a_sixteenth_inch_cleanup_bit(shipped_configs, pieces, project):
    pf = with_spares(pieces, {"P-005"})
    machine = cnc_profile(shipped_configs, bits=[1.5875, 3.175])
    rules = shipped_configs.rules.model_copy(deep=True)
    rules.min_corner_radius_mm = 2.0
    res = build(shipped_configs, pf, project, backend="cnc_plaster_mold", machine=machine, rules=rules)
    assert errors(res) == []
    assert res.bit_mm == pytest.approx(1.5875)
    # One pocket per piece; the spare is cast again from it
    assert len(res.outlines) == 7
    assert next(o for o in res.outlines if o.piece == "P-005").casts == 2
    # IDs are engraved in the plaster beside the pockets, never inside one
    pockets = shapely.union_all([o.poly for o in res.outlines])
    for o in res.outlines:
        assert o.id_strokes, o.id
        assert not shapely.MultiLineString(o.id_strokes).intersects(pockets), o.id


def test_corner_radius_rule_against_the_bit(shipped_configs, pieces, project):
    rules = shipped_configs.rules.model_copy(deep=True)
    rules.min_corner_radius_mm = 1.0
    res = build(shipped_configs, pieces, project, rules=rules)
    assert any("min_corner_radius_mm 1 is too small" in e for e in errors(res))


# ---------------------------------------------------------------- files, CLI, BOM, determinism


def run_cli_cnc(out, hashseed):
    env = dict(os.environ, PYTHONHASHSEED=str(hashseed))
    r = subprocess.run(
        [sys.executable, "-m", "opus_sectile", "cnc", str(PIECES), "--project", str(PROJECT),
         "--backend", "cnc_direct_clay", "--machine", "shapeoko-3-xxl", "-o", str(out)],
        env=env, capture_output=True, text=True, encoding="utf-8",
    )
    assert r.returncode == 0, r.stdout + r.stderr
    return {p.relative_to(out).as_posix(): p.read_bytes() for p in sorted(out.rglob("*")) if p.is_file()}


def test_cnc_files_are_byte_identical_across_runs(tmp_path):
    a = run_cli_cnc(tmp_path / "a", 1)
    b = run_cli_cnc(tmp_path / "b", 2)
    assert a == b
    assert set(a) == {"cnc.json", "slabs/slab-01.dxf", "slabs/slab-01.svg"}


def test_example_cnc_output_is_current(tmp_path):
    out = run_cli_cnc(tmp_path / "x", 0)
    ref = EXAMPLES / "validation-cnc-direct"
    for name, data in out.items():
        assert (ref / name).read_bytes() == data, name


def test_write_cnc_marks_placeholders_and_removes_stale_slabs(shipped_configs, pieces, project, tmp_path):
    res = build(shipped_configs, pieces, project)
    (tmp_path / "slabs").mkdir()
    (tmp_path / "slabs" / "slab-07.dxf").write_text("old")
    m = write_cnc(res, tmp_path, "validation.checked.json")
    assert not (tmp_path / "slabs" / "slab-07.dxf").exists()
    assert m["placeholders"] and m["kind"] == "cnc_set"
    dxf = (tmp_path / "slabs" / "slab-01.dxf").read_text()
    assert "PLACEHOLDER:" in dxf
    assert "PLACEHOLDER:" in (tmp_path / "slabs" / "slab-01.svg").read_text(encoding="utf-8")
    layers = {p.layer for p in read_dxf_paths(dxf)}
    assert layers == {"SLAB", "CUT", "CUT_INSIDE", "ID", "NOTE"}


def test_cli_cnc_refuses_wrong_machine_or_backend(capsys):
    assert main(["cnc", str(PIECES), "--project", str(PROJECT), "--backend", "cnc_direct_clay", "-o", "unused"]) == 1
    assert "is not a CNC" in capsys.readouterr().out
    assert main(["cnc", str(PIECES), "--project", str(PROJECT), "--machine", "shapeoko-3-xxl", "-o", "unused"]) == 1
    assert "pass --backend" in capsys.readouterr().out


def test_cli_plaster_stops_and_writes_nothing(tmp_path, capsys):
    out = tmp_path / "plaster"
    code = main(["cnc", str(PIECES), "--project", str(PROJECT), "--backend", "cnc_plaster_mold", "--machine", "shapeoko-3-xxl",
                 "--clay-body", "stoneware-casting-slip-a", "-o", str(out)])
    assert code == 1
    assert "nothing was written" in capsys.readouterr().out
    assert not out.exists()


def test_bom_with_cnc_tooling(tmp_path):
    cnc = tmp_path / "cnc"
    run_cli_cnc(cnc, 0)
    out = tmp_path / "outputs"
    assert main(["outputs", str(PIECES), "--project", str(PROJECT), "--cnc", str(cnc), "-o", str(out)]) == 0
    bom = json.loads((out / "bom.json").read_text(encoding="utf-8"))
    t = bom["tooling"]
    assert t["backend"] == "cnc_direct_clay" and t["outlines"] == 7 and t["slabs"] == 1
    assert t["machine_minutes_estimate"] is None
    assert bom["clay"]["forming"] == "cnc_cut"
    assert "cut outlines on 1 slab(s)" in (out / "bom.md").read_text(encoding="utf-8")


# ---------------------------------------------------------------- regressions from review


def test_direct_cut_holes_go_on_the_inside_profile_layer(shipped_configs, pieces, project, tmp_path):
    """An outside profile on a hole ring would put the kerf inside the tile and grow the hole by the bit diameter."""
    write_cnc(build(shipped_configs, pieces, project), tmp_path, "x")
    paths = read_dxf_paths((tmp_path / "slabs" / "slab-01.dxf").read_text())
    assert sum(p.layer == "CUT_INSIDE" for p in paths) == 2  # the triangle and the circle holes
    assert sum(p.layer == "CUT" for p in paths) == 7


def test_a_v_bit_never_passes_the_corner_check(shipped_configs, pieces, project):
    m = cnc_profile(shipped_configs)
    vbit = m.bits[0].model_copy(update={"diameter_mm": 12.7, "style": "vbit"})
    tiny = m.bits[0].model_copy(update={"diameter_mm": 0.2, "style": "vbit"})
    machine = m.model_copy(update={"bits": [*m.bits, vbit, tiny]})
    res = build(shipped_configs, pieces, project, backend="cnc_plaster_mold", machine=machine)
    assert res.bit_mm == pytest.approx(3.175)
    assert errors(res) and all("junction corner gap 0.58 mm" in e for e in errors(res))
    # A 90° V-bit engraves twice the depth wide; a tiny one is limited by its own size
    assert res.engrave_bit_mm == pytest.approx(0.2)
    res = build(shipped_configs, pieces, project, machine=m.model_copy(update={"bits": [*m.bits, vbit]}))
    assert errors(res) == []
    assert res.engrave_bit_mm == pytest.approx(2 * shipped_configs.rules.tooling.id_emboss_depth_mm)
    assert not any("add a V-bit" in i.message for i in res.issues)


def test_rolling_arrow_is_inside_the_svg_view(shipped_configs, pieces, project):
    from opus_sectile.cnc import slab_svg

    res = build(shipped_configs, pieces, project)
    svg = slab_svg(res, res.slabs[0])
    W, H = res.slab_mm
    assert f'viewBox="0 -14 {W:g} {H + 30:g}"' in svg


def test_plaster_walls_have_a_minimum(shipped_configs, pieces, project):
    rules = shipped_configs.rules.model_copy(deep=True)
    rules.tooling.pocket_gap_mm = 4.0
    res = build(shipped_configs, pieces, project, backend="cnc_plaster_mold", rules=rules)
    assert any("pocket_gap_mm 4" in e for e in errors(res))


def test_outputs_reports_a_missing_manifest(tmp_path, capsys):
    assert main(["outputs", str(PIECES), "--project", str(PROJECT), "--cnc", str(tmp_path), "-o", str(tmp_path / "o")]) == 1
    assert "no cnc.json" in capsys.readouterr().out
