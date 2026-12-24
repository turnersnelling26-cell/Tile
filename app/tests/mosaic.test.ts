// Mosaic: chips in rows along a drawing, and what follows from them, as worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addMake } from './upgrade.ts';
import { describeChanges } from '../src/core/changes.ts';
import { openProblems } from '../src/core/checks.ts';
import { area, bounds, intersect, poly, rect } from '../src/core/geometry.ts';
import { readJob, writeJob, type MosaicLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newOpening } from '../src/core/starter.ts';
import { jobTakeoff, takeoff } from '../src/core/takeoff.ts';
import { patternSvg } from '../src/make/cutfile.ts';
import { cutPlan } from '../src/make/nest.ts';
import { printHtml, printPattern } from '../src/make/paper.ts';
import { patternDrawing, patterns } from '../src/make/sections.ts';
import { between, chips, design, near, plain, sound, wall } from './mosaic.ts';

test('a plain rectangle takes whole chips as counted by hand', () => {
  // 120 x 60 with half a joint of 2 at the rim: ten chips of 10 and nine joints are 118. Five and four are 58.
  for (const rows of [0, 1, 2, null]) {
    const job = wall(plain(120, 60), { rows }), pieces = chips(job);
    assert.equal(pieces.length, 50, `rows: ${rows}`); assert.equal(pieces.filter(p => p.cut).length, 0);
    near(pieces.reduce((s, p) => s + p.area, 0), 5000, 12.5); // the engine rounds to 1/1000 in, 0.025 mm: at most 0.25 of the 100 of each chip
    const b = bounds(pieces.map(p => p.shape.outer)); near(b.x0, 941); near(b.x1, 1059); near(b.y0, 971); near(b.y1, 1029);
    sound(pieces, job.layers[0] as MosaicLayer);
  }
  // Three rows of the bar of 36, and two rows of 24 on each side of it.
  const bar = chips(wall(plain(120, 84, true), { rows: 0 })), dark = bar.filter(p => p.material.id === 'stone-nero');
  assert.equal(dark.length, 30); assert.equal(bar.length, 70);
  for (const p of dark) { const b = bounds([p.shape.outer]); assert.ok(b.y0 > 982 && b.y1 < 1018); }
});

test('rows run round an outlet, chips stay off it, and field tile is cut around the mosaic', () => {
  const job = wall(plain(600, 600), { rows: 1 }), outlet = newOpening('o', 'Outlet', 'outlet', 965, 940, 70, 115);
  job.surfaces[0].openings = [outlet];
  job.layers = [{ ...newField('f', 'Field', 's', 'sand-matte-12x12', 'grout-grey'), pattern: { type: 'grid' }, joint: 3 }, { ...job.layers[0], edgeJoint: 4 } as MosaicLayer];
  const [field, mosaic] = layoutSurface(job, 's').layers;
  sound(mosaic.pieces, mosaic.layer as MosaicLayer);
  const clear = poly(rect(961, 936, 78, 123)), whole = poly(rect(700, 700, 600, 600));
  for (const p of mosaic.pieces) assert.ok(area(intersect([p.shape], [clear])) < 0.05);
  // The row along the outlet is of whole chips: the 4 sides of 78 and 123 hold 6 and 10 of them, with the corners more.
  const beside = mosaic.pieces.filter(p => between(p.shape.outer, clear.outer) < 0.5);
  assert.ok(beside.length >= 34 && beside.filter(p => p.cut).length <= 4, `${beside.length} beside it`);
  for (const p of field.pieces) assert.ok(area(intersect([p.shape], [whole])) < 0.05, 'the field stops at the mosaic');
  assert.ok(field.pieces.some(p => p.cut));
  // Half off the wall: only what is on it is laid.
  const half = chips(wall(plain(600, 600), { center: [0, 1000], edgeJoint: 0 }));
  assert.ok(half.every(p => bounds([p.shape.outer]).x0 > -0.001)); near(half.length, 25 * 50, 60);
  // All of it off the wall is reported, and does not fail.
  const off = wall(plain(600, 600), { center: [5000, 1000] }); assert.match(openProblems(off, off.surfaces[0], layoutSurface(off, 's'), []).join(), /Mosaic has nowhere to go/);
});

test('buying counts chips, or the tiles they are cut from, as worked out by hand', () => {
  const job = wall(plain(120, 60)), stone = job.materials.find(m => m.id === 'stone-carrara')!;
  // A tile of 12 in, 304.8 mm, gives 30 x 30 chips of 10.
  let [row] = takeoff(job, 's');
  assert.deepEqual(row.kinds.map(k => [k.material.id, k.tiles, k.order]), [['stone-carrara', 1, 2]]);
  near(row.jointArea, 119 * 59 - 5000 - (119 * 59 - 118 * 58), 200); // the joints between the chips, and at most the half joint at the rim
  assert.match(jobTakeoff(job).items.find(i => i.material === stone)!.notes.join(), /One gives 900 mosaic chips of 10 mm/);
  // Loose chips of that size, 100 in a bag: 50 and 10% more are 55.
  Object.assign(stone, { size: [10, 10], pack: { kind: 'bag', pieces: 100, area: null, litres: null }, price: { amount: 8, per: 'pack' } });
  [row] = takeoff(job, 's'); assert.deepEqual([row.tiles, row.order], [50, 55]);
  const item = jobTakeoff(job).items.find(i => i.material === stone)!; assert.deepEqual([item.used, item.need, item.packs, item.cost], [50, 55, 1, 8]);
  stone.size = [8, 8]; assert.match(layoutSurface(job, 's').layers[0].note!, /smaller than the chips/);
});

test('the working pattern is divided into sections, also mirrored', () => {
  const job = wall(plain(240, 60, true), { section: 120, rows: 0, rotationDeg: 90, joint: 2 }), [p] = patterns(job).patterns;
  assert.equal(p.letter, 'A'); assert.deepEqual(p.sections.map(s => s.label), ['A-1', 'A-2']); // 240 / 120 across, and 60 is one section high
  // 20 x 5 chips: ten columns in each section, three rows of five dark.
  assert.deepEqual(p.sections.map(s => [...s.counts].map(([m, n]) => [m.id, n])), Array.from({ length: 2 }, () => [['stone-carrara', 20], ['stone-nero', 30]]));
  assert.equal(new Set(p.sections.flatMap(s => s.pieces)).size, 100);
  const front = patternDrawing(p, false), back = patternDrawing(p, true), b = bounds(front.chips.map(c => c.shape.outer));
  near(b.x1 - b.x0, 238); near(b.y1 - b.y0, 58); // upright, although it is turned on the wall
  front.chips.forEach((c, i) => c.shape.outer.forEach(([x, y], k) => { const [u, v] = back.chips[i].shape.outer[k]; near(u, -x); near(v, y); }));
  assert.deepEqual(front.texts.filter(t => t.layer === 'NOTE').map(t => [t.text, Math.sign(t.at[0])]), [['1', -1], ['2', 1]]);
  assert.deepEqual(back.texts.filter(t => t.layer === 'NOTE').map(t => [t.text, Math.sign(t.at[0])]), [['1', 1], ['2', -1]]);
  assert.match(patternSvg(job, p, true), /MIRRORED/); assert.doesNotMatch(patternSvg(job, p, false), /MIRRORED/); assert.match(patternSvg(job, p, false), /a: Carrara/);
  assert.equal(patternSvg(job, p, false).match(/fill-opacity="0.5"/g)!.length, 100);
  const print = printPattern(job, p, true, 'a4'); assert.equal(print.pages, 1); assert.match(printHtml(print), /pattern A mirrored/); // on its side, 277 of an A4 page is left
  assert.deepEqual(cutPlan(job), { stones: [], clays: [], maps: [], failed: [] }); // nothing for the waterjet
});

test('a mosaic is saved, told in the history, and refused when it cannot be', () => {
  const job = wall(design('b6-camellia-sage-corner')), layer = job.layers[0] as MosaicLayer;
  assert.deepEqual(readJob(writeJob(job)), job);
  assert.match(describeChanges(job, { ...job, layers: [{ ...layer, chip: 12, rows: null }] }).join('; '), /size of the chips 10 mm → 12 mm; .*rows of the background that follow the drawing 2 → all/);
  assert.throws(() => writeJob({ ...job, layers: [{ ...layer, minChip: 11 }] }), /minChip/); assert.throws(() => writeJob({ ...job, layers: [{ ...layer, rows: 1.5 }] }), /rows/);
  assert.throws(() => layoutSurface({ ...job, layers: [{ ...layer, scale: 3, chip: 3, minChip: 1, joint: 1 }] }, 's'), /more than the 60000/);
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v9.json', import.meta.url), 'utf8'));
  assert.equal(old.schemaVersion, 9); assert.ok(old.layers.some((l: any) => l.strip)); assert.deepEqual(readJob(JSON.stringify(old)), addMake(old));
});
