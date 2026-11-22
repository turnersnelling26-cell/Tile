import math
from collections import Counter

import pytest

from opus_sectile.cli import main
from opus_sectile.frame import build_frame, outer_shape
from opus_sectile.models import Project
from opus_sectile.planar_map import PlanarOptions, build_planar_map
from opus_sectile.svg_import import load_svg
from opus_sectile.validate import check_planar

from .conftest import CONFIG, EXAMPLES

A, B, C = "glaze:amaco-po-20", "glaze:mayco-sw-101", "glaze:example-a"
D = "glaze:example-b"


def project(project_data, size=None, **border):
    data = dict(project_data)
    if size:
        data["finished_size_mm"] = size
    data["border"] = {**data["border"], **border}
    return Project.model_validate(data)


def sides(poly):
    c = list(poly.minimum_rotated_rectangle.exterior.coords)
    a, b = math.dist(c[0], c[1]), math.dist(c[1], c[2])
    return max(a, b), min(a, b)


def assert_valid_frame(frame, rules):
    assert [i for i in frame.issues if i.level == "error"] == []
    ring = frame.outer.area - frame.inner.area
    assert sum(p.polygon.area for p in frame.pieces) == pytest.approx(ring, rel=1e-9)
    for p in frame.pieces:
        long, short = sides(p.polygon)
        assert long <= rules.max_piece_size_mm + 1e-6
        assert long / short <= rules.max_aspect_ratio + 1e-6
    labels = [p.label for p in frame.pieces]
    assert len(set(labels)) == len(labels)


SHAPES = [
    ("rectangle", [600, 400], "square_blocks"),
    ("rectangle", [600, 400], "mitred"),
    ("square", [500, 500], "square_blocks"),
    ("circle", [500, 500], None),
    ("oval", [600, 400], None),
    ("arch", [400, 500], "mitred"),
    ("hexagon", [600, 600 * math.sqrt(3) / 2], "mitred"),
    ("hexagon", [600, 600 * math.sqrt(3) / 2], "square_blocks"),
]


@pytest.mark.parametrize("shape,size,corners", SHAPES)
def test_every_shape_splits_within_limits(project_data, shipped_configs, shape, size, corners):
    frame = build_frame(project(project_data, size, outer_shape=shape, corners=corners), shipped_configs.rules)
    assert_valid_frame(frame, shipped_configs.rules)
    assert frame.size == pytest.approx(tuple(size), abs=1e-6)


def test_rectangle_inner_area_and_counts(project_data, shipped_configs):
    frame = build_frame(project(project_data), shipped_configs.rules)
    assert frame.inner.bounds == pytest.approx((40, 40, 560, 360))
    blocks = [p for p in frame.pieces if p.label.startswith("border-corner")]
    assert len(blocks) == 4 and all(p.polygon.area == pytest.approx(1600) for p in blocks)
    assert len(frame.pieces) == 20  # 4 blocks + 5 + 5 along 520 mm + 3 + 3 along 320 mm
    mitred = build_frame(project(project_data, corners="mitred"), shipped_configs.rules)
    assert len(mitred.pieces) == 16 and not any(p.label.startswith("border-corner") for p in mitred.pieces)


def test_repeating_runs_start_and_end_on_the_first_glaze(project_data, shipped_configs):
    frame = build_frame(project(project_data, glazes=[B, D]), shipped_configs.rules)
    runs = [p for p in frame.pieces if not p.label.startswith("border-corner")]
    blocks = [p for p in frame.pieces if p.label.startswith("border-corner")]
    assert {p.glaze for p in blocks} == {D}
    # walking around, each run between two corner blocks reads B D B ... B
    seq, run = [], []
    for p in frame.pieces:
        if p.label.startswith("border-corner"):
            if run:
                seq.append(run)
            run = []
        else:
            run.append(p.glaze)
    if run:
        seq.append(run)
    for r in seq:
        assert r[0] == B and r[-1] == B and all(r[i] != r[i + 1] for i in range(len(r) - 1))
    assert len(runs) == sum(len(r) for r in seq)


def test_closed_run_alternates_all_the_way_round(project_data, shipped_configs):
    frame = build_frame(project(project_data, [500, 500], outer_shape="circle", corners=None, glazes=[B, D]), shipped_configs.rules)
    glazes = [p.glaze for p in frame.pieces]
    assert len(glazes) % 2 == 0
    assert all(glazes[i] != glazes[(i + 1) % len(glazes)] for i in range(len(glazes)))


def test_banded_border(project_data, shipped_configs):
    frame = build_frame(project(project_data, style="banded", glazes=[D, B], corners="mitred"), shipped_configs.rules)
    assert_valid_frame(frame, shipped_configs.rules)
    outer_ring = [p for p in frame.pieces if p.polygon.distance(frame.outer.exterior) < 1e-6]
    inner_ring = [p for p in frame.pieces if p.polygon.distance(frame.inner.exterior) < 1e-6]
    assert {p.glaze for p in outer_ring} == {D} and {p.glaze for p in inner_ring} == {B}
    thin = build_frame(project(project_data, width_mm=14, style="banded", glazes=[D, B]), shipped_configs.rules)
    assert any("minimum feature width" in i.message for i in thin.issues)


def test_solid_border(project_data, shipped_configs):
    frame = build_frame(project(project_data, style="solid", glazes=[D]), shipped_configs.rules)
    assert Counter(p.glaze for p in frame.pieces) == {D: len(frame.pieces)}


def test_shape_errors(project_data, shipped_configs):
    assert outer_shape(project(project_data, [500, 400], outer_shape="square"), 0.01)[0] is None
    assert outer_shape(project(project_data, [500, 400], outer_shape="circle", corners=None), 0.01)[0] is None
    assert outer_shape(project(project_data, [400, 150], outer_shape="arch", width_mm=20), 0.01)[0] is None
    _, issues = outer_shape(project(project_data, [600, 400], outer_shape="hexagon"), 0.01)
    assert any("stretched" in i.message for i in issues)


def test_custom_style_and_too_wide(project_data, shipped_configs):
    custom = build_frame(project(project_data, style="custom", glazes=[D]), shipped_configs.rules)
    assert any('"custom" is not generated' in i.message for i in custom.issues)
    wide = build_frame(project(project_data, [1000, 1000], width_mm=160), shipped_configs.rules)
    assert any("exceeds the maximum piece size" in i.message for i in wide.issues)


def test_no_border(project_data, shipped_configs):
    frame = build_frame(project(project_data, width_mm=0, glazes=[], corners=None, style="solid"), shipped_configs.rules)
    assert frame.pieces == [] and frame.inner.equals(frame.outer)


def test_custom_outline_with_concave_corners(project_data, shipped_configs, tmp_path):
    outline = tmp_path / "outline.svg"
    outline.write_text(
        '<svg xmlns="http://www.w3.org/2000/svg" width="600mm" height="400mm" viewBox="0 0 600 400">'
        '<path fill="#000" d="M 0 0 H 600 V 400 H 360 V 300 H 240 V 400 H 0 Z"/></svg>',
        encoding="utf-8",
    )
    p = project(project_data, outer_shape="custom", custom_outline=str(outline), corners="mitred")
    frame = build_frame(p, shipped_configs.rules)
    assert_valid_frame(frame, shipped_configs.rules)
    assert frame.outer.area == pytest.approx(600 * 400 - 120 * 100)


# --------------------------------------------------------------------------
# Border joined into the planar map
# --------------------------------------------------------------------------


def opts(**kw):
    base = dict(min_area_mm2=100, min_feature_width_mm=8, corner_radius_mm=2.0, chord_tol_mm=0.01, seed=1)
    base.update(kw)
    return PlanarOptions(**base)


def test_panel_with_border(project_data, shipped_configs):
    p = Project.model_validate(project_data)
    frame = build_frame(p, shipped_configs.rules)
    pm, rep = build_planar_map(load_svg(EXAMPLES / "design-test.svg", 0.01), p.palette, {}, opts(), frame)
    assert pm is not None and check_planar(pm) == []
    assert pm.canvas_mm == (600.0, 400.0)
    border = [r for r in pm.regions if r.part == "border"]
    assert len(border) == 20
    assert sum(r.area_mm2 for r in pm.regions) == pytest.approx(240000, abs=0.05)
    # border regions keep their own identity even next to a same-glaze design region
    assert all(r.label.startswith("border-") for r in border)
    # ids: design first, then the border in order around the outline
    assert [r.id for r in pm.regions[-20:]] == [r.id for r in border]


def test_design_proportions_must_match(project_data, shipped_configs):
    p = Project.model_validate(project_data)
    frame = build_frame(p, shipped_configs.rules)
    pm, rep = build_planar_map(load_svg(EXAMPLES / "layout-test.svg", 0.01), p.palette, {}, opts(pieces_from_shapes=True), frame)
    assert pm is None and any("proportions differ" in i.message for i in rep.issues)


def test_design_is_scaled_to_fit(project_data, shipped_configs, tmp_path):
    svg = tmp_path / "half.svg"
    svg.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="260mm" height="160mm" viewBox="0 0 260 160">'
        f'<rect width="260" height="160" fill="#000" data-glaze="{A}"/></svg>',
        encoding="utf-8",
    )
    p = Project.model_validate(project_data)
    pm, rep = build_planar_map(load_svg(svg, 0.01), p.palette, {}, opts(), build_frame(p, shipped_configs.rules))
    assert pm is not None
    assert any("scaled by 200.0%" in i.message for i in rep.issues)
    design = [r for r in pm.regions if r.part == "design"]
    assert len(design) == 1 and design[0].area_mm2 == pytest.approx(520 * 320, abs=0.01)


def test_round_panel_clips_the_design(project_data, shipped_configs, tmp_path):
    svg = tmp_path / "sq.svg"
    svg.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="420mm" height="420mm" viewBox="0 0 420 420">'
        f'<rect width="420" height="420" fill="#000" data-glaze="{A}"/>'
        f'<rect x="0" y="0" width="210" height="420" fill="#fff" data-glaze="{B}"/></svg>',
        encoding="utf-8",
    )
    p = project(project_data, [500, 500], outer_shape="circle", corners=None)
    frame = build_frame(p, shipped_configs.rules)
    pm, rep = build_planar_map(load_svg(svg, 0.01), p.palette, {}, opts(), frame)
    assert pm is not None and check_planar(pm) == []
    design = [r for r in pm.regions if r.part == "design"]
    assert len(design) == 2
    assert sum(r.area_mm2 for r in design) == pytest.approx(frame.inner.area, rel=1e-4)


def test_speck_at_border_merges_into_design(project_data, shipped_configs, tmp_path):
    svg = tmp_path / "speck.svg"
    svg.write_text(
        f'<svg xmlns="http://www.w3.org/2000/svg" width="520mm" height="320mm" viewBox="0 0 520 320">'
        f'<rect width="520" height="320" fill="#000" data-glaze="{A}"/>'
        f'<rect x="100" y="0" width="5" height="5" fill="#fff" data-glaze="{B}"/></svg>',
        encoding="utf-8",
    )
    p = Project.model_validate(project_data)
    frame = build_frame(p, shipped_configs.rules)
    pm, rep = build_planar_map(load_svg(svg, 0.01), p.palette, {}, opts(), frame)
    assert rep.specks_merged == 1
    assert [r.glaze for r in pm.regions if r.part == "design"] == [A]
    border_area = sum(r.area_mm2 for r in pm.regions if r.part == "border")
    assert border_area == pytest.approx(600 * 400 - 520 * 320, abs=0.01)  # border untouched


def test_cli_planar_border_flag(tmp_path, capsys):
    out = tmp_path / "m.json"
    base = ["planar", str(EXAMPLES / "design-test.svg"), "--project", str(EXAMPLES / "project.json"), "--config", str(CONFIG), "-o", str(out)]
    assert main(base) == 0
    assert "border 40 mm repeating: 20 pieces" in capsys.readouterr().out
    assert main(base + ["--no-border"]) == 0
    assert "border" not in capsys.readouterr().out.split("\n")[0]
