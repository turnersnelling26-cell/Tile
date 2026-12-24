"""Watertight triangle meshes from stacked 2D layers, and binary STL output.

A solid is a stack of layers (z0, z1, region): each layer is the region
extruded between two heights. Side walls follow every ring of each region;
between layers only the area that changes gets a cap, so the result is one
closed surface. All regions are snapped to a 0.1 µm grid first, so rings and
caps share exact vertices.
"""

from __future__ import annotations

import math
import struct
from collections import Counter
from dataclasses import dataclass

import numpy as np
import shapely
from shapely.geometry.polygon import orient

GRID = 1e-4

Tri = tuple[tuple[float, float, float], tuple[float, float, float], tuple[float, float, float]]


@dataclass
class Layer:
    z0: float
    z1: float
    region: shapely.Geometry


def _polys(geom) -> list[shapely.Polygon]:
    if geom.is_empty:
        return []
    if geom.geom_type == "Polygon":
        return [geom]
    return [g for g in getattr(geom, "geoms", []) if g.geom_type == "Polygon" and g.area > 0]


def _cap(region, z: float, up: bool) -> list[Tri]:
    out: list[Tri] = []
    for poly in _polys(region):
        for t in shapely.constrained_delaunay_triangles(poly).geoms:
            (ax, ay), (bx, by), (cx, cy) = list(t.exterior.coords)[:3]
            ccw = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax) > 0
            if ccw != up:
                bx, by, cx, cy = cx, cy, bx, by
            out.append(((ax, ay, z), (bx, by, z), (cx, cy, z)))
    return out


def _walls(region, z0: float, z1: float) -> list[Tri]:
    out: list[Tri] = []
    for poly in _polys(region):
        poly = orient(poly, 1.0)  # material on the left of every ring
        for ring in (poly.exterior, *poly.interiors):
            cs = list(ring.coords)
            for (ax, ay), (bx, by) in zip(cs, cs[1:]):
                a0, b0, b1, a1 = (ax, ay, z0), (bx, by, z0), (bx, by, z1), (ax, ay, z1)
                out += [(a0, b0, b1), (a0, b1, a1)]
    return out


def layered_mesh(layers: list[Layer]) -> list[Tri]:
    layers = [Layer(l.z0, l.z1, shapely.set_precision(l.region, GRID)) for l in layers if l.z1 > l.z0]
    if not layers:
        return []
    tris = _cap(layers[0].region, layers[0].z0, up=False)
    for i, layer in enumerate(layers):
        tris += _walls(layer.region, layer.z0, layer.z1)
        if i + 1 < len(layers):
            nxt = layers[i + 1]
            tris += _cap(shapely.difference(layer.region, nxt.region, grid_size=GRID), layer.z1, up=True)
            tris += _cap(shapely.difference(nxt.region, layer.region, grid_size=GRID), layer.z1, up=False)
    tris += _cap(layers[-1].region, layers[-1].z1, up=True)
    return tris


def transform(tris: list[Tri], angle_deg: float = 0.0, dx: float = 0.0, dy: float = 0.0) -> list[Tri]:
    c, s = math.cos(math.radians(angle_deg)), math.sin(math.radians(angle_deg))
    return [tuple((x * c - y * s + dx, x * s + y * c + dy, z) for x, y, z in t) for t in tris]


def open_edges(tris: list[Tri], ndigits: int = 5) -> int:
    """Edges not shared by exactly two triangles in opposite directions (0 = closed surface)."""
    directed = Counter()
    for t in tris:
        pts = [tuple(round(v, ndigits) for v in p) for p in t]
        for i in range(3):
            directed[(pts[i], pts[(i + 1) % 3])] += 1
    bad = 0
    for (a, b), n in directed.items():
        if n != 1 or directed.get((b, a), 0) != 1:
            bad += 1
    return bad


def volume(tris: list[Tri]) -> float:
    total = 0.0
    for a, b, c in tris:
        total += np.dot(a, np.cross(b, c)) / 6
    return float(total)


def write_stl(path, tris: list[Tri], name: str = "opus-sectile") -> None:
    header = name.encode("ascii", "replace")[:80].ljust(80, b" ")
    arr = np.asarray(tris, dtype=np.float64).reshape(-1, 3, 3)
    normals = np.cross(arr[:, 1] - arr[:, 0], arr[:, 2] - arr[:, 0])
    lengths = np.linalg.norm(normals, axis=1, keepdims=True)
    normals = np.divide(normals, lengths, out=np.zeros_like(normals), where=lengths > 0)
    rec = np.zeros(len(arr), dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")])
    rec["n"], rec["v"] = normals, arr
    with open(path, "wb") as f:
        f.write(header)
        f.write(struct.pack("<I", len(arr)))
        f.write(rec.tobytes())


def read_stl(path) -> np.ndarray:
    data = open(path, "rb").read()
    n = struct.unpack("<I", data[80:84])[0]
    rec = np.frombuffer(data[84:], dtype=[("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")], count=n)
    return rec["v"]
