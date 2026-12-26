// Glass made to measure, against sizes worked out by hand: a shower of 60 x 36 in, tile and mortar of 7/16 in on every wall.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { glassOpenings, glassPrice, madeGlass, withGlass, withGlassPrice, type GlassOpening, type GlassPatch } from '../src/core/glassOrder.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { buildShower, newShower, type Shower } from '../src/core/shower.ts';
import { newField, newJob } from '../src/core/starter.ts';
import { faceOf, newThing } from '../src/core/things.ts';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { framing, framingPoints } from '../src/core/framing.ts';
import { priceOf } from '../src/core/price.ts';
import { inches } from '../src/core/units.ts';
import { glassRows, glassSection, glassSvg, woodWords } from '../src/install/glassSheet.ts';
import { glassHtml, packageHtml } from '../src/install/package.ts';
import { leanTo } from '../src/install/plumb.ts';
import { speak } from '../src/install/spanish.ts';
import { bookHtml } from '../src/share/book.ts';
import { catalog } from '../server/catalog.ts';
import { papersOf } from '../server/papers.ts';

const DAY = 'December 25, 2026', near = (mm: number | null, want: number, what = '') => assert.ok(mm !== null && Math.abs(mm / 25.4 - want) < 0.01, `${what} ${mm === null ? null : mm / 25.4}, not ${want}`), sample = (name: string) => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
function shower(more: Partial<Shower> = {}): Job {
  const { surfaces, problems } = buildShower({ ...newShower('in', 2), ...more }); assert.deepEqual(problems, []);
  const start = newJob('glass', 'Glass', 'in'), tile = start.materials.find(m => m.type === 'tile')!.id, grout = start.materials.find(m => m.type === 'grout')!.id;
  const job: Job = { ...start, surfaces, layers: surfaces.filter(s => !s.name.endsWith('drain')).map((s, i) => newField(`l${i}`, 'Field tile', s.id, tile, grout)) }; near(faceOf(job, job.surfaces.find(s => s.type === 'wall')!), 7 / 16); return job;
}
const all = (job: Job): GlassOpening[] => { const x = glassOpenings(job); assert.ok(typeof x !== 'string', String(x)); return x; };
const put = (job: Job, patch: GlassPatch, i = 0): Job => readJob(writeJob({ ...job, ...withGlass(job, all(job)[i], patch) }));
const wall = (job: Job, name: string) => job.surfaces.find(s => s.name === `Shower ${name}`)!, point = { type: 'point' as const, fromLeft: inches(37), fromBack: inches(18), size: inches(4) };
const ROUND: Partial<Shower> = { walls: { back: true, left: true, right: false }, curb: { height: inches(4), width: inches(5), round: { right: true } } }, BENCH: Partial<Shower> = { curb: null, drain: point, bench: { along: 'left', depth: inches(15), height: inches(18) } };

test('an opening over a curb: its width is the curb less the tile, and nothing is made up', () => {
  const job = shower(), [o, ...rest] = all(job); assert.equal(rest.length, 0);
  // 60 less 2 x 7/16. The top falls 2% of 5 in into the shower.
  for (const s of Object.values(o.width)) { near(s.mm, 59.125); assert.equal(s.how, 'drawn'); } near(o.slope.across, 0.1); near(o.slope.deep, 5); near(o.slope.along, 0);
  assert.equal(o.height.mm, null); assert.equal(o.hinge, null); assert.equal(o.use, null); assert.equal(o.pane, null); assert.equal(o.ceiling, null); assert.equal(o.wanted, false);
  // Seen from outside the left wall is at the left; the glass stands over the middle of the curb, 2 1/2 in from the front end of the wall.
  assert.equal(o.ends.left.name, 'Shower left wall'); assert.equal(o.ends.right.name, 'Shower right wall'); near(o.ends.left.wood!.at, 2.5); assert.equal(o.ends.left.wood!.from, 'left'); assert.equal(o.ends.right.wood!.from, 'right');
  for (const t of ['The height of the glass is not decided.', 'Not decided yet: a door here, or fixed glass.']) assert.ok(o.points.includes(t));
  assert.deepEqual(glassRows(job, o).filter(r => !r.size).map(r => r.what), ['Height of the glass', 'What stands here', 'Top', 'Metal']);
});

test('walls out of plumb, typed, recorded on site or drawn, make it narrower where they lean', () => {
  // On 72 in the left wall leans 3/8 in in and the right one 1/8 in out: at 78 in that is 13/32 less 13/96 in, and half of it at half the height.
  const typed = all(put(shower(), { use: 'door', height: inches(78), lean: { left: inches(0.375), right: -inches(0.125) } }))[0], by = 0.25 * 78 / 72;
  near(typed.width.bottom.mm, 59.125); near(typed.width.middle.mm, 59.125 - by / 2); near(typed.width.top.mm, 59.125 - by); assert.deepEqual([typed.width.bottom.how, typed.width.middle.how, typed.ends.left.lean.how], ['drawn', 'worked out', 'taped']);
  const bare = shower(), left = wall(bare, 'left wall').id, site = put({ ...bare, site: { ...bare.site, level: [{ type: 'plumb', id: 'p', surface: left, on: '2026-12-25', length: inches(48), lean: inches(0.25) }] } }, { height: inches(72) }), [o] = all(site);
  near(o.width.top.mm, 59.125 - 0.375); assert.equal(o.ends.left.lean.how, 'taped'); assert.equal(o.ends.right.lean.how, 'drawn');
  // Drawn as it was found: the drawing carries it, and it is not counted twice. It turns about its foot at the drain, 4.77 in below the middle of the curb, so there it stands 0.03 in in already.
  const { patch } = leanTo(bare, left, inches(0.5), inches(80))!, drawn = all(put({ ...bare, ...patch }, { height: inches(80) }))[0]; near(drawn.width.bottom.mm, 59.125 - 0.03); near(drawn.width.top.mm, 59.125 - 0.03 - 0.5); assert.equal(drawn.width.top.how, 'drawn');
  const both = all(put({ ...bare, ...patch }, { height: inches(80), lean: { left: inches(0.5) }, level: inches(80) }))[0]; near(both.width.top.mm, 59.125 - 0.03 - 0.5);
  // Without a height nobody can say how wide it is at the top.
  assert.equal(all(put(bare, { use: 'door', lean: { left: inches(0.375) } }))[0].width.top.mm, null);
});

test('a taped width counts before the drawing, and carries the others with it', () => {
  const [o] = all(put(shower(), { height: inches(78), widths: { bottom: inches(58.875), top: inches(58.75) } })); near(o.width.bottom.mm, 58.875); near(o.width.middle.mm, 58.875); near(o.width.top.mm, 58.75); assert.deepEqual(Object.values(o.width).map(s => s.how), ['taped', 'worked out', 'taped']);
  // The bare curb was measured on site at 59 3/4 in along both edges but one: less the tile on both walls.
  const job = shower(), top = wall(job, 'curb, top'), long = top.outline.flatMap((p, i) => { const q = top.outline[(i + 1) % 4], l = Math.hypot(p[0] - q[0], p[1] - q[1]); return l > 1000 ? [{ surface: top.id, check: `side ${i + 1}`, drawn: l, measured: inches(i ? 59.75 : 59.875) }] : []; }); assert.equal(long.length, 2);
  const [m] = all({ ...job, site: { ...job.site, sizes: long } }); near(m.width.bottom.mm, 59.75 - 0.875); assert.equal(m.width.bottom.how, 'worked out');
});

test('door, hinges and what is left beside it', () => {
  const [o] = all(put(shower(), { use: 'door', hinge: 'right', pane: inches(28), height: inches(78) })); near(o.pane!.from, 59.125 - 28); near(o.pane!.left, 31.125); near(o.pane!.right, 0); assert.equal(o.ends.right.wood!.why, 'hinges'); assert.equal(o.ends.left.wood!.why, 'edge');
  const [far] = all(put(shower(), { use: 'door', hinge: 'left', pane: inches(28), from: inches(12) })); near(far.pane!.right, 19.125); assert.ok(far.points.some(t => /the door hangs on that glass/.test(t)));
  assert.ok(all(put(shower(), { use: 'door', hinge: 'left', pane: inches(70) }))[0].points.some(t => /wider than the opening/.test(t)));
  assert.equal(all(put(shower(), { use: 'door', pane: inches(28) }))[0].pane!.from, null, 'nobody said which side');
  const svg = glassSvg(shower(), o); assert.match(svg, /data-hinge="right"/); assert.match(svg, />31 1\/8 in</); assert.match(svg, />78 in</); assert.doesNotMatch(svg, /NaN|undefined/);
});

test('glass round a corner: two openings that meet, each to the middle of the glass', () => {
  const job = shower(ROUND), [front, side] = all(job);
  // 60 in and half the curb past the corner, less the tile on the one wall; the side the same from the back wall.
  near(front.width.bottom.mm, 60 + 2.5 - 7 / 16); near(side.width.bottom.mm, 36 + 2.5 - 7 / 16); assert.deepEqual([front.ends.left.kind, front.ends.right.kind, side.ends.left.kind, side.ends.right.kind], ['wall', 'corner', 'corner', 'wall']);
  assert.ok(front.wanted && side.wanted, 'no maker sells it ready'); assert.equal(front.ends.right.wood, null); assert.equal(side.ends.right.name, 'Shower back wall');
  const hung = all(put(job, { use: 'door', hinge: 'right', pane: inches(28) }))[0]; assert.ok(hung.points.some(t => /side without a wall/.test(t)));
  assert.equal(madeGlass(put(job, { use: 'none' })).length, 1);
});

test('no curb, with a bench to go round and a ceiling for steam', () => {
  const job = shower({ ...BENCH, ceiling: { towards: null, perFoot: 0 } }), [o] = all(job);
  // 60 less the bench of 15, less tile on the bench and the right wall. Above the bench it is the whole width again. The seat is 18 in and its tile over a floor with the same tile, and falls 2%.
  assert.equal(o.curb, false); near(o.width.bottom.mm, 44.125); near(o.all, 59.125); near(o.ends.left.notch!.wide, 15); assert.ok(Math.abs(o.ends.left.notch!.high / 25.4 - 18.15) < 0.16); assert.equal(o.width.top.mm, null); near(o.ceiling, 84 - 0.875);
  assert.equal(o.ends.left.wood!.at, null);
  const steam: Job = { ...job, surfaces: job.surfaces.map(s => ({ ...s, steam: true })) }; assert.ok(all(steam)[0].steam); assert.ok(all(put(steam, { use: 'door' }))[0].points.some(t => /decide whether the glass closes it/.test(t))); assert.ok(all(put(steam, { top: 'open' }))[0].points.some(t => /stays open/.test(t)));
  const tall = all(put(steam, { use: 'door', hinge: 'right', pane: inches(26), height: inches(84), top: 'transom' }))[0]; assert.ok(tall.points.some(t => /higher than the ceiling/.test(t))); near(tall.width.top.mm, 59.125); near(tall.pane!.left, 33.125);
});

test('two open sides without a curb, and a wall that ends below the glass', () => {
  const [a, b] = all(shower({ curb: null, walls: { back: true, left: true, right: false }, drain: { ...point, fromLeft: inches(30) } })), front = [a, b].find(o => o.ends.left.kind === 'wall')!, side = a === front ? b : a; near(front.width.bottom.mm, 60 - 7 / 16); near(side.width.bottom.mm, 36 - 7 / 16); assert.equal(front.ends.right.kind, 'corner'); assert.equal(side.ends.right.name, 'Shower back wall');
  const job = shower(), low: Job = { ...job, surfaces: job.surfaces.map(s => s.name === 'Shower left wall' ? { ...s, outline: s.outline.map(([x, y]) => [x, Math.min(y, inches(42))] as [number, number]) } : s) }, [o] = all(put(low, { use: 'fixed', height: inches(78) })); assert.ok(o.ends.left.stops! > inches(36) && o.ends.left.stops! < inches(42)); assert.ok(o.points.some(t => /^Shower left wall ends .* above the bottom of the glass/.test(t)));
});

test('a pane drawn in the room is read from there, and a ready door asks for nothing', () => {
  const walk = sample('walk-in-shower'), [o] = all(walk); assert.ok(o.wanted && o.useDrawn); assert.equal(o.use, 'fixed'); assert.equal(o.pane!.width.how, 'drawn'); assert.equal(o.height.mm, null, 'the height in the picture is no decision');
  for (const name of ['hill-country-shower', 'marble-bathroom']) { const job = sample(name); assert.deepEqual(madeGlass(job), []); assert.equal(glassSection(job), ''); assert.doesNotMatch(packageHtml(job, DAY), /data-glass-sheet/); assert.ok(all(job)[0].metal, 'the metal of its fixtures'); }
  assert.equal(typeof glassOpenings(sample('kitchen-backsplash')), 'string'); assert.equal(glassSection(sample('kitchen-backsplash')), '');
  const job = shower(), door = newThing(job, 'glass-door', wall(job, 'curb, top')), [d] = all({ ...job, things: [door] }); assert.equal(d.use, 'door'); near(d.pane!.width.mm, 28);
});

test('typed sizes are kept, taken back one by one, and old jobs stay as they are', () => {
  const job = shower(), text = writeJob(job); assert.ok(!text.includes('"glass":')); assert.equal(writeJob(readJob(text)), text);
  const one = put(job, { use: 'door', height: inches(78), widths: { bottom: inches(59) }, lean: { left: 3 } }), two = put(one, { widths: { bottom: null }, lean: { right: 2 } }); assert.deepEqual(two.glass, [{ surface: wall(job, 'curb, top').id, side: 0, use: 'door', height: inches(78), lean: { left: 3, right: 2 } }]);
  assert.equal(put(two, { use: null, height: null, lean: { left: null, right: null } }).glass, undefined);
  assert.equal(put({ ...one, glass: [...one.glass!, { surface: 'gone', side: 0, use: 'fixed' }] }, { top: 'open' }).glass!.length, 1);
});

test('on paper: package, book and a sheet by itself, whole in Spanish', async () => {
  const c = catalog(), steam = (j: Job): Job => ({ ...j, surfaces: j.surfaces.map(s => ({ ...s, steam: true })) });
  const jobs = [put(shower(), { use: 'door', height: inches(78), hinge: 'left', pane: inches(28), lean: { left: 9, right: -4 }, top: 'open', metal: 'Matte Black', around: 'a sill of marble' }), put(put(shower(ROUND), { use: 'door', pane: inches(28), hinge: 'right' }), { use: 'fixed', top: 'closed' }, 1), shower(ROUND), sample('walk-in-shower'), put(shower(), { use: 'slider', pane: inches(30), from: inches(40) }), put(shower(), { use: 'door', hinge: 'left', pane: inches(28), from: inches(6) }),
    put(steam(shower({ ...BENCH, ceiling: { towards: null, perFoot: 0 } })), { use: 'door', hinge: 'right', pane: inches(26), height: inches(84), top: 'transom', widths: { bottom: inches(44.5) } }), put(steam(shower()), { top: 'open' }), put(steam(shower()), { use: 'door' }), put(steam(shower({ curb: null, walls: { back: true, left: true, right: false }, drain: point })), { top: 'closed' })];
  for (const job of jobs) for (const units of ['in', 'mm'] as const) { const html = glassHtml({ ...job, units }, DAY), es = speak(html, { ...job, units }, 'es'); assert.match(html, /The glass shop measures the finished tile itself before it makes anything\./); assert.doesNotMatch(html, /NaN|undefined|Infinity/); assert.deepEqual(es.left, []); assert.match(es.html, /Vidrio a la medida/); }
  const [job] = jobs, html = glassHtml(job, DAY); assert.equal(html.match(/data-glass-opening/g)!.length, 1); assert.match(html, /<b>78 in<\/b><\/td><td class="soft"[^>]*>typed in/); assert.match(html, /5 1\/2 in wide is our own starting value/); assert.match(woodWords(job, all(job)[0])[0], /^Shower left wall: it carries the hinges\. .* 2 1\/2 in from the left end/);
  assert.match(packageHtml(job, DAY), /data-glass-sheet/); assert.match(bookHtml(job, DAY, { catalog: c, reader: 'installer' }), /data-glass-sheet/); assert.doesNotMatch(bookHtml(job, DAY, { catalog: c, reader: 'client' }), /data-glass-sheet/);
  assert.ok((await papersOf(job, DAY, { catalog: c })).some(p => p.name === 'glass-order')); assert.ok(!(await papersOf(shower(), DAY, { catalog: c })).some(p => p.name === 'glass-order'));
});

test('glass that is only typed in gets its wood on the framing sheet, where the glass sheet says it is', () => {
  const wood = (job: Job, name: string) => framing(job).find(x => x.surface.name === `Shower ${name}`)!.blocks.filter(b => b.kind === 'glass'), points = (job: Job) => framingPoints(job, framing(job), mm => `${mm / 25.4} in`);
  const built = (job: Job) => assemble(job, catalog(), startBuild(job)).job, plain = built(shower()); assert.equal(wood(plain, 'left wall').length, 0); assert.ok(points(plain).some(p => p.startsWith('No glass is in the drawing.')));
  const job = put(plain, { use: 'door', height: inches(76) }), [l] = wood(job, 'left wall'), [r] = wood(job, 'right wall'), [o] = all(job), at = (s: string) => { const xs = wall(job, s).outline.map(p => p[0]); return [Math.min(...xs), Math.max(...xs)]; };
  // Over the middle of the curb, 2 1/2 in from the front end of both walls; the wood is 5 1/2 in wide, or as far as the wall goes, and as tall as the glass.
  near(l.at[0] - at('left wall')[0], 2.5); near(at('right wall')[1] - r.at[0], 2.5); near(o.ends.left.wood!.at, 2.5); near(l.box.x1 - l.box.x0, 5.5); near(l.box.y1 - l.box.y0, 76); assert.ok(!points(job).some(p => p.startsWith('No glass')));
  const high = put(plain, { use: 'door' }); assert.ok(wood(high, 'left wall')[0].box.y1 >= l.box.y1); assert.ok(points(high).some(p => p.endsWith('the height of the glass is not decided, so its wood is drawn up to the top of the wall.')));
  // Above a bench it is cut out round, and nothing where nobody wants glass.
  const seat = put(built(shower(BENCH)), { use: 'fixed', height: inches(76) }), b = wood(seat, 'left wall'); assert.equal(b.length, 1); assert.ok(b[0].box.y1 - b[0].box.y0 < inches(60) && b[0].box.y1 - b[0].box.y0 > inches(55)); // In Spanish too.
  const es = speak(`<p>${points(high).find(p => p.includes('height of the glass'))}</p>`, high, 'es'); assert.deepEqual(es.left, []); assert.match(es.html, /su madera se dibuja hasta lo alto de la pared/); assert.equal(wood(put(plain, { use: 'none' }), 'left wall').length, 0);
});

test('glass that a shop makes is missed in the price until a line names it, or the client orders it', () => {
  const start = shower(), gap = (job: Job) => priceOf(job).gaps.some(g => /glass made to measure is not in this price/.test(g)); assert.equal(gap(start), false, 'nobody asked for glass');
  const asked = put(start, { use: 'door', height: inches(78) }); assert.equal(gap(asked), true); assert.equal(glassPrice(asked), null);
  const priced: Job = readJob(writeJob({ ...asked, ...withGlassPrice(asked, 1850) })), was = priceOf(asked), now = priceOf(priced); assert.equal(gap(priced), false); assert.equal(glassPrice(priced), 1850); assert.ok(Math.abs(now.subtotal - was.subtotal - 1850) < 0.01);
  const again = { ...priced, ...withGlassPrice(priced, 1900) }; assert.deepEqual(again.offer.lines.map(l => [l.text, l.amount]), [['Glass made to measure', 1900]]); assert.deepEqual({ ...again, ...withGlassPrice(again, null) }.offer.lines, []);
  // Under a name of the contractor's own, or left to the client.
  const line = (text: string, amount: number): Job => ({ ...asked, offer: { ...asked.offer, lines: [{ id: 'x', text, amount, optional: false }] } });
  assert.equal(gap(line('Shower glass by Smith', 2000)), false); assert.equal(gap(line('Shower glass by Smith', 0)), true); assert.equal(gap(line('Painting', 200)), true); assert.equal(gap({ ...asked, offer: { ...asked.offer, excludes: 'Plumbing, glass, painting' } }), false);
});
