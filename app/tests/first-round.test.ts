// Six designs for the first round (core/firstRound.ts, server/roundTool.ts): real tile that may lie there, six kinds and colors, picks named, the same answer to the same wish, and never over work that is there.
import { isGray } from '../src/core/grouts.ts';
import { askedMetal } from '../src/core/roomIdea.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { designs } from '../src/core/choices.ts';
import { colorWord, draftLines, firstRound, hueOf, huesIn, KINDS, type Draft } from '../src/core/firstRound.ts';
import { readJob, writeJob, type FieldLayer, type Job } from '../src/core/job.ts';
import { readPick } from '../src/core/picks.ts';
import { joinCatalog } from '../src/core/products.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { buildSpace, newShape } from '../src/core/spaces.ts';
import { startedJob } from '../src/core/starter.ts';
import { colorGap, lab } from '../src/core/wear.ts';
import { takeRound } from '../server/roundTool.ts';

const dir = new URL('../src/catalog/', import.meta.url), c = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const space = (kind: 'tub' | 'backsplash' | 'shower' | 'room', words = '', picks: string[] = []): Job => { const job = startedJob('trial', 'Trial', 'in'), { surfaces } = kind === 'shower' ? buildShower(newShower('in', 2)) : buildSpace({ name: 'Trial', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: newShape(kind, 'in') }); return { ...job, surfaces, wishes: { words, likes: [], picks: picks.map((p, i) => ({ id: `pick-${i + 1}`, ...readPick(c, p) })) } }; };
const step = (d: Draft) => d.kind === 'as-sold' ? 0 : KINDS[d.kind].step, lead = (d: Draft) => d.places[0].tile[0], ids = (list: Draft[]) => list.map(d => `${d.kind} ${lead(d).sku}`);

/** What has to hold for every round. */
function sound(drafts: Draft[], count = 6): void {
  assert.equal(drafts.length, count); assert.equal(new Set(drafts.map(d => d.name)).size, count, 'names differ'); assert.ok(new Set(drafts.map(d => d.kind)).size >= Math.min(5, count), drafts.map(d => d.kind).join());
  assert.deepEqual(drafts.map(step), drafts.map(step).toSorted((a, b) => a - b), 'from quiet to bold');
  for (const d of drafts) {
    const j = readJob(writeJob(d.job)); // it can be saved
    for (const s of j.surfaces) {
      const l = j.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === s.id); assert.ok(l, `${d.name}: ${s.id} is bare`);
      const m = j.materials.find(m => m.id === l.material)!; assert.ok(m.product && m.sku, `${m.name} is no product with an item number`);
      if (s.wet) assert.notEqual(m.wetAreas, 'no', `${m.name} on ${s.id}`); if (s.type === 'floor') { assert.equal(m.floors, 'yes'); assert.notEqual(m.finish, 'gloss'); }
      assert.ok(j.materials.find(g => g.id === l.grout)?.product, 'a grout one can buy');
    }
    assert.match(draftLines(d).join('\n'), /item \S+[^]*Metal: \w+/); assert.ok(d.why.length > 30);
  }
}

test('words are read for the colors they ask for and those they refuse', () => {
  assert.deepEqual(huesIn('calm, spa like, greens'), { want: ['green'], no: [], calm: true, light: false });
  assert.deepEqual(huesIn('No gray, please. Dark blue with brass fixtures').want, ['blue']); assert.deepEqual(huesIn('no gray, dark blue').no, ['gray']);
  assert.ok(huesIn('fresh, not too dark').light); assert.equal(hueOf('#2f4f40'), 'green'); assert.equal(hueOf('#b36541'), 'clay'); assert.equal(colorWord('#13415c'), 'deep blue'); assert.equal(colorWord('#f4efea'), 'warm white');
});

test('a tub with one pick: about half of the six use it, all is tiled, and the same wish gives the same six', () => {
  const job = space('tub', 'fresh, not too dark', ['Marazzi zellige neo petrolio 3x12']); assert.equal(job.wishes!.picks[0].state, 'sure');
  const { drafts, notes } = firstRound(job, c); sound(drafts); assert.deepEqual(notes, []);
  const own = drafts.filter(d => d.picked); assert.equal(own.length, 3); assert.ok(own.every(d => /ZL05/.test(lead(d).sku!) && /PICKED BY THE CUSTOMER/.test(draftLines(d).join()))); assert.ok(drafts.filter(d => !d.picked).every(d => !/PICKED/.test(draftLines(d).join())));
  assert.deepEqual(ids(firstRound(job, c).drafts), ids(drafts));
  // A gradient goes up to a pale color, each step lighter, and none leaps.
  const g = drafts.find(d => /gradient|rising/.test(d.kind))!, tones = g.places[0].tile.map(m => m.color), light = tones.map(t => lab(t)[0]); assert.ok(tones.length >= 4); assert.deepEqual(light, light.toSorted((a, b) => a - b)); assert.ok(tones.slice(1).every((t, i) => colorGap(t, tones[i]) < 40)); assert.ok(g.job.composed?.length);
});

test('a backsplash: other seeds and “not” bring others, and nothing that was refused', () => {
  const job = space('backsplash', 'warm, handmade, no blue'), a = firstRound(job, c).drafts; sound(a); assert.ok(a.every(d => hueOf(lead(d).color) !== 'blue'));
  assert.notDeepEqual(ids(firstRound(job, c, { seed: 2 }).drafts), ids(a));
  const b = firstRound(job, c, { not: ['herringbone', lead(a[0]).sku!], count: 5 }).drafts; sound(b, 5); assert.ok(!b.some(d => d.kind === 'herringbone' || lead(d).sku === lead(a[0]).sku));
  // Stars and crosses are one color, and both are named.
  const star = firstRound(job, c, { not: ['scale', 'picket'] }).drafts.find(d => d.kind === 'star')!; assert.equal(star.places[0].tile.length, 2); assert.equal(star.places[0].tile[0].color, star.places[0].tile[1].color);
});

test('the tool keeps them as choices, and never writes over work', () => {
  const job = space('backsplash', 'green'), { job: next, more } = takeRound(job, c, { count: 2 }); assert.deepEqual(designs(next).map(d => d.name), more.drafts.map(d => d.name)); assert.equal(next.openChoice, more.ids[0]); assert.ok(designs(readJob(writeJob(next))).every(d => d.job.layers.length));
  assert.throws(() => takeRound(next, c, {}), /has work in it already \(2 designs\)[^]*beside/);
  const more2 = takeRound(next, c, { beside: true, count: 1 }).job; assert.equal(designs(more2).length, 3); assert.deepEqual(designs(more2).slice(0, 2).map(d => d.name), more.drafts.map(d => d.name));
  assert.throws(() => takeRound(space('room'), c, {}), /suggest_designs|lay_tile/); assert.throws(() => takeRound(startedJob('empty', 'Empty', 'in'), c, {}), /start_session/);
});

test('a shower: floor, curb and walls go together, in the green that was asked for', () => {
  const job = space('shower', 'calm, spa like, greens'), { drafts } = firstRound(job, c, { count: 6 }); sound(drafts); assert.ok(drafts.filter(d => ['green', 'teal'].includes(hueOf(lead(d).color))).length >= 3, ids(drafts).join());
  assert.ok(drafts.every(d => d.places.some(p => p.where === 'Shower floor')));
});

test('a metal and “no gray” said by the customer hold for all six, grout included', () => {
  const plain = space('tub', 'deep green and warm white'), job = { ...plain, wishes: { ...plain.wishes!, likes: ['no gray', 'brass'] } }, { drafts } = firstRound(job, c, { count: 6 }); sound(drafts);
  assert.deepEqual([...new Set(drafts.map(d => d.metal.family))], ['brass']); const grays = drafts.flatMap(d => { const m = d.job.materials.find(m => m.name === d.places[0].grout)!; return isGray({ name: m.name, color: m.color } as Parameters<typeof isGray>[0]) ? [`${d.name}: ${m.name}`] : []; }); assert.deepEqual(grays, []);
  const one = space('tub', 'deep green and warm white', ['Riad zellige emerald green 4x4']), six = firstRound(one, c, { count: 6 }).drafts; sound(six); assert.ok(six.some(d => d.places[0].picked)); assert.equal(new Set(six.map(d => `${d.places[0].tile[0].id}/${d.places[0].how}`)).size, 6, 'the same tile in the same pattern comes once');
  assert.equal(askedMetal({ wishes: { ...plain.wishes!, words: 'black tile, no brass please', likes: [] } }), null); assert.equal(askedMetal({ wishes: { ...plain.wishes!, words: 'white tile with black fixtures', likes: [] } }), 'black');
});
