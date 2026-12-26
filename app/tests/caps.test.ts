// A cap on a wainscot: ceramic trim of the catalog in its real face height and look, and a course that stands out over the tile under it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { capsOn, NO_COLOR } from '../src/core/caps.ts';
import { findings } from '../src/core/findings.ts';
import { area, bounds, rect } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { sceneMark } from '../src/core/marks.ts';
import { asMaterial } from '../src/core/products.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { inches } from '../src/core/units.ts';
import { packageHtml } from '../src/install/package.ts';
import { colorSvg } from '../src/share/presentation.ts';
import { buildScene } from '../src/view/scene.ts';
import { catalog } from '../server/catalog.ts';
import { materialLine } from '../server/say.ts';
import { setBehind } from '../server/tools.ts';

const c = catalog(), near = (a: number, b: number, what = '') => assert.ok(Math.abs(a / 25.4 - b) < 0.02, `${what} ${a / 25.4}, not ${b}`), trim = (id: string, item: RegExp) => { const p = c.products.find(p => p.id === id)!, i = p.items.find(i => item.test(i.name))!; return asMaterial(c, p, i, 'cap'); };
const rail = trim('daltile-color-wheel-classic-trim', /^Chair Rail, 2 x 6/);
/** A wall 60 x 42 in of glossy white tile. */
function wainscot(): Job {
  const job = newJob('w', 'W', 'in'), grout = job.materials.find(m => m.type === 'grout')!.id;
  return { ...job, materials: [...job.materials, rail], surfaces: [{ ...newSurface('w', 'Wall', 'wall', inches(60), inches(42)) }], layers: [newField('f', 'Field', 'w', 'white-gloss-3x6', grout)] };
}
const cap = (job: Job, sides: ('top' | 'left')[] = ['top']): Job => readJob(writeJob(setBehind(job, { corners: false, trim: { strip: 'cap', shows: '1/8 in', at: [{ surface: 'w', sides }] } })));

test('a chair rail of the catalog keeps the height of its face, and what its maker does not say is said to be unknown', () => {
  near(rail.covers!, 2); assert.equal(rail.thickness, 0); assert.match(rail.source, /gives no thickness, so how far it stands out is not known/);
  assert.match(materialLine(wainscot(), rail), /thickness not known, takes the place of 2 in of tile along a free edge, no color given: ordered by the color of the tile/);
  assert.equal(trim('daltile-color-wheel-classic-trim', /^Chair Rail Corner/).covers, undefined, 'a corner piece is no run');
  // One with its facts in the catalog has them all.
  const p = c.products.find(p => p.kind === 'tile-trim' && p.items.some(i => i.color && i.thickness))!, i = p.items.find(i => i.color && i.thickness)!, m = asMaterial(c, p, i, 'x'); assert.equal(m.color, i.color); assert.ok(m.thickness > 3); assert.equal(m.covers, m.size[1]);
});

test('along the free top edge it stands in its face height and the color of the tile, in 3D and on the drawings', () => {
  const bare = wainscot(), job = cap(bare), s = job.surfaces[0], [one, ...more] = capsOn(job, s), tile = job.materials.find(m => m.id === 'white-gloss-3x6')!; assert.equal(more.length, 0); assert.deepEqual(capsOn(bare, bare.surfaces[0]), []);
  const b = bounds(one.shapes.map(p => p.outer)); near(b.y0, 40); near(b.y1, 42); near(b.x1 - b.x0, 60); assert.equal(one.color, tile.color); assert.equal(one.finish, tile.finish);
  assert.equal(capsOn({ ...job, materials: job.materials.map(m => m.id === 'cap' ? { ...m, color: '#224433' } : m) }, s)[0].color, '#224433', 'a color that somebody typed counts'); assert.notEqual(rail.color, '#224433'); assert.equal(rail.color, NO_COLOR);
  const built = buildScene(job), names = built.scene.children.map(o => o.name); assert.ok(names.includes('w/cap-edge-2'), names.join()); built.dispose();
  assert.match(packageHtml(job, 'December 26, 2026'), /data-cap="cap"/); assert.equal(colorSvg(job, s, layoutSurface(job, 'w')).split('<path').length, colorSvg(bare, bare.surfaces[0], layoutSurface(bare, 'w')).split('<path').length + 1);
  assert.notEqual(sceneMark(job), sceneMark(bare)); assert.ok(findings(job, s).unsure.some(t => /How thick .*Chair Rail.* its source does not say/.test(t)));
});

test('caps meet in a corner without lying twice, and stop at a door that cuts the top', () => {
  const both = cap(wainscot(), ['top', 'left']), all = capsOn(both, both.surfaces[0]); assert.equal(all.length, 2); near(all.flatMap(x => x.shapes).reduce((t, p) => t + area([p]), 0) / 25.4, 60 * 2 + 40 * 2);
  const job = wainscot(), door = newOpening('d', 'Door', 'door', inches(20), 0, inches(30), inches(42)), cut = cap({ ...job, surfaces: [{ ...job.surfaces[0], openings: [door] }] }); near(capsOn(cut, cut.surfaces[0]).flatMap(x => x.shapes).reduce((t, p) => t + area([p]), 0) / 25.4, 30 * 2);
});

test('a course on top that stands out over the tile is a remark; the same step in the middle of a wall is a problem', () => {
  const job = wainscot(), thick = { ...job.materials.find(m => m.id === 'white-gloss-3x6')!, id: 'thick', name: 'Chair rail', size: [inches(6), inches(2)] as [number, number], thickness: inches(5 / 8) }, at = (y: number, high = 2): Job => ({ ...job, materials: [...job.materials, thick], layers: [...job.layers, { ...newField('cap', 'Cap', 'w', 'thick', (job.layers[0] as FieldLayer).grout), pattern: { type: 'grid' }, region: rect(0, inches(y), inches(60), inches(high)) }] });
  const top = findings(at(40), job.surfaces[0]), low = findings(at(20), job.surfaces[0]); assert.ok(!top.wrong.some(t => /proud/.test(t)), top.wrong.join()); assert.ok(top.unsure.some(t => /^Cap stands 5\/16 in out over Field, as a cap does\. Its lower edge shows/.test(t)), top.unsure.join('\n'));
  assert.ok(low.wrong.some(t => /^Cap stands 5\/16 in proud of Field/.test(t))); assert.ok(!low.unsure.some(t => /as a cap does/.test(t)));
  assert.ok(findings(at(22, 20), job.surfaces[0]).wrong.some(t => /proud/.test(t)), 'a panel up to the top is no cap');
  // With a tiled ceiling on it the edge is not free.
  const lid = { ...job.surfaces[0], id: 'lid', name: 'Lid', type: 'other' as const, outline: rect(0, 0, inches(60), inches(20)), place: { ...job.surfaces[0].place, z: inches(42), tiltDeg: 0 } }, under = at(40);
  const met = { ...under, surfaces: [...under.surfaces, lid] }; assert.ok(findings(met, met.surfaces[0]).wrong.some(t => /proud/.test(t)));
});
