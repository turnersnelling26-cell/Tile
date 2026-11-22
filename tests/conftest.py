import copy
import json
from pathlib import Path

import pytest

from opus_sectile.color import lab_to_hex
from opus_sectile.io import load, load_configs
from opus_sectile.models import GlazeLibrary, Project
from opus_sectile.models.config import ClayLibrary, FabricationRules, MachineProfiles
from opus_sectile.validate import Configs

ROOT = Path(__file__).resolve().parents[1]
CONFIG = ROOT / "config"
EXAMPLES = ROOT / "examples"

# Made-up but plausible measurements, only for tests.
TEST_LABS = {
    "glaze:amaco-po-20": (42.0, -8.5, -31.0),
    "glaze:mayco-sw-101": (78.0, 3.0, 18.0),
    "glaze:example-a": (30.0, 35.0, 20.0),
    "glaze:example-b": (55.0, -30.0, 25.0),
}


def read(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8"))


@pytest.fixture
def pieces_data() -> dict:
    return read(EXAMPLES / "pieces.json")


@pytest.fixture
def project_data() -> dict:
    return read(EXAMPLES / "project.json")


@pytest.fixture
def shipped_configs() -> Configs:
    return load_configs(CONFIG)


@pytest.fixture
def measured_configs() -> Configs:
    """Shipped configs with every glaze measured and the clay measured."""
    glazes = read(CONFIG / "glazes.json")
    for g in glazes["glazes"]:
        lab = TEST_LABS[g["id"]]
        g["fired_colors"] = [
            {
                "clay_body": "stoneware-casting-slip-a",
                "lab": list(lab),
                "hex": lab_to_hex(lab),
                "photo": f"tiles/{g['id'][6:]}.jpg",
                "measured_on": "2026-11-20",
            }
        ]
    clay = read(CONFIG / "clay.json")
    entry = clay["entries"][0]
    entry.update(status="measured", test={"wet_mark_mm": 100.0, "fired_x_mm": 88.0, "fired_y_mm": 87.6})
    entry.pop("shrinkage_x")
    entry.pop("shrinkage_y")
    return Configs(
        glazes=GlazeLibrary.model_validate(glazes),
        clay=ClayLibrary.model_validate(clay),
        rules=load(CONFIG / "fabrication.json", FabricationRules),
        machines=load(CONFIG / "machines.json", MachineProfiles),
    )


@pytest.fixture
def deep():
    return copy.deepcopy
