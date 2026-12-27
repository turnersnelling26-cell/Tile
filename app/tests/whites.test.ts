// White tile made by hand, the cover of a drain, light for judging color, and pictures side by side: what customers of trial sessions took for faults in pictures of good designs. Measured without a browser.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Mesh, MeshPhysicalMaterial } from 'three';
import { area, bounds, intersect, poly, type Ring } from '../src/core/geometry.ts';
import { readJob, type Job } from '../src/core/job.ts';
import { lab } from '../src/core/wear.ts';
import { alike, nearlyAs } from '../src/view/develop.ts';
import { dim } from '../src/view/finish.ts';
import { coverOf, inTray, plateOf } from '../src/view/grate.ts';
import { daylight } from '../src/view/light.ts';
import { moodLight } from '../src/view/moods.ts';
import { buildScene } from '../src/view/scene.ts';
import { castHex, SHADES } from '../src/view/slab.ts';

const glaze = (color: string, variation: number) => Array.from({ length: SHADES }, (_, s) => castHex({ color, variation, finish: 'gloss', type: 'tile', surface: 'handmade' }, s));
test('a white glaze has no gray pieces: what is darker is creamier, and all of them together keep its color', () => {
  for (const [color, variation] of [['#eeebe2', 16], ['#ede8e1', 6], ['#f8f4e4', 21], ['#efeee9', 14]] as const) {
    const own = lab(color), all = glaze(color, variation).map(c => lab(c)), dark = all.slice(0, 4), light = all.slice(-4), mean = (of: number[][], i: number) => of.reduce((t, c) => t + c[i], 0) / of.length;
    assert.ok(Math.min(...all.map(c => c[0])) > own[0] - 4, `${color}: none much darker`); assert.ok(Math.max(...all.map(c => c[0])) > own[0] + 1, `${color}: some are lighter`);
    assert.ok(mean(dark, 2) > mean(light, 2) + 0.7, `${color}: ${mean(dark, 2).toFixed(1)} against ${mean(light, 2).toFixed(1)}`); assert.ok(all.every(c => c[2] > 0), 'none is blue');
    for (const i of [0, 1, 2]) assert.ok(Math.abs(mean(all, i) - own[i]) < 0.5, color);
  }
});
test('a deep glaze is as lively as it was', () => { const light = glaze('#3d656d', 16).map(c => lab(c)[0]); assert.ok(Math.max(...light) - Math.min(...light) > 8); });

const shower = readJob(readFileSync(new URL('../samples/herringbone-shower.json', import.meta.url), 'utf8')), at = shower.surfaces.find(s => s.openings.some(o => o.type === 'drain'))!, drain = at.openings.find(o => o.type === 'drain')!;
const covered = (name: string): Job => ({ ...shower, parts: shower.parts.map(p => p.role === 'grate' ? { ...p, name } : p) });
const meshes = (job: Job) => buildScene(job).scene.children.filter((o): o is Mesh => o instanceof Mesh && o.name.startsWith(`${at.id}/`));
test('a drain has the cover that was bought, and is dark only where one sees down into it', () => {
  assert.equal(coverOf(shower, drain).kind, 'holes'); assert.equal(coverOf(covered('KERDI-LINE SOLID grate, 3/4 in frame, Matte black'), drain).kind, 'plate'); assert.equal(coverOf(covered('KERDI-DRAIN TILE grate, 4 in'), drain).kind, 'tile');
  const slot: Ring = [[0, 0], [1400, 0], [1400, 60], [0, 60]]; assert.equal(coverOf({ ...shower, parts: [] }, { ...drain, outline: slot }).kind, 'plate', 'nothing chosen yet');
  for (const kind of ['plate', 'holes'] as const) for (const ring of [slot, drain.outline]) { const share = area(plateOf(ring, kind)) / area([poly(ring)]); assert.ok(share > 0.6 && share < 0.95, `${kind}: ${share.toFixed(2)} is metal`); }
  const metal = meshes(shower).find(o => o.name.endsWith('/cover'))!, color = (metal.material as MeshPhysicalMaterial).color; assert.ok(Math.min(color.r, color.g, color.b) > 0.3, 'steel is light');
  metal.geometry.computeBoundingBox(); assert.ok(metal.geometry.boundingBox!.max.z > 0.004, 'as high as the tile beside it, not down in the hole');
});
test('a drain that is tiled over shows the tile of the floor, with a thin slot round it, and changes nothing that is counted', () => {
  const job = covered('KERDI-DRAIN TILE grate, 4 in'), laid = inTray(job, at, drain)!, b = bounds([drain.outline]), shapes = laid.pieces.map(p => p.shape), t = bounds(shapes.map(p => p.outer));
  assert.ok(t.x0 - b.x0 > 2 && t.x0 - b.x0 < 8 && b.y1 - t.y1 > 2, 'the slot'); assert.ok(area(shapes) > 0.6 * area([poly(drain.outline)])); assert.ok(Math.abs(area(intersect(shapes, [poly(drain.outline)])) - area(shapes)) < 1);
  const own = meshes(job).map(o => o.name); assert.ok(!own.some(n => n.endsWith('/cover'))); assert.ok(own.some(n => n.includes(`/${laid.layer.id}/tile`)), own.join()); assert.equal(buildScene(job).layouts.get(at.id)!.layers.length, 0, 'only drawn');
});
test('even light has no window and no lamp to mirror', () => {
  // Half floats: 1024 steps are a doubling.
  const run = (soft: boolean) => { const d = daylight(shower.lighting, soft).image.data as unknown as Uint16Array, v = Array.from({ length: d.length / 4 }, (_, i) => d[4 * i + 1]); return Math.max(...v) - Math.min(...v); };
  assert.ok(run(true) < 2400, `${run(true)}`); assert.ok(run(false) > 4000, `${run(false)}`);
  const scene = (mood: 'even' | 'day') => buildScene({ ...shower, lighting: moodLight(shower, mood) }).scene, even = scene('even'); assert.equal(even.userData.soft, true); assert.equal(even.getObjectByName('room-ceiling/lamp'), undefined); assert.equal(scene('day').userData.soft, false);
  const glazed = new MeshPhysicalMaterial({ clearcoat: 1, clearcoatRoughness: 0.05 }), dull = new MeshPhysicalMaterial({ roughness: 0.8 }); dim(glazed); dim(dull); assert.ok(glazed.clearcoat > 0.2 && glazed.clearcoat < 0.8 && glazed.clearcoatRoughness > 0.15, 'still a glaze'); assert.equal(dull.clearcoat, 0);
});
test('pictures side by side are developed alike, and not so that the palest burns out', () => {
  const pale = { light: 0.8, white: [1, 1, 1] as [number, number, number] }, dark = { light: 1.6, white: [0.96, 1, 1.05] as [number, number, number] }, as = alike([pale, dark]);
  assert.ok(as.light > 0.8 && as.light <= 0.8 * 1.16); assert.ok(as.white[2] > 1 && as.white[2] < 1.05); assert.ok(nearlyAs(alike([pale, pale]), pale) && !nearlyAs(as, dark));
});
