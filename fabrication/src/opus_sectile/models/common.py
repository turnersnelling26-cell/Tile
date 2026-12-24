from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field


class Strict(BaseModel):
    """Base for every file model: unknown keys are errors, not silently dropped."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)


# "measured" = taken from the user's own tests/machines; "placeholder" = not yet.
Status = Literal["measured", "placeholder"]

PositiveMm = Annotated[float, Field(gt=0)]
NonNegMm = Annotated[float, Field(ge=0)]
Vec2 = tuple[float, float]

SLUG = r"^[a-z0-9][a-z0-9._-]*$"
GLAZE_ID = r"^glaze:[a-z0-9][a-z0-9-]*$"
Slug = Annotated[str, Field(pattern=SLUG)]
GlazeId = Annotated[str, Field(pattern=GLAZE_ID)]

# Orton cones: "022".."01" are the low-fire cones (leading zero), "1".."14" high.
Cone = Annotated[str, Field(pattern=r"^(0\d{1,2}|\d{1,2})$")]


def cone_rank(cone: str) -> int:
    """Order cones by temperature: 06 < 04 < 01 < 1 < 6 < 10."""
    return -int(cone) if cone.startswith("0") and len(cone) > 1 else int(cone)


# Stage 10 backends (the project file's `forming_method`).
Backend = Literal["print_cutters", "print_case_molds", "cnc_plaster_mold", "cnc_direct_clay"]
# How the clay itself is formed; shrinkage is calibrated per clay body *and* this.
Forming = Literal["cast", "rolled", "cnc_cut"]

BACKEND_FORMING: dict[str, str] = {
    "print_cutters": "rolled",
    "print_case_molds": "cast",
    "cnc_plaster_mold": "cast",
    "cnc_direct_clay": "cnc_cut",
}
BACKEND_MACHINE_TYPE: dict[str, str] = {
    "print_cutters": "printer",
    "print_case_molds": "printer",
    "cnc_plaster_mold": "cnc",
    "cnc_direct_clay": "cnc",
}
BACKEND_CNC_MATERIAL: dict[str, str] = {
    "cnc_plaster_mold": "plaster",
    "cnc_direct_clay": "leather_hard_clay",
}
