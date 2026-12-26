// Invoices: parts of the agreed total that add up to the cent, with a change order in between, and what was paid.
import test from 'node:test';
import assert from 'node:assert/strict';
import { approve } from '../src/core/approve.ts';
import { account, billState, openOn, unbilledOrders, withBill, withoutBill, writeBill, type Wanted } from '../src/core/bills.ts';
import { describeChanges, designOnly } from '../src/core/changes.ts';
import { addChoice, openChoice } from '../src/core/choices.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { withOrder, writeOrder } from '../src/core/orders.ts';
import { learn, noUsual, priceOf, readUsual, writeUsual } from '../src/core/price.ts';
import { newField, newJob, newMaterial, newSurface } from '../src/core/starter.ts';
import { billRows, billsCsv, moneyRows } from '../src/core/billsList.ts';
import { billHtml } from '../src/share/bill.ts';

/** 780 of work and 10% tax: 858 agreed, 40% when agreed. */
function agreedJob(): Job {
  const job = newJob('j', 'J', 'mm'); job.materials.push({ ...newMaterial('tile'), id: 't', name: 'White', size: [198, 98] });
  job.surfaces = [newSurface('wall', 'Wall', 'wall', 4000, 2000)]; job.layers = [{ ...newField('f', 'Field', 'wall', 't'), edgeJoint: 0 }];
  job.offer = { ...job.offer, showPrice: true, materials: false, lines: [{ id: 'a', text: 'All of it', amount: 780, optional: false }], taxPercent: 10, taxOn: 'everything', depositPercent: 40, from: 'Example Tile' };
  return { ...job, approvals: [approve(job, { by: 'Ann', role: 'client', on: '2026-12-01', note: '', total: priceOf(job).total, surfaces: ['wall'] })] };
}
const bill = (job: Job, w: Omit<Wanted, 'on'> & { on?: string }): Job => readJob(writeJob({ ...job, bills: withBill(job, writeBill(job, { on: '2026-12-02', ...w })) }));
/** 245 more, with tax 269.50, and the client said yes. */
const changed = (job: Job): Job => { const j = { ...job, offer: { ...job.offer, lines: [...job.offer.lines, { id: 'b', text: 'Niche', amount: 245, optional: false }] } }; return readJob(writeJob({ ...j, orders: withOrder(j, { ...writeOrder(j, { on: '2026-12-05', title: 'A niche' }), state: 'agreed', settled: { by: 'Ann', on: '2026-12-06' } }) })); };

test('deposit, change order, progress and the rest add up to the cent, and so does their tax', () => {
  let job = bill(agreedJob(), { kind: 'deposit', note: 'Check to Example Tile' }); assert.deepEqual(account(job), { agreed: 858, billed: 343.2, paid: 0, open: 343.2, left: 514.8 });
  job = changed(job); assert.equal(account(job).agreed, 1127.5); assert.equal(unbilledOrders(job).length, 1);
  job = bill(job, { kind: 'progress', percent: 30, text: 'Shower tiled' }); job = bill(job, { kind: 'change' }); assert.equal(unbilledOrders(job).length, 0); assert.throws(() => writeBill(job, { kind: 'change', on: '2026-12-09' }), /no agreed change order/);
  job = bill(job, { kind: 'final', on: '2026-12-20', due: '2027-01-03' });
  assert.deepEqual(job.bills!.map(b => [b.name, b.text, b.amount, b.tax]), [['20261202-1', 'Deposit, 40% of $858.00', 343.2, 31.2], ['20261202-2', 'Shower tiled, 30% of $1,127.50', 338.25, 30.75], ['20261202-3', 'Change order 1, A niche', 269.5, 24.5], ['20261220-4', 'The rest of the agreed total', 176.55, 16.05]]);
  assert.deepEqual([account(job).left, account(job).billed], [0, 1127.5]); assert.equal(job.bills!.every(b => b.note === 'Check to Example Tile'), true, 'where to pay is said once');
  assert.throws(() => writeBill(job, { kind: 'final', on: '2026-12-21' }), /billed already/);
  // Thirds do not come out even: the last one takes the odd cent.
  let odd = agreedJob(); for (const kind of ['progress', 'progress', 'progress'] as const) odd = bill(odd, { kind, percent: 33.33 }); odd = bill(odd, { kind: 'final' }); assert.equal(account(odd).left, 0); assert.equal(+odd.bills!.reduce((n, b) => n + b.tax, 0).toFixed(2), 78);
});

test('payments: in parts, late, too much', () => {
  const job = bill(agreedJob(), { kind: 'progress', amount: 100, due: '2026-12-10' }), b = job.bills![0]; assert.deepEqual([billState(b, '2026-12-10'), billState(b, '2026-12-11')], ['open', 'late']);
  const pay = (amounts: number[]) => ({ ...b, paid: amounts.map((amount, i) => ({ id: `p${i}`, on: '2026-12-09', amount, how: 'check 7' })) });
  assert.equal(openOn(pay([60])), 40); assert.equal(billState(pay([60]), '2026-12-11'), 'late'); assert.equal(billState(pay([60, 40]), '2026-12-11'), 'paid'); assert.equal(account({ ...job, bills: [pay([60])] }).open, 40);
  assert.match(billHtml(job, pay([60])), /Paid on December 9, 2026, check 7[^]*−\$60\.00[^]*To pay<\/th><th class="n">\$40\.00/); assert.match(billHtml(job, pay([60, 40])), /Nothing is open/); assert.match(billHtml(job, pay([120])), /Nothing is open<\/th><th class="n">\$0\.00/);
});

test('the paper stays as it was written when the job goes on', () => {
  const job = bill(agreedJob(), { kind: 'deposit', due: '2026-12-16' }), html = billHtml(job, job.bills![0]);
  for (const t of ['Example Tile', 'Invoice 20261202-1', 'Due December 16, 2026', '$343.20', 'Tax of $31.20', 'Agreed in all', '$514.80']) assert.ok(html.includes(t), t);
  assert.equal(billHtml(bill(changed(job), { kind: 'change' }), job.bills![0]), html);
  const later = bill(changed(job), { kind: 'final' }); assert.match(billHtml(later, later.bills![1]), /Billed before[^]*−\$343\.20[^]*Still to be billed<\/th><th class="n">\$0\.00/);
});

test('what cannot be billed is said, and a job without an agreed price can still bill an amount', () => {
  const bare = { ...agreedJob(), approvals: [] }; assert.throws(() => writeBill(bare, { kind: 'final', on: '2026-12-02' }), /No price is agreed yet/); assert.throws(() => writeBill(bare, { kind: 'progress', percent: 30, on: '2026-12-02' }), /No price is agreed yet/);
  const b = writeBill(bare, { kind: 'other', amount: 120, text: 'Repair', on: '2026-12-02' }); assert.deepEqual([b.amount, b.tax, b.agreed], [120, 0, null]); assert.ok(!billHtml(bare, b).includes('Where the job stands'));
  assert.throws(() => writeBill(agreedJob(), { kind: 'progress', on: '2026-12-02' }), /Say how much/); assert.throws(() => writeBill(agreedJob(), { kind: 'progress', amount: 0, on: '2026-12-02' }), /for nothing/);
});

test('invoices and change orders belong to the job and not to a design, and the history tells of them', () => {
  const plain = readJob(writeJob(agreedJob())), job = bill(changed(bill(plain, { kind: 'deposit' })), { kind: 'change' }); assert.equal(designOnly(job).bills, undefined); assert.equal(designOnly(job).orders, undefined);
  const two = readJob(writeJob(addChoice(job, 'Second'))), other = readJob(writeJob(openChoice(two, two.choices![0].id))); assert.equal(other.bills!.length, 2); assert.equal(other.orders!.length, 1); assert.ok(two.choices!.every(c => !c.design.includes('"bills"') && !c.design.includes('"orders"')));
  const one = bill(plain, { kind: 'deposit' }), paid = { ...one, bills: [{ ...one.bills![0], paid: [{ id: 'p', on: '2026-12-09', amount: 343.2, how: '' }] }] };
  assert.deepEqual(describeChanges(plain, one), ['Invoice 20261202-1: written, $343.20']); assert.deepEqual(describeChanges(one, paid), ['Invoice 20261202-1: $343.20 paid']); assert.deepEqual(describeChanges(one, { ...one, bills: withoutBill(one, one.bills![0].id) }), ['Invoice 20261202-1: removed']);
});

test('all invoices of all jobs are one table, and a number is used once', () => {
  // 858 agreed with 78 tax: 40% is 343.20 with 31.20 tax.
  let one = { ...bill(agreedJob(), { kind: 'deposit', due: '2026-12-10' }), name: 'Smith, bath', client: '=SUM(A1)' }; one = { ...one, bills: one.bills!.map(b => ({ ...b, paid: [{ id: 'q', on: '2026-12-09', amount: 143.2, how: 'cash' }, { id: 'p', on: '2026-12-05', amount: 100, how: 'check 12' }] })) };
  let two = { ...agreedJob(), id: 'k', name: 'Lee' }; const same = bill(two, { kind: 'deposit' }); two = bill(two, { kind: 'deposit', taken: one.bills!.map(b => b.name) }); assert.equal(one.bills![0].name, '20261202-1'); assert.equal(two.bills![0].name, '20261202-2'); two = bill(two, { kind: 'progress', percent: 10, on: '2026-12-02', taken: ['20261202-1', '20261202-3'] }); assert.equal(two.bills![1].name, '20261202-4');
  const rows = billRows([two, one, agreedJob()], '2026-12-20'); assert.deepEqual(rows.map(r => r[1]), ['20261202-1', '20261202-2', '20261202-4']);
  assert.deepEqual(rows[0], ['2026-12-02', '20261202-1', 'Smith, bath', '=SUM(A1)', 'Deposit, 40% of $858.00', 343.2, 31.2, 243.2, 100, '2026-12-10', 'late', '2026-12-09', '2026-12-05 100.00 check 12; 2026-12-09 143.20 cash', '$', '']);
  const text = billsCsv([one], '2026-12-20'); assert.ok(text.startsWith('\ufeffDate,Invoice,Job')); assert.ok(text.includes('"Smith, bath",\'=SUM(A1),"Deposit, 40% of $858.00",343.2,31.2,243.2,100')); assert.ok(text.endsWith('\r\n'));
  assert.match(String(billRows([one, { ...same, name: 'Old' }], '2026-12-20')[1].at(-1)), /Number also used in Old/);
});

test('where to pay is kept for all jobs, and an invoice that says otherwise is followed by the next one', () => {
  const kept = 'Check to Example Tile', first = writeBill(agreedJob(), { kind: 'deposit', on: '2026-12-02', payTo: kept }); assert.equal(first.note, kept); assert.equal(writeBill(agreedJob(), { kind: 'deposit', on: '2026-12-02' }).note, '');
  const own = { ...agreedJob(), bills: [{ ...first, note: 'Bank transfer only' }] }; assert.equal(writeBill(own, { kind: 'final', on: '2026-12-09', payTo: kept }).note, 'Bank transfer only'); assert.equal(writeBill(own, { kind: 'final', on: '2026-12-09', payTo: kept, note: 'Cash' }).note, 'Cash');
  const usual = { ...noUsual(), payTo: kept }; assert.deepEqual(readUsual(writeUsual(usual)), usual); assert.equal(learn(usual, own.offer).payTo, kept);
});

test('money in and out of all jobs is one table by its day: what is only billed is not in it', () => {
  const b = writeBill(agreedJob(), { kind: 'deposit', on: '2026-12-02' }), job = { ...agreedJob(), name: 'Smith', client: 'Ann', bills: [{ ...b, paid: [{ id: 'p', on: '2026-12-09', amount: 100, how: 'check 12' }] }, writeBill({ ...agreedJob(), bills: [b] }, { kind: 'final', on: '2026-12-10' })], spent: { hours: [], left: [], receipts: [{ id: 'r', on: '2026-12-05', kind: 'materials' as const, from: 'Daltile', text: 'Tile', amount: 60 }, { id: 'q', on: '2026-12-11', kind: 'materials' as const, from: 'Daltile', text: 'Box back', amount: -10 }] } };
  assert.deepEqual(moneyRows([job]), [['2026-12-05', 'Smith', 'Ann', 'Daltile', 'Materials: Tile', '', 60, '$', ''], ['2026-12-09', 'Smith', 'Ann', 'Ann', `Invoice ${b.name}, check 12`, 100, '', '$', ''], ['2026-12-11', 'Smith', 'Ann', 'Daltile', 'Materials: Box back', 10, '', '$', '']]);
});
