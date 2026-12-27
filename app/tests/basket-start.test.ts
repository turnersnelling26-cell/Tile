// A basketweave starts evenly, block by block, and says which joint makes its blocks square. Two designers had to work that out by hand on 2026-12-27.
import test from 'node:test';
import assert from 'node:assert/strict';
import { bounds } from '../src/core/geometry.ts';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { patternTiles } from '../src/core/patterns.ts';
import { startedJob } from '../src/core/starter.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0;
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [] } as unknown as Client;
const tools = makeTools({ client, eyes: {} as Eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const call = async (name: string, args: Record<string, unknown>): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ job: 'j', ...args }))).text; };
const back = 'shower-back-wall', layer = () => job().layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === back)!;

test('balanced, and whole blocks from the floor, however the tile is turned', async () => {
  kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in' } });
  const tile = { product: 'daltile-mythology-wave-crest-glossy', item: 'Santorini, 4 x 12' };
  for (const turned of [0, 90]) {
    await call('lay_tile', { surfaces: [back], tile, pattern: 'basketweave', turned }); await call('move_tile', { layer: layer().id, across: 'balanced', up: 'full-first' });
    const b = bounds([job().surfaces.find(s => s.id === back)!.outline]), all = layoutSurface(job(), back).layers[0].pieces.map(p => bounds([p.shape.outer])), low = Math.min(...all.map(p => p.y0));
    // By hand: alike from the left and from the right means that every edge has its mirror image, whichever block lies there.
    const ends = (from: (p: typeof all[number]) => number) => new Set(all.filter(p => Math.abs(from(p) - Math.min(...all.map(from))) < 0.5).map(p => Math.round(p.x1 - p.x0))), left = ends(p => p.x0 - b.x0), right = ends(p => b.x1 - p.x1);
    assert.ok(Math.abs(Math.max(...left) - Math.max(...right)) <= 2, `${[...left]} against ${[...right]}, turned ${turned}`);
    const foot = all.filter(p => p.y0 < low + 4), high = Math.max(...foot.map(p => p.y1 - p.y0)); assert.ok(Math.abs(high - 12 * 25.4) < 6, `a whole tile stands at the floor: ${high}`);
  }
});
test('the joint that makes its blocks square is named, when there is one', () => {
  const note = (size: [number, number], joint: number) => patternTiles({ type: 'basketweave' }, size, joint, { x0: 0, y0: 0, x1: 1000, y1: 1000 }).note;
  // 4 of 60 and three joints of 4 are 252.
  assert.match(note([252, 60], 3)!, /A joint of 4\.0 mm fits\./); assert.equal(note([252, 60], 4), null); assert.doesNotMatch(note([240, 60], 3)!, /fits/);
});
