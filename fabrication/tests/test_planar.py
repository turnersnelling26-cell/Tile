import math
import os
import subprocess
import sys

import pytest
from pydantic import ValidationError

from opus_sectile import canonical
from opus_sectile.cli import main
from opus_sectile.color import srgb8_to_lab
from opus_sectile.geometry import bulge_area_term, flatten_bulge, polyline_segments
from opus_sectile.models.graph import PolylineGeom
from opus_sectile.models.planar import PlanarMap
from opus_sectile.planar_map import PlanarOptions, build_planar_map
from opus_sectile.svg_import import load_svg
from opus_sectile.validate import check_planar

from .conftest import CONFIG, EXAMPLES

PALETTE = ["glaze:amaco-po-20", "glaze:mayco-sw-101", "glaze:example-a"]
A, B, C = PALETTE


def opts(**kw):
    base = dict(min_area_mm2=100, min_feature_width_mm=8, corner_radius_mm=2.0, chord_tol_mm=0.01, seed=7)
    base.update(kw)
    return PlanarOptions(**base)


def svg(tmp_path, body, w=200, h=100, unit="mm", name="d.svg"):
    size = f'width="{w}{unit}" height="{h}{unit}"' if unit is not None else ""
    path = tmp_path / name
    path.write_text(f'<svg xmlns="http://www.w3.org/2000/svg" {size} viewBox="0 0 {w} {h}">{body}</svg>', encoding="utf-8")
    return path


def build(path, palette=PALETTE, labs=None, **kw):
    design = load_svg(path, 0.01, kw.pop("width_mm", None))
    return build_planar_map(design, palette, labs or {}, opts(**kw))


def errors(rep):
    return [i.message for i in rep.issues if i.level == "error"]


# --------------------------------------------------------------------------
# The example design
# --------------------------------------------------------------------------


@pytest.fixture(scope="module")
def example():
    return build(EXAMPLES / "design-test.svg", seed=418207)


def test_example_builds_clean(example):
    pm, rep = example
    assert pm is not None and errors(rep) == []
    assert check_planar(pm) == []
    assert len(pm.regions) == 7
    assert rep.specks_merged == 1
    assert sum(r.merged_specks for r in pm.regions) == 1


def test_regions_tile_the_canvas_exactly(example):
    pm, _ = example
    assert sum(r.area_mm2 for r in pm.regions) == pytest.approx(520 * 320, abs=0.05)


def test_example_matches_committed_output(example):
    """Golden file: any change to the algorithm shows up here."""
    pm, _ = example
    assert canonical.dumps(pm) == (EXAMPLES / "planar-test.json").read_text(encoding="utf-8")


def test_halo_is_a_ring(example):
    pm, _ = example
    rings = [r for r in pm.regions if r.holes]
    assert any(r.glaze == B and len(r.holes) == 1 for r in rings)


def test_fillets_are_shared_and_full_radius(example):
    pm, _ = example
    full = 0
    for e in pm.edges:
        if not isinstance(e.geom, PolylineGeom):
            continue
        for a, b, bulge in polyline_segments(e, pm.vertices):
            if bulge:
                theta = 4 * math.atan(bulge)
                r = math.dist(a, b) / (2 * math.sin(abs(theta) / 2))
                assert r <= 2.0 + 1e-3
                full += abs(r - 2.0) < 1e-3
    assert full >= 15  # stored once on the shared edge, so both neighbors get it


def test_output_is_deterministic_across_processes(tmp_path):
    outs = []
    for seed in ("1", "2"):
        out = tmp_path / f"p{seed}.json"
        env = dict(os.environ, PYTHONHASHSEED=seed)
        r = subprocess.run(
            [sys.executable, "-m", "opus_sectile", "planar", str(EXAMPLES / "design-test.svg"),
             "--project", str(EXAMPLES / "project.json"), "--config", str(CONFIG), "-o", str(out)],
            env=env, capture_output=True, text=True,
        )
        assert r.returncode == 0, r.stdout + r.stderr
        outs.append(out.read_bytes())
    assert outs[0] == outs[1]


def test_cli_writes_map_and_preview(tmp_path, capsys):
    out, prev = tmp_path / "m.json", tmp_path / "m.svg"
    rc = main(["planar", str(EXAMPLES / "design-test.svg"), "--project", str(EXAMPLES / "project.json"),
               "--config", str(CONFIG), "-o", str(out), "--preview", str(prev)])
    assert rc == 0, capsys.readouterr().out
    assert PlanarMap.model_validate_json(out.read_text(encoding="utf-8"))
    assert prev.read_text(encoding="utf-8").startswith("<svg")
    assert main(["validate", str(out), "--config", str(CONFIG)]) == 0


# --------------------------------------------------------------------------
# Import
# --------------------------------------------------------------------------


@pytest.mark.parametrize("unit,w,expected", [("mm", 200, 200.0), ("cm", 20, 200.0), ("in", 4, 101.6)])
def test_physical_units(tmp_path, unit, w, expected):
    p = svg(tmp_path, f'<rect width="{w}" height="{w / 2}" fill="#000"/>', w=w, h=w / 2, unit=unit)
    d = load_svg(p, 0.01)
    assert d.width_mm == pytest.approx(expected, abs=1e-9)
    assert d.height_mm == pytest.approx(expected / 2, abs=1e-9)


def test_unitless_svg_needs_width(tmp_path):
    p = svg(tmp_path, '<rect width="200" height="100" fill="#000"/>', unit=None)
    assert any("no physical unit" in i.message for i in load_svg(p, 0.01).issues)
    d = load_svg(p, 0.01, width_mm=400)
    assert (d.width_mm, d.height_mm) == pytest.approx((400, 200))


def test_y_axis_points_up(tmp_path):
    p = svg(tmp_path, '<rect width="200" height="100" fill="#000"/><rect x="0" y="0" width="20" height="10" fill="#fff"/>')
    d = load_svg(p, 0.01)
    assert d.shapes[1].geom.bounds == pytest.approx((0, 90, 20, 100))


def test_fill_rules(tmp_path):
    ring = 'M 50 50 m -40 0 a 40 40 0 1 0 80 0 a 40 40 0 1 0 -80 0 Z M 50 50 m -20 0 a 20 20 0 1 0 40 0 a 20 20 0 1 0 -40 0 Z'
    eo = load_svg(svg(tmp_path, f'<path fill-rule="evenodd" fill="#000" d="{ring}"/>', 100, 100), 0.01).shapes[0].geom
    nz = load_svg(svg(tmp_path, f'<path fill="#000" d="{ring}"/>', 100, 100, name="n.svg"), 0.01).shapes[0].geom
    assert eo.area == pytest.approx(math.pi * (40**2 - 20**2), rel=1e-3)
    assert nz.area == pytest.approx(math.pi * 40**2, rel=1e-3)


def test_transforms_are_applied(tmp_path):
    p = svg(tmp_path, '<rect width="200" height="100" fill="#000"/><g transform="translate(50,20) scale(2)"><rect width="10" height="10" fill="#fff"/></g>')
    assert load_svg(p, 0.01).shapes[1].geom.bounds == pytest.approx((50, 60, 70, 80))


def test_strokes_are_ignored_with_warning(tmp_path):
    p = svg(tmp_path, '<rect width="200" height="100" fill="#000" stroke="#f00"/><line x1="0" y1="0" x2="10" y2="10" stroke="#000"/>')
    d = load_svg(p, 0.01)
    assert len(d.shapes) == 1
    assert sum("stroke ignored" in i.message for i in d.issues) == 2


# --------------------------------------------------------------------------
# Regions
# --------------------------------------------------------------------------


def test_uncovered_canvas(tmp_path):
    p = svg(tmp_path, f'<rect width="100" height="100" fill="#000" data-glaze="{A}"/>')
    pm, rep = build(p)
    assert pm is None and any("not covered" in m for m in errors(rep))
    pm, rep = build(p, background=B)
    assert pm is not None and {r.glaze for r in pm.regions} == {A, B}


def test_painter_order(tmp_path):
    body = (f'<rect width="200" height="100" fill="#000" data-glaze="{A}"/>'
            f'<rect x="50" y="25" width="100" height="50" fill="#fff" data-glaze="{B}"/>'
            f'<rect x="75" y="40" width="50" height="20" fill="#f00" data-glaze="{C}"/>')
    pm, rep = build(svg(tmp_path, body), corner_radius_mm=0)
    areas = {r.glaze: r.area_mm2 for r in pm.regions}
    assert areas == pytest.approx({A: 20000 - 5000, B: 5000 - 1000, C: 1000}, abs=1e-6)


def test_speck_goes_to_longest_shared_edge(tmp_path):
    body = (f'<rect width="100" height="100" fill="#000" data-glaze="{A}"/>'
            f'<rect x="100" width="100" height="100" fill="#fff" data-glaze="{B}"/>'
            f'<rect x="96" y="40" width="4" height="12" fill="#f00" data-glaze="{C}"/>')  # 48 mm², 12 mm on B, 20 mm in A
    pm, rep = build(svg(tmp_path, body), corner_radius_mm=0)
    assert rep.specks_merged == 1
    areas = {r.glaze: r.area_mm2 for r in pm.regions}
    assert areas == pytest.approx({A: 10000, B: 10000})


def test_speck_between_same_glaze_regions_joins_them(tmp_path):
    body = (f'<rect width="200" height="30" fill="#000" data-glaze="{A}"/>'
            f'<rect x="100" width="3" height="30" fill="#fff" data-glaze="{B}"/>')
    pm, rep = build(svg(tmp_path, body, 200, 30))
    assert len(pm.regions) == 1 and pm.regions[0].area_mm2 == pytest.approx(6000)


def test_thin_region_warns(tmp_path):
    body = (f'<rect width="200" height="100" fill="#000" data-glaze="{A}"/>'
            f'<rect x="20" y="10" width="4" height="80" fill="#fff" data-glaze="{B}"/>')
    pm, rep = build(svg(tmp_path, body))
    assert any("narrower than min_feature_width" in i.message for i in rep.issues if i.level == "warning")


def test_junction_corners_stay_sharp(tmp_path):
    # T-junction: vertical seam meets the horizontal one at (100, 50)
    body = (f'<rect width="200" height="100" fill="#000" data-glaze="{A}"/>'
            f'<rect y="50" width="100" height="50" fill="#fff" data-glaze="{B}"/>'
            f'<rect x="100" y="50" width="100" height="50" fill="#f00" data-glaze="{C}"/>')
    pm, rep = build(svg(tmp_path, body))
    assert (100.0, 50.0) in [tuple(v) for v in pm.vertices.values()]
    assert rep.fillets == 0


def test_two_region_corner_is_filleted(tmp_path):
    body = (f'<rect width="200" height="100" fill="#000" data-glaze="{A}"/>'
            f'<rect x="50" y="25" width="100" height="50" fill="#fff" data-glaze="{B}"/>')
    pm, rep = build(svg(tmp_path, body), corner_radius_mm=5)
    assert rep.fillets == 4 and rep.reduced_corners == []
    inner = next(r for r in pm.regions if r.glaze == B)
    assert inner.area_mm2 == pytest.approx(5000 - 4 * (1 - math.pi / 4) * 25, abs=1e-3)
    assert check_planar(pm) == []


def test_short_sides_reduce_the_radius(tmp_path):
    body = (f'<rect width="200" height="100" fill="#000" data-glaze="{A}"/>'
            f'<rect x="50" y="25" width="100" height="12" fill="#fff" data-glaze="{B}"/>')
    pm, rep = build(svg(tmp_path, body), corner_radius_mm=10)
    assert len(rep.reduced_corners) == 4
    assert all(r == pytest.approx(6.0) for _, r in rep.reduced_corners)


# --------------------------------------------------------------------------
# Colors
# --------------------------------------------------------------------------

LABS = {A: srgb8_to_lab((59, 95, 138)), B: srgb8_to_lab((232, 220, 192)), C: srgb8_to_lab((74, 59, 42))}


def test_nearest_measured_color(tmp_path):
    body = '<rect width="200" height="100" fill="#3c608b"/><rect x="10" y="10" width="50" height="50" fill="#e6dac0"/>'
    pm, rep = build(svg(tmp_path, body), labs=LABS)
    assert {r.glaze for r in pm.regions} == {A, B}
    assert all(de is not None and de < 2 for _, de in rep.color_matches.values())


def test_far_color_is_an_error(tmp_path):
    pm, rep = build(svg(tmp_path, '<rect width="200" height="100" fill="#ff00ff"/>'), labs=LABS)
    assert pm is None and any("from the nearest palette glaze" in m for m in errors(rep))


def test_no_measured_colors_needs_data_glaze(tmp_path):
    pm, rep = build(svg(tmp_path, '<rect width="200" height="100" fill="#3b5f8a"/>'))
    assert pm is None and any("no data-glaze" in m for m in errors(rep))


def test_data_glaze_must_be_in_palette(tmp_path):
    pm, rep = build(svg(tmp_path, '<rect width="200" height="100" fill="#000" data-glaze="glaze:example-b"/>'))
    assert pm is None and any("not in the project palette" in m for m in errors(rep))


# --------------------------------------------------------------------------
# Polyline / bulge geometry
# --------------------------------------------------------------------------


def test_bulge_semicircle_area():
    a, b = (0.0, 0.0), (2.0, 0.0)
    assert bulge_area_term(a, b, 1.0) + bulge_area_term(b, a, 0.0) == pytest.approx(math.pi / 2)
    pts = flatten_bulge(a, b, 1.0, 1e-4)
    assert min(y for _, y in pts) == pytest.approx(-1.0, abs=1e-4)  # counter-clockwise: bulges below


def test_polyline_schema():
    with pytest.raises(ValidationError, match="one value per segment"):
        PolylineGeom(type="polyline", points=[(1, 1)], bulges=[0.0])
    with pytest.raises(ValidationError):
        PolylineGeom(type="polyline", points=[(1, 1)], bulges=[0.0, 1.5])
