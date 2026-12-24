import json
import math

import pytest

from opus_sectile import canonical
from opus_sectile.check import CheckContext, check_layout
from opus_sectile.cli import main
from opus_sectile.io import load
from opus_sectile.layout import pieces_from_planar
from opus_sectile.models import PieceFile
from opus_sectile.models.config import CncProfile
from opus_sectile.planar_map import PlanarOptions, build_planar_map
from opus_sectile.svg_import import load_svg
from opus_sectile.validate import check_pieces

from .conftest import CONFIG, EXAMPLES

LAYOUT = EXAMPLES / "layout-test.pieces.json"


@pytest.fixture
def layout() -> PieceFile:
    return load(LAYOUT)


def by_label(pf):
    return {p.region: p.id for p in pf.pieces}


def ctx(cfg, backend="cnc_plaster_mold", machine="shapeoko-3-xxl", clay=True, **rule_changes):
    rules = cfg.rules.model_copy(update=rule_changes) if rule_changes else cfg.rules
    forming = {"cnc_plaster_mold": "cast", "print_cutters": "rolled", "print_case_molds": "cast", "cnc_direct_clay": "cnc_cut"}[backend]
    return CheckContext(
        rules=rules,
        backend=backend,
        machine=cfg.machines.get(machine),
        clay=cfg.clay.get("stoneware-casting-slip-a" if forming == "cast" else "stoneware-slab-b", forming) if clay else None,
        glazes=cfg.glazes,
    )


def rules_of(res, piece):
    return sorted(v.rule for v in res.violations if v.face == piece)


def test_layout_file_is_reproducible():
    design = load_svg(EXAMPLES / "layout-test.svg", 0.01)
    labs = {}
    opts = PlanarOptions(min_area_mm2=100, min_feature_width_mm=8, corner_radius_mm=2.0, chord_tol_mm=0.01, seed=418207, pieces_from_shapes=True)
    pm, rep = build_planar_map(design, ["glaze:amaco-po-20", "glaze:mayco-sw-101", "glaze:example-a"], labs, opts)
    pf = pieces_from_planar(pm, 0.5)
    assert canonical.dumps(pf) == LAYOUT.read_text(encoding="utf-8")
    assert check_pieces(pf) == []
    assert len(pf.pieces) == 9


def test_pocket_mold_violations(layout, shipped_configs):
    res = check_layout(layout, ctx(shipped_configs))
    ids = by_label(layout)
    assert res.tool_radius_mm == pytest.approx(3.175 / 2 * 0.88)
    assert rules_of(res, ids["strip"]).count("max_size") == 1
    assert "max_aspect" in rules_of(res, ids["strip"])
    assert rules_of(res, ids["dumbbell"]) == ["min_feature_width"]
    # the sliver's 18° tip is a point, not a narrow neck
    assert "min_feature_width" not in rules_of(res, ids["sliver"])
    tip = max((v for v in res.violations if v.face == ids["sliver"]), key=lambda v: float(v.message.split("gap ")[1].split(" ")[0]))
    assert "7.5" in tip.message


def test_junction_gap_matches_formula(layout, shipped_configs):
    res = check_layout(layout, ctx(shipped_configs))
    r = res.tool_radius_mm
    expected = r * (1 / math.sin(math.radians(45)) - 1)  # 90° corner
    gaps = [float(v.message.split("gap ")[1].split(" ")[0]) for v in res.violations if v.rule == "corner_gap" and v.face == by_label(layout)["sq-b"]]
    assert gaps and all(g == pytest.approx(expected, abs=0.02) for g in gaps)


def test_small_cleanup_bit_clears_right_angle_junctions(layout, shipped_configs):
    machines = shipped_configs.machines.model_copy(deep=True)
    cnc = machines.get("shapeoko-3-xxl")
    cnc.bits = [type(cnc.bits[0])(diameter_mm=1.5875)]
    shipped_configs.machines = machines
    res = check_layout(layout, ctx(shipped_configs))
    gaps = {v.face for v in res.violations if v.rule == "corner_gap"}
    assert gaps == {by_label(layout)["sliver"]}  # only the 18° tip is still too sharp


def test_direct_cut_has_no_corner_problems_here(layout, shipped_configs):
    res = check_layout(layout, ctx(shipped_configs, backend="cnc_direct_clay", clay=False))
    assert not [v for v in res.violations if v.rule == "corner_gap"]
    assert res.tool_radius_mm == pytest.approx(3.175 / 2)  # not scaled without a calibration
    assert any("no clay calibration" in n.message for n in res.notes)


def test_bed_size(layout, shipped_configs):
    strip = by_label(layout)["strip"]
    p1p = check_layout(layout, ctx(shipped_configs, backend="print_cutters", machine="bambu-p1p"))
    assert "bed_size" in rules_of(p1p, strip)  # 240 mm / 0.88 + cutter walls > 256 mm
    voron = check_layout(layout, ctx(shipped_configs, backend="print_cutters", machine="voron-2.4-350"))
    assert "bed_size" not in rules_of(voron, strip)
    assert not [v for v in p1p.violations if v.rule == "corner_gap"]
    assert any("printed tools" in n.message for n in p1p.notes)


def test_min_area(layout, shipped_configs):
    res = check_layout(layout, ctx(shipped_configs, min_piece_area_mm2=1500.0))
    small = {v.face for v in res.violations if v.rule == "min_area"}
    assert small == {p.id for p in layout.pieces if p.area_mm2 < 1500}
    assert small


def test_risk_score_and_spares(layout, shipped_configs):
    c = ctx(shipped_configs)
    res = check_layout(layout, c)
    w = c.rules.risk_weights
    for fid, r in res.risks.items():
        expected = 1 - math.prod(1 - getattr(w, f) for f in r.factors)
        assert r.score == pytest.approx(expected, abs=1e-3)
        assert r.level == c.rules.risk_level(r.score)
        assert r.spares == c.rules.spares_for(r.level)
    ids = by_label(layout)
    assert "very_acute_angle" in res.risks[ids["sliver"]].factors
    assert "deep_concave_notch" in res.risks[ids["c-shape"]].factors
    assert "narrow_feature" in res.risks[ids["dumbbell"]].factors
    assert "border_corner" in res.risks[ids["sq-a"]].factors


def test_glaze_risk_flags(layout, shipped_configs):
    shipped_configs.glazes.get("glaze:example-a").risk_flags = ["runs", "crawls"]
    res = check_layout(layout, ctx(shipped_configs))
    strip = res.risks[by_label(layout)["strip"]]
    assert {"glaze_runs", "glaze_crawls"} <= set(strip.factors)


def test_planar_map_input(shipped_configs):
    pm = load(EXAMPLES / "planar-test.json")
    res = check_layout(pm, ctx(shipped_configs))
    assert {v.face for v in res.violations if v.rule == "max_size"} == {"R-004", "R-005", "R-006"}


def test_cli_check_writes_outputs(tmp_path, capsys):
    report, written, preview = tmp_path / "r.json", tmp_path / "p.json", tmp_path / "p.svg"
    rc = main(["check", str(LAYOUT), "--project", str(EXAMPLES / "project.json"), "--config", str(CONFIG),
               "--report", str(report), "--write", str(written), "--preview", str(preview)])
    out = capsys.readouterr().out
    assert rc == 1 and "FAIL" in out
    data = json.loads(report.read_text(encoding="utf-8"))
    assert data["passed"] is False and data["violations"]
    pf = load(written)
    assert all(p.risk is not None for p in pf.pieces)
    assert sum(len(p.spares) for p in pf.pieces) == sum(r["spares"] for r in data["risk"].values())
    cfg_rules = load(CONFIG / "fabrication.json")
    from opus_sectile.validate import Configs
    assert [i for i in check_pieces(pf, Configs(rules=cfg_rules)) if i.level == "error"] == []
    assert preview.read_text(encoding="utf-8").startswith("<svg")


def test_cli_check_passes_clean_layout(tmp_path, capsys):
    # In the two-piece example the seam meets the panel edge at 45°: a pocket mold would leave a
    # 1.96 mm notch there, but direct clay cutting forms outward corners sharp, so it passes.
    args = ["check", str(EXAMPLES / "pieces.json"), "--project", str(EXAMPLES / "project.json"), "--config", str(CONFIG)]
    assert main(args) == 1
    assert "junction corner gap 1.96 mm" in capsys.readouterr().out
    assert main(args + ["--backend", "cnc_direct_clay"]) == 0, capsys.readouterr().out
