"""Seeded randomness and ordering helpers.

Any stage that needs randomness (smoothing, nesting, tie-breaking) takes its
generator from `stage_rng(project.seed, "<stage name>")`. The seed is derived
with SHA-256, never Python's `hash()`, which changes between runs.
"""

from __future__ import annotations

import hashlib
import re
from pathlib import Path

import numpy as np


def derive_seed(seed: int, stage: str) -> int:
    digest = hashlib.sha256(f"{seed}:{stage}".encode("utf-8")).digest()
    return int.from_bytes(digest[:8], "big")


def stage_rng(seed: int, stage: str) -> np.random.Generator:
    return np.random.default_rng(derive_seed(seed, stage))


_ID_RE = re.compile(r"^(.*?)(\d+)((?:-S\d+)?)$")


def id_sort_key(identifier: str) -> tuple:
    """Natural sort for IDs like P-017, P-1000, P-017-S2, E-0042."""
    m = _ID_RE.match(identifier)
    if not m:
        return (identifier, 0, 0)
    prefix, number, spare = m.groups()
    return (prefix, int(number), int(spare[2:]) if spare else 0)


def file_digest(path: str | Path) -> str:
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()
