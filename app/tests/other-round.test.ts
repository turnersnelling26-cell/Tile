// The first round for floors, patios, steps and fireplaces (core/otherRound.ts): six that differ, led by the color that was asked for, nothing in a refused color, and laid as designs to choose from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs } from '../src/core/choices.ts';
import { hueOf } from '../src/core/firstRound.ts';
import { cutFrom, readJob, writeJob } from '../src/core/job.ts';
import { huesIn } from '../src/core/firstRound.ts';
import { feelIn, forOthers, otherRound, withOthers } from '../src/core/otherRound.ts';
import type { Spot } from '../src/core/saidSizes.ts';
import { beginSession } from '../src/core/session.ts';
import type { Idea } from '../src/core/suggest.ts';
import { lab } from '../src/core/wear.ts';
import { catalog } from '../server/catalog.ts';

const begin = (spot: Spot, sizes: string, words: string) => beginSession(catalog(), { spot, sizes, words, picks: [], name: 'Trial' }).job;
const hues = (i: Idea) => i.chosen.flatMap(x => [x.tile, x.second].flatMap(t => t ? [hueOf(t.color)] : []));

test('it takes floors, patios, steps and fireplaces, and leaves wet walls and backsplashes to the other rules', () => {
  assert.equal(forOthers(begin('floor', '12 x 10 ft', '')), 'room'); assert.equal(forOthers(begin('patio', '16 x 12 ft', '')), 'patio'); assert.equal(forOthers(begin('steps', '4 steps 5 ft wide', '')), 'steps'); assert.equal(forOthers(begin('fireplace', '5 ft wide 4 ft high', '')), 'fire');
  assert.equal(forOthers(begin('shower', '5 ft x 3 ft', '')), null); assert.equal(forOthers(begin('backsplash', '10 ft', '')), null);
  assert.equal(feelIn('An old house, but calm'), 'classic'); assert.equal(feelIn('green'), undefined);
});
for (const [spot, sizes, words, want, no] of [['floor', '12 x 10 ft', 'warm terracotta, something classic, no gray', 'clay', 'gray'], ['fireplace', '5 ft wide 4 ft high', 'deep blue, not white', 'blue', 'white'], ['steps', '4 steps 5 ft wide', 'sand, no gray', 'sand', 'gray'], ['patio', '16 x 12 ft', '', null, null]] as const) test(`six for a ${spot}: ${words || 'no wish'}`, () => {
  const job = begin(spot, sizes, words), { ideas } = otherRound(job, catalog()); assert.equal(ideas.length, 6); assert.equal(new Set(ideas.map(i => i.chosen[0].tile.id)).size, 6, 'no tile leads twice');
  if (want) { assert.ok(ideas.filter(i => hues(i).includes(want)).length >= 3); assert.ok(hues(ideas[0]).includes(want)); } if (no) assert.ok(ideas.every(i => !hues(i).includes(no)));
  const { job: laid, ids } = withOthers(job, ideas), kept = designs(readJob(writeJob(laid))); assert.deepEqual(kept.map(d => d.id), ids); assert.deepEqual(kept.map(d => d.name), ideas.map(i => i.name)); assert.ok(kept.every(d => d.job.layers.length));
  const other = otherRound(job, catalog(), { seed: 1 }).ideas, not = otherRound(job, catalog(), { not: [ideas[0].name] }).ideas; assert.notDeepEqual(other.map(i => i.id + i.chosen[0].tile.id), ideas.map(i => i.id + i.chosen[0].tile.id)); assert.ok(not.every(i => i.name !== ideas[0].name));
});
test('a floor gets the small patterns of old houses, and tile the customer picked comes first', () => {
  const old = otherRound(begin('floor', '10 x 8 ft bathroom', 'black and white, vintage'), catalog()).ideas; assert.ok(old.some(i => /^(old-hexagons|flowers|octagon)-/.test(i.id))); for (const i of old) { const l = i.job.layers.flatMap(cutFrom).map(id => lab(i.job.materials.find(m => m.id === id)!.color)[0]); assert.ok(Math.max(...l) > 78 && Math.min(...l) < 36, `${i.name}: black and white, both`); } assert.ok(old.every(i => !/walls/i.test(i.why) || /walls and furniture/.test(i.why)), 'no word of walls that nobody tiles');
  const p = old.find(i => i.id.startsWith('checkered'))!.chosen[0].tile, job = begin('floor', '10 x 8 ft', 'green'), picked = { ...job, wishes: { ...job.wishes!, picks: [{ id: 'p', said: 'that white one', state: 'sure' as const, note: '', tiles: [{ product: p.product!, item: p.sku, name: p.name }] }] } } as typeof job;
  const { ideas } = otherRound(picked, catalog()); assert.equal(ideas[0].chosen[0].tile.sku, p.sku); assert.equal(ideas.length, 6);
});
test('a color refused for a seat or a niche is not refused for the tile', () => {
  const said = (w: string) => { const { want, no } = huesIn(w); return [want, no]; };
  assert.deepEqual(said('old blue and white pottery, no pale blue seat that matches nothing'), [['blue', 'white'], []]);
  assert.deepEqual(said('green, no black niche'), [['green'], []]); assert.deepEqual(said('nothing gray, no blue'), [[], ['blue', 'gray']]);
});
