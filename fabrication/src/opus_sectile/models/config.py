"""The four persistent config files: glazes, clay, fabrication rules, machines.

All values are measured by the user. Entries carry `status: "placeholder"`
until they are, and validation warns about every placeholder still in use.
"""

from __future__ import annotations

from datetime import date
from typing import Annotated, Literal

from pydantic import Field, model_validator

from .common import (
    Cone,
    Forming,
    GlazeId,
    NonNegMm,
    PositiveMm,
    Slug,
    Status,
    Strict,
    cone_rank,
)

# --------------------------------------------------------------------------
# 1. Glaze library
# --------------------------------------------------------------------------


class FiredColor(Strict):
    """A glaze's fired color on one clay body, measured from a test-tile photo."""

    clay_body: Slug
    lab: tuple[float, float, float] = Field(description="CIELAB (D65), white-balanced off a gray card")
    hex: str = Field(pattern=r"^#[0-9a-f]{6}$", description="sRGB, for previews only")
    photo: str = Field(min_length=1)
    measured_on: date
    card_linear: float = Field(0.18, gt=0, lt=1, description="Gray card reflectance used for white balance")


class Glaze(Strict):
    id: GlazeId
    brand: str = Field(min_length=1)
    product_name: str = ""
    product_code: str = Field(min_length=1)
    cone_min: Cone
    cone_max: Cone
    finish: Literal["gloss", "satin", "matte"] | None = None
    opacity: Literal["opaque", "semi_opaque", "transparent"] | None = None
    risk_flags: list[Literal["runs", "crawls", "color_variation"]] = []
    notes: str = ""
    fired_colors: list[FiredColor] = Field(
        default_factory=list,
        description="One per clay body. A glaze is offered to designs only on clay bodies listed here.",
    )

    @model_validator(mode="after")
    def _check(self) -> "Glaze":
        if cone_rank(self.cone_min) > cone_rank(self.cone_max):
            raise ValueError(f"cone_min {self.cone_min} is hotter than cone_max {self.cone_max}")
        bodies = [c.clay_body for c in self.fired_colors]
        if len(bodies) != len(set(bodies)):
            raise ValueError("fired_colors lists the same clay body twice")
        return self

    def fired_color_for(self, clay_body: str) -> FiredColor | None:
        return next((c for c in self.fired_colors if c.clay_body == clay_body), None)

    def fires_at(self, cone: str) -> bool:
        return cone_rank(self.cone_min) <= cone_rank(cone) <= cone_rank(self.cone_max)


class GlazeLibrary(Strict):
    kind: Literal["glaze_library"]
    schema_version: Literal[1] = 1
    glazes: list[Glaze]

    @model_validator(mode="after")
    def _unique(self) -> "GlazeLibrary":
        ids = [g.id for g in self.glazes]
        dupes = sorted({i for i in ids if ids.count(i) > 1})
        if dupes:
            raise ValueError(f"duplicate glaze ids: {', '.join(dupes)}")
        return self

    def get(self, glaze_id: str) -> Glaze | None:
        return next((g for g in self.glazes if g.id == glaze_id), None)


# --------------------------------------------------------------------------
# 2. Clay calibration
# --------------------------------------------------------------------------


class ShrinkageTest(Strict):
    """Marks made on the wet piece, measured again after firing."""

    wet_mark_mm: PositiveMm = 100.0
    fired_x_mm: PositiveMm = Field(description="For rolled slabs, X is the rolling direction")
    fired_y_mm: PositiveMm

    @model_validator(mode="after")
    def _check(self) -> "ShrinkageTest":
        for axis, fired in (("x", self.fired_x_mm), ("y", self.fired_y_mm)):
            if fired >= self.wet_mark_mm:
                raise ValueError(f"fired_{axis}_mm must be shorter than wet_mark_mm")
        return self

    @property
    def shrinkage(self) -> tuple[float, float]:
        w = self.wet_mark_mm
        return ((w - self.fired_x_mm) / w, (w - self.fired_y_mm) / w)


SHRINKAGE_TOLERANCE = 5e-5


class ClayCalibration(Strict):
    clay_body: Slug
    forming: Forming
    status: Status
    test: ShrinkageTest | None = None
    shrinkage_x: float | None = Field(None, ge=0, lt=0.3, description="Fraction of wet length, wet to fired")
    shrinkage_y: float | None = Field(None, ge=0, lt=0.3)
    thickness_range_mm: tuple[float, float]
    cone: Cone
    notes: str = ""

    @model_validator(mode="after")
    def _check(self) -> "ClayCalibration":
        if self.test is not None:
            sx, sy = self.test.shrinkage
            for name, given, computed in (("x", self.shrinkage_x, sx), ("y", self.shrinkage_y, sy)):
                if given is not None and abs(given - computed) > SHRINKAGE_TOLERANCE:
                    raise ValueError(
                        f"shrinkage_{name}={given} does not match the test bar ({computed:.4f}); "
                        "remove it or fix the measurement"
                    )
            self.shrinkage_x, self.shrinkage_y = sx, sy
        elif self.shrinkage_x is None or self.shrinkage_y is None:
            raise ValueError("give a shrinkage test, or shrinkage_x and shrinkage_y")
        if self.status == "measured" and self.test is None:
            raise ValueError('status "measured" needs the shrinkage test measurements')
        lo, hi = self.thickness_range_mm
        if not (6.0 <= lo <= hi <= 10.0):
            raise ValueError("thickness_range_mm must lie within 6–10 mm, low end first")
        return self

    def scale_factors(self) -> tuple[float, float]:
        """Tooling size = fired size / (1 − s). Never multiply by (1 + s)."""
        assert self.shrinkage_x is not None and self.shrinkage_y is not None
        return (1.0 / (1.0 - self.shrinkage_x), 1.0 / (1.0 - self.shrinkage_y))


class ClayLibrary(Strict):
    kind: Literal["clay_calibration"]
    schema_version: Literal[1] = 1
    entries: list[ClayCalibration]

    @model_validator(mode="after")
    def _unique(self) -> "ClayLibrary":
        keys = [(e.clay_body, e.forming) for e in self.entries]
        dupes = sorted({k for k in keys if keys.count(k) > 1})
        if dupes:
            raise ValueError("duplicate clay entries: " + ", ".join(f"{b}/{f}" for b, f in dupes))
        return self

    def get(self, clay_body: str, forming: str) -> ClayCalibration | None:
        return next((e for e in self.entries if e.clay_body == clay_body and e.forming == forming), None)

    def bodies(self) -> set[str]:
        return {e.clay_body for e in self.entries}


# --------------------------------------------------------------------------
# 3. Fabrication rules
# --------------------------------------------------------------------------


class SparesPerRisk(Strict):
    low: int = Field(0, ge=0)
    medium: int = Field(1, ge=0)
    high: int = Field(2, ge=0)


class RiskLevels(Strict):
    medium_at: float = Field(0.33, gt=0, lt=1)
    high_at: float = Field(0.66, gt=0, lt=1)

    @model_validator(mode="after")
    def _order(self) -> "RiskLevels":
        if self.medium_at >= self.high_at:
            raise ValueError("medium_at must be below high_at")
        return self


class RiskWeights(Strict):
    """Chance-of-failure weight per risk factor; a piece's score is 1 − Π(1 − w).

    Start from these guesses; update them from real failures (spec: later).
    """

    narrow_feature: float = Field(0.5, ge=0, le=1)
    very_acute_angle: float = Field(0.4, ge=0, le=1, description="Point under 30°")
    acute_angle: float = Field(0.2, ge=0, le=1, description="Point 30–45°")
    small_area: float = Field(0.15, ge=0, le=1, description="Under 2× the minimum area")
    high_aspect_ratio: float = Field(0.2, ge=0, le=1, description="Over 75% of the maximum")
    large_area: float = Field(0.25, ge=0, le=1, description="Over half a max-size square (warp)")
    deep_concave_notch: float = Field(0.2, ge=0, le=1)
    corner_gap: float = Field(0.2, ge=0, le=1, description="Tool-rounded corner leaves a gap over the clearance")
    outer_edge: float = Field(0.05, ge=0, le=1)
    border_corner: float = Field(0.15, ge=0, le=1)
    glaze_runs: float = Field(0.15, ge=0, le=1)
    glaze_crawls: float = Field(0.15, ge=0, le=1)
    glaze_color_variation: float = Field(0.1, ge=0, le=1)


class ToolingRules(Strict):
    """Shell and mold rules — decision 2 in the spec, still open. Placeholders until set."""

    status: Status = "placeholder"
    cutter_wall_mm: PositiveMm
    cutter_height_mm: PositiveMm
    press_plate: bool
    mold_wall_mm: PositiveMm
    mold_draft_deg: float = Field(ge=0, le=15)
    pocket_depth_extra_mm: NonNegMm = Field(description="Pocket depth beyond tile thickness (before shrinkage)")
    id_emboss_depth_mm: PositiveMm
    plate_thickness_mm: PositiveMm = Field(2.0, description="Press plate on cutters (sets the slab thickness)")
    flange_width_mm: PositiveMm = Field(3.0, description="Stiffening lip on open cutters")
    flange_height_mm: PositiveMm = Field(2.0)
    id_text_height_mm: PositiveMm = Field(5.0, description="Largest ID text; smaller pieces get smaller text")
    vent_hole_mm: NonNegMm = Field(5.0, description="Vent/push-out holes through the press plate; 0 = none")
    vent_area_mm2: PositiveMm = Field(2500.0, description="One vent hole per this much plate area")
    vent_holes_max: int = Field(4, ge=1)
    plaster_slab_mm: tuple[PositiveMm, PositiveMm] = Field((600.0, 400.0), description="Plaster slab the CNC routes pockets into")
    pocket_gap_mm: PositiveMm = Field(20.0, description="Plaster left between pockets and to the slab edge")
    clay_slab_mm: tuple[PositiveMm, PositiveMm] = Field((400.0, 300.0), description="Leather-hard slab for direct CNC cutting")
    clay_cut_gap_mm: PositiveMm = Field(8.0, description="Clay left between cut outlines and to the slab edge; must exceed the bit diameter")


class FabricationRules(Strict):
    kind: Literal["fabrication_rules"]
    schema_version: Literal[1] = 1
    status: Status
    joint_clearance_mm: float = Field(gt=0, le=2, description="Fired gap between butted pieces")
    min_piece_area_mm2: PositiveMm
    min_feature_width_mm: PositiveMm
    max_piece_size_mm: PositiveMm
    min_corner_radius_mm: NonNegMm = Field(
        description="Applied to shared edges in stage 5; must be ≥ bit radius + clearance/2 for CNC backends"
    )
    max_aspect_ratio: float = Field(
        ge=1, description="The governor on skinny pieces: length / width, also as slenderness (area / inscribed width²) so curved strips count. Narrow pieces are fine while short"
    )
    min_piece_width_mm: PositiveMm = Field(
        8.0, description="Absolute floor: every piece must hold a circle this wide. Narrow pieces down to this are allowed if they stay within max_aspect_ratio"
    )
    face_edge_ease_mm: NonNegMm
    chord_tolerance_mm: float = Field(0.01, gt=0, le=0.1, description="Max deviation when curves are flattened")
    panel_size_mm: PositiveMm = Field(300.0, description="Assembly panels: pieces are grouped on a grid of this size, laid center panel first")
    spares_per_risk: SparesPerRisk = Field(default_factory=SparesPerRisk)
    risk_levels: RiskLevels = Field(default_factory=RiskLevels)
    risk_weights: RiskWeights = Field(default_factory=RiskWeights)
    tooling: ToolingRules

    @model_validator(mode="after")
    def _check(self) -> "FabricationRules":
        if self.min_feature_width_mm >= self.max_piece_size_mm:
            raise ValueError("min_feature_width_mm must be smaller than max_piece_size_mm")
        if not self.min_feature_width_mm <= self.min_piece_width_mm < self.max_piece_size_mm:
            raise ValueError("min_piece_width_mm must lie between min_feature_width_mm and max_piece_size_mm")
        if self.min_piece_area_mm2 > self.max_piece_size_mm**2:
            raise ValueError("min_piece_area_mm2 is larger than a max-size square piece")
        return self

    def required_corner_radius(self, bit_diameter_mm: float) -> float:
        """Insetting by clearance/2 shrinks convex arcs, so the shared arc needs that much extra."""
        return bit_diameter_mm / 2 + self.joint_clearance_mm / 2

    def risk_level(self, score: float) -> str:
        if score >= self.risk_levels.high_at:
            return "high"
        if score >= self.risk_levels.medium_at:
            return "medium"
        return "low"

    def spares_for(self, level: str) -> int:
        return getattr(self.spares_per_risk, level)


# --------------------------------------------------------------------------
# 4. Machine profiles
# --------------------------------------------------------------------------


class PrinterProfile(Strict):
    type: Literal["printer"]
    id: Slug
    name: str
    status: Status
    work_area_mm: tuple[PositiveMm, PositiveMm, PositiveMm]
    nozzle_mm: PositiveMm
    min_cutter_wall_mm: PositiveMm
    volumetric_speed_mm3_s: PositiveMm = Field(8.0, description="Average plastic flow, for rough print-time estimates")


class CncBit(Strict):
    diameter_mm: PositiveMm
    style: Literal["flat", "ball", "vbit"] = "flat"
    flutes: int | None = Field(None, ge=1)


class CncCutSettings(Strict):
    bit_diameter_mm: PositiveMm
    depth_per_pass_mm: PositiveMm
    feed_mm_min: PositiveMm
    plunge_mm_min: PositiveMm
    rpm: int = Field(gt=0)


CncMaterial = Literal["plaster", "leather_hard_clay"]


class CncProfile(Strict):
    type: Literal["cnc"]
    id: Slug
    name: str
    status: Status
    work_area_mm: tuple[PositiveMm, PositiveMm, PositiveMm]
    bits: list[CncBit] = Field(min_length=1)
    materials: dict[CncMaterial, list[CncCutSettings]] = Field(default_factory=dict)

    @model_validator(mode="after")
    def _check(self) -> "CncProfile":
        owned = [b.diameter_mm for b in self.bits]
        for material, settings in self.materials.items():
            for s in settings:
                if not any(abs(s.bit_diameter_mm - d) < 1e-6 for d in owned):
                    raise ValueError(f"{material} settings use a {s.bit_diameter_mm} mm bit not listed in bits")
        return self

    def smallest_bit_for(self, material: str) -> float:
        """Smallest bit with cut settings for this material, else the smallest flat bit owned.

        V-bits (engraving) and ball bits never form a pocket wall or outline, so
        they must not make a corner check pass.
        """
        settings = self.materials.get(material) or []
        if settings:
            return min(s.bit_diameter_mm for s in settings)
        flat = [b.diameter_mm for b in self.bits if b.style == "flat"]
        return min(flat or [b.diameter_mm for b in self.bits])


MachineProfile = Annotated[PrinterProfile | CncProfile, Field(discriminator="type")]


class MachineProfiles(Strict):
    kind: Literal["machine_profiles"]
    schema_version: Literal[1] = 1
    machines: list[MachineProfile]

    @model_validator(mode="after")
    def _unique(self) -> "MachineProfiles":
        ids = [m.id for m in self.machines]
        dupes = sorted({i for i in ids if ids.count(i) > 1})
        if dupes:
            raise ValueError(f"duplicate machine ids: {', '.join(dupes)}")
        return self

    def get(self, machine_id: str) -> PrinterProfile | CncProfile | None:
        return next((m for m in self.machines if m.id == machine_id), None)
