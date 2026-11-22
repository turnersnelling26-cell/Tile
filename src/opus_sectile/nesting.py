"""Shelf packing shared by the tooling backends (print plates, CNC slabs).

Deterministic: items are packed in the order given, so callers sort them first
(by glaze, then height, then ID). No randomness is involved, so the project
seed has nothing to vary here; it is still recorded in every manifest.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Generic, Sequence, TypeVar

T = TypeVar("T")


@dataclass
class Packed(Generic[T]):
    bin: int  # 0-based
    x: float  # where the item's bounding box goes (lower-left), in bin coordinates
    y: float
    item: T


def narrowest_angle(geom) -> float:
    """Rotation (degrees, in [-90, 90)) that lays the geometry's minimum rotated rectangle long side along X."""
    rect = geom.minimum_rotated_rectangle
    cs = list(rect.exterior.coords)
    e1 = (cs[1][0] - cs[0][0], cs[1][1] - cs[0][1])
    e2 = (cs[2][0] - cs[1][0], cs[2][1] - cs[1][1])
    long = e1 if math.hypot(*e1) >= math.hypot(*e2) else e2
    angle = -math.degrees(math.atan2(long[1], long[0]))
    return round((angle + 90) % 180 - 90, 6)


def shelf_pack(
    items: Sequence[tuple[float, float, T]],
    width: float,
    height: float,
    margin: float,
    gap: float,
) -> list[Packed[T]]:
    """Pack (w, h, item) boxes in order onto bins of width × height.

    Boxes go left to right along shelves; a new shelf starts `gap` above the
    tallest box of the last one; a new bin starts when a shelf would pass the
    top. `margin` is kept on every side of the bin. Every box must already fit
    in (width − 2·margin) × (height − 2·margin).
    """
    W, H = width - 2 * margin, height - 2 * margin
    out: list[Packed[T]] = []
    b = 0
    x = y = shelf = 0.0
    for w, h, item in items:
        if x > 0 and x + w > W:
            x, y, shelf = 0.0, y + shelf + gap, 0.0
        if y + h > H:
            b += 1
            x = y = shelf = 0.0
        out.append(Packed(b, margin + x, margin + y, item))
        x += w + gap
        shelf = max(shelf, h)
    return out
