// Changing a drawing: every change is compared with the same change made to the shapes the engine draws.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { area, bounds, subtract, type Point, type Poly } from '../src/core/geometry.ts';
import { inlayDesign, readDesigns, type Part } from '../src/core/inlayDesign.ts';
import { blankDesign, change, freeCode, handlesOf, MOST_HANDLES, newPart, shapesOf, takeApart, TOOLS, withFewerPoints, withoutPoint, withPoint, type Change, type Shape, type Tool } from '../src/core/redraw.ts';

const near = (a: number, b: number, tolerance: number, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
const rib: Part = { t: 'rib', p: [[1, 1], [3, 0], [5, 2], { sp: [[4.5, 3], 0.3, 200] }], w: [0.5, 0.3], bead: 0.4, s: 'V' }, leaf: Part = { t: 'leaf', b: [1, 0], e: [4, 1.5], w: 1.2, bend: 0.2, lobes: 3, deep: 0.3, s: 'L', s2: 'M' };
const flower: Part = { t: 'flower', c: [2, -3], n: 5, r: 2, w: 1.1, rot: 20, s: 'F', s2: 'G', inner: 'I', center: 'C', cr: 0.5 }, shape: Part = { t: 'shape', p: [[0, 0], [3, 0], [3, 2], [1, 3]], holes: [[[1, 0.5], [2, 0.5], [2, 1]]], s: 'A' };
const all: Part[] = [rib, leaf, flower, { ...flower, pet: 'round' } as Part, shape, { t: 'shape', p: [[0, 0], [3, 0.5], [2, 2]], smooth: 1, s: 'A' }, { t: 'disc', c: [1, 2], r: 0.7, s: 'C' }, { t: 'ring', c: [-1, 2], r0: 0.7, r1: 1.2, s: 'C' }, { t: 'blob', c: [1, 1], rx: 2, ry: 1, rot: 30, wob: 0.001, s: 'B' },
  { t: 'leaf', b: [3, 40], e: [5, 60], w: 1, s: 'L', polar: 1 }, { t: 'group', items: [leaf, flower], at: [1, -2], rot: 25, sc: 0.8 }, { t: 'radial', n: 3, items: [leaf], half: [rib] }, { t: 'mirror', axis: 'x', items: [leaf] }, { t: 'mirror', axis: 'y', items: [flower] }];

/** The shapes of a stone as areas, moved by hand. */
const areaOf = (shapes: Shape[], stone: string, to: (p: Point) => Point): Poly[] => shapes.filter(s => s.stone === stone).flatMap(s => s.rings.map(r => { const o = r.map(to); return { outer: o, holes: [] }; }));
function same(a: Shape[], b: Shape[], to: (p: Point) => Point, what: string) {
  const stones = [...new Set(a.map(s => s.stone))];
  assert.deepEqual([...new Set(b.map(s => s.stone))].sort(), stones.sort(), what);
  for (const s of stones) {
    const p = areaOf(a, s, to), q = areaOf(b, s, x => x), size = area(q);
    // Curves are drawn with more or fewer points at another size, so edges differ by a hair. A hole counts as filled in both.
    near(area(subtract(p, q)) + area(subtract(q, p)), 0, 0.04 * size + 0.02, `${what}, stone ${s}:`);
  }
}

test('moved, turned, enlarged and flipped parts are drawn where the same change puts their shapes', () => {
  const changes: Change[] = [{ move: [2, -1] }, { turnDeg: 35, about: [1, 1] }, { size: 1.5, about: [0, 2] }, { flip: true, about: [2, 0] }, { flip: true, turnDeg: 70, size: 0.8, about: [1, -1], move: [0.5, 3] }];
  for (const p of all) for (const c of changes) {
    const { move = [0, 0], about = [0, 0], turnDeg = 0, size = 1, flip } = c, a = turnDeg * Math.PI / 180;
    const to = ([x, y]: Point): Point => { const u = (x - about[0]) * size * (flip ? -1 : 1), v = (y - about[1]) * size; return [about[0] + move[0] + u * Math.cos(a) - v * Math.sin(a), about[1] + move[1] + u * Math.sin(a) + v * Math.cos(a)]; };
    const made = change(p, c); same(shapesOf(p), shapesOf(made), to, `${p.t} ${JSON.stringify(c)}`);
    inlayDesign({ ...blankDesign(20, 20), stones: Object.fromEntries('VLMFGICAB'.split('').map(x => [x, 'crema'])), ground: 'A', parts: [made] }, 'd'); // still a part the format knows
  }
  assert.deepEqual(change(change(rib, { flip: true }), { flip: true }), rib);
  assert.deepEqual(change(rib, {}), rib);
});

test('taking a group or a repeat apart leaves everything where it was', () => {
  for (const p of all.filter(x => ['group', 'radial', 'mirror'].includes(x.t))) {
    const parts = takeApart(p); assert.ok(parts.length > 1);
    same(shapesOf(p), parts.flatMap(shapesOf), x => x, p.t);
  }
  assert.equal(takeApart(all[11]).length, 9); assert.deepEqual(takeApart(rib), [rib]); // 3 leaves, and 3 stems with their mirror images
});

test('handles sit on the part, and dragging one changes only what it stands for', () => {
  assert.deepEqual(handlesOf(leaf).map(h => h.at), [[1, 0], [4, 1.5]]);
  assert.deepEqual(handlesOf(leaf)[1].set([5, 5]), { ...leaf, e: [5, 5] });
  assert.deepEqual((handlesOf(rib)[3].set([4, 4]) as any).p[3], { sp: [[4, 4], 0.3, 200] });
  const [tip] = handlesOf(flower), big = tip.set([2, 1]) as any; // straight down on the screen, 4 from the middle
  assert.deepEqual([big.r, big.w, big.cr, big.rot], [4, 2.2, 1, 90]);
  const disc = handlesOf(all[6])[0]; assert.deepEqual((disc.set([1, 5]) as any).r, 3);
  for (const p of all) for (const h of handlesOf(p)) { const again = h.set(h.at); same(shapesOf(p), shapesOf(again), x => x, `${p.t} ${h.name}`); }
});

test('parts of the newest designs can be moved, and thinned out until their points can be dragged', () => {
  const [d] = readDesigns(readFileSync(new URL('../../inlay/designs/batch-006/candidates.json', import.meta.url), 'utf8')), many = d.parts.filter(p => (p.t === 'rib' || p.t === 'shape') && p.p.length > MOST_HANDLES);
  assert.ok(many.length > 10); let ready = 0;
  for (const p of many) {
    assert.deepEqual(handlesOf(p), []);
    const few = withFewerPoints(p, 0.03); if (handlesOf(few).length) ready++;
    const [a, b] = [p, few].map(x => bounds(shapesOf(x).flatMap(s => s.rings))); for (const k of ['x0', 'y0', 'x1', 'y1'] as const) near(a[k], b[k], 0.12, p.t);
    same(shapesOf(p), shapesOf(few), x => x, `${p.t} with ${(few as any).p.length} points`);
  }
  assert.ok(ready > many.length * 0.9, `${ready} of ${many.length}`);
});

test('a point goes into the line where it is nearest, and no line loses the points it needs', () => {
  const line: Part = { t: 'rib', p: [[0, 0], [4, 0], [4, 4]], w: 0.5, s: 'V' }, area: Part = { t: 'shape', p: [[0, 0], [4, 0], [4, 4]], s: 'A' };
  assert.deepEqual((withPoint(line, [4.1, 2]) as any).p, [[0, 0], [4, 0], [4.1, 2], [4, 4]]);
  assert.deepEqual((withPoint(line, [1.9, 2.1]) as any).p[1], [1.9, 2.1], 'a stem is open: there is no line from its end to its start');
  assert.deepEqual((withPoint(area, [2, 2.1]) as any).p, [[0, 0], [4, 0], [4, 4], [2, 2.1]], 'an outline is closed');
  assert.deepEqual((withoutPoint(line, 1) as any).p, [[0, 0], [4, 4]]);
  assert.equal(withoutPoint(withoutPoint(line, 1)!, 0), null); assert.equal(withoutPoint(area, 0), null);
  assert.equal(withPoint(leaf, [1, 1]), null); assert.equal(withPoint({ ...line, p: Array.from({ length: MOST_HANDLES }, (_, i): Point => [i, 0]) } as Part, [1, 1]), null);
});

test('every tool makes a part that is drawn where it was put', () => {
  const d = blankDesign(24, 18);
  for (const t of Object.keys(TOOLS) as Tool[]) {
    const p = newPart(t, [[2, 1], [5, 1], [5, 4]], 1.5, 'F'), b = bounds(shapesOf(p).flatMap(s => s.rings));
    inlayDesign({ ...d, parts: [p] }, 'd');
    assert.ok(b.x0 > 0 && b.y0 > -1.5 && b.x1 < 6 && b.y1 < 5 && b.x1 > b.x0 + 0.5, `${t} ${JSON.stringify(b)}`);
  }
  assert.equal(freeCode(d), 'A'); assert.equal(freeCode({ ...d, stones: Object.fromEntries('ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(c => [c, 'crema'])) }), 'A1');
});
