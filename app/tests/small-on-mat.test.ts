// Small stones and mosaic over a mat whose maker names a smallest tile: said on the surface, on paper in Spanish, and when the build-up is chosen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { MAT_LEAST, smallOnMat } from '../src/core/checks.ts';
import { findings } from '../src/core/findings.ts';
import { checkJob, type Job, type Material } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { lengthMm } from '../src/core/catalog.ts';
import { newBorder, newField, newInlay, newMosaic, newSurface, startedJob } from '../src/core/starter.ts';
import { readBorders } from '../src/core/borderDesign.ts';
import { inches } from '../src/core/units.ts';
import { packageHtml } from '../src/install/package.ts';
import { speak } from '../src/install/spanish.ts';
import { catalog } from '../server/catalog.ts';

const borders = readBorders(readFileSync(new URL('../../inlay/borders/borders.json', import.meta.url), 'utf8'));
const all = catalog(), base = startedJob('t', 'T', 'in');
const floor = (add: Partial<Job> = {}): Job => checkJob({ ...base, surfaces: [newSurface('s', 'Hall', 'floor', inches(96), inches(72))], layers: [newField('f', 'Field', 's')], ...add });
/** The field in another size, whole or as chips on a sheet. */
const sized = (w: number, h: number, more: Partial<Material> = {}): Job => { const job = floor(), id = (job.layers[0] as { material: string }).material; return checkJob({ ...job, materials: job.materials.map(m => m.id === id ? { ...m, name: 'Test tile', size: [inches(w), inches(h)], ...more } : m) }); };
const plan = (job: Job, system: 'schluter' | 'laticrete' | 'custom' = 'schluter', skip: string[] = []) => assemble(job, all, { ...startBuild(job), system, floor: 'concrete', skip });
const found = (job: Job) => findings(job, job.surfaces[0]).wrong.filter(x => /too small for the mat/.test(x));
const told = (p: ReturnType<typeof plan>) => p.warnings.filter(x => /too small for the mat/.test(x));

test('the limits are those of the catalog', () => {
  const said = all.products.filter(p => p.kind === 'uncoupling').flatMap(p => { const f = p.facts.find(f => f.label === 'Smallest tile'); return f ? [[p.id, lengthMm(f.value.split(/ x |;/)[0].replace(/"$/, ' in'))] as const] : []; });
  assert.ok(said.length >= 6);
  assert.deepEqual(Object.fromEntries(said), MAT_LEAST);
});

test('a border of small stones over DITRA is said by its layer, its mat, the limit and what to do', () => {
  const job = floor(), made = newBorder('b', 'Vine border', 's', borders.find(b => b.id === 'flower-vine')!, job.materials, job.layers[0].grout);
  const p = plan(floor({ layers: [...job.layers, made.layer], materials: [...job.materials, ...made.materials] })), [text, ...more] = found(p.job);
  assert.equal(p.job.materials.find(m => m.id === p.job.surfaces[0].waterproofing)?.product, 'schluter-ditra');
  assert.equal(more.length, 0, 'the field of large tile is not named');
  assert.match(text, /^Vine border: \d+ of its pieces are too small for the mat under them\. The maker of DITRA asks for tile of at least 2 in each way\. Leave the mat out there, or keep the small pieces off it\.$/);
  const [warning] = told(p); assert.match(warning, /^Hall: Vine border: .*in the plan all the same, because .*“floor-mat”.*slab itself/);
  const { html } = speak(packageHtml(p.job, 'today'), p.job, 'es'); assert.match(html, /demasiado chicas para el tapete/); assert.doesNotMatch(html, /too small for the mat/);
  // Without the mat there is nothing to say, and STRATA_MAT names no smallest tile.
  for (const q of [plan(p.job, 'schluter', ['floor-mat']), plan(p.job, 'laticrete')]) assert.deepEqual([found(q.job), told(q)], [[], []]);
  assert.match(found(plan(p.job, 'custom').job)[0], /RedGard Uncoupling Mat/);
});

test('stones of an inlay are judged one by one, and chips of a mosaic too', () => {
  const job = floor(), design = { id: 'd', canvas: { rect: [20, 10] as [number, number] }, ground: 'W', stones: { W: 'crema', V: 'emperador' }, seams: 'bisect' as const, parts: [{ t: 'disc' as const, c: [5, -2] as [number, number], r: 0.5, s: 'V' }] };
  const lay = (make: typeof newInlay | typeof newMosaic) => { const { layer, materials } = make('i', 'Middle', 's', design, [inches(48), inches(36)], [inches(20), inches(10)], job.materials, job.layers[0].grout); return plan(floor({ layers: [...job.layers, layer], materials: [...job.materials, ...materials] })).job; };
  const inlay = lay(newInlay), pieces = layoutSurface(inlay, 's').layers.find(l => l.layer.id === 'i')!.pieces, count = Number(/Middle: (\d+)/.exec(found(inlay)[0])![1]);
  assert.ok(count >= 1 && count < pieces.length, `${count} of ${pieces.length}: the large stones round the 1 in disc are fine`);
  const mosaic = lay(newMosaic), chips = layoutSurface(mosaic, 's').layers.find(l => l.layer.id === 'i')!.pieces.length;
  assert.equal(smallOnMat(mosaic, mosaic.surfaces[0], layoutSurface(mosaic, 's'))[0].text.match(/\d+/)![0], String(chips));
});

test('field tile goes by its size before it is cut, on sheets or not', () => {
  assert.deepEqual(found(plan(sized(12, 12)).job), [], 'narrow cuts along a wall are not small tile');
  assert.deepEqual(found(plan(sized(1.9375, 1.9375)).job), [], 'nominal 2 in');
  for (const job of [sized(1, 1), sized(1, 1, { sheet: { across: 12, up: 12, joint: 1.5, offset: 0 } }), sized(1, 6)]) { const p = plan(job); assert.match(found(p.job)[0], /^Field: Test tile is too small for the mat under it\./); assert.equal(told(p).length, 1); }
});
