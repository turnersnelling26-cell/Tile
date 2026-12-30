// A round of six designs through the MCP tools: one picture of all of them, what the customer said of each, and what people said before (design_guide).
import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { Client as App } from '../server/client.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { withAnswer, withAsk, withSaid } from '../src/core/said.ts';
import { dist, ending, jobs } from './home.ts';

test('six designs stand in one picture, and the AI reads what the customer said of them but cannot say it for them', async () => {
  const port = await new Promise<number>(done => { const s = createServer().listen(0, '127.0.0.1', () => { const { port } = s.address() as { port: number }; s.close(() => done(port)); }); });
  const client = new Client({ name: 'test', version: '1' }), app = new App(`http://127.0.0.1:${port}/`, 'app:test');
  ending.push(async () => { await client.close(); await app.stop(); await new Promise(d => setTimeout(d, 500)); });
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(port), TILE_JOBS: jobs, TILE_DIST: dist } as Record<string, string>, stderr: 'inherit' }));
  const call = async (name: string, args: Record<string, unknown>) => { const a = await client.callTool({ name, arguments: args }, { timeout: 180000 }), c = a.content as { type: string; text?: string; data?: string }[]; return { text: c.map(x => x.text ?? '').join('\n'), picture: c.find(x => x.type === 'image')?.data, failed: a.isError === true }; };
  const guide = await call('design_guide', { place: 'tub', wish: 'cream and bronze', only_said: true }); assert.match(guide.text, /^WHAT PEOPLE SAID BEFORE: 70 designs/); assert.match(guide.text, /Nearest to this wish:\n- 8 of 10, tub: white star and cross/); assert.doesNotMatch(guide.text, /Designing with real tile/);
  assert.match((await call('design_guide', {})).text, /^# Designing with real tile/);
  const job = /\(id ([a-z0-9-]+)\)/.exec((await call('create_job', { name: 'Six kitchens', from: 'kitchen-backsplash' })).text)![1];
  for (const name of ['Two', 'Three', 'Four', 'Five', 'Six']) assert.equal((await call('choices', { job, add: { name, note: `Idea ${name}.` } })).failed, false);
  const all = await call('choices', { job, picture: '3d' }); assert.equal(all.failed, false, all.text); assert.ok(all.picture && all.picture.length > 40000); assert.doesNotMatch(all.text, /CUSTOMER SAID/);
  const ids = readJob((await app.read(job)).text).choices!.map(c => c.id), three = await call('choices', { job, picture: '3d', of: [ids[1], ids[4], ids[5]] }); assert.equal(three.failed, false, three.text); assert.ok(three.picture && three.picture.length > 20000 && three.picture !== all.picture);
  assert.equal((await call('choices', { job, picture: '3d', of: [ids[1], 'nothing-like-it'] })).failed, true);
  const refused = await call('edit_job', { job, changes: [{ at: '', set: { choices: [] } }] }); assert.equal(refused.failed, true);
  // The customer answers in the app.
  const kept = await app.read(job), now = readJob(kept.text), [, two, , , , six] = now.choices!.map(c => c.id); await app.write(job, writeJob(withSaid(withAnswer(withAnswer(now, six, 'no', '2026-12-27'), two, 'love', '2026-12-27'), two, { about: ['color', 'grout'] })), kept.rev);
  const said = (await call('choices', { job })).text; assert.match(said, /WHAT THE CUSTOMER SAID[\s\S]*LOVE IT: B\. Two .*about its color, grout\n- NOT FOR US: F\. Six/); assert.match(said, /4 designs: that is not a no/);
  assert.match((await call('read_job', { job })).text, /tells what the customer said/);
  // They ask for more, which only they can do.
  const again = await app.read(job); await app.write(job, writeJob(withAsk(readJob(again.text), 'Darker, please', '2026-12-27')), again.rev);
  for (const text of [(await call('choices', { job })).text, (await call('read_job', { job })).text]) assert.match(text, /^THE CUSTOMER ASKED FOR A SECOND ROUND[^\n]*Make it first[\s\S]*“Darker, please”[\s\S]*LOVE IT: B\. Two[\s\S]*from: "choice-2"/);
  for (const set of [{ asked: null }, { said: { answer: 'love', about: [], note: '', on: '' } }]) assert.equal((await call('edit_job', { job, changes: [{ at: `choices/${two}`, set }] })).failed, true);
  assert.equal((await call('choices', { job, change: [{ choice: two, said: 'love' }] })).failed, true);
  let made = ''; for (const name of ['Dusk', 'Night', 'Ink']) { const x = await call('choices', { job, add: { name, note: 'Two, darker.', from: two } }); assert.equal(x.failed, false, x.text); made = x.text; if (name === 'Dusk') assert.match(x.text, /So far it has G\. Dusk/); }
  assert.doesNotMatch(made, /THE CUSTOMER ASKED FOR/); assert.match(made, /LOVE IT: B\. Two[\s\S]*Round 2 was asked for on 2026-12-27: “Darker, please”\. It is G\. Dusk .*, H\. Night .*, I\. Ink/);
  assert.deepEqual(readJob((await app.read(job)).text).choices!.slice(6).map(c => c.from), [two, two, two]);
});
