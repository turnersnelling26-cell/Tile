// What the AI did to a job, step by step, in words for a customer who looks on (ui/Watch.tsx). Kept beside the job in steps.json, never in the job itself.
//
// Only what can be seen in the room becomes a step. Prices, bills, notes, orders and the client are never named, because a customer may read along.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { z } from 'zod';
import { bounds } from '../src/core/geometry.ts';
import { familyOf, type Family } from '../src/core/fixtures.ts';
import { cutFrom, type Job, type Layer, type Material, type Opening, type Surface } from '../src/core/job.ts';
import { patternWords } from '../src/core/words.ts';
import { FINISHING, heardWhy, saidWhy, shopName } from '../src/ui/WatchStory.ts';
import type { Client } from './client.ts';
import { replace, type Store } from './store.ts';
import type { Tool } from './tools.ts';

export type Arrives = /** From the bottom to the top. */ 'up' | /** From dark to light. */ 'tone';
export type Step = {
  /** Counts up in a job. */ n: number; at: string; tool: string; words: string;
  /** Ids of the surfaces it touched. */ surfaces: string[]; arrives: Arrives; /** Why, in the AI's own sentence. */ why?: string; /** The change the user asked for, when the AI said so. */ asked?: string;
  /** The version of the job (store.ts) that is how it was after this step. Left out for the newest: that is the job itself. */ version?: string;
};
type Kept = { steps: Step[]; /** Said for the step that comes next. */ why?: string; asked?: string };
/** The store keeps the 60 newest versions of a job; a step without one can still be read. */
const MOST = 200;

const NUMBERS = ['no', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const count = (n: number, one: string) => `${NUMBERS[n] ?? n} ${one}${n === 1 ? '' : 's'}`;
const join2 = (all: string[]) => all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
/** The first few by name, and how many more. */
const some = (all: string[], most = 2) => all.length <= most + 1 ? join2(all) : `${all.slice(0, most).join(', ')} and ${NUMBERS[all.length - most] ?? all.length - most} more`;
const cap = (s: string) => s && s[0].toUpperCase() + s.slice(1);

/** “the back wall”, “three walls and the floor”. */
export function where(all: Surface[]): string {
  const part = (s: Surface) => /niche/i.test(s.name) ? 'niche' : /curb/i.test(s.name) ? 'curb' : /drain/i.test(s.name) ? 'drain' : /bench|seat/i.test(s.name) ? 'bench' : s.type === 'wall' ? 'wall' : s.type === 'floor' ? 'floor' : null;
  // “Shower niche, right” is a name for the crew.
  if (all.length === 1) { const n = all[0].name.toLowerCase(), [whole, side] = n.split(', '); return !side ? `the ${n}` : /niche/.test(whole) && side === 'back' ? 'the back of the niche' : `the ${side}${/^(left|right)$/.test(side) ? ' side' : ''} of the ${whole.replace(/^shower (?=niche|curb|bench)/, '')}`; }
  const by = Map.groupBy(all, part), out: string[] = [];
  for (const kind of ['wall', 'floor', 'niche', 'curb', 'bench', 'drain'] as const) { const n = by.get(kind)?.length; if (n) out.push(kind === 'wall' && n > 1 ? count(n, kind) : `the ${kind}`); }
  const rest = by.get(null) ?? []; if (rest.length) out.push(rest.length === 1 ? where(rest) : out.length ? 'what goes round them' : count(rest.length, 'surface'));
  return join2(out);
}
/** A catalog name says series, finish, shape, color and size; series and color are what a customer hears in a shop. */
export function tileWords(m: Material): string { const { series, color } = shopName(m); return color ? `${series} in ${color}` : series; }
/** A grout says its number and color, or its bag, after the name. */
const groutWords = (m: Material) => { const c = m.name.split(', ').find(p => /^#/.test(p)); return c ? c.replace(/^#\S+\s+/, '') : tileWords(m).replace(/ grout$/i, ''); };
const colorOf = (m: Material) => shopName(m).color ?? tileWords(m);
const light = (m: Material) => { const c = /^#(..)(..)(..)$/.exec(m.color); return c ? [0.21, 0.72, 0.07].reduce((t, k, i) => t + k * parseInt(c[i + 1], 16), 0) : 0; };
const METALS: Record<Family, string> = { chrome: 'chrome', nickel: 'nickel', brass: 'brass', bronze: 'dark bronze', black: 'black', white: 'white' };
const HOLES: Partial<Record<Opening['type'], string>> = { niche: 'a niche', window: 'a window', door: 'a doorway', outlet: 'an outlet', drain: 'the drain' };

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b);
const size = (outline: [number, number][]) => { const b = bounds([outline]); return (b.x1 - b.x0) * (b.y1 - b.y0); };
const news = <T extends { id: string }>(a: T[], b: T[]) => b.filter(y => !a.some(x => x.id === y.id));
/** Tile chosen one by one: which lies where, and how it is turned. */
const placed = (l: Layer) => l.type === 'field' ? [l.swaps, l.turns, l.kept, l.mix] : [];

/** What a tool changed, in a few plain words; null when a customer would see nothing of it. */
export function stepOf(tool: string, before: Job | null, after: Job): Pick<Step, 'words' | 'surfaces' | 'arrives'> | null {
  const say = (words: string, on: Surface[] = [], arrives: Arrives = 'up') => ({ words: cap(words), surfaces: on.map(s => s.id), arrives });
  if (!before) return after.surfaces.length ? say(`Started with ${where(after.surfaces)}`, after.surfaces) : say('Started a new design');
  const surfaces = news(before.surfaces, after.surfaces), material = (id: string) => after.materials.find(m => m.id === id);
  const layers = after.layers.filter(l => !same(l, before.layers.find(x => x.id === l.id))), on = after.surfaces.filter(s => layers.some(l => l.surface === s.id)), gone = before.layers.filter(l => !after.layers.some(x => x.id === l.id));
  if (tool === 'undo') return say(on.length && on.length < after.surfaces.filter(s => after.layers.some(l => l.surface === s.id)).length ? `Brought back the tile of before on ${where(on)}` : 'Took the last step back', on);
  if (tool === 'choices' && !same(before.choices, after.choices)) {
    const count = (j: Job) => j.choices?.length ?? 1, shown = (j: Job) => j.choices?.filter(c => c.shown).length ?? 1, open = after.choices?.find(c => c.id === after.openChoice), name = open?.name.trim() ? `“${open.name.trim()}”` : null;
    if (count(after) > count(before)) return say(name ? `Set this design aside and began ${name} to compare` : 'Set this design aside and began another to compare', on);
    // Only the word of the user leaves one design on the proposal (client_chose).
    if (count(after) > 1 && open?.shown && shown(after) === 1 && shown(before) > 1) return say(name ? `Chose ${name}` : 'Chose this design', on);
    if (after.openChoice && before.openChoice !== after.openChoice) return say(name ? `Turned to ${name}` : 'Turned to another of the designs', on);
    return count(after) < count(before) ? say('Took one of the designs away', on) : null; // a new name or a note is nothing to see
  }
  if (surfaces.length && surfaces.length >= on.length) {
    const holes = news(before.surfaces.flatMap(s => s.openings), after.surfaces.flatMap(s => s.openings)).filter(o => before.surfaces.some(s => after.surfaces.find(x => x.id === s.id)?.openings.includes(o)));
    return holes.length && surfaces.every(s => /niche|window|jamb|sill|side/i.test(s.name)) ? say(`Set ${some([...new Set(holes.map(o => HOLES[o.type] ?? 'an opening'))])} into the wall`, [...after.surfaces.filter(s => s.openings.some(o => holes.includes(o))), ...surfaces])
      : say(before.surfaces.length ? `Added ${where(surfaces)}` : `Drew the space: ${where(surfaces)}`, surfaces);
  }
  // A niche that became longer moves its tile too, but that is not what one sees.
  const niches = (j: Job) => j.surfaces.flatMap(s => s.openings.filter(o => o.type === 'niche').map(o => ({ o, s })));
  const reset = niches(after).flatMap(({ o, s }) => { const w = niches(before).find(x => x.o.id === o.id); return w && !same(w.o.outline, o.outline) ? [{ s, was: size(w.o.outline), now: size(o.outline) }] : []; });
  if (reset.length) { const { was, now } = reset[0]; return say(now > was * 1.05 ? 'Made the niche larger' : now < was * 0.95 ? 'Made the niche smaller' : 'Moved the niche', after.surfaces.filter(s => reset.some(x => x.s.id === s.id) || (on.includes(s) && /niche/i.test(s.name)))); }
  if (tool === 'build_up' || tool === 'waterproofing') return say('Planned the waterproof layers behind the tile');
  const field = layers.filter(l => l.type === 'field'), old = (l: Layer) => before.layers.find(x => x.id === l.id);
  // Tile by tile: the tones, in the order they are seen.
  const composed = field.filter(l => { const o = old(l); return o && !same(placed(o), placed(l)); });
  if (composed.length) {
    const used = [...new Set(composed.flatMap(l => cutFrom(l)))].map(material).filter(m => m !== undefined).sort((a, b) => light(a) - light(b)), at = after.surfaces.filter(s => composed.some(l => l.surface === s.id));
    if (composed.every(l => l.type === 'field' && (old(l) as typeof l).kept !== l.kept && same((old(l) as typeof l).swaps, l.swaps))) return say(`Let the tile end in a free edge on ${where(at)}`, at);
    if (used.length < 2) return say(`Turned the tile into a pattern on ${where(at)}`, at);
    const colors = [...new Set(used.map(colorOf))]; return say(`Composed ${where(at)} tile by tile: ${colors.length > 3 ? `${count(colors.length, 'tone')} from ${colors[0]} to ${colors.at(-1)}` : join2(colors)}`, at, 'tone');
  }
  const art = layers.filter(l => l.type !== 'field' && !same(l, old(l)));
  if (art.length) {
    const drawn = after.surfaces.filter(s => art.some(l => l.surface === s.id)), plain = on.filter(s => !drawn.includes(s)), kinds = ([['inlay', 'a picture in cut stone'], ['mosaic', 'a mosaic picture'], ['border', 'a border']] as const).filter(([t]) => art.some(l => l.type === t)).map(([, w]) => w);
    return say(`${old(art[0]) ? 'Reworked' : 'Laid'} ${join2(kinds.length ? kinds : ['a picture in cut stone'])} on ${where(drawn)}${plain.length ? `, and tile on ${where(plain)}` : ''}`, on);
  }
  if (field.length) {
    const main = field.find(l => on[0]?.id === l.surface) ?? field[0], was = old(main), m = material(main.material);
    if (was?.type === 'field' && was.material === main.material) {
      if (!same(was.pattern, main.pattern) || was.rotationDeg !== main.rotationDeg) return say(`Tried the tile in ${patternWords(main.pattern)} on ${where(on)}`, on);
      if (was.grout !== main.grout) { const g = material(main.grout); return say(g ? `Changed the grout to ${groutWords(g)}` : 'Changed the grout', on); }
      if (!same(was.origin, main.origin)) return say(`Moved the tile on ${where(on)} so that the cuts fall well`, on);
      return say(`Refined the tile on ${where(on)}`, on);
    }
    const kinds = new Set(field.map(l => l.material)), upright = m && Math.abs(main.rotationDeg % 180) === 90 && m.size[0] !== m.size[1];
    if (kinds.size > 1) return say(`Laid ${count(kinds.size, 'tile')} on ${where(on)}`, on);
    return say(`Laid ${m ? tileWords(m) : 'tile'}${upright ? ' upright' : ''} on ${where(on)}`, on);
  }
  if (gone.length) { const bare = after.surfaces.filter(s => gone.some(l => l.surface === s.id)); return say(bare.length ? `Took the tile off ${where(bare)}` : 'Took some tile away', bare); }
  const moved = after.surfaces.filter(s => { const o = before.surfaces.find(x => x.id === s.id); return !!o && (!same(o.outline, s.outline) || !same(o.openings, s.openings) || !same(o.place, s.place)); });
  if (tool === 'shower_glass') return say('Fitted the glass');
  if (tool === 'choose_fixtures') {
    const things = news(before.things, after.things), metalOf = (parts: Job['parts']) => parts.map(p => familyOf(p.name)).find(f => f !== null), metal = metalOf(news(before.parts, after.parts)), had = metalOf(before.parts);
    if (things.length) return say(`Chose the fittings${metal ? ` in ${METALS[metal]}` : ''}: ${some([...new Set(things.map(t => t.name.toLowerCase()))])}`);
    if (metal && had && metal !== had) return say(`Changed the metal to ${METALS[metal]}`);
    return same(before.things, after.things) ? null : say('Moved the fittings');
  }
  if (moved.length) { const holes = news(before.surfaces.flatMap(s => s.openings), moved.flatMap(s => s.openings)); return say(holes.length ? `Set ${some([...new Set(holes.map(o => HOLES[o.type] ?? 'an opening'))])} into ${where(moved)}` : `Adjusted the size of ${where(moved)}`, moved); }
  if (before.surfaces.length > after.surfaces.length) return say('Took part of the space away');
  const things = news(before.things, after.things); if (things.length) return say(`Added ${some([...new Set(things.map(t => `the ${t.name.toLowerCase()}`))])}`);
  if (!same(before.things, after.things)) return say('Rearranged what stands in the room');
  const tiles = news(before.materials, after.materials).filter(m => ['tile', 'stone', 'glass', 'set'].includes(m.type)); if (tiles.length) return say(`Picked out ${some(tiles.map(tileWords))}`);
  if (!same(before.lighting, after.lighting)) return say('Changed the light in the room');
  if (!same(before.room, after.room)) return say('Changed the room around the tile');
  const seen = after.materials.find(m => { const o = before.materials.find(x => x.id === m.id); return !!o && (o.color !== m.color || o.finish !== m.finish); });
  return seen ? say(`Adjusted the look of ${tileWords(seen)}`) : null;
}

/** Work on edges and small parts: ten of these in a row are one step for somebody who looks on. */
const fine = (s: Pick<Step, 'tool' | 'surfaces'>, job: Job) => s.surfaces.length > 0 && (s.tool === 'move_tile' || (/^(compose|lay_tile|change_look|edit_job|set_behind_and_edges)$/.test(s.tool) && s.surfaces.every(id => /niche|curb/i.test(job.surfaces.find(x => x.id === id)?.name ?? ''))));

/** What the AI is busy with while nothing changes yet. Tools about money say nothing. */
const DOING: Record<string, string> = {
  design_guide: 'Reading up on tile design', create_job: 'Starting a new design', start_session: 'Writing down what you picked and wished', add_space: 'Drawing the space', measure_space: 'Building the space from your measurements', scan_space: 'Reading the film of the room', floor_plan: 'Reading the floor plan', resize_space: 'Fitting the space to its size',
  find_products: 'Looking through real tile', goes_with: 'Finding tile that goes together', first_round: 'Laying the first six designs', use_product: 'Picking out a real product', my_library: 'Looking through the studio’s own tile', library_material: 'Picking out a tile', set_material: 'Picking out a material', lay_tile: 'Laying the tile', change_look: 'Trying another look', compose: 'Composing the wall tile by tile', drift_tile: 'Letting one tile drift into another', carry_idea: 'Carrying the idea through the room', move_tile: 'Shifting the tile so that the cuts fall well',
  panels: 'Placing large panels', stone_art: 'Drawing in stone', picture_to_stone: 'Turning a picture into cut stone', picture_on_tile: 'Bringing a picture onto tile', put_in_wall: 'Setting something into the wall', seat_or_shelf: 'Adding a seat or shelf', wall_base: 'Running a base round the room', build_up: 'Planning the layers behind the tile', waterproofing: 'Planning the waterproofing', stairs: 'Working out the steps', floor_drain: 'Setting the drain',
  choose_fixtures: 'Choosing the fittings', shower_glass: 'Measuring the glass', check_job: 'Checking every cut and joint', look: 'Looking hard at the design', suggest_designs: 'Thinking up whole designs', choices: 'Comparing designs', tile_map: 'Mapping every tile', undo: 'Taking a step back', save_package: FINISHING, edit_job: 'Refining the details', read_job: 'Going over the design',
};
export const doingWords = (tool: string): string => DOING[tool] ?? '';

/** The steps of each job, in a small file beside it. */
export class Steps {
  readonly #store: Store;
  /** The call each job was last changed by, and how the job was before it: one call can write more than once and is still one step. */
  #open = new Map<string, { call: string; before: Job | null }>();
  /** The job somebody last saw being worked on. */ last: { id: string; at: string } | null = null;
  constructor(store: Store) { this.#store = store; }

  #file = (id: string) => join(this.#store.dir(id), 'steps.json');
  #read(id: string): Kept { const f = this.#file(id); if (!existsSync(f)) return { steps: [] }; try { return JSON.parse(readFileSync(f, 'utf8')) as Kept; } catch { return { steps: [] }; } }
  list = (id: string): Step[] => this.#read(id).steps;

  /** The job was replaced and `version` is how it was: that is what the last step left behind. Also when a person changed it. */
  replaced(id: string, version: string): void {
    const kept = this.#read(id), s = kept.steps.at(-1); if (!s || s.version) return;
    s.version = version; replace(this.#file(id), JSON.stringify(kept));
  }
  /** Remembers what one call of a tool did. Null when there is nothing to show. */
  add(id: string, tool: string, call: string, was: Job | null, now: Job): Step | null {
    const open = this.#open.get(id), again = open?.call === call, before = again ? open.before : was; this.#open.set(id, { call, before });
    const made = stepOf(tool, before, now); if (!made) return null;
    const kept = this.#read(id), old = again && kept.steps.at(-1)?.tool === tool ? kept.steps.pop() : undefined, why = old?.why ?? kept.why, asked = old?.asked ?? kept.asked;
    // What lies behind the tile is planned anew after every change; nobody sees a difference.
    if (tool === 'build_up' && !old && kept.steps.some(s => s.words === made.words)) return null;
    const near = kept.steps.at(-1);
    if (!old && !kept.why && near && fine(near, now) && fine({ tool, surfaces: made.surfaces }, now)) {
      kept.steps.pop(); const ids = new Set([...near.surfaces, ...made.surfaces]), all = now.surfaces.filter(s => ids.has(s.id));
      const step: Step = { n: near.n, at: new Date().toISOString(), tool, words: `Refined the cuts and edges of ${where(all)}`, surfaces: all.map(s => s.id), arrives: 'up', ...near.why ? { why: near.why } : {}, ...near.asked ? { asked: near.asked } : {} };
      replace(this.#file(id), JSON.stringify({ steps: [...kept.steps, step].slice(-MOST) } satisfies Kept)); this.last = { id, at: step.at }; return step;
    }
    // Rounds on the same wall: the same sentence twice reads as if nothing had happened.
    const last = kept.steps.at(-1); if (last?.tool === tool && last.words.replace(/^Reworked /, 'Composed ') === made.words) made.words = made.words.replace(/^Composed /, 'Reworked ');
    const step: Step = { n: old?.n ?? (kept.steps.at(-1)?.n ?? 0) + 1, at: new Date().toISOString(), tool, ...made, ...why ? { why } : {}, ...asked ? { asked } : {} };
    replace(this.#file(id), JSON.stringify({ steps: [...kept.steps, step].slice(-MOST) } satisfies Kept));
    this.last = { id, at: step.at }; return step;
  }
  why(id: string, words: string): void { replace(this.#file(id), JSON.stringify({ steps: this.list(id), ...heardWhy(words) } satisfies Kept)); this.last = { id, at: new Date().toISOString() }; }
}

/** The tool with which the AI speaks to those who watch. */
export const sayWhy = (client: Client): Tool => ({
  name: 'say_why', title: 'Tell those who watch why', reads: false,
  about: 'Tells the people who watch the design grow on a screen what you are about to do and why, in one plain sentence, before a larger step: “The dark tile goes low, so the light seems to come from above.” It shows as a caption and stays with the next step. A customer may read it: no prices, no names, nothing private, no jargon.',
  input: z.strictObject({ job: z.string().describe('The id of the job'), words: z.string().trim().min(3).max(200).describe('One sentence, at most 200 characters'), asked: z.string().trim().min(2).max(60).regex(/^[^\n]*$/).optional().describe('Only when the user asked for this change: what they asked for in a few of their own words, such as “warmer” or “a bench”. The watchers read “You asked for: warmer” and see the room before and after. Together with words at most 184 characters') }) as unknown as z.ZodObject,
  run: async ({ job, words, asked }: { job: string; words: string; asked?: string }) => {
    const said = saidWhy(words, asked); if (said.length > 200) throw new Error('Too long to read in passing: words and asked together may have 184 characters.');
    const { windows } = await client.why(job, said); return { text: windows ? 'Said.' : 'Kept with the next step. No window is open now.' }; },
});
