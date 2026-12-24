"""Glaze color measurement and comparison.

A test tile is photographed beside a neutral gray card under fixed lighting.
`measure_tile` white-balances the photo off the card (which also fixes
exposure), takes the median of a central patch of the tile, and returns CIELAB
(D65) plus an sRGB hex for previews. Colors are compared with CIEDE2000.
"""

from __future__ import annotations

import math
from pathlib import Path
from typing import Sequence

import numpy as np
from PIL import Image

# sRGB (D65) linear RGB -> XYZ
_M = np.array(
    [
        [0.4124564, 0.3575761, 0.1804375],
        [0.2126729, 0.7151522, 0.0721750],
        [0.0193339, 0.1191920, 0.9503041],
    ]
)
_M_INV = np.linalg.inv(_M)
_WHITE = np.array([0.95047, 1.0, 1.08883])
_EPS = (6 / 29) ** 3

Box = tuple[int, int, int, int]  # x, y, width, height in pixels


def srgb_to_linear(c: np.ndarray) -> np.ndarray:
    c = np.asarray(c, dtype=float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def linear_to_srgb(c: np.ndarray) -> np.ndarray:
    c = np.asarray(c, dtype=float)
    return np.where(c <= 0.0031308, 12.92 * c, 1.055 * np.power(np.clip(c, 0, None), 1 / 2.4) - 0.055)


def linear_to_lab(rgb: Sequence[float]) -> tuple[float, float, float]:
    xyz = _M @ np.asarray(rgb, dtype=float) / _WHITE
    f = np.where(xyz > _EPS, np.cbrt(xyz), xyz / (3 * (6 / 29) ** 2) + 4 / 29)
    return (float(116 * f[1] - 16), float(500 * (f[0] - f[1])), float(200 * (f[1] - f[2])))


def lab_to_linear(lab: Sequence[float]) -> np.ndarray:
    L, a, b = lab
    fy = (L + 16) / 116
    f = np.array([fy + a / 500, fy, fy - b / 200])
    xyz = np.where(f > 6 / 29, f**3, 3 * (6 / 29) ** 2 * (f - 4 / 29)) * _WHITE
    return _M_INV @ xyz


def srgb8_to_lab(rgb: Sequence[int]) -> tuple[float, float, float]:
    return linear_to_lab(srgb_to_linear(np.asarray(rgb, dtype=float) / 255))


def lab_to_hex(lab: Sequence[float]) -> str:
    srgb = np.clip(linear_to_srgb(np.clip(lab_to_linear(lab), 0, 1)), 0, 1)
    return "#" + "".join(f"{int(round(v * 255)):02x}" for v in srgb)


def ciede2000(lab1: Sequence[float], lab2: Sequence[float], kL: float = 1, kC: float = 1, kH: float = 1) -> float:
    """CIEDE2000 color difference (Sharma, Wu & Dalal 2005)."""
    L1, a1, b1 = lab1
    L2, a2, b2 = lab2
    c_bar = (math.hypot(a1, b1) + math.hypot(a2, b2)) / 2
    g = 0.5 * (1 - math.sqrt(c_bar**7 / (c_bar**7 + 25**7)))
    a1p, a2p = (1 + g) * a1, (1 + g) * a2
    c1p, c2p = math.hypot(a1p, b1), math.hypot(a2p, b2)
    h1p = math.degrees(math.atan2(b1, a1p)) % 360 if (a1p or b1) else 0.0
    h2p = math.degrees(math.atan2(b2, a2p)) % 360 if (a2p or b2) else 0.0

    d_lp = L2 - L1
    d_cp = c2p - c1p
    if c1p * c2p == 0:
        d_hp = 0.0
    else:
        d_hp = h2p - h1p
        if d_hp > 180:
            d_hp -= 360
        elif d_hp < -180:
            d_hp += 360
    d_hp_big = 2 * math.sqrt(c1p * c2p) * math.sin(math.radians(d_hp / 2))

    l_bar = (L1 + L2) / 2
    c_bar_p = (c1p + c2p) / 2
    if c1p * c2p == 0:
        h_bar = h1p + h2p
    elif abs(h1p - h2p) <= 180:
        h_bar = (h1p + h2p) / 2
    elif h1p + h2p < 360:
        h_bar = (h1p + h2p + 360) / 2
    else:
        h_bar = (h1p + h2p - 360) / 2

    t = (
        1
        - 0.17 * math.cos(math.radians(h_bar - 30))
        + 0.24 * math.cos(math.radians(2 * h_bar))
        + 0.32 * math.cos(math.radians(3 * h_bar + 6))
        - 0.20 * math.cos(math.radians(4 * h_bar - 63))
    )
    d_theta = 30 * math.exp(-(((h_bar - 275) / 25) ** 2))
    r_c = 2 * math.sqrt(c_bar_p**7 / (c_bar_p**7 + 25**7))
    s_l = 1 + 0.015 * (l_bar - 50) ** 2 / math.sqrt(20 + (l_bar - 50) ** 2)
    s_c = 1 + 0.045 * c_bar_p
    s_h = 1 + 0.015 * c_bar_p * t
    r_t = -math.sin(math.radians(2 * d_theta)) * r_c

    tl, tc, th = d_lp / (kL * s_l), d_cp / (kC * s_c), d_hp_big / (kH * s_h)
    return math.sqrt(tl * tl + tc * tc + th * th + r_t * tc * th)


def _inner(box: Box, fraction: float) -> Box:
    x, y, w, h = box
    iw, ih = max(1, round(w * fraction)), max(1, round(h * fraction))
    return (x + (w - iw) // 2, y + (h - ih) // 2, iw, ih)


def _patch(linear: np.ndarray, box: Box) -> np.ndarray:
    x, y, w, h = box
    if w <= 0 or h <= 0 or x < 0 or y < 0 or y + h > linear.shape[0] or x + w > linear.shape[1]:
        raise ValueError(f"box {box} is outside the {linear.shape[1]}×{linear.shape[0]} photo")
    return linear[y : y + h, x : x + w].reshape(-1, 3)


def measure_tile(
    photo: str | Path,
    card_box: Box,
    tile_box: Box,
    card_linear: float = 0.18,
    inner: float = 0.5,
) -> dict:
    """Measure a fired test tile's color from a photo with a gray card in frame.

    Only the central `inner` fraction of each box is sampled, to stay clear of
    edges, glaze pooling and shadows. Returns lab, hex, the white-balance gains
    and the tile patch's spread (std. dev. of L*), a rough uniformity check.
    """
    with Image.open(photo) as im:
        rgb = np.asarray(im.convert("RGB"), dtype=float) / 255
    linear = srgb_to_linear(rgb)

    card_px = _patch(linear, _inner(card_box, inner))
    card = np.median(card_px, axis=0)
    if card.max() > 0.95 or card.min() < 0.01:
        raise ValueError("gray card is clipped or too dark; re-shoot with less/more exposure")
    gains = card_linear / card

    tile_px = np.clip(_patch(linear, _inner(tile_box, inner)) * gains, 0, 1)
    if (tile_px >= 0.999).mean() > 0.01:
        raise ValueError("tile patch is clipped after white balance; re-shoot with less exposure")
    lab = [round(v, 2) for v in linear_to_lab(np.median(tile_px, axis=0))]

    lum = tile_px @ _M[1]
    l_star = np.where(lum > _EPS, 116 * np.cbrt(lum) - 16, lum * 24389 / 27)
    return {
        "lab": lab,
        "hex": lab_to_hex(lab),
        "gains": [round(float(g), 4) for g in gains],
        "l_spread": round(float(np.std(l_star)), 2),
    }
