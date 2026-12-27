// What a design of the first round brings besides wall tile (core/roundRoom.ts): the metal to be seen, cabinets in the wood that was named, a shower floor and curb that go with the walls and are called what they are.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { firstRound, hueOf } from '../src/core/firstRound.ts';
import type { Job } from '../src/core/job.ts';
import { joinCatalog } from '../src/core/products.ts';
import { kitchenWood } from '../src/core/roundRoom.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { buildSpace, newShape } from '../src/core/spaces.ts';
import { startedJob } from '../src/core/starter.ts';
import { lab } from '../src/core/wear.ts';
import { woodColor } from '../src/core/woods.ts';


const dir = new URL('../src/catalog/', import.meta.url), c = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const space = (kind: 'backsplash' | 'shower', words: string): Job => { const { surfaces } = kind === 'shower' ? buildShower(newShower('in', 2)) : buildSpace({ name: 'Trial', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: newShape(kind, 'in') }); return { ...startedJob('trial', 'Trial', 'in'), surfaces, wishes: { words, likes: [], picks: [] } }; };

test('brass that was asked for is there to be seen, the floor is pale and warm or in the color asked for, and a curb without a bench is called a curb', () => {
  const { drafts } = firstRound(space('shower', 'deep green and warm white, brass, no gray'), c); assert.equal(drafts.length, 6);
  for (const d of drafts) {
    assert.equal(d.metal?.family, 'brass', d.name); assert.ok(d.job.parts.some(p => p.fixture), `${d.name}: fittings`); assert.ok(JSON.stringify(d.job).includes('Satin brass anodized aluminum'), `${d.name}: trim`);
    const pan = d.places.find(p => p.where === 'Shower floor')!; assert.ok(lab(pan.tile[0].color)[0] > 80 || hueOf(pan.tile[0].color) === 'green', `${d.name}: ${pan.tile[0].name}`);
    assert.ok(d.places.some(p => p.where === 'Curb') && !d.places.some(p => /bench/i.test(p.where)), d.places.map(p => p.where).join());
    for (const m of d.places[0].tile) assert.ok(!['blue', 'teal'].includes(hueOf(m.color)), `${d.name}: ${m.name}`);
  }
});

test('a backsplash stands between cabinets in the wood that was named, and things that are drawn already stay as they are', () => {
  const job = space('backsplash', 'oak kitchen, blue like the sea'), { drafts } = firstRound(job, c);
  for (const d of drafts) { const base = d.job.things.find(t => t.name.endsWith(', oak')); assert.equal(base?.color, woodColor('oak'), d.name); }
  const own = { ...drafts[0].job.things[0], id: 'own', name: 'Own cabinet' }; for (const d of firstRound({ ...job, things: [own] }, c).drafts) assert.deepEqual(d.job.things.map(t => t.id), ['own']);
  assert.equal(kitchenWood('white oak floors and a quiet wall'), null); assert.equal(kitchenWood('walnut kitchen'), 'walnut');
});
