// Steam showers: what the makers say of steam is held against the catalog, the build-up takes what is meant for it, and what is ruled out or not known is said.
import test from 'node:test';
import assert from 'node:assert/strict';
import { assemble, startBuild, type Plan } from '../src/core/assembly.ts';
import { findings } from '../src/core/findings.ts';
import { readJob, writeJob, type Build, type Job } from '../src/core/job.ts';
import { asMaterial, findProducts } from '../src/core/products.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { newSurface, startedJob } from '../src/core/starter.ts';
import { showerSurfaces, STEAM, STEAM_NOTE, withSteam } from '../src/core/steam.ts';
import { inches } from '../src/core/units.ts';
import { catalog } from '../server/catalog.ts';
import { layTile } from '../server/tools.ts';
import { app, save, shot, stored } from './browser.ts';

const all = catalog(), byId = new Map(all.products.map(p => [p.id, p]));
const shower = (ceiling = false): Job => {
  const job = startedJob('t', 'T', 'in'), { surfaces } = buildShower({ ...newShower('in', 2), niches: [{ wall: 'back', across: inches(12), up: inches(48), width: inches(14), height: inches(14), depth: inches(3.5) }] });
  const back = surfaces.find(s => s.type === 'wall')!, top = back.place.z + Math.max(...back.outline.map(p => p[1])), w = Math.max(...back.outline.map(p => p[0]));
  const lid = { ...newSurface('lid', 'Shower ceiling', 'other', w, inches(36)), wet: true, place: { x: back.place.x, y: back.place.y, z: top + 2, turnDeg: 0, tiltDeg: 180 } };
  return { ...layTile({ ...job, surfaces: [...surfaces, ...ceiling ? [lid] : []] }, { surfaces: 'all', tile: 'white-gloss-3x6' }).job };
};
const plan = (job: Job, build: Partial<Build>): Plan => { const p = assemble(job, all, { ...startBuild(job), ...build }); assert.deepEqual(readJob(writeJob(p.job)), p.job); return p; };
const product = (p: Plan, role: string) => p.lines.find(l => l.role === role)?.product?.id;
const check = (job: Job) => { const f = job.surfaces.map(s => findings(job, s)); return { wrong: f.flatMap(x => x.wrong).join('\n'), unsure: f.flatMap(x => x.unsure) }; };

test('every product whose catalog text speaks of steam is in the table, with the page it was read on', () => {
  for (const p of all.products) {
    const words = [p.about, ...p.facts.map(f => `${f.label} ${f.value}`), ...p.proof.map(x => x.says)].filter(t => /\bsteam\b/i.test(t)); if (!words.length) continue;
    const s = STEAM[p.id]; assert.ok(s, `${p.id}: ${words[0]}`);
    if (/not for[^.]*steam|do not use[^.]*steam/i.test(words.join('. '))) assert.equal(s.steam, 'no', p.id); else assert.equal(s.steam, 'yes', p.id);
  }
  for (const [id, s] of Object.entries(STEAM)) { const p = byId.get(id); assert.ok(p, id); assert.ok(p.proof.some(x => all.sources.get(x.source)!.url === s.url), `${id}: ${s.url}`); }
});

test('a search for steam finds what is for it, not a color called Steamship and not what is ruled out', () => {
  for (const text of ['steam', 'steam shower']) {
    const ids = findProducts(all, { text }).map(f => f.product.id);
    assert.ok(ids.slice(0, 6).every(id => STEAM[id]?.holds), ids.slice(0, 6).join()); assert.ok(ids.slice(0, 6).includes('schluter-kerdi-ds'));
    assert.ok(ids.every(id => STEAM[id]?.steam !== 'no'));
  }
  assert.ok(findProducts(all, { text: 'steamship' }).some(f => f.product.id === 'laticrete-latasil')); assert.equal(findProducts(all, { text: 'prism scg' })[0].product.id, 'custom-prism-scg');
});

test('steam marks the whole shower, and without it nothing changes', () => {
  const job = shower(true), on = withSteam(job, true);
  assert.deepEqual(on.surfaces.filter(s => !s.steam).map(s => s.id), []); assert.ok(on.surfaces.some(s => /niche/.test(s.id)));
  assert.equal(withSteam(on, true), on); assert.equal(withSteam(job, false), job); assert.deepEqual(withSteam(on, false), job);
  // A dry floor beside it is no part of it.
  const more = { ...job, surfaces: [...job.surfaces, newSurface('hall', 'Hall', 'floor', 1000, 1000)] }; assert.ok(!showerSurfaces(more).some(s => s.id === 'hall'));
  const plain = plan(job, { system: 'schluter' }); assert.equal(product(plain, 'wall-board'), 'schluter-kerdi-board'); assert.doesNotMatch(plain.warnings.join(), /steam/i); assert.doesNotMatch(check(plain.job).unsure.join(), /steam/i);
});

test('each system takes its own sheet or board for steam, on the ceiling too', () => {
  const on = withSteam(shower(true), true), sheet = (p: Plan, id: string) => p.job.surfaces.find(s => s.id === id)!.waterproofing;
  const s = plan(on, { system: 'schluter' }); assert.equal(product(s, 'wall-board'), 'usg-durock'); assert.equal(product(s, 'membrane'), 'schluter-kerdi-ds'); assert.equal(sheet(s, 'lid'), s.lines.find(l => l.role === 'membrane')!.id);
  const l = plan(on, { system: 'laticrete' }); assert.equal(product(l, 'wall-board'), 'laticrete-hydro-ban-board'); assert.ok(!l.lines.some(x => x.product?.id === 'laticrete-hydro-ban-adhesive-sealant')); assert.equal(product(l, 'seam-band'), 'laticrete-hydro-ban-sheet-tape'); assert.equal(product(l, 'corner-band'), 'laticrete-hydro-ban-sheet-tape');
  assert.equal(product(plan(on, { system: 'laticrete', walls: 'concrete' }), 'membrane'), 'laticrete-hydro-ban-sheet');
  const c = plan(on, { system: 'custom' }), fabric = c.job.materials.find(m => m.product === 'custom-redgard-fabric')!; assert.equal(sheet(c, 'lid'), fabric.id); assert.ok(fabric.pack.area! > 9e6);
  const m = plan(on, { system: 'mapei' }); assert.match(m.warnings.join(), /Nothing that was read says that a membrane of MAPEI is for steam/);
  // GoBoard takes the tile there, but the sheet goes over it.
  const g = plan(on, { system: 'schluter', wallBoard: 'jm-goboard' }); assert.equal(product(g, 'wall-board'), 'jm-goboard'); assert.equal(product(g, 'membrane'), 'schluter-kerdi-ds');
  // The liquid is counted by its pail, and what its figure stands on is said.
  const wet = plan(on, { system: 'custom', picks: [{ role: 'membrane', product: 'custom-redgard', item: 'LQWAF3' }] }); assert.ok(wet.job.materials.find(x => x.product === 'custom-redgard')!.pack.area); assert.match(wet.warnings.join(), /30 mils thick when dry/);
});

test('the check says what is ruled out, whom to ask, and what is open about the ceiling, once', () => {
  const built = plan(withSteam(shower(), true), { system: 'schluter' }).job, before = check(built);
  assert.doesNotMatch(before.wrong, /steam/); assert.equal(before.unsure.filter(t => t === STEAM_NOTE).length, 1); assert.ok(before.unsure.some(t => /No ceiling is drawn/.test(t)));
  const ask = before.unsure.find(t => /Nothing was read about steam/.test(t))!; assert.match(ask, /KERDI-BAND/); assert.doesNotMatch(ask, /trim/i); assert.doesNotMatch(ask, /ALL-SET|KERDI-DS/);
  const p = byId.get('custom-prism-scg')!, scg = asMaterial(all, p, p.items[0], 'scg'), looked: Job = { ...built, materials: [...built.materials, scg], layers: built.layers.map(l => ({ ...l, grout: 'scg' })) };
  const wrong = check(looked).wrong; assert.equal(wrong.match(/is ruled out for a steam shower by its maker/g)?.length, 1); assert.match(wrong, /not for a steam shower, by its maker’s sheet/);
  assert.doesNotMatch(check(withSteam(looked, false)).wrong, /steam/);
  // Liquid HYDRO BAN holds water, not steam.
  const h = byId.get('laticrete-hydro-ban')!, liquid: Job = { ...built, materials: [...built.materials, asMaterial(all, h, h.items[0], 'hb')], surfaces: built.surfaces.map(s => s.waterproofing ? { ...s, waterproofing: 'hb' } : s) }; assert.match(check(liquid).wrong, /does not hold steam back by itself/);
  const bare = withSteam(shower(true), true); assert.ok(check({ ...bare, layers: bare.layers.filter(l => l.surface !== 'lid') }).unsure.some(t => /Shower ceiling is in the steam shower and has no tile/.test(t)));
});

test('a swap for something else is refused with the reason, and what fits', () => {
  const p = plan(shower(), { system: 'schluter', picks: [{ role: 'wall-board', product: 'schluter-kerdi-ds', item: 'KERDI-DS' }] });
  assert.equal(product(p, 'wall-board'), 'schluter-kerdi-board'); assert.equal(p.refused[0].role, 'wall-board'); assert.match(p.refused[0].text, /KERDI-DS is no backer board but sheet waterproofing[\s\S]*USG Durock, and KERDI-DS as the membrane/);
  const right = plan(shower(), { system: 'schluter', wallBoard: 'usg-durock', picks: [{ role: 'membrane', product: 'schluter-kerdi-ds', item: 'KERDI-DS' }] }); assert.deepEqual(right.refused, []); assert.equal(product(right, 'membrane'), 'schluter-kerdi-ds'); assert.equal(product(right, 'wall-board'), 'usg-durock');
});

test('the tick in the build-up panel turns the shower into a steam shower and back', async () => {
  const page = await app(), tab = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), role = (name: string) => page.locator(`[data-role="${name}"]`); page.setDefaultTimeout(60000);
  await page.getByRole('button', { name: 'Open the walk-in shower' }).click(); await tab('Setting'); await page.getByRole('button', { name: 'Choose a system' }).click();
  const tick = page.getByRole('checkbox', { name: /^Steam shower/ }); assert.equal(await tick.isChecked(), false); await role('wall-board').locator('b', { hasText: 'KERDI-BOARD' }).waitFor();
  await tick.check(); await role('membrane').locator('b', { hasText: 'KERDI-DS' }).waitFor(); await role('wall-board').locator('b', { hasText: 'Durock' }).waitFor(); await page.getByText('the app plans no steam generator').waitFor(); await shot(page, 'build-up-steam');
  await page.getByRole('button', { name: 'Put it all into the job' }).click(); await page.getByRole('button', { name: 'Look at it or change it' }).waitFor(); await shot(page, 'build-up-steam-done'); await save(page);
  assert.ok(readJob(await stored(page)).surfaces.some(s => s.steam && s.waterproofing));
  await page.getByRole('button', { name: 'Look at it or change it' }).click(); assert.equal(await tick.isChecked(), true); await tick.uncheck(); await role('wall-board').locator('b', { hasText: 'KERDI-BOARD' }).waitFor();
});
