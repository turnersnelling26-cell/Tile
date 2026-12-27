// The round after the first, worked out from what the customer said: each new design takes one they liked and changes one thing in it, another thing each time.
// What they named as good stays, what they named as doubtful changes, and their own words (“darker”, “calmer”) come first. No design they have seen is touched.
import { addChoice, changeChoice, designs, openChoice, type Design } from './choices.ts';
import { narrowPieces } from './checks.ts';
import { useProduct, type Catalog } from './products.ts';
import { colorKey, photographed } from './looks.ts';
import { firstRound } from './firstRound.ts';
import { groutLineFor, isGray, refusesGray, sealantToMatch } from './grouts.ts';
import type { FieldLayer, Job, Material } from './job.ts';
import { largestCuts } from './largest.ts';
import { cover } from './lay.ts';
import { leadOf, carry, type Carry } from './roomIdea.ts';
import { colorWords, openAsk, withAsk, type Said } from './said.ts';
import { candidates, suits, type Cand } from './suggest.ts';
import { tryLayout } from './findings.ts';
import { materialWarnings } from './checks.ts';
import { recipeFor, recompose, type Composition } from './compose.ts';
import { alikeLayers, colorGap, groutFor, groutLook, joining, lab, namedNow, wear } from './wear.ts';

export type Next = { name: string; /** What stayed and what is new, in a sentence. */ note: string; /** The design it comes from; null for one that is new altogether. */ from: string | null; job: Job };
/** What the words ask for. The borders and the words are our own. */
export type Wanted = { light: -1 | 0 | 1; warm: -1 | 0 | 1; loud: -1 | 0 | 1; size: -1 | 0 | 1 };
const either = (text: string, less: RegExp, more: RegExp): -1 | 0 | 1 => { const a = less.test(text), b = more.test(text); return a === b ? 0 : a ? -1 : 1; };
export function wantedOf(text: string): Wanted {
  // “Not so dark” and “less busy” ask for the other.
  const t = text.toLowerCase().replace(/\b(?:not (?:so|as|too|quite so)|less|too|a bit too|a little too)\s+(dark|deep|light|pale|bright|white|warm|cool|cold|busy|loud|bold|calm|plain|quiet|boring|small|tiny|large|big)\b/g, (_, w: string) => ({ dark: 'lighter', deep: 'lighter', light: 'darker', pale: 'darker', bright: 'darker', white: 'darker', warm: 'cooler', cool: 'warmer', cold: 'warmer', busy: 'calmer', loud: 'calmer', bold: 'calmer', calm: 'bolder', plain: 'bolder', quiet: 'bolder', boring: 'bolder', small: 'larger tile', tiny: 'larger tile', large: 'smaller tile', big: 'smaller tile' })[w]!);
  return { light: either(t, /\b(darker|deeper|dark|deep|moody|richer)\b/, /\b(lighter|brighter|paler|light|bright|airy|whiter)\b/), warm: either(t, /\b(cooler|cool|fresher)\b/, /\b(warmer|warm|co[sz]ier|co[sz]y)\b/), loud: either(t, /\b(calmer|calm|quieter|quiet|simpler|simple|plainer|softer)\b/, /\b(bolder|bold|braver|livelier|more pattern|more interesting|special)\b/),
    size: either(t, /\bsmall(?:er)?\b[^.,;]*\b(tiles?|pieces?)\b|\bsmaller\b/, /\b(?:larger|bigger|large|big)\b[^.,;]*\b(tiles?|pieces?)\b|\blarger\b/) };
}

const chroma = (hex: string) => { const [, a, b] = lab(hex); return Math.hypot(a, b); }, turn = (p: string, q: string) => { const h = (x: string) => { const [, a, b] = lab(x); return Math.atan2(b, a) * 180 / Math.PI; }, d = Math.abs(h(p) - h(q)) % 360; return Math.min(d, 360 - d); };
/** Colors read from pictures before those that only a name tells. */
const unsure = (x: Cand) => photographed(colorKey(x.p, x.i)) ? 0 : 9;
type Source = { d: Design; job: Job; said: Said; walls: string[]; /** Everything that wears the tile of the walls, a niche too. */ ids: string[]; tile: Material; cand: Cand | null; /** Its walls are a picture of many tones, which another tile would spoil. */ composed: boolean };
type Made = { job: Job; name: string; note: string } | null;

export function nextRound(job: Job, c: Catalog, count = 3): { made: Next[]; notes: string[] } {
  const all = candidates(c), choices = job.choices ?? [], list = designs(job), ask = openAsk(job)?.words ?? '', saidOf = (id: string) => choices.find(x => x.id === id)?.said;
  const by = (a: Said['answer']) => list.filter(d => saidOf(d.id)?.answer === a && d.job.layers.length), loved = by('love'), liked = (loved.length ? loved : by('maybe')).slice(-3), refused = by('no'), made: Next[] = [], notes: string[] = [];
  const cands = new Map(all.map(x => [`${x.p.id}/${x.i.sku ?? ''}`, x])), noGray = refusesGray(job);
  /** For whoever wants no gray, the floor under the same walls is not gray either. */
  const mild: Catalog = noGray ? { ...c, products: c.products.map(p => p.kind === 'tile' || p.kind === 'mosaic' || p.kind === 'grout' ? { ...p, items: p.items.filter(i => !grayish(cands.get(`${p.id}/${i.sku ?? ''}`)?.m.color ?? i.color)) } : p) } : c;
  const read = (d: Design): Source | null => {
    try { const walls = leadOf(d.job).surfaces, first = d.job.layers.find((l): l is FieldLayer => l.type === 'field' && !l.region && l.surface === walls[0]); if (!first) return null;
      const tile = d.job.materials.find(m => m.id === first.material)!; return { d, job: d.job, said: saidOf(d.id)!, walls, ids: alikeLayers(d.job, first, 'material').map(l => l.id), tile, cand: cands.get(`${tile.product}/${tile.sku ?? ''}`) ?? null, composed: (d.job.composed ?? []).some(r => r.surfaces.some(s => walls.includes(s))) || alikeLayers(d.job, first, 'material').some(l => l.swaps.length > 0) };
    } catch { return null; } };
  const from = liked.flatMap(d => read(d) ?? []), wanted = (s: Source): Wanted => { const own = wantedOf(ask), note = wantedOf(s.said.note); return { light: own.light || note.light, warm: own.warm || note.warm, loud: own.loud || note.loud, size: own.size || note.size }; };
  /** Colors they turned down for their color. */
  const noColor = refused.filter(d => { const a = saidOf(d.id)!.about; return !a.length || a.includes('color'); }).flatMap(d => read(d)?.tile.color ?? []);
  const narrow = (j: Job, on: string[]) => on.reduce((n, id) => { const s = j.surfaces.find(s => s.id === id)!, { layout } = tryLayout(j, s); return n + (layout ? narrowPieces(j, layout).length : 0); }, 0), on = (j: Job, ids: string[]) => [...new Set(j.layers.filter(l => ids.includes(l.id)).map(l => l.surface))];
  const faces = (s: Source) => s.job.surfaces.filter(x => on(s.job, s.ids).includes(x.id));

  /** The same walls in another tile, with a grout that shows as much as it did. */
  const wearing = (s: Source, x: Cand): Job | null => {
    const was = s.job, used = useProduct(was, c, x.p, x.i), tile = used.job.materials.find(m => m.id === used.id)!, l = was.layers.find((l): l is FieldLayer => l.id === s.ids[0])!, grout = was.materials.find(m => m.id === l.grout)!;
    let now = used.job, g: Material | undefined; const line = groutLineFor(now, c, l.joint, grout.product), items = line?.items.filter(i => i.color && !(noGray && isGray(i))) ?? [], hit = line && groutFor(tile.color, (was => was === 'strong' && x.m.shape !== s.tile.shape ? 'soft' : was)(groutLook(s.tile.color, grout.color)) /* a line that draws stars cuts bricks up */, items);
    if (hit) { const got = useProduct(now, c, line!, hit); now = got.job; g = now.materials.find(m => m.id === got.id); }
    // A star comes with the cross of its own color, or not at all: the old cross beside it would be another design.
    const had = l.pattern.type === 'star-cross' ? was.materials.find(m => (l.pattern as { others: string[] }).others.includes(m.id)) : undefined, cross = x.m.shape === 'star' ? all.find(y => y.m.shape === 'cross' && y.series === x.series && y.called === x.called && y.m.finish === x.m.finish && (!had || Math.abs(y.m.size[0] - had.size[0]) < 1.5)) : undefined; if (x.m.shape === 'star' && !cross) return null;
    try { const worn = wear(now, s.ids, { tile, grout: g }); if (worn.added.some(m => !m.product && m.shape !== 'cross')) return null; now = worn.job; } catch { return null; }
    if (cross) {
      // A cross is brought into a job together with a star of its series, which is not wanted here.
      const got = useProduct(now, c, cross.p, cross.i).job, id = got.materials.findLast(m => m.product === cross.p.id && m.sku === (cross.i.sku ?? ''))?.id; if (!id) return null;
      const layers = got.layers.map(l => s.ids.includes(l.id) && l.type === 'field' && l.pattern.type === 'star-cross' ? { ...l, pattern: { ...l.pattern, others: [id] } } : l), used = JSON.stringify(layers), have = new Set(was.materials.map(m => m.id));
      now = { ...got, layers, materials: got.materials.filter(m => have.has(m.id) || used.includes(`"${m.id}"`) || m.type !== 'tile') };
    }
    return finish(was, now, s.ids, s);
  };
  /** Sealant, names and wider cuts at the ends; null where it leaves more narrow cuts than a setter would accept, or a tile its maker does not allow there. */
  function finish(was: Job, now: Job, ids: string[], s: Source): Job | null {
    const places = on(now, ids), before = narrow(was, on(was, s.ids)), wider = largestCuts(now, ids)?.job; if (wider && narrow(wider, places) <= narrow(now, places)) now = wider;
    if (narrow(now, places) > Math.max(before, 4)) return null; if (places.some(id => materialWarnings(now, id).some(w => w.unsuitable))) return null;
    return namedNow(was, sealantToMatch(now, c, ids).job);
  }
  const like = (s: Source, x: Cand) => !!s.cand && x.m.shape === s.tile.shape && x.small === s.cand.small && !x.m.laidAs === !s.tile.laidAs && Math.abs(x.long - s.cand.long) < 0.4 && Math.abs(x.wide - s.cand.wide) < 0.4 && suits(s.job, faces(s), x);
  const shown = new Set(list.flatMap(d => read(d)?.tile ?? []).map(m => `${m.product}/${m.sku ?? ''}`)), fresh = (x: Cand) => !shown.has(`${x.p.id}/${x.i.sku ?? ''}`) && !made.some(n => n.job.materials.some(m => m.product === x.p.id && m.sku === (x.i.sku ?? '') && n.job.layers.some(l => l.type === 'field' && l.material === m.id && on(n.job, [l.id]).some(id => /wall/i.test(id)))));
  const pickOne = (from: Cand[], score: (x: Cand) => number): Cand | null => from.map(x => ({ x, n: score(x) + unsure(x) })).sort((a, b) => a.n - b.n)[0]?.x ?? null;

  const floored = (s: Source) => s.job.layers.some(l => s.job.surfaces.find(x => x.id === l.surface)?.type === 'floor');
  // ---- What can change, one at a time ----
  /** A wall whose color changes on its way up: the deep part climbs higher, or stays lower. */
  const climb = (s: Source, w: Wanted): Made => {
    const was = recipeFor(s.job, s.walls), tone = was?.paint.length === 1 ? was.paint[0].tone : undefined; if (!was || !tone) return null; const more = w.light <= 0;
    try { const now = recompose(s.job, { surfaces: was.surfaces, paint: [{ ...was.paint[0], tone: more ? `clamp((${tone}) * 0.74, 0, 1)` : `clamp(0.3 + (${tone}) * 0.7, 0, 1)` }] as Composition['paint'] }).job; return { job: now, name: more ? 'The same, with the deep color climbing higher' : 'The same, with more of the pale tile', note: `The tile is that of ${s.d.letter}. ${more ? 'The dark part takes more of the wall and turns pale only near the top.' : 'The dark part stays near the foot, and the room looks lighter.'}` }; } catch { return null; }
  };
  const shade = (s: Source, w = wanted(s)): Made => {
    if (s.composed) return climb(s, w); if (!s.cand) return null; const [l, a, b] = lab(s.tile.color), strong = chroma(s.tile.color), other = s.said.answer !== 'love' && s.said.about.includes('color') && !w.light && !w.warm;
    const step = w.light || (l > 72 ? -1 : l < 32 ? 1 : -1), aim = [l + (w.warm && !w.light ? 0 : step * 15), a + w.warm * 5, b + w.warm * 11];
    const x = pickOne(all.filter(x => like(s, x) && fresh(x) && (other ? colorGap(x.m.color, s.tile.color) > 24 && chroma(x.m.color) > 6 : colorGap(x.m.color, s.tile.color) > 8 && (strong < 9 ? chroma(x.m.color) < 5 || chroma(x.m.color) < 15 && lab(x.m.color)[2] > 2 && lab(x.m.color)[1] < 6 || from.some(o => o !== s && chroma(o.tile.color) > 9 && turn(o.tile.color, x.m.color) < 25) : chroma(x.m.color) < 9 || turn(x.m.color, s.tile.color) < 40) && (!w.light || Math.sign(lab(x.m.color)[0] - l) === w.light)) && !noColor.some(n => colorGap(n, x.m.color) < 14) && !(noGray && chroma(x.m.color) < 5 && lab(x.m.color)[0] < 84)),
      x => { const [p, q, r] = lab(x.m.color); return (other ? 0 : Math.hypot((p - aim[0]) * 0.8, q - aim[1], r - aim[2])) + (x.series === s.cand!.series ? -8 : 0) + (x.kind === s.cand!.kind ? -4 : 6) + (x.m.finish === s.tile.finish ? -2 : 4); });
    if (!x || !other && colorGap(x.m.color, s.tile.color) > 45) return null; const now = wearing(s, x); if (!now) return null; const [p] = lab(x.m.color), warm = lab(x.m.color)[2] - b;
    const how = other ? 'another color' : p < l - 6 ? 'a deeper shade' : p > l + 6 ? 'a lighter shade' : warm > 3 ? 'a warmer shade' : warm < -3 ? 'a cooler shade' : 'a neighboring shade';
    return { job: now, name: `The same in ${colorWords(x.m.color)}`, note: `Laid just like ${s.d.letter}, in ${how}: ${x.called}, ${x.series.split('/')[1]}. ${floored(s) ? 'Floor, metal and layout stay.' : 'Everything else stays.'}` };
  };
  const pattern = (s: Source, w = wanted(s)): Made => {
    if (s.composed || s.tile.shape !== 'rectangle' || s.tile.laidAs || s.cand?.small) return null; const l0 = s.job.layers.find((l): l is FieldLayer => l.id === s.ids[0])!, [a, b] = s.tile.size, r = Math.max(a, b) / Math.min(a, b), flat = b > a ? 90 : 0; // the turn that lays its long side level
    const now = l0.pattern.type === 'herringbone' ? 'herringbone' : l0.pattern.type === 'grid' ? 'straight' : 'offset', level = Math.abs(((l0.rotationDeg - flat) % 180 + 180) % 180) < 1;
    const ways: { is: string; words: string; loud: number; pattern: 'grid' | 'running-bond' | 'herringbone'; offset?: number; turned: number }[] = r > 1.4 ? [
      ...Math.abs(r - Math.round(r)) < 0.04 && r > 1.9 ? [{ is: 'herringbone', words: 'in herringbone', loud: 2, pattern: 'herringbone' as const, turned: 45 }] : [],
      { is: 'straight/up', words: 'on end, joint above joint', loud: 0, pattern: 'grid', turned: flat + 90 }, { is: 'offset/up', words: 'on end, every second column moved by half', loud: 1, pattern: 'running-bond', offset: 0.5, turned: flat + 90 }, { is: 'offset/level', words: 'in level rows, moved by half', loud: 1, pattern: 'running-bond', offset: 0.5, turned: flat }]
      : [{ is: 'offset/level', words: 'in rows moved by half', loud: 1, pattern: 'running-bond', offset: 0.5, turned: 0 }, { is: 'straight/level', words: 'in a straight grid', loud: 0, pattern: 'grid', turned: 0 }];
    const mine = now === 'herringbone' ? now : `${now}/${level ? 'level' : 'up'}`, at = ways.find(x => x.is === mine)?.loud ?? 1;
    for (const x of ways.filter(x => x.is !== mine).sort((p, q) => w.loud ? w.loud * (q.loud - p.loud) : Math.abs(q.loud - at) - Math.abs(p.loud - at))) {
      let j = s.job; const ids: string[] = [];
      try { for (const id of s.ids) { const l = j.layers.find((l): l is FieldLayer => l.id === id)!; if (l.region) continue; const made = cover(j, j.surfaces.find(y => y.id === l.surface)!, s.tile, { grout: l.grout, joint: l.joint, pattern: x.pattern, turned: x.turned, ...x.offset ? { offset: x.offset } : {} }); if (made.added.some(m => !m.product)) throw new Error('a size nobody sells'); j = made.job; ids.push(made.id); } j = joining(j, ids); } catch { continue; }
      const done = finish(s.job, j, ids.filter(id => j.layers.some(l => l.id === id)), s); if (done) return { job: done, name: `The same tile ${x.words}`, note: `${floored(s) ? 'Tile, grout, floor and metal' : 'Tile and grout'} are those of ${s.d.letter}; only the way it is laid is new: ${x.words}.` };
    }
    return null;
  };
  const room = (s: Source, w = wanted(s)): Made => {
    const floors = (j: Job) => j.layers.flatMap(l => l.type === 'field' && j.surfaces.some(x => x.id === l.surface && x.type === 'floor') ? [l.material] : []), had = floors(s.job).map(id => s.job.materials.find(m => m.id === id)!), bright = had.length ? lab(had[0].color)[0] : 50;
    if (!had.length) return null; const order: Carry[] = w.light < 0 ? ['deep', 'calm'] : w.light > 0 ? ['light', 'calm'] : bright > 70 ? ['deep', 'calm'] : ['light', 'calm'];
    for (const way of order) try {
      const lead = leadOf(s.job, s.walls), got = carry(s.job, mild, way, lead, ['walls']), floor = floors(got.job).map(id => got.job.materials.find(m => m.id === id)!)[0]; if (!floor || colorGap(floor.color, had[0].color) < 9 || w.light && Math.sign(lab(floor.color)[0] - bright) !== w.light) continue;
      if (got.job.surfaces.some(x => materialWarnings(got.job, x.id).some(y => y.unsuitable) && !materialWarnings(s.job, x.id).some(y => y.unsuitable))) continue;
      return { job: namedNow(s.job, got.job), name: `The same walls over a ${colorWords(floor.color)} floor`, note: `The walls are those of ${s.d.letter}. New: the floor and what goes with it, ${lab(floor.color)[0] < bright ? 'darker, so that the room feels deeper' : 'paler, so that the room feels larger'}.` };
    } catch { /* another way */ }
    return null;
  };
  const touch = (s: Source, w = wanted(s)): Made => {
    if (s.composed || !s.cand) return null; const [, , ] = lab(s.tile.color), area = s.cand.long * s.cand.wide;
    const x = pickOne(all.filter(x => fresh(x) && !x.small && !hasPicture(x) && x.series !== s.cand!.series && (x.kind === s.cand!.kind || x.kind === 'handmade' || x.kind === 'plain') /* a glaze does not become wood or concrete */ && ['rectangle', 'picket', 'fish-scale', 'hexagon', 'star'].includes(x.m.shape) && (x.kind !== s.cand!.kind || x.m.shape !== s.tile.shape || !!x.m.bumps !== !!s.tile.bumps || w.size !== 0) && colorGap(x.m.color, s.tile.color) < 11 && x.long < 17 && (!w.size || Math.sign(x.long * x.wide - area) === w.size && (w.size < 0 ? x.long * x.wide < area * 0.7 : x.long * x.wide > area * 1.4)) && suits(s.job, faces(s), x)),
      x => colorGap(x.m.color, s.tile.color) * 1.6 + (x.kind === 'handmade' || x.m.bumps ? -3 : 0) + (x.m.shape !== s.tile.shape ? -2 : 0));
    const now = x && wearing(s, x); if (!x || !now) return null; const shape = { 'fish-scale': 'fish scale', picket: 'pickets', hexagon: 'hexagons', star: 'star and cross' }[x.m.shape as string], how = shape ? `as ${shape}` : x.m.bumps ? 'with a relief' : x.kind === 'handmade' ? 'in handmade tile' : w.size < 0 ? 'in smaller tile' : w.size > 0 ? 'in larger tile' : x.m.finish === 'gloss' ? 'in a glossy glaze' : 'in a matte tile';
    return { job: now, name: `The same color ${how}`, note: `${floored(s) ? 'Color, floor and metal are those' : 'The color is that'} of ${s.d.letter}. New is the tile: ${x.series.split('/')[1]}, ${x.called}.` };
  };
  const lines = (s: Source, w = wanted(s)): Made => {
    const l = s.job.layers.find((l): l is FieldLayer => l.id === s.ids[0])!, grout = s.job.materials.find(m => m.id === l.grout)!, skin = s.composed ? leadOf(s.job, s.walls).mean : s.tile.color, was = groutLook(skin, grout.color), to = w.loud > 0 || was === 'blend' && !w.loud ? 'soft' : 'blend'; if (to === was || to === 'blend' && lab(skin)[0] > 84 && !s.composed) return null; // pale tile in pale grout is a bare wall
    const line = groutLineFor(s.job, c, l.joint, grout.product), hit = line && groutFor(skin, to, line.items.filter(i => i.color && !(noGray && isGray(i)))); if (!hit) return null; const got = useProduct(s.job, c, line!, hit), g = got.job.materials.find(m => m.id === got.id)!; if (colorGap(g.color, grout.color) < 6) return null;
    try { const ids = alikeLayers(got.job, l, 'grout').map(x => x.id), now = wear(got.job, ids, { grout: g }).job; return { job: sealantToMatch(now, c, ids).job, name: to === 'blend' ? 'The same with quieter joints' : 'The same with joints that show', note: `Everything is as in ${s.d.letter}, only the grout is new. ${to === 'blend' ? 'The lines step back and the wall reads as one color.' : 'The lines draw every tile.'}` }; } catch { return null; }
  };
  /** Two they liked in one: the tile of the first, laid the way of the second. */
  const both = (s: Source, o: Source): Made => {
    if (s.composed || o.composed || s.tile.product === o.tile.product && s.tile.sku === o.tile.sku || !o.cand || !s.cand) return null;
    // In the form of the second, the color of the first.
    const x = pickOne(all.filter(x => like(o, x) && fresh(x) && !hasPicture(x)), x => colorGap(x.m.color, s.tile.color) + (x.kind === s.cand!.kind ? -3 : 0)); if (!x || colorGap(x.m.color, s.tile.color) > 13 || colorGap(x.m.color, o.tile.color) < 10) return null;
    const now = wearing(o, x); return now && { job: now, name: `The color of ${s.d.letter}, laid like ${o.d.letter}`, note: `Two they liked in one: ${colorWords(x.m.color)} as in ${s.d.letter}, in the shape and laying of ${o.d.letter}.` };
  };

  const steps = { color: shade, pattern, tile: touch, grout: lines, floor: room } as const, orderOf = (s: Source): (keyof typeof steps)[] => {
    const w = wanted(s), about = new Set(s.said.about.map(a => a === 'niche' || a === 'metal' ? 'floor' as const : a)), keep = s.said.answer === 'love', rank = (k: keyof typeof steps) => (about.has(k) ? keep ? 6 : -6 : 0) + (k === 'color' && (w.light || w.warm) ? -9 : 0) + (k === 'pattern' && w.loud ? -8 : 0) + (k === 'grout' ? w.loud < 0 ? -2 : 9 : 0) + (k === 'tile' && w.size ? -9 : 0) + ['color', 'floor', 'pattern', 'tile', 'grout'].indexOf(k) * 0.5;
    return (Object.keys(steps) as (keyof typeof steps)[]).sort((a, b) => rank(a) - rank(b)); };
  const add = (s: Source | null, m: Made) => { if (!m || made.length >= count) return false; const same = made.filter(x => x.name === m.name || x.name.startsWith(`${m.name} (`)).length; made.push({ ...m, name: same ? `${m.name} (${same + 1})` : m.name, from: s?.d.id ?? null }); return true; };
  if (from.length > 1) add(from[1], both(from[0], from[1])) || add(from[0], both(from[1], from[0]));
  // Turn by turn among those they liked, and never the same kind of change twice while another is left.
  const plans = from.map(s => ({ s, left: orderOf(s) })), did = new Set<string>();
  for (const again of [false, true]) for (let i = 0, idle = 0; made.length < count && idle < plans.length; i++) {
    const p = plans[i % plans.length], is = (k: string) => k === 'color' && p.s.composed ? 'climb' : k /* another change altogether */, k = p.left.find(k => again || !did.has(is(k))); if (!k) { idle++; continue; } p.left = p.left.filter(x => x !== k); if (add(p.s, steps[k](p.s))) { did.add(is(k)); idle = 0; }
  }
  // Nothing was liked, or it cannot be changed further: new ones, without what was refused.
  if (made.length < count) {
    const bare: Job = { ...job, wishes: { words: [job.wishes?.words, ask].filter(Boolean).join('. '), likes: job.wishes?.likes ?? [], picks: job.wishes?.picks ?? [] } }, not = list.flatMap(d => { const t = read(d)?.tile; return t?.sku ? [t.sku] : []; });
    try { const got = firstRound(bare, c, { count: Math.min(6, count - made.length + 2), seed: 11 + list.length, not }).drafts.filter(d => !noColor.some(n => d.places[0].tile.every(m => colorGap(n, m.color) < 14))); for (const d of got) add(null, { job: { ...job, ...laidOf(d.job) }, name: d.name, note: d.why }); } catch (e) { notes.push((e as Error).message); }
  }
  if (made.length < count) notes.push(`Only ${made.length} here: the catalog has no more that is near what they liked and differs enough.`);
  return { made, notes };
}
const grayish = (hex: string | null | undefined) => !!hex && chroma(hex) < 6.5 && lab(hex)[0] > 28 && lab(hex)[0] < 84;
const hasPicture = (x: Cand) => !!x.m.motif;
/** What a design changes in a job. The rest (client, prices, records) belongs to the job. */
const laidOf = ({ surfaces, layers, materials, composed, parts, build, room }: Job): Partial<Job> => ({ surfaces, layers, materials, composed, parts, build, room });

/** Puts them into the job as the next round, each beside the one it comes from, and leaves open what was open. */
export function withNext(job: Job, made: Next[], on: string): Job {
  // Without the wish for a round these would stand among the designs that were shown.
  let now = openAsk(job) ? job : withAsk(job, '', on); const open = now.openChoice;
  for (const n of made) { now = addChoice(now, n.name, n.from ?? undefined); now = changeChoice({ ...now, ...laidOf(n.job) }, now.openChoice!, { note: n.note }); }
  return open ? openChoice(now, open) : now;
}
