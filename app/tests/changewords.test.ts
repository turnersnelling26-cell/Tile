// The few words that name a change, for Undo and the list of earlier versions.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { changeWords } from '../src/core/changeWords.ts';
import { readJob, type FieldLayer, type Job } from '../src/core/job.ts';

const job = readJob(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8')), [wall] = job.surfaces, field = job.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === wall.id)!;
const layer = (patch: Partial<FieldLayer>): Job => ({ ...job, layers: job.layers.map(l => l === field ? { ...field, ...patch } : l) }), other = (id: string) => job.materials.find(m => m.id !== id)!.id;

test('a change is named after what was done, and where', () => {
  assert.equal(changeWords(job, layer({ material: other(field.material) })), `Tile on ${wall.name}`);
  assert.equal(changeWords(job, layer({ grout: other(field.grout) })), `Grout on ${wall.name}`);
  assert.equal(changeWords(job, layer({ origin: [field.origin[0] + 10, field.origin[1]] })), `Place of the tile on ${wall.name}`);
  assert.equal(changeWords(job, { ...job, layers: job.layers.filter(l => l !== field) }), `Tile removed on ${wall.name}`);
  assert.equal(changeWords(job, { ...job, surfaces: [...job.surfaces, { ...wall, id: 'new', name: 'Side wall' }] }), 'Side wall added');
  assert.equal(changeWords(job, { ...job, surfaces: job.surfaces.map(s => s === wall ? { ...s, outline: s.outline.map(([x, y]): [number, number] => [x * 1.1, y]) } : s) }), `Size of ${wall.name}`);
  assert.equal(changeWords(job, { ...job, client: 'A. Client' }), 'Client'); assert.equal(changeWords(job, job), '');
});

test('the same change on several surfaces is said once, and many changes are counted', () => {
  const all = job.layers.filter((l): l is FieldLayer => l.type === 'field'), grouted = { ...job, layers: job.layers.map(l => l.type === 'field' ? { ...l, joint: l.joint + 1 } : l) }, places = [...new Set(all.map(l => job.surfaces.find(s => s.id === l.surface)!.name))];
  assert.equal(changeWords(job, grouted), places.length > 3 ? `Grout joints on ${places.length} surfaces` : `Grout joints on ${places.length > 1 ? `${places.slice(0, -1).join(', ')} and ${places.at(-1)}` : places[0]}`);
  assert.match(changeWords(job, { ...layer({ grout: other(field.grout) }), client: 'A', notes: 'B' }), /^Grout on .+, and 2 more changes$/);
  assert.match(changeWords(job, { ...job, client: 'A', notes: 'B' }), /^Client and notes$/);
});

test('an opening is told from its wall, moved from changed', () => {
  const at = job.surfaces.find(s => s.openings.length)!, [o] = at.openings, put = (openings: typeof at.openings) => ({ ...job, surfaces: job.surfaces.map(s => s === at ? { ...s, openings } : s) });
  assert.equal(changeWords(job, put([{ ...o, outline: o.outline.map(([x, y]): [number, number] => [x + 50, y]) }, ...at.openings.slice(1)])), `${o.name} moved on ${at.name}`);
  assert.equal(changeWords(job, put(at.openings.slice(1))), `${o.name} removed on ${at.name}`);
});
