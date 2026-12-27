// What goes with a tile (core/goesWith.ts) and how the tool goes_with says it (server/matchTool.ts): right places, colors in one family, ids that exist, and plain words where there is nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { canLie, fight, goesWith, leadFrom, mayLie, readLead, type At } from '../src/core/goesWith.ts';
import type { Job } from '../src/core/job.ts';
import { readPick } from '../src/core/picks.ts';
import { joinCatalog, useProduct } from '../src/core/products.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newJob } from '../src/core/starter.ts';
import { candidates } from '../src/core/suggest.ts';
import { lab } from '../src/core/wear.ts';
import { matchText } from '../server/matchTool.ts';

const dir = new URL('../src/catalog/', import.meta.url), c = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const idsIn = (text: string) => [...text.matchAll(/\{"product": "([^"]+)", "item": ("(?:[^"\\]|\\.)*")\}/g)].map(m => [m[1], JSON.parse(m[2]) as string]);

test('eight wishes of different kinds: every place gets tile that may lie there, and no color fights the first', () => {
  const wishes: [string, At, (shape: string, hex: string) => boolean][] = [['petrol glazed 2x8', 'shower', s => s === 'rectangle'], ['white star and cross', 'shower', (s, hex) => /star|cross/.test(s) && lab(hex)[0] > 85], ['clay hexagon', 'floor', s => s === 'hexagon'], ['green zellige', 'shower', (_, hex) => lab(hex)[1] < -7], ['marble look 12x24', 'shower', s => s === 'rectangle'], ['navy fish scale', 'shower', s => s === 'fish-scale'], ['caramel matte', 'shower', (_, hex) => lab(hex)[2] > 20], ['patterned cement look', 'floor', () => true]];
  const may = Object.fromEntries((['shower', 'floor', 'shower floor'] as const).map(k => [k, canLie(k)])) as Record<At, ReturnType<typeof canLie>>;
  for (const [wish, at, right] of wishes) {
    const { lead } = readLead(c, wish, may[at]); assert.ok(lead, wish); assert.ok(right(lead.m!.shape, lead.color), `${wish}: ${lead.p.name}, ${lead.i.name}`); if (wish.startsWith('patterned')) assert.ok(lead.m!.motif);
    const set = goesWith(c, lead, at), roles = set.mates.map(m => m.role); for (const need of at === 'floor' ? ['wall', 'pan', 'grout'] : ['pan', 'floor', 'wall', 'grout', 'edge']) assert.ok(roles.includes(need as never), `${wish} has no ${need}`);
    for (const m of set.mates) {
      if (m.color && m.role !== 'grout') assert.ok(!fight(lead.color, m.color), `${wish}: ${m.i.name}`);
      const x = candidates(c).find(x => x.i === m.i); if (m.role === 'pan' || m.role === 'floor' || m.role === 'wall') assert.ok(x && may[m.role === 'pan' ? 'shower floor' : m.role === 'floor' ? 'floor' : 'shower'](x), `${wish}: ${m.role} ${m.p.id}`);
    }
    for (const s of set.similar) { assert.notEqual(s.i, lead.i); assert.ok(mayLie(leadFrom(c, s.p, s.i), may[at]), `${wish}: ${s.p.id}`); }
  }
});

test('the answer is short, its ids are real and can be put into a job, and it says where the tile cannot go', () => {
  const text = matchText(c, { wish: 'petrol glazed 2x8' }); assert.ok(text.length < 3500, String(text.length)); assert.match(text, /Not on bathroom floor or shower floor: /); assert.match(text, /Second wall tile: .*[^]*Grout: Custom Prism.*[^]*Niche: the wall tile runs on/);
  const ids = idsIn(text); assert.ok(ids.length > 9); for (const [product, item] of ids) { const p = c.products.find(p => p.id === product)!, i = p?.items.find(i => (i.sku ?? i.name) === item); assert.ok(p && i, `${product} ${item}`); useProduct(newJob('t', 't', 'in'), c, p, i); }
});

test('several picks: one takes its place beside the first, one that pulls against it is told, one that is not sold is told', () => {
  const text = matchText(c, { picks: ['Zellige Neo Petrolio 3 x 12', 'Keystones Pumpkin Spice 2 x 2', 'Remedy Elixir', 'Heath tile number 9'] });
  assert.match(text, /^THE TILE, on the shower walls: Marazzi Zellige Neo, Petrolio/); assert.match(text, /Pumpkin Spice.*PULLS AGAINST THE FIRST/); assert.match(text, /Second wall tile: Daltile Remedy, Elixir.*Picked by the customer/); assert.match(text, /Heath tile number 9”: NOT IN THE CATALOG/); assert.ok(text.length < 4200, String(text.length));
  assert.match(matchText(c, { wish: 'something nice' }), /^NOTHING FOUND/); assert.throws(() => matchText(c, {}), /Say what leads/); assert.throws(() => matchText(c, { picks: [{ product: 'custom-prism' }] }), /is no tile/);
  assert.match(matchText(c, { wish: 'petrol glazed 2x8', place: 'shower floor' }), /shower floor: /);
});

test('with a job its picks lead, and only the places it has are answered', () => {
  const base = newJob('bath', 'Bath', 'in'), job: Job = { ...base, surfaces: buildShower(newShower('in', 2)).surfaces, wishes: { words: 'calm', likes: [], picks: [{ id: 'pick-1', ...readPick(c, 'Marazzi zellige neo Petrolio 3 x 12') }] } };
  const text = matchText(c, { job: 'bath' }, job); assert.match(text, /THE TILE \(the picks of the job\), on the shower walls: Marazzi Zellige Neo, Petrolio/); assert.match(text, /- Shower floor: /); assert.doesNotMatch(text, /- Bathroom floor: |first bathroom floor/);
  assert.throws(() => matchText(c, { job: 'bath' }, base), /no picks, no wish/);
});
