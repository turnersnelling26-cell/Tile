"""Canonical JSON output.

Every file the tool writes goes through `dumps`, so the same data always gives
the same bytes: floats rounded to a fixed number of decimals, -0.0 folded to
0.0, LF line endings, UTF-8, and a stable layout (lists of plain values on one
line, everything else indented by two spaces).
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

from pydantic import BaseModel

FLOAT_DECIMALS = 4  # 0.1 µm at mm units: far below any fabrication tolerance


def to_plain(obj: Any) -> Any:
    """Turn a pydantic model (or plain data) into JSON-ready data."""
    if isinstance(obj, BaseModel):
        return obj.model_dump(mode="json", by_alias=True)
    return obj


def _scalar(value: Any, ndigits: int) -> str:
    if isinstance(value, float):
        if not math.isfinite(value):
            raise ValueError(f"cannot write non-finite number {value!r}")
        rounded = round(value, ndigits)
        if rounded == 0:
            rounded = 0.0
        return json.dumps(rounded)
    return json.dumps(value, ensure_ascii=False)


def _encode(value: Any, level: int, ndigits: int) -> str:
    pad = "  " * level
    if isinstance(value, dict):
        if not value:
            return "{}"
        items = [
            f"{pad}  {json.dumps(str(k), ensure_ascii=False)}: {_encode(v, level + 1, ndigits)}"
            for k, v in value.items()
        ]
        return "{\n" + ",\n".join(items) + "\n" + pad + "}"
    if isinstance(value, (list, tuple)):
        if not value:
            return "[]"
        if all(not isinstance(x, (dict, list, tuple)) for x in value):
            return "[" + ", ".join(_scalar(x, ndigits) for x in value) + "]"
        items = [pad + "  " + _encode(x, level + 1, ndigits) for x in value]
        return "[\n" + ",\n".join(items) + "\n" + pad + "]"
    return _scalar(value, ndigits)


def dumps(obj: Any, ndigits: int = FLOAT_DECIMALS) -> str:
    return _encode(to_plain(obj), 0, ndigits) + "\n"


def write(path: str | Path, obj: Any, ndigits: int = FLOAT_DECIMALS) -> None:
    Path(path).write_bytes(dumps(obj, ndigits).encode("utf-8"))
