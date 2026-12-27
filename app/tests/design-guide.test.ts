// The guide for the AI that designs (docs/DESIGNING.md): short, and every recipe in it names real tile and formulas that work.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { compose, WAYS } from '../src/core/compose.ts';
import { cover } from '../src/core/lay.ts';
import { asMaterial, joinCatalog } from '../src/core/products.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';

const guide = readFileSync(new URL('../../docs/DESIGNING.md', import.meta.url), 'utf8'), catalog = joinCatalog(['daltile', 'marazzi', 'msi'].map(f => readCatalog(JSON.parse(readFileSync(new URL(`../src/catalog/${f}.json`, import.meta.url), 'utf8')))));

test('it is short enough to be read, and has six recipes', () => { assert.ok(guide.length < 9000, String(guide.length)); assert.equal(guide.match(/^\d\. /gm)!.length, 6); });
test('each tile it names is in the catalog, and each formula gives a wall of several colors or turns', () => {
  const named = [...guide.matchAll(/"product": "([^"]+)", "item": "([^"]+)"/g)]; assert.ok(named.length >= 8);
  for (const [, id, item] of named) assert.ok(catalog.products.find(p => p.id === id)?.items.some(i => i.name === item), `${id}: ${item}`);
  const paints = [...guide.matchAll(/"paint": (\[\{.*?\}\])(?=[,}])/g)].map(m => JSON.parse(m[1])); assert.ok(paints.length >= 4);
  for (const paint of paints) {
    const names = [...new Set(paint.flatMap((p: { tiles: string[] }) => p.tiles))] as string[], job = { ...startedJob('g', 'G', 'in'), surfaces: [newSurface('wall', 'Wall', 'wall', 2400, 2400)], layers: [] }, one = job.materials.find(m => m.id === 'white-gloss-3x6')!;
    const full = { ...job, materials: [...job.materials, ...names.map((n, i) => ({ ...one, id: `t-${n}`, name: n, color: `#${(i + 2).toString(16).repeat(6)}` }))] } as typeof job, laid = cover(full, full.surfaces[0], full.materials.find(m => m.id === `t-${names[0]}`)!, { pattern: 'grid', grout: job.materials.find(m => m.type === 'grout')!.id } as never).job;
    const made = compose(laid, { surfaces: ['wall'], unit: 25.4, tiles: Object.fromEntries(names.map(n => [n, `t-${n}`])), paint }); assert.equal(made.tiles.length, names.length, 'every color comes in'); assert.ok(made.tiles.every(t => t.count > 20), JSON.stringify(made.tiles));
  }
  for (const [, way] of guide.matchAll(/"turn": "([a-z-]+)"/g)) assert.ok(Object.hasOwn(WAYS, way), way);
  const half = catalog.products.find(p => p.id === 'daltile-stencil-half-moon-matte')!; assert.ok(asMaterial(catalog, half, half.items[0], 'x').motif);
});
