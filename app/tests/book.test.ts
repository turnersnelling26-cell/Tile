// The book of a job and its copies: the picture first, drawings and one bill of materials, no padding, and nothing private in a copy that somebody else gets.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { catalog } from '../server/catalog.ts';
import { Press } from '../server/press.ts';
import { approve } from '../src/core/approve.ts';
import { approvalNow, bookNeeds, otherPrice, sinceYes } from '../src/core/issue.ts';
import { readJob, type Job } from '../src/core/job.ts';
import { setOrder } from '../src/core/order.ts';
import { priceOf } from '../src/core/price.ts';
import { amountOf, jobTakeoff } from '../src/core/takeoff.ts';
import { numbersOf, stepsOf } from '../src/install/views.ts';
import { speak } from '../src/install/spanish.ts';
import { buyingCsv } from '../src/install/buying.ts';
import { packageHtml, sheets } from '../src/install/package.ts';
import { approvedBy, bookHtml, poOf, READERS, type Reader } from '../src/share/book.ts';
import { stamped, versionOf } from '../src/share/stamp.ts';

const press = new Press(), DAY = 'December 25, 2026', c = catalog();
after(() => press.close());
const start = readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8'));
/** With costs, a markup, a note, hours and receipts, each with a number or word that is nowhere else. */
const shower: Job = { ...start, client: 'The client', notes: 'PRIVATE-NOTE', materials: start.materials.map(m => m.type === 'tile' ? { ...m, price: { amount: 13.37, per: 'sqft' } as Job['materials'][number]['price'] } : m), parts: start.parts.map((p, i) => i ? p : { ...p, price: 717.17 }),
  offer: { ...start.offer, markupPercent: 43.21, taxPercent: 0, itemized: true, lines: [{ id: 'a', text: 'Setting tile', amount: 4242.42, optional: false }] },
  spent: { hours: [{ id: 'h', task: null, on: '2026-12-01', people: 1, hours: 98.76, note: 'SECRET-HOURS' }], receipts: [{ id: 'r', on: '2026-12-01', kind: 'other', amount: 565.65, from: 'SECRET-SHOP', text: '' }], left: [] } as Job['spent'] };
/** The same with the rows of one wall moved, which leaves narrow cuts there. */
const moved: Job = { ...shower, layers: shower.layers.map(l => l.type === 'field' && l.surface === 'shower-back-wall' ? { ...l, origin: [l.origin[0], l.origin[1] + 80] } : l) };
const words = (html: string) => html.replace(/<style>.*?<\/style>/gs, ' ').replace(/<svg.*?<\/svg>/gs, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '), copy = (job: Job, reader: Reader) => words(bookHtml(job, DAY, { catalog: c, reader }));

test('costs, markup, notes and hours stay out of the copies for others', () => {
  const book = Object.fromEntries((Object.keys(READERS) as Reader[]).map(r => [r, copy(shower, r)])) as Record<Reader, string>;
  assert.match(book.complete, /PRIVATE-NOTE/); assert.match(book.complete, /\$13\.37 per/); assert.match(book.complete, /717\.17/);
  for (const r of Object.keys(READERS) as Reader[]) { assert.doesNotMatch(book[r], /43\.21|SECRET|98\.76|565\.65/, r); if (r !== 'complete') assert.doesNotMatch(book[r], /PRIVATE-NOTE/, r); }
  assert.doesNotMatch(book.client, /13\.37|717\.17/); assert.match(book.client, /4,242\.42/, 'the client sees the price they were offered');
  for (const paper of [book.installer, words(packageHtml(shower, DAY))]) assert.doesNotMatch(paper, /[$€£]\s?\d|13\.37|717\.17|4,242|PRIVATE-NOTE/, 'no money and no notes for the installer');
  assert.match(book.installer, /In the drawings Added, 10% Order/);
  assert.match(book.buyer, /\$13\.37 per/); assert.doesNotMatch(book.buyer, /4,242/, 'what the client pays is not for the shop');
  assert.match(buyingCsv(shower), /13\.37/);
});

const heads = (r: Reader, job = shower) => [...bookHtml(job, DAY, { catalog: c, reader: r }).matchAll(/<h2>(.*?)<\/h2>/g)].map(m => m[1].replace(/ <small>.*/, '').replace(/<[^>]*>/g, ''));
test('each copy holds what its reader needs, and only parts that apply', () => {
  const crew = heads('installer'), client = heads('client'), at = (all: string[], ...of: string[]) => of.map(h => all.indexOf(h));
  const order = at(crew, 'Design', 'Elevations', 'Setting sequence', 'Settle before work starts', 'Framing: openings and solid wood', 'Shower base: drain, floor and curb', 'Build-up and corners', '3 Shower back wall', 'Bill of materials');
  assert.ok(order.every(i => i >= 0), crew.join('; ')); assert.deepEqual(order, [...order].sort((a, b) => a - b), 'in the order of the work');
  for (const h of ['Design', 'Elevations', '3 Shower back wall', 'Bill of materials', 'Price']) assert.ok(client.includes(h), h); for (const h of ['Setting sequence', 'Build-up and corners']) assert.ok(!client.includes(h), h);
  assert.deepEqual(heads('buyer'), ['Bill of materials']); assert.ok(heads('complete').includes('Notes')); assert.ok(!crew.includes('Price'));
  assert.ok(!heads('client', { ...shower, offer: { ...shower.offer, lines: [], labor: [] } }).includes('Price'));
  assert.match(copy(moved, 'installer'), /3 cut pieces have a part narrower than 1 in/); assert.doesNotMatch(copy(shower, 'installer'), /narrower than/);
  // What the owner took out: no page of contents, no fixtures and glass, no care.
  for (const r of Object.keys(READERS) as Reader[]) assert.doesNotMatch(bookHtml(shower, DAY, { catalog: c, reader: r }), /data-page-of|Looking after it|<h[1-3]>(?:Contents|Fixtures)/, r);
});

test('the first page is the picture, with the name and the purchase order', () => {
  const page = (job: Job) => /<div class="cover.*?(?=\n<section)/s.exec(bookHtml(job, DAY, { catalog: c, reader: 'installer' }))![0], shown = (width: number, height: number): Job => ({ ...shower, pictures: [{ id: 'p', name: 'View', made: '', width, height, jpeg: 'data:image/jpeg;base64,AAAA' } as unknown as Job['pictures'][number]] });
  assert.match(page(shower), /data-room/, 'without a picture the room is drawn'); assert.match(page(shower), /PO<b><\/b>/, 'and a line to write the number on');
  for (const po of ['10482', 'PO 10482', 'P.O. #10482', 'PO: 10482']) assert.equal(poOf({ ...shower, po }), '10482', po); assert.equal(poOf({ ...shower, po: 'Pool 7' }), 'Pool 7');
  assert.match(page({ ...shower, po: 'PO 10482' }), /<b class="set">10482<\/b>/); assert.match(page(shown(1000, 1250)), /class="cover upright".*<img/s); assert.doesNotMatch(page(shown(1500, 1000)), /cover upright/);
  assert.equal(versionOf({ ...shower, po: '1' }), versionOf(shower), 'a number on the cover is not another design');
});

test('the bill of materials has every product once, with what is drawn, what is added and what to order, and no fixtures', () => {
  const html = bookHtml(shower, DAY, { catalog: c, reader: 'installer' }), bom = /<table data-bom="">.*?<\/table>/s.exec(html)![0], rows = [...bom.matchAll(/<tr><td class="n">(\d+)<\/td>(.*?)<\/tr>/gs)], list = jobTakeoff(shower);
  assert.deepEqual(rows.map(r => +r[1]), rows.map((_, i) => i + 1)); const names = rows.map(r => /<b>(.*?)<\/b>/.exec(r[2])![1]); assert.equal(new Set(names).size, names.length);
  for (const p of shower.parts.filter(p => p.fixture)) assert.ok(!names.includes(p.name), p.name);
  // The same count as the buying list.
  const tile = list.items.find(p => p.unit === 'tiles' && !p.shared)!, row = rows.find(r => r[2].includes(tile.material.name))![2]; assert.ok(row.includes(`>${amountOf(tile, 'used', 'in')}<`), row); assert.ok(row.includes(`>${tile.need - tile.used} tile`), row);
});

test('every surface is drawn and numbered, and the steps set each of them once', () => {
  const html = bookHtml(shower, DAY, { catalog: c, reader: 'installer' }), list = sheets(shower), design = /<section data-design="">.*?<\/section>/s.exec(html)![0], tags = new Set([...design.matchAll(/data-tag="(\d+)"/g)].map(m => +m[1])), hidden = list.filter(s => !tags.has(s.number)).map(s => s.surface.name);
  assert.ok(hidden.every(n => /niche/i.test(n)), `not shown: ${hidden.join(', ')}`); for (const s of list) assert.ok(html.includes(`data-surface="${s.surface.id}"`), s.surface.name);
  const set = stepsOf(shower).flatMap(s => s.turns); assert.deepEqual(set.map(t => `${t.surface.id} ${t.part}`), setOrder(shower).map(t => `${t.surface.id} ${t.part}`));
  assert.equal(html.match(/class="step"/g)!.length, stepsOf(shower).length); assert.doesNotMatch(html, /NaN|undefined|Infinity/); assert.equal(numbersOf([7, 1, 2, 3, 5, 6]), '1–3, 5–7'); assert.equal(numbersOf([4, 5]), '4, 5');
});

test('a book is a draft until the client has approved the design as it is', () => {
  assert.equal(approvedBy(shower), null); assert.match(stamped(bookHtml(shower, DAY, { catalog: c }), shower, DAY), /@bottom-left \{ content: "[^"]*draft, not approved"/);
  const yes = approve(shower, { by: 'The client', role: 'client', on: '2026-12-24', note: '', total: null, surfaces: shower.surfaces.map(s => s.id) }), job = { ...shower, approvals: [yes] };
  assert.deepEqual(approvedBy(job), { by: 'The client', on: '2026-12-24' }); assert.doesNotMatch(bookHtml(job, DAY, { catalog: c }), /not approved/i); assert.match(copy(job, 'installer'), /Approved by The client on December 24, 2026/);
  assert.equal(approvedBy({ ...job, approvals: [{ ...yes, role: 'installer' }] }), null, 'only the client’s word counts');
  const [first, ...rest] = job.layers; assert.equal(approvedBy({ ...job, layers: [{ ...first, joint: first.joint + 1 }, ...rest] }), null, 'changed since');
});

test('approved means the whole design: products and fixtures count, notes and prices do not, and only the last yes stands', () => {
  const says = (job: Job, on = '2026-12-24', surfaces = job.surfaces.map(s => s.id)) => approve(job, { by: 'The client', role: 'client', on, note: '', total: priceOf(job).total, surfaces }), job = { ...shower, approvals: [says(shower)] };
  assert.ok(approvalNow({ ...job, notes: 'Another note', materials: job.materials.map(m => m.price ? { ...m, price: { ...m.price, amount: 20 } } : m) }));
  const taps = job.parts.findIndex(p => p.fixture), other = { ...job, parts: job.parts.map((p, i) => i === taps ? { ...p, name: 'Another valve', sku: 'X1' } : p) };
  assert.equal(approvalNow(other), null, 'no piece of tile moved, but it is not what was approved'); assert.match(sinceYes(other)!.changes.join(), /→ Another valve/); assert.equal(sinceYes(shower), null);
  const both = { ...other, approvals: [...other.approvals, says(other, '2026-12-25')] }; assert.equal(approvalNow(both)!.on, '2026-12-25'); assert.equal(approvalNow({ ...both, parts: job.parts }), null, 'back to what was approved first is a change too');
  const some = { ...job, approvals: [...job.approvals, says(job, '2026-12-25', [job.surfaces[0].id])] }; assert.equal(approvalNow(some)!.on, '2026-12-24', 'a yes to one wall takes nothing back');
  const dear = { ...job, offer: { ...job.offer, markupPercent: 60 } }, text = copy(dear, 'client'); assert.ok(otherPrice(dear)); assert.equal(otherPrice(job), null); assert.match(text, /The price agreed on is \$[\d,.]+\. The one below was worked out later/); assert.doesNotMatch(copy(dear, 'installer'), /price agreed on/);
});

test('a book that takes the place of another says what is different, to each reader what they may know', () => {
  const [first, ...rest] = shower.layers, now = { ...shower, offer: { ...shower.offer, lines: [{ ...shower.offer.lines[0], amount: 5000 }] }, layers: [{ ...first, joint: first.joint * 2 }, ...rest] }, edition = { number: 2, before: { number: 1, job: shower, by: 'The client', on: '2026-12-24' } };
  const read = (reader: Reader) => words(bookHtml(now, DAY, { catalog: c, reader, edition })), name = shower.surfaces.find(s => s.id === first.surface)!.name;
  for (const r of Object.keys(READERS) as Reader[]) { assert.match(read(r), /Since book 1 .*This is book 2\. It takes the place of book 1, version \w{3}-\w{3}, approved by The client on December 24, 2026/, r); assert.ok(read(r).includes(`Look at the new sheets of: ${name}`), r); }
  assert.match(read('client'), /Price: \$[\d,.]+ before, \$[\d,.]+ now/); for (const r of ['installer', 'buyer'] as const) assert.doesNotMatch(read(r), /before, \$|4,242|5,000/, r);
  assert.doesNotMatch(words(bookHtml(now, DAY, { catalog: c, edition: { number: 1, before: null } })), /Since book/);
});

test('the steps to the book say what is missing, and whom to ask', () => {
  const bare = bookNeeds({ ...shower, surfaces: [], layers: [], parts: [], things: [] }, c); assert.deepEqual(bare.map(n => [n.step, n.state]), [['Space', 'missing']]);
  const needs = new Map(bookNeeds(shower, c).map(n => [n.step, n])); assert.equal(needs.get('Design')!.state, 'done'); assert.equal(needs.get('Behind the tile')!.state, 'done'); assert.deepEqual([needs.get('Days')!.state, needs.get('Days')!.who, needs.get('Days')!.tool], ['open', 'user', 'work_plan']);
  assert.match(needs.get('Names and conditions')!.text, /contractor’s name/); assert.doesNotMatch(needs.get('Names and conditions')!.text, /client’s name/); assert.match(bookNeeds(moved, c).find(n => n.step === 'Checks')!.text, /Shower back wall: .*its rows do not meet/);
  assert.equal(new Map(bookNeeds({ ...shower, build: undefined }, c).map(n => [n.step, n])).get('Behind the tile')!.state, 'open');
});

for (const speech of ['en', 'es'] as const) test(`the installer’s copy is short, at its true size, with bookmarks (${speech})`, async () => {
  const said = speak(bookHtml(shower, DAY, { catalog: c, reader: 'installer' }), shower, speech); assert.deepEqual(said.left, []);
  const pdf = await press.print(stamped(said.html, shower, DAY)), { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs'), doc = await getDocument({ data: new Uint8Array(pdf), verbosity: 0 }).promise, marks = await doc.getOutline(), first = (await (await doc.getPage(1)).getTextContent()).items as { str: string; height: number }[], pages = doc.numPages; await doc.loadingTask.destroy();
  assert.ok(pages <= 22, `${pages} pages`); assert.ok(marks.length > 6 || marks[0].items.length > 6);
  // Anything wider than the paper makes the browser shrink every page, and no drawing is to scale then.
  assert.ok(first.some(x => x.str.includes('marble bathroom') && Math.abs(x.height - 25) < 0.2), JSON.stringify(first.map(x => x.height))); assert.ok(pdf.length < 8e6, 'small enough to email');
});
