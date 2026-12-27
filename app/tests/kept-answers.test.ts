// A design that is taken away: what the customer said of it stays, its letter is never given again, and what was changed between two answered designs is passed on.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { addChoice, designs, removeChoice } from '../src/core/choices.ts';
import { readJob, writeJob, type Job } from '../src/core/job.ts';
import { mergeJobs } from '../src/core/merge.ts';
import { askWords, saidWords, withAnswer, withAsk, withSaid } from '../src/core/said.ts';
import { OWNER_TASTE, tastesOf, tasteWords } from '../src/core/taste.ts';

const sample = () => readJob(readFileSync(new URL('../samples/kitchen-backsplash.json', import.meta.url), 'utf8')), again = (j: Job) => readJob(writeJob(j)), on = '2026-12-27';
const three = () => addChoice(addChoice(sample(), 'Second'), 'Third');

test('the letter of a design that was taken away is not given to another one', () => {
  const less = again(removeChoice(three(), 'choice-3')), more = addChoice(less, 'Fourth');
  assert.deepEqual(designs(more).map(d => [d.letter, d.name]).slice(1), [['B', 'Second'], ['D', 'Fourth']]);
  const alone = again(removeChoice(less, 'choice-1')); assert.equal(alone.choices, undefined); assert.equal(alone.left!.id, 'choice-2');
  assert.deepEqual(designs(addChoice(alone, 'Fifth')).map(d => [d.letter, d.name]), [['B', 'Second'], ['D', 'Fifth']]); assert.equal(addChoice(alone, 'x').left, undefined);
  assert.equal(designs(addChoice(alone, 'From it', 'choice-2')).length, 2, 'the one that is left can be named as the source');
});

test('what was said stays when designs go, down to one and back', () => {
  let job = withSaid(withAnswer(three(), 'choice-2', 'love', on), 'choice-2', { about: ['color'], note: 'So calm' }); job = withAnswer(job, 'choice-3', 'no', on);
  const one = again(removeChoice(removeChoice(job, 'choice-3'), 'choice-1'));
  assert.match(saidWords(one)!, /design that is left:\n- LOVE IT: B\. Second \(choice-2\), about its color: “So calm”[\s\S]*gone since:\n- NOT FOR US: C\. Third \(choice-3\)/);
  assert.deepEqual(tastesOf(one).map(t => t.answer), ['love', 'no']); assert.equal(addChoice(one, 'New').choices![0].said!.note, 'So calm');
  const asked = again(removeChoice(removeChoice(withAsk(job, 'warmer', on), 'choice-3'), 'choice-1')); assert.match(askWords(asked)!, /SECOND ROUND[\s\S]*“warmer”/); assert.equal(designs(addChoice(asked, 'New')).at(-1)!.round, 2);
  assert.equal(saidWords(removeChoice(three(), 'choice-3')), null, 'a design nobody spoke of leaves nothing to tell');
});

test('two who take away different designs at the same time lose neither answer', () => {
  const base = again(withAnswer(withAnswer(addChoice(three(), 'Fourth'), 'choice-2', 'love', on), 'choice-3', 'no', on));
  const both = mergeJobs(base, removeChoice(base, 'choice-2'), removeChoice(base, 'choice-3'))!; assert.deepEqual(both.choices!.map(c => c.id), ['choice-1', 'choice-4']); assert.deepEqual(both.gone!.map(g => g.said!.answer).sort(), ['love', 'no']);
});

test('what was changed between two designs that were both answered is told, with no claim that it was the reason', () => {
  let job = withAnswer(three(), 'choice-2', 'maybe', on); job = withAsk(job, 'smaller', on); job = addChoice(job, 'Next', 'choice-2');
  assert.equal(tastesOf(withAnswer(job, 'choice-4', 'love', on)).at(-1)!.step, undefined, 'nothing one sees was changed');
  job = { ...job, materials: job.materials.map(m => m.id === (job.layers.find(l => l.type === 'field') as { material: string }).material ? { ...m, name: 'Sea green brick' } : m) }; job = again(withAnswer(job, 'choice-4', 'love', on));
  const told = tastesOf(job), step = told.at(-1)!.step!; assert.equal(step.was, 'maybe'); assert.match(step.changed, /walls from .* to Sea green brick/);
  assert.match(tasteWords([...OWNER_TASTE, ...told], 'kitchen', 'green'), /no proof that this was the reason\):\n- kitchen, maybe before, love after: walls from/);
  assert.doesNotMatch(tasteWords(OWNER_TASTE, 'kitchen', 'green'), /from one round to the next/);
});
