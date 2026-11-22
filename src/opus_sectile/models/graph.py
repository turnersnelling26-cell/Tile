"""Shared-edge graph types used by planar maps (stage 5) and piece files (stage 9).

Each vertex and each edge exists once; faces (regions or pieces) list the
edges around them, so neighbors share identical geometry by construction.
Coordinates are millimetres, y up, in fired size.
"""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import Field, model_validator

from ..determinism import id_sort_key
from .common import Strict, Vec2

VERTEX_ID = r"^V-\d{4,}$"
EDGE_ID = r"^E-\d{4,}$"

VertexId = Annotated[str, Field(pattern=VERTEX_ID)]
EdgeId = Annotated[str, Field(pattern=EDGE_ID)]


class LineGeom(Strict):
    type: Literal["line"]


class ArcGeom(Strict):
    type: Literal["arc"]
    center: Vec2
    ccw: bool = Field(description="Direction of travel from `from` to `to` around the center")


class CubicGeom(Strict):
    type: Literal["cubic"]
    c1: Vec2
    c2: Vec2


class PolylineGeom(Strict):
    """Straight and circular segments through interior points (DXF LWPOLYLINE style).

    `bulges[i]` describes the segment ending at point i (the last one ends at
    `to`): 0 is straight, otherwise tan(θ/4) for an arc of included angle θ,
    positive when the arc turns counter-clockwise from start to end.
    """

    type: Literal["polyline"]
    points: list[Vec2] = Field(min_length=1, description="Interior points, not including from/to")
    bulges: list[Annotated[float, Field(ge=-1, le=1)]]

    @model_validator(mode="after")
    def _check(self) -> "PolylineGeom":
        if len(self.bulges) != len(self.points) + 1:
            raise ValueError("bulges needs one value per segment (len(points) + 1)")
        return self


EdgeGeom = Annotated[LineGeom | ArcGeom | CubicGeom | PolylineGeom, Field(discriminator="type")]


class Edge(Strict):
    id: EdgeId
    from_: VertexId = Field(alias="from")
    to: VertexId
    geom: EdgeGeom


# [edge id, 1] walks the edge from→to; [edge id, -1] walks it to→from.
EdgeRef = tuple[EdgeId, Literal[1, -1]]


class Generator(Strict):
    version: str
    seed: int = Field(ge=0, lt=2**63)


Vertices = dict[Annotated[str, Field(pattern=VERTEX_ID)], Vec2]


def sort_graph(model) -> None:
    """Put vertices, edges and face lists of a graph model into canonical order (in place)."""
    model.vertices = {k: model.vertices[k] for k in sorted(model.vertices, key=id_sort_key)}
    model.edges = sorted(model.edges, key=lambda e: id_sort_key(e.id))
