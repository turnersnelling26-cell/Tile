// What the tool my_kiln keeps and says about test tiles: how each color came out of the user's kiln, what that proves for a job, and blanks that a firing is too hot for. The rules are in src/core/fired.ts and blankHeat.ts.
import { z } from 'zod';
import { newId, type Job, type Print } from '../src/core/job.ts';
import { heatUnknown, tooHot, unknownHeatWords } from '../src/core/blankHeat.ts';
import { METHOD_IDS } from '../src/core/decorMethods.ts';
import { firedWords, NEAR_SAYS, stateWords, testPlan } from '../src/core/fired.ts';
import type { MyKiln } from '../src/core/myKiln.ts';
import { clayWords } from '../src/core/ownClay.ts';
import { together } from '../src/core/prints.ts';
import { cameOut, colorName, dayOfTest, firedAs, goodWords, readTest } from '../src/core/testTiles.ts';

/** The options of my_kiln about test tiles. */
export const kilnTestShape = {
  test: z.strictObject({
    id: z.string().optional().describe('Of a test that is kept, to change it; left out for a new one'), color: z.string().min(1).optional().describe('The name on the jar'), maker: z.string().optional(), number: z.string().optional(),
    meant: z.string().optional().describe('The color it was meant to be, as in the drawing: #1f7a3a. By this it is found again for a job'), method: z.enum(METHOD_IDS).optional().describe('How it was made, as in picture_on_tile'), cone: z.string().optional().describe('06 is cooler than 04, and 04 cooler than 1'), hold_minutes: z.number().min(0).nullable().optional(), clear_glaze: z.string().optional(),
    came_out: z.string().nullable().optional().describe('The fired color, #rrggbb, as the user picked or measured it; never guessed from words'), words: z.string().optional().describe('Such as “greener, crawled at the edge”'), good: z.boolean().nullable().optional().describe('Whether the user would use it so; null when they have not said'), date: z.string().optional().describe('2026-12-26'), note: z.string().optional(),
  }).optional().describe('How one color came out on a test tile, only as the user tells it. Kept for all jobs'),
  forget_test: z.string().optional().describe('Id of a test to take out, for all jobs'),
};
export type KilnTestAsk = { [K in keyof typeof kilnTestShape]?: z.infer<(typeof kilnTestShape)[K]> };

/** Keeps, changes or forgets a test. Fails in words, and then nothing is changed. */
export function keepTest(my: MyKiln, a: KilnTestAsk, today: string): { my: MyKiln; said: string[] } {
  let tests = my.tests; const said: string[] = [], find = (id: string) => { const t = tests.find(t => t.id === id); if (!t) throw new Error(`There is no test tile “${id}”. ${tests.length ? `There are: ${tests.map(t => t.id).join(', ')}.` : 'None is kept yet.'}`); return t; };
  if (a.forget_test) { const gone = find(a.forget_test); tests = tests.filter(t => t !== gone); said.push(`Forgotten: the test of ${colorName(gone)}.`); }
  if (a.test) {
    const q = a.test, was = q.id === undefined ? null : find(q.id); if (!was && !q.color) throw new Error('Give the “color”: its name on the jar.');
    const put = <T, U>(v: T | undefined, old: U): T | U => v === undefined ? old : v;
    const next = readTest({ id: was?.id ?? newId('test', tests.map(t => t.id)), name: put(q.color, was?.name), maker: put(q.maker, was?.maker), number: put(q.number, was?.number), meant: put(q.meant, was?.meant), method: put(q.method, was?.method), cone: put(q.cone, was?.cone), hold: put(q.hold_minutes, was?.hold ?? null), glaze: put(q.clear_glaze, was?.glaze), out: put(q.came_out, was?.out), words: put(q.words, was?.words), good: put(q.good, was?.good ?? null), date: put(q.date, was?.date ?? today), note: put(q.note, was?.note) }, 'The test');
    tests = was ? tests.map(t => t === was ? next : t) : [...tests, next]; said.push(`${was ? 'Changed' : 'Kept for all jobs'}: ${next.id}, ${colorName(next)}, ${firedAs(next)}: ${cameOut(next)}, ${goodWords(next)}.`);
    const open = [next.meant ? '' : 'the color it was meant to be (“meant”)', next.method ? '' : 'how it was made (“method”)', next.cone ? '' : 'the cone', next.good === null ? 'whether it is good' : '', next.out ? '' : 'the color that came out (“came_out”)'].filter(Boolean);
    if (open.length) said.push(`Not said yet: ${open.join(', ')}. ${next.method && next.cone && next.good !== null && next.meant ? 'Without it the job cannot be shown in the fired color.' : 'Until then it proves nothing for a job.'}`);
  }
  return { my: tests === my.tests ? my : { ...my, tests }, said };
}
/** All tests that are kept. */
export const testList = (my: MyKiln): string => my.tests.length ? [`Test tiles kept: ${my.tests.length}.`, ...my.tests.map(t => `- ${t.id}: ${dayOfTest(t)}, ${colorName(t)}${t.meant ? `, meant to be ${t.meant}` : ''}, ${t.method ?? 'way not noted'}, ${firedAs(t)}: ${cameOut(t)}, ${goodWords(t)}.${t.note ? ` ${t.note}` : ''}`)].join('\n') : 'No test tile is written down yet (“test”).';
/** What the tests prove for one print, and whether its blank stands the firing. */
export function testsSaid(job: Job, p: Print, my: MyKiln): string {
  const plan = testPlan(job, p, my), fresh = plan.states.filter(s => !s.test), nameOf = (s: { hex: string; name: string | null }) => `${s.hex}${s.name ? ` ${s.name}` : ''}`, unknown = p.firings?.length ? heatUnknown(job, p) : [], hot = [...new Map(together(job, p).flatMap(q => tooHot(job, q)).map(h => [h.text.slice(h.text.indexOf(':')), h])).values()];
  return [...hot.map(h => `  ${h.firm ? 'WRONG' : 'LOOK'}: ${h.text}`), ...unknown.length ? [`  ${unknownHeatWords(unknown)}`] : [], ...clayWords(job, p).map(t => `  ${t}`), `  Test tiles: ${plan.line}`, ...plan.warnings.map(w => `  WRONG: ${w}`), ...plan.states.filter(s => s.test).map(s => `  - ${nameOf(s)}: ${stateWords(job, p, s)}`), ...fresh.length ? [`  - ${stateWords(job, p, fresh[0]).slice(0, -1)}: ${fresh.map(nameOf).join(', ')}.`] : [], ...plan.states.length ? [`  ${NEAR_SAYS}`, `  look with “fired”: true: ${firedWords(job, my)}`] : []].join('\n');
}
