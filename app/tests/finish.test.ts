// Finishes in realistic pictures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { rect, type Point } from '../src/core/geometry.ts';
import { newField, newJob, newSurface } from '../src/core/starter.ts';
import { brightness } from './pixels.ts';
import { SURFACE_IDS } from '../src/core/finishes.ts';
import { board } from './board.ts';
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

test('every surface of the board looks different from every other under a lamp', async t => {
  const page = await open3d(board(true));
  if (!await canRender(page)) return t.skip('this PC has no WebGPU');
  const W = 360, H = 248, all: { k: string; b: number[]; fine: number }[] = [], cards: string[] = [], grid: Point[] = [], pairs: Point[] = [];
  for (let x = 20; x < W - 20; x += 5) for (let y = 40; y < H - 10; y += 5) grid.push([x, y]);
  // Inside one tile, away from the mirror image of the lamp: grain shows there as a difference between neighbors.
  for (let x = 118; x < 168; x += 1) for (let y = 190; y < 205; y += 1) pairs.push([x, y], [x + 2, y]);
  for (const k of SURFACE_IDS) {
    const png = await still(page, `See ${k}`, W, H); keep(`board-${k}`, png);
    const b = await brightness(page, png, [...grid, ...pairs]), n = grid.length; let fine = 0; for (let i = n; i < b.length; i += 2) fine += Math.abs(b[i] - b[i + 1]) / pairs.length * 2;
    all.push({ k, b: b.slice(0, n), fine }); cards.push(`<figure>${k}<br><img src="data:image/png;base64,${png.toString('base64')}"></figure>`);
  }
  if (process.env.SCREENSHOTS) { const sheet = await page.context().newPage(); await sheet.setContent(`<style>body{margin:8px;font:16px system-ui}div{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}figure{margin:0}img{width:100%}</style><div>${cards.join('')}</div>`); keep('board', await sheet.screenshot({ fullPage: true })); }
  const same: string[] = [], apart = (a: typeof all[number], b: typeof all[number]) => a.b.reduce((s, v, i) => s + Math.abs(v - b.b[i]), 0) / a.b.length, about: string[] = [];
  for (const [i, a] of all.entries()) for (const b of all.slice(i + 1)) { const d = apart(a, b), f = Math.max(a.fine, b.fine) / Math.min(a.fine, b.fine); about.push(`${a.k}/${b.k} ${d.toFixed(1)} ${f.toFixed(2)}`); if (d < 2 && f < 1.25) same.push(about.at(-1)!); }
  if (process.env.SCREENSHOTS) console.log(about.join('\n'), all.map(a => `${a.k} ${a.fine.toFixed(2)}`).join(', '));
  assert.deepEqual(same, []);
});
