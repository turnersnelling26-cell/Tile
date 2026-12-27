// How the catalog's tile is drawn: from words alone, the same every time, told apart by kind, and put right by the user.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { colorSaid, faceOf, lookFromWords, recolored, TILE_KINDS, tileLookOf, type TileKind } from '../src/core/looks.ts';
import { asMaterial, joinCatalog, materialType, withLooks } from '../src/core/products.ts';
import { newJob } from '../src/core/starter.ts';
import { readJob, writeJob } from '../src/core/job.ts';
import { colorGap, familyOf, lab } from '../src/core/wear.ts';
import { cutOf, hasFace, litSlab } from '../src/view/face.ts';
import { hasDirection, slabOf, type Faced } from '../src/view/slab.ts';

const folder = new URL('../src/catalog/', import.meta.url), files = readdirSync(folder).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, folder), 'utf8')))), catalog = joinCatalog(files);
const tiles = catalog.products.flatMap(p => p.kind === 'tile' || p.kind === 'mosaic' ? p.items.map(i => ({ p, i })) : []), find = (series: string, color: string) => tiles.find(x => x.p.name.startsWith(series) && x.i.name.startsWith(color) && x.i.size && materialType(x.p, x.i))!;

test('every tile of the catalog has a look, with the words it came from', () => {
  const kinds = new Set<TileKind>(); let told = 0;
  for (const { p, i } of tiles) {
    const l = tileLookOf(p, i)!; kinds.add(l.kind); told += Number(l.told);
    assert.match(l.color, /^#[0-9a-f]{6}$/); assert.match(l.veins.color, /^#[0-9a-f]{6}$/); assert.ok(l.from.length >= 2 && l.from.every(f => f.words && f.gave), `${p.name} ${i.name}`);
    assert.equal(i.color, l.told ? l.color : null, 'a color nobody said is not given out as one');
  }
  assert.ok(tiles.length > 3000); assert.ok(told / tiles.length > 0.75, `${told} of ${tiles.length}`); assert.ok(kinds.size >= 14, [...kinds].join());
  assert.equal(tileLookOf(catalog.products.find(p => p.kind === 'grout')!, catalog.products.find(p => p.kind === 'grout')!.items[0]), null);
});

test('names of colors are understood as the trade says them', () => {
  const family = (s: string, wood = false) => familyOf(colorSaid(s, wood)!.color), light = (s: string) => lab(colorSaid(s)!.color)[0];
  assert.deepEqual(['Arctic White', 'Black', 'Forte Grey'].map(s => family(s)), ['white', 'dark', 'grey']);
  assert.ok(light('Light Grey') > light('Medium Grey') && light('Medium Grey') > light('Dark Grey')); assert.ok(light('Off White') < light('White') && light('Off White') > 85);
  // The plain color decides, what stands before it only leans it.
  assert.ok(colorGap(colorSaid('Pepper White')!.color, colorSaid('White')!.color) < 16); assert.ok(colorGap(colorSaid('Desert Gray')!.color, colorSaid('Gray')!.color) < colorGap(colorSaid('Desert Gray')!.color, colorSaid('Desert')!.color));
  // Gold names the veins of a marble, and a second color of a blend is the one in it.
  const gold = colorSaid('Calacatta Gold')!; assert.equal(gold.color, colorSaid('Calacatta')!.color); assert.equal(gold.second, colorSaid('Gold')!.color);
  assert.equal(colorSaid('Biscuit/Black Dot')!.second, colorSaid('Black')!.color); assert.ok(light('Arctic White Black') > 90);
  assert.notEqual(colorSaid('Ash', true)!.color, colorSaid('Ash')!.color);
  for (const s of ['Zion', 'Las Vegas', 'Emerald City', 'Etna', 'Awaken']) assert.equal(colorSaid(s), null, s);
});

test('kind, shade variation and relief follow the words of the page', () => {
  const look = (series: string, color: string) => { const { p, i } = find(series, color); return tileLookOf(p, i)!; };
  assert.deepEqual([['Emerson Wood', 'Ash White'], ['Fabric Art', 'Modern Linear Beige'], ['Brickwork', 'Patio'], ['Continental Slate', 'English Grey'], ['Artcrafted', 'Aloe'], ['Marble Attache', 'Travertine'], ['Artsy', 'Studio Carrara'], ['Color Wheel Classic', 'Black']].map(([s, c]) => look(s, c).kind), ['wood', 'cloth', 'brick', 'slate', 'handmade', 'travertine', 'marble', 'plain']);
  // Veined marble differs by its veins, so its ground changes less from piece to piece than that of any other tile of the same grade.
  // Shiny glaze is apart: it also counts what its picture shows (glaze.test.ts), so there a grade is the least it differs.
  const shiny = (x: typeof tiles[number]) => x.p.face === 'gloss' && ['handmade', 'plain'].includes(lookFromWords(x.p, x.i)!.kind), graded = (v: string) => tiles.filter(x => x.p.facts.some(f => f.label === 'Shade variation' && f.value.startsWith(v)));
  const grade = (v: string, marble: boolean) => { const all = new Set(graded(v).filter(x => !shiny(x)).map(x => lookFromWords(x.p, x.i)!).filter(l => l.kind === 'marble' === marble).map(l => l.variation)); assert.equal(all.size, 1, `${v} ${marble}`); return [...all][0]; };
  const grades = [false, true].map(marble => ['V1', 'V2', 'V3', 'V4'].map(v => grade(v, marble))); for (const [v1, v2, v3, v4] of grades) assert.ok(v1 < v2 && v2 < v3 && v3 < v4);
  grades[0].forEach((v, i) => assert.ok(grades[1][i] < v / 2));
  const least = ['V1', 'V2', 'V3', 'V4'].map(v => Math.min(...graded(v).filter(shiny).map(x => lookFromWords(x.p, x.i)!.variation))); least.forEach((v, i) => assert.ok(v >= grades[0][i] && (!i || v > least[i - 1]), `${least}`));
  // Carrara drifts in gray with fine veins close together, Calacatta has a few bold ones on clean ground.
  const carrara = look('Marble Attache Lavish', 'Diamond Carrara').veins, calacatta = look('Marble Attache', 'Calacatta').veins; assert.ok(carrara.clouds > 1.4 * calacatta.clouds && calacatta.amount > 1.2 * carrara.amount && calacatta.spacing > 2 * carrara.spacing);
  const fluted = tiles.find(x => x.p.kind === 'tile' && /, fluted/.test(x.p.name))!; assert.equal(tileLookOf(fluted.p, fluted.i)!.bumps, 'flutes');
  assert.equal(look('Famed', 'Luxe').told, false);
});

const KINDS = Object.keys(TILE_KINDS) as TileKind[], made = (kind: TileKind, color = '#b5a690'): Faced => ({ id: 'x', color, size: [600, 300], finish: 'matte', ...faceOf(kind, color, null, 'matte', 600, 5) });
/** What the eye tells kinds apart by: how strong and how fine the pattern is, whether it runs one way, how it is spread, and the relief. */
function measure(m: Faced): number[] {
  const s = litSlab(m, 256), v = Array.from({ length: s.px * s.px }, (_, i) => 0.3 * s.data[4 * i] + 0.6 * s.data[4 * i + 1] + 0.1 * s.data[4 * i + 2]), mean = v.reduce((a, b) => a + b, 0) / v.length;
  let all = 0, across = 0, up = 0, skew = 0, wide = 0;
  for (let y = 0; y < s.px; y++) for (let x = 0; x < s.px; x++) { const at = v[y * s.px + x], d = at - mean; all += d * d; skew += d ** 3; across += (v[y * s.px + (x + 1) % s.px] - at) ** 2; up += (v[(y + 1) % s.px * s.px + x] - at) ** 2; wide += (v[y * s.px + (x + 12) % s.px] - at) ** 2; }
  const n = v.length, spread = Math.sqrt(all / n) + 0.05;
  return [Math.log(spread + 0.5) * 3, Math.log((across + 1) / (up + 1)) * 1.5, skew / n / spread ** 3, Math.log((across + up) / n / spread ** 2 + 0.01), Math.log(wide / n / spread ** 2 + 0.01), m.relief.height * 2];
}

test('no two kinds look alike, and each keeps the color of its name', () => {
  const all = KINDS.map(k => [k, measure(made(k))] as const);
  for (const [i, [a, x]] of all.entries()) for (const [b, y] of all.slice(i + 1)) { const gap = Math.hypot(...x.map((v, n) => v - y[n])); assert.ok(gap > 0.45, `${a} and ${b} are ${gap.toFixed(2)} apart`); }
  for (const k of KINDS) for (const color of ['#f3f2ee', '#94948f', '#26272a', '#b5653f']) {
    const { color: skin } = slabOf(made(k, color), 128); if (!skin) continue;
    const mean = [0, 1, 2].map(c => { let t = 0; for (let i = c; i < skin.data.length; i += 4) t += skin.data[i]; return Math.round(t / (skin.data.length / 4)).toString(16).padStart(2, '0'); }).join('');
    const gap = colorGap(`#${mean}`, color); assert.ok(gap < 15, `${k} in ${color} comes out as #${mean}, ${gap.toFixed(1)} away`);
  }
});

test('markings join up over the edges of the slab, and are the same every time', () => {
  for (const k of KINDS) {
    const m = made(k); if (!hasFace(m)) continue;
    const { data, px } = litSlab(m, 128); assert.deepEqual(litSlab({ ...m, veins: { ...m.veins } }, 128).data, data);
    const at = (x: number, y: number) => data[4 * (y * px + x) + 1]; let seam = 0, inside = 0;
    for (let i = 0; i < px; i++) { seam += Math.abs(at(px - 1, i) - at(0, i)) + Math.abs(at(i, px - 1) - at(i, 0)); for (const x of [20, 60, 100]) inside += (Math.abs(at(x, i) - at(x + 1, i)) + Math.abs(at(i, x) - at(i, x + 1))) / 3; }
    assert.ok(seam <= inside * 1.9 + 60, `${k}: ${seam} at the seam, ${inside.toFixed(0)} inside`);
  }
});

test('wood runs along the board, whichever way it lies', () => {
  const wood = made('wood'), at = (w: number, h: number) => cutOf(wood, '1/1', [[0, 0], [w, 0], [w, h], [0, h]]).turn;
  assert.ok(hasDirection(wood) && !hasDirection(made('marble'))); assert.deepEqual([at(1200, 200), at(200, 1200)], [0, 90]); assert.equal(cutOf(made('marble'), '1/1', [[0, 0], [1, 0], [1, 9], [0, 9]]).turn, 0);
});

test('a product comes into a job with its look, and the job file keeps it', () => {
  const { p, i } = find('Emerson Wood', 'Hickory Pecan'), m = asMaterial(catalog, p, i, 'plank'), l = tileLookOf(p, i)!;
  assert.deepEqual([m.color, m.variation, m.marks, m.bumps, m.veins, m.relief], [l.color, l.variation, 'wood', 'grain', l.veins, l.relief]);
  const job = { ...newJob('a', 'A', 'in'), materials: [m] }; assert.deepEqual(readJob(writeJob(job)).materials[0], m);
});

test('a look the user put right in their library counts for every size of that color, and for no other', () => {
  const { p, i } = find('Famed', 'Luxe'), was = asMaterial(catalog, p, i, 'zion'), right = { ...was, ...recolored(was, '#5a6b52') };
  try {
    const c = withLooks(catalog, [right]), all = c.products.filter(x => x.name.startsWith('Famed')).flatMap(x => x.items.map(i => ({ x, i })));
    const zion = all.filter(a => a.i.name.startsWith('Luxe')), other = all.filter(a => a.i.name.startsWith('Iconic')); assert.ok(zion.length > 1 && other.length);
    assert.ok(zion.every(a => a.i.color === '#5a6b52' && tileLookOf(a.x, a.i)!.from[0].words === 'your library')); assert.ok(other.every(a => a.i.color === null));
    assert.equal(asMaterial(c, p, i, 'again').color, '#5a6b52');
    // Its veins moved with it: as much darker than the ground as before.
    assert.ok(Math.abs((lab(right.color)[0] - lab(right.veins.color)[0]) - (lab(was.color)[0] - lab(was.veins.color)[0])) < 2);
    // One that was kept as it came, or before there were looks, corrects nothing.
    withLooks(catalog, [was, { ...was, color: '#c9c5bc', variation: 3, veins: { ...was.veins, amount: 0, clouds: 0 } }]); assert.equal(tileLookOf(p, i)!.told, false);
  } finally { withLooks(catalog, []); }
});
