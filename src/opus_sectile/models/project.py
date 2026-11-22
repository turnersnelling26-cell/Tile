"""Project file: the user's inputs and approvals (stage 1 onward)."""

from __future__ import annotations

from typing import Literal

from pydantic import Field, model_validator

from .common import BACKEND_FORMING, Backend, GlazeId, NonNegMm, PositiveMm, Slug, Strict

OuterShape = Literal["rectangle", "square", "circle", "oval", "arch", "hexagon", "custom"]
ROUND_SHAPES = {"circle", "oval"}


class Border(Strict):
    outer_shape: OuterShape
    custom_outline: str | None = Field(None, description="SVG path file, required for outer_shape=custom")
    width_mm: NonNegMm = Field(description="0 = no border")
    style: Literal["solid", "banded", "repeating", "custom"] = "solid"
    corners: Literal["mitred", "square_blocks"] | None = Field(None, description="Polygon shapes only")
    glazes: list[GlazeId] = []

    @model_validator(mode="after")
    def _check(self) -> "Border":
        if (self.outer_shape == "custom") != (self.custom_outline is not None):
            raise ValueError("custom_outline is required for outer_shape=custom and only allowed there")
        if self.corners is not None and self.outer_shape in ROUND_SHAPES:
            raise ValueError(f"corners do not apply to a {self.outer_shape}")
        if self.width_mm > 0:
            if not self.glazes:
                raise ValueError("a border needs at least one glaze")
            if self.style == "solid" and len(self.glazes) != 1:
                raise ValueError("a solid border uses exactly one glaze")
            if self.style == "banded" and not 2 <= len(self.glazes) <= 3:
                raise ValueError("a banded border uses 2–3 glazes")
        return self


class Project(Strict):
    kind: Literal["project"]
    schema_version: Literal[1] = 1
    project_id: str = Field(pattern=r"^[a-z0-9][a-z0-9-]*$")
    description: str = ""
    source_photo: str | None = None
    n_colors: int = Field(ge=1, le=24)
    finished_size_mm: tuple[PositiveMm, PositiveMm] = Field(description="Overall outer size, border included")
    tile_thickness_mm: float = Field(ge=6, le=10)
    border: Border
    clay_body: Slug
    forming_method: Backend
    machine: Slug
    seam_style: Literal["follow_subject", "regular"] = "follow_subject"
    seed: int = Field(ge=0, lt=2**63, description="Seeds every randomized step, so reruns are identical")
    palette: list[GlazeId] = Field(default_factory=list, description="Empty until stage 2, then exactly n_colors")
    approved_design: str | None = None
    approved_layout: str | None = None

    @model_validator(mode="after")
    def _check(self) -> "Project":
        if not self.description.strip() and not self.source_photo:
            raise ValueError("give a description, a source_photo, or both")
        if self.palette:
            if len(self.palette) != self.n_colors:
                raise ValueError(f"palette has {len(self.palette)} glazes but n_colors is {self.n_colors}")
            if len(set(self.palette)) != len(self.palette):
                raise ValueError("palette lists a glaze twice")
        if 2 * self.border.width_mm >= min(self.finished_size_mm):
            raise ValueError("border is too wide: it leaves no inner area for the design")
        return self

    @property
    def forming(self) -> str:
        return BACKEND_FORMING[self.forming_method]
