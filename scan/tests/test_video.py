import sys
from pathlib import Path

import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).parent))
from roomfilm import TILE, W, film  # noqa: E402

from tilescan.scan import film_again, scan  # noqa: E402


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
    assert {f.stem for f in (folder / "walls").glob("*.jpg") if not f.stem.startswith(("over-", "frame-"))} == set(r["walls"])
    assert len(list((folder / "walls").glob("over-?.jpg"))) == 6  # the room drawn over the video
    # Plain pictures of it as well, with the camera of each, for the app to draw the room over.
    assert len(r["frames"]) == 8 and all((folder / "walls" / f["file"]).exists() and f["picture"] < len(r["pictures"]) for f in r["frames"])


def test_it_says_where_the_picture_of_a_wall_is(shower):
    _, r = shower
    s = r["sheets"]["back"]
    far = np.array(s["start"]) + s["width"] * s["step"] * np.array(s["right"])
    assert abs(s["start"][0]) < 25 and abs(far[0] - r["sizes"]["width"]["mm"]) < 25  # from corner to corner, at the top
    low = np.array(s["start"]) - s["height"] * s["step"] * np.array(s["up"])
    assert abs(low[2]) < 15 and abs(low[1]) < 40


def test_it_says_how_far_it_is(shower):
    folder, _ = shower
    heard = []
    with pytest.raises(ValueError):  # ends after the first part, because nothing sets a height
        scan(folder / "a.mp4", known=("height", 2000.0), tell=lambda stage, share: heard.append((stage, share)))
    assert [k for k in dict.fromkeys(s for s, _ in heard)] == ["follow", "camera", "walls", "pictures"]
    assert all(a[1] <= b[1] for a, b in zip(heard, heard[1:])) and heard[-1][1] <= 1


def test_without_a_size_it_only_guesses_and_says_so(shower):
    folder, first = shower
    r = scan(folder / "a.mp4")
    assert r["sizedBy"] == "guess" and r["about"] >= 0.2
    # And the same video gives the same room again, apart from the size. In 14 runs at once the upper corners moved by up to 1.9% of the width, everything else by 1% or less.
    assert r["walls"] == first["walls"]
    for k, v in r["corners"].items():
        assert np.allclose(np.array(v) / r["sizes"]["width"]["mm"], np.array(first["corners"][k]) / first["sizes"]["width"]["mm"], atol=0.03)


def test_a_point_counts_by_its_widest_lines_of_sight():
    """In whatever order they come. Taking the first one for a start threw out good points by chance, and in some runs the whole right wall with them."""
    from types import SimpleNamespace as N
    from tilescan.cameras import _spread
    eye = {1: np.array([-1.0, 0, 0]), 2: np.array([0.0, 0, 0]), 3: np.array([1.0, 0, 0])}
    for order in ((1, 2, 3), (2, 1, 3), (2, 3, 1), (3, 2, 1)):
        p = N(xyz=np.array([0.0, 10.0, 0]), track=N(elements=[N(image_id=i) for i in order]))
        assert abs(_spread(p, eye) - np.degrees(2 * np.arctan(0.1))) < 1e-6


def test_it_says_what_to_film_again():
    assert film_again(1.0, 5000, 120, [], []) == []
    dark, fast, left, floor = film_again(0.95, 5000, 30, [4.2, 3.9, 9.0], ["left", "floor"])
    assert "Switch on every light" in dark
    assert "4 s, 9 s." in fast and "slowly" in fast
    assert "No left wall" in left and "both of its corners" in left
    assert "No floor" in floor and "tilted down" in floor
    assert [w[:8] for w in film_again(0.6, 300, 120, [], [])] == ["Only 60%", "There is"]


def test_a_video_from_one_spot_is_refused(tmp_path):
    film(tmp_path / "b.mp4", 1.0, still=True)
    with pytest.raises(ValueError, match="hardly moves|only turned"):
        scan(tmp_path / "b.mp4")


def test_not_a_video(tmp_path):
    (tmp_path / "c.mp4").write_text("no")
    with pytest.raises(ValueError, match="could not be opened"):
        scan(tmp_path / "c.mp4")
