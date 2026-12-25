// The shower builder: its surfaces must close up, face inwards and drain, whatever the drain, curb and bench.
import test from 'node:test';
import assert from 'node:assert/strict';
import { area, bounds, ringArea, type Point } from '../src/core/geometry.ts';
import { findings } from '../src/core/findings.ts';
import { checkJob, type Surface } from '../src/core/job.ts';
import { buildShower, fallOf, newShower, tooLevel, type Shower, type Side } from '../src/core/shower.ts';
import { meetings } from '../src/core/sides.ts';
import { newJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { tileable, toRoom, type Vec3 } from '../src/core/surface.ts';

const near = (a: number, b: number, tolerance: number, what = '') => assert.ok(Math.abs(a - b) <= tolerance, `${what} ${a} is not ${b}`);
const minus = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const base: Shower = { ...newShower('mm', 2), width: 1500, depth: 900, height: 2100, niches: [{ wall: 'back', across: 500, up: 1100, width: 350, height: 300, depth: 90 }] };
const linear = (along: Side): Shower['drain'] => ({ type: 'linear', along, length: 5000, width: 65 });
const point: Shower['drain'] = { type: 'point', fromLeft: 600, fromBack: 400, size: 100 };

/** Every mix of drain, bench and curb, with the linear drain cut to the side it is on. */
const all: [string, Shower][] = [];
for (const drain of [linear('back'), linear('front'), linear('left'), linear('right'), point]) for (const bench of [null, 'back', 'left', 'right'] as const) for (const curb of [base.curb, null]) {
  const s: Shower = { ...base, drain, curb, bench: bench && { along: bench, depth: 300, height: 450 } };
  if (drain.type === 'linear') {
    const across = drain.along === 'back' || drain.along === 'front';
    s.drain = { ...drain, length: across ? 1500 - (bench === 'left' || bench === 'right' ? 300 : 0) : 900 - (bench === 'back' ? 300 : 0) };
  }
  // A niche in each wall that is clear of the bench.
  s.niches = (['back', 'left', 'right'] as const).map(wall => ({ ...base.niches[0], wall, across: wall === 'back' ? 500 : 350 }));
  all.push([`${drain.type === 'linear' ? 'linear drain at the ' + drain.along : 'point drain'}, ${bench ? 'bench at the ' + bench : 'no bench'}, ${curb ? 'curb' : 'no curb'}`, s]);
}
type Edge = [Vec3, Vec3];
const edges = (s: Surface): Edge[] => [s.outline, ...s.openings.map(o => o.outline)].flatMap(r => r.map((p, i): Edge => [toRoom(s, p), toRoom(s, r[(i + 1) % r.length])]));
function toEdge(p: Vec3, [a, b]: Edge): number {
  const ab = minus(b, a), t = Math.max(0, Math.min(1, dot(minus(p, a), ab) / (dot(ab, ab) || 1)));
  return Math.hypot(...minus(p, [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t]));
}

test('every surface meets its neighbours, for every drain, bench and curb', () => {
  for (const [name, s] of all) {
    const { surfaces, problems } = buildShower(s), front = -s.depth - (s.curb?.width ?? 0);
    assert.deepEqual(problems, [], name);
    for (const x of surfaces) for (const e of edges(x)) for (const t of [0.07, 0.5, 0.93]) {
      const p = e[0].map((v, i) => v + (e[1][i] - v) * t) as Vec3;
      // Left open on purpose: the tops of the walls and the whole entrance.
      if (Math.abs(p[2] - s.height) < 0.01 || Math.abs(p[1] - front) < 0.01) continue;
      if (x.openings.some(o => o.type === 'drain' && edges({ ...x, outline: o.outline, openings: [] }).some(d => toEdge(p, d) < 0.01))) continue;
      const gap = Math.min(...surfaces.filter(o => o !== x).flatMap(edges).map(o => toEdge(p, o)));
      assert.ok(gap < 0.01, `${name}: ${x.name} is ${gap.toFixed(2)} mm from its neighbour at ${p.map(v => v.toFixed(0))}`);
    }
  }
});

test('every surface is seen from inside the shower', () => {
  const s: Shower = { ...base, drain: point, bench: { along: 'left', depth: 300, height: 450 } }, eye: Vec3 = [675, -500, 1250];
  for (const x of buildShower(s).surfaces) {
    const o = toRoom(x, x.outline[0]), towards = dot(minus(toRoom(x, x.outline[0], 1), o), minus(eye, o));
    assert.equal(towards > 0, !/curb, outside|bench end/.test(x.name), x.name);
  }
});

test('water anywhere on the floor runs to the drain', () => {
  const inside = (r: Point[], [x, y]: Point) => r.every((p, i) => { const q = r[(i + 1) % r.length]; return (q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0]) > -0.01 * Math.hypot(q[0] - p[0], q[1] - p[1]); });
  for (const [name, s] of all) {
    const pan = buildShower(s).surfaces.filter(x => x.type === 'floor').map(x => {
      const plan = (r: Point[]) => r.map(p => toRoom(x, p).slice(0, 2) as Point), [a, b] = [toRoom(x, [0, 0]), toRoom(x, [0, -1])], run = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return { ring: plan(x.outline), drains: x.openings.map(o => plan(o.outline)), down: [(b[0] - a[0]) / run, (b[1] - a[1]) / run] as Point, fall: (a[2] - b[2]) / run };
    });
    if (s.drain.type === 'point') pan.push({ ring: [], drains: [[[550, -450], [650, -450], [650, -350], [550, -350]]], down: [0, 0], fall: 0 });
    assert.ok(pan.every(f => !f.ring.length || f.fall > 0.0199), `${name}: falls ${pan.map(f => f.fall)}`);
    let tried = 0;
    for (let x = 7; x < 1500; x += 97) for (let y = -893; y < 0; y += 89) {
      let p: Point = [x, y];
      if (!pan.some(f => f.ring.length && inside(f.ring, p))) continue; // under the bench, or in the drain
      tried++;
      let reached = false;
      for (let step = 0; step < 1000 && !reached; step++) {
        reached = pan.some(f => f.drains.some(d => inside(d, p)));
        const f = pan.find(q => q.ring.length && inside(q.ring, p));
        if (!reached) { assert.ok(f, `${name}: water from ${x}, ${y} left the floor at ${p}`); p = [p[0] + f.down[0] * 3, p[1] + f.down[1] * 3]; }
      }
      assert.ok(reached, `${name}: water from ${x}, ${y} stopped at ${p}`);
    }
    assert.ok(tried > 50);
  }
});

test('sizes worked out by hand', () => {
  // Drain along the back, 900 deep at 2%: the floor drops 18 mm, and is a little longer than the plan.
  const { surfaces, falls } = buildShower({ ...base, drain: { ...linear('back'), length: 1500 } as Shower['drain'] }), get = (n: string) => surfaces.find(x => x.name === `Shower ${n}`)!;
  const floor = get('floor');
  near(area(tileable(floor)), 1500 * (900 * Math.hypot(1, 0.02) - 65), 1);
  near(toRoom(floor, [0, 0])[2], -18, 1e-6);
  near(fallOf(floor)!, 2, 1e-9); assert.deepEqual(falls, [2, 2]);
  // Back wall: 2100 above the entrance and 18 below it. Niche taken out.
  near(area(tileable(get('back wall'))), 1500 * 2118 - 350 * 300, 1);
  // Left wall: over the curb from its top (102.5 outside, 100 inside) and over the floor from its slope.
  near(area(tileable(get('left wall'))), 125 * (2100 - 101.25) + 900 * (2100 + 9), 1);
  near(area(tileable(get('niche, back'))), 350 * (300 - 1.8), 0.1);
  near(area(tileable(get('niche, left'))), 90 * (300 - 0.9), 0.1);
  // Point drain: edges level, longest side 1500 - 600 - 50 = 850 at 2% drops 17 mm; the shortest is 350.
  const p = buildShower({ ...base, drain: point });
  near(p.falls[0], 2, 1e-9); near(p.falls[1], 17 / 350 * 100, 1e-9);
  near(toRoom(p.surfaces.find(x => x.name === 'Shower drain')!, [0, 0])[2], -17, 1e-6);
});

test('a shower elsewhere and turned is the same shower, and fits in a job file', () => {
  const s = { ...base, drain: point, bench: { along: 'right', depth: 300, height: 450 } as const }, here = buildShower(s).surfaces;
  const there = buildShower({ ...s, place: { x: 2000, y: -700, z: 150, turnDeg: 120 } }, here.map(x => x.id)).surfaces, a = 120 * Math.PI / 180;
  here.forEach((x, i) => x.outline.forEach(p => {
    const [u, v, z] = toRoom(x, p), q = toRoom(there[i], p);
    near(Math.hypot(q[0] - (2000 + u * Math.cos(a) - v * Math.sin(a)), q[1] - (-700 + u * Math.sin(a) + v * Math.cos(a)), q[2] - z - 150), 0, 1e-4, x.name);
  }));
  const job = newJob('t', 'T', 'mm');
  job.surfaces = [...here, ...there];
  assert.deepEqual(checkJob(job).surfaces, job.surfaces); // also refuses an id used twice
});

test('what cannot be built, or needs thought, is said', () => {
  const says = (patch: Partial<Shower>, words: RegExp) => assert.match([...buildShower({ ...base, ...patch }).problems, 'none'].join(' '), words);
  says({ width: 0 }, /more than zero/);
  says({ drain: linear('back') }, /longer than the side/);
  says({ drain: { ...point, fromBack: 30 } as Shower['drain'] }, /drain is not inside/);
  says({ bench: { along: 'back', depth: 950, height: 450 } }, /leaves no floor/);
  says({ bench: { along: 'back', depth: 300, height: 90 } }, /higher than the curb/);
  says({ niches: [{ ...base.niches[0], across: 1400 }] }, /back wall: Niche 1/);
  says({ walls: { back: false, left: true, right: true } }, /no back wall/);
  assert.match(buildShower({ ...base, drain: { type: 'linear', along: 'back', length: 900, width: 65 } }).notes.join(), /stops short/);
});

test('a wet floor that is too level is reported against the limit the user set', () => {
  const job = newJob('t', 'T', 'mm'), floor = (fall: number) => buildShower({ ...base, fall }).surfaces[0];
  assert.equal(tooLevel(job, floor(2)), null);
  assert.match(tooLevel(job, floor(1.5))!, /falls 1.5%. Your limit is 2%/);
  assert.equal(tooLevel(job, { ...floor(0), wet: false }), null);
  job.rules.minFall = 1;
  assert.equal(tooLevel(job, floor(1.5)), null);
});

test('a curb runs on along an open side, mitered at the corner, with the back wall standing on its end', () => {
  const s = { ...newShower('in', 2), width: inches(42), depth: inches(36), walls: { back: true, left: true, right: false }, drain: { type: 'point' as const, fromLeft: inches(21), fromBack: inches(18), size: inches(4) }, curb: { height: inches(6), width: inches(4.5), round: { right: true } } };
  const built = buildShower(s), of = (name: string) => built.surfaces.find(x => x.name === `Shower ${name}`)!, wide = (name: string) => { const b = bounds([of(name).outline]); return (b.x1 - b.x0) / 25.4; };
  assert.deepEqual(built.problems, []); assert.match(built.notes.join(' '), /runs on along the open side/);
  // By hand: outside 42 + 4 1/2 across and 36 + 4 1/2 deep; the top of each run is a trapezoid of its inner and outer length.
  for (const [name, inch] of [['back wall', 46.5], ['curb, outside', 46.5], ['curb, inside', 42], ['curb right, inside', 36], ['curb right, outside', 40.5]] as const) assert.ok(Math.abs(wide(name) - inch) < 0.01, `${name}: ${wide(name)}`);
  const up = Math.hypot(1, 0.02), flat = (name: string) => ringArea(of(name).outline) / 645.16;
  assert.ok(Math.abs(flat('curb, top') - (42 + 46.5) / 2 * 4.5 * up) < 0.01); assert.ok(Math.abs(flat('curb right, top') - (36 + 40.5) / 2 * 4.5 * up) < 0.01);
  // Both tops meet along the miter at one height.
  const job = { ...newJob('c', 'Corner', 'in'), surfaces: built.surfaces }, miter = meetings(job).filter(m => [m.one.surface.name, m.other.surface.name].sort().join() === 'Shower curb right, top,Shower curb, top');
  assert.equal(miter.length, 1); assert.ok(Math.abs(miter[0].length / 25.4 - 4.5 * Math.hypot(1, 1, 0.02)) < 0.01);
  assert.equal(findings(job, of('floor, back')).wrong.some(w => /floor is open/.test(w)), false);
  // Without it, the open side is told; with no curb at all it is meant to be open.
  const told = (curb: Shower['curb']) => { const j = { ...newJob('c', 'Corner', 'in'), surfaces: buildShower({ ...s, curb }).surfaces }; return j.surfaces.flatMap(x => findings(j, x).wrong).filter(w => /floor is open/.test(w)); };
  assert.equal(told({ height: inches(6), width: inches(4.5) }).length, 1); assert.match(told({ height: inches(6), width: inches(4.5) })[0], /open along 36 in, with neither a wall nor a curb/); assert.deepEqual(told(null), []);
});
