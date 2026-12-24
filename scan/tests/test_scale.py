import cv2
import numpy as np

from tilescan.scale import Grid, Sheet, by_tile, grid


def wall(across, up, shift, seed=0):
    """A drawn wall in px, joints 3 px wide, with noise."""
    rng = np.random.default_rng(seed)
    img = np.full((900, 1000), 200, np.float32)
    for r in range(int(900 / up) + 2):
        cv2.line(img, (0, round(r * up)), (1000, round(r * up)), 140, 3)
        for c in range(-1, int(1000 / across) + 2):
            x = round((c + shift * (r % 2)) * across)
            cv2.line(img, (x, round(r * up)), (x, round((r + 1) * up)), 140, 3)
    img = np.clip(img + rng.normal(0, 8, img.shape), 0, 255).astype(np.uint8)
    return Sheet(cv2.cvtColor(img, cv2.COLOR_GRAY2BGR), np.ones(img.shape, bool), np.zeros(3), np.array([1.0, 0, 0]), np.array([0, 0, 1.0]), 0.5)


def test_grid_and_running_bond():
    for shift in (0, 0.5):
        g = grid([wall(130, 66, shift), wall(130, 66, shift, 1)])
        assert abs(g.across - 65) < 0.5 and abs(g.up - 33) < 0.3  # half a unit for each px


def test_a_bare_wall_has_no_grid():
    rng = np.random.default_rng(2)
    s = wall(130, 66, 0)
    s.image = np.clip(200 + rng.normal(0, 8, s.image.shape), 0, 255).astype(np.uint8)
    g = grid([s])
    assert g.across is None and g.up is None


def test_parts_and_several_tiles_are_told_from_one():
    # 100 mm for each unit; the tile is 155 x 79.
    for a, b in ((1, 1), (0.5, 1), (2, 1), (1, 2), (0.5, 0.5), (3, 1), (1, 3), (1 / 3, 1)):
        by, apart = by_tile(Grid(1.55 * a, 0.79 * b, (1, 1), 0), (155, 79), 112)
        assert abs(by - 100) < 0.01 and apart < 0.001


def test_a_tile_of_other_proportions_is_noticed():
    assert by_tile(Grid(1.0, 1.0, (1, 1), 0), (155, 100), 120)[1] > 0.2
