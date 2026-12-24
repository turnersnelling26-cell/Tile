import numpy as np
import pytest

from tilescan import mesh

W, D, H = 1.52, 0.91, 2.4  # m


def box(up):
    """The inside of a box in triangles, with 8 mm of noise as a depth sensor has, turned by 20 degrees, y or z up."""
    rng = np.random.default_rng(5)
    v, f = [], []
    n = 14
    for a, b, c in (([0, 0, 0], [W, 0, 0], [0, 0, H]), ([0, -D, 0], [0, D, 0], [0, 0, H]), ([W, 0, 0], [0, -D, 0], [0, 0, H]), ([0, 0, 0], [W, 0, 0], [0, -D, 0]), ([0, 0, H], [W, 0, 0], [0, -D, 0])):
        a, b, c = map(np.array, (a, b, c))
        k = len(v)
        for i in range(n + 1):
            for j in range(n + 1):
                v.append(a + b * i / n + c * j / n)
        f += [t for i in range(n) for j in range(n) for p in [k + i * (n + 1) + j] for t in ((p, p + 1, p + n + 1), (p + 1, p + n + 2, p + n + 1))]
    v = np.array(v) + rng.normal(0, 0.008, (len(v), 3))
    s, c = np.sin(np.radians(20)), np.cos(np.radians(20))
    v = v @ np.array([[c, s, 0], [-s, c, 0], [0, 0, 1]])
    return (v if up == "z" else np.stack([v[:, 0], v[:, 2], -v[:, 1]], 1)), np.array(f)


def check(r):
    # The room has no front wall, and a scan file does not say which way anybody faced.
    assert set(r["walls"]) == {"back", "left", "right", "floor", "ceiling"}
    assert abs(r["sizes"]["width"]["mm"] - 1520) < 10
    assert abs(r["sizes"]["height"]["mm"] - 2400) < 10
    assert abs(r["sizes"]["depth"]["mm"] - 910) < 25 and r["sizes"]["depth"]["between"] == "seen to here"


@pytest.mark.parametrize("up", ["y", "z"])
def test_obj(tmp_path, up):
    v, f = box(up)
    (tmp_path / "a.obj").write_text("".join("v %.5f %.5f %.5f\n" % tuple(p) for p in v) + "".join("f %d/1/1 %d/1/1 %d/1/1\n" % tuple(t + 1) for t in f))
    check(mesh.scan(tmp_path / "a.obj"))


def test_ply_binary_and_in_centimetres(tmp_path):
    v, f = box("z")
    head = f"ply\nformat binary_little_endian 1.0\nelement vertex {len(v)}\nproperty float x\nproperty float y\nproperty float z\nproperty uchar red\nelement face {len(f)}\nproperty list uchar int vertex_indices\nend_header\n"
    p = np.zeros(len(v), [("x", "<f4"), ("y", "<f4"), ("z", "<f4"), ("r", "u1")])
    p["x"], p["y"], p["z"] = (v * 100).T
    q = np.zeros(len(f), [("n", "u1"), ("i", "<i4", 3)])
    q["n"], q["i"] = 3, f
    (tmp_path / "a.ply").write_bytes(head.encode() + p.tobytes() + q.tobytes())
    check(mesh.scan(tmp_path / "a.ply", "cm"))
    assert mesh.scan(tmp_path / "a.ply")["mm"] == 10  # and guesses the unit from the height


def test_ply_text(tmp_path):
    v, f = box("z")
    (tmp_path / "a.ply").write_text(f"ply\nformat ascii 1.0\nelement vertex {len(v)}\nproperty float x\nproperty float y\nproperty float z\nelement face {len(f)}\nproperty list uchar int vertex_indices\nend_header\n"
                                    + "".join("%.5f %.5f %.5f\n" % tuple(p) for p in v) + "".join("3 %d %d %d\n" % tuple(t) for t in f))
    check(mesh.scan(tmp_path / "a.ply"))


def test_others_are_refused(tmp_path):
    with pytest.raises(ValueError, match="OBJ or PLY"):
        mesh.scan(tmp_path / "a.usdz")


def test_a_room_open_at_the_front_is_not_laid_on_its_back(tmp_path):
    """Its back wall is larger than its floor, and both lie at the end of the room."""
    w, d, h = 2.4, 1.7, 2.3
    for name, turn in (("y", lambda x, y, z: (x, z, y)), ("z", lambda x, y, z: (x, -y, z))):
        v = [turn(*p) for p in ((0, 0, 0), (w, 0, 0), (w, d, 0), (0, d, 0), (0, 0, h), (w, 0, h), (w, d, h), (0, d, h))]
        f = [(1, 2, 3, 4), (1, 2, 6, 5), (1, 4, 8, 5), (2, 3, 7, 6)]
        (tmp_path / f"{name}.obj").write_text("\n".join([f"v {a} {b} {c}" for a, b, c in v] + ["f " + " ".join(map(str, q)) for q in f]))
        s = mesh.scan(tmp_path / f"{name}.obj")["sizes"]
        assert abs(s["width"]["mm"] - 2400) < 25 and abs(s["depth"]["mm"] - 1700) < 25 and abs(s["height"]["mm"] - 2300) < 25, name
