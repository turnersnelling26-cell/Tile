// What people said of designs before (core/taste.ts): the right cases are found for a wish, no client is named, and the grades that are kept do tell something about one held back.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addChoice, changeChoice, settleOn } from '../src/core/choices.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { withAnswer, withSaid } from '../src/core/said.ts';
import { ALL_LEARNING, FIRST_ROUND, kindOf, likelyGrade, mayTell, nearestTaste, OWNER_TASTE, placeIn, QUICK_ROUND, readLearning, SECOND_ROUND, tastesOf, tasteWords, writeLearning } from '../src/core/taste.ts';

const sample = (name: string) => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));

test('a wish finds the cases that are near it, the liked ones first', () => {
  const ids = (place: string, wish: string) => nearestTaste(OWNER_TASTE, place, wish).map(t => t.id);
  assert.deepEqual(ids('shower', 'teal herringbone with gold').filter(id => ['r08', 'd21'].includes(id)), ['r08', 'd21']); assert.equal(ids('tub', 'cream and bronze')[0], 'd07'); assert.ok(ids('', 'a green kitchen').slice(0, 2).includes('d10'));
  assert.deepEqual(ids('', 'zzz'), []); assert.match(tasteWords(OWNER_TASTE, '', 'zzz'), /Nothing before is near/);
  assert.equal(placeIn('Kitchen backsplash 9 ft'), 'kitchen'); assert.equal(placeIn('a wall'), '');
});

test('held back one by one, the kind of a design tells its grade better than the mean of all does', () => {
  const miss = (guess: (rest: typeof FIRST_ROUND, t: typeof FIRST_ROUND[number]) => number) => FIRST_ROUND.reduce((n, t) => n + Math.abs(guess(FIRST_ROUND.filter(o => o !== t), t) - t.grade!), 0) / FIRST_ROUND.length;
  const kind = miss((rest, t) => likelyGrade(rest, t.kind)!), flat = miss(rest => rest.reduce((n, o) => n + o.grade!, 0) / rest.length);
  assert.ok(FIRST_ROUND.length === 24 && kind < 1.1 && flat > 1.25, `${kind} ${flat}`); assert.equal(likelyGrade([], 'gradient'), null);
});

test('the first round alone comes nearer to grades it never saw than the plain mean does, and still guesses them too low', () => {
  const mean = FIRST_ROUND.reduce((n, t) => n + t.grade!, 0) / FIRST_ROUND.length, miss = (guess: (t: typeof FIRST_ROUND[number]) => number) => SECOND_ROUND.reduce((n, t) => n + Math.abs(guess(t) - t.grade!), 0) / SECOND_ROUND.length;
  const kind = miss(t => likelyGrade(FIRST_ROUND, t.kind)!), flat = miss(() => mean); assert.ok(SECOND_ROUND.length === 16 && kind < flat - 0.7 && kind > 1.5, `${kind} ${flat}`);
});

test('the thirty quick designs stand as the owner graded them, and are told as a start and not as a finished design', () => {
  const mean = (l: typeof QUICK_ROUND) => l.reduce((n, t) => n + t.grade!, 0) / l.length, at = (place: string) => mean(QUICK_ROUND.filter(t => t.place === place)).toFixed(1);
  assert.equal(QUICK_ROUND.length, 30); assert.equal(mean(QUICK_ROUND).toFixed(1), '6.5'); assert.deepEqual(['tub', 'shower', 'kitchen', 'entry'].map(at), ['7.2', '6.9', '5.8', '5.8']);
  assert.ok(QUICK_ROUND.filter(t => /\bribs\b|ribbed/.test(t.look)).every(t => t.grade === 6)); assert.equal(new Set(OWNER_TASTE.map(t => t.id)).size, 70);
  assert.match(tasteWords(OWNER_TASTE, 'shower', 'blue'), /70 designs graded[\s\S]*Thirty more were quick first designs.*mean 6\.5/);
});

test('a job counts only when a client approved it, and says nothing of the client', () => {
  const job = sample('herringbone-shower'); assert.deepEqual(tastesOf(job), []);
  const [yes, ...rest] = tastesOf({ ...job, client: 'Ada Example', approvals: [{ role: 'client', by: 'Ada Example', on: '2026-12-27' }] as never }); assert.equal(rest.length, 0);
  assert.equal(yes.answer, 'approved'); assert.equal(yes.place, 'shower'); assert.equal(yes.kind, 'one-tile'); assert.match(yes.look, /Petrolio/); assert.doesNotMatch(JSON.stringify(yes), /Ada/);
  assert.match(tasteWords([...OWNER_TASTE, yes], 'shower', 'petrol'), /1 design answered by 1 customer of this folder[\s\S]*Customers: the tile itself.*: 1 approved[\s\S]*approved by a client, shower: .*Petrolio/);
  assert.equal(kindOf(sample('cube-kitchen')), 'gradient'); assert.equal(kindOf(sample('tree-ring-tub')), 'figure');
});

test('each answer to a round counts, a design nobody spoke of does not, and a phone number stays out', () => {
  let job = sample('kitchen-backsplash'); for (const name of ['Two', 'Three', 'Four']) job = addChoice(job, name);
  const [one, two, three, four] = job.choices!.map(c => c.id); job = withSaid(withAnswer(job, two, 'love', '2026-12-27'), two, { about: ['color'], note: 'Like my aunt’s, call 555-201-7788' }); job = withAnswer(job, three, 'no', '2026-12-27');
  const said = tastesOf(job); assert.deepEqual(said.map(t => [t.id, t.answer]), [[`${job.id}/${two}`, 'love'], [`${job.id}/${three}`, 'no']]); assert.match(said[0].note, /^about its color: Like my aunt’s, call \[contact left out\]$/);
  assert.match(tasteWords([...OWNER_TASTE, ...said], 'kitchen', 'white brick'), /2 designs answered by 1 customer of this folder[\s\S]*1 loved, 1 refused[\s\S]*loved by a client, kitchen/);
  // The one that is approved in the end stands once, as approved; the others keep their answers.
  const done = { ...settleOn(changeChoice(job, four, { name: 'Last' }), four), approvals: [{ role: 'client', by: 'x', on: '2026-12-27' }] as never }; assert.deepEqual(tastesOf(done).map(t => t.answer), ['love', 'no', 'approved']); assert.ok(one);
  assert.equal(mayTell(writeJob(job)), true); assert.equal(mayTell(writeJob(sample('kitchen-backsplash'))), false);
});

test('what is learned from is kept as chosen, and a broken file is said', () => {
  assert.deepEqual(readLearning(writeLearning({ on: false, forgotten: ['a', 'a', 'b'] })), { on: false, forgotten: ['a', 'b'] }); assert.deepEqual(readLearning(writeLearning(ALL_LEARNING)), ALL_LEARNING);
  assert.throws(() => readLearning('{}'), /does not say/); assert.throws(() => readLearning('x'), /not valid JSON/);
});
