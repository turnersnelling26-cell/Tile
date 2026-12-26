// The corners of a niche without notches in the tile, its bands on a flat drawing, and the order in which surfaces are set.
import { resize } from '../src/core/fitted.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bounds } from '../src/core/geometry.ts';
import { guards } from '../src/core/fixtures.ts';
import { newPlan } from '../src/core/days.ts';
import { readJob, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { setOrder } from '../src/core/order.ts';
import { cornerProblems, corners, setCorner, trimsOf } from '../src/core/sides.ts';
import { circle, roundOf } from '../src/core/round.ts';
import { cutHole, holeState } from '../src/core/things.ts';
import { boardsOf } from '../src/install/boardSheet.ts';
import { inches } from '../src/core/units.ts';
import { wetPlan } from '../src/core/wet.ts';
import { packageHtml } from '../src/install/package.ts';
import { planned } from '../server/say.ts';
import { nicheSvg, openedNiches } from '../src/install/wetSheet.ts';

const sample = (name: string): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8')), fitted = sample('marble-bathroom');
/** With the niche 24 x 13 in, between the joints of the tile, and the tile where it was before both could be moved to meet: the sizes below were worked out by hand for it. */
const START: Record<string, [number, number]> = { 'shower-back-wall': [763.5875, 1193.04], 'shower-niche-sill': [0, -117.410086], 'shower-niche-top': [0, 0], 'shower-niche-back': [306.3875, 159.322] };
const placed = resize(fitted, 'shower-back-wall', 'niche', { x0: inches(18), y0: inches(46.72), x1: inches(42), y1: inches(59.72) }).job, bath: Job = { ...placed, layers: placed.layers.map(l => l.type === 'field' && START[l.surface] ? { ...l, origin: START[l.surface] } : l) };
const near = (a: number, b: number, off = 0.02) => assert.ok(Math.abs(a - inches(b)) < off * 25.4, `${(a / 25.4).toFixed(3)} is not ${b}`), find = (job: Job, id: string) => job.surfaces.find(s => s.id === id)!;
const pieces = (job: Job, id: string) => layoutSurface(job, id).layers.flatMap(l => l.pieces);

test('the tile round a niche is cut square: the sill fits between the sides, and the wall laps right into the upper corners', () => {
  // The niche is 24 x 13 in, 18 in from the left. Tile of 3/8 in on 1/8 in of mortar stands 1/2 in off its sides; 1/8 in of trim and a 1/8 in joint come off that.
  const [{ holes }] = layoutSurface(bath, 'shower-back-wall').layers[0].room, h = bounds(holes), hole = bounds([find(bath, 'shower-back-wall').openings.find(o => o.id === 'niche')!.outline]);
  assert.equal(holes[0].length, 4, 'a plain hole, without notches at its corners');
  near(h.x0, 18.25); near(h.x1, 41.75); near(hole.y1 - h.y1, 0.25); near(h.y0 - hole.y0, 0);
  // A piece at a corner of a rectangle has six corners, and none has more.
  const cut = pieces(bath, 'shower-back-wall').map(p => p.shape.outer.length); assert.ok(cut.every(n => n === 4 || n === 6)); assert.equal(cut.filter(n => n === 6).length, 4);
  // Sized to the joints, as the sample has it now, none of them has to be cut round a corner.
  assert.ok(pieces(fitted, 'shower-back-wall').every(p => p.shape.outer.length === 4));
  // The sill: 24 in less 1/2 in of tile and 1/8 in of joint at each end.
  const [sill, ...more] = pieces(bath, 'shower-niche-sill'), b = bounds([sill.shape.outer]); assert.equal(more.length, 0); assert.equal(sill.shape.outer.length, 4); near(b.x1 - b.x0, 22.75);
  // Trims meet in the corners and do not run on behind the tile.
  const trims = trimsOf(bath, find(bath, 'shower-back-wall')).flatMap(t => t.shapes.map(s => bounds([s.outer]))); assert.equal(trims.length, 3); assert.ok(trims.every(t => t.x0 > h.x0 && t.x1 < h.x1 && t.y1 < h.y1));
  const top = trims.find(t => t.x1 - t.x0 > inches(5))!; near(top.x1 - top.x0, 23.25);
  for (const s of bath.surfaces.filter(s => /niche|back-wall/.test(s.id))) assert.deepEqual(cornerProblems(bath, s), []);
});

/** As jobs were decided before 2026-12-25: the sill runs on under the sides of the niche. */
function underSides(): Job {
  let job = bath; const pick = (one: string, other: string) => corners(job).find(c => c.one.surface.id === `shower-niche-${one}` && c.other.surface.id === `shower-niche-${other}`)!.one;
  for (const side of ['left', 'right']) { job = { ...job, surfaces: setCorner(job, pick(side, 'sill'), 'stops') }; const open = pick('sill', side).side; job = { ...job, surfaces: job.surfaces.map(s => s.id !== 'shower-niche-sill' ? s : { ...s, edges: s.edges.map(e => e.side === open && !e.opening ? { ...e, against: false } : e) }) }; }
  return job;
}
test('a job whose sill was decided to run on under the sides keeps that', () => {
  const job = underSides(), b = bounds([pieces(job, 'shower-niche-sill')[0].shape.outer]); near(b.x1 - b.x0, 23.75);
  assert.equal(layoutSurface(job, 'shower-back-wall').layers[0].room[0].holes[0].length, 8, 'its front corners stand in the wall, so only there the tile is notched');
});

test('tile is set after what it stops against or laps over, and the lowest row after the floor', () => {
  for (const name of ['marble-bathroom', 'hill-country-shower', 'walk-in-shower', 'kitchen-backsplash', 'entryway', 'mural-wall']) {
    const job = sample(name), turns = setOrder(job), at = new Map(turns.flatMap((t, i) => t.part === 'lowest' ? [] : [[t.surface.id, i] as const]));
    assert.equal(at.size, new Set(job.layers.map(l => l.surface)).size, `${name}: every tiled surface once`);
    turns.forEach((t, i) => { assert.deepEqual(t.later, [], `${name}: ${t.surface.name}`); for (const s of t.to) assert.ok(at.get(s.id)! < i, `${name}: ${s.name} before ${t.surface.name}`); });
  }
  const names = setOrder(bath).map(t => `${t.surface.name}${t.part === 'all' ? '' : `, ${t.part}`}`), at = (n: string) => { const i = names.indexOf(n); assert.ok(i >= 0, n); return i; };
  assert.ok(at('Shower niche, left') < at('Shower back wall, upper') && at('Shower back wall, upper') < at('Shower niche, sill'));
  assert.ok(at('Shower right wall, upper') < at('Shower floor') && at('Shower floor') < at('Shower back wall, lowest') && at('Shower right wall, lowest') < at('Shower curb, inside') && at('Shower curb, inside') < at('Shower curb, top'));
});

test('surfaces that wait for each other in a ring are all listed once, and it is said where to hold a tile in place', () => {
  // The sill laps over the wall, the wall over the sides, and the sides stand on the sill.
  const job = underSides(), turns = setOrder(job), late = turns.filter(t => t.later.length); assert.equal(new Set(turns.map(t => `${t.surface.id}/${t.part}`)).size, turns.length); assert.equal(turns.length, setOrder(bath).length);
  assert.deepEqual(late.map(t => [t.surface.id, t.later.map(s => s.id)]), [['shower-niche-sill', ['shower-back-wall']]]);
  assert.match(packageHtml(job, 'December 25, 2026'), /Not set yet: hold a tile of it in place/);
});

test('the package has the order with its waits, and every band inside the niche on a drawing', () => {
  const html = packageHtml(bath, 'December 25, 2026'), plan = wetPlan(bath), [niche, ...more] = openedNiches(bath, plan); assert.equal(more.length, 0);
  assert.equal(html.split('data-turns=""').length - 1, 1); assert.match(html, /Order of setting the tile/); assert.match(html, /<td>Grouting<\/td>/); assert.match(html, /<td>Water in the shower<\/td>/);
  assert.deepEqual(niche.parts.map(p => p.role).sort(), ['back', 'left', 'right', 'sill', 'top']);
  // Each side is folded out by its depth of 3 1/2 in, and touches the back along its whole length.
  const b = niche.back.box; for (const p of niche.parts) if (p.role !== 'back') { const q = bounds(p.face.shape.map(s => s.outer.map(p.at))), [gap, deep] = { left: [b.x0 - q.x1, q.x1 - q.x0], right: [q.x0 - b.x1, q.x1 - q.x0], sill: [b.y0 - q.y1, q.y1 - q.y0], top: [q.y0 - b.y1, q.y1 - q.y0], back: [0, 0] }[p.role]; near(gap, 0, 0.1); near(deep, 3.5, 0.05); }
  const svg = nicheSvg(bath, plan, niche), here = new Set(plan.runs.filter(r => r.on.some(o => niche.parts.some(p => p.face === o.face))).map(r => r.label)); assert.ok(here.size >= 3);
  for (const label of here) { assert.match(svg, new RegExp(`data-run="${label}"`)); assert.match(svg, new RegExp(`>${label}</text>`)); }
  assert.ok(html.includes(svg));
});

test('the hole for a valve with a square guard is asked for square, on its wall and with the fixtures', () => {
  const [one, ...more] = guards(bath); assert.equal(more.length, 0); assert.equal(one.surface.id, 'shower-left-wall'); assert.match(one.text, /cut this hole square\. It has to take the plasterguard of the valve, 4 in × 4 in/);
  assert.equal(packageHtml(bath, 'December 25, 2026').split('cut this hole square').length - 1, 2);
  // Drawn square as well: in the wall, on its board and in the cut list. A trim put in by hand later gets a square one too, and one from before is still told to be cut square.
  assert.match(one.text, /It is drawn 4 in square/); const wall = bath.surfaces.find(s => s.id === one.surface.id)!, hole = wall.openings.find(o => o.name === 'Shower valve trim')!, r = roundOf(hole)!; assert.equal(r.square, true); assert.ok(Math.abs(r.d - 101.6) < 0.01);
  const out = boardsOf(bath).flatMap(p => p.surfaces).filter(x => x.surface.id === wall.id).flatMap(x => x.pieces.flatMap(p => p.cutOuts)).filter(c => c.name === hole.name); assert.ok(out.length && out.every(c => !c.round)); assert.ok(out.some(c => c.notch || Math.abs(c.width - 101.6) < 0.01 && Math.abs(c.height - 101.6) < 0.01));
  const before: Job = { ...bath, surfaces: bath.surfaces.map(s => s === wall ? { ...s, openings: s.openings.map(o => o === hole ? { ...o, outline: circle(r.at, r.d) } : o) } : s) }, valve = bath.things.find(t => t.kind === 'shower-valve')!; assert.match(guards(before)[0].text, /cut this hole square.*The drawing shows it round, 4 in across/);
  assert.equal(holeState(before, valve), 'here'); assert.deepEqual(roundOf(cutHole(before, valve).find(s => s.id === wall.id)!.openings.find(o => o.name === hole.name)!), r);
  assert.deepEqual(guards({ ...bath, parts: bath.parts.filter(p => p.fixture?.slot !== 'rough-valve') }), [], 'nothing without a valve that asks for it');
});

test('a program reads the order with the work plan', () => {
  const said = planned(bath, newPlan()); assert.match(said, /ORDER OF SETTING/); assert.match(said, /\d+\. Shower back wall, the lowest row: cut to Shower floor/);
});
