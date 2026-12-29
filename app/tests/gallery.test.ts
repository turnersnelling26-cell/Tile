// What hangs in the gallery: rooms and tile read off the jobs, nothing private, and the list of what was taken out. Then the same through the MCP tool.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client as Mcp } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { galleryTile, hide, readHidden, roomKind, tileWords, writeHidden } from '../src/core/gallery.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { startServer } from '../server/server.ts';

const sample = (name: string) => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
const jobs = mkdtempSync(join(tmpdir(), 'tile-gallery-')), server = await startServer({ port: 0, jobs, dist: jobs, version: 'v' });
after(async () => { await server.close(); rmSync(jobs, { recursive: true, force: true, maxRetries: 5 }); });

test('each sample hangs in the room its tile is in', () => {
  // Written down in the page, so that it need not read them all.
  const page = readFileSync(new URL('../src/ui/GalleryView.tsx', import.meta.url), 'utf8'), rooms = [.../SAMPLE_ROOMS[^=]*= \{(.*?)\n\};/s.exec(page)![1].matchAll(/'?([\w-]+)'?: '(\w+)'/g)].map(m => [m[1], m[2]]);
  const files = [...readFileSync(new URL('../src/ui/samples.ts', import.meta.url), 'utf8').matchAll(/file: '([\w-]+)'/g)].map(m => m[1]);
  assert.deepEqual(rooms.map(r => r[0]).sort(), files.sort()); assert.deepEqual(rooms, rooms.map(([file]) => [file, roomKind(sample(file))]));
});

test('tile is named once, what covers most first, and two of one series are not both named', () => {
  const tile = galleryTile(sample('marble-bathroom')); assert.ok(tile.length > 1); assert.equal(new Set(tile.map(t => t.name + t.maker)).size, tile.length);
  const t = (name: string) => ({ name, maker: '', color: '#fff' }); assert.equal(tileWords([t('Carrara, Matte'), t('Carrara, Gloss'), t('Oak')]), 'Carrara, Matte with Oak'); assert.equal(tileWords([t('Carrara, Matte'), t('Carrara, Gloss')]), 'Carrara, Matte'); assert.equal(tileWords([]), '');
});

test('what is taken out is kept as a list, and anything else is refused', () => {
  assert.deepEqual(readHidden(writeHidden(['a', 'sample/b', 'a'])), ['a', 'sample/b']); assert.deepEqual(hide(['a'], 'a', true), ['a']); assert.deepEqual(hide(['a', 'b'], 'a', false), ['b']);
  assert.deepEqual(readHidden('{"hidden":["../x","ok",3]}'), ['ok']); for (const bad of ['no', '{}', '[]']) assert.throws(() => readHidden(bad), /gallery/);
});

test('the assistant lists the gallery, takes out and puts back, and no client is named', async () => {
  const mcp = new Mcp({ name: 'test', version: '1' }); await mcp.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env, TILE_PORT: String(server.port), TILE_JOBS: jobs } as Record<string, string> }));
  try {
    const call = async (args: Record<string, unknown>) => { const a = await mcp.callTool({ name: 'gallery', arguments: args }); return { wrong: !!a.isError, text: (a.content as { text?: string }[]).map(c => c.text ?? '').join('\n') }; };
    server.store.create(writeJob({ ...sample('star-entry'), id: 'hall', name: 'Star hall', client: 'Ortiz' }), 'app:1');
    const first = await call({}); assert.match(first.text, /- hall: “Star hall”, floors, .*no picture of the room yet/); assert.match(first.text, /Samples: .*emerald-shower/); assert.doesNotMatch(first.text, /Ortiz|Taken out/);
    assert.match((await call({ take_out: ['hall', 'emerald-shower'] })).text, /^No design of the user hangs in it\..*Taken out: hall, sample\/emerald-shower\.$/s); assert.deepEqual(readHidden(server.store.shared('gallery').text!), ['hall', 'sample/emerald-shower']);
    assert.match((await call({ put_back: ['hall'] })).text, /- hall: .*Taken out: sample\/emerald-shower\.$/s); assert.equal(server.store.read('hall').id, 'hall');
    const wrong = await call({ take_out: ['nobody'] }); assert.ok(wrong.wrong); assert.match(wrong.text, /not in the gallery\. Jobs: hall/); assert.ok((await call({ take_out: ['hall'], put_back: ['hall'] })).wrong);
  } finally { await mcp.close(); }
});
