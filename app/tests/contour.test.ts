// Thin lines in a composed wall: `contour` of core/formula.ts gives lines that hang together and are one tile wide, in every common pattern. And the joint a maker names, against the one that is laid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { jointNotes, makersJoint } from '../src/core/checks.ts';
import { compose, middle } from '../src/core/compose.ts';
import { drift } from '../src/core/drift.ts';
import { findings } from '../src/core/findings.ts';
import { FormulaError, readFormula } from '../src/core/formula.ts';
import type { Point } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { cover } from '../src/core/lay.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { catalog } from '../server/catalog.ts';
import { makeTools } from '../server/tools.ts';

type Lay = { shape: 'rectangle' | 'hexagon' | 'round'; size: [number, number]; pattern: string; offset?: number; turned?: number };
const LAYS: Record<string, Lay> = {
  'hexagons of 1 in': { shape: 'hexagon', size: [1, 1], pattern: 'hexagon' }, 'squares of 2 in': { shape: 'rectangle', size: [2, 2], pattern: 'grid' }, 'bricks of 2 x 4': { shape: 'rectangle', size: [4, 2], pattern: 'running-bond', offset: 0.5 },
  'bricks moved a third': { shape: 'rectangle', size: [4, 2], pattern: 'running-bond', offset: 1 / 3 }, 'penny rounds': { shape: 'round', size: [1, 1], pattern: 'round' }, 'squares on the diagonal': { shape: 'rectangle', size: [2, 2], pattern: 'grid', turned: 45 },
};
const WIDE = 60, HIGH = 48, JOINT = 1 / 8;
function wall(l: Lay): Job {
  let job: Job = { ...startedJob('t', 'T', 'in'), surfaces: [newSurface('wall', 'Wall', 'wall', inches(WIDE), inches(HIGH))], layers: [] };
  const one = job.materials.find(m => m.id === 'sand-matte-12x12')!, size: [number, number] = [inches(l.size[0]), inches(l.shape === 'hexagon' ? l.size[0] * 2 / Math.sqrt(3) : l.size[1])], both = ['ground', 'line'].map(id => ({ ...one, id, name: id, shape: l.shape, size }));
  job = { ...job, materials: [...job.materials, ...both] };
  return cover(job, job.surfaces[0], both[0], { pattern: l.pattern, ...l.offset ? { offset: l.offset } : {}, ...l.turned ? { turned: l.turned } : {}, joint: inches(JOINT), grout: job.materials.find(m => m.type === 'grout')!.id } as never).job;
}
/** The middles of the tiles the line took, in inches. */
const drawn = (job: Job, where: string): Point[] => {
  const made = compose(job, { surfaces: ['wall'], unit: inches(1), paint: [{ tiles: ['ground'] }, { where, tiles: ['line'] }] }).job, own = new Map(layoutSurface(made, 'wall').layers[0].pieces.map(p => [p.tile, p]));
  return [...own.values()].filter(p => p.material.id === 'line').map(p => middle(p.whole).map(v => v / inches(1)) as Point);
};
/** Tiles that touch, at a side or a corner. */
const reach = (l: Lay) => l.pattern === 'grid' ? Math.hypot(l.size[0] + JOINT, l.size[1] + JOINT) + 0.05 : l.pattern === 'running-bond' ? l.size[0] + JOINT + 0.05 : l.size[0] + JOINT + 0.05;
const meet = (a: Point, b: Point, far: number, l: Lay) => l.pattern === 'running-bond' ? Math.abs(a[0] - b[0]) < far && Math.abs(a[1] - b[1]) < l.size[1] + JOINT + 0.05 : Math.hypot(a[0] - b[0], a[1] - b[1]) < far;
function groups(p: Point[], l: Lay): Point[][] {
  const left = new Set(p), out: Point[][] = [], far = reach(l);
  while (left.size) { const [first] = left, own = [first]; left.delete(first); for (let i = 0; i < own.length; i++) for (const q of left) if (meet(own[i], q, far, l)) { left.delete(q); own.push(q); } out.push(own); }
  return out;
}
/** Tiles of the line with line on every side: the middle of a clot. */
const clots = (p: Point[], l: Lay) => { const far = reach(l), all = l.pattern === 'grid' ? 8 : 6; return p.filter(a => p.filter(b => a !== b && meet(a, b, far, l)).length >= all).length; };

const LINES: [string, string, number][] = [
  ['one circle', 'contour(dist(30, 24) - 18, 200)', 1], ['an off-center circle', 'contour(dist(23.3, 21.7) < 15 ? 0 : 1, 1)', 1], ['a sloping sine', 'contour(y - 22 - 0.15 * (x - 30) - 9 * sin(x / 7), 200)', 1], ['a level line through the middles', 'contour(y - 24, 200)', 1],
  ['a slope that is steep on one side and flat on the other', 'contour(exp((y - 20 - 4 * sin(x / 9)) / 6) - 1, 5000)', 1],
];
for (const [name, l] of Object.entries(LAYS)) test(`${name}: every line hangs together, one tile wide`, () => {
  const job = wall(l);
  for (const [what, where, count] of LINES) {
    const p = drawn(job, where), g = groups(p, l); assert.ok(p.length > 10, `${what}: ${p.length} tiles`); assert.equal(g.length, count, `${what}: in ${g.length} parts of ${g.map(x => x.length)}`); assert.equal(clots(p, l), 0, `${what}: clots`);
  }
  // Rings within each other stay apart, and each is whole.
  const rings = groups(drawn(job, 'dist(30, 24) < 26 && contour(dist(30, 24), 10)'), l); assert.equal(rings.length, 2, `rings: ${rings.map(x => x.length)}`);
  const far = (p: Point) => Math.hypot(p[0] - 30, p[1] - 24); for (const r of rings) { const d = r.map(far); assert.ok(Math.max(...d) - Math.min(...d) < 1.6 * Math.max(...l.size), `a ring ${Math.min(...d)} to ${Math.max(...d)}`); }
});
test('a wider line, a line that a threshold tears, and one that ends a field', () => {
  const l = LAYS['squares of 2 in'], job = wall(l), f = 'y - 22 - 9 * sin(x / 7)', one = drawn(job, `contour(${f}, 200)`), two = drawn(job, `contour(${f}, 200, 2)`), key = (p: Point) => p.map(v => v.toFixed(1)).join();
  assert.ok(two.length > 1.6 * one.length && two.length < 2.4 * one.length, `${one.length} and ${two.length}`); assert.ok(one.every(p => two.some(q => key(p) === key(q)))); assert.equal(groups(two, l).length, 1);
  assert.ok(groups(drawn(job, `abs(${f}) < 0.6`), l).length > 3, 'what contour is for');
  const ends = drift(job, { surfaces: ['wall'], where: '1 - contour(dist(30, 24), 18)', unit: inches(1) }); assert.equal(ends.layers[0].left, drawn(job, 'contour(dist(30, 24), 18)').length, 'drift_tile draws the same line');
});
test('a line runs on round a corner', () => {
  const l = LAYS['squares of 2 in'], one = wall(l), job: Job = { ...one, surfaces: [...one.surfaces, { ...newSurface('next', 'Next', 'wall', inches(WIDE), inches(HIGH)) }], layers: [...one.layers, { ...one.layers[0], id: 'next-field', surface: 'next' }] };
  const made = compose(job, { surfaces: ['wall', 'next'], unit: inches(1), paint: [{ tiles: ['ground'] }, { where: 'contour(y - 10 - 0.25 * x, 200)', tiles: ['line'] }] }).job;
  const at = (id: string, by: number) => [...new Map(layoutSurface(made, id).layers[0].pieces.map(p => [p.tile, p])).values()].filter(p => p.material.id === 'line').map(p => { const [x, y] = middle(p.whole); return [x / inches(1) + by, y / inches(1)] as Point; });
  const a = at('wall', 0).sort((p, q) => q[0] - p[0])[0], b = at('next', WIDE).sort((p, q) => p[0] - q[0])[0]; assert.ok(Math.abs(a[1] - b[1]) < 2.2, `${a} then ${b}`);
});
test('what contour cannot do is said', () => {
  const read = (t: string) => readFormula(t, ['x', 'y'], [], []); for (const t of ['contour(x)', 'contour(x, 1, 2, 3)', 'contour(contour(x, 2), 3)']) assert.throws(() => read(t), FormulaError, t);
  assert.doesNotThrow(() => read('contour(x, 2) + contour(y, 3)')); assert.equal(read('contour(x, 0)')({ names: { x: 1, y: 1 }, shaped: {} }), 0);
});

// ---- The joint its maker names ----
const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [] } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ job: 'j', ...args }))).text; };
const product = (id: string) => catalog().products.find(p => p.id === id)!, problems = (text: string) => /^(\d+) problems?\./.exec(text)?.[1];

test('a joint narrower than the maker names is said when tile is laid, and noted but not a problem', async () => {
  const zellige = product('marazzi-zellige-neo-handcrafted-glossy'), least = makersJoint(zellige, false)!; assert.ok(least > inches(1 / 16));
  kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'backsplash', width: '96 in' } });
  const lay = (joint: string) => call('lay_tile', { surfaces: ['backsplash-back-wall'], tile: { product: zellige.id, item: 'Gesso, 3 x 12' }, joint });
  const wide = await lay(`${least / 25.4} in`), before = problems(await call('check_job', {})); assert.doesNotMatch(wide, /names a joint/); assert.doesNotMatch(await call('check_job', {}), /names a joint/);
  const said = await lay('1/16 in'); assert.match(said, /TO DECIDE: Marazzi names a joint of \S+ in for .*Zellige.*, and it is laid with 1\/16 in\./i);
  const check = await call('check_job', {}); assert.match(check, /^ {2}Marazzi names a joint/m); assert.doesNotMatch(check, /PROBLEM: .*names a joint/); assert.equal(problems(check), before, 'no problem more');
  const j = job(), s = j.surfaces.find(s => s.id === 'backsplash-back-wall')!; assert.equal(jointNotes(j, s, catalog().products).length, 1); assert.ok(!findings(j, s).wrong.some(t => /names a joint/.test(t)));
  assert.equal((j.layers.find(l => l.surface === s.id) as FieldLayer).joint, inches(1 / 16), 'laid as asked');
});
test('every joint the catalog names for tile is read, and one for outdoors only counts there', () => {
  const named = catalog().products.filter(p => p.kind !== 'grout' && p.facts.some(f => /^(joint its maker recommends|grout joint)$/i.test(f.label))); assert.ok(named.length > 500);
  for (const p of named) { const n = makersJoint(p, true); assert.ok(n && n >= inches(1 / 16) - 0.01 && n <= inches(3 / 8) + 0.01, p.id); }
  const out = product('daltile-nominee-matte'); assert.equal(makersJoint(out, false), null); assert.equal(makersJoint(out, true), inches(3 / 16));
});
