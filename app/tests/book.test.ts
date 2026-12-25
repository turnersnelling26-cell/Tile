// The complete book of a job and its copies: contents that point to the right pages, and nothing private in a copy that somebody else gets.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalog } from '../server/catalog.ts';
import { Press } from '../server/press.ts';
import { readPlan } from '../server/readers/plan.ts';
import { approve } from '../src/core/approve.ts';
import { readJob, type Job } from '../src/core/job.ts';
import { speak } from '../src/install/spanish.ts';
import { buyingCsv } from '../src/install/buying.ts';
import { packageHtml } from '../src/install/package.ts';
import { approvedBy, bookHtml, READERS, type Reader } from '../src/share/book.ts';
import { stamped } from '../src/share/stamp.ts';

const press = new Press(), DAY = 'December 25, 2026', c = catalog();
after(() => press.close());
const start = readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8'));
/** With costs, a markup, a note, hours and receipts, each with a number or word that is nowhere else. */
const shower: Job = { ...start, client: 'The client', notes: 'PRIVATE-NOTE', materials: start.materials.map(m => m.type === 'tile' ? { ...m, price: { amount: 13.37, per: 'sqft' } as Job['materials'][number]['price'] } : m), parts: start.parts.map((p, i) => i ? p : { ...p, price: 717.17 }),
  offer: { ...start.offer, markupPercent: 43.21, taxPercent: 0, itemized: true, lines: [{ id: 'a', text: 'Setting tile', amount: 4242.42, optional: false }] },
  spent: { hours: [{ id: 'h', task: null, on: '2026-12-01', people: 1, hours: 98.76, note: 'SECRET-HOURS' }], receipts: [{ id: 'r', on: '2026-12-01', kind: 'other', amount: 565.65, from: 'SECRET-SHOP', text: '' }], left: [] } as Job['spent'] };
const words = (html: string) => html.replace(/<style>.*?<\/style>/gs, ' ').replace(/<svg.*?<\/svg>/gs, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '), copy = (job: Job, reader: Reader) => words(bookHtml(job, DAY, { catalog: c, reader }));

test('costs, markup, notes and hours stay out of the copies for others', () => {
  const book = Object.fromEntries((Object.keys(READERS) as Reader[]).map(r => [r, copy(shower, r)])) as Record<Reader, string>;
  assert.match(book.complete, /PRIVATE-NOTE/); assert.match(book.complete, /\$13\.37 per/); assert.match(book.complete, /717\.17/);
  for (const r of Object.keys(READERS) as Reader[]) { assert.doesNotMatch(book[r], /43\.21|SECRET|98\.76|565\.65/, r); if (r !== 'complete') assert.doesNotMatch(book[r], /PRIVATE-NOTE/, r); }
  assert.doesNotMatch(book.client, /13\.37|717\.17/); assert.match(book.client, /4,242\.42/, 'the client sees the price they were offered');
  for (const paper of [book.installer, words(packageHtml(shower, DAY))]) { assert.doesNotMatch(paper, /[$€£]\s?\d|13\.37|717\.17|4,242|PRIVATE-NOTE/, 'no money and no notes for the installer'); assert.match(paper, /To buy, with 10% waste/); }
  assert.match(book.buyer, /\$13\.37 per/); assert.doesNotMatch(book.buyer, /4,242/, 'what the client pays is not for the shop');
  assert.match(buyingCsv(shower), /13\.37/);
});

test('each copy holds what its reader needs, and only parts that apply', () => {
  const heads = (r: Reader, job = shower) => [...bookHtml(job, DAY, { catalog: c, reader: r }).matchAll(/<h1 id="part-\d+">(.*?)<\/h1>/g)].map(m => m[1]);
  assert.deepEqual(heads('complete'), ['The design', 'Products', 'Before the tile', 'Setting the tile', 'Buying', 'Price', 'Looking after it', 'Open points and sources']);
  assert.deepEqual(heads('client'), ['The design', 'Products', 'Price', 'Looking after it', 'Open points and sources']);
  assert.deepEqual(heads('installer'), ['The design', 'Products', 'Before the tile', 'Setting the tile', 'Buying', 'Looking after it', 'Open points and sources']);
  assert.deepEqual(heads('buyer'), ['Products', 'Buying', 'Open points and sources']);
  assert.ok(!heads('client', { ...shower, offer: { ...shower.offer, lines: [], labor: [] } }).includes('Price'));
  assert.match(copy(shower, 'installer'), /Not known or not checked.*narrower than 1 in/);
});

test('a book is a draft until the client has approved the design as it is', () => {
  assert.equal(approvedBy(shower), null); assert.match(stamped(bookHtml(shower, DAY, { catalog: c }), shower, DAY), /@bottom-left \{ content: "[^"]*draft, not approved"/);
  const yes = approve(shower, { by: 'The client', role: 'client', on: '2026-12-24', note: '', total: null, surfaces: shower.surfaces.map(s => s.id) }), job = { ...shower, approvals: [yes] };
  assert.deepEqual(approvedBy(job), { by: 'The client', on: '2026-12-24' }); assert.doesNotMatch(bookHtml(job, DAY, { catalog: c }), /not approved/i); assert.match(copy(job, 'installer'), /Approved by The client on December 24, 2026/);
  assert.equal(approvedBy({ ...job, approvals: [{ ...yes, role: 'installer' }] }), null, 'only the client’s word counts');
  const [first, ...rest] = job.layers; assert.equal(approvedBy({ ...job, layers: [{ ...first, joint: first.joint + 1 }, ...rest] }), null, 'changed since');
});

for (const speech of ['en', 'es'] as const) test(`the contents say the page each part is on, and the PDF has bookmarks (${speech})`, async () => {
  const pdf = await press.print(stamped(speak(bookHtml(shower, DAY, { catalog: c, reader: 'installer' }), shower, speech).html, shower, DAY)), read = async (n: number) => (await readPlan('a.pdf', pdf, n)).sheet, lines = (s: Awaited<ReturnType<typeof read>>) => s.words.map(w => w.s.trim()).filter(Boolean), contents = await read(2);
  const rows = contents.words.filter(w => /^\d+$/.test(w.s.trim())).map(w => ({ page: +w.s, title: contents.words.filter(x => Math.abs(x.y - w.y) < 2 && x.x < w.x && w.x - x.x < 260 && !/^\d+$/.test(x.s.trim())).sort((a, b) => a.x - b.x).map(x => x.s).join(' ').replace(/\s+/g, ' ').trim() }));
  assert.ok(rows.length > 20, `${rows.length} rows`); assert.ok(rows.every(r => r.page > 2 && r.page <= contents.pages));
  for (const { page, title } of rows) assert.ok(lines(await read(page)).join(' ').replace(/\s+/g, ' ').includes(title), `“${title}” on page ${page}`);
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs'), doc = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise, marks = await doc.getOutline(); await doc.loadingTask.destroy();
  assert.ok(marks.length > 6); assert.ok(marks.some(m => m.items.length > 10), 'the surfaces lie under their part');
  assert.ok(pdf.length < 8e6, 'small enough to email');
});
