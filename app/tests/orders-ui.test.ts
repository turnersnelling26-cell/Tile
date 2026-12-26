// Change orders in the real app: a change after the client's yes gets its price, its paper and their answer.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readJob } from '../src/core/job.ts';
import { app, save, shot, stored, type } from './browser.ts';

test('after the approval a change is written down, printed, and agreed to', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), step = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), orders = page.getByRole('group', { name: 'Change orders' });
  await page.getByRole('button', { name: /walk-in shower/ }).click(); await step('Estimate'); await page.getByRole('button', { name: 'Start the estimate' }).click();
  await type(page, 'Rate: Set wall tile', '22'); await type(page, 'Tax', '8.25'); await page.getByLabel('Your business').fill('Example Tile\n555 0100'); await page.getByLabel('Your business').blur();
  await step('Client'); await page.getByText(/a later change is written here with its price/).waitFor();
  await page.getByText('Record an approval').click(); await page.getByLabel('Approved by').fill('Ann Client'); await page.getByRole('button', { name: 'Record approval' }).click();
  await page.getByText('Nothing differs from what was agreed.').waitFor();

  await step('Estimate'); await page.getByText('Agreed with the client').waitFor(); await page.getByRole('button', { name: 'Add an amount' }).click(); await type(page, 'Price line', 'Second niche'); await type(page, 'Amount for Second niche', '275'); await page.getByText(/becomes a change order/).waitFor(); await shot(page, 'orders-estimate');
  await step('Client'); const since = page.getByRole('group', { name: 'Changed since' }); await since.getByText('Added work: Second niche').waitFor(); await since.getByText('Changed since: +$275.00').waitFor(); await since.scrollIntoViewIfNeeded(); await shot(page, 'orders-since');
  await page.getByRole('button', { name: 'Write change order 1' }).click();
  const paper = page.frameLocator('iframe[title="Change order"]'), card = page.getByRole('group', { name: 'Change order 1' }); await paper.getByText('New total').waitFor();
  await page.getByLabel('Title of the change').fill('Second niche for shampoo'); await page.getByLabel('Title of the change').press('Tab'); await paper.getByRole('heading', { name: 'Second niche for shampoo' }).waitFor();
  await card.getByRole('button', { name: 'Add an amount' }).click(); await type(page, 'Added to the change', 'Extra trip'); await type(page, 'Amount for Extra trip', '60'); await card.getByText('+$335.00').waitFor(); await paper.getByText('Extra trip').waitFor();
  await type(page, 'Days later', '1'); await page.getByLabel('Days later').blur(); await paper.getByText('The work is done 1 day later.').waitFor(); await card.scrollIntoViewIfNeeded(); await shot(page, 'orders-open');

  // A change of the drawing after it was written cannot slip into their yes.
  await step('Estimate'); await type(page, 'Amount for Second niche', '300'); await step('Client'); await card.getByText(/changed after this was written/).waitFor(); assert.ok(await card.getByRole('button', { name: 'They agreed' }).isDisabled());
  await card.getByRole('button', { name: 'Write it again' }).click(); await card.getByText('+$360.00').waitFor(); assert.equal(await page.getByLabel('Title of the change').inputValue(), 'Second niche for shampoo');
  await page.getByLabel('Answered by').fill('Ann Client'); await card.getByRole('button', { name: 'They agreed' }).click();
  await orders.getByText(/^agreed by Ann Client/).waitFor(); await page.getByText('Nothing differs from what was agreed.').waitFor(); await paper.getByText(/Recorded as agreed by Ann Client/).waitFor(); await page.getByText('Changed since by change order 1, which the client agreed to.').waitFor();
  await page.setViewportSize({ width: 1024, height: 700 }); await page.emulateMedia({ colorScheme: 'dark' }); await orders.scrollIntoViewIfNeeded(); await shot(page, 'orders-agreed'); await page.setViewportSize({ width: 1440, height: 900 });
  await save(page); const job = readJob(await stored(page)); assert.deepEqual(job.orders!.map(o => [o.number, o.state, o.amount, o.days]), [[1, 'agreed', 360, 1]]);

  // One that is declined leaves the price alone, and the design goes back.
  await step('Estimate'); await type(page, 'Amount for Second niche', '500'); await step('Client'); await page.getByRole('button', { name: 'Write change order 2' }).click(); await page.getByLabel('Answered by').fill('Ann Client'); await page.getByRole('button', { name: 'They declined' }).click();
  await orders.getByText(/^declined by/).waitFor(); await page.getByRole('button', { name: 'Go back to what was agreed' }).click(); await page.getByText('Nothing differs from what was agreed.').waitFor();
  await page.getByRole('button', { name: 'Back to the presentation' }).click(); await page.locator('iframe[title="Presentation"]').waitFor();
});

test('the agreed total is billed in parts, and what was paid is written down', async () => {
  const page = await app({ viewport: { width: 1440, height: 900 } }), step = (name: string) => page.getByRole('navigation').getByRole('button', { name, exact: true }).click(), list = page.getByRole('group', { name: 'Invoices' }), paper = page.frameLocator('iframe[title="Invoice"]');
  await page.getByRole('button', { name: /walk-in shower/ }).click(); await step('Estimate'); await page.getByRole('button', { name: 'Start the estimate' }).click(); await type(page, 'Rate: Set wall tile', '22'); await type(page, 'Tax', '8.25'); await type(page, 'Due when agreed', '40'); await page.getByLabel('Your business').fill('Example Tile\n555 0100'); await page.getByLabel('Your business').blur();
  await step('Client'); assert.equal(await page.getByRole('heading', { name: 'Invoices' }).count(), 0, 'nothing to bill before there is an agreement');
  await page.getByText('Record an approval').click(); await page.getByLabel('Approved by').fill('Ann Client'); await page.getByRole('button', { name: 'Record approval' }).click();
  await page.getByRole('button', { name: 'Write it' }).click(); await paper.getByText(/^Deposit, 40% of \$/).waitFor(); await paper.getByText('Still to be billed').waitFor();
  const card = page.getByRole('group', { name: /^Invoice \d{8}-1$/ }); await card.getByLabel('How to pay').fill('Check to Example Tile'); await card.getByLabel('How to pay').blur(); await paper.getByText('Check to Example Tile').waitFor(); await card.getByRole('button', { name: 'Say this on every job’s invoices' }).click(); await card.getByText('The first invoice of every new job says the same.').waitFor(); await card.scrollIntoViewIfNeeded(); await shot(page, 'bills-open');
  await page.getByLabel('How it was paid').fill('check 1042'); await page.getByRole('button', { name: 'Record the payment' }).click(); await paper.getByText('Paid. Nothing is open').waitFor(); await list.getByText(/^\d{8}-1, paid$/).waitFor();
  await page.getByText('Write an invoice').click(); await page.getByLabel('Invoice for').selectOption('final'); await page.getByRole('button', { name: 'Write it' }).click(); await paper.getByText('The rest of the agreed total').waitFor(); await list.getByText('All is billed').waitFor();
  await list.scrollIntoViewIfNeeded(); await shot(page, 'bills-two'); await save(page);
  const job = readJob(await stored(page)), total = job.approvals[0].total!; assert.equal(+job.bills!.reduce((n, b) => n + b.amount, 0).toFixed(2), total); assert.equal(job.bills![0].paid[0].amount, job.bills![0].amount); assert.equal(job.bills![1].note, 'Check to Example Tile');
});
