// Changing what tiled surfaces wear: another tile, pattern or grout, on one surface or wherever the same one is, with its layout set right again.
// The picture trays of the app and the MCP tool `change_look` both go through here.
import { bounds } from './geometry.ts';
import { isTile, newId, type FieldLayer, type Job, type Material, type Pattern, type Surface } from './job.ts';
import { startsFor } from './outlets.ts';
import { levelPattern, round } from './repeats.ts';
import { repeatOf } from './rows.ts';
import { patternStart } from './starts.ts';
import { largestCuts } from './largest.ts';
import { withPattern } from './companions.ts';
import { isWall, lineUp, rowsWith } from './courses.ts';
import { floorsWith, runThrough, throughs } from './through.ts';
import { othersOf, sameFace, tilesOf } from './mix.ts';
import { likeSheet } from './sheets.ts';
import { newField } from './starter.ts';
import { findSurface } from './surface.ts';
import { SHAPE_WORDS, shapeFor } from './tileShape.ts';
import { tidy } from './units.ts';

/** L, a and b of a color, in which equal steps look about equally large (CIE 1976, daylight D65). */
export function lab(hex: string): [number, number, number] {
  const [r, g, b] = [1, 3, 5].map(i => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92; });
  const f = (t: number) => t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116;
  const x = f((0.4124 * r + 0.3576 * g + 0.1805 * b) / 0.9505), y = f(0.2126 * r + 0.7152 * g + 0.0722 * b), z = f((0.0193 * r + 0.1192 * g + 0.9505 * b) / 1.089);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
/** How different two colors look: about 2 is hard to see side by side, 100 is black beside white. */
export const colorGap = (a: string, b: string): number => { const [p, q] = [lab(a), lab(b)]; return Math.hypot(...p.map((v, i) => v - q[i])); };

/** The families a tile is looked for by. The borders between them are our own. */
export const FAMILIES = [['white', 'White', '#f6f5f1'], ['grey', 'Grey', '#a9abac'], ['warm', 'Cream and tan', '#dcc7a6'], ['brown', 'Brown', '#8a6a4b'], ['dark', 'Dark', '#34363a'], ['color', 'Colors', '#4f8f86']] as const;
export type ColorFamily = typeof FAMILIES[number][0];
export function familyOf(hex: string): ColorFamily {
  const [l, a, b] = lab(hex), strong = Math.hypot(a, b), turn = Math.atan2(b, a) * 180 / Math.PI;
  if (l < 32 && strong < 18) return 'dark';
  if (strong < (l > 88 ? 7 : 5)) return l > 88 ? 'white' : 'grey';
  return turn > 40 && turn < 105 && strong < 48 ? l > 66 ? 'warm' : 'brown' : 'color';
}

/** How a grout looks beside a tile. The limits are our own: under 10 the joints all but vanish, from 30 on they draw the pattern. */
export const GROUT_LOOKS = [['blend', 'Blends in', 10], ['soft', 'Shows softly', 30], ['strong', 'Draws the pattern', Infinity]] as const;
export type GroutLook = typeof GROUT_LOOKS[number][0];
export const groutLook = (tile: string, grout: string): GroutLook => { const gap = colorGap(tile, grout); return GROUT_LOOKS.find(([, , most]) => gap < most)![0]; };

/** Of these grouts, the one that comes nearest to a look beside a tile. */
export function groutFor<T extends { color: string | null }>(tile: string, look: GroutLook, from: T[], /** Between two tiles another tint is welcome; only how far apart they are counts. */ anyTint = false): T | null {
  const aim = { blend: 0, soft: 20, strong: 45 }[look]; // the middle of each range, and for the last enough to be seen from across a room
  // Lighter or darker is what makes a joint seen; a tint of its own makes it ugly: orange lines in a pale green wall. So a color that turns away from that of the tile, or is stronger, comes later. A quiet gray or white has no tint to clash.
  const [, p, q] = lab(tile), own = Math.hypot(p, q);
  const stray = (x: T) => { const [, a, b] = lab(x.color!), strong = Math.hypot(a, b); if (strong < 6) return 0; const along = own < 5 ? 0 : (a * p + b * q) / own, aside = own < 5 ? strong : Math.abs(a * q - b * p) / own; return Math.max(0, Math.hypot(aside, Math.max(0, along - own, -along)) - Math.max(6, own * 0.6)); }; // beside clay a sand joint is quiet, beside pale green it is not
  const off = (x: T) => Math.abs(colorGap(tile, x.color!) - aim) + (anyTint ? 0 : stray(x));
  return from.filter(x => x.color).toSorted((a, b) => off(a) - off(b))[0] ?? null;
}

/** Long tile is bowed, so its rows move no further than the job's own limit. */
export const easedRows = (job: Job, l: FieldLayer, tile: Material): FieldLayer =>
  l.pattern.type === 'running-bond' && Math.max(...tile.size) > job.rules.longTile + 0.01 && l.pattern.offset > job.rules.longOffset ? { ...l, pattern: { ...l.pattern, offset: job.rules.longOffset } } : l;

/** Small tile that comes on sheets lies as the sheet holds it: joints in line, unless its name says otherwise. */
const inLine = (m: Material) => m.shape === 'rectangle' && (m.pack.kind === 'sheet' || m.size[0] === m.size[1] && /\bmosaic\b/i.test(m.name)) && !/brick|offset|stagger|running|subway/i.test(m.name);
/** The pattern a tile is laid in when nobody says otherwise. */
export const usualPattern = (m: Material): Pattern['type'] => m.laidAs ? m.laidAs.pattern : inLine(m) ? 'grid' : m.shape === 'rectangle' ? 'running-bond' : m.shape === 'star' || m.shape === 'cross' ? 'star-cross' : m.shape as Pattern['type'];

/** The layers that are changed together with this one: those with the same main tile, or with the same grout. */
export const alikeLayers = (job: Job, l: FieldLayer, by: 'material' | 'grout'): FieldLayer[] => job.layers.filter((x): x is FieldLayer => x.type === 'field' && x[by] === l[by]);

export type Wear = { /** A tile, of the job or new to it. */ tile?: Material; pattern?: Pattern['type']; /** The same for a grout. */ grout?: Material };
export type Worn = { job: Job; /** What was changed. */ layers: string[]; /** Stand-ins made for sizes the pattern needs. */ added: Material[]; /** The pattern had to change, because the tile does not fit the one there was. */ pattern: Pattern['type'] | null };

/** A catalog name short enough for a button and a buying list: "Antico, travertine-look porcelain, Ivory, 12 x 24" is "Antico, Ivory, 12 x 24". What the maker's name says twice is said once: "Keystones, matte, hexagon mosaic, 2, Spa, 2 in mosaic" is "Keystones, hexagon mosaic, Spa, 2 in". */
export const shortName = (m: Material): string => {
  const parts = m.name.split(', '); if (!m.product || parts.length < 3) return m.name;
  const last = parts.at(-1)!, low = last.toLowerCase(), size = low.replace(/ mosaic$/, ''), all = parts.slice(1, -1), words = all.slice(1);
  // Every size or color the series comes in, the joint its maker counts with, where it may lie, and a size that stands at the end again.
  const kept = words.filter(x => !/^\d[^,]* and \d|^\d+\/\d+ in joint$|^for .*\b(floors?|walls?)\b/i.test(x) && !(/ and /.test(x) && x.split(' and ').some(y => parts.includes(y))) && x.toLowerCase() !== 'mosaic' && ![size, size.replace(/ in$/, '')].includes(x.toLowerCase().replace(/ in$/, '')) && x.toLowerCase() !== low);
  if (size === 'pattern' && kept.length) return [parts[0], ...kept].join(', ');
  return [parts[0], ...kept, kept.some(x => / mosaic$/i.test(x)) ? last.replace(/ mosaic$/i, '') : last].join(', ');
};
/** The words of a name that say which tile it is: not the bare shape or "tile". */
const telling = (s: string) => s.toLowerCase().match(/[a-z]{3,}|\d+ ?x ?\d+/g)?.filter(w => !['tile', 'field', 'wall', 'floor'].includes(w)) ?? [];
/** A layer that was named after its tile gets the name of the new one; a name somebody gave it stays. */
const renamed = (name: string, old: Material, tile: Material): string => { const was = telling(old.name); return old !== tile && telling(name).some(w => was.includes(w)) ? shortName(tile) : name; };

/** Layers named after the tile they had get the name of the one that took its place, however that came about; a name that somebody gave stays. */
export function namedNow(was: Job, now: Job): Job {
  const layers = now.layers.map(l => { const had = l.type === 'field' && was.layers.find(x => x.id === l.id); if (!had || had.type !== 'field' || had.name !== l.name || l.type !== 'field') return l; const old = was.materials.find(m => m.id === had.material), tile = now.materials.find(m => m.id === l.material); return old && tile && old.name !== tile.name ? { ...l, name: renamed(l.name, old, tile) } : l; });
  return layers.some((l, i) => l.name !== now.layers[i].name) ? { ...now, layers } : now;
}

/** Changes the tile, pattern or grout of layers of field tile. Where the size or pattern changes, each is started again where the fewest narrow cuts are
 *  left (`settle: false` keeps the old start, which is quicker and good enough to look at), and rows meet round the corners. Throws, in words, when it cannot be laid. */
export function wear(start: Job, ids: string[], what: Wear, settle = true): Worn {
  const have = new Set(start.materials.map(m => m.id)), added: Material[] = [], fresh = new Set<string>();
  let job: Job = { ...start, materials: [...start.materials, ...[what.tile, what.grout].filter((m): m is Material => m !== undefined && !have.has(m.id))] }, turned: Pattern['type'] | null = null;
  for (const id of ids) {
    const was = job.layers.find((l): l is FieldLayer => l.id === id && l.type === 'field');
    if (!was) throw new Error(`“${id}” is not a layer of field tile.`);
    const old = job.materials.find(m => m.id === was.material)!, tile = what.tile ?? old;
    let l = what.grout ? { ...was, grout: what.grout.id } : was;
    // Tile made for one pattern brings that along, and what takes its place goes back to its own usual one.
    const wanted = what.pattern ?? (tile !== old && (tile.laidAs || old.laidAs) ? usualPattern(tile) : was.pattern.type), only = wanted === was.pattern.type && !(tile !== old && (tile.laidAs?.other || old.laidAs?.other));
    if (only && sameFace(old, tile)) l = { ...l, material: tile.id, ...tile === old ? {} : { soldAs: null, ...likeSheet(tile) } };
    else {
      const lay = (type: Pattern['type']) => { const made = withPattern(job, { ...l, material: tile.id, ...tile === old ? {} : likeSheet(tile) }, type); return made && (what.tile === undefined || lies(made.layer, tile)) ? made : null; };
      // A tile somebody chose is laid as it is: a pattern that would need it in another size gives way.
      let made = shapeFor(wanted) === tile.shape ? lay(wanted) : null;
      if (!made && what.pattern) made = what.tile ? null : lay(wanted);
      if (!made) {
        if (what.pattern) throw new Error(`${tile.name} does not fit this pattern. Choose another, or a ${SHAPE_WORDS[shapeFor(what.pattern) as keyof typeof SHAPE_WORDS] ?? 'tile'} of the size it needs.`);
        made = lay(usualPattern(tile));
        if (!made) throw new Error(`${tile.name} cannot be laid as field tile.`);
      }
      l = made.layer;
      if (!what.pattern && l.pattern.type !== was.pattern.type) turned = l.pattern.type;
      // The same pattern keeps how far its rows move and the angle of its ends.
      if (l.pattern.type === was.pattern.type && !('others' in l.pattern)) l = { ...l, pattern: was.pattern };
      l = easedRows(job, l, job.materials.find(m => m.id === l.material) ?? made.added.find(m => m.id === l.material)!);
      job = { ...job, materials: [...job.materials, ...made.added] }; added.push(...made.added); fresh.add(id);
    }
    l = { ...l, name: renamed(l.name, old, job.materials.find(m => m.id === l.material)!) };
    job = { ...job, layers: job.layers.map(x => x.id === id ? l : x) };
    if (fresh.has(id) && settle) job = settled(job, id);
  }
  return { job: fresh.size && settle ? throughRooms(meeting(job, [...fresh]), [...fresh]) : job, layers: ids, added, pattern: turned };
}
/** Whether a tile that was chosen is in the layer: as its own tile, or as the cross between its stars. */
const lies = (l: FieldLayer, tile: Material): boolean => l.material === tile.id || tile.shape === 'cross' && othersOf(l.pattern).includes(tile.id);
function settled(job: Job, id: string): Job {
  const l = job.layers.find(x => x.id === id) as FieldLayer, [best] = startsFor(job, l);
  return best ? { ...job, layers: job.layers.map(x => x === l ? { ...l, origin: [tidy(best.origin[0]), tidy(best.origin[1])] } : x) } : job;
}
/** Rows meet round the corners of a room, starting from the widest of the walls that were changed. */
export function meeting(job: Job, ids: string[]): Job {
  const wide = (s: Surface) => { const b = bounds([s.outline]); return b.x1 - b.x0; }, on = (id: string) => findSurface(job, id);
  const walls = job.layers.filter(l => ids.includes(l.id) && isWall(on(l.surface))).sort((p, q) => wide(on(q.surface)) - wide(on(p.surface)));
  if (walls.length < 2) return job;
  // Tile without straight rows has no level joint to go by: its walls get their best start together, at one height.
  let next: Job = { ...job, layers: lineUp(job, walls[0]) };
  const done = new Set<string>();
  for (const w of walls) if (w.type === 'field' && !done.has(w.id)) { const group = round(next, next.layers.find(l => l.id === w.id) as FieldLayer); group.forEach(g => done.add(g.id)); if (group.length > 1) next = patternStart(next, w.id, 'all')?.job ?? next; }
  return next;
}

/** Tile that is said to go on into the next room runs on through the doorways: from a floor that was laid before, or with the start that is best for all of the new ones. */
function throughRooms(job: Job, ids: string[]): Job {
  const ways = throughs(job); if (!ways.length) return job;
  let next = job; const done = new Set<string>();
  for (const id of ids) {
    if (done.has(id) || !next.layers.some(l => l.id === id && l.type === 'field' && !l.region)) continue;
    const own = floorsWith(next, id, ways); own.forEach(l => done.add(l.id)); if (own.length < 2) continue;
    const old = own.find(l => !ids.includes(l.id)); next = old ? runThrough(next, old.id, ways) : largestCuts(next, [id])?.job ?? runThrough(next, id, ways);
  }
  return next;
}
/** Rows that meet round the corners of a room, and from floor to floor through its doorways. */
export const joining = (job: Job, ids: string[]): Job => throughRooms(joinWalls(job, ids), ids);
/** As `meeting`, but what was laid before stays where it is, with the cuts and niches that were settled on it: the rows of the new tile go up or down to meet it. */
function joinWalls(job: Job, ids: string[]): Job {
  const next = meeting(job, ids), at = (j: Job, id: string) => (j.layers.find(l => l.id === id) as FieldLayer).origin, stirred = job.layers.some(l => l.type === 'field' && !ids.includes(l.id) && at(next, l.id).some((v, i) => v !== l.origin[i]));
  if (!stirred) return next;
  let now = job; const done = new Set<string>();
  for (const id of ids) {
    const l = now.layers.find(x => x.id === id); if (!l || l.type !== 'field' || done.has(id)) continue;
    // Stars and scales have no rows: the new ones take the height of the same pattern beside them, such as those of the wall round a niche.
    const like = repeatOf(now, l) ? [] : round(now, l), first = like.find(x => !ids.includes(x.id)); if (first) { const met = levelPattern(now, first); like.forEach(x => done.add(x.id)); now = { ...now, layers: now.layers.map((x, i) => ids.includes(x.id) ? met[i] : x) }; continue; }
    const own = rowsWith(now, l), old = own.filter(x => !ids.includes(x.layer.id)).sort((a, b) => Math.abs(a.up) - Math.abs(b.up))[0]; own.forEach(x => done.add(x.layer.id));
    if (old) { const up = new Map(rowsWith(now, old.layer).filter(x => ids.includes(x.layer.id)).map(x => [x.layer.id, x.up])); now = { ...now, layers: now.layers.map(x => x.type === 'field' && up.has(x.id) ? { ...x, origin: [x.origin[0], tidy(x.origin[1] + up.get(x.id)!)] } : x) }; }
    else now = meeting(now, own.map(x => x.layer.id));
  }
  return now;
}

/** Lays a tile on a surface that has none, behind anything that is there, with the grout given. */
export function wearFirst(job: Job, surface: string, tile: Material, grout: Material, settle = true): Worn {
  if (!isTile(tile)) throw new Error(`${tile.name} is not a tile.`);
  const s = findSurface(job, surface), mortar = job.layers.at(-1)?.mortar ?? null, id = newId(`${s.name.slice(0, 40)} tile`, job.layers.map(l => l.id)), have = new Set(job.materials.map(m => m.id));
  const start = { ...job, materials: [...job.materials, ...[tile, grout].filter(m => !have.has(m.id))] }, made = withPattern(start, { ...newField(id, 'Field tile', surface, tile.id, grout.id), mortar }, usualPattern(tile));
  if (!made || !lies(made.layer, tile)) throw new Error(`${tile.name} cannot be laid as field tile.`);
  const first = job.layers.findIndex(l => l.surface === surface), at = first < 0 ? job.layers.length : first;
  const next = { ...start, materials: [...start.materials, ...made.added], layers: [...job.layers.slice(0, at), easedRows(job, made.layer, made.layer.material === tile.id ? tile : [...start.materials, ...made.added].find(m => m.id === made.layer.material)!), ...job.layers.slice(at)] };
  return { job: settle ? settled(next, id) : next, layers: [id], added: made.added, pattern: null };
}

/** The materials of the job that some layer uses as tile or grout. */
export const wornNow = (job: Job): Set<string> => new Set(job.layers.flatMap(l => l.type === 'field' ? [...tilesOf(l), l.grout] : [l.grout]));
