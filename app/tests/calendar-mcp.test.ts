// The calendar of all jobs, asked for and changed by a program over MCP.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { dateAt, dayWords, TASK_WORDS, tasksOf } from '../src/core/days.ts';
import { readJob } from '../src/core/job.ts';
import { Client as App } from '../server/client.ts';
import { dist, ending, jobs } from './home.ts';

const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
const app = new App(`http://127.0.0.1:${port}/`, 'app:test'), client = new Client({ name: 'test', version: '1' });
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 120000 }); return { failed: a.isError === true, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('') }; };
const good = async (name: string, args: Record<string, unknown>) => { const a = await call(name, args); assert.equal(a.failed, false, a.text); return a.text; }, bad = async (args: Record<string, unknown>, says: RegExp) => { const a = await call('calendar', args); assert.equal(a.failed, true, a.text); assert.match(a.text, says); };
const read = async (id: string) => readJob((await app.read(id)).text);

test('two jobs meet, one is moved to its first free day, and a day off moves the work of both', async () => {
  // A Monday far enough ahead that today does not matter.
  const now = new Date(), far = dateAt(now.toISOString().slice(0, 10), 60), monday = dateAt(far, 8 - (new Date(far).getUTCDay() || 7));
  for (const name of ['First', 'Second']) { await good('create_job', { name, from: 'kitchen-backsplash' }); const times = [...tasksOf(await read(name.toLowerCase())).keys()].map(task => ({ task, value: TASK_WORDS[task].by === 'area' ? 40 : 4 })); await good('work_plan', { job: name.toLowerCase(), times, start: monday }); }
  const both = await good('calendar', {}); assert.match(both, /- First \(first\)/); assert.match(both, /CLASH: [^\n]*First and Second|CLASH: [^\n]*Second and First/); assert.match(both, /NOT said yes yet/);
  const moved = await good('calendar', { start: { job: 'second', on: 'first_free', from: monday } }); assert.match(moved, new RegExp(`Second begins on [^\\n]* instead of ${dayWords(monday)}[^\\n]*\\(${monday}\\)`)); assert.ok(!moved.includes('CLASH')); assert.ok((await read('second')).plan!.start! > monday);
  const off = dateAt(monday, 1), away = await good('calendar', { days_off: [off] }); assert.match(away, /First is done on [^\n]* instead of/); assert.deepEqual([(await read('first')).plan!.off, (await read('second')).plan!.off], [[off], [off]]); assert.match(await good('work_plan', { job: 'first' }), new RegExp(`Days off, on which nobody works: ${dayWords(off)}`));
  const again = await good('calendar', { work_on: [off], crews: 2 }); assert.match(again, /2 crews/); assert.match(again, /Days off: none kept/); assert.ok(!('off' in (await read('first')).plan!));
  // Asking changes nothing; a finished job and one that has begun stay where they are. A week back, since one set to start yesterday has not begun on a weekend.
  const start = (await read('second')).plan!.start, asked = await good('calendar', { ask: { job: 'second', from: monday } }); assert.match(asked, /Second could begin on [^\n]*; or on [^\n]*; or on [^\n]*Nothing was changed/); assert.equal((await read('second')).plan!.start, start); await good('calendar', { start: { job: 'second', on: dateAt(now.toISOString().slice(0, 10), -7) } }); await bad({ start: { job: 'second', on: 'first_free' } }, /began on/); await bad({ days_off: [{ from: '2027-01-01', to: '2029-01-01' }] }, /more than a year/);
  await good('create_job', { name: 'Third', from: 'kitchen-backsplash' }); await bad({ start: { job: 'third', on: 'first_free' } }, /no work in it has a time yet[^]*work_plan/); await bad({ start: { job: 'nobody', on: monday } }, /There is no job “nobody”[^]*first \(First\)/); await bad({ days_off: [{ from: '2027-02-03', to: '2027-02-01' }] }, /last day is before the first/); await bad({ days_off: ['2027-02-30'] }, /no such day/);
});
