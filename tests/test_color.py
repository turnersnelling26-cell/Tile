import numpy as np
import pytest
from PIL import Image

from opus_sectile.color import (
    ciede2000,
    lab_to_hex,
    lab_to_linear,
    linear_to_lab,
    linear_to_srgb,
    measure_tile,
    srgb8_to_lab,
)


def test_reference_colors():
    assert srgb8_to_lab((255, 255, 255)) == pytest.approx((100.0, 0.0, 0.0), abs=0.01)
    assert srgb8_to_lab((255, 0, 0)) == pytest.approx((53.24, 80.09, 67.20), abs=0.01)
    assert srgb8_to_lab((0, 0, 0)) == pytest.approx((0.0, 0.0, 0.0), abs=1e-9)


def test_lab_roundtrip():
    lab = (61.3, -12.4, 27.8)
    assert linear_to_lab(lab_to_linear(lab)) == pytest.approx(lab, abs=1e-9)
    assert lab_to_hex((100, 0, 0)) == "#ffffff"


# Test pairs from Sharma, Wu & Dalal (2005)
SHARMA = [
    ((50.0, 2.6772, -79.7751), (50.0, 0.0, -82.7485), 2.0425),
    ((50.0, 0.0, 0.0), (50.0, -1.0, 2.0), 2.3669),
    ((50.0, 2.5, 0.0), (73.0, 25.0, -18.0), 27.1492),
    ((60.2574, -34.0099, 36.2677), (60.4626, -34.1751, 39.4387), 1.2644),
    ((2.0776, 0.0795, -1.1350), (0.9033, -0.0636, -0.5514), 0.9082),
]


@pytest.mark.parametrize("a,b,expected", SHARMA)
def test_ciede2000(a, b, expected):
    assert ciede2000(a, b) == pytest.approx(expected, abs=1e-4)
    assert ciede2000(b, a) == pytest.approx(expected, abs=1e-4)


def _photo(tmp_path, tile_linear, cast=(1.25, 1.0, 0.75), card=0.18, noise=0.0):
    """Synthetic photo: gray card and tile under a colored light, saved as PNG."""
    img = np.zeros((200, 300, 3))
    cast = np.array(cast)
    img[:, :] = 0.05 * cast
    img[20:120, 20:120] = card * cast
    img[20:120, 160:280] = np.asarray(tile_linear) * cast
    if noise:
        img += np.random.default_rng(0).normal(0, noise, img.shape)
    srgb = np.clip(linear_to_srgb(np.clip(img, 0, 1)), 0, 1)
    path = tmp_path / "tile.png"
    Image.fromarray((srgb * 255).round().astype(np.uint8)).save(path)
    return path


def test_measure_tile_removes_color_cast(tmp_path):
    true_lab = (48.0, 22.0, -30.0)
    path = _photo(tmp_path, lab_to_linear(true_lab), noise=0.004)
    m = measure_tile(path, card_box=(20, 20, 100, 100), tile_box=(160, 20, 120, 100))
    assert ciede2000(m["lab"], true_lab) < 1.0
    assert m["gains"][0] < m["gains"][1] < m["gains"][2]  # undoes the warm cast
    assert m["hex"] == lab_to_hex(m["lab"])


def test_clipped_card_is_rejected(tmp_path):
    path = _photo(tmp_path, (0.2, 0.2, 0.2), card=0.9)
    with pytest.raises(ValueError, match="clipped"):
        measure_tile(path, card_box=(20, 20, 100, 100), tile_box=(160, 20, 120, 100))


def test_box_outside_photo(tmp_path):
    path = _photo(tmp_path, (0.2, 0.2, 0.2))
    with pytest.raises(ValueError, match="outside"):
        measure_tile(path, card_box=(250, 150, 100, 100), tile_box=(160, 20, 120, 100), inner=1.0)
