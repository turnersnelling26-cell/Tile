// Ready color ways of the drawn designs (core/colorWays.ts and "colors" of stone_art).
import test from 'node:test';
import assert from 'node:assert/strict';
import { artList, putArt } from '../server/art.ts';
import { MADE_ART, madeArt } from '../src/core/artShelf.ts';
import { bestWay, colorWaysOf, inWay, otherWays, tileAmong, waySwaps, wayWithTile } from '../src/core/colorWays.ts';
import { MAT } from '../src/core/inlay-engine.js';
import { layoutSurface } from '../src/core/layout.ts';
import { readJob, writeJob, type InlayLayer, type Job } from '../src/core/job.ts';
import { lab } from '../src/core/wear.ts';
import { readFileSync } from 'node:fs';
import { stonesUsed } from '../src/core/restone.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';

const IN = 25.4;
const floor = (): Job => { const job = newJob('t', 'T', 'in'); job.surfaces = [newSurface('floor', 'Hall', 'floor', 60 * IN, 48 * IN)]; job.layers = [newField('f', 'Field', 'floor', 'sand-matte-12x12', job.materials.find(m => m.type === 'grout')!.id)]; return job; };
const rgb = (s: string) => [1, 3, 5].map(i => parseInt(MAT[s].c.slice(i, i + 2), 16)), apart = (a: string, b: string) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
const names = (job: Job, id: string) => [...new Set(stonesUsed(job, job.layers.find(l => l.id === id)!).map(u => u.stone))].sort();

test('every way uses stones the shop knows, in the same pieces, and keeps apart what the drawing tells apart', () => {
  let ways = 0;
  for (const g of MADE_ART) {
    const d = g.make(...g.least.map(n => Math.max(48, n)) as [number, number], 1), others = otherWays(d);
    for (const w of others) {
      ways++; const swaps = waySwaps(d, w.id), was = Object.keys(swaps), now = Object.values(swaps);
      assert.equal(w.design.parts, d.parts, 'the drawing itself is not touched'); for (const s of now) assert.ok(MAT[s], `${g.id} ${w.id}: ${s}`);
      if (/^(vine|lock)-/.test(g.id)) {
        // Ground, flowers and stems have to be told apart from across a room.
        const [ground, stem] = now; for (const s of now.slice(1)) assert.ok(apart(ground, s) >= 40, `${g.id} ${w.id}: ${ground} and ${s}`); assert.ok(!now.slice(2).includes(stem));
      } else if (g.family !== 'picture') assert.equal(new Set(now).size, was.length, `${g.id} ${w.id}: two stones became one`);
    }
  }
  assert.ok(ways > 100, `${ways} ways`);
  for (const id of ['koi-current', 'eclipse', 'b3-camellia-earth']) assert.deepEqual(colorWaysOf(id), []);
  assert.ok(!otherWays(madeArt('vine-graphite-scroll', 48, 48)).some(w => w.id === 'white' && Object.values(waySwaps(madeArt('vine-graphite-scroll', 48, 48), 'white')).every((s, i, all) => s === Object.keys(waySwaps(madeArt('vine-graphite-scroll', 48, 48), 'white'))[i] && all.length)), 'its own colors are not offered again');
});
test('a vine is given one way after the other, and stems stay stems', () => {
  for (const g of MADE_ART.filter(g => /^(vine|lock)-/.test(g.id))) {
    let d = g.make(48, 48, 1); const first = new Map(d.parts.map((p, i) => [i, 's' in p ? d.stones[p.s as string] : '']));
    const roles = (x: typeof d, vine: string) => x.parts.flatMap((p, i) => 's' in p && x.stones[p.s as string] === vine ? [i] : []);
    const stem = waySwaps(d, 'forest'), own = Object.keys(stem)[1], there = roles(d, own); assert.ok(there.length, g.id); assert.equal(first.get(there[0]), own);
    for (const [way, vine] of [['forest', 'almond'], ['green', 'dustyrose'], ['black', 'silver'], ['cream', 'taupe'], ['taupe', 'emperador'], ['night', 'almond']]) { d = inWay(d, way); assert.deepEqual(roles(d, vine), there, `${g.id} ${way}`); }
  }
});
test('in one call, or on a vine that is there; what cannot be done says how', () => {
  const plain = putArt(floor(), { surface: 'floor', design: 'vine-blue-court' }, []), night = putArt(floor(), { surface: 'floor', design: 'vine-blue-court', colors: 'forest' }, []), id = night.layers[0];
  assert.ok(names(night.job, id).includes('verde') && !names(night.job, id).includes('bluestone')); assert.deepEqual(readJob(writeJob(night.job)), night.job);
  assert.ok(!night.job.materials.some(m => m.id === 'stone-bluestone'), 'a stone nobody uses is not bought');
  const cut = (x: typeof plain) => layoutSurface(x.job, 'floor').layers.find(l => l.layer.id === x.layers[0])!.pieces.length; assert.equal(cut(night), cut(plain), 'the same pieces');
  const again = putArt(night.job, { surface: 'floor', replace: id, colors: 'cream' }, []); assert.ok(names(again.job, id).includes('ivory') && names(again.job, id).includes('taupe')); assert.deepEqual((again.job.layers.find(l => l.id === id) as InlayLayer).design.parts, (night.job.layers.find(l => l.id === id) as InlayLayer).design.parts);
  assert.match(putArt(again.job, { surface: 'floor', replace: id, colors: 'cream' }, []).said.join(' '), /already/);
  const put = (a: object) => putArt(night.job, { surface: 'floor', ...a } as Parameters<typeof putArt>[1], []);
  assert.throws(() => put({ replace: id, colors: 'pink' }), /no color way “pink”\. It has .*forest \(cream flowers/); assert.throws(() => put({ design: 'koi-current', colors: 'night' }), /no ready color ways.*“stones”/); assert.throws(() => put({ colors: 'night' }), /“design”.*“replace”/);
 // A border goes with its vine.
  const band = put({ design: 'vine-night', as: 'border', colors: 'forest' }); assert.deepEqual(names(band.job, band.layers[0]), ['almond', 'ivory', 'petal', 'verde']); assert.equal(writeJob(readJob(writeJob(band.job))), writeJob(band.job)); assert.deepEqual(names(putArt(band.job, { surface: 'floor', replace: band.layers[0], colors: 'cream' }, []).job, band.layers[0]), ['blush', 'dustyrose', 'ivory', 'taupe']);
  assert.throws(() => put({ design: 'greek-key', as: 'border', colors: 'night' }), /no ready color ways/); assert.match(artList(floor(), floor().surfaces[0], 'border', []), /vine-ivory \(border, [^)]*; colors blue/);
  assert.throws(() => put({ replace: id, colors: 'night', stones: { ivory: 'snow' } }), /ready color way/);
  const mine = putArt(night.job, { surface: 'floor', replace: id, stones: { almond: 'rosso', verde: 'sodalite' } }, []); assert.throws(() => putArt(mine.job, { surface: 'floor', replace: id, colors: 'night' }, []), /changed by hand/);
  assert.match(artList(floor(), null, 'vine', []), /vine-blue-court \(.*colors blue, green, night/);
});

test('stones worked out from the tile of the job: warm beside warm tile, green where there is green, and never two for one', () => {
  const sample = (n: string) => tileAmong(readJob(readFileSync(new URL(`../samples/${n}.json`, import.meta.url), 'utf8'))), warm = sample('hill-country-shower'), cold = sample('marble-bathroom'), green = sample('restaurant-bar'); assert.match(warm[0].name, /Ivory/); assert.ok(warm.every((t, i) => !i || t.area <= warm[i - 1].area));
  const yellow = (id: string, among: typeof warm) => { const d = madeArt(id, 48, 48), all = Object.values(waySwaps(d, 'tile', among)); return all.reduce((n, s) => n + lab(MAT[s].c)[2], 0) / all.length; };
  for (const g of MADE_ART) for (const among of [warm, cold, green]) { const d = g.make(...g.least.map(n => Math.max(48, n)) as [number, number], 1); if (!wayWithTile(g.id, among)) continue; const now = Object.values(waySwaps(d, 'tile', among)); assert.ok(now.every(s => MAT[s]), g.id); if (g.family !== 'picture') assert.equal(new Set(now).size, now.length, `${g.id}: two stones became one`); assert.equal(otherWays(d, among)[0].id, 'tile'); }
  for (const id of ['quincunx', 'garden-rose']) assert.ok(yellow(id, warm) > yellow(id, cold) + 1, id); assert.ok(Object.values(waySwaps(madeArt('quincunx', 48, 48), 'tile', green)).includes('verde'));
  // A vine keeps its ready ways: ground, flowers and stems have to stay apart. The nearest one is marked.
  const vine = madeArt('vine-blue-court', 48, 48), best = bestWay(vine.id, warm)!; assert.equal(wayWithTile(vine.id, warm), null); assert.deepEqual(waySwaps(vine, 'tile', warm), waySwaps(vine, best)); assert.deepEqual(otherWays(vine, warm).filter(w => w.best).map(w => w.id), [best]); assert.equal(bestWay('koi-current', warm), null);
  assert.throws(() => waySwaps(vine, 'tile'), /No tile is laid/); assert.ok(!otherWays(vine).some(w => w.best || w.id === 'tile'));
  const laid = putArt(floor(), { surface: 'floor', design: 'quincunx', colors: 'tile' }, []); assert.ok(names(laid.job, laid.layers[0]).length >= 4); assert.equal(writeJob(readJob(writeJob(laid.job))), writeJob(laid.job)); assert.throws(() => putArt(floor(), { surface: 'floor', design: 'koi-current', colors: 'tile' }, []), /no ready color ways/);
});
