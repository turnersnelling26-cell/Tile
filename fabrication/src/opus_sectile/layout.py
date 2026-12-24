"""Piece layouts from planar maps.

Until AI segmentation (stage 6, build step 8) exists, a layout can come from a
design drawn piece by piece: build the planar map with `pieces_from_shapes`
so each SVG shape stays its own region, then turn each region into a piece.
"""

from __future__ import annotations

from .models.pieces import Piece, PieceFile
from .models.planar import PlanarMap


def piece_id(region_id: str) -> str:
    return "P-" + region_id.split("-", 1)[1]


def pieces_from_planar(pm: PlanarMap, joint_clearance_mm: float) -> PieceFile:
    """One piece per region; ids keep the region number (R-007 → P-007)."""
    pieces = [
        Piece(
            id=piece_id(r.id),
            glaze=r.glaze,
            region=r.label or r.id,
            boundary=r.boundary,
            holes=r.holes,
            neighbors=[piece_id(n) for n in r.neighbors],
            area_mm2=r.area_mm2,
        )
        for r in pm.regions
    ]
    pf = PieceFile(
        kind="pieces",
        schema_version=2,
        joint_clearance_mm=joint_clearance_mm,
        generator=pm.generator,
        vertices=pm.vertices,
        edges=pm.edges,
        pieces=pieces,
    )
    return pf.canonical()
