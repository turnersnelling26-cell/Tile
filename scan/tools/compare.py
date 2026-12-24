"""Compares scans of the made-up videos with the true rooms.  python scan/tools/compare.py <folder> [name-kind ...]   Writes compare.txt there.
Width: between the side walls at the back. Camera: how far its places are from the true ones, after the two paths are laid on each other. Everything: how much too large or small the whole scan is, by how far the camera went; it tells also where no side wall was found. Tile: read off the walls, sized by the true width."""
import json
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "src"))


def one(job):
    from tilescan.scan import scan
    folder, video = job
    name = video.rsplit("-", 1)[0]
    truth = json.loads((folder / f"{name}.json").read_text())
    walls = {k: next((np.array(s["corners"]) for s in truth["surfaces"] if s["type"] == "wall" and k in s["id"]), None) for k in ("left", "right", "back")}
    width = walls["right"][:, 0].mean() - walls["left"][:, 0].mean()
    start = time.time()
    try:
        r = scan(folder / f"{video}.mp4", truth["tile"].get("wall"))
    except ValueError as e:
        return f"{video:14} {time.time() - start:4.0f} s  {e}"
    a = np.array([p["from"] for p in r["pictures"]])
    looks = truth["looks"]
    b = np.array([[looks[min(len(looks) - 1, round(p["at"] * truth["rate"]))]["from"][c] for c in "xyz"] for p in r["pictures"]])
    x, y = a - a.mean(0), b - b.mean(0)
    u, s, v = np.linalg.svd(y.T @ x)
    turn = u @ np.diag([1, 1, np.sign(np.linalg.det(u @ v))]) @ v
    by = s.sum() / (x ** 2).sum()
    off = np.linalg.norm((x @ turn.T) * by - y, axis=1)
    w = r["sizes"]["width"]
    t = truth["tile"].get("wall") or [0, 0]
    return (f"{video:14} {time.time() - start:4.0f} s  width {w['mm']:6.0f} of {width:6.0f} mm ({w['mm'] / width - 1:+6.1%}, says {r['about']:.1%}, sized by {r['sizedBy']}, {w['between']}; everything {1 / by - 1:+.1%} by the camera's path)"
            f"  tile {r['tile']['across']} x {r['tile']['up']} of {t[0]} x {t[1]}  camera {np.median(off):.0f} mm, worst {off.max():.0f}  {len(r['pictures'])} pictures  {' '.join(r['warnings'])}")


if __name__ == "__main__":
    folder = Path(sys.argv[1])
    videos = sys.argv[2:] or sorted(p.stem for p in folder.glob("*.mp4") if not p.stem.endswith("120"))
    with ProcessPoolExecutor(3) as pool:
        lines = []
        for line in pool.map(one, [(folder, v) for v in videos]):
            print(line, flush=True)
            lines.append(line)
    (folder / "compare.txt").write_text("\n".join(lines) + "\n", encoding="utf-8")
