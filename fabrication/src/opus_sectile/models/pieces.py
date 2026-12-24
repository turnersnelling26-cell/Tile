"""Piece file, schema v2: a shared-edge graph (the single source of truth, stage 9).

Geometry is in fired size, before the joint-clearance inset and shrinkage
scaling. Structural checks that need more than one field live in `validate.py`.
"""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field

from ..determinism import id_sort_key
from .common import GlazeId, Strict
from .graph import (  # re-exported for callers that import from here
    EDGE_ID,
    VERTEX_ID,
    ArcGeom,
    CubicGeom,
    Edge,
    EdgeGeom,
    EdgeId,
    EdgeRef,
    Generator,
    LineGeom,
    PolylineGeom,
    VertexId,
    Vertices,
    sort_graph,
)

PIECE_ID = r"^P-\d{3,}$"
SPARE_ID = r"^P-\d{3,}-S\d+$"


class Panel(Strict):
    id: str = Field(pattern=r"^[A-Za-z0-9][A-Za-z0-9-]*$")
    order: int = Field(ge=0, description="Assembly order, center panel first")


class Risk(Strict):
    score: float = Field(ge=0, le=1)
    level: Literal["low", "medium", "high"]
    factors: list[str] = []


class Piece(Strict):
    id: str = Field(pattern=PIECE_ID)
    glaze: GlazeId
    region: str = Field(min_length=1)
    panel: str | None = None
    boundary: list[EdgeRef] = Field(min_length=1, description="Counter-clockwise")
    holes: list[list[EdgeRef]] = Field(default_factory=list, description="Each clockwise")
    neighbors: list[str] = []
    area_mm2: float = Field(gt=0, description="Exact area: boundary minus holes")
    risk: Risk | None = None
    spares: list[Annotated[str, Field(pattern=SPARE_ID)]] = []
    finish_flags: list[str] = []


class PieceFile(Strict):
    kind: Literal["pieces"]
    schema_version: Literal[2]
    units: Literal["mm"] = "mm"
    size: Literal["fired"] = "fired"
    joint_clearance_mm: float = Field(gt=0, le=2)
    generator: Generator
    panels: list[Panel] = []
    vertices: Vertices
    edges: list[Edge]
    pieces: list[Piece]

    @property
    def faces(self) -> list[Piece]:
        return self.pieces

    def canonical(self) -> "PieceFile":
        """Same content in a fixed order, so equal layouts serialize to equal bytes."""
        data = self.model_copy(deep=True)
        sort_graph(data)
        data.panels = sorted(data.panels, key=lambda p: (p.order, p.id))
        data.pieces = sorted(data.pieces, key=lambda p: id_sort_key(p.id))
        for p in data.pieces:
            p.neighbors = sorted(p.neighbors, key=id_sort_key)
            p.spares = sorted(p.spares, key=id_sort_key)
        return data


__all__ = [
    "EDGE_ID", "PIECE_ID", "SPARE_ID", "VERTEX_ID", "ArcGeom", "CubicGeom", "Edge", "EdgeGeom", "EdgeId",
    "EdgeRef", "Generator", "LineGeom", "Panel", "Piece", "PieceFile", "PolylineGeom", "Risk", "VertexId",
]
