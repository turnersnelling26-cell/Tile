// Fittings that hang on a wall stand on the face of its tile. When that tile gets thicker or thinner, or is laid after the fittings were chosen, they go along: otherwise the plate of a valve sinks into the tile.
import { bounds } from './geometry.ts';
import type { Job, Surface, Thing } from './job.ts';
import { toRoom } from './surface.ts';
import { faceOf, HANGS, onSurface } from './things.ts';
import { tidy } from './units.ts';

/** mm: a fitting this near the face it stood on is taken to hang there; one that was moved off it by hand stays where it was put. */
const NEAR = 0.6;
/** What is drawn against the bare wall, whatever is on it (`newThing` in things.ts). */
const BARE = new Set<Thing['kind']>(['wall-cabinets', 'hood', 'mantel']);

/** The job after a change of tile, with what hung on the old face hung on the new one. Things that were moved, added or turned in the same change stay as they are. */
export function onNewFace(was: Job, now: Job): Job {
  if (was.layers === now.layers && was.materials === now.materials || was.openChoice !== now.openChoice || !now.things.length) return now;
  const moved = new Map<Surface, { from: number; by: number }>();
  for (const s of now.surfaces) { if (Math.abs(s.place.tiltDeg - 90) > 5) continue; const old = was.surfaces.find(x => x.id === s.id); if (!old || JSON.stringify(old.place) !== JSON.stringify(s.place)) continue; const from = faceOf(was, old), to = faceOf(now, s); if (to > 0 && Math.abs(to - from) > 0.05) moved.set(s, { from, by: to - from }); }
  if (!moved.size) return now;
  let changed = false; const things = now.things.map(t => {
    if (!HANGS.has(t.kind) || BARE.has(t.kind)) return t; const old = was.things.find(x => x.id === t.id); if (!old || JSON.stringify([old.at, old.turnDeg, old.size]) !== JSON.stringify([t.at, t.turnDeg, t.size])) return t;
    const c = Math.cos(t.turnDeg * Math.PI / 180), n = Math.sin(t.turnDeg * Math.PI / 180), mid = [t.at.x + c * t.size[0] / 2, t.at.y + n * t.size[0] / 2, t.at.z + t.size[2] / 2] as [number, number, number];
    for (const [s, { from, by }] of moved) {
      if (Math.abs(((s.place.turnDeg - t.turnDeg) % 360 + 540) % 360 - 180) > 1) continue;
      const o = toRoom(s, [0, 0]), f = toRoom(s, [0, 0], 1), out = [f[0] - o[0], f[1] - o[1]], off = (mid[0] - o[0]) * out[0] + (mid[1] - o[1]) * out[1], [u, v] = onSurface(s, mid), b = bounds([s.outline]);
      if (Math.abs(off - from) > NEAR || u < b.x0 || u > b.x1 || v < b.y0 || v > b.y1) continue;
      changed = true; return { ...t, at: { x: tidy(t.at.x + out[0] * by), y: tidy(t.at.y + out[1] * by), z: t.at.z } };
    }
    return t;
  });
  return changed ? { ...now, things } : now;
}
