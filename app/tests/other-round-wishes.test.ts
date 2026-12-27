// What a customer says of a floor, patio, steps or fireplace, in words, is plain to see in the first six (core/otherRound.ts): the color, a border, patterns that people know, and a joint that belongs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hueOf } from '../src/core/firstRound.ts';
import { cutFrom, type BorderLayer } from '../src/core/job.ts';
import { otherRound } from '../src/core/otherRound.ts';
import type { Spot } from '../src/core/saidSizes.ts';
import { beginSession } from '../src/core/session.ts';
import type { Idea } from '../src/core/suggest.ts';
import { lab } from '../src/core/wear.ts';
import { catalog } from '../server/catalog.ts';

const begin = (spot: Spot, sizes: string, words: string) => beginSession(catalog(), { spot, sizes, words, picks: [], name: 'Trial' }).job;
const tiles = (i: Idea) => [...new Set(i.job.layers.flatMap(cutFrom))].map(id => i.job.materials.find(m => m.id === id)!), light = (hex: string) => lab(hex)[0], way = (i: Idea) => i.id.replace(/-\d+$/, '');
test('terracotta for an entry is fired clay in patterns that people know, and no wood or terrazzo', () => {
  const { ideas } = otherRound(begin('floor', '6 x 9 ft', 'entry floor, warm terracotta, old Spanish house'), catalog()); assert.equal(ideas.length, 6); assert.equal(way(ideas[0]), 'star');
  assert.ok(ideas.every(i => tiles(i).some(t => ['clay', 'rose'].includes(hueOf(t.color)))), 'clay in every one'); assert.ok(ideas.every(i => tiles(i).every(t => !/wood|terrazzo/.test(t.name.toLowerCase())) && !/wood|parquet|terrazzo/.test(i.id))); assert.equal(new Set(ideas.map(way)).size, 6, 'no way of laying twice');
  const star = ideas[0].job.layers.find(l => l.type === 'field')!; assert.equal(star.pattern.type, 'star-cross'); assert.equal(new Set(cutFrom(star)).size, 2); assert.ok(tiles(ideas[0]).every(t => t.product && t.sku), 'star and cross are both sold');
  for (const i of ideas) for (const x of i.chosen) if (hueOf(x.tile.color) === 'clay') assert.ok(lab(x.grout.color)[2] > 7, `${i.name}: a joint of sand, no gray, in clay`);
});
test('black and white with a border: every design shows both and has a border, and the scale suits a narrow hall', () => {
  const { ideas } = otherRound(begin('floor', '5 x 12 ft', 'Victorian entry, black and white, a border around it'), catalog()); assert.equal(ideas.length, 6);
  for (const i of ideas) {
    const l = tiles(i).map(t => light(t.color)); assert.ok(Math.max(...l) > 78 && Math.min(...l) < 36, i.name); const band = i.job.layers.find((l): l is BorderLayer => l.type === 'border'); assert.ok(band, `${i.name}: a border`); assert.ok(i.notes.some(n => n.startsWith('Border round the floor: ')), 'and says of what tile');
    assert.ok(i.chosen[0].second === null || Math.min(...i.chosen[0].tile.size) < 1524 / 4.8, 'five squares across or more'); assert.equal(i.job.materials.find(m => band.fill.type === 'tile' && m.id === band.fill.material)!.floors, 'yes');
  }
  assert.ok(ideas.some(i => way(i) === 'flowers')); assert.ok(otherRound(begin('floor', '5 x 12 ft', 'black and white, no border'), catalog()).ideas.filter(i => i.job.layers.some(l => l.type === 'border')).length < 3);
});
test('deep green for a fireplace is deep green in all six, each laid another way', () => {
  const { ideas } = otherRound(begin('fireplace', '60 x 48 in, opening 36 x 30 in', 'Craftsman house, deep green glaze'), catalog()); assert.equal(ideas.length, 6); assert.equal(new Set(ideas.map(way)).size, 6);
  for (const i of ideas) { assert.equal(hueOf(i.chosen[0].tile.color), 'green', i.name); assert.ok(light(i.chosen[0].tile.color) < 48, i.name); }
});
test('blue-gray stone and limestone are heard as colors of stone', () => {
  const steps = otherRound(begin('steps', '3 steps 5 ft wide', 'front steps outside, blue gray stone'), catalog()).ideas; assert.equal(steps.length, 6); assert.ok(steps.every(i => tiles(i).every(t => t.exterior === 'yes')));
  assert.ok(steps.slice(0, 5).every(i => tiles(i).every(t => lab(t.color)[2] < 1.7 || light(t.color) > 89)), 'nothing yellow beside it');
  const patio = otherRound(begin('patio', '14 x 20 ft', 'limestone color, hard winters'), catalog()).ideas; assert.equal(patio.length, 6); assert.ok(patio.every(i => ['sand', 'white'].includes(hueOf(i.chosen[0].tile.color)) && !/deck|clay|slate/.test(i.id))); assert.ok(patio.some(i => i.job.layers.some(l => l.type === 'border')));
  for (const i of patio) assert.ok(tiles(i).every(t => t.exterior === 'yes'));
});
test('where a house stands is no color once one is named', () => {
  const { ideas } = otherRound(begin('fireplace', '5 ft wide 4 ft high', 'white, simple, a cottage by the sea'), catalog()); assert.equal(ideas.length, 6); assert.ok(ideas.slice(0, 4).every(i => light(i.chosen[0].tile.color) > 80));
  for (const i of ideas) if (/^fire-(woven|scales|squares|courses|pickets|hexagons)-/.test(i.id)) assert.ok(light(i.chosen[0].tile.color) - light(i.chosen[0].grout.color) > 8, `${i.name}: a joint one can see`);
});
test('navy and white is navy with white, and terracotta outdoors stays terracotta', () => {
  for (const i of otherRound(begin('floor', '7 x 8 ft', 'mudroom, navy blue and white, vintage'), catalog()).ideas) assert.ok(tiles(i).some(t => ['blue', 'teal'].includes(hueOf(t.color))), `${i.name}: blue`);
  const patio = otherRound(begin('patio', '12 x 16 ft', 'Mediterranean, terracotta, near the garden'), catalog()).ideas; assert.ok(patio.filter(i => tiles(i).some(t => hueOf(t.color) === 'clay')).length >= 5);
});
