// Finishes in realistic pictures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rect, type Point } from '../src/core/geometry.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { brightness } from './pixels.ts';
import { canRender, keep, open3d, still } from './room.ts';

test('gloss tile mirrors the window light and matte tile does not', async t => {
  // Two panels that differ only in finish, seen from where a mirror would show the bright window's edge.
  const j = newJob('t', 'T', 'mm'), tile = j.materials.find(m => m.id === 'charcoal-matte-12x24')!;
  j.materials.push({ ...tile, id: 'shiny', name: 'Shiny', finish: 'gloss' });
  j.surfaces = ['gloss', 'matte'].map((id, i) => ({ ...newSurface(id, id, 'panel', 900, 900), outline: rect(0, 0, 900, 900), place: { x: i * 1000, y: 0, z: 600, turnDeg: 0, tiltDeg: 90 } }));
  j.layers = [{ ...newField('a', 'A', 'gloss'), material: 'shiny' }, { ...newField('b', 'B', 'matte'), material: tile.id }];
  j.lighting.daylightFromDeg = -90;
  const look = (x: number) => ({ from: { x: x + 450, y: -1500, z: 1300 }, to: { x: x + 450, y: 0, z: 1100 }, fovDeg: 34 });
  j.views = [{ id: 'g', name: 'Gloss', ...look(0) }, { id: 'm', name: 'Matte', ...look(1000) }];
  const page = await open3d(j);
  if (!await canRender(page)) return t.skip('this PC has no WebGPU');
  const spread = async (view: string) => {
    const png = await still(page, view, 600, 600);
    keep(`finish-${view}`, png);
    const points: Point[] = [];
    for (let x = 60; x < 540; x += 12) for (let y = 60; y < 540; y += 12) points.push([x, y]);
    const b = (await brightness(page, png, points)).sort((p, q) => p - q);
    return b[Math.floor(b.length * 0.95)] - b[Math.floor(b.length * 0.1)];
  };
  const gloss = await spread('Gloss'), matte = await spread('Matte');
  assert.ok(gloss > 2 * matte && gloss > 25, `light to dark: gloss ${gloss.toFixed(0)}, matte ${matte.toFixed(0)}`);
});
