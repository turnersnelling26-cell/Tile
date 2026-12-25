// “For your approval”, the paper a client answers at home: what is on it and what must never be, and what an answer to it does to the job.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approvedJob } from '../src/core/approve.ts';
import { answered, approvalNow, askedPrice, noPaper, readAnswer, sincePaper, sinceYes } from '../src/core/issue.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { agreedOf } from '../src/core/orders.ts';
import { priceOf } from '../src/core/price.ts';
import { PLACEHOLDER } from '../src/core/starter.ts';
import { forApprovalHtml } from '../src/share/forApproval.ts';
import { versionOf } from '../src/share/stamp.ts';

const DAY = 'December 25, 2026', start = readJob(readFileSync(new URL('../samples/marble-bathroom.json', import.meta.url), 'utf8'));
const priced = (of: Partial<Job['offer']> = {}): Job => ({ ...start, client: 'Ann Example', offer: { ...start.offer, showPrice: true, materials: false, from: 'Example Tile\n1 Main Street', depositPercent: 30, excludes: 'Plumbing', terms: 'Paid in thirds', lines: [{ id: 'a', text: 'Setting tile', amount: 4242, optional: false }, { id: 'b', text: 'Warm floor', amount: 1450, optional: true }], ...of } });
const words = (html: string) => html.replace(/<style>.*?<\/style>/gs, ' ').replace(/<svg.*?<\/svg>/gs, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' '), read = (job: Job) => words(forApprovalHtml(job, DAY));
const wider = (job: Job): Job => { const [first, ...rest] = job.layers; return { ...job, layers: [{ ...first, joint: first.joint * 2 }, ...rest] }; };
const paper = (job: Job) => ({ number: 1, version: versionOf(job), total: askedPrice(job) }), yes = (words = '') => ({ said: 'yes', by: 'Ann Example', on: '2026-12-26', how: 'message', words } as const);

test('costs, markup, notes, hours and shops are not on it', () => {
  const job: Job = { ...priced({ materials: true, markupPercent: 43.21 }), notes: 'PRIVATE-NOTE', materials: start.materials.map(m => m.type === 'tile' ? { ...m, price: { amount: 13.37, per: 'sqft' } as Job['materials'][number]['price'], source: `${m.source} SECRET-SOURCE` } : m), parts: start.parts.map((p, i) => i ? p : { ...p, price: 717.17 }),
    spent: { hours: [{ id: 'h', task: null, on: '2026-12-01', people: 1, hours: 98.76, note: 'SECRET-HOURS' }], receipts: [{ id: 'r', on: '2026-12-01', kind: 'other', amount: 565.65, from: 'SECRET-SHOP', text: '' }], left: [] } as Job['spent'] };
  const html = forApprovalHtml(job, DAY); assert.doesNotMatch(html, /43\.21|13\.37|717\.17|98\.76|565\.65|PRIVATE-NOTE|SECRET/); assert.match(words(html), /\$4,242\.00/, 'the client sees the price they are offered');
});

test('it says everything a client needs on their own', () => {
  const text = read(priced());
  for (const t of [versionOf(priced()), 'Shower back wall', 'Marble Attache, polished, Calacatta, 12 x 24', 'rows offset by a third', 'Grout: ', 'Edge trim: JOLLY', 'our own likeness', 'Trinsic Monitor', 'Total $4,242.00', '$1,272.60', 'Warm floor', 'This price is for the work only', 'Not included Plumbing', 'Conditions Paid in thirds', 'I want to see them first', 'When may the work start?', 'I approve the design and the price of $4,242.00', 'I would like to change:', 'Signature', 'good until January 24, 2027']) assert.ok(text.includes(t), t);
  assert.doesNotMatch(text, /KERDI-BAND|ALL-SET/, 'what is behind the tile is not for this paper');
});

test('a price that is missing or not complete is not asked for, and the paper says so', () => {
  const none = read({ ...start, client: 'Ann Example' }); assert.match(none, /Price: not on this paper\. It follows/); assert.match(none, /Nothing is listed here yet/); assert.match(none, /I approve the design as shown on these pages\. The price is not part of this yes/); assert.doesNotMatch(none, /\$/);
  assert.equal(askedPrice(start), null); assert.equal(askedPrice(priced({ showPrice: false })), null); assert.equal(askedPrice(priced()), 4242);
  const half = priced({ materials: true }), text = read(half); assert.ok(priceOf(half).missing.length); assert.equal(askedPrice(half), null); assert.match(text, /This price is not complete/); assert.match(text, /The price is not part of this yes/); assert.doesNotMatch(text, /good until|ALL-SET/);
});

test('products that are not chosen are the client’s to decide', () => {
  const id = start.layers[0].type === 'field' ? start.layers[0].material : '', job = { ...start, materials: start.materials.map(m => m.id === id ? { ...m, source: PLACEHOLDER } : m), parts: start.parts.filter(p => !p.fixture) };
  assert.match(read(job), /Products still to be chosen .* Please suggest some I will choose myself/); assert.match(read(job), /Shower head, valve and glass .* I have my own/);
});

test('a yes approves the version on the paper, also when the job went on', () => {
  const was = priced(), same = answered(was, was, paper(was), yes()); assert.equal(approvalNow(same.job)!.id, same.answer.approval); assert.equal(agreedOf(same.job)!.total, 4242); assert.match(same.job.approvals[0].note, /by text or email to version/);
  assert.deepEqual(sincePaper(was, { ...was, notes: 'Only a note' }), []);
  const now = wider({ ...was, offer: { ...was.offer, excludes: 'Plumbing and paint', lines: [{ ...was.offer.lines[0], amount: 5000 }] } }), since = sincePaper(was, now).join('; '); assert.match(since, /joints: /); assert.match(since, /Price: \$4,242\.00 → \$5,000\.00/); assert.match(since, /What is not included/);
  const { job, answer } = answered(now, was, paper(was), yes('Love it')), [a] = job.approvals; assert.equal(answer.approval, a.id); assert.equal(a.total, 4242); assert.match(a.note, /Love it/);
  assert.deepEqual(approvedJob(a).layers, was.layers); assert.deepEqual(job.layers, now.layers, 'the job itself stays as it is now'); assert.equal(approvalNow(job), null); assert.match(sinceYes(job)!.changes.join(), /joints: /);
  assert.equal(readJob(writeJob(job)).approvals.length, 1);
});

test('what they want changed goes to the notes, and to no paper for others', () => {
  const was = { ...priced(), notes: 'Mine' }, { job, answer } = answered(was, was, paper(was), { said: 'changes', by: 'Ann Example', on: '2026-12-26', how: 'phone', words: 'A darker floor' });
  assert.equal(answer.approval, null); assert.equal(job.approvals.length, 0); assert.match(job.notes, /^Mine\n\nThe client wants changes \(Ann Example, December 26, 2026, by phone, about version [\w-]+\):\nA darker floor$/); assert.ok(!read(job).includes('A darker floor'));
});

test('when a paper makes no sense, and answers that are none', () => {
  assert.match(noPaper({ ...start, layers: [] }), /No tile/); assert.equal(noPaper(priced()), '');
  const design = answered(start, start, paper(start), yes()).job; assert.match(noPaper(design), /approved already/); assert.equal(design.approvals[0].total, null);
  const later = { ...design, offer: priced().offer }; assert.equal(noPaper(later), '', 'a price that came later goes out for a yes of its own'); assert.equal(agreedOf(answered(later, later, paper(later), { ...yes(), on: '2026-12-27' }).job)!.total, 4242);
  const deal = answered(priced(), priced(), paper(priced()), yes()).job; assert.match(noPaper(wider(deal)), /change order/); assert.throws(() => answered(deal, priced(), paper(priced()), yes()), /change order/);
  const ok = { ...yes() }; assert.deepEqual(readAnswer(ok, '2026-12-26'), ok);
  for (const [bad, why] of [[{ ...ok, by: ' ' }, /who/], [{ ...ok, on: '2026-12-27' }, /not come/], [{ ...ok, how: 'pigeon' }, /how/], [{ ...ok, said: 'maybe' }, /said/], [{ ...ok, said: 'changes' }, /want changed/], [null, /said/]] as const) assert.throws(() => readAnswer(bad, '2026-12-26'), why);
});
