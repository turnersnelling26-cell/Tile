// What is not checked is counted once per material, and nothing unchecked passes as checked. Cards of jobs know when their picture is missing or old.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { isTile, readJob } from '../src/core/job.ts';
import { newMaterial, starterMaterials } from '../src/core/starter.ts';
import { sampleOf } from '../src/ui/likeness.ts';
import { countOpen, openOf } from '../src/ui/open.ts';
import { wantsPicture } from '../src/ui/wants.ts';

const sample = (name: string) => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
test('materials that nobody compared with the real product are counted once each, by where they come from', () => {
  const base = newMaterial('tile'), own = { ...base, id: 'own', source: 'Data sheet' }, shop = { ...own, id: 'shop', product: 'p' }, stand = starterMaterials()[0], done = { ...own, id: 'done', verified: true };
  assert.deepEqual([own, shop, stand, done].map(openOf), ['own', 'catalog', 'stand-in', null]);
  assert.deepEqual(countOpen([own, own, shop, stand, done]), { own: 1, catalog: 1, 'stand-in': 1, all: 3, of: 4 });
});
test('every tile and grout of the samples can be pictured, and a mixed-in tile is shown in its mix', () => {
  for (const name of ['kitchen-backsplash', 'hill-country-shower', 'marble-bathroom', 'entryway']) { const job = sample(name); for (const m of job.materials) if (isTile(m) || m.type === 'grout') assert.ok(sampleOf(job, m), `${name}: ${m.name}`); }
  const hill = sample('hill-country-shower'), putty = hill.materials.find(m => /Urban Putty/.test(m.name))!, s = sampleOf(hill, putty)!;
  assert.ok(s.used && s.mixed && s.tile !== putty); assert.equal(sampleOf(hill, hill.materials.find(m => m.type === 'mortar')!), null);
});
test('a card wants a picture when it has none or its job was changed since', () => {
  const at = '2026-12-25T10:00:00.000Z', t = Date.parse(at), j = { at, surfaces: 1, problem: '', picture: null as string | null };
  assert.ok(wantsPicture(j)); assert.ok(!wantsPicture({ ...j, picture: String(t + 1500) })); assert.ok(wantsPicture({ ...j, picture: String(t - 60000) }));
  assert.ok(!wantsPicture({ ...j, surfaces: 0 })); assert.ok(!wantsPicture({ ...j, problem: 'broken' }));
});
