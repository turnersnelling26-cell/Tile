// Scrolling vines on a stone ground (core/vineArt.ts): the same each time, another for each number, three stones, and sound at the smallest size.
import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { VINE_ART } from '../src/core/vineArt.ts';
import { holds } from './vineart-sizes.ts';

test('At least six, each its own flower, stones and words, drawn in three stones', () => {
  assert.ok(VINE_ART.length >= 6);
  for (const key of ['id', 'name', 'words'] as const) assert.equal(new Set(VINE_ART.map(a => a[key])).size, VINE_ART.length);
  const sets = VINE_ART.map(a => { const d = a.make(36, 36), used = new Set(Object.entries(d.stones).filter(([c]) => c !== d.ground).map(([, s]) => s)); assert.equal(used.size, 3, a.id); return [...used].sort().join(); });
  assert.equal(new Set(sets).size, VINE_ART.length);
});
test('The same size and number give the same drawing, another number another', () => {
  // Drawn once more by a program of its own, which remembers nothing.
  const [a] = VINE_ART, text = (way: number) => createHash('sha256').update(JSON.stringify(a.make(33, 41, way))).digest('hex'), url = new URL('../src/core/vineArt.ts', import.meta.url).href;
  const again = execFileSync(process.execPath, ['--input-type=module', '-e', `import { createHash } from 'node:crypto'; const { VINE_ART } = await import('${url}'); console.log(createHash('sha256').update(JSON.stringify(VINE_ART[0].make(33, 41, 2))).digest('hex'))`], { encoding: 'utf8' }).trim();
  assert.equal(text(2), again); assert.notEqual(text(3), again);
});
holds(VINE_ART.map(a => a.id), [30, 30]);
test('A large wall is drawn while somebody waits for it', () => {
  // 4 to 5 s by itself; it took 9 to 12 s, and more than 20 s on a busy computer.
  const t = performance.now(), d = VINE_ART[0].make(140, 96, 2); assert.ok(d.parts.length > 400); assert.ok(performance.now() - t < 30_000, `${((performance.now() - t) / 1000).toFixed(1)} s`);
});
