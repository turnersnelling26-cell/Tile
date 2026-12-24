// Changing the tile, pattern and grout of what is laid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { isTile, readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { narrowPieces } from '../src/core/checks.ts';
import { courseProblems } from '../src/core/courses.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { alikeLayers, colorGap, familyOf, groutFor, groutLook, lab, shortName, wear, wearFirst } from '../src/core/wear.ts';
import { inches } from '../src/core/units.ts';

const shower = (): Job => readJob(readFileSync(new URL('../samples/walk-in-shower.json', import.meta.url), 'utf8'));
const on = (job: Job, surface: string) => job.layers.find((l): l is FieldLayer => l.surface === surface && l.type === 'field')!, mat = (job: Job, id: string) => job.materials.find(m => m.id === id)!;

test('colors are compared the way they look', () => {
  // White is 100, 0, 0 and black 0, 0, 0 by definition; 50% sRGB grey (#808080) has a lightness of 53.59; red is 53.24, 80.09, 67.20.
  for (const [hex, want] of [['#ffffff', [100, 0, 0]], ['#000000', [0, 0, 0]], ['#808080', [53.59, 0, 0]], ['#ff0000', [53.24, 80.09, 67.2]]] as const) lab(hex).forEach((v, i) => assert.ok(Math.abs(v - want[i]) < 0.1, `${hex}: ${v} for ${want[i]}`));
  assert.ok(Math.abs(colorGap('#ffffff', '#000000') - 100) < 0.05);
  assert.deepEqual(['#f7f8f4', '#b9b9b9', '#e3d2b8', '#8a6a4b', '#34363a', '#4f8f86'].map(familyOf), ['white', 'grey', 'warm', 'brown', 'dark', 'color']);
  assert.equal(groutLook('#f4f4f0', '#f1f1ee'), 'blend'); assert.equal(groutLook('#f4f4f0', '#c4c4c0'), 'soft'); assert.equal(groutLook('#f4f4f0', '#333333'), 'strong');
  const some = [{ color: '#f0f0ec' }, { color: '#c0c0bc' }, { color: '#7a7a78' }, { color: null }, { color: '#101010' }];
  assert.deepEqual((['blend', 'soft', 'strong'] as const).map(l => groutFor('#f4f4f0', l, some)!.color), ['#f0f0ec', '#c0c0bc', '#7a7a78']);
  assert.equal(groutFor('#f4f4f0', 'blend', [{ color: null }]), null);
});

test('another tile goes wherever the first one was, keeps joint and area, and is set out again', () => {
  const job = shower(), back = on(job, 'shower-back-wall'), all = alikeLayers(job, back, 'material'), before = writeJob(job);
  assert.equal(all.length, 10);
  const same = mat(job, back.material), other = { ...same, id: 'cream', name: 'Cream 12 x 24', color: '#e8dcc0' };
  // The same size: only the tile changes, not one starting point.
  const a = wear(job, all.map(l => l.id), { tile: other });
  assert.deepEqual(a.job.layers.map(l => l.type === 'field' ? [l.origin, l.joint, l.pattern] : l), job.layers.map(l => l.type === 'field' ? [l.origin, l.joint, l.pattern] : l));
  assert.equal(a.job.layers.filter(l => l.type === 'field' && l.material === 'cream').length, 10); assert.equal(a.job.materials.length, job.materials.length + 1);
  assert.equal(on(a.job, 'shower-floor').material, on(job, 'shower-floor').material);
  // Another size: fewer narrow cuts than the old start would leave, and rows that meet round the corners.
  const small = { ...same, id: 'brick', name: 'Brick 4 x 8', size: [inches(8), inches(4)] as [number, number] }, b = wear(job, all.map(l => l.id), { tile: small }), kept = wear(job, all.map(l => l.id), { tile: small }, false);
  const narrow = (j: Job) => narrowPieces(j, layoutSurface(j, 'shower-back-wall')).length;
  assert.equal(on(b.job, back.surface).pattern.type, back.pattern.type); assert.equal(on(b.job, back.surface).joint, back.joint); assert.ok(narrow(b.job) <= narrow(kept.job));
  assert.deepEqual(courseProblems(b.job, b.job.surfaces.find(s => s.id === 'shower-back-wall')!).filter(p => /left wall|right wall/i.test(p)), []);
  readJob(writeJob(b.job)); // still a job that opens
  // Only here.
  const c = wear(job, [back.id], { tile: other }); assert.equal(c.job.layers.filter(l => l.type === 'field' && l.material === 'cream').length, 1);
  assert.equal(writeJob(job), before, 'the job that was given is left alone');
});

test('a tile of another shape brings its own pattern, long tile keeps to the limit of the job, and names follow', () => {
  const job = newJob('a', 'A', 'in');
  job.surfaces = [newSurface('wall', 'Wall', 'wall', inches(96), inches(48))];
  job.layers = [{ ...newField('f', 'White gloss 3 x 6', 'wall'), pattern: { type: 'running-bond', offset: 0.5 } }];
  const hex = job.materials.find(m => m.shape === 'hexagon')!, a = wear(job, ['f'], { tile: hex });
  assert.equal(a.pattern, 'hexagon'); assert.equal(on(a.job, 'wall').material, hex.id); assert.equal(on(a.job, 'wall').name, hex.name); assert.deepEqual(a.added, []);
  assert.equal(on(wear({ ...job, layers: [{ ...job.layers[0], name: 'Behind the tub' }] }, ['f'], { tile: hex }).job, 'wall').name, 'Behind the tub');
  const plank = { ...mat(job, 'white-gloss-3x6'), id: 'plank', name: 'Aspen, wood-look plank, Ash, 8 x 48', product: 'aspen', size: [inches(48), inches(8)] as [number, number] }, b = on(wear(job, ['f'], { tile: plank }).job, 'wall');
  assert.deepEqual(b.pattern, { type: 'running-bond', offset: job.rules.longOffset }); assert.equal(shortName(plank), 'Aspen, Ash, 8 x 48');
  // Four sizes need a main tile of 3 by 2, so a square one that was chosen is laid as it is, in rows.
  const four = wear(job, ['f'], { pattern: 'four-sizes' }); assert.equal(on(four.job, 'wall').pattern.type, 'four-sizes'); assert.ok(four.added.length >= 3);
  const square = { ...mat(job, 'white-gloss-3x6'), id: 'square', name: 'Square', size: [100, 100] as [number, number] }, c = wear(four.job, ['f'], { tile: square });
  assert.equal(on(c.job, 'wall').material, 'square'); assert.equal(c.pattern, 'running-bond');
  assert.throws(() => wear(job, ['f'], { tile: hex, pattern: 'herringbone' }), /does not fit this pattern/); assert.throws(() => wear(job, ['none'], { tile: hex }), /not a layer of field tile/);
});

test('a bare wall gets its first tile, behind what is there, and only grout changes when only grout is asked', () => {
  const job = newJob('a', 'A', 'in'); job.surfaces = [newSurface('wall', 'Wall', 'wall', inches(96), inches(48))];
  const tile = job.materials.find(m => isTile(m) && m.shape === 'hexagon')!, grout = job.materials.find(m => m.type === 'grout')!, made = wearFirst(job, 'wall', tile, grout), l = on(made.job, 'wall');
  assert.deepEqual([l.material, l.grout, l.pattern.type], [tile.id, grout.id, 'hexagon']); assert.ok(layoutSurface(made.job, 'wall').layers[0].pieces.length > 100);
  const dark = { ...grout, id: 'dark', name: 'Dark', color: '#222222' }, next = on(wear(made.job, [l.id], { grout: dark }).job, 'wall');
  assert.deepEqual({ ...next, grout: l.grout }, l); assert.equal(next.grout, 'dark');
});
