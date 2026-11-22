import json

import pytest
import shapely
from shapely.affinity import scale
from shapely.geometry import Point, box

from opus_sectile.cli import main
from opus_sectile.cutters import build_cutters, place_marks, write_cutters
from opus_sectile.font import GLYPHS, double_arrow, text_geometry
from opus_sectile.io import load
from opus_sectile.mesh import Layer, layered_mesh, open_edges, read_stl, volume, write_stl
from opus_sectile.models import PieceFile, Project
from opus_sectile.models.config import PrinterProfile

from .conftest import CONFIG, EXAMPLES

PIECES = EXAMPLES / "validation.pieces.json"
PROJECT = EXAMPLES / "project-validation.json"


@pytest.fixture
def pieces() -> PieceFile:
    return load(PIECES)


@pytest.fixture
def project() -> Project:
    return load(PROJECT)


def build(cfg, pf, project, printer="bambu-p1p", clay=None, rules=None):
    clay = clay or cfg.clay.get("stoneware-slab-b", "rolled")
    machine = printer if isinstance(printer, PrinterProfile) else cfg.machines.get(printer)
    return build_cutters(pf, project, rules or cfg.rules, clay, machine)


def errors(res):
    return [i.message for i in res.issues if i.level == "error"]


def test_validation_tile_cutters(shipped_configs, pieces, project):
    res = build(shipped_configs, pieces, project)
    assert errors(res) == []
    assert len(res.cutters) == 7 and len(res.plates) == 1
    for c in res.cutters:
        assert open_edges(c.tris) == 0, c.piece
        assert volume(c.tris) > 0
    assert all(c.text_height_mm is not None for c in res.cutters)


def test_inset_and_shrink_scale(shipped_configs, pieces, project):
    res = build(shipped_configs, pieces, project)
    by_region = {p.region: p.id for p in pieces.pieces}
    c = next(c for c in res.cutters if c.piece == by_region["top-left"])  # 60 x 45 mm fired
    x0, y0, x1, y1 = c.wet_outline.bounds
    k = 1 / (1 - 0.12)
    assert (x1 - x0, y1 - y0) == pytest.approx(((60 - 0.5) * k, (45 - 0.5) * k), abs=0.01)
    assert res.wet_thickness_mm == pytest.approx(8 / 0.88)
    assert c.height_mm == pytest.approx(2.0 + 8 / 0.88)


def test_uneven_shrinkage_scales_each_axis(shipped_configs, pieces, project):
    clay = shipped_configs.clay.get("stoneware-slab-b", "rolled").model_copy(update={"shrinkage_x": 0.10, "shrinkage_y": 0.14})
    res = build(shipped_configs, pieces, project, clay=clay)
    by_region = {p.region: p.id for p in pieces.pieces}
    c = next(c for c in res.cutters if c.piece == by_region["top-left"])
    x0, y0, x1, y1 = c.wet_outline.bounds
    assert (x1 - x0, y1 - y0) == pytest.approx((59.5 / 0.90, 44.5 / 0.86), abs=0.01)


def test_plate_layout_fits_and_does_not_overlap(shipped_configs, pieces, project):
    tiny = PrinterProfile(type="printer", id="tiny", name="tiny", status="measured", work_area_mm=(130, 130, 100), nozzle_mm=0.4, min_cutter_wall_mm=0.8)
    res = build(shipped_configs, pieces, project, printer=tiny)
    assert errors(res) == [] and len(res.plates) > 1
    by_id = {c.piece: c for c in res.cutters}
    placed = 0
    for plate in res.plates:
        shapes = []
        for pl in plate.placements:
            g = shapely.affinity.translate(shapely.affinity.rotate(by_id[pl.piece].footprint, pl.angle_deg, origin=(0, 0)), pl.dx, pl.dy)
            assert box(0, 0, 130, 130).contains(g)
            shapes.append(g)
            placed += 1
        for i in range(len(shapes)):
            for j in range(i + 1, len(shapes)):
                assert shapes[i].intersection(shapes[j]).area < 1e-6
    assert placed == len(res.cutters)


def test_too_big_for_the_bed(shipped_configs, project):
    layout = load(EXAMPLES / "layout-test.pieces.json")  # has a 240 mm strip
    res = build(shipped_configs, layout, project)
    assert any("plate fits" in m for m in errors(res))


def test_wall_below_printer_minimum(shipped_configs, pieces, project):
    rules = shipped_configs.rules.model_copy(deep=True)
    rules.tooling.cutter_wall_mm = 0.5
    res = build(shipped_configs, pieces, project, rules=rules)
    assert any("under bambu-p1p's minimum" in m for m in errors(res))


def test_open_cutters(shipped_configs, pieces, project):
    rules = shipped_configs.rules.model_copy(deep=True)
    rules.tooling.press_plate = False
    res = build(shipped_configs, pieces, project, rules=rules)
    assert errors(res) == []
    assert any("carry no ID" in i.message for i in res.issues)
    for c in res.cutters:
        assert open_edges(c.tris) == 0
        assert c.height_mm == rules.tooling.cutter_height_mm and c.text_height_mm is None


def test_marks_shrink_to_fit_or_give_up():
    big = box(-40, -30, 40, 30)
    stamp, block, h, angle = place_marks(big, "P-017", 5.0, 0.4)
    assert h == 5.0 and angle == 0 and big.buffer(-1).contains(block)
    narrow = box(-6, -40, 6, 40)  # only fits turned
    placed = place_marks(narrow, "P-017", 5.0, 0.4)
    assert placed is not None and placed[3] == 90
    assert place_marks(box(-3, -3, 3, 3), "P-017", 5.0, 0.4) is None


def test_text_is_mirrored_and_arrow_symmetric():
    plain = text_geometry("P-012", 5, 0.8)
    mirrored = text_geometry("P-012", 5, 0.8, mirror=True)
    assert mirrored.symmetric_difference(scale(plain, -1, 1, origin=(0, 0))).area < 1e-6
    arrow = double_arrow(12, 3, 0.8)
    assert arrow.symmetric_difference(scale(arrow, -1, 1, origin=(0, 0))).area < 1e-6
    assert set("P-0123456789RS") <= set(GLYPHS)
    with pytest.raises(KeyError):
        text_geometry("Q", 5, 0.8)


def test_layered_mesh_volume_and_stl_roundtrip(tmp_path):
    outer = Point(0, 0).buffer(20, quad_segs=16)
    ring = outer.difference(Point(0, 0).buffer(15, quad_segs=16))
    tris = layered_mesh([Layer(0, 2, outer), Layer(2, 10, ring)])
    assert open_edges(tris) == 0
    assert volume(tris) == pytest.approx(outer.area * 2 + ring.area * 8, rel=1e-5)  # 0.1 µm grid snapping
    path = tmp_path / "t.stl"
    write_stl(path, tris)
    back = read_stl(path)
    assert back.shape == (len(tris), 3, 3)


def test_output_files_are_deterministic(shipped_configs, pieces, project, tmp_path):
    a, b = tmp_path / "a", tmp_path / "b"
    write_cutters(build(shipped_configs, pieces, project), a, "x")
    write_cutters(build(shipped_configs, pieces, project), b, "x")
    files = sorted(p.relative_to(a) for p in a.rglob("*") if p.is_file())
    assert files
    for f in files:
        assert (a / f).read_bytes() == (b / f).read_bytes(), f


def test_stale_outputs_are_removed(shipped_configs, pieces, project, tmp_path):
    (tmp_path / "cutters").mkdir()
    (tmp_path / "cutters" / "P-999.stl").write_bytes(b"old")
    (tmp_path / "plates").mkdir()
    (tmp_path / "plates" / "plate-09.stl").write_bytes(b"old")
    (tmp_path / "notes.txt").write_text("mine")
    write_cutters(build(shipped_configs, pieces, project), tmp_path, "x")
    assert not (tmp_path / "cutters" / "P-999.stl").exists()
    assert not (tmp_path / "plates" / "plate-09.stl").exists()
    assert (tmp_path / "notes.txt").exists()


def test_cli_cutters(tmp_path, capsys):
    out = tmp_path / "out"
    rc = main(["cutters", str(PIECES), "--project", str(PROJECT), "--config", str(CONFIG), "-o", str(out)])
    assert rc == 0, capsys.readouterr().out
    manifest = json.loads((out / "cutters.json").read_text(encoding="utf-8"))
    assert manifest["printer"] == "bambu-p1p" and len(manifest["cutters"]) == 7
    plate = read_stl(out / "plates" / "plate-01.stl")
    assert len(plate) == sum(len(read_stl(out / c["file"])) for c in manifest["cutters"])
    # the heron project's machine is the CNC: cutters need a printer
    rc = main(["cutters", str(PIECES), "--project", str(EXAMPLES / "project.json"), "--config", str(CONFIG), "-o", str(tmp_path / "x")])
    assert rc == 1 and "is not a printer" in capsys.readouterr().out


# --------------------------------------------------------------------------
# Vent holes
# --------------------------------------------------------------------------

from opus_sectile.cutters import VENT_EDGE_MM, VENT_GAP_MM, VENT_TEXT_MM, place_marks as _place_marks, place_vents  # noqa: E402


def test_every_press_plate_cutter_has_vents(shipped_configs, pieces, project):
    tooling = shipped_configs.rules.tooling
    d, r = tooling.vent_hole_mm, tooling.vent_hole_mm / 2
    res = build(shipped_configs, pieces, project)
    for c in res.cutters:
        assert 1 <= len(c.vents) <= tooling.vent_holes_max, c.piece
        assert len(c.vents) <= max(1, -(-c.wet_outline.area // tooling.vent_area_mm2))
        marks = _place_marks(c.wet_outline, c.piece, tooling.id_text_height_mm, 0.4)
        for x, y in c.vents:
            pt = Point(x, y)
            assert c.wet_outline.contains(pt)
            assert c.wet_outline.exterior.distance(pt) >= r + VENT_EDGE_MM - 1e-6
            for hole in c.wet_outline.interiors:
                assert hole.distance(pt) >= r + VENT_EDGE_MM - 1e-6
            if marks:
                assert marks[1].distance(pt) >= r + VENT_TEXT_MM - 1e-6
        for i, a in enumerate(c.vents):
            for b in c.vents[i + 1 :]:
                assert ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2) ** 0.5 >= d + VENT_GAP_MM - 1e-6
        assert open_edges(c.tris) == 0


def test_vents_remove_plate_material(shipped_configs, pieces, project):
    with_vents = build(shipped_configs, pieces, project)
    rules = shipped_configs.rules.model_copy(deep=True)
    rules.tooling.vent_hole_mm = 0
    without = build(shipped_configs, pieces, project, rules=rules)
    assert all(c.vents == [] for c in without.cutters)
    hole_area = Point(0, 0).buffer(2.5, quad_segs=8).area
    p = rules.tooling.plate_thickness_mm
    for a, b in zip(with_vents.cutters, without.cutters):
        assert volume(b.tris) - volume(a.tris) == pytest.approx(len(a.vents) * hole_area * p, rel=1e-3)


def test_vent_count_and_no_room():
    vents, wanted = place_vents(box(0, 0, 200, 100), None, 5, 2500, 4)
    assert wanted == 4 and len(vents) == 4
    vents, wanted = place_vents(box(0, 0, 8, 8), None, 5, 2500, 4)
    assert vents == [] and wanted == 1
    assert place_vents(box(0, 0, 50, 50), None, 0, 2500, 4) == ([], 0)


def test_no_room_warns(shipped_configs, pieces, project):
    rules = shipped_configs.rules.model_copy(deep=True)
    rules.tooling.vent_hole_mm = 40  # too big for every piece
    res = build(shipped_configs, pieces, project, rules=rules)
    assert any("no room for a vent hole" in i.message for i in res.issues)
