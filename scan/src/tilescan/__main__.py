"""python -m tilescan room.mp4 --tile 155.4x79.2 --out room.json --pictures folder"""
import argparse
import sys

from . import mesh
from .scan import save, scan


def main():
    a = argparse.ArgumentParser(prog="tilescan", description="Finds walls, floor and corners in a video of a room, or in a room scan (OBJ, PLY).")
    a.add_argument("file")
    a.add_argument("--tile", help="width x height in mm of a wall tile with one joint, such as 155.4x79.2")
    a.add_argument("--width", type=float, help="mm between the left and right wall, if it was measured")
    a.add_argument("--unit", choices=list(mesh.UNITS), help="unit of a room scan, if you know it")
    a.add_argument("--out", help="where to write the result (JSON)")
    a.add_argument("--pictures", help="folder for a straight-on picture of each wall, and the room drawn over six pictures of the video")
    o = a.parse_args()
    try:
        r = mesh.scan(o.file, o.unit) if o.file.lower().endswith((".obj", ".ply")) else scan(o.file, tuple(float(v) for v in o.tile.lower().split("x")) if o.tile else None, ("width", o.width) if o.width else None, o.pictures)
    except ValueError as e:
        print(e, file=sys.stderr)
        return 1
    if o.out:
        save(r, o.out)
    for k, v in r["sizes"].items():
        print(f"{k:7} {v['mm']:7.0f} mm, {v['between']}")
    print(f"sized by {r['sizedBy']}, about {r['about']:.0%} off at most as far as the video shows")
    for w in r["warnings"]:
        print("!", w)
    return 0


if __name__ == "__main__":
    sys.exit(main())
