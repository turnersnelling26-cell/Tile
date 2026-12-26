// Returns over MCP: written down, refused in words where they cannot be, and in the result of the job once the credit came.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readJob } from '../src/core/job.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (args: Record<string, unknown>, name = 'supplier_orders') => { const a = await client.callTool({ name, arguments: { job: 'bath', ...args } }, { timeout: 120000 }); return { failed: a.isError === true, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('') }; };
const good = async (args: Record<string, unknown>, name?: string) => { const a = await call(args, name); assert.equal(a.failed, false, a.text); return a.text; }, bad = async (args: Record<string, unknown>, says: RegExp) => { const a = await call(args); assert.equal(a.failed, true, a.text); assert.match(a.text, says); };

test('a return, its refusals, the credit, and what the job then cost', async () => {
  const made = await client.callTool({ name: 'create_job', arguments: { name: 'Bath', from: 'marble-bathroom' } }); assert.ok(!made.isError, JSON.stringify(made.content));
  await good({ write: { to: 'Daltile showroom', what: ['tile'] } }); const line = readJob((await app.read('bath')).text).supply![0].lines.find(l => l.count > 1)!, what = line.key;
  await bad({ return: { order: 1, why: 'over', lines: [{ what, count: 1 }] } }, /none of it was checked in on order 1/); await good({ came: { order: 1, lines: [{ what, count: line.count }] } });
  await bad({ return: { order: 1, why: 'over', lines: [{ what, count: line.count + 1 }] } }, /no more than \d+ can go back/); await bad({ return: { order: 1, why: 'over', lines: [{ what: 'part/none', count: 1 }] } }, /not on order 1\. On it are:/); await bad({ return: { order: 5, why: 'over', lines: [{ what, count: 1 }] } }, /no order 5/); await bad({ return: { order: 1, why: 'over', on: '2999-01-01', lines: [{ what, count: 1 }] } }, /has not come yet/); await bad({ return: { order: 1, why: 'over', replaced: true, lines: [{ what, count: 1 }] } }, /left over goes back for a credit/);
  await bad({ credit: { order: 1, return: 1, amount: 5 } }, /has no return 1\. Nothing of it went back/); await bad({ take_back: 1, credit: { order: 1, return: 1, amount: 5 } }, /Give only one of/);
  await good({ start: true, labor: [{ of: 'walls', rate: 12 }] }, 'price_job'); await good({ left: [{ material: what.split('/')[1], left: 100000 }] }, 'job_result'); assert.match(await good({}), /Could go back for a credit, if the packs are unopened/);
  assert.match(await good({ return: { order: 1, why: 'over', lines: [{ what, count: 1 }], credit_expected: 60, note: 'Fee as they say' } }), /Return 1, [\d-]+, left over: 1 .*\. Credit AWAITED, \$60\.00 expected: counted only once it came\. Fee as they say/);
  const left = (text: string) => Number(/left for the work (−?)\$([\d,.]+)/.exec(text)!.slice(1).join('').replace('−', '-').replaceAll(',', '')), wait = await good({}, 'job_result'); assert.match(wait, /credits for returns \$0\.00 \(\$60\.00 awaited, NOT counted\)/);
  assert.match(await good({ credit: { order: 1, return: 1, amount: 54 } }), /Credits that came for returns: \$54\.00/); const after = await good({}, 'job_result'); assert.match(after, /credits for returns \$54\.00;/); assert.ok(Math.abs(left(after) - left(wait) - 54) < 0.005, `${left(wait)} then ${left(after)}`);
  assert.doesNotMatch(await good({ remove_return: { order: 1, return: 1 } }), /Return 1/);
});

test('broken tiles of a delivered box: at check-in, for new ones, and found later for a credit', async () => {
  const box = readJob((await app.read('bath')).text).supply![0]; await bad({ came: { order: 1, lines: [{ what: box.lines[0].key, count: 1, broken: 1 }] } }, /Say with “broken_get”/);
  const made = await client.callTool({ name: 'create_job', arguments: { name: 'Second bath', from: 'marble-bathroom' } }); assert.ok(!made.isError); const job = 'second-bath';
  await good({ job, write: { to: 'Daltile showroom', what: ['tile'] } }); const line = readJob((await app.read(job)).text).supply![0].lines.find(l => l.unit === 'box')!, what = line.key;
  const id = what.split('/')[1]; await good({ job, id, pack: { kind: 'box', pieces: 12 }, price: { amount: 30, per: 'pack' } }, 'set_material');
  await bad({ job, came: { order: 1, lines: [{ what, count: line.count, broken: line.count * 12 + 1 }], broken_get: 'credit' } }, /no more than \d+ (tiles|sheets) can be broken/);
  assert.match(await good({ job, came: { order: 1, lines: [{ what, count: line.count, broken: 3 }], broken_get: 'replacements' } }), /Checked in\. The broken ones are written down[^]*Return 1, [\d-]+, broken or faulty: 3 (tiles|sheets) out of boxes of 12 [^]*write “new_pieces” when they are here/);
  assert.match(await good({ job, return: { order: 1, why: 'broken', lines: [{ what, count: 2, pieces: true }] } }), /Return 2, .*2 (tiles|sheets) out of boxes of 12 .*Credit AWAITED, \$5\.00 expected/); await bad({ job, new_pieces: { order: 1, return: 2 } }, /for a credit/);
  assert.match(await good({ job, new_pieces: { order: 1, return: 1 } }), /The new pieces are here\.[^]*The new goods in their place are here since/); assert.match(await good({ job, credit: { order: 1, return: 2, amount: 5 } }), /Credits that came for returns: \$5\.00/);
});
