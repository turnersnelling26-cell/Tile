// A picture of the user's own in cut stone: whole, without gaps, no piece too small, each shape still itself, and photos turned away.
import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { artReport } from '../server/art.ts';
import { pictureStoneReport, pixelsOf, putPicture } from '../server/pictureStoneTool.ts';
import { area, type Point } from '../src/core/geometry.ts';
import { readJob, writeJob, type InlayLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { DETAILS, pictureInStone, type PictureAsk, type PictureStone, type Pixels } from '../src/core/pictureStone.ts';
import { newJob, newSurface } from '../src/core/starter.ts';
import { tight } from '../src/core/tight.ts';
import { inches } from '../src/core/units.ts';

type Color = [number, number, number];
const CREAM: Color = [236, 226, 205], RED: Color = [170, 60, 45], GREEN: Color = [70, 110, 75], BLUE: Color = [70, 110, 160], GOLD: Color = [225, 175, 60];
/** A picture from a rule, 0 to 1 across and down, with soft edges as a drawing program leaves them. */
const paint = (width: number, height: number, at: (x: number, y: number) => Color): Pixels => { const data = new Uint8ClampedArray(width * height * 4); for (let j = 0; j < height; j++) for (let i = 0; i < width; i++) { const s = [0, 0, 0]; for (const a of [0.25, 0.75]) for (const b of [0.25, 0.75]) at((i + a) / width, (j + b) / height).forEach((v, k) => { s[k] += v / 4; }); data.set([...s, 255], (j * width + i) * 4); } return { width, height, data }; };
const disc = paint(400, 400, (x, y) => Math.hypot(x - 0.5, y - 0.5) < 0.3 ? RED : CREAM), stripes = paint(600, 400, (x, y) => [RED, CREAM, BLUE, GOLD][Math.floor((y + x * 0.12) * 5) % 4]);
const flower = paint(600, 600, (x, y) => { const r = Math.hypot(x - 0.5, y - 0.42), a = Math.atan2(y - 0.42, x - 0.5); return r < 0.08 ? GOLD : r < 0.2 + 0.1 * Math.cos(6 * a) ? RED : Math.abs(x - 0.5 - 0.05 * Math.sin(y * 6)) < 0.008 && y > 0.5 ? GREEN : CREAM; });
let seed = 5; const chance = () => (seed = seed * 16807 % 2147483647) / 2147483647, spots = Array.from({ length: 8100 }, () => [chance() * 255, chance() * 255, chance() * 255] as Color), noise = paint(450, 450, (x, y) => spots[Math.floor(y * 90) * 90 + Math.floor(x * 90)]);

const ask = (more: Partial<PictureAsk> = {}): PictureAsk => ({ width: inches(30), height: inches(30), stones: 5, detail: 'medium', ...more });
const rings = (r: PictureStone) => r.design.parts.map(p => (p as { p: Point[] }).p), stoneOf = (r: PictureStone, from: number[]) => { const c = r.stones.reduce((a, b) => { const far = (s: string) => Math.hypot(...[1, 3, 5].map((i, k) => parseInt(s.slice(i, i + 2), 16) - from[k])); return far(b.from) < far(a.from) ? b : a; }); return c.stone; };
const share = (r: PictureStone, stone: string) => r.stones.find(s => s.stone === stone)!.share;

test('the pieces fill the picture once, at every detail', () => {
  for (const [name, p, w, h] of [['disc', disc, 30, 30], ['stripes', stripes, 45, 30], ['flower', flower, 36, 36]] as const) for (const detail of DETAILS) {
    const from = Date.now(), r = pictureInStone(p, ask({ width: inches(w), height: inches(h), detail })), took = Date.now() - from, all = rings(r).map(o => area([{ outer: o, holes: [] }]));
    assert.ok(Math.abs(all.reduce((a, b) => a + b, 0) - w * h) < 0.0005 * w * h, `${name} ${detail}: the areas add up`); assert.ok(tight(r.design), `${name} ${detail}: every line is shared by two pieces`);
    assert.ok(Math.min(...all) > 0.25, `${name} ${detail}: smallest ${Math.min(...all)}`); assert.equal(r.verdict, 'good'); assert.equal(r.pieces, r.design.parts.length); assert.ok(took < 15000, `${took} ms`);
  }
});

test('shapes stay what they are', () => {
  const r = pictureInStone(disc, ask()), red = stoneOf(r, RED); assert.ok(Math.abs(share(r, red) - Math.PI * 0.09) < 0.004, `the disc keeps its size: ${share(r, red)}`);
  // Every point of its outline that touches the ground lies on the circle.
  const codes = new Set(Object.entries(r.design.stones).filter(([, s]) => s === red).map(([c]) => c)), ground = new Set(r.design.parts.flatMap(p => 's' in p && !codes.has(p.s) ? (p as { p: Point[] }).p.map(String) : [])), rim = r.design.parts.flatMap(p => 's' in p && codes.has(p.s) ? (p as { p: Point[] }).p.filter(q => ground.has(String(q))) : []);
  assert.ok(rim.length > 12); for (const [x, y] of rim) assert.ok(Math.abs(Math.hypot(x, y) - 9) < 0.13, `${x}, ${y}`);
  // The stem is 0.58 in wide as drawn at 36 in, too thin to cut, and is kept.
  const f = pictureInStone(flower, ask({ width: inches(36), height: inches(36) })); assert.equal(f.widened, 1); assert.ok(share(f, stoneOf(f, GREEN)) > 0.006);
  assert.equal(new Set(f.stones.map(s => s.stone)).size, f.stones.length); assert.equal(f.stones.length, 4);
});

test('fewer stones, chosen stones, and the same again', () => {
  const few = pictureInStone(stripes, ask({ stones: 3 })); assert.equal(few.stones.length, 3); assert.equal(few.verdict, 'good', 'a flat picture stays one, however few stones it gets');
  const among = [{ stone: 'nero', color: '#1e1e20' }, { stone: 'thassos', color: '#fafaf7' }], two = pictureInStone(disc, ask({ among })); assert.deepEqual(new Set(two.stones.map(s => s.stone)), new Set(['nero', 'thassos'])); assert.equal(stoneOf(two, RED), 'nero');
  assert.deepEqual(pictureInStone(flower, ask()), pictureInStone(flower, ask()));
  assert.throws(() => pictureInStone(disc, ask({ width: inches(3), height: inches(3) })), /6 in to 12 ft/);
});

test('laid in a job: cut by the shop rules, the same after saving, and a photo is turned away', async () => {
  const job = newJob('own', 'Own', 'in'); job.surfaces = [newSurface('wall', 'Wall', 'wall', inches(60), inches(48))];
  const r = putPicture(job, { surface: 'wall', width: inches(36), stones: 5, left: inches(20) }, { pixels: flower, name: 'Poppy' }), l = r.job.layers[0] as InlayLayer; assert.equal(l.name, 'Poppy'); assert.equal(l.joint, inches(1 / 16)); assert.equal(l.center[0], inches(20));
  const laid = layoutSurface(r.job, 'wall').layers[0].pieces; assert.ok(laid.length >= r.made.pieces - 1, `${laid.length} of ${r.made.pieces}`); assert.equal(laid.filter(p => p.thin).length, 0); assert.match(pictureStoneReport(r.job, r), /pieces of 4 stones[\s\S]*right to use it/);
  const again = readJob(writeJob(r.job)); assert.equal(writeJob(again), writeJob(r.job)); assert.equal(artReport(again, l.id), artReport(r.job, l.id));
  const next = putPicture(r.job, { surface: 'wall', width: inches(36), stones: 3, replace: l.id }, { pixels: flower, name: 'Poppy' }); assert.deepEqual(next.job.layers.map(x => x.id), [l.id]);
  assert.throws(() => putPicture(job, { surface: 'wall' }, { pixels: noise, name: 'Photo' }), /Nothing was laid: this looks like a photo/); assert.ok(putPicture(job, { surface: 'wall', anyway: true }, { pixels: noise, name: 'Photo' }).job.layers.length);
  const tile = job.materials.find(m => m.type === 'tile'); if (tile) { const own = putPicture(job, { surface: 'wall', among: [tile.id, 'nero'] }, { pixels: disc, name: 'Disc' }); assert.ok((own.job.layers[0] as InlayLayer).stones.some(s => s.material === tile.id), 'a tile of the job is cut for it'); }
  const dir = mkdtempSync(join(tmpdir(), 'picstone-')); try {
    const c = createCanvas(300, 200), g = c.getContext('2d'); g.fillStyle = '#aa3c2d'; g.fillRect(0, 0, 150, 200); writeFileSync(join(dir, 'half.png'), await c.encode('png'));
    const { pixels, name } = await pixelsOf({ file: join(dir, 'half.png') }); assert.equal(name, 'half'); assert.deepEqual([...pixels.data.slice(0, 3)], [170, 60, 45]); assert.deepEqual([...pixels.data.slice(-4)], [255, 255, 255, 255], 'what is clear is white');
    writeFileSync(join(dir, 'note.txt'), 'no picture'); await assert.rejects(pixelsOf({ file: join(dir, 'note.txt') }), /not a picture/); await assert.rejects(pixelsOf({ file: 'half.png' }), /whole path/); await assert.rejects(pixelsOf({}), /one of the two/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const { pixels } = await pixelsOf({ svg: '<svg viewBox="0 0 60 30"><rect width="60" height="30" fill="#ece2cd"/><circle cx="30" cy="15" r="10" fill="#466ea0"/></svg>' }); assert.equal(pixels.width, 1600); assert.equal(pixels.height, 800); assert.deepEqual([...pixels.data.slice((400 * 1600 + 800) * 4, (400 * 1600 + 800) * 4 + 3)], [70, 110, 160]);
});
