// Grout found the way it is asked for at the counter, and the sealant that goes with it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { faults, readCatalog } from '../src/core/catalog.ts';
import { findGrouts, GROUT_MAKES, groutMake, isGroutLine, matchingSealants, sealantToMatch, takesJoint } from '../src/core/grouts.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { joinCatalog, useProduct } from '../src/core/products.ts';
import { inches } from '../src/core/units.ts';
import { wear } from '../src/core/wear.ts';
import { catalog } from '../server/catalog.ts';

const base = { body: '', shape: '', face: '', wet: 'unknown', floors: 'unknown', exterior: 'unknown', dcof: null, joint: null, coverage: [], facts: [], goesWith: [] }, pack = { kind: 'bag', pieces: null, area: null, litres: null, kg: null };
const items = (code: string, list: [string, string][]) => list.map(([name, color], n) => ({ sku: `${code}${n + 1}`, seen: `${code}${n + 1}`, name, color, size: null, thickness: null, pack })), proof = [{ source: 's', page: '', says: '1/16 to 1/8', for: ['sku', 'joint'] }];
/** Made up for these tests. */
const file = readCatalog({ kind: 'tile-catalog', sources: [{ id: 's', title: 'Sheet', url: 'https://example.com/a', by: 'maker', dated: '', read: '2026-12-24' }], products: [
  { ...base, id: 'a-thin', maker: 'Alba', name: 'Thin Unsanded Grout', kind: 'grout', about: 'For narrow joints.', joint: ['1/16 in', '1/8 in'], proof, items: items('T', [['#09 Natural Gray, 5 lb bag', '#82796b'], ['#09 Natural Gray, 10 lb bag', '#82796b'], ['#10 Snow White', '#f3f2ee'], ['#11 Pewter', '#7f8488']]) },
  { ...base, id: 'a-epoxy', maker: 'Alba', name: 'Hard Epoxy Grout', kind: 'epoxy-grout', about: 'Two parts.', proof, items: items('E', [['#9 Natural Grey', '#82796b'], ['#12 Walnut', '#5f4a3a'], ['#13 Lagoon', '#2f6f86']]) },
  { ...base, id: 'b-tub', maker: 'Borea', name: 'Tub Pre-Mixed Grout', kind: 'grout', about: 'Ready to use.', proof, items: items('B', [['Bone', '#dccdb0'], ['Coal', '#2f2f31']]) },
  { ...base, id: 'a-caulk', maker: 'Alba', name: 'Acrylic Caulk', kind: 'sealant', about: 'Caulk.', proof, items: items('C', [['#9 Natural Gray', '#82796b'], ['#12 Walnut', '#5f4a3a']]) },
  { ...base, id: 'a-silicone', maker: 'Alba', name: '100% Silicone', kind: 'sealant', about: 'Silicone.', proof, items: items('S', [['#9 Natural Gray', '#82796b']]) },
] }), c = joinCatalog([file]), names = (text: string, more = {}) => findGrouts(c, { text, ...more }).map(x => `${x.p.id} ${x.i.name.split(',')[0]}`);

test('grout is found by color words, number, make and maker, once for each color', () => {
  assert.deepEqual(faults(file), []);
  assert.deepEqual(names('warm gray'), ['a-thin #09 Natural Gray', 'a-epoxy #9 Natural Grey']); assert.deepEqual(names('warm grey, epoxy'), ['a-epoxy #9 Natural Grey']); assert.deepEqual(names('cool gray'), ['a-thin #11 Pewter']);
  assert.deepEqual(names('brown'), ['a-epoxy #12 Walnut']); // the gray that measures nearly brown is called gray, which settles it
  assert.deepEqual(names('charcoal'), []); assert.deepEqual(names('black'), ['b-tub Coal']); assert.deepEqual(names('cream'), ['b-tub Bone']); assert.deepEqual(names('blue'), ['a-epoxy #13 Lagoon']);
  assert.deepEqual(names('#9'), ['a-thin #09 Natural Gray', 'a-epoxy #9 Natural Grey']); assert.deepEqual(names('pewter'), ['a-thin #11 Pewter']); assert.deepEqual(names('borea dark'), ['b-tub Coal']); assert.deepEqual(names('unsanded white'), ['a-thin #10 Snow White']);
  assert.deepEqual(names('', { make: 'ready-mixed' }), ['b-tub Bone', 'b-tub Coal']); assert.equal(names('', { maker: 'Alba' }).length, 6); assert.deepEqual(names('no such thing'), []);
  assert.deepEqual(names('gray', { joint: inches(1 / 4) }), ['a-epoxy #9 Natural Grey']); // the thin one stops at 1/8 in; the epoxy does not say
});

test('silicone in the color of the grout comes before caulk, and there is none where its maker has none', () => {
  const of = (id: string, n: number) => { const p = file.products.find(p => p.id === id)!; return matchingSealants(c, p, p.items[n]).map(x => x.p.id); };
  assert.deepEqual(of('a-thin', 0), ['a-silicone', 'a-caulk']); assert.deepEqual(of('a-epoxy', 1), ['a-caulk']); assert.deepEqual(of('a-epoxy', 2), []); assert.deepEqual(of('b-tub', 0), []);
});

test('the sealant in corners and movement joints follows the grout', () => {
  const job: Job = readJob(readFileSync(new URL('../samples/walk-in-shower.json', import.meta.url), 'utf8')), wall = job.layers.find((l): l is FieldLayer => l.surface === 'shower-back-wall' && l.type === 'field')!, p = file.products[0], other = file.products[2];
  const grout = (id: string, n: number) => { const q = file.products.find(x => x.id === id)!, { job: next, id: made } = useProduct(job, c, q, q.items[n]); return wear(next, [wall.id], { grout: next.materials.find(m => m.id === made)! }); };
  assert.ok(job.surfaces.find(s => s.id === wall.surface)!.edges.some(e => e.sealant), 'the sample has sealant in its corners');
  const a = grout(p.id, 0), made = sealantToMatch(a.job, c, a.layers), back = made.job.surfaces.find(s => s.id === wall.surface)!; assert.equal(made.sealant!.name, '100% Silicone, #9 Natural Gray');
  assert.ok(back.edges.every(e => !e.sealant || e.sealant === made.sealant!.id)); assert.deepEqual(back.edges.map(e => !!e.sealant), job.surfaces.find(s => s.id === wall.surface)!.edges.map(e => !!e.sealant)); // only where there was some
  assert.deepEqual(made.job.surfaces.filter(s => s.id !== wall.surface), a.job.surfaces.filter(s => s.id !== wall.surface)); readJob(writeJob(made.job));
  const b = grout(other.id, 0); assert.equal(sealantToMatch(b.job, c, b.layers).sealant, null);
});

test('the five makers a contractor asks for are there, each with colors to choose by picture', () => {
  const lines = catalog().products.filter(isGroutLine);
  for (const maker of ['MAPEI', 'LATICRETE', 'Custom Building Products', 'ARDEX', 'Bostik']) {
    const own = lines.filter(p => p.maker === maker); assert.ok(own.length >= 2, `${maker} has ${own.length} lines with colors`);
    assert.ok(findGrouts(catalog(), { maker }).length >= 30, `${maker}: whole ranges of colors`); for (const p of own) assert.ok(findGrouts(catalog(), { line: p.id }).length >= 1, p.id);
  }
  for (const [k] of GROUT_MAKES) assert.ok(lines.some(p => groutMake(p) === k), k);
  assert.ok(findGrouts(catalog(), { text: 'warm gray epoxy' }).length > 10); assert.ok(lines.some(p => !takesJoint(p, inches(3 / 4))));
});
