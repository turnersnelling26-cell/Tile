// Films a made-up room as somebody would with a phone, so that a scan can be compared with sizes that are known. No sound, no person: a camera carried through our own 3D scene.
// node tools/film.ts <folder> [alcove,tub,open,plain] : writes <name>-120.mp4 (120 pictures a second, sharp) and <name>.json (the true room, to the face of the tile). A third word, `sizes`, writes only the second file. `scan/tools/make_video.py` makes a phone's video of it.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { createServer } from 'vite';
import { newLighting, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { buildSpace } from '../src/core/spaces.ts';
import { newField, newJob, newMaterial } from '../src/core/starter.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { toRoom } from '../src/core/surface.ts';
import { newThing } from '../src/core/things.ts';
import { inches as n } from '../src/core/units.ts';
import type { Look } from '../src/view/camera.ts';

const RATE = 120, SIZE = [720, 1280], FOV = 62; // portrait, about the angle of a phone's main camera with its picture steadied
type Spot = [number, number, number];
/** Where the camera is (mm) and what it points at, every few seconds. */
type Film = { job: Job; path: { at: number; from: Spot; to: Spot }[]; tile: Record<string, [number, number]> };

const lit = (job: Job, w: number, d: number, h: number) => { job.lighting = { ...newLighting(), daylight: 350, whiteBalance: 5000, lamps: [{ id: 'a', name: 'Light', at: { x: w / 2, y: -d / 2, z: h + 60 }, size: [400, 400], turnDeg: 0, lumens: 2200, kelvin: 4000 }] }; };
const lay = (job: Job, id: string, more: Partial<FieldLayer>) => job.layers.push({ ...newField(`${id}-tile`, 'Tile', id), ...more });

/** White 3 x 6 in running bond with a niche and a curb: the shower that is torn out most often. Odd sizes, so none is right by chance. */
function alcove(): Film {
  const job = newJob('film-alcove', 'Alcove', 'in'), W = 1531, D = 842, H = 2143;
  job.surfaces = buildShower({ ...newShower('in', 2), width: W, depth: D, height: H, drain: { type: 'point', fromLeft: 700, fromBack: 420, size: 105 }, niches: [{ wall: 'back', across: 560, up: 1120, width: 356, height: 305, depth: 89 }] }).surfaces;
  for (const s of job.surfaces) lay(job, s.id, s.type === 'floor' ? { material: 'white-hex-2', pattern: { type: 'hexagon' }, grout: 'grout-charcoal' } : { grout: 'grout-grey', pattern: { type: 'running-bond', offset: 0.5 }, joint: 3 });
  job.things = [newThing(job, 'shower-head', job.surfaces.find(s => s.id === 'shower-left-wall')!), newThing(job, 'shower-valve', job.surfaces.find(s => s.id === 'shower-left-wall')!)];
  lit(job, W, D, H);
  return { job, tile: { wall: [155.4, 79.2] }, path: [
    { at: 0, from: [1150, -1750, 1500], to: [100, -300, 1500] }, { at: 3, from: [1000, -1500, 1500], to: [0, -350, 700] }, { at: 6, from: [800, -1500, 1450], to: [500, 0, 300] }, { at: 9, from: [650, -1450, 1500], to: [800, 0, 1300] },
    { at: 12, from: [550, -1350, 1450], to: [1000, 0, 2000] }, { at: 15, from: [450, -1450, 1500], to: [1531, -300, 1500] }, { at: 18, from: [500, -1550, 1550], to: [1531, -450, 500] }, { at: 21, from: [900, -1650, 1650], to: [800, -350, 100] }] };
}
/** White 4 1/4 in tile, stacked, over a tub, with a glass panel in front of a part of it (`open` is the same without). */
function tub(glass = true): Film {
  const job = newJob('film-tub', 'Tub', 'in'), W = 1524 + 11, D = 781, H = 1994;
  job.materials.push({ ...newMaterial('tile'), id: 'square', name: 'Square', type: 'tile', size: [108, 108], thickness: 8, color: '#efe9dc', finish: 'gloss', variation: 3 });
  job.surfaces = buildSpace({ name: 'Tub', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { kind: 'tub', width: W, depth: D, rim: 400, height: H, walls: { back: true, left: true, right: true }, past: 0, apron: false, niches: [] } }).surfaces;
  for (const s of job.surfaces) lay(job, s.id, { material: 'square', grout: 'grout-grey', pattern: { type: 'grid' }, joint: 2 });
  const left = job.surfaces.find(s => s.id.includes('left'))!;
  job.things = [{ ...newThing(job, 'tub', job.surfaces[0]), at: { x: 0, y: -D, z: 0 }, size: [W, D, 400] }, newThing(job, 'shower-head', left), newThing(job, 'shower-valve', left), newThing(job, 'tub-spout', left)];
  if (glass) job.things.push({ ...newThing(job, 'glass', job.surfaces[0]), at: { x: W - 700, y: -D, z: 400 }, size: [700, 8, 1450] });
  lit(job, W, D, H + 200);
  return { job, tile: { wall: [110, 110] }, path: [
    { at: 0, from: [1200, -1750, 1500], to: [0, -400, 1600] }, { at: 3, from: [950, -1500, 1500], to: [100, -200, 700] }, { at: 6, from: [750, -1500, 1450], to: [700, 0, 600] }, { at: 9, from: [600, -1450, 1500], to: [900, 0, 1600] },
    { at: 12, from: [450, -1450, 1450], to: [1535, -200, 1600] }, { at: 15, from: [450, -1600, 1500], to: [1535, -400, 700] }, { at: 18, from: [900, -1700, 1550], to: [760, 0, 900] }] };
}
/** Painted walls with nothing on them but a few fixtures, over a tiled floor: the hard case, because there is little to follow. */
function plain(): Film {
  const job = newJob('film-plain', 'Plain', 'in'), W = 2417, D = 1893, H = 2438;
  job.surfaces = buildSpace({ name: 'Bath', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: { kind: 'room', width: W, depth: D, walls: { back: true, left: true, right: true, front: false }, height: H, notch: null, outdoors: false, holes: [{ wall: 'back', type: 'window', across: 1300, up: 1100, width: 700, height: 900, depth: 0 }] } }).surfaces;
  const floor = job.surfaces.find(s => s.type === 'floor')!, back = job.surfaces.find(s => s.id.includes('back'))!, left = job.surfaces.find(s => s.id.includes('left'))!;
  lay(job, floor.id, { material: 'charcoal-matte-12x24', pattern: { type: 'running-bond', offset: 0.333 }, grout: 'grout-grey', joint: 3 });
  job.things = [newThing(job, 'toilet', back), newThing(job, 'mirror', left), newThing(job, 'towel-bar', left)];
  lit(job, W, D, H);
  return { job, tile: { floor: [n(24) + 3, n(12) + 3] }, path: [
    { at: 0, from: [1700, -2300, 1550], to: [0, -900, 1500] }, { at: 4, from: [1400, -2100, 1550], to: [100, -700, 300] }, { at: 8, from: [1100, -2000, 1500], to: [1000, 0, 500] }, { at: 12, from: [900, -2000, 1500], to: [1600, 0, 1500] },
    { at: 16, from: [800, -2100, 1500], to: [2417, -800, 1300] }, { at: 20, from: [1000, -2300, 1600], to: [2200, -700, 100] }] };
}

/** Smooth between the spots, with the small sway and tremble of a hand. Always the same. */
function lookAt({ path }: Film, t: number): Look {
  const i = Math.max(0, Math.min(path.length - 2, path.findIndex(p => p.at > t) - 1)), at = (k: number) => path[Math.max(0, Math.min(path.length - 1, k))], u = Math.min(1, (t - path[i].at) / (path[i + 1].at - path[i].at));
  const mid = (key: 'from' | 'to') => [0, 1, 2].map(a => { const [p, q, r, s] = [i - 1, i, i + 1, i + 2].map(k => at(k)[key][a]); return q + u * (r - p + u * (2 * p - 5 * q + 4 * r - s + u * (3 * (q - r) + s - p))) / 2; });
  const sway = (k: number, size: number) => size * (Math.sin(t * 2 * Math.PI * 0.9 + k * 1.7) + 0.5 * Math.sin(t * 2 * Math.PI * 2.3 + k * 2.9) + 0.25 * Math.sin(t * 2 * Math.PI * 6.1 + k * 4.1));
  const [x, y, z] = mid('from'), [a, b, c] = mid('to');
  return { from: { x: x + sway(1, 6), y: y + sway(2, 6), z: z + sway(3, 9) }, to: { x: a + sway(4, 9), y: b + sway(5, 9), z: c + sway(6, 9) }, fovDeg: FOV };
}

const [folder, names = 'alcove,tub,plain', only] = process.argv.slice(2);
if (!folder) { console.error('Say where to: node tools/film.ts <folder>'); process.exit(1); }
await mkdir(folder, { recursive: true });
const root = fileURLToPath(new URL('..', import.meta.url)), cacheDir = join(root, 'node_modules', '.app-tests', `film-${process.pid}`);
const server = await createServer({ root, logLevel: 'error', cacheDir, server: { port: 0, host: '127.0.0.1' } });
await server.listen();
const browser = await chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' }));
try {
  for (const name of names.split(',')) {
    const film = ({ alcove, tub, open: () => tub(false), plain } as Record<string, () => Film>)[name](), { job } = film, frames = Math.round(film.path.at(-1)!.at * RATE), looks = Array.from({ length: frames }, (_, i) => lookAt(film, i / RATE));
    await writeFile(join(folder, `${name}.json`), JSON.stringify({ rate: RATE, size: SIZE, fovDeg: FOV, tile: film.tile, surfaces: job.surfaces.map(s => { const face = Math.max(0, ...layoutSurface(job, s.id).layers.map(l => l.layer.bed + l.depth)); return { id: s.id, type: s.type, corners: s.outline.map(p => toRoom(s, p, face)) }; }), looks }));
    if (only === 'sizes') continue;
    const page = await browser.newPage({ viewport: { width: SIZE[0], height: SIZE[1] } });
    page.on('pageerror', e => console.error(e.message));
    await page.goto(server.resolvedUrls!.local[0] + '#shot');
    await page.waitForFunction(() => window.shot !== undefined, undefined, { timeout: 60000 });
    await page.evaluate(async ([text, w, h]) => {
      const [{ LiveView }, { settled }, { readJob }] = await Promise.all(['/src/view/live.ts', '/src/view/quick.ts', '/src/core/job.ts'].map(f => import(/* @vite-ignore */ f)));
      const canvas = document.createElement('canvas'); Object.assign(canvas.style, { width: `${w}px`, height: `${h}px`, display: 'block', position: 'fixed', left: 0, top: 0 }); document.body.append(canvas);
      const live = new LiveView(canvas, (e: Error) => { throw e; }), failed = await live.show(readJob(text as string), true);
      if (failed?.length) throw new Error('Could not lay out ' + failed.join(', '));
      await settled(canvas);
      (window as any).film = (l: Look) => { live.look(l); return live.capture(); };
    }, [writeJob(job), ...SIZE] as const);
    const out = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'mjpeg', '-framerate', String(RATE), '-i', '-', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '12', '-pix_fmt', 'yuv420p', join(folder, `${name}-120.mp4`)], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < frames; i += 30) {
      const some = await page.evaluate(ls => ls.map(l => (window as any).film(l) as string), looks.slice(i, i + 30));
      for (const s of some) if (!out.stdin.write(Buffer.from(s.slice(s.indexOf(',') + 1), 'base64'))) await once(out.stdin, 'drain');
    }
    out.stdin.end(); await once(out, 'close'); await page.close();
    console.log(`${name}: ${frames} pictures`);
  }
} finally { await browser.close(); await server.close(); await rm(cacheDir, { recursive: true, force: true, maxRetries: 5 }); }
