"""Loading files by their `kind`, and the config directory."""

from __future__ import annotations

import json
from pathlib import Path

from pydantic import BaseModel, ValidationError

from .issues import Issue, error
from .models.config import ClayLibrary, FabricationRules, GlazeLibrary, MachineProfiles
from .models.pieces import PieceFile
from .models.planar import PlanarMap
from .models.project import Project
from .validate import Configs

KINDS: dict[str, type[BaseModel]] = {
    "glaze_library": GlazeLibrary,
    "clay_calibration": ClayLibrary,
    "fabrication_rules": FabricationRules,
    "machine_profiles": MachineProfiles,
    "project": Project,
    "planar_map": PlanarMap,
    "pieces": PieceFile,
}

CONFIG_FILES: dict[str, tuple[str, type[BaseModel]]] = {
    "glazes": ("glazes.json", GlazeLibrary),
    "clay": ("clay.json", ClayLibrary),
    "rules": ("fabrication.json", FabricationRules),
    "machines": ("machines.json", MachineProfiles),
}


class LoadError(Exception):
    def __init__(self, issues: list[Issue]):
        self.issues = issues
        super().__init__("\n".join(str(i) for i in issues))


def _issues_from(path: Path, exc: ValidationError) -> list[Issue]:
    out = []
    for e in exc.errors():
        loc = ".".join(str(p) for p in e["loc"])
        msg = e["msg"].removeprefix("Value error, ")
        out.append(error(f"{path.name}:{loc}" if loc else path.name, msg))
    return out


def read_json(path: str | Path) -> dict:
    path = Path(path)
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        raise LoadError([error(path.name, f"not valid JSON: {exc}")]) from None
    except OSError as exc:
        raise LoadError([error(str(path), f"cannot read file: {exc.strerror}")]) from None
    if not isinstance(data, dict):
        raise LoadError([error(path.name, "top level must be a JSON object")])
    return data


def load(path: str | Path, model: type[BaseModel] | None = None) -> BaseModel:
    """Load a file; the model comes from its `kind` unless given."""
    path = Path(path)
    data = read_json(path)
    if model is None:
        kind = data.get("kind")
        model = KINDS.get(kind) if isinstance(kind, str) else None
        if model is None:
            raise LoadError([error(path.name, f"unknown or missing kind {kind!r}; expected one of {', '.join(KINDS)}")])
    try:
        return model.model_validate(data)
    except ValidationError as exc:
        raise LoadError(_issues_from(path, exc)) from None


def load_configs(directory: str | Path) -> Configs:
    """Load whichever of the four config files exist in a directory."""
    directory = Path(directory)
    cfg, problems = Configs(), []
    for attr, (name, model) in CONFIG_FILES.items():
        path = directory / name
        if not path.exists():
            continue
        try:
            setattr(cfg, attr, load(path, model))
        except LoadError as exc:
            problems.extend(exc.issues)
    if problems:
        raise LoadError(problems)
    return cfg
