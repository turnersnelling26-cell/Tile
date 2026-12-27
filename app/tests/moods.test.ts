// The ready light, round lamps, daylight through the window, and the places a picture is taken from.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Mesh, PerspectiveCamera, type SpotLight, Vector3 } from 'three';
import { readJob, SCHEMA_VERSION, writeJob, type Job } from '../src/core/job.ts';
import { toRoom } from '../src/core/surface.ts';
import { aim, photo, toScene, type Shot } from '../src/view/camera.ts';
import { fixtures, windowGlow } from '../src/view/light.ts';
import { MOOD_IDS, moodLight, moodOf, moodsFor } from '../src/view/moods.ts';
import { buildScene, tipOf } from '../src/view/scene.ts';
import { intoRoom, shellOf } from '../src/view/shell.ts';

const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8'), sample = (f: string) => readJob(read(`../samples/${f}.json`));
const NAMES = ['hill-country-shower', 'walk-in-shower', 'kitchen-backsplash', 'entryway', 'mural-wall'];

test('a round lamp gives off its lumens, and half its middle light at the edge of the beam', () => {
  const job = sample('walk-in-shower'), l = { ...job.lighting, brightness: 1, whiteBalance: 4000 };
  for (const beam of [15, 40, 60, 110]) {
    const light = fixtures({ ...l, lamps: [{ id: 'a', name: 'A', at: { x: 0, y: 0, z: 2400 }, size: [100, 100], turnDeg: 0, lumens: 800, kelvin: 4000, beam }] })[0] as SpotLight;
    // The fall-off three.js and the path tracer both use: a smooth step in the cosine, from the edge of the cone to its middle.
    const edge = Math.cos(light.angle), at = (angle: number) => { const t = Math.min(1, Math.max(0, (Math.cos(angle) - edge) / (1 - edge))); return light.intensity * t * t * (3 - 2 * t); };
    let lumens = 0; const n = 20000; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI / 2; lumens += at(a) * 2 * Math.PI * Math.sin(a) * (Math.PI / 2 / n); }
    assert.ok(Math.abs(lumens / 0.005 - 800) < 1, `${beam}°: ${lumens / 0.005} lumens`); // 0.005 is the scale of the scene
    assert.ok(Math.abs(at(beam / 2 * Math.PI / 180) / light.intensity - 0.5) < 1e-6);
    light.updateMatrixWorld(true); assert.ok(light.target.getWorldPosition(new Vector3()).y < light.position.y, 'shines down');
  }
});

test('a window gives the room its daylight', () => {
  const l = { ...sample('mural-wall').lighting, daylight: 200, brightness: 1 }, room = 60, panes = 1.1, glow = windowGlow(l, { room, panes });
  // What leaves the panes, spread over a room that sends 60% of it back, is 200 lux on average.
  assert.ok(Math.abs((0.2126 * glow.r + 0.7152 * glow.g + 0.0722 * glow.b) * Math.PI * panes / room / (1 - 0.6) / 0.005 / 200 - 1) < 0.03);
});

test('every ready light fits every room: lamps inside, under the ceiling and clear of cabinets', () => {
  for (const name of NAMES) {
    const job = sample(name), shell = shellOf(job)!;
    assert.deepEqual(moodsFor(job), MOOD_IDS);
    for (const mood of MOOD_IDS) {
      const lit: Job = { ...job, lighting: moodLight(job, mood) };
      assert.equal(moodOf(readJob(writeJob(lit))), mood, `${name}, ${mood}: known again`); // and the format takes it
      if (mood !== 'day') assert.ok(lit.lighting.lamps.length, `${name}, ${mood}`);
      for (const l of lit.lighting.lamps) {
        assert.ok(l.at.z <= shell.ceiling + 0.1 && l.lumens > 20, `${name}, ${mood}: ${l.name}`);
        const { box, held, turnDeg } = shell, [p, q] = intoRoom(turnDeg).to([l.at.x, l.at.y]);
        const out = !(p > Math.min(box.p0, held.p0) && p < Math.max(box.p1, held.p1) && q > Math.min(box.q0, held.q0) && q < Math.max(box.q1, held.q1)) || shell.recess && q > box.q1 && (p < shell.recess.from || p > shell.recess.to);
        assert.ok(!out, `${name}, ${mood}: ${l.name} is outside the room`);
      }
    }
  }
  const kitchen = sample('kitchen-backsplash'), strips = moodLight(kitchen, 'evening').lamps.filter(l => !l.beam), cabinets = kitchen.things.filter(t => t.kind === 'wall-cabinets');
  assert.equal(strips.length, cabinets.length);
  strips.forEach((l, i) => assert.ok(l.at.z < cabinets[i].at.z && l.at.y < cabinets[i].at.y && l.at.x > cabinets[i].at.x && l.at.x < cabinets[i].at.x + cabinets[i].size[0], 'under its cabinet, in front of the wall'));
  const patio = { ...kitchen, surfaces: kitchen.surfaces.map(s => ({ ...s, outdoors: true })) };
  assert.deepEqual(moodsFor(patio), ['day', 'evening', 'even']); assert.equal(moodOf({ ...patio, lighting: moodLight(patio, 'evening') }), 'evening'); assert.equal(moodLight(patio, 'even').lamps.length, 0);
});

test('a picture shows what its place promises', () => {
  const seen = (job: Job, shot: Shot, aspect: number, ids: string[]) => {
    const look = photo(job, shot, aspect)!, camera = new PerspectiveCamera(); aim(camera, look, aspect);
    for (const s of job.surfaces.filter(s => ids.includes(s.id))) for (const p of s.outline) { const q = toScene(toRoom(s, p)).project(camera); assert.ok(q.z < 1 && Math.abs(q.x) <= 1.001 && Math.abs(q.y) <= 1.001, `${job.name}, ${shot}: ${s.name} is cut off`); }
    return look;
  };
  for (const aspect of [0.8, 1.5]) {
    for (const name of ['hill-country-shower', 'walk-in-shower']) {
      const job = sample(name), look = seen(job, 'front', aspect, ['shower-back-wall', 'shower-left-wall']); assert.equal(look.from.z, look.to.z, 'upright lines stay upright');
      seen(job, 'side', aspect, ['shower-back-wall']); seen(job, 'close', aspect, ['shower-niche-back']);
    }
    if (aspect > 1) seen(sample('kitchen-backsplash'), 'front', aspect, /* a long wall does not fit in a tall picture from inside the room */ [sample('kitchen-backsplash').surfaces[0].id]);
  }
  const entry = sample('entryway'); assert.equal(photo(entry, 'front', 1.5), null); assert.ok(photo(entry, 'floor', 1.5)!.from.z < shellOf(entry)!.ceiling);
});

test('tile leans by a hair, never more than 1/32 in from side to side, and lies flat when asked', () => {
  const square = (n: number): [number, number][] => [[0, 0], [n, 0], [n, n], [0, n]];
  for (const n of [25, 300, 1200]) for (let i = 0; i < 200; i++) for (const slope of tipOf(i * 7919, square(n))) assert.ok(Math.abs(slope * n) <= 0.8 && Math.abs(slope) <= 0.006);
  const job = sample('walk-in-shower'), tilted = (j: Job) => { const g = (buildScene(j).scene.getObjectByName(`${j.layers[0].surface}/${j.layers[0].id}/tile`) as Mesh).geometry, n = g.getAttribute('normal'); return Array.from({ length: n.count }, (_, i) => n.getZ(i)).filter(z => z > 0.9 && z < 0.9999999).length; };
  assert.ok(tilted(job) > 0); assert.equal(tilted({ ...job, room: { paint: '#ebe8e1', floor: 'oak', ceiling: null, flat: true } }), 0);
});

test('a job of version 37 opens with nothing changed', () => {
  const old = JSON.parse(read('./fixtures/job-v37.json')); assert.equal(old.schemaVersion, 37); assert.deepEqual(readJob(JSON.stringify(old)), { ...old, schemaVersion: SCHEMA_VERSION });
});
