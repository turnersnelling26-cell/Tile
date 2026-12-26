// Tiled ceilings over showers and tubs: where they are, how they are boarded on joists, priced, and set before the walls.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { workGroups } from '../src/core/amounts.ts';
import { boardPlans, overheadOf, ruleOf } from '../src/core/boards.ts';
import { lookingUp, type Ceiling } from '../src/core/ceiling.ts';
import { framing } from '../src/core/framing.ts';
import { bounds, type Point } from '../src/core/geometry.ts';
import type { Job, Surface } from '../src/core/job.ts';
import { setOrder } from '../src/core/order.ts';
import { amountOfWork, noUsual, priceOf, startLabor, tileWork, workIn } from '../src/core/price.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { corners, decideCorners, edgeAt, meetings } from '../src/core/sides.ts';
import { buildSpace, newShape, type Tub } from '../src/core/spaces.ts';
import { newField, startedJob } from '../src/core/starter.ts';
import { isCeiling, toRoom } from '../src/core/surface.ts';
import { inches, SQFT_MM2 } from '../src/core/units.ts';
import { boardNotes, boardSvg } from '../src/install/boardSheet.ts';
import { ceilingWords, orderLines } from '../src/install/orderSheet.ts';
import { catalog } from '../server/catalog.ts';

const near = (a: number, b: number, most = 0.05, what = '') => assert.ok(Math.abs(a - b) <= most, `${what} ${a} is not ${b}`);
// 60 x 36 in inside, 84 in high, with a curb 5 in thick: the ceiling is 60 x 41 in.
const shower = (ceiling: Ceiling | null, more: Partial<Shower> = {}) => buildShower({ ...newShower('in', 2), ceiling, ...more });
const top = (s: Surface) => Math.max(...s.outline.map(p => toRoom(s, p)[2])), named = (all: Surface[], n: string) => all.find(s => s.name === `Shower ${n}`)!;
const tiled = (ceiling: Ceiling | null, more: Partial<Shower> = {}): Job => { const job = startedJob('t', 'T', 'in'), { surfaces } = shower(ceiling, more), laid: Job = { ...job, surfaces, layers: surfaces.map((s, i) => newField(`l${i}`, s.name, s.id)) }; return { ...laid, surfaces: decideCorners(laid) }; };
const built = (ceiling: Ceiling | null, change: object = {}, more: Partial<Shower> = {}): Job => { const job = tiled(ceiling, more); return assemble(job, catalog(), { ...startBuild(job), system: 'schluter', walls: 'studs', ...change }).job; };

test('off by default: the same surfaces as before', () => {
  assert.deepEqual(buildShower(newShower('in', 2)).surfaces, shower(null).surfaces); assert.ok(!shower(null).surfaces.some(isCeiling));
  const withNiche = shower(null, { niches: [{ wall: 'back', across: inches(20), up: inches(44), width: inches(24), height: inches(12), depth: inches(3.5) }] }).surfaces;
  assert.ok(withNiche.some(s => s.name.endsWith('niche, top') && s.place.tiltDeg === 180) && !withNiche.some(isCeiling), 'the top of a niche faces down too, but is no ceiling');
});

test('a level ceiling over the shower and its curb', () => {
  const { surfaces, problems } = shower({ towards: null, perFoot: 2 }), c = surfaces.find(isCeiling)!, b = bounds([c.outline]);
  assert.deepEqual(problems, []); assert.equal(c.type, 'other'); assert.equal(c.wet, true); assert.equal(c.place.tiltDeg, 180);
  near(b.x1 - b.x0, inches(60)); near(b.y1 - b.y0, inches(41));
  for (const p of c.outline) near(toRoom(c, p)[2], inches(84));
  near(toRoom(c, [100, 100], 10)[2], inches(84) - 10, 0.01, 'its face looks down');
});

test('a ceiling that falls to the back rises 6 5/6 in over 41 in at 2 in per foot, and the walls follow', () => {
  const { surfaces } = shower({ towards: 'back', perFoot: 2 }), c = surfaces.find(isCeiling)!, b = bounds([c.outline]);
  // 41 / 12 x 2 = 6.833 in; along the slope 41 x sqrt(1 + 1/36) = 41.566 in; atan(1/6) = 9.462 degrees, so 170.54.
  near(b.y1 - b.y0, inches(41.5655), 0.1); near(c.place.tiltDeg, 170.538, 0.001);
  near(top(named(surfaces, 'back wall')), inches(84)); for (const w of ['left wall', 'right wall']) near(top(named(surfaces, w)), inches(90.8333), 0.1, w);
  // The left wall is seen with the entrance at its left: high there, low at the back.
  const l = named(surfaces, 'left wall'), at = (x: number) => Math.max(...l.outline.filter(p => Math.abs(p[0] - x) < 0.1).map(p => toRoom(l, p)[2]));
  near(at(0), inches(90.8333), 0.1); near(at(inches(41)), inches(84), 0.1);
});

test('to every side: it touches every wall along its whole edge in an inside corner', () => {
  for (const towards of ['back', 'front', 'left', 'right'] as const) {
    const { surfaces, problems } = shower({ towards, perFoot: 2 }), job = { ...startedJob('t', 'T', 'in'), surfaces }, c = surfaces.find(isCeiling)!, met = meetings(job).filter(m => [m.one.surface, m.other.surface].includes(c));
    assert.deepEqual(problems, [], towards); assert.deepEqual(met.map(m => [m.corner, [m.one.surface, m.other.surface].find(s => s !== c)!.name]).sort(), [['inside', 'Shower back wall'], ['inside', 'Shower left wall'], ['inside', 'Shower right wall']], towards);
    const low = Math.min(...c.outline.map(p => toRoom(c, p)[2])), rise = towards === 'back' || towards === 'front' ? 41 / 6 : 10; near(low, inches(84)); near(top(c) - low, inches(rise), 0.1, towards);
    assert.ok(toRoom(c, [100, 100], 10)[2] < toRoom(c, [100, 100])[2], 'faces down');
    assert.equal(lookingUp(job, c), `Seen from below, looking up${towards === 'front' ? '.' : `, with Shower ${towards} wall at the bottom.`}`);
  }
  assert.match(shower({ towards: 'back', perFoot: 0 }).problems.join(), /more than 0/); assert.match(shower({ towards: 'back', perFoot: 1 }).notes.join(' '), /2 in per foot in a steam shower/);
});

test('over a tub, as far out as its side walls', () => {
  const tub = { ...newShape('tub', 'in') as Tub, past: inches(4), ceiling: { towards: 'front', perFoot: 1 } as Ceiling }, { surfaces, problems } = buildSpace({ name: 'Tub', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: tub }), c = surfaces.find(isCeiling)!;
  assert.deepEqual(problems, []); near(Math.min(...c.outline.map(p => toRoom(c, p)[2])), inches(84)); near(top(c), inches(84 + 34 / 12), 0.1); // 30 + 4 in deep
  near(top(surfaces.find(s => s.name === 'Tub back wall')!), inches(84 + 34 / 12), 0.1);
  assert.equal(meetings({ ...startedJob('t', 'T', 'in'), surfaces }).filter(m => m.corner === 'inside' && [m.one.surface, m.other.surface].includes(c)).length, 3);
});

test('its corners are decided: the ceiling runs behind, the walls stop against it, and it is set before them', () => {
  const job = tiled({ towards: 'back', perFoot: 2 }), c = job.surfaces.find(isCeiling)!, of = corners(job).filter(x => x.other.surface === c);
  assert.equal(of.length, 3); for (const x of of) { assert.equal(edgeAt(x.one).against, true); assert.equal(edgeAt(x.other).against, false); }
  const turns = setOrder(job), at = turns.findIndex(t => t.surface === c), walls = turns.flatMap((t, i) => t.surface.type === 'wall' ? [i] : []);
  assert.equal(at, 0); assert.ok(walls.every(i => i > at)); for (const i of walls) if (turns[i].part !== 'lowest') assert.ok(turns[i].to.includes(c)); assert.ok(!turns.some(t => t.later.length));
  assert.equal(ceilingWords(job).length, 2); assert.match(orderLines(job).at(-1)!, /hold up each large tile with a prop/); assert.deepEqual(ceilingWords(tiled(null)), []);
});

test('the board goes on joists: rows of screws 16 in apart, 6 in along them', () => {
  const job = built({ towards: null, perFoot: 2 }), x = boardPlans(job, workGroups(job)).flatMap(p => p.surfaces).find(x => isCeiling(x.surface))!;
  // 60 x 41 in: joists the short way, 16, 32 and 48 in from the left; the last one 12 in from the wall.
  assert.equal(x.joists, 'up'); assert.deepEqual(x.studs.map(s => +(s / 25.4).toFixed(2)), [16, 32, 48]); assert.deepEqual(x.loose, []);
  const cols = [...new Set(x.pieces.flatMap(p => p.screws.map(q => +(q[0] / 25.4).toFixed(2))))].sort((a, b) => a - b);
  for (const c of cols) assert.ok([0.5, 16, 32, 48, 59.5].some(v => Math.abs(v - c) < 0.6), `a row of screws at ${c} in has nothing behind it`);
  for (const p of x.pieces) for (const col of cols) { const ys = p.screws.filter(q => Math.abs(q[0] / 25.4 - col) < 0.02).map(q => q[1]).sort((a, b) => a - b); for (let i = 1; i < ys.length; i++) assert.ok(ys[i] - ys[i - 1] <= inches(6) + 40, `${ys[i] - ys[i - 1]} mm apart`); }
});

test('joists the other way: the same boards turned over, and one missed by a seam needs blocking', () => {
  const job = built({ towards: null, perFoot: 2 }), c = job.surfaces.find(isCeiling)!, turned = { ...job, build: { ...job.build!, boards: [{ surface: c.id, way: 'up' as const, first: inches(10) }] } }, x = boardPlans(turned, workGroups(turned)).flatMap(p => p.surfaces).find(x => x.surface.id === c.id)!;
  assert.equal(x.joists, 'across'); assert.equal(x.way, 'up'); assert.deepEqual(x.studs.map(s => +(s / 25.4).toFixed(2)), [10, 26]); // the next at 42 is past the 41 in
  for (const p of x.pieces) for (const [, v] of p.screws) assert.ok([0.5, 10, 26, 40.5].some(r => Math.abs(r - v / 25.4) < 0.6), `${v / 25.4}`);
  assert.match(boardSvg(turned, x), /data-stud=""/);
  near(x.pieces.reduce((n, p) => n + p.size[0] * p.size[1], 0) / SQFT_MM2, 60 * 41 / 144, 0.05, 'covered once');
});

test('the spacing on a ceiling is the maker’s where a page says it, and said to be unknown where none was read', () => {
  assert.deepEqual(['schluter-kerdi-board', 'laticrete-hydro-ban-board', 'usg-durock', 'jm-goboard'].map(p => overheadOf(ruleOf(p)).every), [6, 6, 6, 6]);
  for (const p of ['custom-wonderboard-lite', 'hardie-backer']) { assert.equal(overheadOf(ruleOf(p)).every, 8); assert.match(overheadOf(ruleOf(p)).says, /not known: ask the maker/); }
  const job = built({ towards: null, perFoot: 2 }), plans = boardPlans(job, workGroups(job)); assert.match(boardNotes(plans).join(' '), /Screws on the ceiling, .*: every 6 in\./);
  const flat = built(null); assert.ok(!boardNotes(boardPlans(flat, workGroups(flat))).join(' ').includes('ceiling'));
});

test('overhead work has its own labor line, and wall tile leaves it out', () => {
  const job = tiled({ towards: null, perFoot: 2 }), work = workIn(job), c = job.surfaces.find(isCeiling)!, plain = workIn(tiled(null));
  assert.equal(tileWork(c), 'walls'); near(work.ceilings / SQFT_MM2, 60 * 41 / 144, 0.3); assert.equal(plain.ceilings, 0);
  const of = (kind: 'walls' | 'ceilings', w = work) => amountOfWork({ id: 'x', text: '', of: kind, count: 0, per: 'sqft', rate: 1, optional: false }, w);
  assert.equal(of('ceilings'), 17.1); near(of('walls'), of('walls', plain), 0.11, 'the walls alone');
  const labor = startLabor(job, noUsual()); assert.ok(labor.some(l => l.of === 'ceilings' && l.text === 'Set ceiling tile')); assert.ok(!startLabor(tiled(null), noUsual()).some(l => l.of === 'ceilings'));
  const only = (kinds: string[]) => priceOf({ ...job, offer: { ...job.offer, labor: labor.filter(l => kinds.includes(l.of)).map(l => ({ ...l, rate: 10 })) } }).gaps.join(' ');
  assert.match(only(['walls']), /ceiling has no line of its own/); assert.doesNotMatch(only(['walls', 'ceilings']), /no line of its own/);
});

test('the framing knows the slope of the top plate', () => {
  const job = built({ towards: 'back', perFoot: 2 }), all = framing(job), left = all.find(x => x.surface.name === 'Shower left wall')!, back = all.find(x => x.surface.name === 'Shower back wall')!, ends = (t: Point[]) => [t[0], t.at(-1)!];
  const [a, b] = ends(left.top); near(a[1] - b[1], inches(41.5 / 6), 0.5); // from the curb to the bare studs of the back wall, half an inch behind its board
  const [p, q] = ends(back.top); near(p[1], q[1], 0.1);
});
