import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).parent))
from roomfilm import TILE, W, film  # noqa: E402

from tilescan.scan import scan  # noqa: E402


@pytest.fixture(scope="module")
def shower(tmp_path_factory):
    folder = tmp_path_factory.mktemp("film")
    film(folder / "a.mp4")
    return folder, scan(folder / "a.mp4", TILE, folder=folder / "walls")


def test_the_tile_gives_the_size(shower):
    _, r = shower
    assert r["sizedBy"] == "tile"
    assert {"back", "left", "right"} <= set(r["walls"])
    assert r["sizes"]["width"]["between"] == "walls"
    assert abs(r["sizes"]["width"]["mm"] / W - 1) < 0.02  # true width 1500
    assert abs(r["tile"]["across"] / TILE[0] - 1) < 0.02 and abs(r["tile"]["up"] / TILE[1] - 1) < 0.02


def test_it_says_how_far_off_it_may_be_and_is_not_further_off(shower):
    _, r = shower
    assert r["about"] >= 0.01
    assert abs(r["sizes"]["width"]["mm"] / W - 1) <= r["about"]


def test_corners_stand_as_the_app_has_them(shower):
    _, r = shower
    c = {k: np.array(v) for k, v in r["corners"].items()}
    assert np.allclose(c["back left floor"], 0, atol=0.2)
    assert c["back right floor"][0] > 1400 and abs(c["back right floor"][1]) < 30  # x runs right along the back wall
    assert c["front left floor"][1] < -500  # the room lies between y = -depth and 0
    assert c["back left ceiling"][2] > 1000
    # The camera stood in front, at about 1.4 m.
    p = np.array([v["from"] for v in r["pictures"]])
    assert -1900 < np.median(p[:, 1]) < -1300 and 1250 < np.median(p[:, 2]) < 1550


def test_walls_are_kept_as_pictures(shower):
    folder, r = shower
    assert {f.stem for f in (folder / "walls").glob("*.jpg") if not f.stem.startswith("over-")} == set(r["walls"])
    assert len(list((folder / "walls").glob("over-*.jpg"))) == 6  # the room drawn over the video


def test_without_a_size_it_only_guesses_and_says_so(shower):
    folder, _ = shower
    r = scan(folder / "a.mp4")
    assert r["sizedBy"] == "guess" and r["about"] >= 0.2


def test_a_video_from_one_spot_is_refused(tmp_path):
    film(tmp_path / "b.mp4", 1.0, still=True)
    with pytest.raises(ValueError, match="hardly moves|only turned"):
        scan(tmp_path / "b.mp4")


def test_not_a_video(tmp_path):
    (tmp_path / "c.mp4").write_text("no")
    with pytest.raises(ValueError, match="could not be opened"):
        scan(tmp_path / "c.mp4")
