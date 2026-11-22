import pytest
from pydantic import ValidationError

from opus_sectile.issues import has_errors
from opus_sectile.models import Project
from opus_sectile.validate import check_project


def messages(issues, level="error"):
    return [i.message for i in issues if i.level == level]


def test_example_project_passes_with_measured_configs(project_data, measured_configs):
    issues = check_project(Project.model_validate(project_data), measured_configs)
    assert not has_errors(issues), messages(issues)


def test_unmeasured_glazes_block_the_project(project_data, shipped_configs):
    issues = check_project(Project.model_validate(project_data), shipped_configs)
    errs = messages(issues)
    assert len(errs) == 5
    assert all("no fired test tile" in m for m in errs)


def test_palette_must_match_n_colors(project_data):
    project_data["n_colors"] = 4
    with pytest.raises(ValidationError, match="palette has 3 glazes but n_colors is 4"):
        Project.model_validate(project_data)


def test_empty_palette_allowed_before_stage_2(project_data):
    project_data["palette"] = []
    assert Project.model_validate(project_data).palette == []


def test_needs_description_or_photo(project_data):
    project_data["description"] = "  "
    with pytest.raises(ValidationError, match="description, a source_photo"):
        Project.model_validate(project_data)
    project_data["source_photo"] = "photos/heron.jpg"
    Project.model_validate(project_data)


@pytest.mark.parametrize("t", [5.9, 10.5])
def test_tile_thickness_hard_limit(project_data, t):
    project_data["tile_thickness_mm"] = t
    with pytest.raises(ValidationError):
        Project.model_validate(project_data)


def test_corners_not_allowed_on_circle(project_data):
    project_data["border"]["outer_shape"] = "circle"
    with pytest.raises(ValidationError, match="corners do not apply"):
        Project.model_validate(project_data)


def test_border_too_wide(project_data):
    project_data["border"]["width_mm"] = 200
    with pytest.raises(ValidationError, match="border is too wide"):
        Project.model_validate(project_data)


def test_tile_thickness_outside_clay_range(project_data, measured_configs):
    entry = measured_configs.clay.entries[0]
    entry.thickness_range_mm = (6.0, 7.0)
    issues = check_project(Project.model_validate(project_data), measured_configs)
    assert any("outside 6.0–7.0" in m for m in messages(issues))


def test_glaze_cone_must_cover_clay_cone(project_data, measured_configs):
    measured_configs.glazes.get("glaze:example-a").cone_min = "8"
    measured_configs.glazes.get("glaze:example-a").cone_max = "10"
    issues = check_project(Project.model_validate(project_data), measured_configs)
    assert any("fires at cone 8–10, clay at 6" in m for m in messages(issues))


def test_backend_needs_matching_machine_type(project_data, measured_configs):
    project_data["machine"] = "bambu-p1p"
    issues = check_project(Project.model_validate(project_data), measured_configs)
    assert any("needs a cnc, but bambu-p1p is a printer" in m for m in messages(issues))


def test_missing_clay_calibration_for_forming(project_data, measured_configs):
    project_data["forming_method"] = "cnc_direct_clay"  # needs a cnc_cut calibration
    issues = check_project(Project.model_validate(project_data), measured_configs)
    assert any("formed as cnc_cut" in m for m in messages(issues))


def test_corner_radius_too_small_for_bit(project_data, measured_configs):
    measured_configs.rules.min_corner_radius_mm = 1.5
    issues = check_project(Project.model_validate(project_data), measured_configs)
    assert any("too small for a 3.175 mm bit" in m for m in messages(issues))


def test_similar_palette_colors_warn(project_data, measured_configs):
    a = measured_configs.glazes.get("glaze:amaco-po-20").fired_colors[0]
    b = measured_configs.glazes.get("glaze:example-a").fired_colors[0]
    b.lab = (a.lab[0] + 1, a.lab[1], a.lab[2])
    issues = check_project(Project.model_validate(project_data), measured_configs)
    assert any("nearly the same color" in m for m in messages(issues, "warning"))
