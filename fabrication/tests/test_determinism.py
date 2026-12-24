"""Same input → byte-identical output, across processes and hash seeds."""

import os
import random
import subprocess
import sys

from opus_sectile import canonical
from opus_sectile.determinism import derive_seed, id_sort_key, stage_rng
from opus_sectile.models import PieceFile

from .conftest import EXAMPLES, read


def run_normalize(src, out, hashseed):
    env = dict(os.environ, PYTHONHASHSEED=str(hashseed))
    result = subprocess.run(
        [sys.executable, "-m", "opus_sectile", "normalize", str(src), "-o", str(out)],
        env=env,
        capture_output=True,
        text=True,
    )
    assert result.returncode == 0, result.stdout + result.stderr
    return out.read_bytes()


def test_normalize_is_byte_identical_across_runs(tmp_path):
    a = run_normalize(EXAMPLES / "pieces.json", tmp_path / "a.json", 1)
    b = run_normalize(EXAMPLES / "pieces.json", tmp_path / "b.json", 2)
    assert a == b
    assert b"\r\n" not in a


def test_canonical_form_ignores_input_order(pieces_data, tmp_path):
    shuffled = dict(pieces_data)
    rnd = random.Random(7)
    items = list(shuffled["vertices"].items())
    rnd.shuffle(items)
    shuffled["vertices"] = dict(items)
    shuffled["edges"] = rnd.sample(shuffled["edges"], len(shuffled["edges"]))
    shuffled["pieces"] = list(reversed(shuffled["pieces"]))
    a = canonical.dumps(PieceFile.model_validate(pieces_data).canonical())
    b = canonical.dumps(PieceFile.model_validate(shuffled).canonical())
    assert a == b


def test_example_piece_file_is_already_canonical():
    pf = PieceFile.model_validate(read(EXAMPLES / "pieces.json")).canonical()
    assert canonical.dumps(pf) == (EXAMPLES / "pieces.json").read_text(encoding="utf-8")


def test_float_formatting():
    assert canonical.dumps({"a": [0.1 + 0.2, -0.0, 1e-7, 2.0]}) == '{\n  "a": [0.3, 0.0, 0.0, 2.0]\n}\n'


def test_stage_rng_is_stable():
    assert derive_seed(418207, "nesting") == derive_seed(418207, "nesting")
    assert derive_seed(418207, "nesting") != derive_seed(418207, "smoothing")
    assert derive_seed(418207, "nesting") != derive_seed(418208, "nesting")
    a = stage_rng(418207, "nesting").random(5)
    b = stage_rng(418207, "nesting").random(5)
    assert (a == b).all()
    # Pinned value: changes only if the derivation itself changes.
    assert derive_seed(1, "x") == int.from_bytes(__import__("hashlib").sha256(b"1:x").digest()[:8], "big")


def test_id_sort_is_natural():
    ids = ["P-1000", "P-017-S2", "P-999", "P-017", "P-017-S1", "P-002"]
    assert sorted(ids, key=id_sort_key) == ["P-002", "P-017", "P-017-S1", "P-017-S2", "P-999", "P-1000"]
