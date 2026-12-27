// What a customer says of grout, metal and an earlier house is no wish for the color of the tile, and the grout they name is the grout they get (core/firstRound.ts, core/saidWishes.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { firstRound, hueOf, huesIn, type Draft } from '../src/core/firstRound.ts';
import type { Job } from '../src/core/job.ts';
import { joinCatalog } from '../src/core/products.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { buildSpace, newShape } from '../src/core/spaces.ts';
import { startedJob } from '../src/core/starter.ts';
import { lab } from '../src/core/wear.ts';

const dir = new URL('../src/catalog/', import.meta.url), c = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const space = (kind: 'tub' | 'shower' | 'backsplash', words: string): Job => { const { surfaces } = kind === 'shower' ? buildShower({ ...newShower('in', 2), bench: { along: 'left', depth: 380, height: 450 } }) : buildSpace({ name: 'Trial', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: newShape(kind, 'in') }); return { ...startedJob('trial', 'Trial', 'in'), surfaces, wishes: { words, likes: [], picks: [] } }; };
const lead = (d: Draft) => d.places[0].tile[0], groutOf = (d: Draft, name = d.places[0].grout) => d.job.materials.find(m => m.type === 'grout' && m.name === name)!;

test('grout, metal and the last house are no colors of the tile', () => {
  assert.deepEqual(huesIn('A black shower. No white grout please, I hate cleaning it.'), { want: ['dark'], no: [], calm: false, light: false });
  assert.deepEqual(huesIn('White, really white, not cream. Black grout maybe?').want, ['white']);
  assert.deepEqual(huesIn('We had white subway in the last house. Teal now.').want, ['teal']);
  assert.deepEqual(huesIn('moody, whiskey and leather, copper or gold accents').want, ['dark', 'brown']);
});

test('grout that was named is taken, and white grout that was refused is not', () => {
  const black = firstRound(space('tub', 'White tile, black grout, black metal'), c).drafts.find(d => hueOf(lead(d).color) === 'white')!; assert.ok(lab(groutOf(black).color)[0] < 35, black.places[0].grout);
  for (const d of firstRound(space('tub', 'Something bright with stars. No white grout, it never stays clean.'), c).drafts) assert.ok(lab(groutOf(d).color)[0] <= 78, `${d.name}: ${d.places[0].grout}`);
});

test('dusty blue is a weak blue in most of the six, not aqua and not gray', () => {
  const all = firstRound(space('backsplash', 'Dusty blue, quiet, looks like it was always there'), c).drafts, blue = all.filter(d => hueOf(lead(d).color) === 'blue');
  assert.ok(blue.length >= 3, all.map(d => `${d.name} ${lead(d).color}`).join(', ')); for (const d of blue) assert.ok(Math.hypot(...lab(lead(d).color).slice(1)) < 20, `${d.name}: ${lead(d).color}`);
});

test('two colors above each other have a grout each, and the line between them cuts no tile', () => {
  const d = firstRound(space('shower', 'deep green, brass, like a library'), c).drafts.find(d => d.kind === 'below')!, [low, high] = d.places[0].tile, on = d.job.layers.filter(l => l.type === 'field' && l.surface === 'shower-back-wall');
  assert.equal(on.length, 2); const g = on.map(l => d.job.materials.find(m => m.id === l.grout)!); assert.ok(Math.abs(lab(g[0].color)[0] - lab(low.color)[0]) < 14, `${low.name} ${low.color} ${g[0].name} ${g[0].color} ${g[1].name} ${g[1].color}`); assert.ok(Math.abs(lab(g[1].color)[0] - lab(high.color)[0]) < 18, g[1].name);
});

test('a bench wears the tile of the walls, with a large pale top like the curb', () => {
  for (const d of firstRound(space('shower', 'blue and white, brass'), c).drafts.filter(d => ['squares', 'herringbone', 'ribs', 'below'].includes(d.kind))) {
    const at = (id: string) => { const l = d.job.layers.find(l => l.type === 'field' && l.surface === id); return l && 'material' in l ? d.job.materials.find(m => m.id === l.material)! : null; };
    assert.equal(at('shower-bench-front')?.id, lead(d).id, d.name); assert.ok(Math.max(...at('shower-bench-seat')!.size) > 500 && lab(at('shower-bench-seat')!.color)[0] > 80, d.name);
  }
});

test('olive is olive and petrol is petrol, and the metal beside them is no color of the tile', () => {
  assert.deepEqual(huesIn('Olive and cream, a farmhouse in Tuscany, matte, bronze.').want, ['green', 'sand']); assert.deepEqual(huesIn('Petrol blue, elegant').want, ['teal']); assert.deepEqual(huesIn('bronze tile, warm').want, ['brown', 'sand']);
  const turn = (hex: string) => (Math.atan2(lab(hex)[2], lab(hex)[1]) * 180 / Math.PI + 360) % 360, colors = (words: string) => firstRound(space('shower', words), c).drafts.map(d => ({ d, at: turn(lead(d).color), l: lab(lead(d).color)[0] }));
  const olives = colors('Olive and cream, a farmhouse in Tuscany, matte, bronze.'); assert.ok(olives.filter(x => x.at > 88 && x.at < 126 && x.l < 72).length >= 4, olives.map(x => `${x.d.name} ${lead(x.d).color}`).join(', '));
  const petrols = colors('Petrol blue, elegant, a bit old hotel. Polished nickel.'); assert.ok(petrols.filter(x => x.at > 195 && x.at < 246 && x.l < 60).length >= 5, petrols.map(x => `${x.d.name} ${lead(x.d).color}`).join(', '));
});
