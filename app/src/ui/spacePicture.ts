// The picture on the card of a job: the whole space with its tile, as one sees it on stepping in. Drawn flat by flat without the 3D view, so that a worker can
// make it while the start page stays quick. Every surface is drawn by itself, and at each point of the picture the nearest one is seen.
import { PerspectiveCamera, Vector3 } from 'three';
import { area, poly } from '../core/geometry.ts';
import type { Job, Surface } from '../core/job.ts';
import type { Poly, Ring } from '../core/geometry.ts';
import { layoutSurface, type SurfaceLayout } from '../core/layout.ts';
import { toRoom } from '../core/surface.ts';
import { aim, fromScene, toScene, type Look } from '../view/camera.ts';

export const CARD = { width: 480, height: 320 };
/** Drawn larger, then made smaller, so that edges are smooth. */
const FINE = 2, NEAR = 0.05, TONES = [0, 0.028, -0.026, 0.012], AIR = [198, 200, 203], GROUND = [148, 147, 146];
type XYZ = [number, number, number];

/** What of a ring lies in front of the camera. */
export function inFront(ring: XYZ[]): XYZ[] {
  const out: XYZ[] = [];
  ring.forEach((p, i) => {
    const q = ring[(i + 1) % ring.length], a = -p[2] - NEAR, b = -q[2] - NEAR;
    if (a >= 0) out.push(p);
    if (a * b < 0) { const t = a / (a - b); out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t]); }
  });
  return out;
}
/** How light a face is: floors full, walls a little less by the way they face, undersides dark. The way out of the face is in room terms, z up. */
export const shade = ([x, y, z]: XYZ) => z > 0.5 ? 1 : z < -0.5 ? 0.62 : 0.9 + 0.05 * -y + 0.055 * x;

/** From a little above and from one side, where the most tile is seen; walls between are looked through, as in a doll's house. Everything fits. */
export function lookIn(job: Job): Look {
  const fovDeg = 26, aspect = CARD.width / CARD.height, points = job.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p)));
  const faces = job.surfaces.map(s => { const o = toRoom(s, [0, 0]); return { out: toRoom(s, [0, 0], 1).map((x, i) => x - o[i]) as XYZ, size: area([poly(s.outline)]) * (job.layers.some(l => l.surface === s.id) ? 1 : 0.15) }; });
  const all = faces.reduce((n, x) => n + x.size, 0) || 1, lies = faces.reduce((n, x) => n + (x.out[2] > 0.5 ? x.size : 0), 0) / all, up = (lies ? 14 + 30 * lies : 5) * Math.PI / 180;
  const worth = (deg: number) => { const a = deg * Math.PI / 180, d = [Math.cos(a), Math.sin(a)]; return faces.reduce((n, x) => n + x.size * Math.max(0, x.out[0] * d[0] + x.out[1] * d[1]), 0); };
  // From the front, unless another side shows clearly more.
  let best = 270; for (let deg = 0; deg < 360; deg += 15) if (worth(deg) > worth(best) * 1.02 + all * 1e-6) best = deg;
  const deg = best + (worth(best + 22) > worth(best - 22) * 1.001 ? 22 : -22), a = deg * Math.PI / 180, dir = [Math.cos(a) * Math.cos(up), Math.sin(a) * Math.cos(up), Math.sin(up)];
  const to = [0, 1, 2].map(i => (Math.min(...points.map(p => p[i])) + Math.max(...points.map(p => p[i]))) / 2) as XYZ, camera = new PerspectiveCamera();
  let look: Look = { from: { x: 0, y: 0, z: 0 }, to: { x: 0, y: 0, z: 0 }, fovDeg }, away = 1000;
  const spans = () => { look = { from: { x: to[0] + dir[0] * away, y: to[1] + dir[1] * away, z: to[2] + dir[2] * away }, to: { x: to[0], y: to[1], z: to[2] }, fovDeg }; aim(camera, look, aspect); const q = points.map(p => toScene(p).applyMatrix4(camera.matrixWorldInverse)); if (q.some(p => p.z > -100 / 1000)) return null; const s = q.map(p => p.applyMatrix4(camera.projectionMatrix)); return [Math.min(...s.map(p => p.x)), Math.max(...s.map(p => p.x)), Math.min(...s.map(p => p.y)), Math.max(...s.map(p => p.y))]; };
  for (let i = 0; i < 90; i++) {
    const b = spans(); if (!b) { away *= 1.15; continue; }
    const wide = Math.max(b[1] - b[0], (b[3] - b[2]) * 1.14) / 2, x = (b[0] + b[1]) / 2, y = (b[2] + b[3]) / 2; if (wide <= 0.93 && Math.abs(x) + Math.abs(y) < 0.02) break;
    // The middle of what is seen goes to the middle of the picture.
    const m = fromScene(new Vector3(x, y, 0.5).unproject(camera).sub(camera.position)), k = away / Math.hypot(m.x, m.y, m.z); [m.x, m.y, m.z].forEach((v, j) => { to[j] += v * k + dir[j] * away; }); if (wide > 0.93) away *= Math.min(1.3, wide / 0.93 + 0.01);
  }
  return look;
}

export function drawSpace(job: Job, look: Look = lookIn(job)): OffscreenCanvas | null {
  if (!job.layers.length) return null;
  const W = CARD.width * FINE, H = CARD.height * FINE, camera = new PerspectiveCamera(); aim(camera, look, W / H);
  const f = H / 2 / Math.tan(look.fovDeg * Math.PI / 360), seen = (p: Vector3): XYZ => { const q = p.applyMatrix4(camera.matrixWorldInverse); return [q.x, q.y, q.z]; };
  const near = new Float32Array(W * H).fill(Infinity), image = new ImageData(W, H), out = image.data;
  // What is behind everything: air, and the ground the job stands on.
  const level = Math.min(0, ...job.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p)[2]))), ray = (x: number, y: number): XYZ => [(x - W / 2) / f, (H / 2 - y) / f, -1];
  const plane = (o: XYZ, n: XYZ) => { const k = o[0] * n[0] + o[1] * n[1] + o[2] * n[2]; return (x: number, y: number) => { const r = ray(x, y), d = r[0] * n[0] + r[1] * n[1] + r[2] * n[2]; return d ? k / d : -1; }; };
  const base = seen(toScene([0, 0, level])), up = seen(toScene([0, 0, level + 1000])), ground = plane(base, [up[0] - base[0], up[1] - base[1], up[2] - base[2]]);
  for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) { const t = ground(x + .5, y + .5), k = t > 0 ? 1 / (1 + (t / 9) ** 2) : 0; for (let c = 0; c < 3; c++) out[i * 4 + c] = AIR[c] + (GROUND[c] - AIR[c]) * k; out[i * 4 + 3] = 255; }

  const sheet = new OffscreenCanvas(W, H), c = sheet.getContext('2d', { willReadFrequently: true })!;
  const one = (s: Surface) => {
    const at = (u: number, v: number, away = 0) => seen(toScene(toRoom(s, [u, v], away))), o = at(0, 0), a = at(1000, 0), b = at(0, 1000), n = at(0, 0, 1000).map((x, i) => x - o[i]) as XYZ;
    if (n[0] * o[0] + n[1] * o[1] + n[2] * o[2] >= 0) return; // seen from behind: whatever stands before it shows instead
    const from = o, du = a.map((x, i) => (x - o[i]) / 1000), dv = b.map((x, i) => (x - o[i]) / 1000);
    let x0 = W, y0 = H, x1 = 0, y1 = 0;
    const ring = (r: Ring, grow = false) => {
      const flat = inFront(r.map(([u, v]): XYZ => [from[0] + du[0] * u + dv[0] * v, from[1] + du[1] * u + dv[1] * v, from[2] + du[2] * u + dv[2] * v]));
      flat.forEach((p, i) => { const x = W / 2 - f * p[0] / p[2], y = H / 2 + f * p[1] / p[2]; if (grow) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } if (i) c.lineTo(x, y); else c.moveTo(x, y); });
      if (flat.length) c.closePath();
    };
    const fill = (color: string, polys: Poly[]) => { c.beginPath(); for (const p of polys) { ring(p.outer); p.holes.forEach(h => ring(h)); } c.fillStyle = color; c.fill('evenodd'); };
    c.clearRect(0, 0, W, H); c.beginPath(); ring(s.outline, true); s.openings.forEach(h => ring(h.outline)); c.fillStyle = s.color; c.fill('evenodd');
    [x0, y0] = [Math.max(0, Math.floor(x0) - 1), Math.max(0, Math.floor(y0) - 1)]; [x1, y1] = [Math.min(W, Math.ceil(x1) + 1), Math.min(H, Math.ceil(y1) + 1)];
    if (x1 <= x0 || y1 <= y0) return;
    let laid: SurfaceLayout | null = null;
    if (job.layers.some(l => l.surface === s.id)) try { laid = layoutSurface(job, s.id); } catch { /* it shows bare */ }
    for (const l of laid?.layers ?? []) {
      fill(job.materials.find(m => m.id === l.layer.grout)?.color ?? s.color, l.grouted);
      for (const [m, own] of Map.groupBy(l.pieces, p => p.material)) {
        fill(m.color, own.map(p => p.shape));
        // No two tiles of a batch are quite alike, and flat color looks printed.
        TONES.forEach((tone, t) => { const some = own.filter((_, i) => (i * 7 + (i >> 2)) % 4 === t); if (tone && some.length) fill(tone > 0 ? `rgb(255 255 255 / ${tone})` : `rgb(0 0 0 / ${-tone})`, some.map(p => p.shape)); });
      }
    }
    const w = x1 - x0, px = c.getImageData(x0, y0, w, y1 - y0).data, depth = plane(o, n), q = toRoom(s, [0, 0]), light = shade(toRoom(s, [0, 0], 1).map((x, i) => x - q[i]) as XYZ);
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const j = ((y - y0) * w + x - x0) * 4; if (px[j + 3] < 128) continue;
      const i = y * W + x, t = depth(x + .5, y + .5); if (t <= 0 || t >= near[i]) continue;
      near[i] = t; const k = light * (1 - Math.min(0.12, t * 0.012)); for (let e = 0; e < 3; e++) out[i * 4 + e] = px[j + e] * k;
    }
  };
  job.surfaces.forEach(one);
  c.putImageData(image, 0, 0);
  const card = new OffscreenCanvas(CARD.width, CARD.height), d = card.getContext('2d')!; d.imageSmoothingQuality = 'high'; d.drawImage(sheet, 0, 0, CARD.width, CARD.height);
  return card;
}
