// The installer's sheets in Spanish: nothing lost, no number changed, and what the phrase book lacks is said.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { assemble, startBuild } from '../src/core/assembly.ts';
import { newPlan, TASK_WORDS, withTime, type Task } from '../src/core/days.ts';
import type { Point } from '../src/core/geometry.ts';
import { warmFloor } from '../src/core/heat.ts';
import { readJob, type Build, type Job, type Prep, type WorkPlan } from '../src/core/job.ts';
import { gridOf, pourOn, startPrep, withPrep, withReading } from '../src/core/prep.ts';
import { addReadySeat, addSeat, seatChoices } from '../src/core/seats.ts';
import { newField, newSurface, startedJob } from '../src/core/starter.ts';
import { startTearout } from '../src/core/tearout.ts';
import { inches, SQFT_MM2 } from '../src/core/units.ts';
import { WAITS } from '../src/core/waits.ts';
import { heatHtml, labelsHtml, packageHtml, prepHtml, tearoutHtml, wetHtml } from '../src/install/package.ts';
import { PHRASES } from '../src/install/phrases.ts';
import { PHRASES_GLASS } from '../src/install/phrasesGlass.ts';
import { speak, translator } from '../src/install/spanish.ts';
import { catalog } from '../server/catalog.ts';

const all = catalog(), DAY = 'December 25, 2026', sample = (name: string): Job => readJob(readFileSync(new URL(`../samples/${name}.json`, import.meta.url), 'utf8'));
const NUMBERS = /\d+(?:[.,/]\d+)*/g, numbers = (s: string) => (s.match(NUMBERS) ?? []).sort();
const said = (html: string) => html.replace(/<style>.*?<\/style>/gs, '').split(/<[^>]*>/).map(t => t.replace(/&nbsp;/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&').trim());

/** The Spanish page beside the English one, piece by piece. Returns what stayed in English. */
function compare(job: Job, html: string): string[] {
  const { html: es, left } = speak(html, job, 'es'), a = said(html), b = said(es.replace(/<p class="bad" data-spanish="">.*?<\/p>/s, ''));
  assert.equal(b.length, a.length, 'the same page'); assert.match(es, /<html lang="es">/);
  a.forEach((en, i) => assert.deepEqual(numbers(b[i]), numbers(en), `${en}\n${b[i]}`));
  // Whatever is a plain English word and not in a name, a source or the list of what is left, slipped through.
  const names = [...JSON.stringify(job).matchAll(/"((?:[^"\\]|\\.)*)"/g)].map(m => JSON.parse(`"${m[1]}"`) as string).flatMap(n => [n, n.split(', ')[0]]).filter(n => n.length > 7).sort((x, y) => y.length - x.length);
  b.forEach((t, i) => { if (t !== a[i] || !names.includes(t)) { const rest = [...left, ...names].reduce((r, n) => r.replaceAll(n, ' '), t.replace(/^Leído en: .*$|se leyeron en .*$|https?:\S+|^(?:Rigidez|Claros|Los pesos|Pesos).*$/g, '')), word = /\b(the|and|with|from|is|are|its|not|each|until|where|before|every|tile|wall|floor|screws|which)\b/i.exec(rest); assert.ok(!word, `“${word?.[0]}” in: ${t}\n${a[i]}`); } });
  return left;
}

test('the phrase book has every phrase once, with the same signs on both sides', () => {
  const lines = `${PHRASES}${PHRASES_GLASS}`.split('\n').filter(l => l.trim()), seen = new Set<string>();
  assert.ok(lines.length > 1200);
  for (const l of lines) {
    const sides = l.split(' → '); assert.equal(sides.length, 2, l);
    for (const c of '#@*~') assert.equal(sides[0].split(c).length, sides[1].split(c).length, `${c} in ${l}`);
    assert.ok(!seen.has(sides[0]), `twice: ${sides[0]}`); seen.add(sides[0]);
  }
});

test('the sample jobs come out whole in Spanish, with every number as it was', () => {
  for (const name of ['walk-in-shower', 'kitchen-backsplash', 'entryway', 'mural-wall']) { const job = sample(name); assert.deepEqual(compare(job, packageHtml(job, DAY)), [], name); assert.deepEqual(compare(job, labelsHtml(job)), [], name); }
});

test('a shower in every system, in inches and millimetres, with its work plan', () => {
  const shower = sample('hill-country-shower');
  for (const system of ['schluter', 'laticrete', 'custom', 'mapei'] as Build['system'][]) for (const units of ['in', 'mm'] as const) {
    const built = assemble({ ...shower, units, notes: '' }, all, { ...startBuild(shower), system }).job;
    const plan = (Object.keys(TASK_WORDS) as Task[]).reduce<WorkPlan>((p, t) => withTime(p, t, TASK_WORDS[t].by === 'area' ? 40 * SQFT_MM2 : 3), { ...newPlan(), start: '2027-01-07' }), job = { ...built, plan };
    assert.deepEqual(compare(job, packageHtml(job, DAY)), [], `${system} ${units}`); assert.deepEqual(compare(job, wetHtml(job, DAY)), [], system);
  }
});

test('a corner seat, a footrest and every maker’s ready-made seat', () => {
  const start: Job = { ...sample('marble-bathroom'), notes: '' }, wall = start.surfaces.find(s => s.name === 'Shower back wall')!.id, end = (['left', 'right'] as const).find(e => { try { return addSeat(start, wall, e, 'seat', { leg: inches(16) }); } catch { return false; } }) ?? 'left', hang = { thick: inches(3) };
  const jobs = [addSeat(start, wall, end, 'seat', hang).job, addSeat(start, wall, end, 'footrest').job, ...seatChoices(all).flatMap(x => { try { return [addReadySeat(start, all, wall, end, x).job]; } catch { return []; } })];
  assert.ok(jobs.length > 3);
  for (const j of jobs) { const job = assemble(j, all, startBuild(j)).job; assert.deepEqual(compare(job, packageHtml(job, DAY)), []); }
});

test('floor warming, a floor to level and an old room to take out', () => {
  const start = startedJob('t', 'T', 'in'), s = { ...newSurface('s', 'Bath floor', 'floor', 1000, 1000), outline: ([[0, 0], [60, 0], [60, 96], [0, 96]] as Point[]).map(([x, y]): Point => [inches(x), inches(y)]) }, floor: Job = { ...start, surfaces: [s], layers: [newField('f', 'Field tile', 's')] };
  for (const system of ['schluter', 'laticrete'] as const) { const job = assemble(warmFloor(floor, all, 's', { maker: system } as any), all, { ...startBuild(floor), system }).job; assert.deepEqual(compare(job, heatHtml(job, DAY)), [], system); assert.deepEqual(compare(job, packageHtml(job, DAY)), [], system); }
  let p: Prep = { ...startPrep(floor, s), step: inches(24) }; const g = gridOf(s, p); g.ys.forEach((y, r) => g.xs.forEach((x, c) => { if (g.there[r][c]) p = withReading(p, [x, y], x / 60); }));
  const poured = pourOn(withPrep(floor, p), all, 's'); assert.deepEqual(compare(poured, prepHtml(poured, DAY)), []);
  const old = { ...floor, tearout: startTearout(floor) }; assert.deepEqual(compare(old, tearoutHtml(old, DAY)), []);
});

test('waiting times read from the sheets are in the book', () => {
  const put = translator(startedJob('t', 'T', 'in'));
  for (const w of Object.values(WAITS)) for (const v of Object.values(w)) if (Array.isArray(v)) put(String(v[1]));
  assert.deepEqual([...put.left], []);
});

test('what is not in the book stays in English, is counted on the paper and never half hidden', () => {
  const job = sample('kitchen-backsplash'), html = packageHtml(job, DAY).replace('</h1>', '</h1><p>Paint the ceiling twice. Seen from the front.</p>'), { html: es, left } = speak(html, job, 'es');
  assert.deepEqual(left, ['Paint the ceiling twice']); assert.match(es, /<p>Paint the ceiling twice\. Visto de frente\.<\/p>/); assert.match(es, /Una frase sigue en inglés/); assert.match(es, /todavía no la ha revisado un azulejero/);
  assert.deepEqual(speak(html, job, 'en'), { html, left: [] });
});

test('side by side keeps the English whole, and says a size once', () => {
  const job = sample('walk-in-shower'), html = packageHtml(job, DAY), both = speak(html, job, 'both').html;
  for (const t of ['Measure the surface and fill in the sizes on this sheet.', 'Unproven until checked on site: measure every surface before cutting, and cut one test tile of each kind.']) { assert.ok(html.includes(t)); assert.ok(both.replace(/<[^>]*>/g, '').includes(t)); }
  assert.match(both, /Por resolver antes de empezar <span class="en" lang="en">To settle before work starts<\/span>/); assert.doesNotMatch(both, /<span class="en" lang="en">[\d ./]+ in<\/span>/);
  assert.ok(!/<svg[^>]*>(?:(?!<\/svg>).)*class="en"/s.test(both), 'a drawing has one language');
});

test('names, dates and sizes', () => {
  const job = { ...startedJob('t', 'T', 'in'), client: 'Ann Floor' }, put = translator(job);
  assert.equal(put('For Ann Floor. '), 'Para Ann Floor. '); assert.equal(put('Thursday, January 7'), 'jueves 7 de enero'); assert.equal(put('Job package, December 25, 2026.'), 'Paquete de la obra, 25 de diciembre de 2026.');
  assert.equal(put('Shower niche, back'), 'Nicho de la ducha, fondo'); assert.equal(put('≈ 3 1/2 in'), '≈ 3 1/2 pulg'); assert.equal(put('27.50 sq ft'), '27.50 pies²'); assert.equal(put('strips M1 to M4, 3 cuts').includes('M1'), true);
});
