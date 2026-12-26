// Painted and printed tile: every method has its pages, and every refusal and warning says why. Each verdict stands here by itself, so that none can change unseen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { judge, METHOD_IDS, METHODS, READ_ON, reasons, suits, type MethodId, type Place, type Verdict } from '../src/core/decorMethods.ts';

const at = (p: Partial<Place> = {}): Place => ({ floor: false, wet: false, outdoors: false, heat: false, ...p });
const PLACES = { dry: at(), wet: at({ wet: true }), floor: at({ floor: true }), wetFloor: at({ floor: true, wet: true }), outdoors: at({ outdoors: true }), heat: at({ heat: true }), pool: at({ pool: true, wet: true }) };
/** What each method is told for each place, and a word of the reason. */
const EXPECTED: Record<MethodId, Record<keyof typeof PLACES, [Verdict['ok'], RegExp]>> = {
  'glaze-paint': { dry: ['yes', /fired glaze/], wet: ['yes', /shower walls/], floor: ['care', /made for floors/], wetFloor: ['care', /0\.42/], outdoors: ['care', /frost/], heat: ['yes', /fireplaces/], pool: ['care', /never freezes/] },
  overglaze: { dry: ['yes', /scrubbing/], wet: ['care', /scrubbing/], floor: ['no', /our own caution/], wetFloor: ['no', /our own caution/], outdoors: ['unknown', /No page/], heat: ['care', /grease/], pool: ['unknown', /No page/] },
  'raised-line': { dry: ['yes', /lines/], wet: ['care', /frit/], floor: ['care', /made for floors/], wetFloor: ['care', /0\.42/], outdoors: ['care', /frost/], heat: ['yes', /fireplaces/], pool: ['unknown', /No page/] },
  screen: { dry: ['yes', /clear glaze/], wet: ['yes', /shower walls/], floor: ['care', /made for floors/], wetFloor: ['care', /0\.42/], outdoors: ['care', /frost/], heat: ['yes', /fireplaces/], pool: ['care', /never freezes/] },
  decal: { dry: ['yes', /fired onto/], wet: ['care', /on top/], floor: ['no', /our own caution/], wetFloor: ['no', /our own caution/], outdoors: ['unknown', /No page/], heat: ['care', /grease/], pool: ['unknown', /No page/] },
  'ceramic-ink': { dry: ['yes', /into the glaze/], wet: ['yes', /showers/], floor: ['care', /sells for floors/], wetFloor: ['care', /0\.42/], outdoors: ['care', /made for outdoors/], heat: ['yes', /temperature/], pool: ['care', /makes for pools/] },
  sublimation: { dry: ['yes', /matte/], wet: ['care', /matte/], floor: ['no', /wall tile/], wetFloor: ['no', /kept dry/], outdoors: ['no', /direct sun/], heat: ['care', /200 degrees/], pool: ['unknown', /No page/] },
  uv: { dry: ['yes', /primer/], wet: ['no', /rain/], floor: ['no', /our own caution/], wetFloor: ['no', /rain/], outdoors: ['no', /weather/], heat: ['unknown', /No page/], pool: ['no', /rain/] },
  'cold-paint': { dry: ['yes', /not scrubbed/], wet: ['care', /two coats/], floor: ['no', /not suitable for floor/], wetFloor: ['no', /kept dry/], outdoors: ['no', /indoors/], heat: ['unknown', /No page/], pool: ['no', /not stand/] },
};

for (const id of METHOD_IDS) test(`${METHODS[id].name}: where it may go`, () => {
  for (const [name, place] of Object.entries(PLACES)) {
    const all = reasons(id, place), v = judge(id, place), [ok, why] = EXPECTED[id][name as keyof typeof PLACES];
    assert.equal(v.ok, ok, `${id} ${name}`); assert.ok(all.some(r => r.ok === ok && why.test(r.why)), `${id} ${name}: ${all.map(r => r.why).join(' | ')}`); assert.equal(v, all[0]);
    for (const r of all) {
      // A source has to be a page the method lists. Without one it may only be our own caution, or not known.
      if (r.source) assert.ok(METHODS[id].sources.some(s => s.url === r.source), `${id} ${name}: ${r.source}`);
      else assert.ok(r.ok === 'unknown' ? /No page we read/.test(r.why) : /our own caution/.test(r.why), `${id} ${name}: ${r.why}`);
      assert.ok(r.why.split(/[.!?](?:\s|$)/).filter(Boolean).length <= 3 && r.why.length < 200, r.why);
    }
  }
});

test('Every method has its facts, and every fact its page', () => {
  const doc = readFileSync(new URL('../../docs/DECORATED.md', import.meta.url), 'utf8');
  assert.deepEqual(Object.keys(METHODS), [...METHOD_IDS]);
  for (const id of METHOD_IDS) {
    const m = METHODS[id], urls = m.sources.map(s => s.url), listed = (u: string | null) => assert.ok(u === null || urls.includes(u), `${id}: ${u}`);
    assert.equal(m.id, id); assert.ok(m.blank && m.short && m.sources.length); assert.equal(new Set(urls).size, urls.length);
    for (const s of m.sources) { assert.match(s.url, /^https:\/\//); assert.equal(s.read, READ_ON); assert.ok(doc.includes(s.url), `docs/DECORATED.md lacks ${s.url}`); }
    for (const f of m.firing) { assert.ok(f.source && f.words); listed(f.source); assert.ok(!f.cone || f.celsius, `${id}: ${f.cone} is not on the chart`); if (f.celsius) assert.ok(f.celsius[0] >= 586 && f.celsius[0] <= f.celsius[1] && f.celsius[1] <= 1285); }
    for (const l of m.limits) { listed(l.source); if (!l.source) assert.match(l.says, /unknown|[Nn]o page|our own caution/, `${id}: ${l.says}`); }
    if (m.finestLine) listed(m.finestLine.source);
    assert.deepEqual((['wear', 'water', 'heat', 'sun', 'cleaners', 'food', 'slip'] as const).filter(a => !m.limits.some(l => l.about === a)), [], id);
    assert.equal(m.ownKiln, ['glaze-paint', 'overglaze', 'raised-line', 'screen', 'decal'].includes(id)); if (m.ownKiln) assert.ok(m.firing.length);
  }
});

test('The worst of what applies wins', () => {
  assert.equal(judge('sublimation', at({ wet: true, outdoors: true })).ok, 'no'); // care in the shower, ruled out in the sun
  assert.equal(judge('overglaze', at({ wet: true, outdoors: true })).ok, 'unknown'); assert.equal(judge('glaze-paint', at({ wet: true, heat: true })).ok, 'yes');
  assert.match(judge('glaze-paint', at({ floor: true, outdoors: true })).why, /0\.42/); assert.ok(reasons('glaze-paint', at({ floor: true, outdoors: true })).some(r => /frost/.test(r.why)));
  assert.equal(judge('cold-paint', at({ pool: true })).ok, 'no');
});

test('Methods for a place: those that suit first, and the own kiln first among equals', () => {
  const list = suits(PLACES.heat), order = ['yes', 'care', 'unknown', 'no'];
  assert.equal(list.length, METHOD_IDS.length); assert.deepEqual(list.map(l => l.method.id), ['glaze-paint', 'raised-line', 'screen', 'ceramic-ink', 'overglaze', 'decal', 'sublimation', 'uv', 'cold-paint']);
  for (const place of Object.values(PLACES)) suits(place).reduce((a, b) => { const [x, y] = [a, b].map(l => order.indexOf(l.verdict.ok)); assert.ok(x < y || x === y && +a.method.ownKiln >= +b.method.ownKiln); return b; });
});
