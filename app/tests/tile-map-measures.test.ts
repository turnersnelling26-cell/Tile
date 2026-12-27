// What a setter asked of the tile map: the pattern of each tile as it lies, heights and the level line that agree with the sheet of the wall, and pages that name each other.
import test from 'node:test';
import assert from 'node:assert/strict';
import { type FieldLayer, type Job, type Material, type Pattern } from '../src/core/job.ts';
import { bounds, type Point, type Ring } from '../src/core/geometry.ts';
import { layoutSurface } from '../src/core/layout.ts';
import { levelProblems } from '../src/core/level.ts';
import { newField, newJob, newOpening, newSurface } from '../src/core/starter.ts';
import { shapeFor } from '../src/core/tileShape.ts';
import { packageHtml, sheets } from '../src/install/package.ts';
import { setOut } from '../src/install/setout.ts';
import { speak } from '../src/install/spanish.ts';
import { heightsOf, tileMaps } from '../src/install/tileMap.ts';

const DAY = 'December 26, 2026', DARK = '#1f3b4d', PALE = '#f0ece0';
/** Three walls in a U in white and half moon tile, every third tile changed, and every second of those upside down. */
function room(pattern: Pattern = { type: 'grid' }, size: [number, number] = [300, 100], layer: Partial<FieldLayer> = {}, high = 2400): Job {
  const job = newJob('u', 'U', 'mm'), base = job.materials.find(m => m.type === 'tile' && m.shape === 'rectangle')!, tile = (id: string, name: string, more: Partial<Material>): Material => ({ ...base, id, name, size, shape: shapeFor(pattern.type), sheet: null, ...more });
  const walls = ([['a', 0, 0, 0], ['b', 0, -1000, 90], ['c', 1000, 0, -90]] as const).map(([id, x, y, turnDeg]) => ({ ...newSurface(id, `Wall ${id}`, 'wall', 1000, high), place: { x, y, z: 0, turnDeg, tiltDeg: 90 } }));
  const all: Job = { ...job, surfaces: walls, materials: [...job.materials, tile('white', 'White', { color: '#ffffff' }), tile('moon', 'Moon', { color: '#8896a0', motif: { kind: 'half-moon', colors: [PALE, DARK] } })] };
  const laid: Job = { ...all, layers: walls.map(s => ({ ...newField(`l${s.id}`, 'Tile', s.id, 'white'), joint: 3, pattern, origin: [130, 40] as Point, ...layer })) };
  return { ...laid, layers: laid.layers.map(l => { const tiles = [...new Set(layoutSurface(laid, l.surface).layers[0].pieces.map(p => p.tile))].filter((_, i) => i % 3 === 0); return { ...l, swaps: tiles.map(tile => ({ tile, material: 'moon' })), turns: tiles.filter((_, i) => pattern.type !== 'diamond' && i % 2).map(tile => ({ tile, turn: 180 })) } as FieldLayer; }) };
}
const section = (html: string, id: string) => html.slice(html.indexOf(`<section data-tile-map="${id}"`)).split('</section>')[0], sheetOf = (html: string, id: string) => html.slice(html.indexOf(`<section data-surface="${id}"`)).split('</section>')[0];
const rings = (d: string): Ring[] => [...d.matchAll(/M([^MZ]*)Z/g)].map(m => m[1].split('L').map(p => { const [x, y] = p.split(' ').map(Number); return [x, -y] as Point; }));
const inside = (all: Ring[], x: number, y: number) => all.reduce((t, r) => r.reduce((t, [ax, ay], i) => { const [bx, by] = r[(i + 1) % r.length]; return (ay > y) !== (by > y) && x < (bx - ax) * (y - ay) / (by - ay) + ax ? !t : t; }, t), false);

test('the pattern stands in every tile the way it lies on the wall, on the map and on the sheet of the wall, and only there', () => {
  const job = room(), html = packageHtml(job, DAY), moons = layoutSurface(job, 'a').layers[0].pieces.filter(p => p.material.id === 'moon'), whole = moons.filter(p => !p.cut); assert.ok(whole.some(p => p.turn) && whole.some(p => !p.turn));
  const onMap = [...section(html, 'a').matchAll(/<path data-motif="moon" fill="(#\w+)"[^>]* d="([^"]*)"/g)], onSheet = [...sheetOf(html, 'a').matchAll(/<path data-motif="moon" [^>]*fill-opacity="([\d.]+)"[^>]* d="([^"]*)"/g)];
  assert.equal(onMap.length, 2); const dark = rings(onMap[1][2]), gray = rings(onSheet.reduce((a, b) => +b[1] > +a[1] ? b : a)[2]);
  for (const p of whole) { const b = bounds([p.whole]), x = (b.x0 + b.x1) / 2; for (const at of [dark, gray]) { assert.equal(inside(at, x - 60, b.y0 + 8), !p.turn, p.tile); assert.equal(inside(at, x - 60, b.y1 - 8), !!p.turn, p.tile); } }
  // Nothing of it hangs over the edge of a cut piece, or lies on plain tile.
  for (const p of layoutSurface(job, 'a').layers[0].pieces.filter(p => p.material.id === 'white')) { const b = bounds([p.shape.outer]); assert.ok(!inside(dark, (b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2)); }
  // Pale, and every letter on it has a white edge.
  for (const [, color] of onMap) assert.ok([1, 3, 5].every(i => parseInt(color.slice(i, i + 2), 16) >= 153), color);
  const letter = /<b>([A-Z])<\/b><\/td><td>(?:(?!<\/td>).)*<\/td><td>Moon/.exec(section(html, 'a'))![1], spots = [...section(html, 'a').matchAll(/<text ([^>]*data-spot="[^"]*")>([A-Z])</g)].filter(m => m[2] === letter); assert.ok(spots.length > 20); for (const [, more] of spots) assert.match(more, /paint-order="stroke" stroke="#fff"/);
  assert.match(sheetOf(html, 'a'), /<p data-key=""><span class="kind">.*data-face="".*Moon: \d+ whole/);
});

test('heights, the level line and the upright line agree with the wall and with its sheet', () => {
  const job = room(), list = sheets(job), html = packageHtml(job, DAY, list), page = section(html, 'a'), { maps } = tileMaps(job, list), laid = layoutSurface(job, 'a').layers[0], level = maps[0].level!.line.a.at[1];
  const said = new Map([...page.matchAll(/data-up="(-?\d+)">([\d.]+)</g)].map(m => [+m[1], +m[2]])), low = new Map(maps[0].rows.map(r => [r.row, Math.min(...r.spots.map(s => bounds([s.whole]).y0))]));
  // Every row that begins on the wall has its height, but the one at the level line, which has the height of that.
  assert.deepEqual([...low].filter(([, y]) => y >= 0 && Math.abs(y - level) > 1).map(([r]) => r).sort((a, b) => a - b), [...said.keys()].sort((a, b) => a - b)); for (const [row, v] of said) assert.ok(Math.abs(low.get(row)! - v) <= 0.051, `row ${row}`);
  assert.ok(!said.has(-1), 'cut at the bottom');
  // Row 1 stands on the red line, at the height that the sheet says to snap it.
  const out = setOut(job.surfaces[0], laid)!; assert.ok(Math.abs(said.get(1)! - out.lines[0]!.a.at[1]) < 0.051); assert.ok(sheetOf(html, 'a').includes(`the level one from ${said.get(1)} mm from corner 1`));
  assert.ok(Math.abs(+/data-level-up="">([\d.]+) level</.exec(page)![1] - level) < 0.051); assert.ok(sheetOf(html, 'a').includes('data-level=""'));
  assert.match(page, new RegExp(`The purple line is the level line of the room, ${level} mm up from the bottom edge of this surface before tile`)); assert.match(page, /in millimetres, measured from the bottom edge of this surface before tile, as on its sheet/);
  const x = out.lines[1]!.a.at[0]; assert.deepEqual([...page.matchAll(/data-from="(\w+)">\D*([\d.]+)\D*</g)].map(m => [m[1], +m[2]]), [['left', +x.toFixed(1)], ['right', +(1000 - x).toFixed(1)]]);
});
test('rows that lie close have a height for every fifth, and nothing touches; where the floor falls the corner is named', () => {
  for (const [name, job, every] of [['small tile', room({ type: 'grid' }, [100, 24]), true], ['flat diamonds', room({ type: 'diamond' }, [100, 40], {}, 1600), false]] as const) {
    const page = section(packageHtml(job, DAY), 'a'), parts = [...page.matchAll(/<svg [^>]*data-map="[^"]*"[^>]* width="([\d.]+)mm"[^>]* viewBox="[-\d.]+ [-\d.]+ ([\d.]+) [\d.]+"[^>]*>(.*?)<\/svg>/g)], rows: number[] = [];
    for (const [, w, wide, body] of parts) { const at = [...body.matchAll(/<text x="[-\d.]+" y="([-\d.]+)"[^>]*(?:data-up="(-?\d+)"|data-level-up="")>/g)]; rows.push(...at.flatMap(m => m[2] ? [+m[2]] : [])); const ys = at.map(m => +m[1] / (+wide / +w)).sort((a, b) => a - b); ys.forEach((y, i) => assert.ok(!i || y - ys[i - 1] > 2.5, `${name}: ${y - ys[i - 1]} mm apart`)); }
    // The number at the left stands beside its row, also where the rows lie close.
    if (!every) { const all = new Map(tileMaps(job, sheets(job)).maps[0].rows.map(r => [r.row, r.spots[0].pieces[0].whole])), said = [...page.matchAll(/<text x="[-\d.]+" y="([-\d.]+)"[^>]*data-row="(-?\d+)"/g)]; assert.ok(said.length > 5); for (const [, y, row] of said) { const b = bounds([all.get(+row)!]); assert.ok(-y > b.y0 - 5 && -y < b.y1 + 5, `row ${row}`); } }
    assert.ok(rows.length > 5, name); assert.equal(rows.every(r => r === 1 || r % 5 === 0), !every, name); assert.equal(page.includes('only row 1 and every fifth row have it'), !every, name);
  }
  const sloped = room(); sloped.surfaces[0] = { ...sloped.surfaces[0], outline: [[0, 20], [1000, 0], [1000, 2400], [0, 2400]] }; assert.match(section(packageHtml(sloped, DAY), 'a'), /measured from corner 2, the lowest point of this surface before tile/);
});
test('rows that slope, a herringbone and columns have no heights rather than wrong ones', () => {
  for (const [name, job] of [['herringbone', room({ type: 'herringbone' })], ['slanted', room({ type: 'grid' }, [100, 100], { rotationDeg: 45 })], ['columns', room({ type: 'running-bond', offset: 0.5 }, [300, 100], { rotationDeg: 90 })]] as const) {
    const list = sheets(job), html = packageHtml(job, DAY, list), { maps } = tileMaps(job, list); assert.ok(maps.length, name); assert.equal(heightsOf(maps[0]).size, 0, name); assert.ok(!html.includes('data-up="-') && !/data-up="\d+">[^<]*<\/text>/.test(section(html, 'a')), name); assert.ok(!html.includes('At the right of a row'), name);
  }
});

test('the sheet of a wall and its map name each other by the titles they have, in both languages', () => {
  const job = room(), html = packageHtml(job, DAY), es = speak(html, job, 'es');
  for (const [text, link, back] of [[html, /is on the page “(.*?)”/, /belongs to the sheet “(.*?)”/], [es.html, /está en la página “(.*?)”/, /Este mapa es de la hoja “(.*?)”/]] as const) for (const { id } of job.surfaces) {
    assert.ok(section(text, id).includes(`<h2>${link.exec(sheetOf(text, id))![1]}</h2>`), id); assert.ok(sheetOf(text, id).includes(`<h2>${back.exec(section(text, id))![1]}</h2>`), id);
  }
  assert.deepEqual(es.left.filter(t => /row|page|sheet|measured|purple|surface|corner|level|thinner/i.test(t)), []);
});

test('all thinner tiles of a layer are named in one sentence, with one size or each with its own', () => {
  const job = room(), extra = (id: string, name: string, thickness: number): Material => ({ ...job.materials.find(m => m.id === 'white')!, id, name, thickness }), moon = job.materials.find(m => m.id === 'moon')!; moon.thickness = 11;
  const said = (blue: number, near = 11) => { const l = job.layers[0] as FieldLayer, now: Job = { ...job, materials: [...job.materials.map(m => m.id === 'white' ? { ...m, thickness: 8 } : m), extra('blue', 'Blue', blue), extra('near', 'Near', near)], layers: [{ ...l, swaps: l.swaps.map((s, i) => i % 3 ? { ...s, material: i % 3 === 1 ? 'blue' : 'near' } : s) }] }, all = levelProblems(now, layoutSurface(now, 'a')).filter(t => /thinner than/.test(t)); assert.equal(all.length, 1); return { text: all[0], es: speak(`<p>${all[0]}</p>`, now, 'es') }; };
  const same = said(8); assert.match(same.text, /^Tile: (White and Blue|Blue and White) are 3 mm thinner than (Moon|Near)\. Bed each thinner tile/); assert.deepEqual(same.es.left, []); assert.match(same.es.html, /son 3 mm más delgados que/);
  const each = said(9); assert.match(each.text, /^Tile: White \(3 mm\) and Blue \(2 mm\) are thinner than (Moon|Near)\./); assert.deepEqual(each.es.left, []); assert.match(each.es.html, /\(3 mm\) y .*\(2 mm\) son más delgados que/);
});

test('the niche is only spoken of where there is one', () => {
  const job = room(), saw = (j: Job) => { const html = packageHtml(j, DAY); return html.slice(html.indexOf('data-saw')).split('</section>')[0]; }; assert.match(saw(job), /Leave the cuts along the last wall until the tile beside them is set\./); assert.doesNotMatch(packageHtml(job, DAY), /niche/i);
  const [a, ...others] = job.surfaces; assert.match(saw({ ...job, surfaces: [{ ...a, openings: [newOpening('n', 'Shelf', 'niche', 300, 1000, 300, 300)] }, ...others] }), /along the last wall and round the niche until/);
  assert.deepEqual(speak(packageHtml(job, DAY), job, 'es').left.filter(t => /cuts along/.test(t)), []);
});
