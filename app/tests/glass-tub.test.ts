// Glass on the rim of a tub, against sizes worked out by hand: a tub of 60 x 30 in with its rim at 20 in, tile and mortar of 7/16 in on every wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { framing } from '../src/core/framing.ts';
import { glassOpenings, madeGlass, TUB_FIRST, withGlass, type GlassOpening, type GlassPatch } from '../src/core/glassOrder.ts';
import { readJob, writeJob, type Job, type Thing } from '../src/core/job.ts';
import { buildSpace, newShape, type Tub } from '../src/core/spaces.ts';
import { newField, newJob } from '../src/core/starter.ts';
import { faceOf, newThing } from '../src/core/things.ts';
import { inches } from '../src/core/units.ts';
import { glassRows, glassSvg, woodWords } from '../src/install/glassSheet.ts';
import { glassHtml, packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { catalog } from '../server/catalog.ts';
import { papersOf } from '../server/papers.ts';

const DAY = 'December 26, 2026', near = (mm: number | null, want: number, what = '') => assert.ok(mm !== null && Math.abs(mm / 25.4 - want) < 0.01, `${what} ${mm === null ? null : mm / 25.4}, not ${want}`);
/** The surround, turned about its corner, with the tub in it. */
function bath(more: Partial<Tub> = {}, turnDeg = 0, tub: Partial<Thing> | null = {}): Job {
  const shape = { ...newShape('tub', 'in') as Tub, ...more }, place = { x: 500, y: 900, z: 0, turnDeg }, { surfaces, problems } = buildSpace({ name: 'Tub', place, shape }); assert.deepEqual(problems, []);
  const start = newJob('bath', 'Bath', 'in'), tile = start.materials.find(m => m.type === 'tile')!.id, grout = start.materials.find(m => m.type === 'grout')!.id, job: Job = { ...start, surfaces, layers: surfaces.map((s, i) => newField(`l${i}`, 'Field tile', s.id, tile, grout)) };
  near(faceOf(job, surfaces[0]), 7 / 16); if (!tub) return job;
  const t: Thing = { ...newThing(job, 'tub'), name: 'Bathtub', at: { x: place.x, y: place.y, z: 0 }, turnDeg, size: [shape.width, shape.depth, shape.rim], ...tub }; return { ...job, things: [t] };
}
const all = (job: Job): GlassOpening[] => { const x = glassOpenings(job); assert.ok(typeof x !== 'string', String(x)); return x; };
const put = (job: Job, patch: GlassPatch): Job => readJob(writeJob({ ...job, ...withGlass(job, all(job)[0], patch) })), row = (job: Job, what: string) => glassRows(job, all(job)[0]).find(r => r.what === what);

test('the opening goes from tile to tile over the front rim, whichever way the tub is turned', () => {
  for (const turn of [0, 90, 180, -90, 30]) {
    const [o, ...rest] = all(bath({}, turn)); assert.equal(rest.length, 0); assert.equal(o.name, 'Bathtub'); assert.equal(o.wanted, false); near(o.width.bottom.mm, 60 - 0.875, `turned ${turn}`); assert.equal(o.width.bottom.how, 'drawn');
    assert.equal(o.ends.left.name, 'Tub left wall'); assert.equal(o.ends.right.name, 'Tub right wall'); near(o.mid[2], 20);
  }
  // What was not measured is not made up: neither the rim nor its level.
  const job = put(bath(), { use: 'fixed' }), [o] = all(job); assert.deepEqual(['Width of the front rim of the tub', 'Rim of the tub, from left to right', 'Rim of the tub, across', 'Shower head', 'Height of the glass'].map(w => row(job, w)!.size), ['', '', '', '', '']);
  for (const t of [/front rim of the tub is not measured/, /Nobody has held a level to the rim/, /end with the shower head is not known/, /height of the glass is not decided/]) assert.ok(o.points.some(p => t.test(p)), String(t));
  assert.equal(row(job, 'Left: tile and mortar on the wall')!.size, '7/16 in');
  // The tile ends 64 in over the rim: the sketch stays below that, and nothing is said of glass that goes higher before anybody wants it.
  assert.ok(o.shown < inches(64)); assert.ok(!o.points.some(p => /ends .* above the bottom of the glass/.test(p))); assert.ok(all(put(job, { height: inches(70) }))[0].points.some(p => /^Tub left wall ends 64 in above/.test(p)));
});

test('typed sizes: walls out of plumb, the rim and its level, and the wood over the middle of the rim', () => {
  const job = put(bath(), { use: 'door', hinge: 'left', pane: inches(30), height: inches(58), lean: { left: inches(0.375) }, rim: inches(3), rise: -inches(0.25), fall: inches(0.125), head: 'left' }), [o] = all(job);
  near(o.width.top.mm, 59.125 - 0.375 * 58 / 72); assert.equal(row(job, 'Rim of the tub, from left to right')!.size, '1/4 in higher at the left'); assert.equal(row(job, 'Rim of the tub, across')!.size, 'falls 1/8 in into the tub on 3 in'); assert.equal(row(job, 'Shower head')!.size, 'at the left end');
  // The side walls end where the tub does, so the middle of a rim of 3 in is 1 1/2 in from their front ends.
  near(o.ends.left.wood!.at, 1.5); near(o.ends.right.wood!.at, 1.5); assert.deepEqual([o.ends.left.wood!.from, o.ends.right.wood!.from, o.ends.left.wood!.why], ['left', 'right', 'hinges']); assert.match(woodWords(job, o)[0], /^Tub left wall: it carries the hinges\. .*over the front rim of the tub, with its middle about 1 1\/2 in from the left end of the wall, seen from inside the tub\.$/);
  const unmeasured = put(job, { rim: null }); assert.match(woodWords(unmeasured, all(unmeasured)[0])[0], /over the front rim of the tub\.$/); assert.equal(put(job, { use: null, hinge: null, pane: null, height: null, lean: { left: null }, rim: null, rise: null, fall: null, head: null }).glass, undefined);
  assert.ok(all(put(bath(), { use: 'fixed', fall: -inches(0.25) }))[0].points.some(p => /falls towards the room/.test(p)));
  // The wood stands on the framing sheet from the rim up, as high as the glass.
  const built = put(assemble(bath({ past: inches(6) }), catalog(), startBuild(bath({ past: inches(6) }))).job, { use: 'fixed', height: inches(58), rim: inches(3) }), left = framing(built).find(x => x.surface.name === 'Tub left wall')!, block = left.blocks.find(b => b.kind === 'glass')!;
  near(block.box.y1 - block.box.y0, 58); near(block.box.y0, 20); near(block.at[0], 6 + 1.5);
});

test('the shower head is read off the drawing, and glass at the wrong end is named', () => {
  const start = bath(), wall = start.surfaces.find(s => s.name === 'Tub right wall')!, job = { ...start, things: [...start.things, newThing(start, 'shower-head', wall)] }; assert.deepEqual(all(job)[0].tub!.head, { at: 'right', how: 'drawn' }); assert.match(glassSvg(job, all(job)[0]), />Shower head</);
  const far = put(job, { use: 'fixed', pane: inches(34), from: 0 }); assert.ok(all(far)[0].points.some(p => /away from the shower head/.test(p))); assert.ok(!all(put(far, { from: inches(25.125) }))[0].points.some(p => /away from the shower head/.test(p))); assert.equal(all(put(far, { head: 'left' }))[0].tub!.head.how, 'typed');
});

test('a tub without walls at its ends, or that stands free, gives no opening', () => {
  assert.equal(glassOpenings(bath({ walls: { back: true, left: false, right: false } }, 0, null)), TUB_FIRST); assert.match(glassOpenings(bath({}, 0, { name: 'Freestanding tub' })) as string, /no tub between tiled walls/); assert.match(glassOpenings(bath({ walls: { back: true, left: false, right: false } })) as string, /no tub between tiled walls/);
  const [open] = all(bath({ walls: { back: true, left: true, right: false } })); assert.deepEqual([open.ends.left.kind, open.ends.right.kind], ['wall', 'open']); near(open.width.bottom.mm, 60 - 7 / 16);
  const rose = readJob(readFileSync(new URL('../samples/rose-wall-bath.json', import.meta.url), 'utf8')); assert.equal(typeof glassOpenings(rose), 'string', 'a tub before one wall'); assert.deepEqual(madeGlass(rose), []);
  // Tile that starts an inch over the rim is still the wall beside it.
  const low = bath({ rim: inches(21) }); near(all({ ...low, things: low.things.map(t => ({ ...t, size: [t.size[0], t.size[1], inches(20)] as Thing['size'] })) })[0].width.bottom.mm, 59.125);
});

test('without a tub in the drawing its place is read off the walls of the surround', () => {
  for (const [more, turn] of [[{}, 0], [{}, 90], [{ past: inches(6) }, 0], [{ apron: true }, 180], [{ walls: { back: true, left: false, right: true } }, 0], [{ walls: { back: true, left: true, right: false }, past: inches(4) }, 45]] as [Partial<Tub>, number][]) {
    const [drawn] = all(put(bath(more, turn), { rim: inches(3) })), job = put(bath(more, turn, null), { rim: inches(3) }), [o, ...rest] = all(job); assert.equal(rest.length, 0); assert.equal(o.surface.id, drawn.surface.id); assert.deepEqual([o.width, o.ends.left.kind, o.ends.right.kind, o.ends.left.wood, o.ends.right.wood], [drawn.width, drawn.ends.left.kind, drawn.ends.right.kind, drawn.ends.left.wood, drawn.ends.right.wood]); o.mid.forEach((v, i) => assert.ok(Math.abs(v - drawn.mid[i]) < 0.01));
  }
  // Every shower of the samples keeps the openings it had: none of its walls is taken for a tub.
  for (const name of ['hill-country-shower', 'marble-bathroom', 'walk-in-shower']) assert.ok(all(readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'))).every(o => !o.tub));
});

test('on paper, whole in Spanish, and in the package', async () => {
  const jobs = [put(bath(), { use: 'slider', height: inches(58), rim: inches(3), rise: 0, fall: inches(0.125), head: 'back' }), put(bath(), { use: 'fixed', pane: inches(34), from: 0, head: 'right', fall: -3 }), put(bath({ ceiling: { towards: null, perFoot: 0 } }), { use: 'door', hinge: 'right', pane: inches(30), height: inches(80), rise: 4, rim: 80 }), put(bath({ past: inches(6) }), { use: 'door', rim: inches(3) })];
  for (const job of jobs) for (const units of ['in', 'mm'] as const) { const html = glassHtml({ ...job, units }, DAY), es = speak(html, { ...job, units }, 'es'); assert.doesNotMatch(html, /NaN|undefined|Infinity/); assert.deepEqual(es.left, []); assert.match(html, /standing outside the tub\./); assert.match(html, /whether its rim carries this glass/); }
  assert.ok(all(jobs[2])[0].points.some(p => /between the rim of the tub and the finished ceiling/.test(p))); assert.match(packageHtml(jobs[0], DAY), /data-glass-sheet/); assert.ok((await papersOf(jobs[0], DAY, { catalog: catalog() })).some(p => p.name === 'glass-order')); assert.doesNotMatch(packageHtml(bath(), DAY), /data-glass-sheet/);
});
