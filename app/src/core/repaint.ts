// After something was put into a composed wall, moved in it or taken out: the wall is painted again by its own recipe, so that no tile keeps the color of a place that was a niche before.
import { covers, ComposeError, driftedFrom, recompose } from './compose.ts';
import { facesOf } from './fitted.ts';
import { withRecipesLeft, type FieldLayer, type Job, type Recipe } from './job.ts';
import { sameFace } from './mix.ts';

/** `walls`: those that changed. `at`: the opening that is there now, whose inside goes on with the picture where it is new and has the tile of its wall. A wall that no longer lay as its recipe
 *  says, because tiles were changed by hand, is left alone, and that is said. */
export function repaint(was: Job, job: Job, walls: string[], at: { wall: string; id: string } | null, /** Its tile was moved, and no opening. */ moved = false): { job: Job; said: string[] } {
  if (!was.composed?.some(r => covers(r).some(id => walls.includes(id)))) return { job, said: [] };
  let next = withRecipesLeft(job); if (!next.composed?.length) return { job: next, said: [] };
  if (at) {
    const faces = facesOf(next, at.wall, at.id), old = new Set(was.surfaces.map(s => s.id)), inOne = (id: string) => next.composed!.some(r => covers(r).includes(id)), to = next.composed.findLast(r => covers(r).includes(at.wall));
    const field = (id: string) => next.layers.find((l): l is FieldLayer => l.type === 'field' && l.surface === id && !l.region), tile = (id: string) => { const l = field(id); return l && next.materials.find(m => m.id === l.material); }, own = tile(at.wall);
    const go = to && own ? faces.filter(id => { const m = tile(id); return !!m && sameFace(m, own) && (!old.has(id) || inOne(id)); }) : [];
    // An inside that went to a wall of another composition goes on with that one.
    if (go.length) next = { ...next, composed: next.composed.map((r): Recipe => { const { along = [], ...rest } = r, stay = along.filter(id => !go.includes(id)), all = r === to ? [...stay, ...go.filter(id => !r.surfaces.includes(id))] : stay; return same(all, along) ? r : { ...rest, ...all.length ? { along: all } : {} }; }) };
  }
  const mine = next.composed!.filter(r => covers(r).some(id => walls.includes(id))), on = [...new Set(mine.flatMap(covers))], names = mine.map(r => r.surfaces.join(', ')).join('; '), call = 'compose with "again": true'; if (!mine.length) return { job: next, said: [] };
  const off = driftedFrom(was), by = off?.surfaces.filter(id => on.includes(id)) ?? [];
  if (by.length) return { job: next, said: [`NOT PAINTED AGAIN: ${by.join(', ')} ${by.length > 1 ? 'were' : 'was'} no longer as the composition over ${names} lays ${by.length > 1 ? 'them' : 'it'}, so tiles may be changed by hand there. Colors can be wrong ${moved ? 'now that the tile has moved' : 'where the opening is or was'}: ${call} paints all of it anew, and takes back single tiles changed by hand.`] };
  try {
    const said: string[] = []; for (const r of mine) { const made = recompose(next, { surfaces: r.surfaces }); next = made.job; said.push(...made.said.filter(t => /^(NOT |LOOK AT THE FIG)/.test(t))); }
    return { job: next, said: [`The composition over ${names} was painted again by its own recipe, so its colors are right ${moved ? 'for the tile where it lies now' : 'where the opening is and where it was'}.`, ...new Set(said)] };
  } catch (e) { if (!(e instanceof ComposeError)) throw e; return { job: next, said: [`NOT PAINTED AGAIN: ${e.message}`] }; }
}
const same = (a: string[], b: string[]) => a.length === b.length && a.every(x => b.includes(x));

/** After corners, trim or the build-up changed where tile is cut: tiles that came into the picture new, such as a row round a niche, get the color of their place. Walls that lie as their recipe says stay untouched. */
export function stillPainted(was: Job, job: Job): { job: Job; said: string[] } {
  const off = was.composed?.length ? driftedFrom(job) : null; if (!off || off.why || !off.surfaces.length) return { job, said: [] };
  const before = driftedFrom(was)?.surfaces ?? [], fresh = off.surfaces.filter(id => !before.includes(id)); return fresh.length ? repaint(was, job, fresh, null, true) : { job, said: [] };
}
