// The patterns to paint or print on tile: what crosses an edge goes on next door in the turns the pattern asks for, borders and their corners join, and the drawing is plain, steady and in the colors asked for.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { isBorder, patternSvg, TILE_PATTERNS, tonesOf } from '../src/core/tilePatterns.ts';
import { drawingOf } from '../src/make/printShop.ts';

const SIZE = 400, SMEAR = 4, LEAST = 60;
type Side = 'left' | 'right' | 'top' | 'bottom';
type Pixels = Uint8ClampedArray;
/** The tile as it lies after so many quarter turns counterclockwise. */
async function tile(id: string, way: number, turn: number, mate = 0): Promise<Pixels> {
  const im = await loadImage(Buffer.from(patternSvg(id, way, {}, mate).replace('width="100" height="100"', `width="${SIZE}" height="${SIZE}"`))), g = createCanvas(SIZE, SIZE).getContext('2d');
  g.translate(SIZE / 2, SIZE / 2); g.rotate(-turn * Math.PI / 2); g.drawImage(im, -SIZE / 2, -SIZE / 2, SIZE, SIZE); return g.getImageData(0, 0, SIZE, SIZE).data;
}
/** The pixels so far inside one side, from the left or from the top. */
const along = (px: Pixels, side: Side, inside: number) => Array.from({ length: SIZE }, (_, i) => { const [x, y] = side === 'left' ? [inside, i] : side === 'right' ? [SIZE - 1 - inside, i] : side === 'top' ? [i, inside] : [i, SIZE - 1 - inside], k = (y * SIZE + x) * 4; return [px[k], px[k + 1], px[k + 2]]; });
/** The share of the pixels 1 px inside an edge that find nothing like them across the joint. The neighbor is searched about 1/100 of a tile round the same place, because a slanted line moves on between the two rows and one that runs almost along the joint crosses it in between. */
function misfit(a: Pixels, sideA: Side, b: Pixels, sideB: Side): number {
  const lost = (p: Pixels, sp: Side, q: Pixels, sq: Side) => { const rows = [1, 2, 3, 4].map(d => along(q, sq, d)); return along(p, sp, 1).filter((c, i) => !rows.some(row => { for (let k = Math.max(0, i - SMEAR); k <= Math.min(SIZE - 1, i + SMEAR); k++) if (Math.abs(c[0] - row[k][0]) + Math.abs(c[1] - row[k][1]) + Math.abs(c[2] - row[k][2]) < LEAST) return true; return false; })).length; };
  return Math.max(lost(a, sideA, b, sideB), lost(b, sideB, a, sideA)) / SIZE;
}
/** A thin line that touches the edge along its length may be missed in one row, no more than that. */
const MOST = 0.015;
const fields = TILE_PATTERNS.filter(t => !isBorder(t)), borders = TILE_PATTERNS.filter(t => t.border?.id === t.id);

test('there are at least twenty patterns and three borders, each with a name, a use, ways and colors', () => {
  assert.ok(fields.length >= 20, `${fields.length}`); assert.ok(borders.length >= 3);
  assert.equal(new Set(TILE_PATTERNS.map(t => t.id)).size, TILE_PATTERNS.length);
  for (const t of TILE_PATTERNS) {
    assert.ok(t.name && t.about && !t.about.includes('\n') && t.ways >= 2, t.id); assert.ok(t.colorWays.length >= 2 && t.colorWays.length <= 3, t.id);
    for (const c of t.colors) assert.match(c.hex, /^#[0-9a-f]{6}$/, `${t.id} ${c.key}`);
    for (const w of t.colorWays) { assert.deepEqual(Object.keys(w.colors), t.colors.map(c => c.key), `${t.id} ${w.id}`); for (const h of Object.values(w.colors)) assert.match(h, /^#[0-9a-f]{6}$/, `${t.id} ${w.id}`); }
    if (t.border) assert.ok([t.border.id, t.border.corner].every(id => TILE_PATTERNS.some(b => b.id === id)), t.id);
  }
});

test('the measure itself finds a tile that is turned wrongly', async () => {
  const right = await tile('tulip-rounds', 0, 2), next = await tile('tulip-rounds', 0, 3), wrong = await tile('tulip-rounds', 0, 1);
  assert.ok(misfit(right, 'right', next, 'left') <= MOST); assert.ok(misfit(right, 'right', wrong, 'left') > 0.1);
});

test('what crosses an edge goes on next door, over the whole repeat and in every way', async () => {
  const bad: string[] = [];
  for (const t of fields) for (let way = 0; way < t.ways; way++) {
    const px = await Promise.all([0, 1, 2, 3].map(q => tile(t.id, way, q))), rows = t.turns.length;
    for (let r = 0; r < rows; r++) for (let c = 0; c < t.turns[r].length; c++) {
      const own = px[t.turns[r][c]], beside = px[t.turns[r][(c + 1) % t.turns[r].length]], over = t.turns[(r + 1) % rows], above = px[over[c % over.length]];
      const x = misfit(own, 'right', beside, 'left'), y = misfit(own, 'top', above, 'bottom');
      if (Math.max(x, y) > MOST) bad.push(`${t.id} way ${way} at ${r},${c}: ${x} beside, ${y} above`);
    }
  }
  assert.deepEqual(bad, []);
});

test('the patterns of sixteen tiles take any turn beside any other', async () => {
  const bad: string[] = [];
  for (const t of fields.filter(t => t.turns.length === 4)) for (let way = 0; way < t.ways; way++) {
    const px = await Promise.all([0, 1, 2, 3].map(q => tile(t.id, way, q)));
    for (const a of px) for (const b of px) if (misfit(a, 'right', b, 'left') > MOST) bad.push(`${t.id} way ${way}`);
  }
  assert.deepEqual(bad, []); assert.ok(fields.filter(t => t.turns.length === 4).length >= 4);
});

test('where a pattern has more than one drawing, any of them joins any other, and each is another drawing', async () => {
  const bad: string[] = [], several = fields.filter(t => t.mates); assert.ok(several.length >= 4);
  for (const t of several) {
    const all = Array.from({ length: t.mates! + 1 }, (_, m) => m); assert.equal(new Set(all.map(m => patternSvg(t.id, 0, {}, m))).size, all.length, t.id); assert.ok(t.mix!.flat().every(m => all.includes(m)) && all.every(m => t.mix!.flat().includes(m)), t.id);
    for (const m of all) assert.ok(!/NaN|undefined|Infinity|e-\d/.test(patternSvg(t.id, t.ways - 1, {}, m)), t.id);
    for (let way = 0; way < t.ways; way++) {
      const px = await Promise.all(all.map(m => Promise.all([0, 1, 2, 3].map(q => tile(t.id, way, q, m)))));
      for (let r = 0; r < t.turns.length; r++) for (let c = 0; c < t.turns[r].length; c++) for (const a of all) for (const b of all) {
        const own = px[a][t.turns[r][c]], over = t.turns[(r + 1) % t.turns.length], x = misfit(own, 'right', px[b][t.turns[r][(c + 1) % t.turns[r].length]], 'left'), y = misfit(own, 'top', px[b][over[c % over.length]], 'bottom');
        if (Math.max(x, y) > MOST) bad.push(`${t.id} way ${way} at ${r},${c}, ${a} with ${b}: ${x} beside, ${y} above`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test('a border runs on and turns its corner on all four sides', async () => {
  const bad: string[] = [];
  for (const t of borders) for (let way = 0; way < t.ways; way++) {
    const s = await Promise.all([0, 1, 2, 3].map(q => tile(t.id, way, q))), k = await Promise.all([0, 1, 2, 3].map(q => tile(t.border!.corner, way, q)));
    const joins: [string, Pixels, Side, Pixels, Side][] = [['straight on', s[0], 'right', s[0], 'left'], ['bottom left, bottom', k[0], 'right', s[0], 'left'], ['bottom left, left', k[0], 'top', s[3], 'bottom'], ['bottom right, bottom', s[0], 'right', k[1], 'left'], ['bottom right, right', k[1], 'top', s[1], 'bottom'],
      ['top right, right', s[1], 'top', k[2], 'bottom'], ['top right, top', s[2], 'right', k[2], 'left'], ['top left, top', k[3], 'right', s[2], 'left'], ['top left, left', s[3], 'top', k[3], 'bottom']];
    for (const [name, a, x, b, y] of joins) { const m = misfit(a, x, b, y); if (m > MOST) bad.push(`${t.id} way ${way} ${name}: ${m}`); }
  }
  assert.deepEqual(bad, []);
});

test('the text is steady, plain, in the colors asked for, and every way is another drawing', () => {
  for (const t of TILE_PATTERNS) {
    const texts = Array.from({ length: t.ways }, (_, w) => patternSvg(t.id, w)); assert.equal(new Set(texts).size, t.ways, t.id);
    assert.equal(patternSvg(t.id, t.ways), texts[0], t.id); assert.equal(patternSvg(t.id, -1), texts[t.ways - 1], t.id);
    const other = Object.fromEntries(t.colors.map((c, i) => [c.key, `#0000${(16 + i).toString(16)}`]));
    for (const [w, text] of texts.entries()) {
      assert.equal(patternSvg(t.id, w), text); assert.match(text, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" viewBox="0 0 100 100"/);
      assert.ok(!/NaN|undefined|Infinity|e-\d/.test(text), `${t.id} ${w}`);
      assert.deepEqual([...new Set([...text.matchAll(/<([a-z]+)/gi)].map(m => m[1]))].filter(n => !['svg', 'g', 'path', 'circle', 'rect'].includes(n)), [], t.id);
      assert.deepEqual([...new Set([...text.matchAll(/ ([a-z:-]+)=/gi)].map(m => m[1]))].filter(n => !['xmlns', 'viewBox', 'width', 'height', 'transform', 'd', 'fill', 'stroke', 'x', 'y', 'cx', 'cy', 'r'].includes(n) && !n.startsWith('stroke-')), [], t.id);
      for (const m of text.matchAll(/stroke-width="([\d.]+)"/g)) assert.ok(Number(m[1]) >= 0.8, `${t.id}: a line of ${m[1]}`);
      const used = new Set([...patternSvg(t.id, w, other).matchAll(/#[0-9a-f]{6}/g)].map(m => m[0])); assert.ok([...used].every(h => Object.values(other).includes(h) || tonesOf(t.id, other).includes(h)), `${t.id} ${w} keeps a color of its own`);
    }
    const all = texts.join(''); for (const c of t.colors) assert.ok(all.includes(c.hex), `${t.id} never uses ${c.key}`);
  }
  assert.equal(patternSvg('leaf-lens', 0, { leaf: 'red"/><script>' }), patternSvg('leaf-lens', 0)); assert.throws(() => patternSvg('none'));
});

test('a print shop can take every drawing: whole colors, no part one can see through', () => {
  const bad: string[] = [];
  for (const t of TILE_PATTERNS) for (let way = 0; way < t.ways; way++) for (let mate = 0; mate <= (t.mates ?? 0); mate++) {
    const read = drawingOf({ id: 'a', name: t.name, kind: 'svg', data: patternSvg(t.id, way, {}, mate), size: [100, 100], source: '', spots: [] });
    if (typeof read === 'string') bad.push(`${t.id} way ${way}, ${mate}: ${read}`); else if (read.shapes.some(s => !t.colors.some(c => c.hex === s.color) && !tonesOf(t.id).includes(s.color))) bad.push(`${t.id} way ${way}, ${mate}: a color of its own`);
  }
  assert.deepEqual(bad, []);
});

test('a second tone is mixed from two colors of the pattern, follows them, shows in the drawing, and there are two at most', () => {
  const some = TILE_PATTERNS.filter(t => t.tones?.length); assert.ok(some.length >= 15);
  for (const t of some) {
    assert.ok(t.tones!.length <= 2, t.id); assert.equal(new Set(t.tones!.map(q => q.of)).size, t.tones!.length, t.id);
    for (const colors of [{}, ...t.colorWays.map(w => w.colors)] as Record<string, string>[]) {
      const all = Array.from({ length: t.ways * ((t.mates ?? 0) + 1) }, (_, i) => patternSvg(t.id, i % t.ways, colors, Math.floor(i / t.ways))).join('');
      for (const [i, hex] of tonesOf(t.id, colors).entries()) {
        const { of, to, part } = t.tones![i], at = (key: string) => [1, 3, 5].map(k => parseInt((colors[key] ?? t.colors.find(c => c.key === key)!.hex).slice(k, k + 2), 16)), [a, b, own] = [at(of), at(to), [1, 3, 5].map(k => parseInt(hex.slice(k, k + 2), 16))];
        assert.ok(part > 0 && part <= 0.5, t.id); own.forEach((v, k) => assert.ok(v >= Math.min(a[k], b[k]) && v <= Math.max(a[k], b[k]), `${t.id} ${of}`)); assert.ok(all.includes(hex), `${t.id} never shows its second ${of}`);
      }
    }
  }
  assert.deepEqual(tonesOf('leaf-lens'), []);
});

test('no ribbon closes to a ring of four tiles', () => {
  // The bends lie round the bottom left and the top right corner of a tile that is not turned, or is turned half round, and round the two others when it is turned a quarter.
  const { turns } = TILE_PATTERNS.find(t => t.id === 'ribbon-run')!, odd = (r: number, c: number) => turns[r % 4][c % 4] % 2;
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) assert.ok(!(odd(r, c) === 0 && odd(r, c + 1) === 1 && odd(r + 1, c) === 1 && odd(r + 1, c + 1) === 0), `${r},${c}`);
});

test('no leaf lies over every joint of the ginkgo wall', () => {
  // A tile meets its neighbors right side to right, left to left, top to top and bottom to bottom, so what crosses at the right is not met again at the next joint.
  const { turns, mix } = TILE_PATTERNS.find(t => t.id === 'ginkgo-fall')!; assert.ok(new Set(mix!.flat()).size >= 4);
  for (let r = 0; r < turns.length; r++) for (let c = 0; c < turns[r].length; c++) { assert.equal((turns[r][c] + turns[r][(c + 1) % turns[r].length]) % 4, 2); assert.equal((turns[r][c] + turns[(r + 1) % turns.length][c]) % 4, 2); }
});
