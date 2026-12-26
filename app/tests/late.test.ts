// Nobody orders from a stale list: what was drawn after the build-up, and what it still counts though the drawing no longer has it, is named near the top of
// the papers of whoever orders or installs, and never in the client's.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { assemble, behind, outOfDate, startBuild } from '../src/core/assembly.ts';
import { GROUP_WORDS, workGroups } from '../src/core/amounts.ts';
import { readJob, type Build, type Job } from '../src/core/job.ts';
import { fillIn } from '../src/core/fitted.ts';
import { buyingCsv } from '../src/install/buying.ts';
import { lateNow } from '../src/install/late.ts';
import { buyingHtml, packageHtml } from '../src/install/package.ts';
import { speak, translator } from '../src/install/spanish.ts';
import { bookHtml, type Reader } from '../src/share/book.ts';
import { proposalHtml } from '../src/share/proposal.ts';
import { catalog } from '../server/catalog.ts';
import { papersOf } from '../server/papers.ts';

const c = catalog(), DAY = 'December 25, 2026', sample = (name = 'marble-bathroom'): Job => ({ ...readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8')), notes: '' });
const SYSTEMS = ['schluter', 'laticrete', 'custom', 'mapei'] as const, built = (job: Job, system: Build['system']) => assemble(job, c, { ...startBuild(job), system, picks: [], skip: [] }).job;
/** The job without its niches, and with them drawn again after the build-up. */
const bare = (job: Job): Job => { for (const s of job.surfaces) for (const o of s.openings) if (o.type === 'niche') job = fillIn(job, s.id, o.id); return job; };
const drawnLater = (system: Build['system'] = 'schluter'): Job => { const { surfaces, layers } = sample(), was = built(bare(sample()), system); return { ...was, surfaces: surfaces.map(s => { const old = was.surfaces.find(x => x.id === s.id); return old ? { ...old, openings: s.openings } : s; }), layers: layers.map(l => was.layers.find(x => x.id === l.id) ?? l) }; };
/** The shower taken out of the drawing, as somebody does who tiles only the rest after all. */
const without = (job: Job, ...groups: ('pan' | 'curb')[]): Job => { const w = workGroups(job), gone = new Set(groups.flatMap(g => w.groups.get(g) ?? []).map(s => s.id)); return { ...job, surfaces: job.surfaces.filter(s => !gone.has(s.id)), layers: job.layers.filter(l => !gone.has(l.surface)) }; };
const words = (html: string) => html.replace(/<style>.*?<\/style>/gs, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

test('a curb or tray that was taken out again is named as still counted, and the build-up worked out anew has none of it', () => {
  for (const system of SYSTEMS) {
    const job = built(sample(), system), fixed = job.parts.filter(p => (p.role === 'tray' || p.role === 'curb') && !p.counts); assert.equal(outOfDate(job, c), null, `${system}: right after it nothing is left over`);
    const now = outOfDate(without(job, 'pan', 'curb'), c);
    assert.deepEqual(now?.extra.map(x => x.role).sort() ?? [], fixed.map(p => p.role).sort(), system);
    if (now) { assert.ok(!now.job.parts.some(p => fixed.some(f => f.role === p.role))); assert.equal(outOfDate(now.job, c), null, system); }
  }
  assert.ok(built(sample(), 'schluter').parts.some(p => p.role === 'curb' && !p.counts), 'the sample has a ready curb');
});

test('a niche taken out again leaves nothing on the list, so nothing is said of it', () => {
  for (const system of SYSTEMS) { const now = outOfDate(bare(built(sample(), system)), c); assert.deepEqual(now?.extra ?? [], [], system); }
});

test('no finished sample is said to have anything left over', () => {
  for (const f of readdirSync(new URL('../samples/', import.meta.url)).filter(f => f.endsWith('.json'))) { const job = sample(f.slice(0, -5)); assert.deepEqual(outOfDate(built(job, 'schluter'), c), null, f); assert.deepEqual(outOfDate(job, c)?.extra ?? [], [], f); }
});

test('the papers of whoever orders or installs say it near the top, and say nothing when the list is right', async () => {
  const good = built(sample(), 'schluter'), job = drawnLater(), late = lateNow(job, c)!; assert.ok(late.lines.some(l => l.on.includes('niches'))); assert.ok(behind(job, c));
  const book = (j: Job, reader: Reader) => words(bookHtml(j, DAY, { catalog: c, reader })), SAID = /The buying list is not complete yet\. Do not order from it\./;
  for (const paper of [packageHtml(job, DAY, undefined, false, late), buyingHtml(job, DAY, late)].map(words)) { const at = paper.search(SAID); assert.ok(at > 0 && at < 250, `at ${at}`); assert.match(paper, /Drawn after the list was worked out, so not counted: .*Niches/); }
  for (const r of ['complete', 'installer', 'buyer'] as const) { const paper = book(job, r), at = paper.search(SAID); assert.ok(at > 0 && at < 400, `${r}: at ${at}`); assert.match(paper, /Drawn after the list was worked out/); assert.doesNotMatch(book(good, r), /Do not order from it/); }
  assert.doesNotMatch(book(job, 'client'), /Do not order|not complete|not counted/); assert.match(buyingCsv(job, late), /^\ufeffThe buying list is not complete yet/); assert.doesNotMatch(buyingCsv(good, null), /not complete yet/);
  const offer = words(proposalHtml(job, DAY, undefined, true)); assert.match(offer, /Draft: this price can still change\./); assert.doesNotMatch(offer, /Do not order/); assert.doesNotMatch(proposalHtml(job, DAY), /data-late/);
  // As they go into the folder of the job.
  const of = async (j: Job) => (await papersOf(j, DAY, { catalog: c })).filter(p => /data-late|Do not order from it/.test(p.html ?? p.text!)).map(p => p.name).sort();
  assert.deepEqual(await of(good), []); const all = await of(job); for (const n of ['book', 'book-installer', 'book-buyer', 'installer-package', 'buying-list']) assert.ok(all.includes(n), n); assert.ok(!all.includes('book-client') && !all.includes('presentation'));
});

test('everything a build-up can lack has its words in Spanish', () => {
  const put = translator(sample()), does = new Set(['entryway', 'kitchen-backsplash', 'marble-bathroom', 'walk-in-shower'].flatMap(n => SYSTEMS.flatMap(system => assemble(sample(n), c, { ...startBuild(sample(n)), system, picks: [], skip: [] }).lines.map(l => l.does)))); assert.ok(does.size > 20);
  for (const d of does) put(`${d}: ${Object.values(GROUP_WORDS).join(', ')}`); assert.deepEqual([...put.left], []);
});

test('what is left over is on the papers, and all of it is in Spanish too', () => {
  for (const system of SYSTEMS) for (const job of [drawnLater(system), without(built(sample(), system), 'pan', 'curb')]) {
    const late = lateNow(job, c); if (!late) continue; const html = packageHtml(job, DAY, undefined, false, late);
    if (late.extra.length) assert.match(words(html), /Still counted, though it is no longer in the drawing/); if (!late.lines.length) assert.match(html, /The buying list is out of date\. Do not order from it\./);
    const es = speak(html, job, 'es'), before = new Set(speak(packageHtml(job, DAY), job, 'es').left); assert.deepEqual(es.left.filter(l => !before.has(l)), [], system); assert.match(es.html, /No haga pedidos con ella/);
  }
});
