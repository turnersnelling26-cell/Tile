// Patterns pressed into tile stand out of its face in 3D, turned and cut as in the drawing; and what else of the pictures was put right with them: sealant in its own color, wide glass, sheet metal, brick of older jobs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Color, type Mesh, type MeshPhysicalMaterial } from 'three';
import { area, intersect, poly, type Point, type Poly, type Ring } from '../src/core/geometry.ts';
import type { Job, Material, Thing } from '../src/core/job.ts';
import { glassOpenings, withGlass } from '../src/core/glassOrder.ts';
import { USUAL_RELIEF } from '../src/core/looks.ts';
import { MOTIFS, motifOn } from '../src/core/motifs.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { newThing } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { bareMetal, firedClay, isBrick } from '../src/view/finish.ts';
import { pressedBy, pressedSolids } from '../src/view/pressed.ts';
import { buildScene } from '../src/view/scene.ts';
import { partsOf } from '../src/view/things.ts';

const box = (x0: number, y0: number, x1: number, y1: number): Ring => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], whole = box(100, 50, 300, 250);
const made = (more: Partial<Material> = {}): Material => ({ ...newMaterial('tile'), id: 'tile', name: 'Tile', size: [200, 200], thickness: 9, finish: 'textured', motif: { kind: 'half', colors: ['#e0d8cc', '#cbc3b7'] }, ...more }), dots = made({ motif: undefined, finish: 'gloss', bumps: 'dots', relief: { height: USUAL_RELIEF.dots.height, spacing: 50 } });
const inside = ([x, y]: Point, r: Ring) => r.reduce((yes, [ax, ay], i) => { const [bx, by] = r[(i + 1) % r.length]; return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !yes : yes; }, false);
/** The corners of the mesh of one piece in millimetres, its height over spots of the face, and that its triangles look the way their light says. */
function mesh(m: Material, shape: Poly, turn = 0) {
  const g = pressedSolids(m, [{ whole, shape, turn, color: [0.5, 0.5, 0.5] }], 0, 0.5), at = g.getAttribute('position'), n = g.getAttribute('normal'), index = [...g.index!.array], points = Array.from({ length: at.count }, (_, i) => [at.getX(i), at.getY(i), at.getZ(i)].map(v => v * 1000)), sides: number[][][] = []; let all = 0, wrong = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = index.slice(i, i + 3).map(k => points[k]), cross = [(b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]), (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])], l = Math.hypot(...cross); sides.push([a, b, c]);
    all += l; if (l > 0.5 && cross[0] * n.getX(index[i]) + cross[1] * n.getY(index[i]) + cross[2] * n.getZ(index[i]) < 0) wrong += l;
  }
  // Where a point of a pattern runs out, a sliver of its side can fold over; no more than that.
  assert.ok(points.flat().every(Number.isFinite)); assert.ok(wrong < 0.004 * all, `${wrong / all} of it looks the other way than its light: ${m.motif?.kind} ${turn}`);
  return { points, top: Math.max(...points.map(p => p[2])), high: (p: Point) => Math.max(0, ...sides.filter(t => inside(p, t.map(([x, y]) => [x, y] as Point))).map(t => Math.max(...t.map(q => q[2])))) };
}

test('only a pattern in the surface stands out, not one that is printed, on glass or on tiny tile', () => {
  assert.ok(pressedBy(made()) > 1); assert.equal(pressedBy(made({ finish: 'matte' })), 0); assert.ok(pressedBy(made({ finish: 'matte', name: 'Rhyme and Reason, ripple mix matte' })) > 1); assert.equal(pressedBy(made({ motif: undefined })), 0);
  assert.equal(pressedBy({ ...dots, type: 'glass', surface: 'glass' }), 0); assert.equal(pressedBy(made({ size: [25, 25] })), 0); assert.ok(pressedBy(made({ thickness: 4 })) <= 1.2);
  // The usual height of rounds is only a start for a shaded face; one that somebody typed counts.
  assert.ok(pressedBy(dots) > 1.5); assert.equal(pressedBy({ ...dots, relief: { height: 0.9, spacing: 50 } }), 0.9);
});

test('it stands where the flat drawing has the pattern, however the tile is turned and cut', () => {
  const m = made(), high = pressedBy(m), cut: Poly = { outer: box(100, 50, 230, 250), holes: [box(150, 100, 170, 120).reverse()] };
  for (const kind of ['half', 'ogee', 'waves', 'leaf', 'sun']) for (const turn of [0, 90, 270]) for (const shape of [{ outer: whole, holes: [] }, cut]) {
    const own = { ...m, motif: { ...m.motif!, kind } }, { points, top, high: at } = mesh(own, shape, turn), areas = motifOn(own, { whole, shape, cut: true, turn })!, why = `${kind} ${turn}`; assert.ok(Math.abs(top - high) < 1e-3, why);
    assert.ok(points.every(([x, y]) => x > 100 && x < 300 && y > 50 && y < 250), why);
    let right = 0, all = 0; for (let x = 103; x < 298; x += 7) for (let y = 53; y < 248; y += 7) { all++; if (at([x, y]) > 0 === areas.some(a => inside([x, y], a.shape.outer) && !a.shape.holes.some(h => inside([x, y], h)))) right++; } assert.ok(right / all > 0.97, `${why}: ${right} of ${all}`);
  }
  // Nothing hangs over a hole that is drilled through a round, or past a cut.
  const { points, top } = mesh(dots, cut); assert.ok(points.every(([x, y]) => x < 230 && !(x > 150.01 && x < 169.99 && y > 100.01 && y < 119.99))); assert.ok(top > 1.5 && top <= pressedBy(dots) + 1e-6);
});

test('every pattern covers as much of the tile as it does in the drawing, straight or askew, whole or cut: no hole is closed over', () => {
  const askew: Ring = [[200, 0], [341.42, 141.42], [200, 282.84], [58.58, 141.42]];
  for (const kind of Object.keys(MOTIFS)) for (const ring of [whole, askew]) for (const by of [box(0, 0, 400, 400), box(0, 90, 400, 400), box(123, 0, 400, 400)]) {
    const m = made({ motif: { kind, colors: ['#e0d8cc', '#cbc3b7', '#d0c8bb'] } }), [shape] = intersect([poly(ring)], [poly(by)]), g = pressedSolids(m, [{ whole: ring, shape, color: [1, 1, 1] }], 0, 0.1), at = g.getAttribute('position'), index = g.index!.array; let up = 0, all = 0;
    for (let i = 0; i < index.length; i += 3) { const [a, b, c] = [0, 1, 2].map(k => [at.getX(index[i + k]) * 1000, at.getY(index[i + k]) * 1000]), t = ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 2; up += t; all += Math.abs(t); }
    const want = motifOn(m, { whole: ring, shape, cut: true })!.reduce((t, a) => t + area([a.shape]), 0); assert.ok(Math.abs(up / want - 1) < 0.03 && all - up < 0.02 * want, `${kind}: ${up} of ${want}, ${all - up} folded`);
  }
});

const wall = (m: Material): Job => { const job = newJob('t', 'T', 'mm'); return { ...job, materials: [...job.materials, m], surfaces: [newSurface('wall', 'Wall', 'wall', 3000, 2400)], layers: [{ ...newField('field', 'Field', 'wall'), material: 'tile' }] }; }, named = (job: Job, name: string) => buildScene(job).scene.getObjectByName(name) as Mesh | undefined;
const reach = (m: Mesh) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox!.max.z * 1000; };
test('in a scene the pattern reaches the thickness of the tile, over a face and a joint that lie lower, and a wall stays light', () => {
  for (const m of [made(), dots]) {
    const job = wall(m), body = named(job, 'wall/field/tile')!, up = named(job, 'wall/field/tile/raised') ?? named(job, 'wall/field/tile/tile/raised')!; const bed = 'bed' in job.layers[0] ? (job.layers[0] as { bed: number }).bed : 0;
    assert.ok(Math.abs(reach(up) - bed - m.thickness) < 0.01); assert.ok(Math.abs(reach(up) - reach(body) - pressedBy(m)) < 0.01); assert.ok(reach(named(job, 'wall/field/grout')!) < reach(body)); assert.ok(up.geometry.index!.count / 3 < 200000);
  }
  assert.equal(named(wall(made({ finish: 'matte' })), 'wall/field/tile/raised'), undefined); assert.ok(named(wall(made({ finish: 'matte' })), 'wall/field/tile/motif'));
});

test('a movement joint has the color of its sealant and does not mirror the sun', () => {
  const job = wall(made({ motif: undefined })), black = { ...newMaterial('sealant'), id: 'black', color: '#1c1c1e' }; job.materials.push(black);
  job.surfaces[0].movementJoints = [{ id: 'up', runs: 'up', at: 1500, width: 10, sealant: 'black' }];
  const edge = named(job, 'wall/field/edge')!, at = edge.geometry.getAttribute('position'), color = edge.geometry.getAttribute('color'), dark = new Color(black.color).r, look = edge.material as MeshPhysicalMaterial; let joint = 0, rest = 0;
  for (let i = 0; i < at.count; i++) { const mid = Math.abs(at.getX(i) * 1000 - 1500) < 6 && at.getY(i) > 0.05 && at.getY(i) < 2.35; if (Math.abs(color.getX(i) - dark) < 1e-3) joint++; else { rest++; assert.ok(!mid, 'part of the joint in another color'); } }
  assert.ok(joint > 0 && rest > 0); assert.ok(look.roughness > 0.7);
});

const glass = (kind: Thing['kind'], w: number) => partsOf({ kind, size: [w, 60, 1930] }).filter(p => /rim/.test(p.name)).map(p => { p.geometry.computeBoundingBox(); const b = p.geometry.boundingBox!; return [b.min.x * 1000, b.max.x * 1000]; }).sort((a, b) => a[0] - b[0]);
test('a wide opening is closed by several panes of a size that is made, without a gap', () => {
  assert.equal(glass('glass-slider', 1500).length, 2);
  for (const [kind, w] of [['glass-slider', 2413], ['glass-door', 2413], ['glass-slider', 3600]] as const) {
    const all = glass(kind, w); assert.ok(all.length >= 3, `${kind} ${w}: ${all.length}`); assert.ok(Math.abs(all[0][0]) < 0.1 && Math.abs(all.at(-1)![1] - w) < 0.1); let to = 0; for (const [a, b] of all) { assert.ok(b - a < 1340, `${kind} ${w}: a pane of ${b - a}`); assert.ok(a - to < 4); to = Math.max(to, b); }
  }
  assert.ok(partsOf({ kind: 'glass-slider', size: [2413, 60, 1930] }).filter(p => /pull/.test(p.name)).length === 1);
});

test('a pane ordered from a glass shop takes the place of a ready door of another kind, and leaves glass that was drawn by hand', () => {
  const { surfaces } = buildShower(newShower('in', 2)), bare: Job = { ...newJob('g', 'G', 'in'), surfaces }, top = surfaces.find(s => s.name.endsWith('curb, top'))!, slider = { ...newThing(bare, 'glass-slider', top), part: 'door' }, seen = (things: Thing[], pane = inches(32)) => {
    const job = { ...bare, things }, all = glassOpenings(job); assert.ok(typeof all !== 'string' && all[0].there.length === 1); const ordered = { ...job, ...withGlass(job, all[0], { use: 'fixed', height: inches(76), pane, from: 0 }) };
    return [...new Set(buildScene(ordered).scene.children.flatMap(o => /^thing:(made-|glass|slider)/.test(o.name) ? [o.name.split('/')[0].slice(6, 11)] : []))]; };
  assert.deepEqual(seen([{ ...slider, id: 'glass-ready' }]), ['made-']); assert.deepEqual(seen([{ ...slider, id: 'glass-ready', part: undefined }]), ['glass']);
});

test('steel and brass are metal, paint is paint, and brick of an older job loses its grain', () => {
  for (const c of ['#b9bcbe', '#b48a4a', '#b9975b', '#b87333']) assert.ok(bareMetal(c, 'satin'), c); for (const c of ['#efe9dc', '#ffffff', '#1c1c1e', '#2f4a63', '#8fa58c', '#c9ab84']) assert.ok(!bareMetal(c, 'satin'), c); assert.ok(!bareMetal('#b9bcbe', 'matte'));
  const old = made({ motif: undefined, finish: 'matte', surface: 'matte', relief: { height: 0.8, spacing: 14 }, veins: { amount: 19, clouds: 60, spacing: 38, color: '#6d685f' } }); assert.ok(!isBrick(old) && isBrick(firedClay(old))); assert.equal(firedClay(dots), dots);
});
