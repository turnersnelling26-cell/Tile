// The numbers a formula needs after tile is laid or composed: how far columns and rows lie apart, and where the middle lies among them. Compared with where the tiles really are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { compose, lean, middle, middleWords, placeOf, stepsOf, stepsWords } from '../src/core/compose.ts';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { startedJob } from '../src/core/starter.ts';
import { middleStarts } from '../src/core/starts.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [] } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ job: 'j', ...args }))).text; };
const wall = async (width = '60 in', height = '60 in') => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'block', width, height } }); return job().surfaces[0].id; };
const field = () => job().layers.find((l): l is FieldLayer => l.type === 'field')!, tile = { product: 'marazzi-zellige-neo-handcrafted-glossy', item: 'Gesso, 3 x 12' }, near = (a: number, b: number) => Math.abs(a - b) < 0.1;
/** The tile for a pattern: hexagons, scales, pickets and the like are laid with tile of that shape, for a rectangle is refused there. */
const SHAPED: Record<string, { shape: string; size: string[] }> = { 'fish-scale': { shape: 'fish-scale', size: ['3 in', '3 in'] }, picket: { shape: 'picket', size: ['3 in', '9 in'] }, cubes: { shape: 'diamond', size: ['3 in', '5.196 in'] }, diamond: { shape: 'diamond', size: ['3 in', '5.196 in'] }, lantern: { shape: 'lantern', size: ['3 in', '3.6 in'] } };
const tileFor = async (pattern: string): Promise<unknown> => { if (pattern === 'hexagon') return 'white-hex-2'; const own = SHAPED[pattern]; if (!own) return tile; await call('set_material', { name: `Real ${own.shape}`, type: 'tile', color: '#dddddd', thickness: '3/8 in', ...own }); return job().materials.find(m => m.name === `Real ${own.shape}`)!.id; };

test('the steps lead from every tile to its neighbor, in every pattern with even rows', async () => {
  for (const [pattern, more] of [['grid', {}], ['running-bond', {}], ['running-bond', { offset: 0.33 }], ['herringbone', {}], ['herringbone', { turned: 45 }], ['double-herringbone', {}], ['chevron', {}], ['hexagon', {}], ['hexagon', { turned: 90 }], ['fish-scale', {}], ['picket', {}], ['cubes', {}], ['diamond', {}], ['lantern', {}]] as const) {
    const id = await wall('40 in', '40 in'), name = `${pattern} ${JSON.stringify(more)}`; await call('lay_tile', { surfaces: [id], tile: await tileFor(pattern), pattern, ...more }); const l = field(), s = stepsOf(job(), l)!; assert.ok(s, name);
    const at = new Map(layoutSurface(job(), id).layers[0].pieces.map(p => { const [r, c] = placeOf(l, p.tile); return [`${r}:${c}:${p.tile.split(':').slice(2).join(':')}`, { r, c, kind: p.tile.split(':').slice(2).join(':'), m: middle(p.whole) }]; })); let cols = 0, rows = 0;
    const long = Math.hypot(...s.col), along = [s.col[0] / long, s.col[1] / long];
    for (const a of at.values()) {
      const right = at.get(`${a.r}:${a.c + 1}:${a.kind}`), up = at.get(`${a.r + 1}:${a.c}:${a.kind}`);
      if (right) { cols++; assert.ok(near(right.m[0] - a.m[0], s.col[0]) && near(right.m[1] - a.m[1], s.col[1]), `${name}: one column on`); }
      // Aside goes along the row, a whole column more or less.
      if (up) { rows++; const d = [up.m[0] - a.m[0] - s.row[0], up.m[1] - a.m[1] - s.row[1]], on = d[0] * along[0] + d[1] * along[1], off = Math.abs(d[0] * along[1] - d[1] * along[0]); assert.ok(off < 0.1 && [on - s.aside, on + s.aside].some(v => near(v - long * Math.round(v / long), 0)), `${name}: one row on, ${d}`); }
    }
    assert.ok(cols > 5 && rows > 5, name);
  }
});
test('an upright herringbone says how wide its columns are, and all tiles of one lean stand in them', async () => {
  const id = await wall(); await call('lay_tile', { surfaces: [id], tile, pattern: 'herringbone', turned: 45 }); const words = stepsWords(job(), field(), 25.4)!, wide = Number(/Upright columns are ([\d.]+) wide/.exec(words)![1]);
  const all = layoutSurface(job(), id).layers[0].pieces.map(p => ({ x: middle(p.whole)[0] / 25.4, lean: lean(p) })), first = all[0];
  for (const p of all) { const n = (p.x - first.x) / wide; assert.ok(Math.abs(n - Math.round(n)) < 0.02); assert.equal(Math.abs(Math.round(n)) % 2 === 0, p.lean === first.lean); }
});
test('lay_tile and compose say the steps, and the figure drawn with the numbers given is alike on both sides', async () => {
  const id = await wall(), laid = await call('lay_tile', { surfaces: [id], tile: await tileFor('hexagon'), pattern: 'hexagon' }); assert.match(laid, /Steps, middle to middle in inches: col \+ 1 is x \+ 2\.12, row \+ 1 is y \+ 1\.84, every other row 1\.06 aside\. Nearest the middle \(x 30, y 30\): x [\d.]+, y [\d.]+, col -?\d+, row -?\d+\./);
  assert.doesNotMatch(await call('lay_tile', { surfaces: [id], tile, pattern: 'grid' }), /Steps,/);
  for (const across of ['tile-centered', 'joint-centered']) {
    await call('move_tile', { layer: field().id, across }); const said = await call('compose', { surfaces: [id], paint: [{ tiles: [field().material] }] }), formula = /counts from there: (?:in this row the middle is the joint beside col -?\d+, so )?abs\(col ([+-]) ([\d.]+)\)/.exec(said)!; assert.match(said, /The middle is x 30, y 30;.*\n.*col \+ 1 is x \+ 12\.1/);
    const l = field(), mid = Number(formula[2]) * (formula[1] === '-' ? 1 : -1), at = layoutSurface(job(), id).layers[0].pieces.map(p => ({ c: placeOf(l, p.tile)[1], x: middle(p.whole)[0] / 25.4 }));
    for (const p of at) assert.ok(Math.abs((p.c - mid) * 12.125 - (p.x - 30)) < 0.05, across);
  }
  assert.equal(stepsOf(job(), { ...field(), pattern: { type: 'pebble' } as never }), null); const c = compose(job(), { surfaces: [id], paint: [{ tiles: [field().material] }], unit: 25.4 }); assert.match(middleWords(job(), field(), c.center!, [60, 60], 25.4), /^The middle is x 30, y 30/);
});
test('center_on “best” keeps both sides alike and leaves no worse cuts than the tile exactly in the middle', async () => {
  for (const [pattern, more] of [['grid', {}], ['running-bond', {}], ['hexagon', {}], ['fish-scale', {}], ['chevron', {}]] as const) {
    const id = await wall('57 in', '31 in'); await call('lay_tile', { surfaces: [id], tile: await tileFor(pattern), pattern, ...more }); await call('move_tile', { layer: field().id, center_on: ['2 in', '1 in'] }); /* off the middle and with slivers: “best” moves nothing where it was better before */ const said = await call('move_tile', { layer: field().id, center_on: 'best' }); assert.match(said, /^On the middle: (tile|joint) side to side, ((tile|joint) up and down|and the height with the best cuts); .*keep both sides alike/);
    const l = field(), all = middleStarts(job(), l), xs = layoutSurface(job(), id).layers[0].pieces.map(p => middle(p.whole).map(v => v / 25.4)); assert.ok(all.every(m => m.bad >= all[0].bad), pattern);
    // Each tile has its counterpart on the other side, in its own row or, where rows are offset, all the same.
    for (const [x, y] of xs) assert.ok(xs.some(([u, v]) => Math.abs(u - (57 - x)) < 0.03 && Math.abs(v - y) < 0.03), `${pattern}: ${x}, ${y}`);
  }
  await assert.rejects(call('move_tile', { layer: field().id, center_on: 'best', up: 'full-first' }), /settles both directions/);
});
