// The catalog that keeps itself up to date, against a made-up Daltile site: what is new, changed and gone, a site that is down, one laid out in a new way, one
// that refuses, and jobs that never change by themselves. Nothing here uses the internet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readCatalog, type CatalogFile } from '../src/core/catalog.ts';
import { newsOf } from '../src/core/news.ts';
import { joinCatalog, useProduct } from '../src/core/products.ts';
import { newJob } from '../src/core/starter.ts';
import { writeJob } from '../src/core/job.ts';
import { Keeper } from '../server/readers/keeper.ts';
import { MAKERS } from '../server/readers/makers.ts';
import type { Get } from '../server/readers/polite.ts';

const PAGE = readFileSync(new URL('fixtures/daltile/size-page.html', import.meta.url), 'utf8'), ROOT = 'https://www.daltile.com/products/wall/artcrafted/';
/** The saved page as that of another color. */
const color = (code: string, name: string, change = (s: string) => s) => change(PAGE.replaceAll('AC25RCT312HDCGL', `${code}RCT312HDCGL`).replaceAll('AC25', code).replaceAll('Aloe', name));
const COLORS = [['AC25', 'Aloe'], ['AC23', 'Coconut'], ['AC27', 'Cotto'], ['AC24', 'Dune'], ['AC26', 'Fern'], ['AC29', 'Tide'], ['AC31', 'Moss'], ['AC32', 'Rain']] as const;
type Site = { pages: Map<string, { changed: string; html: string }>; /** Instead of answering. */ status: number; /** Pages that answer with an error. */ broken: Set<string>; asked: string[] };
const site = (): Site => ({ status: 0, broken: new Set(), asked: [], pages: new Map(COLORS.map(([code, name]) => [ROOT + name.toLowerCase(), { changed: '2026-01-01', html: color(code, name) }])) });
const other: CatalogFile = readCatalog({ kind: 'tile-catalog', sources: [{ id: 'sheet', title: 'Mortar sheet', url: 'https://sheets.test/a.pdf', by: 'maker', dated: '', read: '2026-01-10' }, { id: 'closed', title: 'Closed sheet', url: 'https://closed.test/b.pdf', by: 'maker', dated: '', read: '2026-01-10' }],
  products: [{ id: 'set', maker: 'Testco', name: 'Set', kind: 'mortar', about: 'A mortar.', body: '', shape: '', face: '', wet: 'unknown', floors: 'unknown', exterior: 'unknown', dcof: null, joint: null, coverage: [], facts: [], goesWith: [], proof: [{ source: 'sheet', page: '', says: '1', for: ['sku'] }, { source: 'closed', page: '', says: '1', for: ['sku'] }], items: [{ sku: '1', seen: '1', name: 'Gray', color: null, size: null, thickness: null, pack: { kind: 'bag', pieces: null, area: null, litres: null, kg: null } }] }] });

function set(s: Site, folder = mkdtempSync(join(tmpdir(), 'tile-keep-'))) {
  let day = '2026-01-10', told = 0; const sheet = { changed: '2025-06-01' };
  const get: Get = async (url, only) => {
    s.asked.push(url); const answer = (status: number, text = '') => ({ status, body: Buffer.from(text) });
    if (url.startsWith('https://closed.test')) return answer(url.endsWith('robots.txt') ? 200 : 403); if (url.startsWith('https://sheets.test')) return only ? { ...answer(200), changed: sheet.changed, mark: 'x' } : answer(404);
    if (url.endsWith('/robots.txt')) return answer(200, 'User-agent: *\nAllow: /'); if (url.includes('scene7')) return answer(404);
    if (s.status) return answer(s.status);
    if (url.endsWith('/sitemap.xml')) return answer(200, [...s.pages].map(([u, p]) => `<url><loc>${u}</loc><lastmod>${p.changed}</lastmod></url>`).join('\n'));
    const p = s.pages.get(url); return s.broken.has(url) ? answer(500) : p ? answer(200, p.html) : answer(404);
  };
  const keeper = () => new Keeper({ folder, makers: MAKERS.filter(m => m.id === 'daltile'), bundled: () => [{ name: 'other.json', file: other }], get, now: () => day, pause: 0, sleep: async () => {}, tell: () => { told++; }, shipped: join(folder, 'none') });
  return { folder, sheet, keeper, to: (d: string) => { day = d; }, told: () => told, items: () => (JSON.parse(readFileSync(join(folder, 'daltile.json'), 'utf8')) as CatalogFile).products.filter(p => p.kind === 'tile').flatMap(p => p.items.map(i => i.sku)).sort(), done: () => rmSync(folder, { recursive: true, force: true }) };
}

test('a light look only notices; taking it in reads just the pages that changed', async () => {
  const s = site(), t = set(s), k = t.keeper();
  try {
    await k.take('daltile', true); assert.equal(k.state().makers[0].problem, ''); assert.equal(t.items().length, 8); assert.equal(k.state().makers[0].full, '2026-01-10'); assert.equal(k.state().makers[0].nextLook, '2026-02-09'); assert.equal(k.state().makers[0].nextFull, '2027-01-10');
    // One new color, one gone, one that is now for floors too, and a page that was touched without a change that matters.
    s.pages.set(`${ROOT}clay`, { changed: '2026-02-01', html: color('AC40', 'Clay') }); s.pages.delete(`${ROOT}aloe`);
    s.pages.set(`${ROOT}fern`, { changed: '2026-02-01', html: color('AC26', 'Fern', h => h.replaceAll('5/16', '3/8')) }); s.pages.set(`${ROOT}tide`, { changed: '2026-02-02', html: color('AC29', 'Tide') });
    t.to('2026-02-09'); s.asked.length = 0; await k.look('daltile');
    assert.deepEqual(k.state().makers[0].found, { fresh: 1, changed: 2, gone: 1 }); assert.equal(s.asked.filter(u => u.startsWith(ROOT)).length, 0); assert.ok(t.items().includes('AC25RCT312HDCGL'), 'nothing is taken in by looking');
    s.asked.length = 0; await k.take('daltile'); assert.deepEqual(s.asked.filter(u => u.startsWith(ROOT)).sort(), ['clay', 'fern', 'tide'].map(x => ROOT + x));
    const { taken, found, full } = k.state().makers[0]; assert.deepEqual(taken!.counts, { fresh: 1, gone: 1, changed: 1 }); assert.equal(found, null); assert.equal(full, '2026-01-10');
    assert.match(taken!.fresh[0], /Clay, 3 x 12 \(AC40RCT312HDCGL\)/); assert.match(taken!.gone[0], /Aloe/); assert.match(taken!.changed[0], /Fern/); assert.ok(!t.items().includes('AC25RCT312HDCGL') && t.items().includes('AC40RCT312HDCGL'));
    assert.ok(t.told() > 4); assert.deepEqual(t.keeper().state().makers[0], k.state().makers[0], 'all of it is there after a restart');
  } finally { t.done(); }
});

test('what goes wrong at the site leaves the last good catalog as it was', async () => {
  const s = site(), t = set(s), k = t.keeper(), file = () => readFileSync(join(t.folder, 'daltile.json'), 'utf8');
  try {
    await k.take('daltile', true); const good = file(), problem = () => k.state().makers[0].problem; t.to('2027-01-10');
    s.status = 503; await k.take('daltile', true); assert.match(problem(), /could not be read: 503/); assert.equal(file(), good); assert.equal(k.state().makers[0].full, '2026-01-10', 'it is still due');
    s.status = 403; await k.look('daltile'); assert.match(problem(), /refuses to be read/); s.status = 0;
    // Built anew: every page answers, none can be read.
    const was = new Map(s.pages); for (let n = 0; n < 40; n++) s.pages.set(`${ROOT}new-${n}`, { changed: '2027-01-01', html: '<main><h1>Welcome to our new site</h1></main>' });
    await k.take('daltile'); assert.match(problem(), /laid out in a new way: \d+ of 20/); assert.equal(file(), good);
    // Most of the list is missing.
    s.pages = new Map([...was].slice(0, 3)); await k.look('daltile'); assert.match(problem(), /lists 3 products where it had 8/); await k.take('daltile'); assert.equal(file(), good);
    // Two of eight gone is more than a maker takes off in a year.
    s.pages = new Map([...was].slice(0, 6)); await k.take('daltile'); assert.match(problem(), /7 items where there were 9/); assert.equal(file(), good);
    s.pages = was; await k.take('daltile', true); assert.equal(problem(), ''); assert.equal(k.state().makers[0].full, '2027-01-10');
    writeFileSync(join(t.folder, 'state.json'), 'not json'); assert.equal(t.keeper().state().on, true); writeFileSync(join(t.folder, 'daltile.json'), '{'); assert.equal(t.keeper().file('daltile'), null);
  } finally { t.done(); }
});

test('a page that answers with an error stays as it was and does not hold up the others', async () => {
  const s = site(), t = set(s), k = t.keeper(), state = () => k.state().makers[0];
  try {
    await k.take('daltile', true); s.broken.add(`${ROOT}fern`); s.pages.set(`${ROOT}clay`, { changed: '2026-02-01', html: color('AC40', 'Clay') }); t.to('2027-01-10');
    await k.take('daltile', true); assert.match(state().problem, /stay as they were: 1\./); assert.equal(state().full, '2027-01-10'); assert.ok(t.items().includes('AC26RCT312HDCGL') && t.items().includes('AC40RCT312HDCGL')); assert.equal(t.items().length, 9);
    // Page after page with an error is a site that is down.
    const good = readFileSync(join(t.folder, 'daltile.json'), 'utf8'); for (const u of s.pages.keys()) s.broken.add(u); t.to('2028-01-10'); await k.take('daltile', true); assert.match(state().problem, /could not be read: 500/); assert.equal(state().full, '2027-01-10'); assert.equal(readFileSync(join(t.folder, 'daltile.json'), 'utf8'), good);
  } finally { t.done(); }
});

test('a full reading that was broken off goes on where it stopped', async () => {
  const s = site(), t = set(s), k = t.keeper();
  try {
    for (let n = 0; n < 60; n++) s.pages.set(`${ROOT}x-${n}`, { changed: '2026-01-01', html: color(`XX${n}`, `Extra ${n}`) });
    const get = s.pages.get.bind(s.pages); let left = 40; s.pages.get = u => { if (left-- === 0) k.stop(); return get(u); };
    await k.take('daltile', true); assert.ok(!existsSync(join(t.folder, 'daltile.json')) && existsSync(join(t.folder, 'daltile.part.gz')));
    s.pages.get = get; s.asked.length = 0; const again = t.keeper(); await again.take('daltile', true); assert.equal(again.state().makers[0].items, 68 + 1 /* its trim */); assert.equal(s.asked.filter(u => u.startsWith(ROOT)).length, 68 - 25, 'the first 25 were kept'); assert.ok(!existsSync(join(t.folder, 'daltile.part.gz')));
  } finally { t.done(); }
});

test('what is due is done by itself, unless it is switched off', async () => {
  const s = site(), t = set(s), k = t.keeper();
  try {
    await k.take('daltile', true); s.asked.length = 0; await k.due(); assert.equal(s.asked.length, 0, 'nothing is due yet');
    t.to('2026-02-20'); t.sheet.changed = '2026-02-15'; k.on = false; await k.due(); assert.equal(s.asked.length, 0); k.on = true; await k.due(); const st = k.state(); assert.equal(st.makers[0].looked, '2026-02-20');
    // The other makers: which sheet was changed since it was read, and who does not let a program ask.
    assert.equal(st.sheetsLooked, '2026-02-20'); assert.deepEqual(st.others.map(o => [o.maker, o.sheets, o.changed.map(c => `${c.title} ${c.on}`), o.closed]), [['Testco', 2, ['Mortar sheet 2026-02-15'], 1]]);
    s.asked.length = 0; await k.due(); assert.equal(s.asked.length, 0); t.to('2027-01-10'); await k.due(); assert.equal(k.state().makers[0].full, '2027-01-10');
  } finally { t.done(); }
});

test('a job keeps the product it has, and says what became of it', async () => {
  const s = site(), t = set(s), k = t.keeper();
  try {
    await k.take('daltile', true); const c = joinCatalog([k.file('daltile')!]), p = c.products.find(p => p.kind === 'tile')!, put = (sku: string, job = newJob('j', 'J', 'in')) => useProduct(job, c, p, p.items.find(i => i.sku === sku)!).job;
    const job = put('AC26RCT312HDCGL', put('AC25RCT312HDCGL')), before = writeJob(job); assert.deepEqual(newsOf(job, c), []);
    s.pages.delete(`${ROOT}aloe`); s.pages.set(`${ROOT}fern`, { changed: '2026-02-01', html: color('AC26', 'Fern', h => h.replaceAll('5/16', '3/8')) }); t.to('2026-02-09'); await k.take('daltile');
    const news = newsOf(job, joinCatalog([k.file('daltile')!])); assert.deepEqual(news.map(n => n.what), ['gone', 'changed']); assert.match(news[0].says, /Aloe.* not in the catalog any more.*ask before ordering/); assert.equal(news[0].instead.length, 3); assert.match(news[1].says, /Fern.* another thickness/);
    assert.equal(writeJob(job), before);
  } finally { t.done(); }
});
