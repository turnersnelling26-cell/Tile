// Large porcelain panels: what counts as one, where the seams go, what is cut from which panel, and how the veins meet.
import test from 'node:test';
import assert from 'node:assert/strict';
import type { FieldLayer, Job } from '../src/core/job.ts';
import { openProblems, narrowPieces } from '../src/core/checks.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { facePart, fromLeft, isPanel, panelPlans, panelsToOrder, panelWeight, peopleFor, planSeams, seamWords, settingOrder } from '../src/core/panels.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { jobTakeoff } from '../src/core/takeoff.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { rect } from '../src/core/geometry.ts';

const near = (a: number, b: number, by = 0.5) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
/** A shower of three walls in panels of 1200 x 2400: 900 at each side, 1500 at the back, 2400 high, set without gaps or joints so that numbers can be worked out by hand. */
function shower(more: Partial<FieldLayer> = {}, size: [number, number] = [1200, 2400]): Job & { layers: FieldLayer[] } {
  const j = newJob('t', 'T', 'mm') as Job & { layers: FieldLayer[] }, m = j.materials[0]; Object.assign(m, { size, thickness: 6, sheet: null, veins: { amount: 40, clouds: 20, spacing: 300, color: '#888888' } });
  j.rules = { ...j.rules, minPiece: 50, wastePercent: 10 };
  const at = (x: number, y: number, turnDeg: number) => ({ x, y, z: 0, turnDeg, tiltDeg: 90 });
  j.surfaces = [{ ...newSurface('left', 'Left wall', 'wall', 900, 2400), place: at(0, 0, 90) }, { ...newSurface('back', 'Back wall', 'wall', 1500, 2400), place: at(0, 900, 0) }, { ...newSurface('right', 'Right wall', 'wall', 900, 2400), place: at(1500, 900, -90) }];
  j.layers = j.surfaces.map(s => ({ ...newField(s.id, `Tile, ${s.name}`, s.id), material: m.id, pattern: { type: 'grid' }, joint: 3, edgeJoint: 0, origin: [0, 0], ...more }));
  return j;
}
const seams = (j: Job, id: string, ...rest: Parameters<typeof planSeams> extends [unknown, unknown, ...infer R] ? R : never) => planSeams(j, j.layers.find(l => l.id === id) as FieldLayer, ...rest)!;
const set = (j: Job, id: string, patch: Partial<FieldLayer>) => { j.layers = j.layers.map(l => l.id === id ? { ...l, ...patch } as FieldLayer : l); };

test('a square metre makes a panel, its weight and the hands it takes follow the maker', () => {
  const m = shower().materials[0];
  assert.ok(isPanel(m)); assert.ok(!isPanel({ ...m, size: [610, 1219] })); assert.ok(isPanel({ ...m, size: [1000, 1000] })); assert.ok(!isPanel({ ...m, type: 'stone' }));
  near(panelWeight(m, 304.8 ** 2) / 0.45359237, 2.92, 0.001); near(panelWeight({ ...m, thickness: 12 }, 304.8 ** 2) / 0.45359237, 5.84, 0.001);
  assert.equal(peopleFor(m), 2); assert.equal(peopleFor({ ...m, thickness: 12 }), 3);
});

test('seams go where the fewest panels do, without a sliver, or in the middle', () => {
  const j = shower(), s = seams(j, 'back');
  assert.equal(s.panels, 2); near(s.at[0][0], 748.5); near(s.least, 748.5); assert.equal(seamWords(s, 'mm'), '1 upright seam, 748.5 mm from the left; no level seam');
  assert.equal(seams(j, 'left').panels, 1);
  // A long low wall takes one panel on its side.
  j.surfaces.push(newSurface('low', 'Backsplash', 'wall', 2300, 500)); j.layers.push({ ...j.layers[0], id: 'low', surface: 'low' }); const low = seams(j, 'low');
  assert.equal(low.panels, 1); assert.equal(low.patch.rotationDeg, 90); set(j, 'low', low.patch); assert.equal(layoutSurface(j, 'low').layers[0].pieces.length, 1);
});

test('a niche decides: beside the seam, or a seam at its side', () => {
  const j = shower(); j.surfaces[1].openings = [{ ...newOpening('n', 'Niche', 'niche', 600, 1100, 300, 300) }];
  const s = seams(j, 'back'); assert.deepEqual(s.through, []); set(j, 'back', s.patch);
  const back = () => { const l = layoutSurface(j, 'back'); return openProblems(j, j.surfaces[1], l, narrowPieces(j, l)); };
  assert.ok(!back().some(p => /seam between panels/.test(p)), back().join('\n'));
  const mid = seams(j, 'back', 'middle'); assert.deepEqual(mid.through, ['Niche']); set(j, 'back', mid.patch); assert.ok(back().some(p => /seam between panels runs through Niche/.test(p)));
  const side = seams(j, 'back', 'niche'); assert.ok([598.5, 898.5].some(x => Math.abs(side.at[0][0] - x) < 0.01), String(side.at[0])); set(j, 'back', side.patch); assert.ok(!back().some(p => /seam between/.test(p)));
  j.surfaces[1].openings = []; assert.equal(planSeams(j, j.layers[1], 'niche'), null);
});

test('pieces of all walls share panels, and the buying list has them so', () => {
  const j = shower(); set(j, 'back', { origin: [0, 0] }); // 1200 and a strip of 297
  const [free] = panelPlans(j); assert.equal(free.single, 4); assert.equal(free.panels.length, 4); // 900 + 297 + the saw is more than 1200
  j.surfaces[1].outline = rect(0, 0, 1480, 2400); // a strip of 277 goes beside 900
  const [p] = panelPlans(j);
  assert.equal(p.panels.length, 3); assert.equal(p.single, 4); assert.equal(panelsToOrder(j, p), 4);
  const line = jobTakeoff(j).items.find(i => i.material === j.materials[0])!; assert.equal(line.used, 3); assert.equal(line.need, 4); assert.match(line.notes.join(' '), /3 whole panels as laid out/);
  // Mortar for the wall and for the back of the panel; tile of ordinary size counts once.
  const bed = () => { const k = structuredClone(j), t = { ...k.materials[0], id: 'bed', type: 'mortar', pack: { kind: 'bag', area: 9e6 } } as unknown as Job['materials'][number]; k.materials.push(t); for (const l of k.layers) l.mortar = 'bed'; return k; };
  const twice = jobTakeoff(bed()).items.find(i => i.material.id === 'bed')!, walls = (900 * 2 + 1480) * 2400; assert.ok(Math.abs(twice.used / walls - 2) < 0.01, `${twice.used / walls}`); assert.match(twice.notes.join(' '), /count twice/);
  const plain = bed(); plain.materials[0].size = [600, 600]; const once = jobTakeoff(plain).items.find(i => i.material.id === 'bed')!; assert.ok(Math.abs(once.used / walls - 1) < 0.01); assert.doesNotMatch(once.notes.join(' '), /twice/);
  assert.deepEqual(settingOrder(j, p).map(x => x.surface.id), ['left', 'back', 'back', 'right']);
  for (const x of p.panels) for (const a of x.pieces) { assert.ok(a.box.x0 > -0.5 && a.box.x1 < 1200.5 && a.box.y1 < 2400.5); for (const b of x.pieces) if (a !== b) assert.ok(a.box.x1 + 4.8 < b.box.x0 || b.box.x1 + 4.8 < a.box.x0 || a.box.y1 + 4.8 < b.box.y0 || b.box.y1 + 4.8 < a.box.y0); }
});

test('where veins meet a piece keeps its place, and a book match takes two faces', () => {
  const j = shower({ panels: { veins: 'book', first: 0 } }); set(j, 'back', seams(j, 'back').patch);
  const [p] = panelPlans(j); assert.ok(p.kept); assert.deepEqual([...new Set(p.panels.map(x => x.face))].sort(), ['A', 'B']); for (const x of p.panels.flatMap(x => x.pieces)) assert.ok(!x.quarter);
  // At the seam both panels show the same spot of the slab, mirrored.
  const l = j.layers[1], m = j.materials[0], [a, b] = layoutSurface(j, 'back').layers[0].pieces.toSorted((p, q) => p.whole[0][0] - q.whole[0][0]).map(p => facePart(l, m, p.whole)!);
  assert.equal(a.mirror, null); near(b.mirror!, 1200); assert.equal(a.u, b.u); assert.equal(a.v, b.v);
  assert.equal(facePart({ ...l, panels: undefined }, m, [[0, 0], [1200, 0], [1200, 2400], [0, 2400]]), null);
  // Running on: the next panel starts where the last one ended.
  const f = (x: number) => facePart({ ...l, origin: [0, 0], panels: { veins: 'flow', first: 0 } }, m, rect(x, 0, 1200, 2400))!; near(f(1203).v - f(0).v, -1.2, 0.001); near(f(1203).u, f(0).u, 0.001);
});

test('round a corner the rest of the panel goes on, from the same panel', () => {
  const j = shower({ panels: { veins: 'flow', first: 0 } }), l = j.layers[1]; assert.equal(fromLeft(j, l)?.id, 'left'); assert.equal(fromLeft(j, j.layers[2])?.id, 'back'); assert.equal(fromLeft(j, j.layers[0]), null);
  const s = seams(j, 'back', 'corner'); near(s.at[0][0], 295); set(j, 'back', s.patch); assert.equal(j.layers[1].panels?.first, 0);
  const [p] = panelPlans(j), first = p.panels.find(x => x.pieces.some(y => y.surface.id === 'left'))!; assert.deepEqual(first.pieces.map(x => x.surface.id), ['left', 'back']);
  const again = readJob(writeJob(j)); assert.deepEqual((again.layers[1] as FieldLayer).panels, { veins: 'flow', first: 0 });
});

test('a panel entered long side first gives the same plan, on end', () => {
  const j = shower({ rotationDeg: 90, origin: [1200, 0] }, [2400, 1200]), k = shower(); for (const x of [j, k]) x.surfaces[0].openings = [newOpening('n', 'Niche', 'niche', 200, 1100, 300, 300)];
  const told = (x: Job) => panelPlans(x).map(p => [p.size, p.panels.map(q => q.pieces.map(r => [r.surface.id, ...Object.values(r.box).map(Math.round), ...r.holes.flatMap(h => Object.values(h.box).map(Math.round))]))]); assert.deepEqual(told(j), told(k));
  const s = seams(j, 'back'); assert.equal(s.patch.rotationDeg, 90); near(s.at[0][0], 748.5);
});

test('holes and cut-outs are named with their corners, a joint too narrow is a problem', () => {
  const j = shower({ joint: 1 }); j.surfaces[0].openings = [newOpening('n', 'Niche', 'niche', 200, 1100, 300, 300)]; const l = layoutSurface(j, 'left');
  const [h] = panelPlans(j)[0].panels.flatMap(p => p.pieces).find(p => p.surface.id === 'left')!.holes; assert.equal(h.kind, 'cut-out'); assert.equal(h.corners, 4); assert.equal(h.opening?.name, 'Niche'); near(h.box.x0, 200); near(h.box.y1, 1400);
  assert.ok(openProblems(j, j.surfaces[0], l, []).some(p => /ask for at least/.test(p)));
});
