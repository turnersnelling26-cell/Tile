// Pictures in stone, drawn by rule for the size of the surface like the geometric designs: land, water, trees and animals. Nothing is stretched to fit: a wide
// panel gets more hills and a longer river, a tall one more sky. Every line is a joint that belongs to the picture, and the ground runs round a figure
// instead of lying behind it as a slab. The board they are painted on is pictureArtSheet.ts. The drawings are ours.
import { design, type GeoArt, type P, type Piece } from './geoArt.ts';
import { cranes, heron, koi } from './pictureArtLife.ts';
import type { Shelf } from './artShelf.ts';
import type { InlayDesign } from './inlayDesign.ts';
import { birches, moonrise, oak } from './pictureArtTrees.ts';
import { clamp, drift, hash, lerp, past, Sheet, smooth, tone, unit, type Post } from './pictureArtSheet.ts';

// ---------------------------------------------------------------- land and sky
function ranges(w: number, h: number): Piece[] {
  const g = new Sheet(w, h), u = unit(w, h), H = h / 2, shore = H - clamp(0.24 * h, 5, 0.3 * h), tall = Math.min(0.64 * h, 0.95 * w);
  type Peak = { x: number; top: number; l: number; r: number; k: number };
  // Three ranges, each nearer one lower and darker. Slopes differ on the two sides, so no peak is a tent.
  const range = (n: number, at: number, high: number, low: number, seed: number): Peak[] => Array.from({ length: n }, (_, i) => ({ x: -w / 2 + w * (i + at + (hash(seed, i) - 0.5) * 0.4) / n, top: shore - tall * lerp(low, high, (i % 2 ? 0.35 : 0.8) + 0.2 * hash(seed, i, 1)), l: 0.75 + 0.35 * hash(seed, i, 2), r: 0.7 + 0.45 * hash(seed, i, 3), k: i }));
  const wide = Math.max(2, Math.round(1.75 * w / tall)), layers = [range(wide, 0.4, 1, 0.62, 3), range(wide + 1, 0.2, 0.46, 0.2, 8)];
  g.rows((x, y) => { const a = x / (9.5 * u); return { row: drift((y + 1.3 * u * Math.sin(x / (11 * u) + y / (9 * u))) / (2.2 * u) + 100, a), along: a }; },
    (_, y, row, k) => tone(['macaubas', 'bardiglio', 'carrara', 'calacatta', 'crema'], lerp(-0.2, 4.2, clamp((y + H) / (shore - tall * 0.5 + H))) + (hash(row, k) - 0.5) * 1.5), undefined, 1, 0.3);
  layers.forEach((peaks, layer) => {
    const strip = (layer ? 1.9 : 2) * u, long = 6.5 * u;
    const of = (x: number, y: number) => { let best = peaks[0], up = Infinity; for (const p of peaks) { const d = x - p.x + 0.9 * u * Math.sin(y / (2.7 * u) + layer * 2) * Math.min(1, Math.max(0, y - p.top) / (4 * u)), r = p.top + Math.abs(d) * (d < 0 ? p.l : p.r); if (r < up) { up = r; best = p; } } return { p: best, up: up + 0.3 * u * Math.sin(x / (2.3 * u) + layer) }; };
    g.rows((x, y) => {
      const { p, up } = of(x, y); if (y < up || y > shore) return null;
      // The crest wanders down from the summit; on one side of it lies the light, on the other the shade.
      const down = y - p.top, crest = p.x + Math.sin(down / (3.1 * u) + p.k * 2) * Math.min(down * 0.22, 1.5 * u) + down * 0.12, side = x < crest ? 0 : 1, slope = side ? p.r : p.l, deep = (y - up) / Math.hypot(1, slope);
      // Strips run from the crest down the side of the hill, and lean more the lower they lie.
      return { row: (p.k * 2 + side) * 100 + Math.min(98, deep / strip), along: Math.abs(x - crest) / long * Math.hypot(1, slope) };
    }, (_, y, row, k) => {
      const face = Math.floor(row / 100), p = peaks[Math.floor(face / 2)], shade = face % 2, down = (y - p.top) / (shore - p.top), chance = hash(row, k, layer) - 0.5;
      if (!layer) return down + 0.22 * chance < 0.4 ? shade ? tone(['macaubas', 'bardiglio'], 0.5 + chance) : tone(['thassos', 'calacatta', 'carrara'], 0.8 + chance * 1.6) : shade ? tone(['charcoal', 'ocean'], 0.7 + chance) : tone(['macaubas', 'bardiglio'], 0.6 + chance);
      return shade ? tone(['verde', 'charcoal', 'nero'], 0.6 + chance * 1.6) : tone(['sage', 'sage', 'verde'], down * 2.6 + chance * 1.4);
    });
  });
  // The lake: the hills stand in it upside down, darker, and the sky shows between them.
  const deep = (H - shore) / Math.max(3, Math.round((H - shore) / (1.6 * u))), top = (x: number) => Math.min(...layers[1].map(p => p.top + Math.abs(x - p.x) * (x < p.x ? p.l : p.r)));
  g.rows((x, y) => y < shore ? null : { row: Math.max(900, (y - shore) / deep + 0.34 * Math.sin(x / (7 * u) + y / (3 * u)) * smooth(1.2, 3, (y - shore) / u) * smooth(0, 2.5, (H - y) / u) + 900), along: x / (7.5 * u) },
    (x, y, row, k) => row === 900 ? tone(['calacatta', 'jade'], hash(k, 5)) : shore - (y - shore) * 1.9 > top(x) + (hash(row, k) - 0.5) * 4 ? tone(['verde', 'ocean', 'charcoal'], 2 * hash(row, k, 9)) : tone(['macaubas', 'bardiglio', 'carrara'], 1.9 * hash(row, k, 4)), undefined, 1, 0.3);
  return g.cut();
}

// ---------------------------------------------------------------- water
function currents(w: number, h: number): Piece[] {
  if (h > w) return currents(h, w).map(q => ({ s: q.s, p: q.p.map(([x, y]): P => [y, x]) }));
  const g = new Sheet(w, h), u = unit(w, h), band = 2.2 * u, long = 9 * u, S = h;
  // Whirls set where the eye wanders and not in a row. Between them the water runs in long bands that close up beside each one and open behind it.
  const n = Math.max(2, Math.round(w / h * 1.4)), posts: Post[] = Array.from({ length: n }, (_, i) => ({ x: -w / 2 + w * (i + 0.5 + 0.2 * (hash(i, 1) - 0.5)) / n, y: S * [-0.2, 0.2, -0.13, 0.24][i % 4], r: Math.min(S * (i % 2 ? 0.2 : 0.15), 0.36 * w / n) })), flow = past(posts);
  const swell = (x: number, y: number) => y + 0.085 * S * Math.sin(x / (0.36 * S) + 1.2 * Math.sin(y / S * 1.7));
  g.rows((x, y0) => {
    const y = swell(x, y0), i = posts.findIndex(p => Math.hypot(x - p.x, y - p.y) < p.r);
    // The arms of a whirl run in from its edge and lean the way it turns.
    if (i >= 0) { const p = posts[i], d = Math.hypot(x - p.x, y - p.y) / p.r, n = clamp(Math.round(p.r / Math.max(1, 0.85 * u)), 5, 9), a = Math.atan2(y - p.y, x - p.x) / 2 / Math.PI, arm = ((a * (i % 2 ? 1 : -1) + 0.34 * Math.log(d + 0.05) + 3) % 1) * n; return { row: 2000 + i * 100 + (d < 0.26 ? 99 : arm), along: d < 0.26 ? 0.4 : 0.4 }; }
    const [a, b] = flow(x, y); return { row: drift(b / band + 200, a / long), along: a / long };
  }, (x, _, row, k) => row >= 2000 ? row % 100 === 99 ? 'sodalite' : ['ocean', 'carrara', 'sodalite', 'jade', 'ocean', 'macaubas', 'sodalite', 'carrara', 'macaubas'][row % 100] : tone(['sodalite', 'ocean', 'ocean', 'macaubas', 'macaubas', 'jade', 'carrara', 'thassos'], 2.7 + 2.9 * Math.sin(row * 0.85 + x / (0.8 * S)) + (hash(row, k) - 0.5) * 2), undefined, 1, 0.3);
  return g.cut(0.65, 0.8);
}

function river(w: number, h: number): Piece[] {
  if (h > w) return river(h, w).map(q => ({ s: q.s, p: q.p.map(([x, y]): P => [y, x]) }));
  const g = new Sheet(w, h), u = unit(w, h), wave = Math.max(0.9 * w, 1.5 * h);
  const mid = (x: number) => 0.17 * h * Math.sin(x / wave * 2 * Math.PI + 0.7) + 0.05 * h * Math.sin(x / wave * 5 * Math.PI), half = (x: number) => h * (0.17 + 0.035 * Math.sin(x / wave * 7 + 1)), lean = (x: number) => (mid(x + 0.1) - mid(x - 0.1)) / 0.2;
  const off = (x: number, y: number) => (y - mid(x)) / Math.hypot(1, lean(x)) / half(x);
  // Pebbles are small beside the water and big away from it. Each is moved to the middle of its own ground a few times, so that they lie close.
  const at: { x: number; y: number; r: number; turn: number; long: number; s: string }[] = [], size = (x: number, y: number) => u * lerp(1.05, 2, smooth(1, 2.9, Math.abs(off(x, y))));
  for (let i = 0; i < 9000; i++) { const x = (hash(i, 1) - 0.5) * (w + 2), y = (hash(i, 2) - 0.5) * (h + 2), o = Math.abs(off(x, y)), r = size(x, y) * (0.8 + 0.45 * hash(i, 3)); if (o < 1 + 0.55 * r / half(x) || at.some(p => Math.hypot(p.x - x, p.y - y) < 0.93 * (p.r + r))) continue;
    at.push({ x, y, r, turn: Math.atan(lean(x)) + (hash(i, 5) - 0.5) * 1.1, long: 1.15 + 0.3 * hash(i, 6), s: o < 1.35 ? tone(['charcoal', 'bardiglio', 'emperador', 'verde'], hash(i, 7) * 3.4 - 0.2) : tone(['charcoal', 'bardiglio', 'carrara', 'crema', 'travertine', 'calacatta', 'rosa'], hash(i, 8) * 6.2) }); }
  g.pebbles(at, () => true);
  const rows = Math.max(5, Math.round(0.34 * h / (1.75 * u)));
  g.rows((x, y) => { const o = off(x, y); return Math.abs(o) > 1 ? null : { row: (o + 1) / 2 * rows + 0.42 * Math.sin(x / (5 * u) + o * 3) * (1 - o * o), along: x / (7.5 * u) }; },
    (x, y, row, k) => tone(['sodalite', 'ocean', 'macaubas', 'jade', 'thassos'], lerp(0.2, 2.9, Math.abs(off(x, y)) ** 1.4) + (hash(row, k) - 0.42) * 2), undefined, 1, 0.25);
  return g.cut(0.65, 0.8);
}

function waterfall(w: number, h: number): Piece[] {
  const g = new Sheet(w, h), u = unit(w, h), H = h / 2, pool = H - clamp(0.27 * h, 8, 0.6 * w), ledge = lerp(-H, pool, 0.44), W = Math.min(w, 1.1 * h);
  // Two drops, the lower one broader and a little to the side. The edges of the water wander as they do on rough rock.
  const lip = (x: number) => ledge + 0.9 * u * Math.sin(x / (4 * u)), mid = (y: number) => W * (y < ledge ? -0.09 : 0.03) + 0.7 * u * Math.sin(y / (5 * u));
  const half = (y: number) => { const low = y >= ledge, k = low ? (y - ledge) / (pool - ledge) : (y + H) / (ledge + H); return W * (low ? lerp(0.17, 0.215, k) : lerp(0.085, 0.13, k)) + 0.35 * u * Math.sin(y / (2.6 * u) + 1); };
  const off = (x: number, y: number) => Math.abs(x - mid(y)) - half(y);
  // Beds of limestone, thick and thin, that dip towards the water: wet and dark beside it, dry and pale away from it, with moss on the beds near the top of each drop.
  g.rows((x, y) => { const a = x / (7.5 * u); return { row: drift((y - 0.1 * Math.abs(x - mid(y)) + 0.9 * u * Math.sin(x / (6 * u) + y / (9 * u))) / (2.7 * u) + 200, a), along: a }; },
    (x, y, row, k) => { const dry = clamp(off(x, y) / (0.3 * W)), fall = y < ledge ? (y + H) / (ledge + H) : (y - ledge) / (pool - ledge), moss = 0.75 - 1.5 * fall - 0.5 * dry;
      return hash(row, k, 61) < moss ? tone(['verde', 'sage', 'verde'], hash(row, k, 62) * 2) : tone(['charcoal', 'emperador', 'travertine', 'crema', 'travertine'], lerp(0, 3.4, dry) + (hash(row, k) - 0.5) * 1.7); }, undefined, 1, 0.22);
  g.rows((x, y) => { if (y > pool) return null; const o = off(x, y), low = y >= lip(x); if (o > 0) return null; if (low && y < lip(x) + 1.7 * u) return { row: 650, along: x / (4.2 * u) }; // foam on the ledge
    const rows = low ? Math.max(5, Math.round(0.385 * W / (1.75 * u))) : Math.max(3, Math.round(0.215 * W / (1.75 * u))); return { row: (low ? 700 : 600) + clamp((x - mid(y)) / half(y) / 2 + 0.5, 0, 0.9999) * rows + 0.22 * Math.sin(y / (3.4 * u) + x / (1.3 * u)) * (1 - ((x - mid(y)) / half(y)) ** 2), along: y / (8.5 * u) }; },
    (_, __, row, k) => row === 650 ? 'thassos' : tone(['thassos', 'carrara', 'macaubas', 'thassos', 'jade', 'bardiglio'], hash(row, k, 5) * 5.4), undefined, 1, 0.12);
  // Rings run out from where the water lands; foam in the first one, depth in the last.
  const cx = mid(pool), r0 = half(pool) * 0.9, flat = Math.max(2.1, (w / 2 + Math.abs(cx)) / (H - pool));
  g.rows((x, y) => { if (y < pool) return null; const X = (x - cx) / flat, Y = (y - pool) * 1.15, d = Math.hypot(X, Y), a = Math.atan2(Y, X), from = r0 / flat; return d < from ? { row: 800 + Math.max(0, d - from + 3.4 * u) / (3.4 * u) * 0.99, along: a / Math.PI * 4 } : { row: 801 + (d - from) / (1.75 * u) * (1 + 0.1 * Math.sin(a * 5)), along: a * Math.max(1.2, d * 1.5 / (8 * u)) }; },
    (_, __, row, k) => row === 800 ? tone(['thassos', 'calacatta'], hash(k, 3)) : tone(['thassos', 'jade', 'macaubas', 'ocean', 'ocean', 'sodalite'], (row - 801) * 0.85 + (hash(row, k) - 0.5) * 1.7), undefined, 1, 0.2);
  return g.cut(0.6, 0.7);
}

// ---------------------------------------------------------------- the list
export type PictureArt = Omit<GeoArt, 'family' | 'make'> & { family: 'picture'; shelf: Shelf; /** The joint it is drawn for: a dark one that reads as the drawn line, or a pale one. */ line?: 'dark' | 'pale'; /** How many ways it can be drawn: another number is another drawing of the same kind. */ ways?: number;
  make: (w: number, h: number, way?: number) => InlayDesign };
const kept = new Map<string, Piece[]>();
export const art = (id: string, name: string, shelf: Shelf, suits: GeoArt['suits'], least: [number, number], words: string, draw: (w: number, h: number, way: number) => Piece[], more: Pick<PictureArt, 'line' | 'ways'> = {}): PictureArt =>
  ({ id, name, family: 'picture', shelf, words, suits, least, ...more, make: (w, h, way = 1) => {
    // Painting takes a few tenths of a second and the library, the picture of the chosen one and the layer all ask for the same, so the last ones are kept.
    const key = `${id} ${w} ${h} ${way}`, pieces = kept.get(key) ?? draw(w, h, way); kept.delete(key); kept.set(key, pieces);
    if (kept.size > 30) kept.delete(kept.keys().next().value!);
    return design(id, w, h, `${name}: ${words}`, pieces);
  } });
export const PICTURE_ART: PictureArt[] = [
  art('high-range', 'High range', 'sky', ['wall', 'panel'], [36, 30], 'Snowy peaks with a light and a dark side over green foothills and a still lake, for a range wall, a fireplace or a shower.', ranges),
  art('limestone-falls', 'Limestone falls', 'water', ['wall', 'panel'], [30, 36], 'White water that drops twice between mossy beds of limestone and rings out into a blue pool, best on a tall shower wall.', waterfall),
  art('eddies', 'Eddies', 'water', ['floor', 'wall'], [36, 36], 'Long bands of blue, green and white water that swell and narrow round a few slow whirls, for a shower floor or a wall.', currents),
  art('pebble-river', 'Pebble river', 'water', ['floor', 'wall'], [30, 30], 'A blue river that winds the long way between banks of fitted pebbles, small at the water and larger at the walls, for a shower floor or a hall.', river),
  art('birch-grove', 'Birch grove', 'leaves', ['wall', 'panel'], [30, 30], 'White birch trunks with dark marks before a green wood, for a tall shower wall or an entry.', birches),
  art('heron-reeds', 'Heron in the reeds', 'animals', ['wall', 'panel'], [30, 42], 'A gray heron standing in shallow water between reeds, in morning mist, for a shower wall or behind a tub.', heron),
  art('cranes', 'Cranes in flight', 'animals', ['wall', 'panel'], [36, 30], 'White cranes with black wing tips on their way across a blue evening sky, for a wide feature wall or a tall panel.', cranes),
  art('koi-current', 'Koi in the current', 'animals', ['floor', 'wall', 'panel'], [36, 30], 'Koi seen from above in dark water that parts round them, for a shower floor, an entry or a panel.', koi),
  art('hill-country-oak', 'Hill Country oak', 'leaves', ['wall', 'panel'], [36, 30], 'A broad live oak on a grassy rise with blue limestone hills behind it, for a range wall, a fireplace or a shower.', oak),
  art('moonrise', 'Moonrise', 'sky', ['wall', 'panel'], [30, 30], 'A full moon over dark hills, night air that flows round it and a path of light on the water, for a feature wall or a shower.', moonrise),
];
