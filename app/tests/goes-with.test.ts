// What goes with a tile (core/goesWith.ts) and how the tool goes_with says it (server/matchTool.ts): right places, colors in one family, ids that exist, and plain words where there is nothing.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { canLie, fight, goesWith, leadFrom, mayLie, readLead, type At } from '../src/core/goesWith.ts';
import type { Job } from '../src/core/job.ts';
import { readPick } from '../src/core/picks.ts';
import { byColor, wantedColor } from '../src/core/nearColor.ts';
import { findProducts, joinCatalog, useProduct } from '../src/core/products.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newJob } from '../src/core/starter.ts';
import { candidates } from '../src/core/suggest.ts';
import { colorGap, lab } from '../src/core/wear.ts';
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

test('the second set is another direction where the catalog has one: far from the first, nothing in it fights, and it says what is different', () => {
  const picks: [string, string, At, RegExp][] = [['daltile-stagecraft-undulated-glossy-picket', '1469PKT312UNDGL', 'shower', /tone on tone/], ['msi-convex-glossy', 'NWGCONOLI2X10G-N', 'shower', /tone on tone/], ['marazzi-zellige-neo-handcrafted-glossy', 'ZL11 3 x 12 Handcrafted', 'shower', /warm contrast/], ['marazzi-zellige-neo-handcrafted-glossy', 'ZL12 3 x 12 Handcrafted', 'shower', /black and white/], ['riad-moroccan-limestone-tumbled-and-honed', 'RD-MARL-AZG-TH-1224', 'shower', /light on dark/], ['riad-new-wave-unglazed-zellige', 'RD-ZLG-UNG44', 'floor', /pale breath of the floor/]];
  const pan = canLie('shower floor'), floor = canLie('floor'), leadOf = (product: string, item: string) => { const p = c.products.find(p => p.id === product)!; return leadFrom(c, p, p.items.find(i => (i.sku ?? i.name) === item)!); };
  for (const [product, item, at, says] of picks) {
    const lead = leadOf(product, item), set = goesWith(c, lead, at), other = set.mates.filter(m => m.other), main = other.find(m => m.role === (at === 'floor' ? 'wall' : 'floor'))!;
    assert.ok(main, `${item} has no second set`); assert.match(main.why, says); assert.match(main.why, /^The other way[^.]*\.$/);
    for (const m of other) {
      const x = candidates(c).find(x => x.i === m.i)!, first = set.mates.find(o => o.role === m.role && !o.other); assert.ok(!fight(lead.color, m.color!), `${item}: ${m.i.name}`); if (m.role === 'pan') assert.ok(pan(x)); if (m.role === 'floor') assert.ok(floor(x));
      if (first) assert.ok(colorGap(first.color!, m.color!) > 6, `${item}: ${m.role} ${m.i.name} is nearly ${first.i.name}`);
    }
  }
  // Coral all over smothers, and no floor has the green of this emerald: the second is another stone, and says how it differs. Sand gets no gray under it.
  for (const [item, at] of [['RD-ZLG-CRL44', 'wall'], ['RD-ZLG-EMG44', 'shower']] as const) { const floors = goesWith(c, leadOf('riad-new-wave-glazed-zellige', item), at).mates.filter(m => m.role === 'floor'); assert.equal(floors.length, 2); assert.match(floors[1].why, /^The other way, (paler|deeper)/); }
  for (const m of goesWith(c, leadOf('daltile-artcrafted-handcrafted-glossy', 'AC24RCT312HDCGL'), 'shower').mates) if (m.role === 'floor') assert.ok(lab(m.color!)[2] > 4, m.i.name);
});

test('a plain word of color finds a clear color of that name, a pushed one stays as it was', () => {
  const found = (wish: string) => { const { lead } = readLead(c, wish, canLie('shower')), [l, a, b] = lab(lead!.color); return { name: `${lead!.p.name} ${lead!.i.name}`, l, clear: Math.hypot(a, b), hue: (Math.atan2(b, a) * 180 / Math.PI + 360) % 360 }; };
  for (const [wish, from, to, least] of [['green zellige', 120, 175, 12], ['blue zellige', 240, 310, 20], ['yellow zellige', 65, 100, 40]] as const) { const x = found(wish); assert.match(x.name, /zellige/i); assert.ok(x.clear > least && x.hue > from && x.hue < to, `${wish}: ${x.name}`); }
  assert.ok(found('pale green zellige').l > 60); assert.ok(found('pink zellige').hue < 50);
  const greens = byColor(findProducts(c, { text: 'zellige', shelf: 'tile' }), wantedColor('green')!.color).slice(0, 2).map(n => n.items[0].name.split(',')[0]); assert.ok(!greens.includes('Sea Green'), greens.join());
});
