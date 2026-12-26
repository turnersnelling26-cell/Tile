// A tile drawn by hand: its lines meet at every joint of the wall, its symmetry holds, the same strokes give the same text, and it can lie on the tile of a job.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { cutAtJoint, layOf, newSketch, sketchOf, sketchSvg, sketchWall, tidy, tileFromStrokes, turnsOf, type Lay, type Sketch, type SketchItem } from '../src/core/tileSketch.ts';
import { chance, type Spot } from '../src/core/tileBrush.ts';

const SIZE = 800;
async function pixels(svg: string, turn = 0) { const im = await loadImage(Buffer.from(svg.replace('width="100" height="100"', `width="${SIZE}" height="${SIZE}"`))), g = createCanvas(SIZE, SIZE).getContext('2d'); g.translate(SIZE / 2, SIZE / 2); g.rotate(-turn * Math.PI / 2); g.drawImage(im, -SIZE / 2, -SIZE / 2, SIZE, SIZE); return g.getImageData(0, 0, SIZE, SIZE).data; }
type Pixels = Awaited<ReturnType<typeof pixels>>;
const at = (px: Pixels, x: number, y: number) => { const k = (y * SIZE + x) * 4; return [px[k], px[k + 1], px[k + 2]]; }, unlike = (a: number[], b: number[]) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) > 90;
/** The share of a joint where neither the same place across it nor one close by has the color. */
const misfit = (a: Pixels, b: Pixels, up: boolean) => { let bad = 0; for (let i = 3; i < SIZE - 3; i++) { const own = up ? at(a, i, 1) : at(a, SIZE - 2, i); if ([-3, -2, -1, 0, 1, 2, 3].every(d => unlike(own, up ? at(b, i + d, SIZE - 2) : at(b, 1, i + d)))) bad++; } return bad / SIZE; };
/** Strokes all over the tile and past its sides. */
const wild = (seed: number, over = true): SketchItem[] => (['brush', 'line', 'shape', 'dot', 'brush', 'brush'] as const).map((tool, i) => ({ tool, color: i % 6, width: 4 + 8 * chance(seed, i), symmetry: (['none', 'mirror', 'four', 'eight'] as const)[(seed + i) % 4], over,
  points: Array.from({ length: tool === 'dot' ? 2 : 5 }, (_, k): Spot => tool === 'dot' ? [90 + k * 14, 40 + 10 * chance(seed, i)] : [-12 + 124 * chance(seed * 31 + i, k), -12 + 124 * chance(seed * 57 + i, k)]) }));
const sketch = (lay: Lay, items: SketchItem[]): Sketch => ({ ...newSketch(), lay, items });

test('what leaves one side comes in on the next tile, all alike and four make one', async () => {
  for (const lay of ['alike', 'quarter'] as const) for (let seed = 1; seed < 7; seed++) {
    const s = sketch(lay, wild(seed)), px = await Promise.all([0, 1, 2, 3].map(q => pixels(sketchSvg(s), q))), t = turnsOf(s);
    for (let r = 0; r < t.length; r++) for (let c = 0; c < t[r].length; c++) { const x = misfit(px[t[r][c]], px[t[r][(c + 1) % t[r].length]], false), y = misfit(px[t[r][c]], px[t[(r + 1) % t.length][c]], true); assert.ok(Math.max(x, y) <= 0.015, `${lay} ${seed} at ${r},${c}: ${x} ${y}`); }
    assert.equal(cutAtJoint(s), false);
  }
  const s = sketch('alike', wild(2, false)), px = await pixels(sketchSvg(s)); assert.ok(misfit(px, px, false) + misfit(px, px, true) > 0.05, 'the measure finds lines that stop'); assert.equal(cutAtJoint(s), true); assert.equal(cutAtJoint(sketch('mixed', wild(2))), true);
});
test('mirror, four and eight look the same after what they promise', async () => {
  const [item] = wild(3), differ = (a: Pixels, b: Pixels, to: (x: number, y: number) => [number, number]) => { let bad = 0; for (let y = 0; y < SIZE; y += 5) for (let x = 0; x < SIZE; x += 5) if (unlike(at(a, x, y), at(b, ...to(x, y)))) bad++; return bad / (SIZE / 5) ** 2; }, L = SIZE - 1;
  const of = (symmetry: SketchItem['symmetry']) => pixels(sketchSvg(sketch('alike', [{ ...item, symmetry, over: false }]))), [none, mirror, four, eight] = await Promise.all((['none', 'mirror', 'four', 'eight'] as const).map(of)), side = (x: number, y: number): [number, number] => [L - x, y], round = (x: number, y: number): [number, number] => [L - y, x];
  assert.ok(differ(none, none, side) > 0.03); assert.ok(differ(mirror, mirror, side) < 0.01); assert.ok(differ(four, four, round) < 0.01); assert.ok(differ(four, four, side) > 0.03); assert.ok(differ(eight, eight, round) < 0.01 && differ(eight, eight, side) < 0.01);
});
test('the text is plain and steady, a tremble is smoothed, and a tap leaves a dot', () => {
  const s = sketch('quarter', wild(5)), text = sketchSvg(s); assert.equal(sketchSvg(structuredClone(s)), text); assert.ok(!/NaN|undefined|Infinity|e-\d/.test(text)); assert.match(text, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 100 100"/); assert.match(sketchWall(s), /^<svg/);
  const shaky = Array.from({ length: 400 }, (_, i): Spot => [10 + i * 0.2, 50 + (chance(i) - 0.5)]), calm = tidy(shaky); assert.ok(calm.length < 50); assert.deepEqual(calm[0], shaky[0]); assert.deepEqual(calm.at(-1), shaky.at(-1));
  assert.match(sketchSvg(sketch('alike', [{ tool: 'brush', color: 0, width: 8, points: [[50, 50]], symmetry: 'none', over: true }])), /<circle cx="50" cy="50" r="4"/); assert.equal(sketchSvg(sketch('alike', [{ tool: 'brush', color: 0, width: 8, points: [], symmetry: 'none', over: true }])), sketchSvg(newSketch()));
});
test('a program draws a tile from a short list of strokes, and it lies on a job', async () => {
  const { svg, turns } = tileFromStrokes([{ color: '#24468A', points: [[0, 50], [40, 20], [100, 50]], width: 8 }, { tool: 'dot', color: '#c0693f', points: [[50, 60], [58, 60]], symmetry: 'four' }], { lay: 'quarter' }); assert.deepEqual(turns, [[2, 3], [1, 0]]); assert.ok(svg.includes('#24468a') && svg.includes('#c0693f'));
  assert.throws(() => tileFromStrokes([{ color: 'blue', points: [[1, 1]] }]), /#rrggbb/); assert.throws(() => tileFromStrokes([{ color: '#112233', points: [] }]), /needs its points/);
  const { newField, newJob, newMaterial, newSurface } = await import('../src/core/starter.ts'), { putPrint } = await import('../server/prints.ts'), { readJob, writeJob } = await import('../src/core/job.ts'), j = newJob('t', 'T', 'in'), w = { ...j, surfaces: [newSurface('w', 'W', 'wall', 900, 600)], materials: [...j.materials, { ...newMaterial('tile'), id: 'six', size: [150, 150] as [number, number] }] };
  const job = { ...w, layers: [newField('f', 'F', 'w', 'six', w.materials.find(m => m.type === 'grout')!.id)] } as import('../src/core/job.ts').Job, made = readJob(writeJob(putPrint(job, { surfaces: ['w'], svg, name: 'Mine', each: true, turns }).job)); assert.deepEqual(made.prints![0].turns, turns); assert.equal(made.artworks![0].kind, 'svg');
});
test('a drawn tile can be opened again: the same strokes, colors, turns and text, also on top of a pattern of the library and after a job was saved', async () => {
  const { patternSvg, TILE_PATTERNS } = await import('../src/core/tilePatterns.ts'), { drawingOf } = await import('../src/make/printShop.ts'), { readSvg } = await import('../src/core/prints.ts');
  const t = TILE_PATTERNS.find(t => t.id === 'olive-trail')!, base = { name: 'Olive <trail> & co', body: patternSvg(t.id).replace(/^<svg[^>]*>|<\/svg>$/g, ''), turns: t.turns };
  for (const s of [sketch('quarter', wild(4)), { ...sketch('mixed', wild(7, false)), ground: '#aabbcc' }, { ...sketch(layOf(t.turns), wild(5)), base }]) {
    const text = sketchSvg(s), again = sketchOf(text)!; assert.ok(again); assert.equal(again.items.length, s.items.length); assert.deepEqual([again.ground, again.colors, again.lay, again.base], [s.ground, s.colors, s.lay, s.base]); assert.deepEqual(turnsOf(again), turnsOf(s)); assert.equal(sketchSvg(again), text);
    const kept = readSvg(text)!; assert.equal(sketchSvg(sketchOf(kept.data)!), text); const read = drawingOf({ id: 'a', name: 'a', ...kept, source: '', spots: [] }); assert.notEqual(typeof read, 'string'); assert.equal((text.match(/<metadata>/g) ?? []).length, 1);
  }
  assert.equal(sketchOf(patternSvg('leaf-lens')), null); assert.equal(sketchOf('<svg/>'), null);
});
test('a drawing from elsewhere that calls itself one of ours is not opened when anything in it is odd', () => {
  const s = { ...sketch('alike', wild(1)), base: { name: 'x', body: '<rect x="0" y="0" width="100" height="100" fill="#ffffff"/>', turns: [[0 as const]] } }, text = sketchSvg(s); assert.ok(sketchOf(text));
  for (const body of ['<script>alert(1)</script>', '<image href="x" onerror="alert(1)"/>', '<path d="M0 0" onclick="a"/>', '<rect fill="url(#a)" style="x"/>', 'words', '<g']) assert.equal(sketchOf(sketchSvg({ ...s, base: { ...s.base, body } })), null, body);
  for (const [a, b] of [['"ground":"#', '"ground":"url#'], ['"lay":"alike"', '"lay":"toString"'], ['"v":1', '"v":2'], ['"items":[[0', '"items":[[9'], ['{"v"', '{v']]) { assert.ok(text.includes(a), a); assert.equal(sketchOf(text.replace(a, b)), null, b); }
});
