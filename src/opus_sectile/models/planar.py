"""Planar map (stage 5): clean color regions with shared edges, before piece splitting."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from ..determinism import id_sort_key
from .common import GlazeId, PositiveMm, Strict
from .graph import Edge, EdgeRef, Generator, Vertices, sort_graph

REGION_ID = r"^R-\d{3,}$"


class Region(Strict):
    id: str = Field(pattern=REGION_ID)
    glaze: GlazeId
    boundary: list[EdgeRef] = Field(min_length=1, description="Counter-clockwise")
    holes: list[list[EdgeRef]] = Field(default_factory=list, description="Each clockwise")
    neighbors: list[str] = []
    area_mm2: float = Field(gt=0, description="Exact area: boundary minus holes")
    part: Literal["design", "border"] = "design"
    label: str | None = Field(None, description="id of the design shape covering most of the region, or the border piece name")
    merged_specks: int = Field(0, ge=0, description="Small regions absorbed into this one")


class PlanarMap(Strict):
    kind: Literal["planar_map"]
    schema_version: Literal[1] = 1
    units: Literal["mm"] = "mm"
    size: Literal["fired"] = "fired"
    source: str = Field(description="Design file this map was built from")
    canvas_mm: tuple[PositiveMm, PositiveMm] = Field(description="Design area; origin bottom-left, y up")
    corner_radius_mm: float = Field(ge=0, description="Radius applied to two-region corners")
    generator: Generator
    vertices: Vertices
    edges: list[Edge]
    regions: list[Region]

    @property
    def faces(self) -> list[Region]:
        return self.regions

    def canonical(self) -> "PlanarMap":
        data = self.model_copy(deep=True)
        sort_graph(data)
        data.regions = sorted(data.regions, key=lambda r: id_sort_key(r.id))
        for r in data.regions:
            r.neighbors = sorted(r.neighbors, key=id_sort_key)
        return data
