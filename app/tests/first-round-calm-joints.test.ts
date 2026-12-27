// Joints, colors and cuts of the first round (core/firstRound.ts), by what customers and the owner said of it: no pale net on deep tile, white stars drawn in clay, a green that is green, nothing orange beside picked white, few slivers.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { firstRound, hueOf, huesIn, type Draft } from '../src/core/firstRound.ts';
import type { Job } from '../src/core/job.ts';
import { readPick } from '../src/core/picks.ts';
import { joinCatalog } from '../src/core/products.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { buildSpace, newShape } from '../src/core/spaces.ts';
import { startedJob } from '../src/core/starter.ts';
import { lab } from '../src/core/wear.ts';

const dir = new URL('../src/catalog/', import.meta.url), c = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const space = (kind: 'tub' | 'shower', words = '', picks: string[] = []): Job => { const job = startedJob('trial', 'Trial', 'in'), { surfaces } = kind === 'shower' ? buildShower(newShower('in', 2)) : buildSpace({ name: 'Trial', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: newShape(kind, 'in') }); return { ...job, surfaces, wishes: { words, likes: [], picks: picks.map((p, i) => ({ id: `pick-${i + 1}`, ...readPick(c, p) })) } }; };
const lead = (d: Draft) => d.places[0].tile[0], groutOf = (d: Draft) => d.job.materials.find(m => m.type === 'grout' && m.name === d.places[0].grout)!, chroma = (hex: string) => Math.hypot(lab(hex)[1], lab(hex)[2]);

test('on deep and mid colored tile the joint is near the tone of the tile, also without any gray', () => {
  for (const words of ['green tile and a brass shower', 'forest green and white, no gray']) for (const d of firstRound(space('tub', words), c).drafts) {
    const tile = lead(d).color, l = lab(tile)[0]; if (l > 60 || d.kind === 'gradient' || d.kind === 'rising') continue;
    // Two colors in one grout: a tone between them. It was 54 lighter than the deep one before, a white grid.
    const most = d.kind === 'below' || d.kind === 'beam' ? 34 : 14; assert.ok(Math.abs(lab(groutOf(d).color)[0] - l) <= most, `${words}: ${d.name}, ${lead(d).name} with ${d.places[0].grout}`);
  }
});

test('who says green gets a green in the herringbone, and sage only by asking for it', () => {
  for (const words of ['green tile and a brass shower', 'deep forest green']) { const d = firstRound(space('tub', words), c).drafts.find(d => d.kind === 'herringbone')!; assert.equal(hueOf(lead(d).color), 'green'); assert.ok(lab(lead(d).color)[0] < 56 && chroma(lead(d).color) > 10, `${words}: ${lead(d).name}`); }
});

test('white stars are drawn in clay, with slim white tile in their niche', () => {
  const d = firstRound(space('tub', 'white star and cross, brass'), c).drafts.find(d => d.kind === 'star')!; assert.equal(hueOf(lead(d).color), 'white');
  const [l, a, b] = lab(groutOf(d).color); assert.ok(l < 62 && a > 12 && b > 18, d.places[0].grout);
});

test('beside picked or described white nothing is orange, and “natural white” is a white', () => {
  assert.deepEqual(huesIn('handmade tile in natural white').want, ['white']);
  for (const pick of ['Riad Tile New Wave Natural White 4x4', 'Riad star and cross natural white']) for (const d of firstRound(space('tub', 'handmade, bright and timeless', [pick]), c).drafts) for (const m of d.places[0].tile) assert.ok(!['clay', 'gold', 'rose', 'brown'].includes(hueOf(m.color)), `${pick}: ${d.name}, ${m.name}`);
});

test('a calm and warm wish is answered warm, also with “soft light” in it', () => {
  const { drafts } = firstRound(space('tub', 'A calm, warm bathroom. Soft light, nothing loud.'), c); for (const d of drafts) assert.ok(!['blue', 'teal', 'green'].includes(hueOf(lead(d).color)), `${d.name}: ${lead(d).name}`);
});

test('shapes that would leave slivers all along the walls are not laid, unless they were picked', () => {
  for (const words of ['green tile and a brass shower', 'blue pickets']) for (const d of firstRound(space('shower', words), c).drafts) if (['star', 'picket', 'scale'].includes(d.kind)) assert.ok(d.narrow + d.chips <= 45, `${words}: ${d.name}, ${d.narrow + d.chips}`);
});
