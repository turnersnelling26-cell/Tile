// The pictures of the design library show what the app draws today.
import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { DRAWN_FROM, pictured } from '../tools/drawn-from.ts';

test('no picture in the library shows an older drawing', () => {
  const made = JSON.parse(readFileSync(DRAWN_FROM, 'utf8')) as Record<string, string>, old = pictured.filter(p => made[p.id] !== p.drawing() || !existsSync(new URL(`${p.id}.webp`, DRAWN_FROM))).map(p => p.id);
  assert.deepEqual(old, [], `These pictures show an older drawing. In app/ run: node tools/art-pictures.ts ${old.join(' ')}`);
});
