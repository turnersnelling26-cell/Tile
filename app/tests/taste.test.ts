// What people said of designs before (core/taste.ts): the right cases are found for a wish, no client is named, and the grades that are kept do tell something about one held back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readJob } from '../src/core/job.ts';
import { kindOf, likelyGrade, nearestTaste, OWNER_TASTE, placeIn, tasteOf, tasteWords } from '../src/core/taste.ts';

const sample = (name: string) => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));

test('a wish finds the cases that are near it, the liked ones first', () => {
  const ids = (place: string, wish: string) => nearestTaste(OWNER_TASTE, place, wish).map(t => t.id);
  assert.equal(ids('shower', 'teal herringbone with gold')[0], 'd21'); assert.equal(ids('tub', 'cream and bronze')[0], 'd07'); assert.ok(ids('', 'a green kitchen').slice(0, 2).includes('d10'));
  assert.deepEqual(ids('', 'zzz'), []); assert.match(tasteWords(OWNER_TASTE, '', 'zzz'), /Nothing before is near/);
  assert.equal(placeIn('Kitchen backsplash 9 ft'), 'kitchen'); assert.equal(placeIn('a wall'), '');
});

test('held back one by one, the kind of a design tells its grade better than the mean of all does', () => {
  const miss = (guess: (rest: typeof OWNER_TASTE, t: typeof OWNER_TASTE[number]) => number) => OWNER_TASTE.reduce((n, t) => n + Math.abs(guess(OWNER_TASTE.filter(o => o !== t), t) - t.grade!), 0) / OWNER_TASTE.length;
  const kind = miss((rest, t) => likelyGrade(rest, t.kind)!), flat = miss(rest => rest.reduce((n, o) => n + o.grade!, 0) / rest.length);
  assert.ok(OWNER_TASTE.length === 24 && kind < 1.1 && flat > 1.25, `${kind} ${flat}`); assert.equal(likelyGrade([], 'gradient'), null);
});

test('a job counts only when a client approved it, and says nothing of the client', () => {
  const job = sample('herringbone-shower'); assert.equal(tasteOf(job), null);
  const yes = tasteOf({ ...job, client: 'Ada Example', approvals: [{ role: 'client', by: 'Ada Example', on: '2026-12-27' }] as never })!;
  assert.equal(yes.place, 'shower'); assert.equal(yes.kind, 'one-tile'); assert.match(yes.look, /Petrolio/); assert.doesNotMatch(JSON.stringify(yes), /Ada/);
  assert.match(tasteWords([...OWNER_TASTE, yes], 'shower', 'petrol'), /1 job of this folder approved[\s\S]*approved by a client, shower: .*Petrolio/);
  assert.equal(kindOf(sample('cube-kitchen')), 'gradient'); assert.equal(kindOf(sample('tree-ring-tub')), 'figure');
});
