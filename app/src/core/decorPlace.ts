// What a picture on tile meets where it lies in this job (floor, water, weather, the heat of a range), and whether the way it is made suits that. The rules themselves are in decorMethods.ts.
import { tooHot } from './blankHeat.ts';
import { bounds } from './geometry.ts';
import { METHOD_IDS, METHODS, reasons, suits, type Method, type MethodId, type Place, type Verdict } from './decorMethods.ts';
import type { FieldLayer, Job, Print, Surface } from './job.ts';
import { decorated, layersOf } from './prints.ts';
import { toRoom } from './surface.ts';
import { backOf, onSurface } from './things.ts';

/** mm: how far to the side of a range its heat and grease are counted, and how far from the wall it may stand. Both our own. */
const ASIDE = 300, OFF = 300;
const HOT = /\b(fire|firebox|fireplace|hearth|stove)/i;
export const methodOf = (p: Print): Method | null => p.method && (METHOD_IDS as readonly string[]).includes(p.method) ? METHODS[p.method as MethodId] : null;

/** Where one layer of a print lies. Heat counts for a wall that a range stands at, where the picture comes near it, and for anything named after a fire. */
export function placeOf(job: Job, p: Print, layer: FieldLayer): Place {
  const s = job.surfaces.find(s => s.id === layer.surface)!; let at: { x0: number; x1: number } | null = null;
  try { const own = decorated(job, p, layer); if (own.length) at = bounds(own.map(o => o.piece.whole)); } catch { /* a surface that cannot be laid out yet: all of it counts */ }
  const { x0, x1 } = at ?? bounds([s.outline]);
  return { floor: s.type === 'floor', wet: s.wet, outdoors: s.outdoors, heat: HOT.test(s.name) || s.openings.some(o => HOT.test(o.name)) || s.type !== 'floor' && atRange(job, s, x0, x1) };
}
const atRange = (job: Job, s: Surface, x0: number, x1: number): boolean => job.things.some(t => {
  if (t.kind !== 'range' && t.kind !== 'hood') return false;
  const back = [0, t.size[0]].map(x => onSurface(s, toRoom(backOf(t), [x, 0]))), xs = back.map(b => b[0]);
  return back.every(b => Math.abs(b[2]) < OFF) && Math.max(...xs) > x0 - ASIDE && Math.min(...xs) < x1 + ASIDE;
});
/** All the places a print lies at, as one: a method has to stand the worst of them. */
export function placeOfAll(job: Job, p: Print): Place {
  const all = layersOf(job, p).map(l => placeOf(job, p, l)); return { floor: all.some(a => a.floor), wet: all.some(a => a.wet), outdoors: all.some(a => a.outdoors), heat: all.some(a => a.heat) };
}
export const placeWords = (p: Place): string => `${p.floor ? 'a floor' : 'a wall'}${p.wet ? ' that gets wet' : p.outdoors ? '' : ' that stays dry'}${p.outdoors ? ', outdoors' : ''}${p.heat ? ', at a range or fire' : ''}`;

/** Stone and glass are not what a glaze or a decal is fired onto. No page is needed for the first; for the unfired ones none was read. */
function onTile(job: Job, m: Method, layer: FieldLayer): Verdict | null {
  const tile = job.materials.find(x => x.id === layer.material); if (!tile || tile.type === 'tile') return null;
  const what = tile.type === 'stone' ? 'stone' : 'glass'; if (what !== 'stone' && what !== 'glass') return null;
  return METHODS[m.id].firing.length || m.ownKiln ? { ok: 'no', why: `${tile.name} is ${what}, and this is fired onto ceramic tile.`, source: null } : { ok: 'unknown', why: `${tile.name} is ${what}. The pages we read are about ceramic tile.`, source: null };
}
export type MethodChoice = { method: Method; verdict: Verdict };
/** Every way of making it with how it suits where this picture lies, the ones that suit first. */
export function choicesFor(job: Job, p: Print): MethodChoice[] {
  const own = layersOf(job, p), RANK = { yes: 0, care: 1, unknown: 2, no: 3 };
  return suits(placeOfAll(job, p)).map(({ method, verdict }) => ({ method, verdict: own.reduce((worst, l) => { const v = onTile(job, method, l); return v && RANK[v.ok] > RANK[worst.ok] ? v : worst; }, verdict) })).toSorted((a, b) => RANK[a.verdict.ok] - RANK[b.verdict.ok]);
}
/** What is wrong or open about the way a picture is to be made. One line for each thing the place asks. */
export type MethodFinding = { print: string; surface: string; firm: boolean; text: string; /** The page it stands on, where the text speaks of one. */ source?: string };
export function methodFindings(job: Job): MethodFinding[] {
  // A pattern and its border are made the same way and lie on the same wall: said once.
  const told = new Set<string>(), hot = new Set<string>(), once = (f: MethodFinding) => { const key = `${f.surface}/${f.text.slice(f.text.indexOf(' ('))}`; return !told.has(key) && !!told.add(key); };
  return (job.prints ?? []).flatMap((p): MethodFinding[] => {
    const own = layersOf(job, p), m = methodOf(p); if (!own.length) return [];
    const say = (surface: string, firm: boolean, text: string): MethodFinding => ({ print: p.id, surface, firm, text: `${p.name}${text}` });
    if (!m) return !p.method && (job.prints ?? []).some(q => q !== p && !q.method && q.layers[0] === p.layers[0] && job.prints!.indexOf(q) < job.prints!.indexOf(p)) ? [] : [say(own[0].surface, false, p.method ? `: “${p.method}” is no way of making it that the app knows.` : ': nobody has said yet how it is made. Fired glaze, a decal and printer ink stand water, heat and feet very differently.')];
    return own.flatMap(l => { const all = [onTile(job, m, l), ...reasons(m.id, placeOf(job, p, l))].filter(v => v !== null && v.ok !== 'yes') as Verdict[], bad = all.filter(v => v.ok === 'no'), shown = bad.length ? bad : all, name = job.surfaces.find(s => s.id === l.surface)!.name;
      return shown.map(v => say(l.surface, v.ok === 'no', ` (${m.name}): ${v.ok === 'no' ? 'not for' : v.ok === 'care' ? 'with care on' : 'not known for'} ${name}. ${v.why}`)); }).filter(once)
      // Blanks that a planned firing is too hot for. A border is fired with its field: said once.
      .concat(tooHot(job, p).flatMap(h => { const key = `${h.surface}/${h.text.slice(p.name.length)}`; return hot.has(key) ? [] : (hot.add(key), [{ print: p.id, surface: h.surface, firm: h.firm, text: h.text, source: h.source }]); }));
  });
}
