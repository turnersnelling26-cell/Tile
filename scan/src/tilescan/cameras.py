"""Where the camera was for each picture, and where the points it followed are in the room. The work is done by COLMAP (BSD license) on the processor."""
import tempfile
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np
import pycolmap

from .track import Tracks

REACH = 12  # pictures: how far apart two may be and still be compared, through the points both see
LEAST = 25
LONGEST = 150  # s: a video that can be used is done long before; one of bare walls would go on for many minutes
ANGLE = 4  # degrees between the lines of sight to a point: with less, its distance is a guess
SEED = 1


@dataclass
class Views:
    points: np.ndarray  # n x 3
    seen: np.ndarray  # how many pictures see each
    camera: tuple  # width, height in px, and (focal length, middle x, middle y, bend of the lens), the same for all pictures
    turns: np.ndarray  # k x 3 x 3, room to camera
    moves: np.ndarray  # k x 3
    which: list  # k indexes into Tracks.pictures
    error: float  # px
    looks: tuple = ()  # every sighting: picture, point, place in px (n x 2)

    @property
    def places(self):
        return -np.einsum("kji,kj->ki", self.turns, self.moves)


def _spread(p, eye):
    """The largest angle between any two lines of sight to a point. They come in no fixed order, so none of them may be taken as the first."""
    ways = np.array([eye[e.image_id] for e in p.track.elements if e.image_id in eye]) - p.xyz
    ways /= np.linalg.norm(ways, axis=1, keepdims=True)
    return np.degrees(np.arccos(np.clip(ways @ ways.T, -1, 1).min()))


def solve(t: Tracks, tell=lambda part: None) -> Views:
    pycolmap.logging.minloglevel = 2
    pycolmap.set_random_seed(SEED)
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:
        tmp = Path(tmp)
        (tmp / "img").mkdir()
        for i, img in enumerate(t.pictures):
            cv2.imwrite(str(tmp / "img" / f"{i:05d}.jpg"), img)
        options = pycolmap.ImageReaderOptions()
        options.camera_model = "SIMPLE_RADIAL"
        with pycolmap.Database.open(tmp / "db"):
            pass  # makes the empty file
        pycolmap.import_images(tmp / "db", tmp / "img", pycolmap.CameraMode.SINGLE, options=options)
        pairs = []
        with pycolmap.Database.open(tmp / "db") as db:
            number = {int(im.name[:5]): im.image_id for im in db.read_all_images()}
            for i, (_, pts) in enumerate(t.seen):
                db.write_keypoints(number[i], (pts + 0.5).astype(np.float32))  # COLMAP counts from the corner of the first pixel
            for i in range(len(t.seen)):
                for j in range(i + 1, min(len(t.seen), i + 1 + REACH)):
                    _, a, b = np.intersect1d(t.seen[i][0], t.seen[j][0], return_indices=True)
                    if len(a) >= LEAST:
                        db.write_matches(number[i], number[j], np.stack([a, b], 1).astype(np.uint32))
                        pairs.append(f"{i:05d}.jpg {j:05d}.jpg")
        (tmp / "pairs.txt").write_text("\n".join(pairs))
        check = pycolmap.TwoViewGeometryOptions()
        check.ransac.random_seed = SEED
        pycolmap.verify_matches(tmp / "db", tmp / "pairs.txt", check)
        (tmp / "out").mkdir()
        how = pycolmap.IncrementalPipelineOptions()
        how.extract_colors = False
        how.multiple_models = True
        # The same video has to give the same room every time, so nothing is left to chance here. What is left is the order in which threads finish.
        how.random_seed = how.mapper.random_seed = how.triangulation.random_seed = SEED
        how.max_runtime_seconds = LONGEST
        placed = [0]

        def step():
            placed[0] += 1
            tell(min(1, placed[0] / len(t.pictures)))

        found = pycolmap.incremental_mapping(tmp / "db", tmp / "img", tmp / "out", options=how, next_image_callback=step)
        if not found:
            raise ValueError("No way through the video was found: too little to see on the walls, or the camera only turned without moving.")
        best = max(found.values(), key=lambda r: r.num_reg_images())
        images = sorted((im for im in best.images.values() if im.has_pose), key=lambda im: im.name)
        eye = {im.image_id: im.projection_center() for im in images}
        points = [p for _, p in sorted(best.points3D.items()) if p.error < 1.5 and p.track.length() >= 4 and _spread(p, eye) > ANGLE]
        lens = next(iter(best.cameras.values()))
        pose = [im.cam_from_world() for im in images]
        row = {im.image_id: i for i, im in enumerate(images)}
        spots = {im.image_id: np.array([q.xy for q in im.points2D]) for im in images}
        looks = [(row[e.image_id], i, spots[e.image_id][e.point2D_idx]) for i, p in enumerate(points) for e in p.track.elements]
        return Views(np.array([p.xyz for p in points]), np.array([p.track.length() for p in points]), (lens.width, lens.height, tuple(lens.params)),
                     np.array([p.rotation.matrix() for p in pose]), np.array([p.translation for p in pose]), [int(im.name[:5]) for im in images], best.compute_mean_reprojection_error(),
                     (np.array([o[0] for o in looks]), np.array([o[1] for o in looks]), np.array([o[2] for o in looks])) if looks else ())
