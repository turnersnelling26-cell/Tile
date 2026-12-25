// What a finish is made of: read from the maker's words, measured as a gloss meter would, and built into the scene.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import type { Mesh, MeshPhysicalMaterial } from 'three';
import { readCatalog } from '../src/core/catalog.ts';
import { easeOf, edgeSaid, finishSaid, glossUnits, isSanded, SURFACE_IDS, SURFACES, surfaceOf, unreadFinishes } from '../src/core/finishes.ts';
import { area, rect, subtract, type Point } from '../src/core/geometry.ts';
import { readJob, SCHEMA_VERSION } from '../src/core/job.ts';
import { editMaterial } from '../src/core/library.ts';
import { lookFromWords } from '../src/core/looks.ts';
import { asMaterial, joinCatalog } from '../src/core/products.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { wandering } from '../src/view/finish.ts';
import { buildScene } from '../src/view/scene.ts';

const folder = new URL('../src/catalog/', import.meta.url), catalog = joinCatalog(readdirSync(folder).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, folder), 'utf8')))));

test('every surface shines as much as it says, by a gloss meter at 60 degrees', () => {
  assert.ok(glossUnits(0.05) > 85 && glossUnits(0.05) < 90, 'a mirror of glass, index 1.5, reads a little under black glass of 1.567');
  assert.ok(glossUnits(0.2) > glossUnits(0.3) && glossUnits(0.3) > glossUnits(0.5));
  for (const k of SURFACE_IDS) { const b = SURFACES[k], g = glossUnits(b.coat ?? b.rough, 1.5, b.metal ? 0.6 : 0); assert.ok(g >= b.gloss[0] && g <= b.gloss[1], `${k}: ${g.toFixed(1)} is not in ${b.gloss}`); assert.ok(b.basis.length > 20); }
});

test('a finish is read from the maker’s words, and what is not known is listed, not guessed', () => {
  const said = (name: string, body: 'porcelain' | 'ceramic' | 'stone' | 'glass' | 'metal' = 'porcelain') => finishSaid({ name, body }).surface;
  assert.deepEqual([said('A, polished'), said('A, polished', 'stone'), said('A, polished', 'ceramic'), said('A, satin polished'), said('A, light polished'), said('A, unpolished'), said('A, abrasive'), said('A, honed', 'stone'), said('A, tumbled', 'stone')],
    ['polished', 'polished', 'glazed', 'honed', 'honed', 'matte', 'grip', 'honed', 'natural']);
  assert.deepEqual([said('A, undulated glossy', 'ceramic'), said('A, undulated matte', 'ceramic'), said('A, glossy', 'ceramic'), said('A, glass, random linear', 'glass'), said('A, matte, hexagon mosaic', 'glass'), said('A, woven textured'), said('Metal, 2 x 2', 'metal')], ['handmade', 'matte', 'glazed', 'glass', 'matte', 'structured', 'metallic']);
  // Glass is glass by its material, whether or not its name says so; a mix stays open.
  assert.deepEqual([said('Savoy, picket mosaic', 'glass'), said('Savoy, mixed, picket mosaic', 'glass'), said('Savoy, picket mosaic', 'ceramic')], ['glass', null, null]);
  // The name of the series is not a finish.
  assert.equal(finishSaid({ name: 'Polished Dreams, plank', body: 'porcelain' }).surface, null);
  const tiles = catalog.products.filter(p => p.kind === 'tile' || p.kind === 'mosaic'), unread = unreadFinishes(catalog);
  assert.ok(tiles.filter(p => finishSaid(p).surface).length > 0.9 * tiles.length); assert.ok(unread.length > 0 && unread.length < 0.05 * tiles.length && unread.every(x => /mix/.test(x.words)), unread.map(x => x.words).join('; '));
  assert.ok(lookFromWords(unread[0].product, unread[0].product.items[0])!.from.some(f => f.words === unread[0].words && /compared with a sample/.test(f.gave)));
});

test('a product brings its surface, the words and the sides into the job, and a person can change them', () => {
  const p = catalog.products.find(p => p.kind === 'tile' && edgeSaid(p) === 'rectified' && finishSaid(p).surface === 'polished' && p.items[0].size)!, m = asMaterial(catalog, p, p.items[0], 'x');
  assert.equal(m.surface, 'polished'); assert.match(m.finishWords!, /polished/); assert.equal(m.edge, 'rectified'); assert.ok(easeOf(m) < easeOf({ ...m, edge: 'pressed' }));
  const honed = editMaterial(m, { surface: 'honed' }); assert.deepEqual([honed.surface, honed.finish, honed.finishWords], ['honed', 'satin', undefined]);
  const matte = editMaterial(honed, { finish: 'matte' }); assert.equal(matte.surface, undefined); assert.equal(surfaceOf(matte), 'matte');
  assert.equal(surfaceOf({ type: 'stone', finish: 'gloss' }), 'polished'); assert.equal(surfaceOf({ type: 'tile', finish: 'gloss' }), 'glazed'); assert.equal(surfaceOf({ type: 'glass', finish: 'gloss' }), 'glass');
  const old = JSON.parse(readFileSync(new URL('./fixtures/job-v35.json', import.meta.url), 'utf8')); assert.equal(old.schemaVersion, 35); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});

test('grout is sanded by its name, or by the width of the joint', () => {
  const g = (name: string, joint: number) => isSanded({ name, type: 'grout' }, joint);
  assert.deepEqual([g('Unsanded grout', 6), g('Non-sanded', 6), g('Sanded grout', 1.6), g('Grout', 1.6), g('Grout', 3.175)], [false, false, true, false, true]); assert.equal(isSanded({ name: 'Sanded caulk', type: 'sealant' }, 5), false);
});

test('handmade sides wander inwards only, and a cut stays straight', () => {
  const whole = rect(0, 0, 200, 100), cut = { outer: rect(0, 0, 120, 100), holes: [] }, w = wandering(cut, whole, 'a');
  assert.ok(area(subtract([w], [cut])) < 0.01); assert.ok(area([cut]) - area([w]) > 20 && area([cut]) - area([w]) < 0.8 * 340);
  assert.deepEqual(w.outer.filter(([x]: Point) => x > 119.9).length, 2, 'the cut side has only its two corners'); assert.deepEqual(wandering(cut, whole, 'a'), w);
});

test('the scene has a glaze as a layer of its own, glass that is seen into, and hollow joints', () => {
  const build = (surface: typeof SURFACE_IDS[number], recess = 0) => {
    const j = newJob('t', 'T', 'mm'), t = { ...newMaterial('tile'), id: 't', size: [200, 100] as [number, number], thickness: 8, color: '#406080', variation: 0, ...{ surface, finish: SURFACES[surface].finish }, type: surface === 'glass' ? 'glass' as const : 'tile' as const };
    j.materials.push(t); j.surfaces = [newSurface('s', 'S', 'wall', 1000, 600)]; j.layers = [{ ...newField('l', 'L', 's'), material: 't', joint: 3, groutRecess: recess }];
    const { scene } = buildScene(j, false); return (n: string) => scene.getObjectByName(`s/l/${n}`) as Mesh<any, MeshPhysicalMaterial> | undefined;
  }, top = (m: Mesh<any, any>) => { m.geometry.computeBoundingBox(); return m.geometry.boundingBox.max.z * 1000; };
  assert.equal(build('glazed')('tile')!.material.clearcoat, 1); assert.equal(build('polished')('tile')!.material.clearcoat, 0); assert.ok(build('metallic')('tile')!.material.metalness > 0.5);
  const glass = build('glass'), layer = top(glass('tile-front')!); assert.ok(layer - top(glass('tile')!) > 2.5); assert.ok(Math.abs(layer - top(build('glazed')('tile')!)) < 0.01, 'the face is where it was');
  assert.ok(top(glass('bed')!) < top(glass('tile')!), 'no grout between the back and the front');
  const matte = build('matte', 1), hollow = matte('hollow')!; assert.ok(top(hollow) > top(matte('grout')!) + 0.2 && top(hollow) < top(matte('tile')!));
  // The model tile has no variation from piece to piece, so any second shade is the rim.
  const shades = (k: typeof SURFACE_IDS[number]) => { const c = build(k)('tile')!.geometry.getAttribute('color'), all = Array.from({ length: c.count }, (_, i) => c.getX(i) as number); return Math.min(...all) / Math.max(...all); };
  assert.ok(shades('handmade') < 0.8, 'darker toward the edges'); assert.ok(shades('polished') > 0.999, 'and even where there is no glaze to gather');
});
