// Compares a picture of the 3D scene with the drawing: every joint and the tile beside it must be where the layout says.
import type { Page } from 'playwright-core';
import { PerspectiveCamera } from 'three';
import type { Job } from '../src/core/job.ts';
import { rotate, signedArea, type Point, type Poly } from '../src/core/geometry.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { findSurface, toRoom } from '../src/core/surface.ts';
import { aim, photograph, toScene, type Look } from '../src/view/camera.ts';

const inside = (p: Point, { outer, holes }: Poly) => [outer, ...holes].reduce((yes, r) => {
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    if ((r[i][1] > p[1]) !== (r[j][1] > p[1]) && p[0] < (r[j][0] - r[i][0]) * (p[1] - r[i][1]) / (r[j][1] - r[i][1]) + r[i][0]) yes = !yes;
  }
  return yes;
}, false);

/** Pixel positions of joint middles and of the tile 10 mm in from each, for one layer. `shift` moves both, to prove the check can fail. */
export function samplePoints(job: Job, layerId: string, look: Look, width: number, height: number, shift: Point = [0, 0], /** In a realistic picture, whose upright lines are upright. */ picture = false): [Point, Point][] {
  const layer = job.layers.find(l => l.id === layerId)!, s = findSurface(job, layer.surface);
  const { pieces, grouted, depth } = layoutSurface(job, s.id).layers.find(l => l.layer.id === layerId)!;
  const camera = new PerspectiveCamera();
  (picture ? photograph : aim)(camera, look, width / height);
  const pixel = (p: Point, out: number): Point => {
    const v = toScene(toRoom(s, [p[0] + shift[0], p[1] + shift[1]], out)).project(camera);
    return [(v.x + 1) / 2 * width, (1 - v.y) / 2 * height];
  };
  const result: [Point, Point][] = [];
  for (const { whole } of pieces) whole.forEach((p, i) => {
    const q = whole[(i + 1) % whole.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]), turn = signedArea(whole) > 0 ? -90 : 90;
    const [nx, ny] = rotate([(q[0] - p[0]) / len, (q[1] - p[1]) / len], turn);
    // A third of the way along, away from where the joints of the next row meet.
    const along: Point = [p[0] + (q[0] - p[0]) * 0.31, p[1] + (q[1] - p[1]) * 0.31];
    const joint: Point = [along[0] + nx * layer.joint / 2, along[1] + ny * layer.joint / 2], tile: Point = [along[0] - nx * 10, along[1] - ny * 10];
    if (!grouted.some(g => inside(joint, g)) || pieces.some(k => inside(joint, k.shape)) || !pieces.some(k => inside(tile, k.shape))) return;
    const pair: [Point, Point] = [pixel(joint, depth - layer.groutRecess), pixel(tile, depth)];
    if (pair.flat().every(Number.isFinite) && pair.every(([x, y]) => x > 2 && y > 2 && x < width - 2 && y < height - 2)) result.push(pair);
  });
  return result;
}

/** Brightness, 0 to 255, at each point of a PNG. Decoded by the browser, which every test here has open anyway. */
export const brightness = (page: Page, png: Buffer, points: Point[]): Promise<number[]> => page.evaluate(async ({ data, points }) => {
  const image = await createImageBitmap(await (await fetch('data:image/png;base64,' + data)).blob());
  const c = new OffscreenCanvas(image.width, image.height).getContext('2d')!;
  c.drawImage(image, 0, 0);
  const { data: d } = c.getImageData(0, 0, image.width, image.height);
  return points.map(([x, y]) => { const i = (Math.floor(y) * image.width + Math.floor(x)) * 4; return 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; });
}, { data: png.toString('base64'), points });

/** Share of joints that are darker (or lighter) than the tile beside them, as their colors say they must be. */
export async function agreement(page: Page, png: Buffer, pairs: [Point, Point][], jointIs: 'darker' | 'lighter'): Promise<number> {
  const b = await brightness(page, png, pairs.flat());
  return pairs.filter((_, i) => (jointIs === 'darker' ? b[2 * i + 1] - b[2 * i] : b[2 * i] - b[2 * i + 1]) > 12).length / pairs.length;
}
