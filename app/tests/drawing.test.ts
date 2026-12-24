// Drawing in steps, seeing the pieces while drawing, and changing the drawings of a border. Places are worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blankBorder, borderStones, panelOf, readBorders, withPanel, type BorderDesign } from '../src/core/borderDesign.ts';
import { area, bounds, poly, ringArea } from '../src/core/geometry.ts';
import { designSize, readDesigns, type InlayDesign } from '../src/core/inlayDesign.ts';
import { checkJob, type BorderLayer, type InlayLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { snapMove, snapPoint, type Guides } from '../src/core/snap.ts';
import { newBorder, newInlay, newJob, newMosaic, newSurface, redrawnBorder } from '../src/core/starter.ts';
import { piecesOf } from '../src/core/trial.ts';
import { inches } from '../src/core/units.ts';

const near = (a: number, b: number, off = 0.01, what = '') => assert.ok(Math.abs(a - b) <= off, `${what} ${a} is not ${b}`);
const NONE: Guides = { x: [], y: [], points: [] }, SHEET: Guides = { x: [0, -10, 10], y: [0, -6, 6], points: [[3.1, 2.2]] };
const borders = readBorders(readFileSync(new URL('../../inlay/borders/borders.json', import.meta.url), 'utf8'));

test('a point goes to another point, else to a line, else to the nearest step', () => {
  assert.deepEqual(snapPoint([3, 2.1], 0.5, 0.2, SHEET), { to: [3.1, 2.2], x: 3.1, y: 2.2 });
  assert.deepEqual(snapPoint([0.15, 2.7], 0.5, 0.2, SHEET), { to: [0, 2.5], x: 0, y: null }); // the middle, and a step up
  assert.deepEqual(snapPoint([9.9, -5.9], 4, 0.2, SHEET), { to: [10, -6], x: 10, y: -6 }); // the corner lies on no step
  assert.deepEqual(snapPoint([1.3, -1.3], 0.5, 0.2, NONE), { to: [1.5, -1.5], x: null, y: null });
  assert.deepEqual(snapPoint([1.3, 0.1], 0, 5, SHEET), { to: [1.3, 0.1], x: null, y: null }); // turned off
});

test('a part moves so that its sides or its middle meet a line, and otherwise by steps', () => {
  const box = { x0: 2, x1: 5, y0: 1, y1: 2 }; // its middle is at 3.5, 1.5
  assert.deepEqual(snapMove(box, [4.9, 0.1], 1, 0.2, SHEET), { to: [5, 0], x: 10, y: null }); // the right side at the edge; hardly any way up is none
  assert.deepEqual(snapMove(box, [-3.4, -1.6], 1, 0.2, SHEET), { to: [-3.5, -1.5], x: 0, y: 0 }); // its middle in the middle
  assert.deepEqual(snapMove(box, [1.7, 1.2], 1, 0.1, NONE), { to: [1.5, 1.5], x: null, y: null }); // the middle on 5 and 3
  assert.deepEqual(snapMove(box, [1.7, 1.2], 0, 0.1, SHEET), { to: [1.7, 1.2], x: null, y: null });
});

const design: InlayDesign = { id: 'd', canvas: { rect: [20, 10] }, ground: 'W', stones: { W: 'crema', V: 'emperador' }, seams: 'bisect', parts: [{ t: 'disc', c: [5, -2], r: 2, s: 'V' }] };
test('the pieces shown while drawing are those that will be laid, in the place where they were drawn', () => {
  const job = newJob('t', 'T', 'in'); job.surfaces = [newSurface('s', 'S', 'floor', 2000, 2000)];
  for (const make of [newInlay, newMosaic]) {
    const { layer, materials } = make('l', 'L', 's', design, [700, 900], [2000, 2000], job.materials, 'grout-white'), l = { ...layer, scale: 1.5, rotationDeg: 90 } as InlayLayer;
    const shown = piecesOf(l, design), laid = layoutSurface(checkJob({ ...job, layers: [l], materials: [...job.materials, ...materials] }), 's').layers[0].pieces;
    assert.equal(shown.length, laid.length); near(shown.reduce((t, p) => t + area([{ outer: p.rings[0], holes: p.rings.slice(1) }]), 0) * (25.4 * 1.5) ** 2, laid.reduce((t, p) => t + p.area, 0), 60);
    const dot = bounds(shown.filter(p => p.stone === 'V').map(p => p.rings[0])), slack = layer.type === 'mosaic' ? 0.3 : 0.03; // right of the middle and, with y down, above it
    near((dot.x0 + dot.x1) / 2, 5, slack); near((dot.y0 + dot.y1) / 2, -2, slack); near(dot.x1 - dot.x0, 4, 2 * slack);
  }
  // A new one is shown with the values it will start with, and a line too thin for them is widened.
  const thin = { ...design, parts: [{ t: 'rib' as const, p: [[-9, 0], [9, 0]] as [number, number][], w: 0.05, s: 'V' }] }, line = bounds(piecesOf('inlay', thin).filter(p => p.stone === 'V').map(p => p.rings[0]));
  assert.ok(line.y1 - line.y0 > 0.2); assert.ok(piecesOf('mosaic', design).length > 500);
  assert.equal(piecesOf('inlay', { ...design, parts: [] }).every(p => p.stone === 'W'), true); // an empty sheet is all background
});

const floor = (d: BorderDesign): { job: Job; layer: BorderLayer } => {
  const job = newJob('t', 'T', 'in'); job.surfaces = [newSurface('s', 'S', 'floor', inches(60), inches(48))];
  const { layer, materials } = newBorder('b', 'B', 's', d, job.materials, 'grout-white'); return { layer, job: checkJob({ ...job, layers: [layer], materials: [...job.materials, ...materials] }) };
};
test('each drawing of a border is changed by itself, and the others follow its stones', () => {
  const vine = borders.find(b => b.id === 'flower-vine')!, corner = panelOf(vine, 'corner');
  assert.deepEqual(designSize(corner), [6, 6]); assert.deepEqual(corner.parts, vine.corner!.parts); for (const [c, s] of borderStones(vine)) assert.equal(corner.stones[c], s);
  const next = withPanel(vine, 'corner', { ...corner, stones: { ...corner.stones, G: 'nero', Q: 'rosa' }, parts: [{ t: 'disc', c: [0, 0], r: 1.5, s: 'Q' }] });
  assert.equal(next.id, 'flower-vine-edited'); assert.equal(withPanel(next, 'corner', panelOf(next, 'corner')).id, next.id); assert.deepEqual(next.repeat.parts, vine.repeat.parts); assert.equal(next.repeat.stones.G, 'nero'); assert.equal(borderStones(next).get('Q'), 'rosa');
  assert.equal(vine.repeat.stones.G, 'verde', 'the one it came from is left alone');
  // In the job, stones that stay the same keep the material chosen for them.
  const { job, layer } = floor(vine), fill = layer.fill as Extract<BorderLayer['fill'], { type: 'inlay' }>, chosen = { ...layer, fill: { ...fill, stones: fill.stones.map(s => s.code === 'B' ? { ...s, material: 'charcoal-matte-12x24' } : s) } };
  const made = redrawnBorder(chosen, next, job.materials), stones = (made.fill as typeof fill).stones, of = (c: string) => stones.find(s => s.code === c)!.material;
  assert.equal(of('B'), 'charcoal-matte-12x24'); assert.notEqual(of('G'), fill.stones.find(s => s.code === 'G')!.material); assert.equal(stones.length, borderStones(next).size);
  const after = checkJob({ ...job, layers: [{ ...layer, fill: made.fill }], materials: [...job.materials, ...made.materials] }), { pieces } = layoutSurface(after, 's').layers[0], dots = pieces.filter(p => p.material.id === of('Q'));
  assert.equal(dots.length, 4); near(dots[0].area, Math.PI * (inches(1.5) - layer.joint / 2) ** 2, 40, 'one dot in each corner');
});

test('a border is drawn from nothing: the repeat first, then a corner', () => {
  const empty = blankBorder(8, 4), { job, layer } = floor(empty); assert.equal(layer.width, inches(4)); assert.ok(layoutSurface(job, 's').layers[0].pieces.length >= 4);
  const line = { t: 'shape' as const, p: [[-5, 0.5], [5, 0.5], [5, 1], [-5, 1]] as [number, number][], s: 'V' }, repeat = withPanel(empty, 'repeat', { ...panelOf(empty, 'repeat'), parts: [line] });
  assert.equal(repeat.id, 'my-border', 'a new one was never rated'); assert.equal(repeat.corner, null);
  const start = panelOf(repeat, 'corner'); assert.deepEqual([designSize(start), start.parts.length], [[4, 4], 0]);
  const both = withPanel(repeat, 'corner', { ...start, parts: [{ ...line, p: [[-3, 0.5], [0.5, 0.5], [0.5, -3], [1, -3], [1, 1], [-3, 1]] }] }); assert.deepEqual(readBorders(JSON.stringify(both)), [both]); // as a file, and back
  // The line now runs all the way round: 60 x 48 in, 4 in from the edge; it is half an inch wide and its outside lies 5 in from the edge.
  const l = { ...floor(both).layer, inset: inches(4) }, dark = l.fill.type === 'inlay' ? l.fill.stones.find(s => s.code === 'V')!.material : '', done = layoutSurface(checkJob({ ...floor(both).job, layers: [l] }), 's').layers[0].pieces.filter(p => p.material.id === dark), b = bounds(done.map(p => p.shape.outer));
  near(b.x0, inches(5), 1); near(b.x1, inches(55), 1); near(b.y0, inches(5), 1); near(b.y1, inches(43), 1);
  const ring = 50 * 38 - 49 * 37; near(done.reduce((t, p) => t + p.area, 0) / inches(1) ** 2, ring, ring * 0.08);
  assert.throws(() => withPanel(both, 'corner', { ...start, canvas: { rect: [5, 5] } }), /must be a square 4 in wide/);
});

test('a panel of a border is shown cut off straight, with its narrow parts in red', () => {
  for (const b of borders) for (const which of ['repeat', 'corner', 'turn'] as const) {
    const { layer } = floor(b), p = panelOf(b, which), [w, h] = designSize(p), shown = piecesOf(layer, p), box = bounds(shown.map(x => x.rings[0]));
    near(box.x1 - box.x0, w - 1 / 32, 0.002, `${b.id} ${which}`); near(box.y1 - box.y0, h - 1 / 32, 0.002); assert.ok(shown.reduce((t, x) => t + ringArea(x.rings[0]), 0) > 0.8 * area([poly([[0, 0], [w, 0], [w, h], [0, h]])]));
    assert.equal(shown.filter(x => x.weak).length, 0, `${b.id} ${which}`);
  }
  // A dot 2 in wide that sticks out over the end of the repeat but for a tenth of an inch: what is left of it there is red.
  const { layer } = floor(borders[0]), plain = panelOf(borders[0], 'repeat'), over = (x: number) => piecesOf(layer, { ...plain, parts: [{ t: 'disc', c: [x, 0], r: 1, s: 'N' }] }).filter(p => p.stone === 'N').map(p => p.weak);
  assert.deepEqual([over(4.9), over(4.3)], [[true], [false]]);
  assert.ok(readDesigns(JSON.stringify(panelOf(borders[0], 'corner'))).length === 1);
});
