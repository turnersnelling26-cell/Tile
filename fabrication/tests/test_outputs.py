import csv
import io
import json
import re

import pytest
import shapely
from shapely.geometry import box

from opus_sectile.cli import main
from opus_sectile.io import load
from opus_sectile.outputs import (
    OVERLAP_MM,
    _drawn,
    assembly_pdf,
    bill_of_materials,
    glaze_map_csv,
    tile_grid,
)

from .conftest import CONFIG, EXAMPLES

CHECKED = EXAMPLES / "layout-test.checked.json"  # has risk and spares from `opus check --write`
VAL_PIECES = EXAMPLES / "validation.checked.json"
VAL_PROJECT = EXAMPLES / "project-validation.json"


@pytest.fixture
def layout():
    return load(CHECKED)


@pytest.fixture
def project():
    return load(EXAMPLES / "project.json")


def test_bom_counts_and_areas(layout, project, shipped_configs):
    bom, issues = bill_of_materials(layout, project, shipped_configs.glazes, None)
    assert issues == []
    spares = sum(len(p.spares) for p in layout.pieces)
    assert spares > 0
    assert bom["pieces"] == len(layout.pieces) and bom["spares"] == spares and bom["tiles"] == len(layout.pieces) + spares
    for row in bom["glazes"]:
        assert row["tiles"] == row["pieces"] + row["spares"]
    expected = sum(p.area_mm2 * (1 + len(p.spares)) for p in layout.pieces)
    assert sum(r["area_mm2"] for r in bom["glazes"]) == pytest.approx(expected)
    assert {r["glaze"] for r in bom["glazes"]} == {p.glaze for p in layout.pieces}


def test_bom_without_risk_warns(project, shipped_configs):
    pf = load(EXAMPLES / "validation.pieces.json")
    bom, issues = bill_of_materials(pf, project, shipped_configs.glazes, None)
    assert bom["spares"] == 0
    assert any("no spares are counted" in i.message for i in issues)


def test_bom_clay(layout, project, shipped_configs):
    clay = shipped_configs.clay.get("stoneware-casting-slip-a", "cast")
    bom, _ = bill_of_materials(layout, project, shipped_configs.glazes, clay)
    kx, ky = clay.scale_factors()
    wet = sum(p.area_mm2 * (1 + len(p.spares)) for p in layout.pieces) * kx * ky
    assert bom["clay"]["wet_area_mm2"] == pytest.approx(wet)
    assert bom["clay"]["wet_volume_cm3"] == pytest.approx(wet * 8 / 0.88 / 1000)


def test_bom_tooling_from_cutters(shipped_configs):
    pf, project = load(VAL_PIECES), load(VAL_PROJECT)
    cutter_dir = EXAMPLES / "validation-cutters"
    manifest = json.loads((cutter_dir / "cutters.json").read_text(encoding="utf-8"))
    printer = shipped_configs.machines.get("bambu-p1p")
    bom, _ = bill_of_materials(pf, project, shipped_configs.glazes, None, manifest, cutter_dir, printer)
    t = bom["tooling"]
    assert t["cutters"] == 7 and t["plates"] == 1
    assert t["plastic_cm3"] > 10
    assert t["print_hours_estimate"] == pytest.approx(t["plastic_cm3"] * 1000 / 8.0 * 1.3 / 3600)


def test_tile_grid_covers_the_map():
    assert tile_grid(150, 100).pages == 1
    W, H = 600, 400
    g = tile_grid(W, H, "letter")
    assert g.pages == 8
    tiles = [box(*g.tile(r, c, H)) for r in range(g.rows) for c in range(g.cols)]
    assert shapely.union_all(tiles).contains(box(0, 0, W, H))
    a, b = box(*g.tile(0, 0, H)), box(*g.tile(0, 1, H))
    assert a.intersection(b).bounds[2] - a.intersection(b).bounds[0] == pytest.approx(OVERLAP_MM)
    assert tile_grid(W, H, "a4").pages >= 8


def page_count(pdf: bytes) -> int:
    return len(re.findall(rb"/Type\s*/Page[^s]", pdf))


def test_assembly_pdf_pages_and_determinism(layout, project, shipped_configs):
    pdf1, grid = assembly_pdf(layout, project, shipped_configs.glazes)
    pdf2, _ = assembly_pdf(layout, project, shipped_configs.glazes)
    assert pdf1 == pdf2
    assert page_count(pdf1) == grid.pages + 1  # overview + tiles


def test_assembly_is_mirrored_for_face_down(layout, project, shipped_configs):
    down, (W, _) = _drawn(layout, project, shipped_configs.glazes, mirror=True)
    up, _ = _drawn(layout, project, shipped_configs.glazes, mirror=False)
    for a, b in zip(down, up):
        assert a.poly.centroid.x == pytest.approx(W - b.poly.centroid.x, abs=1e-6)
        assert a.poly.centroid.y == pytest.approx(b.poly.centroid.y, abs=1e-6)


def test_labels_fit_their_pieces(layout, project, shipped_configs):
    drawn, _ = _drawn(layout, project, shipped_configs.glazes, mirror=True)
    for d in drawn:
        assert d.poly.contains(shapely.Point(d.label_at))
        assert 0.8 <= d.label_size(3.5) <= 3.5


def test_glaze_map_csv(layout, project, shipped_configs):
    rows = list(csv.DictReader(io.StringIO(glaze_map_csv(layout, project, shipped_configs.glazes))))
    assert [r["piece"] for r in rows] == [p.id for p in layout.pieces]
    with_spares = [r for r in rows if r["spares"]]
    assert with_spares and all(r["spares"].startswith(r["piece"] + "-S") for r in with_spares)


def test_cli_outputs(tmp_path, capsys):
    out = tmp_path / "out"
    rc = main(["outputs", str(VAL_PIECES), "--project", str(VAL_PROJECT), "--config", str(CONFIG),
               "--cutters", str(EXAMPLES / "validation-cutters"), "-o", str(out)])
    text = capsys.readouterr().out
    assert rc == 0, text
    for name in ("bom.json", "bom.md", "glaze-map.csv", "glaze-map.svg", "assembly-map.svg", "assembly-map.pdf"):
        assert (out / name).stat().st_size > 0, name
    assert "7 cutters on 1 plate" in text
    assert "1 page(s) of letter" in text
