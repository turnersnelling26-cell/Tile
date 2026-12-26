// The chips of a mosaic laid by another program and handed over: the same as if they had been laid here, and kept by what decides them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';
import { readJob, type Job, type MosaicLayer } from '../src/core/job.ts';
import { chipsOf, layoutSurface } from '../src/core/layout.ts';
import { areLaid, keepChips, type PackedChips } from '../src/core/mosaic.ts';
import { tidy } from '../src/core/units.ts';

const file = fileURLToPath(new URL('../samples/mosaic-panel.json', import.meta.url)), read = () => readJob(readFileSync(file, 'utf8')), of = (job: Job) => job.layers.find((l): l is MosaicLayer => l.type === 'mosaic')!;
/** Lays the mosaic in another thread and brings it back packed. */
const elsewhere = () => new Promise<PackedChips>((done, fail) => {
  const at = (p: string) => JSON.stringify(new URL(p, import.meta.url).href);
  const w = new Worker(new URL(`data:text/javascript,${encodeURIComponent(`import { parentPort } from 'node:worker_threads'; import { readFileSync } from 'node:fs'; import { readJob } from ${at('../src/core/job.ts')}; import { chipsOf } from ${at('../src/core/layout.ts')}; import { packedChips } from ${at('../src/core/mosaic.ts')};
    const job = readJob(readFileSync(${JSON.stringify(file)}, 'utf8')), own = chipsOf(job, job.layers.find(l => l.type === 'mosaic')); own.lay(); const p = packedChips(own.key); parentPort.postMessage(p, [p.of.buffer, p.at.buffer]);`)}`));
  w.once('message', done); w.once('error', fail);
});

test('chips laid in another thread are known here at once, and are the ones this one would lay', async () => {
  const job = read(), l = of(job), key = chipsOf(job, l)!.key; assert.equal(areLaid(key), false);
  const packed = await elsewhere(); assert.equal(packed.key, key, 'the same name on both sides'); assert.ok(key.length < 2000, `a short key: ${key.length}`); keepChips(packed); assert.ok(areLaid(key));
  const own = () => layoutSurface(read(), l.surface).layers.find(x => x.layer.type === 'mosaic')!.pieces.map(p => [p.tile, p.material.id, p.cut, p.area, p.shape, p.whole]), given = own();
  assert.ok(given.length > 10000); const { stdout } = await laidHere(); assert.equal(stdout, sum(given));
});
test('moved clear of the edges it is the same mosaic; another chip, drawing or area is not', () => {
  const job = read(), l = of(job), key = (x: MosaicLayer, j = job) => chipsOf({ ...j, layers: j.layers.map(y => y === l ? x : y) }, x)?.key ?? null, was = key(l);
  assert.equal(key({ ...l, name: 'Another name', design: structuredClone(l.design) }), was); assert.notEqual(key({ ...l, chip: tidy(l.chip * 1.1) }), was); assert.notEqual(key({ ...l, design: { ...l.design, ground: 'zz' } }), was);
  assert.notEqual(key({ ...l, center: [l.center[0] + 200, l.center[1]] }), was, 'over the edge of the wall its rows run round what is left'); assert.equal(key({ ...l, center: [1e6, 1e6] }), null, 'nothing to lay off the wall');
});

/** A short sum of many pieces, to compare without printing them. */
function sum(x: unknown): string { let a = 7; const t = JSON.stringify(x); for (let i = 0; i < t.length; i++) a = Math.imul(a, 31) + t.charCodeAt(i) | 0; return `${t.length} ${a}`; }
/** Lays it in a program that was given nothing. */
async function laidHere(): Promise<{ stdout: string }> {
  const { spawnSync } = await import('node:child_process'), at = (p: string) => JSON.stringify(new URL(p, import.meta.url).href);
  const r = spawnSync(process.execPath, ['--input-type=module', '-e', `import { readFileSync } from 'node:fs'; import { readJob } from ${at('../src/core/job.ts')}; import { layoutSurface } from ${at('../src/core/layout.ts')}; ${sum.toString()}
    const job = readJob(readFileSync(${JSON.stringify(file)}, 'utf8')), l = job.layers.find(l => l.type === 'mosaic'); process.stdout.write(sum(layoutSurface(job, l.surface).layers.find(x => x.layer.type === 'mosaic').pieces.map(p => [p.tile, p.material.id, p.cut, p.area, p.shape, p.whole])));`], { encoding: 'utf8', maxBuffer: 1e8 });
  assert.equal(r.status, 0, r.stderr); return r;
}
