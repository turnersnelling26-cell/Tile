// Soft shade on the floor under what stands on it, for the live view, whose lamps cast no shadow: without it a tub or a toilet seems to float. A flat sheet of a few hundred
// triangles for each, laid once when the room is built, so turning the view costs nothing. Pictures follow the light itself and do not need it.
import { BufferAttribute, BufferGeometry, DataTexture, LinearFilter, Mesh, MeshBasicMaterial, type Object3D, RGBAFormat, type Scene, Vector3 } from 'three';
import type { Job, Thing } from '../core/job.ts';
import type { Point, Ring } from '../core/geometry.ts';
import { contains, type SurfaceLayout } from '../core/layout.ts';
import { onSurface } from '../core/things.ts';
import { fromScene, toScene } from './camera.ts';
import { intoRoom, type Shell } from './shell.ts';

/** How dark it is right under the edge, and further out from the whole of the body (0 to 1). */
const CLOSE = 0.55, WIDE = 0.34;
/** Lifted off the tile by this much (metres). */
const LIFT = 0.0015;
/** These stand on legs, so light gets in under them, or are only a pane. */
const LEGS = new Set<Thing['kind']>(['bench', 'patio-table', 'bar-stool']), NONE = new Set<Thing['kind']>(['glass', 'glass-door', 'glass-slider', 'door']);

/** The outline round points, against the clock. */
export function hull(points: Point[]): Ring {
  // To 2 mm, which leaves few of the many points of a rounded corner.
  const all = [...new Map(points.map(p => [`${Math.round(p[0] * 500)},${Math.round(p[1] * 500)}`, p])).values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (list: Point[]) => { const out: Point[] = []; for (const p of list) { while (out.length > 1) { const [a, b] = [out.at(-2)!, out.at(-1)!]; if ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) > 1e-9) break; out.pop(); } out.push(p); } out.pop(); return out; };
  return all.length < 3 ? all : [...half(all), ...half(all.toReversed())];
}
/** The outline as it is and drawn out by each distance, round its corners, with as many points every time. */
function skirts(r: Ring, far: number[]): Ring[] {
  const out = r.map((p, i) => { const q = r[(i + 1) % r.length]; return Math.atan2(-(q[0] - p[0]), q[1] - p[1]); });
  const rays = r.flatMap((p, i) => { const a = out[(i + r.length - 1) % r.length], turn = ((out[i] - a) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), steps = Math.max(1, Math.ceil(turn / 0.35)); return Array.from({ length: steps + 1 }, (_, k) => ({ p, a: a + turn * k / steps })); });
  return far.map(d => rays.map(({ p, a }): Point => [p[0] + d * Math.cos(a), p[1] + d * Math.sin(a)]));
}

let ramp: DataTexture | null = null;
/** Darkness by its first coordinate. Kept for good: it is one row of 256 points. */
function ramped(): DataTexture {
  if (ramp) return ramp;
  const data = new Uint8Array(256 * 4); for (let i = 0; i < 256; i++) data.set([i, i, i, 255], 4 * i);
  ramp = new DataTexture(data, 256, 1, RGBAFormat); ramp.minFilter = ramp.magFilter = LinearFilter; ramp.needsUpdate = true; return ramp;
}

/** How high the floor is at a point of the room (mm): the face of the tile there, or the floor of the room. Null on a floor that slopes. */
function floorAt(job: Job, layouts: Map<string, SurfaceLayout>, [x, y]: Point, low: number): number | null {
  let level: number | null = 0, best = -Infinity;
  for (const s of job.surfaces) {
    if (s.type !== 'floor' || Math.abs(s.place.z - low) > 60) continue;
    const [u, v] = onSurface(s, [x, y, s.place.z]); if (!contains([s.outline], [u, v])) continue;
    if (s.place.z > best) { best = s.place.z; level = Math.abs(s.place.tiltDeg) > 0.01 ? null : s.place.z + Math.max(0, ...(layouts.get(s.id)?.layers ?? []).map(l => l.layer.bed + l.depth)); }
  }
  return level;
}

/** Lays the shade in the scene, one mesh for each thing, which goes where the thing goes. */
export function layShade(scene: Scene, job: Job, layouts: Map<string, SurfaceLayout>): void {
  const shell = scene.userData.shell as Shell | null, all = new Map<string, Mesh[]>(), kinds = new Map([...job.things, ...scene.userData.stood as Thing[]].map(t => [t.id, t]));
  for (const o of scene.children as Object3D[]) { const id = /^thing:([^/]+)/.exec(o.name)?.[1]; if (id && o instanceof Mesh) all.set(id, [...all.get(id) ?? [], o]); }
  // It ends at the walls of the room, which may be left out of the view.
  const { to, from } = intoRoom(shell?.turnDeg ?? 0), keep = ([x, z]: Point): Point => {
    if (!shell) return [x, z]; const { x: mx, y: my } = fromScene(new Vector3(x, 0, z)), [p, q] = to([mx, my]), b = shell.box, [a, c] = from([Math.min(Math.max(p, b.p0), b.p1), Math.min(Math.max(q, b.q0), b.q1)]), v = toScene([a, c, 0]); return [v.x, v.z];
  };
  for (const [id, meshes] of all) {
    const t = kinds.get(id); if (!t || NONE.has(t.kind) || t.at.z > 60) continue;
    const at: Vector3[] = []; let low = Infinity, high = -Infinity;
    for (const m of meshes) { const p = m.geometry.getAttribute('position'); for (let i = 0; i < p.count; i++) { const v = new Vector3().fromBufferAttribute(p as BufferAttribute, i).applyMatrix4(m.matrix); low = Math.min(low, v.y); high = Math.max(high, v.y); if (v.y < 0.45) at.push(v); } }
    if (!at.length) continue;
    const c = at.reduce((s, v) => s.add(v), new Vector3()).divideScalar(at.length), mid = fromScene(c), level = floorAt(job, layouts, [mid.x, mid.y], low * 1000); if (level === null) continue;
    const y = level / 1000; if (low > y + 0.03) continue; // it hangs, or stands on something
    const tall = high - y, legs = LEGS.has(t.kind), foot = hull(at.filter(v => v.y < Math.max(low, y) + 0.03).map(v => [v.x, v.z])), body = hull(at.filter(v => v.y < y + 0.35).map(v => [v.x, v.z]));
    const position: number[] = [], uv: number[] = [], index: number[] = [];
    const sheet = (r: Ring, dark: number, reach: number, up: number) => {
      if (r.length < 3) return;
      const N = 7, far = Array.from({ length: N }, (_, i) => reach * (i / (N - 1)) ** 1.4), rings = skirts(r, far), n = rings[0].length, first = position.length / 3;
      rings.forEach((ring, k) => { for (const p of ring) { const [x, z] = keep(p); position.push(x, y + up, z); uv.push(dark * (1 - far[k] / reach) ** 2.2, 0.5); } });
      const middle = r.reduce(([a, b], p): Point => [a + p[0] / r.length, b + p[1] / r.length], [0, 0] as Point); position.push(middle[0], y + up, middle[1]); uv.push(dark, 0.5);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; index.push(first + n * N, first + j, first + i); for (let k = 1; k < N; k++) { const [a, b, c, d] = [first + (k - 1) * n + i, first + (k - 1) * n + j, first + k * n + j, first + k * n + i]; index.push(a, b, c, a, c, d); } }
    };
    sheet(body, legs ? WIDE * 0.6 : WIDE * Math.min(1, tall / 0.15), Math.min(0.26, Math.max(0.02, tall * 0.4)), LIFT);
    if (!legs) sheet(foot, CLOSE * Math.min(1, 0.4 + tall), Math.min(0.055, Math.max(0.012, tall * 0.2)), LIFT * 2);
    if (!index.length) continue;
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(position), 3)); g.setAttribute('normal', new BufferAttribute(new Float32Array(position.map((_, i) => i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(index);
    const mesh = new Mesh(g, new MeshBasicMaterial({ color: '#0a0806', alphaMap: ramped(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2, side: 2 }));
    mesh.name = `thing:${id}/shade`; mesh.matrixAutoUpdate = false; mesh.renderOrder = -1; mesh.raycast = () => {}; // before glass, and never in the way of a click
    scene.add(mesh); mesh.updateMatrixWorld(true);
  }
}
