// What two trial sessions with a customer found on 2026-12-27: a pick of a kind, a color and a maker, and grout chosen by its look.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { catalog } from '../server/catalog.ts';
import { approvalSaid } from '../server/say.ts';
import { bookNeeds } from '../src/core/issue.ts';
import { readJob, type FieldLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { readPick } from '../src/core/picks.ts';
import { groutFor, lab } from '../src/core/wear.ts';

test('a white zellige of one maker is asked as “which of its whites?”, and no other maker or color is offered', () => {
  const r = readPick(catalog(), 'Riad Tile, the zellige square in a sort of white, 4 inch');
  assert.equal(r.state, 'open'); assert.deepEqual(r.tiles.map(t => t.item).sort(), ['RD-ZLG-BWH44', 'RD-ZLG-NWH44', 'RD-ZLG-SNW44']); assert.match(r.note, /3 zelliges called white.*Which one\?/);
  assert.ok(readPick(catalog(), 'Riad Tile green zellige').tiles.every(t => /green/i.test(t.name)));
  assert.equal(readPick(catalog(), 'white zellige').tiles.length, 0); // without a maker it stays a wish
});
test('a grout chosen by its look differs in lightness and not in tint', () => {
  const lines = catalog().products.filter(p => p.kind === 'grout' && p.items.some(i => i.color)), tint = (h: string) => lab(h).slice(1);
  for (const line of lines) for (const look of ['blend', 'soft'] as const) {
    const g = groutFor('#adbcab', look, line.items); if (line.items.length < 20) continue;
    const [a, b] = tint(g!.color!); assert.ok(b < 16 && a < 6, `${line.id}, ${look}: ${g!.name} ${g!.color} is orange beside pale green`);
  }
  // Beside a warm brown glaze the joint stays warm, and is no gray.
  const prism = lines.find(p => p.id === 'custom-prism')!, [, b] = tint(groutFor('#a9713a', 'soft', prism.items)!.color!); assert.ok(b > 5);
});
test('the page to approve names what is really behind the tile, and the tile one sees', () => {
  const job = readJob(readFileSync(new URL('../samples/deep-water-shower.json', import.meta.url), 'utf8')); const c = catalog();
  const composed = job.layers.find((l): l is FieldLayer => l.type === 'field' && l.swaps.length > 0)!, said = approvalSaid(job, bookNeeds(job, c), { issues: [], folder: '', papers: [], sent: '' }), wall = job.surfaces.find(s => s.id === composed.surface)!;
  const seen = new Set(layoutSurface(job, wall.id).layers.find(l => l.layer.id === composed.id)!.pieces.map(p => p.material.name));
  const list = said.slice(said.indexOf('WHAT THEY WOULD APPROVE')); for (const name of seen) assert.ok(list.includes(name), `${name} lies there and is not named`);
  // Every tile of the layer given another color: the first one is nowhere to be seen, so nobody approves it.
  const other = job.materials.find(m => m.id === composed.swaps.find(x => x.material !== composed.material)!.material)!; // of the same size, so that it can take the place
  const alone: typeof job = { ...job, surfaces: [wall], layers: [composed], composed: undefined }, pieces = layoutSurface(alone, wall.id).layers.find(l => l.layer.id === composed.id)!.pieces, only: typeof job = { ...alone, layers: [{ ...composed, swaps: [...new Map(pieces.map(p => [p.tile, { tile: p.tile, material: other.id }])).values()] }] };
  const text = approvalSaid(only, [], { issues: [], folder: '', papers: [], sent: '' }); assert.ok(text.includes(other.name)); { const was = job.materials.find(m => m.id === composed.material)!.name; assert.ok(!text.includes(was), text.slice(-700) + '|' + was); }
  // A dry wall with mortar and grout alone has no boards and no membrane.
  const dry = { ...only, parts: [], build: job.build ?? only.build, surfaces: [{ ...wall, wet: false, waterproofing: null }] }; if (dry.build) { const n = bookNeeds(dry, c).find(n => n.step === 'Behind the tile')!; assert.doesNotMatch(n.text, /[Bb]oards|membrane/); }
});
