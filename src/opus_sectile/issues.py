from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Literal

Level = Literal["error", "warning"]


@dataclass(frozen=True)
class Issue:
    level: Level
    where: str
    message: str

    def __str__(self) -> str:
        return f"{self.level.upper():7} {self.where}: {self.message}"


def error(where: str, message: str) -> Issue:
    return Issue("error", where, message)


def warning(where: str, message: str) -> Issue:
    return Issue("warning", where, message)


def has_errors(issues: Iterable[Issue]) -> bool:
    return any(i.level == "error" for i in issues)
