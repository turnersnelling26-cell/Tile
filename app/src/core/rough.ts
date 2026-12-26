// A rough price for the first phone call: a range from a few sizes, before anybody has measured. The space is drawn from those sizes like any other, its work is counted and charged at the
// contractor's own kept rates, and tile and everything behind it at what they say a square foot costs. Beside it stands what clients agreed to pay for their own past jobs of that kind.
//
// The app knows no prices. What nobody entered is named, and as long as something is missing there is no sum that could be told to a client.
import type { Recess } from './build.ts';
import { area } from './geometry.ts';
import { isTile, newId, type Job, type Labor, type Surface } from './job.ts';
import { agreedOf } from './orders.ts';
import { amountOfWork, PER_WORDS, startLabor, workIn, type Usual } from './price.ts';
import { jobKinds, type JobKind } from './resultsAll.ts';
import { buildShower, newShower } from './shower.ts';
import { buildSpace, freePlace, newShape, type Backsplash, type Fireplace, type Room, type Steps, type Tub } from './spaces.ts';
import { firstLight, newField, startedJob } from './starter.ts';
import { jobTakeoff } from './takeoff.ts';
import { formatLength, inches, parseLength, SQFT_MM2, type Units } from './units.ts';
import { money, plural } from './words.ts';

export const ROUGH_KINDS = { shower: 'Shower', tub: 'Tub surround', floor: 'Floor', backsplash: 'Backsplash', fireplace: 'Fireplace', steps: 'Steps', patio: 'Patio' } as const;
export type RoughKind = keyof typeof ROUGH_KINDS;
/** As it is told on the phone. `height`: top of the wall tile from the floor, of a backsplash from the counter, of one step for steps. `count`: steps. */
export type RoughSpace = { kind: RoughKind; width: number; depth: number; height: number; niches: number; bench: boolean; count: number; /** Something old has to come out first. */ out: boolean; /** Cheapest and dearest tile for this space alone, where it differs from the usual. */ tile?: [number, number] | null };
/** Which sizes a kind asks for, and what they are called. */
export const ROUGH_SIZES: Record<RoughKind, [width: string, depth: string | null, height: string | null]> = { shower: ['Width', 'Depth', 'Tile up to'], tub: ['Tub length', 'Tub width', 'Tile up to'], floor: ['Width', 'Depth', null], backsplash: ['Length along the counter', null, 'Height above the counter'], fireplace: ['Width', null, 'Tile up to'], steps: ['Width', 'Depth of a tread', 'Height of a step'], patio: ['Width', 'Depth', null] };

/** Reads a size as it is said on the phone: “12” for a floor is 12 feet, and nobody means 12 inches. A step and the height of a backsplash are told in inches. */
export function readSize(text: string, units: Units, s: Pick<RoughSpace, 'kind'>, key: 'width' | 'depth' | 'height'): number | null {
  const bare = /^\d+(\.\d+)?$/.test(text.trim()), small = s.kind === 'steps' && key !== 'width' || s.kind === 'backsplash' && key === 'height';
  return parseLength(bare && !small && units === 'in' && Number(text) <= (key === 'height' ? 12 : 30) ? `${text.trim()}'` : bare && !small && units === 'mm' && Number(text) <= 30 ? `${Number(text) * 1000}` : text, units);
}
/** What the contractor says a job of theirs costs, kept for the next call. Money is for one square foot or square metre of tile. */
export type RoughCosts = { per: 'sqft' | 'm2'; /** Cheapest and dearest tile clients usually take. */ tile: [number, number] | null; /** Everything else that is bought by the job, in showers and round tubs: board, waterproofing, pan and drain, mortar, grout, trim. */ wet: number | null; /** The same where it stays dry: mortar, grout, a mat. */ dry: number | null; /** The least they come out for. */ least: number | null; /** Percent put on top of the upper end, for what nobody can see on the phone. */ room: number };
/** Our own start, not from any source. */
export const ROUGH_ROOM = 10;
export const noCosts = (units: Units): RoughCosts => ({ per: units === 'in' ? 'sqft' : 'm2', tile: null, wet: null, dry: null, least: null, room: ROUGH_ROOM });
const AREA = { sqft: SQFT_MM2, m2: 1e6 };

/** Usual sizes to change, our own starting values. */
export function newRough(kind: RoughKind, units: Units): RoughSpace {
  const n = (inch: number, mm: number) => units === 'in' ? inches(inch) : mm, s = ({ shower: [60, 1500, 36, 900, 84, 2100], tub: [60, 1500, 30, 750, 84, 2100], floor: [120, 3000, 96, 2400, 0, 0], backsplash: [120, 3000, 0, 0, 18, 450], fireplace: [60, 1500, 0, 0, 54, 1350], steps: [48, 1200, 11, 280, 7, 175], patio: [192, 4800, 144, 3600, 0, 0] } as const)[kind];
  return { kind, width: n(s[0], s[1]), depth: n(s[2], s[3]), height: n(s[4], s[5]), niches: 0, bench: false, count: 3, out: false };
}

/** Niches of a usual size beside each other in the back wall, clear of its ends. */
function nichesIn(s: RoughSpace, units: Units): (Recess & { wall: 'back' })[] {
  const n = (inch: number, mm: number) => units === 'in' ? inches(inch) : mm, width = Math.min(n(12, 300), s.width / (s.niches + 1) / 1.5), gap = (s.width - s.niches * width) / (s.niches + 1);
  return Array.from({ length: s.niches }, (_, i) => ({ wall: 'back' as const, across: gap + i * (width + gap), up: Math.min(n(45, 1140), s.height * 0.55), width, height: Math.min(n(12, 300), s.height * 0.2), depth: n(3.5, 90) }));
}
/** The spaces as a job, side by side, with plain tile on everything so that it can be counted. Fails in words when the sizes make no space. */
export function draftOf(spaces: RoughSpace[], units: Units, tiled = true): Job {
  let job = startedJob('rough', 'Rough price', units);
  for (const s of spaces) {
    const name = `${s.kind === 'floor' ? 'Room' : ROUGH_KINDS[s.kind]}${spaces.filter(x => x.kind === s.kind).length > 1 ? ` ${spaces.slice(0, spaces.indexOf(s) + 1).filter(x => x.kind === s.kind).length}` : ''}`, place = freePlace(job), taken = job.surfaces.map(x => x.id);
    const shape = { floor: 'room', patio: 'room', shower: 'tub' }[s.kind as string] ?? s.kind, plain = newShape(shape as 'room', units) as unknown;
    const built = s.kind === 'shower' ? (() => { const n = newShower(units, job.rules.minFall), bench = s.bench ? { along: 'left' as const, depth: Math.min(units === 'in' ? inches(12) : 300, s.width / 3), height: units === 'in' ? inches(18) : 450 } : null;
        return buildShower({ ...n, name, place, width: s.width, depth: s.depth, height: s.height, drain: { type: 'point', fromLeft: s.width / 2, fromBack: s.depth / 2, size: units === 'in' ? inches(4) : 100 }, bench, niches: nichesIn(s, units) }, taken); })()
      : buildSpace({ name, place, shape: s.kind === 'tub' ? { ...plain as Tub, width: s.width, depth: s.depth, height: s.height, niches: nichesIn(s, units) } : s.kind === 'backsplash' ? { ...plain as Backsplash, width: s.width, height: s.height } : s.kind === 'fireplace' ? { ...plain as Fireplace, width: s.width, height: s.height, opening: { ...(plain as Fireplace).opening, across: s.width * 0.2, width: s.width * 0.6, height: s.height * 5 / 9 }, hearth: { ...(plain as Fireplace).hearth!, width: s.width } }
        : s.kind === 'steps' ? { ...plain as Steps, width: s.width, tread: s.depth, rise: s.height, count: s.count, /* as many treads as steps */ landing: s.depth } : { ...plain as Room, width: s.width, depth: s.depth, outdoors: s.kind === 'patio', ...s.kind === 'patio' ? { fall: 2 } : {} } }, taken);
    if (built.problems.length) throw new Error(`${name}: ${built.problems.join(' ')}`);
    const surfaces = [...job.surfaces, ...built.surfaces], tile = job.materials.find(m => m.type === 'tile')!;
    job = { ...job, ...firstLight(job, built.surfaces), surfaces, layers: tiled ? [...job.layers, ...built.surfaces.map((x: Surface) => newField(`rough-${x.id}`.slice(0, 60), x.name, x.id, tile.id))] : [], ...'things' in built && built.things ? { things: [...job.things, ...built.things] } : {} };
  }
  return job;
}

/** What clients agreed to pay for a job of the contractor's own, by its tile. */
export type Past = { id: string; name: string; kind: JobKind; on: string; currency: string; /** With tax, as agreed, with change orders. */ total: number; /** mm² of tile. */ area: number; /** What was bought besides tile, for the whole job; null while part of it has no price. */ goods: number | null; /** Glass or fixtures of the catalog are in the job, so its total may hold them. */ fixtures: boolean };
const tiledIn = (w: ReturnType<typeof workIn>) => w.floors + w['wet-floors'] + w.walls + w.tops;
/** Null for a job nobody agreed to a price for: a price that was only drawn up says nothing about what clients pay. */
export function pastOf(job: Job, id = job.id): Past | null {
  const deal = agreedOf(job); if (!deal?.total) return null;
  const area = tiledIn(workIn(job)), kind = jobKinds(job)[0]; if (!(area > 0) || !kind) return null;
  // Fixtures are chosen by the client and not by the square foot, so a job that has them says nothing about the rest.
  const fixtures = job.things.some(x => x.part), t = jobTakeoff(job), rest = t.items.filter(i => !isTile(i.material)), known = t.parts.length > 0 && !fixtures && !t.failed.length && rest.every(i => i.cost !== null) && t.parts.every(p => p.cost !== null);
  return { id, name: job.name, kind, on: deal.contract.on, currency: job.currency, total: deal.total, area, fixtures, goods: known ? rest.reduce((n, i) => n + i.cost!, 0) + t.parts.reduce((n, p) => n + p.cost!, 0) : null };
}

export type RoughLine = { text: string; detail: string; low: number; high: number; /** The work it is for, whose rate can be changed. */ labor?: Labor };
export type Rough = { /** Work without a rate that the sum needs. */ open: Labor[]; draft: Job; /** What most of its tile is in. */ kind: RoughKind; /** mm² of tile. */ area: number; lines: RoughLine[]; /** With markup, tax and the room on top, rounded outward; null while something is missing. */ range: [number, number] | null; /** What has no price yet, in words. */ missing: string[]; /** What is not in it, or taken for granted. */ assumed: string[];
  /** From the contractor's own agreed jobs of this kind; null without one. */ past: { jobs: Past[]; /** For this much tile, from the least to the most a square foot; null when spaces of several kinds are asked for, since a floor is not paid like a shower. */ range: [number, number] | null } | null; /** What was bought besides tile on those jobs, for one unit of area. */ goodsBefore: [number, number] | null };

/** Round numbers are what is told on the phone: 25 up to 1,000, then 50, and 100 from 5,000 on. Outward, so that the range never says less than was counted. */
export const roundOut = ([low, high]: [number, number]): [number, number] => { const step = high < 1000 ? 25 : high < 5000 ? 50 : 100; return [Math.floor(low / step + 1e-6) * step, Math.ceil(high / step - 1e-6) * step]; };

/** The kind with the most tile. */
function most(spaces: RoughSpace[], units: Units): RoughKind { const n = new Map<RoughKind, number>(); for (const s of spaces) n.set(s.kind, (n.get(s.kind) ?? 0) + (spaces.length > 1 ? tiledIn(workIn(draftOf([s], units))) : 1)); return [...n].sort((a, b) => b[1] - a[1])[0][0]; }
/** `extra`: a sum for what is not tile work, such as glass and fixtures, as the contractor says it. */
export function roughOf(spaces: RoughSpace[], units: Units, usual: Usual, costs: RoughCosts, extra: number | null, before: Past[], currency = '$'): Rough {
  if (!spaces.length) throw new Error('Say at least one space.');
  const draft = draftOf(spaces, units), work = workIn(draft), total = tiledIn(work), out = spaces.some(s => s.out), wet = draft.surfaces.filter(s => s.wet), kind = most(spaces, units), damp = (s: RoughSpace) => s.kind === 'shower' || s.kind === 'tub', inWet = spaces.some(damp) ? spaces.every(damp) ? total : tiledIn(workIn(draftOf(spaces.filter(damp), units))) : 0;
  // The build-up is chosen later, but no wet wall goes without board and no wet surface without waterproofing, so both are counted now.
  if (wet.length) { work.boards = work.boards || wet.filter(s => s.place.tiltDeg > 45).reduce((n, s) => n + area([{ outer: s.outline, holes: [] }]), 0); work.waterproofing = work.waterproofing || wet.reduce((n, s) => n + area([{ outer: s.outline, holes: [] }]), 0); }
  const money0 = (n: number) => money(n, currency), per = PER_WORDS[costs.per], inUnits = (n: number) => Math.round(n / AREA[costs.per] * 10) / 10, size = inUnits(total), charged = usual.labor.find(l => l.rate !== null && (l.per === 'sqft' || l.per === 'm2'))?.per, waste = draft.rules.wastePercent, lines: RoughLine[] = [], missing: string[] = [], quiet: string[] = [], open: Labor[] = [];
  const old = (l: Labor) => /^(tear out and haul away|dumpster and dump fees)$/i.test(l.text), back = (l: Labor) => l.text === 'Put back what was set aside';
  // Of what is typed in an estimate only the work that belongs to every job of the kind is taken over. The rest was kept from some job: rotten subfloor there does not make a backsplash dearer here.
  const always = (l: Labor) => /^(prep walls and floor|protect and clean up)$/i.test(l.text) || /^water test of the shower floor$/i.test(l.text) && spaces.some(s => s.kind === 'shower') || out && old(l), times = spaces.filter(s => s.out).length;
  let labor = 0;
  for (const l of startLabor(charged ? { ...draft, units: charged === 'm2' ? 'mm' : 'in' } : draft, usual, work)) {
    if (old(l) && !out || back(l) || l.of === 'holes') continue; if (l.of === 'typed' && !always(l)) { quiet.push(l.text.toLowerCase()); continue; }
    if (l.rate === null) { if (l.of === 'typed' && !/^tear out/i.test(l.text)) quiet.push(l.text.toLowerCase()); else { missing.push(`a rate for “${l.text}”`); open.push(l); } continue; }
    const n = amountOfWork(l, work) * (/^tear out/i.test(l.text) ? times : 1), sum = n * l.rate; labor += sum; lines.push({ text: l.text, detail: l.per === 'job' && n === 1 ? '' : `${n} ${/^tear out/i.test(l.text) && l.per === 'job' ? 'spaces' : `${PER_WORDS[l.per]}${n !== 1 && !['sqft', 'm2', 'ft', 'm'].includes(l.per) ? 's' : ''}`} at ${money0(l.rate)}`, low: sum, high: sum, labor: l });
  }
  const up = 1 + usual.markupPercent / 100, parts = spaces.map(s => ({ s, size: spaces.length > 1 ? inUnits(tiledIn(workIn(draftOf([s], units)))) : size, at: s.tile ? s.tile[1] > 0 ? s.tile : /* ticked, not typed yet: tile is never free */ null : costs.tile })), same = parts.every(p => !p.s.tile), told2 = ([a, b]: [number, number]) => a === b ? money0(a) : `${money0(a)} to ${money0(b)}`, tile = parts.every(p => p.at) ? ([0, 1] as const).map(i => same ? size * (1 + waste / 100) * costs.tile![i] * up : parts.reduce((n, p) => n + p.size * (1 + waste / 100) * p.at![i] * up, 0)) as [number, number] : null, marked = usual.markupPercent ? `, with your ${usual.markupPercent}% on it` : '';
  if (tile) lines.unshift({ text: 'Tile', detail: `${size} ${per} and ${waste}% waste at ${same ? told2(costs.tile!) : parts.map(p => `${told2(p.at!)} (${ROUGH_KINDS[p.s.kind].toLowerCase()})`).join(', ')}${marked}`, low: tile[0], high: tile[1] }); else missing.unshift(`what tile costs a ${per}`);
  let goods = 0, at = 1;
  for (const [mm2, price, where] of [[inWet, costs.wet, 'in showers and tub surrounds'], [total - inWet, costs.dry, 'where it stays dry']] as const) {
    if (mm2 < 1) continue; if (price === null) { missing.splice(at - (tile ? 1 : 0), 0, `what everything besides tile costs a ${per} ${where}`); at++; continue; }
    const sum = inUnits(mm2) * price * up; goods += sum; lines.splice(tile ? 1 : 0, 0, { text: `Board, mortar, grout and the rest${inWet && total - inWet > 1 ? `, ${where}` : ''}`, detail: `${inUnits(mm2)} ${per} at ${money0(price)}${marked}`, low: sum, high: sum });
  }
  const taxed = (i: 0 | 1) => { const goodsAll = (tile?.[i] ?? 0) + goods; return (usual.taxOn === 'everything' ? goodsAll + labor : goodsAll) * usual.taxPercent / 100; };
  if (usual.taxPercent) lines.push({ text: 'Tax', detail: `${usual.taxPercent}% on ${usual.taxOn === 'everything' ? 'everything' : 'materials'}`, low: taxed(0), high: taxed(1) });
  const low = lines.reduce((n, l) => n + l.low, 0), high = lines.reduce((n, l) => n + l.high, 0); if (costs.room && high) lines.push({ text: 'Allowance for surprises', detail: `${costs.room}% on the upper end`, low: 0, high: high * costs.room / 100 });
  // The glass shop’s price is what it is: it takes no share of the surprises, and does not make a small job large enough to come out for.
  const fixed = (extra ?? 0) * (usual.taxOn === 'everything' ? 1 + usual.taxPercent / 100 : 1); if (extra) lines.push({ text: 'Glass, fixtures and the like', detail: fixed > extra ? 'as you typed it, with tax' : 'as you typed it', low: fixed, high: fixed });
  const least = costs.least ?? 0, mine = before.filter(p => p.kind === kind && p.currency === currency).sort((a, b) => b.on.localeCompare(a.on)), rates = mine.map(p => p.total / p.area), known = mine.filter(p => p.goods !== null).map(p => p.goods! / p.area * AREA[costs.per]);
  const assumed = [
    ...!missing.length && least > low ? [`The work comes to less than ${money0(least)}, the least you come out for, so that is the lower end.`] : [],
    ...spaces.some(s => s.kind === 'shower') ? ['A shower has three tiled walls, a tiled floor with one drain and a curb.'] : [], ...spaces.some(s => s.kind === 'tub') ? ['A tub has three tiled walls above its rim.'] : [], ...spaces.some(s => s.kind === 'floor' || s.kind === 'patio') ? ['Cabinets, tubs and closets are not taken off the floor.'] : [], ...spaces.some(s => s.kind === 'backsplash') ? ['Windows and outlets are not taken off the backsplash.'] : [], ...spaces.some(s => s.kind === 'fireplace') ? ['The firebox is taken as three fifths of the width; the hearth is tiled.'] : [],
    ...!extra && spaces.some(s => s.kind === 'shower' || s.kind === 'tub') ? ['Glass, valve and other fixtures are not in it.'] : [], ...spaces.some(s => s.kind === 'steps') ? ['Steps are counted with one tread each, the top one too. A larger landing, and nosing or trim on every edge, are not in it.'] : [], ...times === spaces.length ? [] : [`Nothing old has to come out${times ? ' of the other spaces' : ''}.`], ...quiet.length ? [`Not in it: ${quiet.join(', ')}.`] : [], 'Trim along open edges and holes for pipes are counted once the job is drawn.',
  ];
  return { open, draft, kind, area: total, lines, range: missing.length ? null : roundOut([Math.max(least, low) + fixed, Math.max(least, high * (1 + costs.room / 100)) + fixed]), missing, assumed, past: mine.length ? { jobs: mine, range: new Set(spaces.map(s => s.kind)).size > 1 ? null : roundOut([Math.min(...rates) * total, Math.max(...rates) * total]) } : null, goodsBefore: known.length ? [Math.min(...known), Math.max(...known)] : null };
}

/** As people say it on the phone: 5' 3", not 63 in. */
export const told = (mm: number, units: Units): string => { if (units === 'mm') return `${+(mm / 1000).toFixed(2)} m`; const feet = Math.floor(mm / 304.8 + 1e-6), rest = mm - feet * 304.8; return feet ? `${feet}'${rest > 0.5 ? ` ${formatLength(rest, 'in', false)}"` : ''}` : `${formatLength(mm, 'in', false)}"`; };
/** "a shower of 5' x 3', tiled to 7', with a niche". */
export function spaceWords(s: RoughSpace, units: Units): string {
  const l = (n: number) => told(n, units), more = [s.niches ? s.niches === 1 ? 'a niche' : `${s.niches} niches` : '', s.bench && s.kind === 'shower' ? 'a bench' : ''].filter(Boolean).join(' and ');
  const size = s.kind === 'shower' || s.kind === 'tub' ? ` of ${l(s.width)} x ${l(s.depth)}, tiled to ${l(s.height)}` : s.kind === 'steps' ? `${plural(s.count, 'step')}, ${l(s.width)} wide` : ` of ${l(s.width)} x ${l(ROUGH_SIZES[s.kind][1] ? s.depth : s.height)}`;
  return `${s.kind === 'steps' ? '' : `a ${ROUGH_KINDS[s.kind].toLowerCase()}`}${size}${more ? `, with ${more}` : ''}`;
}
const whole = (n: number, currency: string) => `${currency}${n.toLocaleString('en-US')}`;
export const rangeWords = ([low, high]: [number, number], currency = '$'): string => low === high ? `about ${whole(low, currency)}` : `${whole(low, currency)} to ${whole(high, currency)}`;
/** What can be sent to the client. Null while there is no range: half a price is worse than none. */
export function roughMessage(r: Rough, spaces: RoughSpace[], units: Units, costs: RoughCosts, usual: Usual, extra: number | null, currency = '$'): string | null {
  if (!r.range) return null;
  const what = spaces.map(s => spaceWords(s, units)), said = what.length > 1 ? `${what.slice(0, -1).join('; ')}; and ${what.at(-1)}` : what[0], prices = spaces.map(s => { const [a, b] = s.tile ?? costs.tile!; return a === b ? money(a, currency) : `${money(a, currency)} to ${money(b, currency)}`; }), alike = prices.every(p => p === prices[0]), wet = spaces.some(s => s.kind === 'shower' || s.kind === 'tub'), from = usual.from.trim().split('\n')[0], dry = spaces.some(s => s.kind !== 'shower' && s.kind !== 'tub'), old = spaces.filter(s => s.out).map(s => s.kind === 'steps' ? 'steps' : ROUGH_KINDS[s.kind].toLowerCase()), goods = wet ? `backer board and waterproofing${dry ? ' where it gets wet' : ''}, mortar and grout` : 'mortar and grout';
  return `Thank you for calling. For ${said}, I would expect ${rangeWords(r.range, currency)}${usual.taxPercent ? ', with tax' : ''}.

That is with tile at ${alike ? `${prices[0]} a ${PER_WORDS[costs.per]}` : prices.map((p, i) => `${p} a ${PER_WORDS[costs.per]} for the ${ROUGH_KINDS[spaces[i].kind].toLowerCase()}`).join(' and ')}, ${goods}, and the work${old.length ? old.length === spaces.length ? ', with taking out the old' : `, with taking out the old ${old.join(' and ')}` : ''}.${extra ? ` It includes ${whole(extra, currency)} for glass, fixtures and the like.` : wet ? ' Glass and fixtures are not in it.' : ''}${old.length ? '' : ' It assumes there is no old tile to take out.'} Leveling, repairs behind the tile, plumbing and trim are extra where they are needed.

This is a rough idea from the sizes you told me, not a quote. I will give you a firm price once I have measured and we have picked the tile.${from ? `\n\n${from}` : ''}`;
}

/** The job this becomes: the spaces drawn, still without tile, and what was said on the phone in its notes, which only the contractor's own papers show. */
export function jobFrom(r: Rough, spaces: RoughSpace[], units: Units, name: string, client: string, on: string, currency = '$'): Job {
  const said = r.range ? `Rough price told on ${on}: ${rangeWords(r.range, currency)}, for ${spaces.map(s => spaceWords(s, units)).join('; ')}. Sizes were told, not measured.` : `Sizes told on ${on}, not measured: ${spaces.map(s => spaceWords(s, units)).join('; ')}.`;
  return { ...draftOf(spaces, units, false), id: newId(name, []), name, client, currency, notes: said };
}
/** The usual rates with this one in them, in the place of an older one for the same work. */
export function withRate(was: Usual, l: Labor, rate: number | null): Usual {
  const { id: _, ...own } = l, same = (x: Omit<Labor, 'id'>) => l.of === 'typed' ? x.of === 'typed' && x.text.trim().toLowerCase() === l.text.trim().toLowerCase() : x.of === l.of && x.per === l.per, now = { ...own, rate, optional: false };
  return { ...was, labor: was.labor.some(same) ? was.labor.map(x => same(x) ? now : x) : [...was.labor, now] };
}
