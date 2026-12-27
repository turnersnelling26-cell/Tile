// A design session begins: rough sizes, a customer's own words and the tile they picked become a job with its space drawn. One set of rules for the AI (server/sessionTool.ts) and for the form on the start page (ui/SessionForm.tsx).
import { newId, type Job, type Picked, type Surface } from './job.ts';
import { itemKey, pickWords, readPick, type Wishes } from './picks.ts';
import type { Catalog } from './products.ts';
import { readSizes, SPOTS, spokenOf, type SaidSizes } from './saidSizes.ts';
import { buildShower, newShower } from './shower.ts';
import { buildSpace, newShape, type Shape } from './spaces.ts';
import { curbTurned } from './stand.ts';
import { firstLight, startedJob } from './starter.ts';
import { candidates, placesOf, PLACES, speaksAgainst, type Place } from './suggest.ts';
import { withoutContact } from './taste.ts';
import { withThings } from './things.ts';
import type { Units } from './units.ts';
import { lab } from './wear.ts';

/** What was said, and which tile the customer meant by a pick that was open. */
export type SessionAsk = { words?: string; likes?: string[]; picks?: string[]; settle?: { pick: string; is: string | null }[] };

export const sure = (p: Picked) => p.state === 'sure';
/** Wishes with these picks, likes and words added. Throws in words. */
export function withWishes(c: Catalog, was: Wishes | undefined, a: SessionAsk): { wishes: Wishes; fresh: Picked[]; dropped: Picked[] } {
  let picks = [...was?.picks ?? []]; const fresh: Picked[] = [], dropped: Picked[] = [];
  for (const { pick, is } of a.settle ?? []) {
    const at = picks.findIndex(p => p.id === pick || p.said.toLowerCase() === pick.trim().toLowerCase()); if (at < 0) throw new Error(`settle: there is no pick “${pick}”. ${picks.length ? `There is: ${picks.map(p => `${p.id} “${p.said}”`).join(', ')}.` : 'Nothing was picked yet.'}`);
    if (is === null) { dropped.push(picks[at]); picks = picks.filter((_, i) => i !== at); continue; }
    const next = { ...readPick(c, is), id: picks[at].id, said: picks[at].said }; next.note = [`The customer then said “${is}”.`, next.note].filter(Boolean).join(' '); picks[at] = next; fresh.push(next);
  }
  for (const said of a.picks ?? []) { if (!said.trim() || picks.some(p => p.said.toLowerCase() === said.trim().toLowerCase())) continue; let n = 1; while (picks.some(p => p.id === `pick-${n}`)) n++; const p = { id: `pick-${n}`, ...readPick(c, said) }; picks.push(p); fresh.push(p); }
  const likes = [...new Set([...was?.likes ?? [], ...(a.likes ?? []).map(withoutContact).filter(Boolean)])];
  return { wishes: { ...was, words: a.words === undefined ? was?.words ?? '' : withoutContact(a.words), likes, picks }, fresh, dropped };
}

/** Where in this job a sure pick may go, by what its maker says. */
export function placeWords(job: Job, c: Catalog, p: Picked): string {
  const { places } = placesOf(job), all = candidates(c).filter(x => p.tiles.some(t => t.product === x.p.id && `${t.product}/${t.item}` === itemKey(x.p, x.i))); if (!Object.keys(places).length) return '';
  if (!all.length) return 'It is not among the tile suggest_designs lays, because its pattern or color is not drawn as its maker has it: lay it with lay_tile and say so.';
  const good: string[] = [], bad: string[] = []; for (const [k, on] of Object.entries(places) as [Place, Surface[]][]) { const why = all.map(x => speaksAgainst(job, on, x)); if (why.includes(null)) good.push(PLACES[k].toLowerCase()); else bad.push(`${PLACES[k].toLowerCase()} (${why[0]})`); }
  return [good.length ? `Goes on: ${good.join(', ')}.` : '', bad.length ? `Not on: ${bad.join(', ')}.` : ''].filter(Boolean).join(' ');
}
/** Sure picks that pull against each other. Our own judgment, by hue and by busy faces. */
export function clashes(c: Catalog, picks: Picked[]): string[] {
  const all = picks.filter(sure).flatMap(p => { const p0 = c.products.find(x => x.id === p.tiles[0].product), i = p0?.items.find(i => (i.sku ?? i.name) === p.tiles[0].item), cand = candidates(c).find(x => x.p === p0 && x.i === i), color = cand?.m.color ?? i?.color; if (!color) return []; const [l, a, b] = lab(color); return [{ p, l, strong: Math.hypot(a, b), hue: Math.atan2(b, a) * 180 / Math.PI, busy: !!cand && (!!cand.m.motif || cand.kind === 'marble' || cand.kind === 'terrazzo' || cand.kind === 'wood') && cand.p.kind === 'tile', kind: cand?.kind }]; }), out: string[] = [];
  for (const [n, x] of all.entries()) for (const y of all.slice(n + 1)) {
    const d = Math.abs(x.hue - y.hue) % 360, turn = Math.min(d, 360 - d), pair = `${pickWords(x.p)} and ${pickWords(y.p)}`;
    if (Math.min(x.strong, y.strong) > 8 && Math.max(x.strong, y.strong) > 20 && turn > 60) out.push(`${pair} are two clear colors far apart. Let each lead a design of its own, or give one of them only a small place, and say so.`);
    else if (x.busy && y.busy && x.kind !== y.kind) out.push(`${pair} both have a lively face. Side by side they compete: let each lead a design of its own, and say so.`);
  }
  return out;
}

/** Places six designs at once are made for (core/firstRound.ts). */
export const ROUND_SPOTS = ['shower', 'tub', 'backsplash'] as const;
export type RoundSpot = (typeof ROUND_SPOTS)[number];
export type Begun = { job: Job; sizes: SaidSizes; /** Parts that were spoken of and are not drawn. */ spoken: string[] };
/** A new job for one of these places, with the space drawn in the sizes that were said and usual ones for the rest. What start_session builds from the same words is the same (test `session-form`). Throws in words when it cannot be built. */
export function beginSession(c: Catalog, { spot, sizes: said, units, name, ...ask }: SessionAsk & { spot: RoundSpot; sizes: string; units?: Units; name?: string }): Begun {
  const sizes = readSizes(spot, said, units, ask.words ?? ''), called = name?.trim() || SPOTS[spot], empty = startedJob(newId(called, []), called, sizes.units), { wishes } = withWishes(c, undefined, ask);
  const { kind: _, curb, ...lengths } = sizes.space as Record<string, string | null>, own = Object.fromEntries(Object.entries(lengths).map(([k, v]) => [k, parseFloat(v!)])), place = { x: 0, y: 0, z: 0, turnDeg: 0 };
  let built;
  if (spot === 'shower') { const s = { ...newShower(sizes.units, empty.rules.minFall), ...own }; s.drain = { ...s.drain, length: s.width } as typeof s.drain; s.curb = curb === null ? null : curbTurned(empty, null, s); built = buildShower({ ...s, name: SPOTS[spot], place }); }
  else built = buildSpace({ name: SPOTS[spot], place, shape: { ...newShape(spot, sizes.units), ...own } as Shape });
  if (built.problems.length) throw new Error(built.problems.join(' '));
  return { job: { ...empty, ...firstLight(empty, built.surfaces), surfaces: built.surfaces, things: withThings(empty.things, 'things' in built ? built.things ?? [] : []), wishes: { ...wishes, sizes: said, assumed: sizes.assumed } }, sizes, spoken: spokenOf(spot, `${said}. ${ask.words ?? ''}`) };
}
/** A pick that was open, settled by pressing one of the tiles it could be. */
export const settled = (p: Picked, t: Picked['tiles'][number]): Picked => ({ ...p, state: 'sure', tiles: [t], note: 'Chosen on screen.' });
/** Another place that is spoken of, for which there are no six designs at once. */
export const elsewhere = (words: string): string | null => /\b(patio|terrace|pool deck|porch)\b/i.exec(words)?.[1].toLowerCase() ?? /\b(fireplace|hearth)\b/i.exec(words)?.[1].toLowerCase() ?? /\b(stairs|staircase|front steps|porch steps)\b/i.exec(words)?.[1].toLowerCase() ?? /\b((?:kitchen|bathroom|hall(?:way)?|entry(?:way)?|laundry|mud ?room) floor|foyer|entryway|mud ?room)\b/i.exec(words)?.[1].toLowerCase() ?? null;
