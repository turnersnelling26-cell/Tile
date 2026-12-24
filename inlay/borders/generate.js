// Draws the borders in borders.json: `node inlay/borders/generate.js` rewrites it. Inches, y down, in the format of docs/part-format.md.
// A border runs left to right with the edge of the room below it. `corner` is a square that comes in at the left and leaves at
// the top; `turn` is for a corner that points into the room, and leaves at the bottom.
// Lines are drawn past the edges of the canvas, so they are cut off straight there and meet the next piece.
const fs = require('fs'), path = require('path');

const poly = (p, s) => ({ t: 'shape', p, s }), box = (x0, y0, x1, y1, s) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], s);
const round = v => typeof v === 'number' ? +v.toFixed(4) : Array.isArray(v) ? v.map(round) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, round(x)])) : v;
/** A line of width w that keeps `y` (its height in the repeat) while it goes round a corner. */
const bend = (y, w, far, s) => { const a = y - w / 2, b = y + w / 2; return poly([[-far, a], [a, a], [a, -far], [b, -far], [b, b], [-far, b]], s); };
const bendIn = (y, w, far, s) => { const a = y - w / 2, b = y + w / 2; return poly([[-far, a], [-a, a], [-a, far], [-b, far], [-b, b], [-far, b]], s); };

function border(id, request, [w, h], ground, stones, repeat, corner, turn) {
  const own = (name, size, parts) => {
    const used = new Set([ground]), look = p => { for (const k of ['s', 's2', 'inner', 'center']) if (p[k]) used.add(p[k]); (p.items || []).forEach(look); };
    parts.forEach(look);
    return { id: name, canvas: { rect: size }, ground, stones: Object.fromEntries(Object.entries(stones).filter(([k]) => used.has(k))), parts };
  };
  return round({ id, request, repeat: own(id, [w, h], repeat), corner: own(id + '-corner', [h, h], corner), turn: own(id + '-turn', [h, h], turn) });
}

function lines() {
  const f = 4, all = [[0.9, 0.5], [-0.95, 0.35]];
  return border('two-lines', 'A wide and a narrow dark line on a pale ground, 3 in wide', [8, 3], 'C', { C: 'crema', N: 'emperador' },
    all.map(([y, w]) => box(-9, y - w / 2, 9, y + w / 2, 'N')), all.map(([y, w]) => bend(y, w, f, 'N')), all.map(([y, w]) => bendIn(y, w, f, 'N')));
}

function key() {
  // One line of width u that never breaks: up, over, down, back, down and on. Six units long; two of them make a repeat,
  // which starts and ends where only the lowest line runs on. Half the gap there is still wider than the shop's limit.
  const u = 0.6, mid = [[0, 0], [0, 4], [4, 4], [4, 2], [2, 2], [2, 0], [6, 0]], far = 4;
  const runs = [];
  for (const start of [-11, -5, 1, 7]) for (let i = 0; i + 1 < mid.length; i++) {
    const [a, b] = [mid[i], mid[i + 1]], x = [a[0], b[0]].map(v => (v + start) * u), y = [a[1], b[1]].map(v => (2 - v) * u);
    runs.push({ ...box(Math.min(...x) - u / 2, Math.min(...y) - u / 2, Math.max(...x) + u / 2, Math.max(...y) + u / 2, 'N'), merge: 1 });
  }
  return border('greek-key', 'Greek key in one unbroken line, with a square in each corner, 4 1/4 in wide', [12 * u, 4.25], 'C', { C: 'crema', N: 'nero', T: 'travertine' },
    runs, [bend(2 * u, u, far, 'N'), box(-2.5 * u, -2.5 * u, 0.5 * u, 0.5 * u, 'T')], [bendIn(2 * u, u, far, 'N'), box(-0.5 * u, -2.5 * u, 2.5 * u, 0.5 * u, 'T')]);
}

function lozenge() {
  const y = 1.45, w = 0.3, f = 4, diamond = (a, b, s) => poly([[-a, 0], [0, -b], [a, 0], [0, b]], s);
  const frame = draw => [draw(y, w, f, 'V'), draw(-y, w, f, 'V')];
  return border('lozenge', 'Long diamonds between two green lines, 4 in wide', [6, 4], 'C', { C: 'carrara', V: 'verde', T: 'travertine', B: 'bardiglio' },
    [box(-7, y - w / 2, 7, y + w / 2, 'V'), box(-7, -y - w / 2, 7, -y + w / 2, 'V'), diamond(2.7, 1, 'B'), diamond(1.35, 0.5, 'T')],
    [...frame(bend), diamond(1, 1, 'B'), diamond(0.5, 0.5, 'T')], [...frame(bendIn), diamond(1, 1, 'B'), diamond(0.5, 0.5, 'T')]);
}

function vine() {
  const L = 12, H = 6, A = 1.1, W = 0.32, at = x => [x, -A * Math.cos(2 * Math.PI * x / L)], slope = x => Math.atan2(A * 2 * Math.PI / L * Math.sin(2 * Math.PI * x / L), 1);
  // A leaf starts inside the vine, so it is always attached. `lean` is its angle to the vine, in degrees; up is negative.
  const leaf = ([x, y], dir, lean, len, w, curl) => { const a = dir + lean * Math.PI / 180; return { t: 'leaf', b: [x, y], e: [x + len * Math.cos(a), y + len * Math.sin(a)], w, bend: curl, s: 'G', s2: 'S' }; };
  const flower = ([x, y], r, rot) => [{ t: 'flower', pet: 'round', c: [x, y], n: 5, r, w: r * 1.15, rot, s: 'W', center: 'Y', cr: r * 0.3 }];
  const wave = []; for (let x = -L / 2 - 1.5; x <= L / 2 + 1.5001; x += 0.5) wave.push(at(x));
  const stem = p => ({ t: 'rib', p, w: W, s: 'E', merge: 1 });
  const on = (x, lean, len, w, curl) => leaf(at(x), slope(x), lean, len, w, curl);
  const repeat = [
    on(-4.7, -42, 2.7, 1.05, 0.14), on(-4.0, 44, 2.3, 0.95, -0.14), on(-2.1, -34, 2.2, 0.9, 0.14),
    on(1.3, -40, 2.1, 0.9, 0.14), on(2.6, -38, 2.6, 1.05, 0.14), on(2.9, 40, 2.4, 0.95, -0.14),
    stem([at(-1.6), [-1, -0.45], [-0.3, 0.7]]), stem(wave), ...flower([-0.1, 1.2], 1.4, -90)];
  // Quarter circles round the inner corner of the room side, and round the point that sticks in.
  const arc = (c, r, a0, a1) => { const p = []; for (let i = 0; i <= 12; i++) { const a = (a0 + (a1 - a0) * i / 12) * Math.PI / 180; p.push([c[0] + r * Math.cos(a), c[1] + r * Math.sin(a)]); } return p; };
  const R = H / 2 + A, r = H / 2 - A, big = arc([-H / 2, -H / 2], R, 90, 0), small = arc([-H / 2, H / 2], r, -90, 0);
  const corner = [
    leaf(big[3], -0.4, 36, 2.2, 0.9, -0.14), leaf(big[7], -0.95, 38, 2.2, 0.9, -0.14), leaf(big[2], -0.2, -46, 1.9, 0.85, 0.14),
    stem([big[4], [0.1, 0.3], [-0.5, -0.5]]), stem([[-H / 2 - 1.5, A], ...big, [A, -H / 2 - 1.5]]), ...flower([-0.95, -0.95], 1.4, -45)];
  const turn = [
    leaf(small[3], 0, -88, 2.5, 0.95, 0.1), leaf(small[9], 0, -2, 2.5, 0.95, -0.1),
    stem([small[6], [-0.6, 0.6], [0.6, -0.6]]), stem([[-H / 2 - 1.5, A], ...small, [-A, H / 2 + 1.5]]), ...flower([1.1, -1.1], 1.4, -45)];
  return border('flower-vine', 'A vine with split leaves and five-petal flowers on grey, 6 in wide', [L, H], 'B', { B: 'bardiglio', E: 'emperador', G: 'verde', S: 'sage', W: 'thassos', Y: 'onyx' }, repeat, corner, turn);
}

fs.writeFileSync(path.join(__dirname, 'borders.json'), JSON.stringify([lines(), key(), lozenge(), vine()], null, 1) + '\n');
