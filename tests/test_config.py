import pytest
from pydantic import ValidationError

from opus_sectile.models.common import cone_rank
from opus_sectile.models.config import (
    ClayCalibration,
    CncProfile,
    FabricationRules,
    Glaze,
    GlazeLibrary,
    MachineProfiles,
)
from opus_sectile.validate import check_machines

from .conftest import CONFIG, read


def test_shipped_configs_load(shipped_configs):
    assert shipped_configs.glazes and shipped_configs.clay and shipped_configs.rules and shipped_configs.machines


def test_unknown_keys_are_rejected():
    data = read(CONFIG / "fabrication.json")
    data["joint_clearence_mm"] = 0.4  # typo must not be silently ignored
    with pytest.raises(ValidationError, match="Extra inputs"):
        FabricationRules.model_validate(data)


def test_cone_order():
    assert cone_rank("06") < cone_rank("04") < cone_rank("01") < cone_rank("1") < cone_rank("6") < cone_rank("10")
    with pytest.raises(ValidationError, match="hotter"):
        Glaze(id="glaze:x", brand="b", product_code="c", cone_min="6", cone_max="06")


def test_glaze_fires_at():
    g = Glaze(id="glaze:x", brand="b", product_code="c", cone_min="5", cone_max="6")
    assert g.fires_at("6") and g.fires_at("5")
    assert not g.fires_at("10") and not g.fires_at("06")


def test_duplicate_glaze_ids():
    g = {"id": "glaze:x", "brand": "b", "product_code": "c", "cone_min": "5", "cone_max": "6"}
    with pytest.raises(ValidationError, match="duplicate glaze ids: glaze:x"):
        GlazeLibrary.model_validate({"kind": "glaze_library", "glazes": [g, g]})


def _clay(**kw):
    base = dict(clay_body="body", forming="cast", status="measured", thickness_range_mm=(6, 10), cone="6")
    base.update(kw)
    return ClayCalibration.model_validate(base)


def test_shrinkage_from_test_bar():
    c = _clay(test={"fired_x_mm": 88.0, "fired_y_mm": 87.0})
    assert c.shrinkage_x == pytest.approx(0.12)
    assert c.shrinkage_y == pytest.approx(0.13)
    sx, sy = c.scale_factors()
    assert sx == pytest.approx(1 / 0.88)
    assert sy == pytest.approx(1 / 0.87)


def test_spec_shrinkage_example():
    """600 mm fired at 12% needs 681.8 mm of tooling, not 672 mm."""
    c = _clay(test={"fired_x_mm": 88.0, "fired_y_mm": 88.0})
    assert 600 * c.scale_factors()[0] == pytest.approx(681.818, abs=1e-3)
    assert 600 * (1 + c.shrinkage_x) == pytest.approx(672.0)


def test_shrinkage_mismatch_with_test_is_error():
    with pytest.raises(ValidationError, match="does not match the test bar"):
        _clay(test={"fired_x_mm": 88.0, "fired_y_mm": 88.0}, shrinkage_x=0.10)


def test_measured_status_requires_test():
    with pytest.raises(ValidationError, match="needs the shrinkage test"):
        _clay(shrinkage_x=0.12, shrinkage_y=0.12)


def test_fired_longer_than_wet_is_error():
    with pytest.raises(ValidationError, match="shorter than wet_mark_mm"):
        _clay(test={"fired_x_mm": 101.0, "fired_y_mm": 88.0})


@pytest.mark.parametrize("rng", [(5, 8), (7, 11), (9, 7)])
def test_thickness_range_within_6_to_10(rng):
    with pytest.raises(ValidationError, match="6–10"):
        _clay(status="placeholder", shrinkage_x=0.1, shrinkage_y=0.1, thickness_range_mm=rng)


def test_required_corner_radius(shipped_configs):
    rules = shipped_configs.rules
    # 1/8" bit: 1.5875 radius + 0.25 half-clearance
    assert rules.required_corner_radius(3.175) == pytest.approx(1.8375)


def test_risk_level_and_spares(shipped_configs):
    rules = shipped_configs.rules
    assert [rules.risk_level(s) for s in (0.0, 0.33, 0.5, 0.66, 1.0)] == ["low", "medium", "medium", "high", "high"]
    assert [rules.spares_for(l) for l in ("low", "medium", "high")] == [0, 1, 2]


def test_cnc_settings_must_use_owned_bit():
    with pytest.raises(ValidationError, match="not listed in bits"):
        CncProfile.model_validate(
            {
                "type": "cnc",
                "id": "cnc",
                "name": "c",
                "status": "measured",
                "work_area_mm": (800, 800, 75),
                "bits": [{"diameter_mm": 3.175}],
                "materials": {
                    "plaster": [
                        {"bit_diameter_mm": 6.35, "depth_per_pass_mm": 2, "feed_mm_min": 1000, "plunge_mm_min": 300, "rpm": 12000}
                    ]
                },
            }
        )


def test_machine_type_discriminator():
    data = read(CONFIG / "machines.json")
    machines = MachineProfiles.model_validate(data)
    assert machines.get("shapeoko-3-xxl").type == "cnc"
    assert machines.get("bambu-p1p").type == "printer"
    data["machines"][0]["type"] = "laser"
    with pytest.raises(ValidationError):
        MachineProfiles.model_validate(data)


def test_corner_radius_warning_for_small_rule(shipped_configs):
    rules = shipped_configs.rules.model_copy(update={"min_corner_radius_mm": 1.0})
    issues = check_machines(shipped_configs.machines, rules)
    assert any("CNC backends will refuse" in i.message for i in issues)
