// What fresh AIs ran into when they led whole design sessions on 2026-12-27: a “best” start with more narrow cuts than before, rows that part at the niche, a seat that loses its tile, letters that move,
// names that promise tile that is gone, and answers that do not say why or say too much.
import test from 'node:test';
import assert from 'node:assert/strict';
import { designs, letters } from '../src/core/choices.ts';
import { courseProblems } from '../src/core/courses.ts';
import { narrowOn } from '../src/core/fitted.ts';
import { readJob, writeJob, type FieldLayer } from '../src/core/job.ts';
import { patternLevelProblems } from '../src/core/repeats.ts';
import { startedJob } from '../src/core/starter.ts';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const kept = new Map<string, { text: string; rev: string }>(); let saves = 0; const pictured: string[][] = [], badges: (string | undefined)[][] = [];
const client = { read: async (id: string) => kept.get(id)!, write: async (id: string, text: string) => { const rev = String(++saves); kept.set(id, { text, rev }); return { rev }; }, shared: async () => ({ text: null, rev: '' }), list: async () => [], versions: async () => [], setPicture: async () => {} } as unknown as Client;
const eyes = { look: async () => ({ jpeg: Buffer.from(''), failed: [] }), sheet: async (cells: { title: string; letter?: string }[]) => { pictured.push(cells.map(c => c.title)); badges.push(cells.map(c => c.letter)); return Buffer.from(''); } } as unknown as Eyes;
const tools = makeTools({ client, eyes, open: () => {} }), job = () => readJob(kept.get('j')!.text);
const call = async (name: string, args: Record<string, unknown> = {}): Promise<string> => { const t = tools.find(t => t.name === name)!; return (await t.run(t.input.parse({ job: 'j', ...args }))).text; };
const walls = ['tub-surround-left-wall', 'tub-surround-back-wall', 'tub-surround-right-wall'], back = walls[1], tile = (w: string) => `${w}-tile`, niche = () => job().surfaces.map(s => s.id).filter(id => /niche/.test(id));
const scales = { product: 'daltile-miramo-glossy-fan-undulated-mosaic-3', item: 'MR49 3' }, slim = { product: 'marazzi-zellige-neo-handcrafted-glossy', item: 'ZL01 3 x 12 Handcrafted' };
const narrow = () => narrowOn(job(), job().surfaces.map(s => s.id)), apart = () => job().surfaces.flatMap(s => [...courseProblems(job(), s), ...patternLevelProblems(job(), s)]), starts = () => job().layers.map(l => (l as FieldLayer).origin);
const begin = async () => { kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'tub', width: '60 in', depth: '32 in' } }); }, withNiche = () => call('put_in_wall', { surface: back, add: 'niche', centered: true, up: '40 in', width: '14 in', height: '14 in' });

test('“best” and “fewest” never leave more narrow pieces than there were on all that moves, and say the true numbers', async () => {
  for (const [what, more] of [['white-gloss-3x6', {}], [slim, { pattern: 'herringbone', turned: 45 }], [scales, {}]] as const) for (const round_corners of what === scales ? [true] : [false, true]) {
    await begin(); await withNiche(); await call('lay_tile', { surfaces: [...walls, ...niche()], tile: what, ...more });
    for (const ask of [{ center_on: 'best' }, { fewest: true }]) {
      const before = narrow(), at = starts(), said = await call('move_tile', { layer: tile(back), ...ask, round_corners }), now = narrow(); assert.ok(now <= before, `${JSON.stringify(ask)} ${before} -> ${now}`);
      if (/^Kept as it was/.test(said)) assert.deepEqual(starts(), at); const told = /Narrow pieces on all that moved .*: (\d+) before, (\d+|none) now/.exec(said); if (told) assert.equal(before - now, Number(told[1]) - (Number(told[2]) || 0));
      // Where the walls round it are not asked for, the answer says that they no longer meet and how they would.
      if (apart().length) { assert.ok(!round_corners); assert.match(said, /no longer meets? th.*“round_corners”: true/); }
    }
  }
});

test('“best” says what it would have cost when it keeps the old start', async () => {
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); const at = starts();
  assert.match(await call('move_tile', { layer: tile(walls[0]), center_on: 'best' }), /^Kept as it was\. The best start that keeps both sides alike would leave \d+ narrow pieces in place of 0 on Tub surround left wall\. To have it on the middle all the same: “center_on”: "middle"\./); assert.deepEqual(starts(), at);
  assert.match(await call('move_tile', { layer: tile(walls[0]), fewest: true }), /^Kept as it was: nothing narrow is there\./);
});

test('the largest cuts everywhere, asked for twice, are the same as once, and rows run through the niche', async () => {
  for (const more of [{ tile: slim, pattern: 'herringbone', turned: 45 }, { tile: 'white-gloss-3x6' }]) {
    await begin(); await withNiche(); await call('lay_tile', { surfaces: [...walls, ...niche()], ...more }); await call('move_tile', { layer: tile(back), largest: 'everywhere' }); assert.deepEqual(apart(), []); const at = starts(), n = narrow();
    await call('move_tile', { layer: tile(back), largest: 'everywhere' }); assert.deepEqual(starts(), at); assert.deepEqual(apart(), []); assert.equal(narrow(), n);
  }
});

test('a seat that is changed keeps its own tile, face by face', async () => {
  kept.set('j', { text: writeJob(startedJob('j', 'J', 'in')), rev: '0' }); await call('add_space', { space: { kind: 'shower', width: '60 in', depth: '36 in' } }); await call('lay_tile', { surfaces: ['shower-back-wall', 'shower-left-wall', 'shower-right-wall'], tile: 'white-gloss-3x6' });
  await call('seat_or_shelf', { add: 'seat', surface: 'shower-back-wall', corner: 'right', side: '18 in', up: '18 in', thickness: '4 in' }); const [top, front, under] = ['top', 'front', 'underside'].map(x => `shower-corner-seat-${x}`), of = (s: string) => job().layers.filter(l => l.surface === s).map(l => (l as FieldLayer).material);
  await call('lay_tile', { surfaces: [top], tile: 'white-hex-2' }); await call('lay_tile', { surfaces: [front], tile: 'sage-gloss-2x8' });
  for (const change of [{ side: '20 in' }, { thickness: '5 in' }, { product: 'wedi-bench', item: 'US3000001' }, { product: 'built' }]) { assert.match(await call('seat_or_shelf', { change: top, ...change }), /It keeps the tile it had/); assert.deepEqual([top, front, under].map(of), [['white-hex-2'], ['sage-gloss-2x8'], ['white-gloss-3x6']], JSON.stringify(change)); }
});

test('a design keeps its letter in the list, in the picture and in every answer, and a letter does for an id', async () => {
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); await call('choices', { change: undefined, add: { name: 'Two' } }); await call('choices', { add: { name: 'Three' } }); await call('choices', { add: { name: 'Four' } });
  const now = () => designs(job()).map(d => `${d.letter} ${d.name}`), said = await call('choices', { remove: 'B', picture: '3d', of: ['D', 'C'] }); assert.deepEqual(now(), ['A White gloss 3 x 6', 'C Three', 'D Four']);
  assert.match(said, /In the picture, from left to right and down: D\. “Four”, C\. “Three”\./); assert.deepEqual(pictured.at(-1), ['Four', 'Three']); assert.deepEqual(badges.at(-1), ['D', 'C'], 'the badge in the picture is the letter of the design'); assert.match(said, /^C\. “Three” \(id choice-3\)/m);
  await call('choices', { open: 'c' }); assert.equal(job().openChoice, 'choice-3'); await call('choices', { add: { name: 'Five' } }); assert.equal(now().at(-1), 'E Five'); assert.deepEqual([...letters([{ id: 'choice-1' }, { id: 'choice-7-2' }, { id: 'choice-27' }]).values()], ['A', 'G2', 'AA']);
});

test('choices tells the design that changed in full and the others in a line, and all in full when asked', async () => {
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); const full = (t: string) => t.match(/^ {4}Grout: /gm)?.length ?? 0;
  assert.equal(full(await call('choices', { add: { name: 'Two' } })), 1); const said = await call('choices', { add: { name: 'Three' } }); assert.equal(full(said), 1); assert.match(said, /^A\. “White gloss 3 x 6” \(id choice-1\): no price yet; Walls: White gloss 3 x 6.*$/m);
  assert.equal(full(await call('choices', { change: [{ choice: 'A', note: 'Calm.' }] })), 1); assert.equal(full(await call('choices', { open: 'A', list: true })), 3); assert.equal(full(await call('choices')), 3); assert.equal(full(await call('choices', { remove: 'B' })), 0);
});

test('a name or note that promises tile that is gone is said at the end of the answer, once', async () => {
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'sage-gloss-2x8' }); await call('choices', { add: { name: 'Sage and light', note: 'A soft green on every wall.' } });
  for (const w of walls.slice(1)) assert.doesNotMatch(await call('change_look', { surface: w, pattern: 'grid' }), /CUSTOMER READS/);
  let said = ''; for (const w of walls) said = await call('lay_tile', { surfaces: [w], tile: 'white-gloss-3x6' }); assert.match(said, /THE CUSTOMER READS WHAT IS GONE: the name “Sage and light” still says sage; the note “A soft green on every wall\.” still says green\. .*"change": \[\{"choice": "choice-2", "name": "…", "note": "…"\}\]/);
  assert.doesNotMatch(await call('move_tile', { layer: job().layers[0].id, up: 'full-first' }), /CUSTOMER READS/); assert.doesNotMatch(await call('choices', { change: [{ choice: 'B', name: 'White' }] }), /CUSTOMER READS/);
});

test('spacers that the catalog has not are said with the widths it has', async () => {
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6', joint: '5/32 in' }); const said = await call('spacers_and_clips', { leveling: 'none' });
  assert.match(said, /^NOTHING ON THE BUYING LIST\.\n- The catalog has no spacer for a joint of 5\/32 in \(.*\)\. It has 1\/8 in and 3\/16 in: /); assert.doesNotMatch(said, /changed nothing/);
  assert.match(await call('spacers_and_clips'), /Choose with “leveling”/);
});

test('looks that differ only in their joint are compared, and the job stays', async () => {
  await begin(); await call('lay_tile', { surfaces: walls, tile: 'white-gloss-3x6' }); const was = kept.get('j')!.text, said = await call('look', { surface: back, compare: [{}, { joint: '1/16 in' }, { joint: '1/4 in', pattern: 'grid' }] });
  assert.match(said, /A\. As laid: .*joint 1\/8 in\.\nB\. .*joint 1\/16 in\.\nC\. .*grid.*joint 1\/4 in\./); assert.match(pictured.at(-1)![1], /joint 1\/16 in/); assert.equal(kept.get('j')!.text, was);
});
