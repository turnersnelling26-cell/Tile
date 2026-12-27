// Fittings follow the face of the tile they hang on (core/onFace.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob, type Job } from '../src/core/job.ts';
import { faceOf } from '../src/core/things.ts';
import { settle } from '../src/core/through.ts';

const tub = readJob(readFileSync(new URL('../samples/white-star-tub.json', import.meta.url), 'utf8')), left = tub.surfaces.find(s => s.id === 'tub-surround-left-wall')!, valve = (j: Job) => j.things.find(t => t.kind === 'shower-valve')!;
const thicker = (by: number): Job => { const ids = new Set(tub.layers.filter(l => l.surface === left.id).flatMap(l => l.type === 'field' ? [l.material, ...'others' in l.pattern ? l.pattern.others : []] : [])); return { ...tub, materials: tub.materials.map(m => ids.has(m.id) ? { ...m, thickness: m.thickness + by } : m) }; };

test('the sample has its valve on the face of the tile', () => assert.ok(Math.abs(valve(tub).at.x - left.place.x - faceOf(tub, left)) < 0.1, `${valve(tub).at.x} ${left.place.x} ${faceOf(tub, left)}`));

test('thicker tile takes valve, shower head and spout along, and nothing else', () => {
  const now = settle(tub, thicker(8)), went = now.things.filter((t, i) => JSON.stringify(t.at) !== JSON.stringify(tub.things[i].at)); assert.ok(went.length >= 3 && went.every(t => /shower|spout|diverter|hand/.test(t.kind)), went.map(t => t.kind).join());
  assert.ok(Math.abs(valve(now).at.x - valve(tub).at.x - 8) < 0.01); assert.equal(valve(now).at.z, valve(tub).at.z);
});

test('tile laid after the fittings were chosen brings them to its face; one moved by hand stays', () => {
  const bare: Job = { ...tub, layers: tub.layers.filter(l => l.surface !== left.id), things: tub.things.map(t => t.id === valve(tub).id ? { ...t, at: { ...t.at, x: left.place.x } } : t) }, now = settle(bare, { ...bare, layers: tub.layers });
  assert.ok(Math.abs(valve(now).at.x - left.place.x - faceOf(tub, left)) < 0.1);
  const own: Job = { ...tub, things: tub.things.map(t => t.id === valve(tub).id ? { ...t, at: { ...t.at, x: t.at.x + 30 } } : t) }, after = settle(own, { ...own, materials: thicker(8).materials }); assert.equal(valve(after).at.x, valve(own).at.x);
});
