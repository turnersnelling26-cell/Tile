// Whether the way a picture on tile is made suits the place it lies at in a job: what is offered, what is refused and why, and that the check of a job says so.
import test from 'node:test';
import assert from 'node:assert/strict';
import { choicesFor, methodFindings, placeOf, placeOfAll } from '../src/core/decorPlace.ts';
import { findings } from '../src/core/findings.ts';
import type { FieldLayer, Job, Surface } from '../src/core/job.ts';
import { newPrint } from '../src/core/prints.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { newThing } from '../src/core/things.ts';
import { methodChoices, putPrint } from '../server/prints.ts';

const IN = 25.4;
function job(type: 'wall' | 'floor', patch: Partial<Surface> = {}, method: string | null = null, kind: 'tile' | 'stone' = 'tile'): Job {
  const j = newJob('trial', 'Trial', 'in'), s = { ...newSurface('s', 'Kitchen wall', type, 120 * IN, 48 * IN), ...patch }, tile = { ...newMaterial('tile'), type: kind, id: 'six', name: 'White 6 x 6', size: [6 * IN, 6 * IN] as [number, number] }, w = { ...j, surfaces: [s], materials: [...j.materials, tile] };
  const l = { ...newField('field', 'Tile', 's', 'six', w.materials.find(m => m.type === 'grout')!.id), pattern: { type: 'grid' as const } }, art = { id: 'a', name: 'Lemons', kind: 'svg' as const, data: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"/>', size: [24, 24] as [number, number], source: '', spots: [] }, next = { ...w, layers: [l], artworks: [art] } as Job;
  return { ...next, prints: [{ ...newPrint(next, art, ['field'], 'mural'), at: [6 * IN, 6 * IN], size: [24 * IN, 24 * IN], method }] };
}
const place = (j: Job) => placeOf(j, j.prints![0], j.layers[0] as FieldLayer), said = (j: Job) => findings(j, j.surfaces[0]);

test('the place is read from the surface, and a range counts only where the picture is near it', () => {
  assert.deepEqual(place(job('floor', { wet: true })), { floor: true, wet: true, outdoors: false, heat: false }); assert.equal(place(job('wall', { name: 'Fireplace face' })).heat, true); assert.equal(place(job('wall', { outdoors: true })).outdoors, true);
  const j = job('wall'), range = newThing(j, 'range', j.surfaces[0]), with_ = { ...j, things: [range] }; // stands at the middle, 45 to 75 in
  assert.equal(place(with_).heat, false, 'the picture ends at 30 in'); assert.equal(place({ ...with_, prints: [{ ...j.prints![0], at: [48 * IN, 6 * IN] }] }).heat, true);
  assert.equal(place({ ...with_, things: [{ ...range, at: { ...range.at, x: range.at.x + 4000, y: range.at.y + 4000 } }] }).heat, false);
});
test('a method that does not suit is refused by the check, with the reason; care and unknown are open points', () => {
  const uv = said(job('floor', {}, 'uv')); assert.ok(uv.wrong.some(t => /UV print on finished tile\): not for/.test(t)), uv.wrong.join('\n'));
  assert.ok(said(job('wall', { wet: true }, 'uv')).wrong.some(t => /shower/.test(t))); assert.ok(said(job('wall', { outdoors: true }, 'sublimation')).wrong.some(t => /outdoors/.test(t)));
  const care = said(job('wall', { wet: true }, 'decal')); assert.ok(!care.wrong.some(t => /decal/i.test(t))); assert.ok(care.unsure.some(t => /with care on/.test(t)));
  assert.deepEqual(methodFindings(job('wall', {}, 'glaze-paint')), []); assert.ok(said(job('wall')).unsure.some(t => /nobody has said yet how it is made/.test(t)));
  assert.ok(methodFindings(job('wall', {}, 'nonsense')).some(f => /no way of making it/.test(f.text)));
});
test('what is fired onto ceramic is not offered on stone', () => {
  const j = job('wall', {}, 'decal', 'stone'); assert.ok(methodFindings(j).some(f => f.firm && /fired onto ceramic tile/.test(f.text)));
  assert.ok(choicesFor(j, j.prints![0]).every(c => !['glaze-paint', 'overglaze', 'raised-line', 'screen', 'decal'].includes(c.method.id) || c.verdict.ok === 'no')); assert.equal(choicesFor(j, j.prints![0]).find(c => c.method.id === 'uv')!.verdict.ok, 'unknown');
});
test('a picture over two surfaces has to stand both, and a program is told what suits', () => {
  const j = job('wall'), two: Job = { ...j, surfaces: [j.surfaces[0], { ...j.surfaces[0], id: 't', wet: true }], layers: [j.layers[0], { ...j.layers[0], id: 'more', surface: 't' }], prints: [{ ...j.prints![0], layers: ['field', 'more'] }] };
  assert.equal(placeOfAll(two, two.prints![0]).wet, true); const text = methodChoices(two, two.prints![0]); assert.match(text, /glaze-paint/); assert.match(text.split('Not offered here')[1], /uv \(/);
  assert.equal(putPrint(j, { change: 'mural', method: 'decal' }).job.prints![0].method, 'decal'); assert.equal(putPrint(job('wall', {}, 'decal'), { change: 'mural', method: null }).job.prints![0].method, null);
  assert.throws(() => putPrint(j, { change: 'mural', method: 'spray' }), /There are: glaze-paint/);
});
test('a pattern and its border on one wall are told about once', () => {
  const j = job('wall', { wet: true }, 'uv'), two: Job = { ...j, prints: [j.prints![0], { ...j.prints![0], id: 'border', name: 'Border' }] }; assert.equal(methodFindings(two).length, methodFindings(j).length);
  assert.equal(methodFindings({ ...two, prints: two.prints!.map(p => ({ ...p, method: null })) }).length, 1);
});
