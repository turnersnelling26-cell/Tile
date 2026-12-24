import json

import numpy as np
from PIL import Image

from opus_sectile.cli import main
from opus_sectile.color import lab_to_linear, linear_to_srgb
from opus_sectile.io import load
from opus_sectile.models import GlazeLibrary

from .conftest import CONFIG, EXAMPLES, ROOT


def test_validate_configs_ok(capsys):
    files = [str(CONFIG / n) for n in ("glazes.json", "clay.json", "fabrication.json", "machines.json")]
    assert main(["validate", *files, "--config", str(CONFIG)]) == 0
    assert main(["validate", *files, "--config", str(CONFIG), "--strict"]) == 1


def test_validate_pieces_ok():
    assert main(["validate", str(EXAMPLES / "pieces.json"), "--config", str(CONFIG)]) == 0


def test_validate_reports_bad_json(tmp_path, capsys):
    bad = tmp_path / "x.json"
    bad.write_text('{"kind": "pieces", ', encoding="utf-8")
    assert main(["validate", str(bad)]) == 1
    assert "not valid JSON" in capsys.readouterr().out


def test_unknown_kind(tmp_path, capsys):
    f = tmp_path / "x.json"
    f.write_text(json.dumps({"kind": "teapot"}), encoding="utf-8")
    assert main(["validate", str(f)]) == 1
    assert "unknown or missing kind" in capsys.readouterr().out


def test_committed_schemas_are_current():
    assert main(["schemas", str(ROOT / "schemas"), "--check"]) == 0


def test_measure_glaze_updates_library(tmp_path, capsys):
    lib_path = tmp_path / "glazes.json"
    lib_path.write_bytes((CONFIG / "glazes.json").read_bytes())

    img = np.full((100, 200, 3), 0.05)
    img[10:90, 10:90] = 0.18
    img[10:90, 110:190] = lab_to_linear((40.0, -10.0, -30.0))
    srgb = (np.clip(linear_to_srgb(np.clip(img, 0, 1)), 0, 1) * 255).round().astype(np.uint8)
    photo = tmp_path / "po20.png"
    Image.fromarray(srgb).save(photo)

    rc = main([
        "measure-glaze", str(photo), "--card", "10,10,80,80", "--tile", "110,10,80,80",
        "--library", str(lib_path), "--glaze", "glaze:amaco-po-20",
        "--clay-body", "stoneware-casting-slip-a", "--date", "2026-11-21",
    ])
    assert rc == 0, capsys.readouterr().out
    lib = load(lib_path, GlazeLibrary)
    fired = lib.get("glaze:amaco-po-20").fired_color_for("stoneware-casting-slip-a")
    assert fired is not None
    assert abs(fired.lab[0] - 40.0) < 0.5
    assert str(fired.measured_on) == "2026-11-21"
    assert main(["validate", str(lib_path)]) == 0
