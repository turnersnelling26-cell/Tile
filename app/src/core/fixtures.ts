// Real plumbing fixtures and glass for a job: what the space calls for is chosen from the catalog in one finish, with the valve that belongs behind the trim,
// put into the job as parts, drawn at its place in the 3D view, and given the hole its sheet asks for. The checks need only what the job keeps.
//
// Facts come from the catalog. Which places a space has, and where on the wall they start, are choices of our own that can be moved afterwards.
import { workGroups, type Work } from './amounts.ts';
import { boardThick } from './base.ts';
import { barAtSeat, barPlace, barProblems, barWood, clearBars, grabBars } from './blocking.ts';
import { lengthMm, type Item, type Product } from './catalog.ts';
import { cornerGlass } from './curbs.ts';
import { bounds, type Point } from './geometry.ts';
import { newId, type Job, type Part, type Surface, type Thing } from './job.ts';
import { asPart, itemName, listPartPrice, sourceLine, type Catalog } from './products.ts';
import { inDoorway, onOneSpot } from './inWay.ts';
import { pipesToTile, pipeWords } from './pipes.ts';
import { guardOf, asksOf, backOf, COVER, cutHole, faceOf, gapAt, holeFor, holeId, newThing, onSurface, PIPES, PRESETS, type Preset } from './things.ts';
import { holeRing, roundOf } from './round.ts';
import { toRoom } from './surface.ts';
import { formatLength, inches, tidy } from './units.ts';

/** Finishes as the trade groups them. Makers name them differently, and one maker's never quite matches another's. */
export const FAMILIES = { chrome: 'Chrome', nickel: 'Nickel or stainless', brass: 'Gold or brass', bronze: 'Dark bronze', black: 'Black', white: 'White' } as const;
export type Family = keyof typeof FAMILIES;
export const FAMILY_COLORS: Record<Family, string> = { chrome: '#c9ced1', nickel: '#aaa59b', brass: '#b9975b', bronze: '#4a372b', black: '#232425', white: '#f3f2ee' };
/** What a maker's name for a finish belongs to; null when it says nothing the app knows. Delta's "Champagne Bronze" is a gold. */
export function familyOf(finish: string): Family | null {
  const f = finish.toLowerCase();
  return /champagne|gold|brass|honey/.test(f) ? 'brass' : /black|onyx|graphite/.test(f) ? 'black' : /bronze|iron|copper/.test(f) ? 'bronze' : /nickel|stainless|steel/.test(f) ? 'nickel' : /chrome|^silver/.test(f) ? 'chrome' : /white|biscuit|bone|linen|alabaster/.test(f) ? 'white' : null;
}

/** The color of the drain cover on the buying list, for a picture. Null where none is chosen, its name says no finish, or tile lies in it. */
export function coverColor(job: Job): string | null {
  const grate = job.parts.find(p => (p.role === 'grate' || p.role === 'floor-grate') && p.count > 0), family = grate && !/\bTILE\b|^Tile-in/.test(grate.name) ? familyOf(grate.name) : null;
  return family && FAMILY_COLORS[family];
}

/** One number sold in several finishes, named when ordering ("All finishes: name one of Silver (SV), Brushed Nickel (BN)"): each of them. Otherwise the name itself. */
export const finishesOf = (name: string): string[] => { const m = /name one of (.*?)( when ordering)?$/.exec(name); return m ? m[1].split(/, (?:or )?/) : [name]; };
/** The finish of an item that belongs to this family, as its maker calls it. */
export const finishIn = (i: Item, family: Family): string | undefined => finishesOf(i.name).find(f => familyOf(f) === family);

type Slot = { does: string; group: 'Shower' | 'Bath' | 'Kitchen'; kinds: Product['kind'][]; /** Tells two uses of one kind apart. */ named?: RegExp; not?: RegExp; /** The trim whose valve it is. */ behind?: string; /** What it is drawn as. */ draws?: Preset; /** Hangs on the valve wall, and its hole is cut in the tile. */ wall?: true; /** Its color is not that of the metal. */ own?: true };
export const SLOTS = {
  valve: { does: 'Shower valve trim', group: 'Shower', kinds: ['valve-trim', 'shower-set'], not: /divert/i, draws: 'shower-valve', wall: true },
  'rough-valve': { does: 'Valve behind the wall', group: 'Shower', kinds: ['valve'], own: true, behind: 'valve' },
  'shower-head': { does: 'Shower head', group: 'Shower', kinds: ['shower-head'], draws: 'shower-head', wall: true },
  'shower-arm': { does: 'Shower arm and flange', group: 'Shower', kinds: ['shower-arm'] },
  'tub-spout': { does: 'Tub spout', group: 'Shower', kinds: ['tub-spout'], draws: 'tub-spout', wall: true },
  'hand-shower': { does: 'Hand shower', group: 'Shower', kinds: ['hand-shower'], draws: 'hand-shower', wall: true },
  diverter: { does: 'Diverter trim, between head and hand shower', group: 'Shower', kinds: ['valve-trim'], named: /divert/i, draws: 'diverter', wall: true },
  'diverter-valve': { does: 'Diverter behind the wall', group: 'Shower', kinds: ['valve'], own: true, behind: 'diverter' },
  elbow: { does: 'Supply elbow for the hand shower', group: 'Shower', kinds: ['hand-shower-part'] },
  'shower-door': { does: 'Glass door or screen', group: 'Shower', kinds: ['shower-door'], draws: 'glass-door' },
  'grab-bar': { does: 'Grab bar', group: 'Shower', kinds: ['bath-accessory'], named: /grab/i, draws: 'towel-bar' },
  tub: { does: 'Bathtub', group: 'Bath', kinds: ['tub'], draws: 'tub', own: true },
  toilet: { does: 'Toilet', group: 'Bath', kinds: ['toilet'], draws: 'toilet', own: true },
  basin: { does: 'Wash basin', group: 'Bath', kinds: ['basin'], draws: 'basin', own: true },
  faucet: { does: 'Bathroom faucet', group: 'Bath', kinds: ['faucet'], draws: 'faucet' },
  'towel-bar': { does: 'Towel bar', group: 'Bath', kinds: ['bath-accessory'], named: /towel/i, draws: 'towel-bar' },
  hook: { does: 'Robe hook', group: 'Bath', kinds: ['bath-accessory'], named: /hook/i },
  'paper-holder': { does: 'Toilet paper holder', group: 'Bath', kinds: ['bath-accessory'], named: /paper|tissue/i },
  sink: { does: 'Kitchen sink', group: 'Kitchen', kinds: ['sink'], draws: 'sink', own: true },
  'kitchen-faucet': { does: 'Kitchen faucet', group: 'Kitchen', kinds: ['kitchen-faucet'], draws: 'faucet' },
} as const satisfies Record<string, Slot>;
export type SlotId = keyof typeof SLOTS;
export const SLOT_IDS = Object.keys(SLOTS) as SlotId[];
const slotOf = (id: SlotId): Slot => SLOTS[id];
const suits = (id: SlotId, p: Product): boolean => { const { named, not } = slotOf(id), text = `${p.name} ${p.about}`; return (!named || named.test(text)) && !not?.test(p.name); };

export type Wish = { finish: Family; /** Whose, where there is a choice. Empty for any. */ maker: string; /** Words for the style, looked for in what the catalog says of a product: "traditional", "round". */ like: string;
  /** Places wanted besides those the space calls for, and those not wanted. */ add: SlotId[]; without: SlotId[]; picks: { slot: SlotId; product: string; item: string }[];
  /** Surface the shower valve goes on; empty lets the app choose. */ wall: string; /** Cut the holes in the tile. */ holes: boolean };
export type FixtureLine = { slot: SlotId; does: string; product: Product | null; item: Item | null; finish: string; why: string; check: string; source: string; skipped: boolean; /** The part of `check` about the tile and the rim of the tub, which no longer holds once the tile runs to it. */ rim?: string; /** In the box of something else, which is named. */ inBox: string; part: string; others: { product: string; item: string; name: string }[] };
export type FixturePlan = { job: Job; lines: FixtureLine[]; warnings: string[]; /** What the app did beyond choosing. */ notes: string[]; /** Places that can be added. */ more: SlotId[] };

const drawsAs = (t: Thing, slot: SlotId, job: Job): boolean => {
  const d = slotOf(slot).draws, part = job.parts.find(p => p.id === t.part), own = part?.fixture?.slot;
  if (own) { const box = inBoxOf([part!]); return box.size ? (own === slot || box.has(slot)) && t.kind === d : own === slot; } // a set is drawn as all that is in its box
  return d !== undefined && slot !== 'grab-bar' && (t.kind === d || slot === 'shower-door' && (t.kind === 'glass' || t.kind === 'glass-slider')) && (t.kind !== 'faucet' || (slot === 'kitchen-faucet') === job.things.some(x => x.kind === 'sink'));
};
/** A hand shower beside a head needs its water from the wall, and something that sends it there. */
const FOR_HAND = ['elbow', 'diverter', 'diverter-valve'] as const, withHand = (out: Set<SlotId>) => { for (const s of FOR_HAND) out.add(s); };
/** What the drawing and the things in the room call for. */
export function calledFor(job: Job, w = workGroups(job)): SlotId[] {
  const drawn = (id: SlotId) => job.things.some(t => drawsAs(t, id, job)), shower = w.groups.has('pan'), tub = !shower && (w.groups.has('wet-walls') || drawn('tub')), out = new Set<SlotId>();
  if (shower || tub) for (const id of ['valve', 'rough-valve', 'shower-head', 'shower-arm'] as const) out.add(id);
  if (tub) { out.add('tub-spout'); out.add('tub'); }
  if (shower && (w.groups.get('curb') ?? []).filter(s => Math.abs(s.place.tiltDeg) < 45).length === 1) out.add('shower-door'); // the doors of the catalog fit one opening between two walls
  for (const id of SLOT_IDS) if (drawn(id)) out.add(id);
  if (out.has('basin')) out.add('faucet');
  if (out.has('sink')) out.add('kitchen-faucet');
  if (out.has('hand-shower')) withHand(out);
  return SLOT_IDS.filter(id => out.has(id));
}
/** Places that got another metal than the one asked for, because the catalog has nothing there in it. */
export const offFinish = (plan: FixturePlan, finish: Family): FixtureLine[] => plan.lines.filter(l => l.product && !l.skipped && !slotOf(l.slot).own && (f => f !== null && f !== finish)(familyOf(l.finish)));
/** Where something is not to be had in the metal asked for: the metals in which every place can be filled, with the trim that leads each, and whether leaving the hand shower out is enough. */
export function wholeSets(start: Job, c: Catalog, wish: Wish): { sets: { family: Family; lead: string }[]; noHand: boolean } {
  const whole = (w: Wish) => { const plan = chooseFixtures(start, c, { ...w, picks: [] }); return !offFinish(plan, w.finish).length && plan.lines.every(l => l.product || l.inBox || l.skipped || l.slot === 'shower-door') ? plan : null; };
  return { sets: (Object.keys(FAMILIES) as Family[]).filter(f => f !== wish.finish && f !== 'white').flatMap(family => { const p = whole({ ...wish, finish: family })?.lines.find(l => l.product && !slotOf(l.slot).own)?.product; return p ? [{ family, lead: `${p.maker} ${p.name}` }] : []; }),
    noHand: !wish.without.includes('hand-shower') && !!whole({ ...wish, without: [...wish.without, 'hand-shower'] }) };
}
/** The choices as they stand in the job, to open them again. */
export function startWish(job: Job): Wish {
  const mine = job.parts.filter(p => p.fixture), called = calledFor(job), metal = mine.filter(p => !slotOf(p.fixture!.slot as SlotId)?.own).map(p => familyOf(p.fixture!.finish)).find(f => f) ?? null, slots = new Set(mine.map(p => p.fixture!.slot as SlotId)), boxed = inBoxOf(mine);
  return { finish: metal ?? 'chrome', maker: '', like: '', add: [...slots].filter(s => s in SLOTS && !called.includes(s)), without: mine.length ? called.filter(s => !slots.has(s) && !boxed.has(s)) : [], picks: mine.filter(p => p.fixture!.slot in SLOTS).map(p => ({ slot: p.fixture!.slot as SlotId, product: p.product, item: p.sku })), wall: '', holes: true };
}
/** Places a set in the job already fills; its part says so in its note. */
const inBoxOf = (parts: Part[]): Set<SlotId> => new Set(parts.flatMap(p => { const m = /In the box: (.*)\.$/.exec(p.note); return m ? SLOT_IDS.filter(s => m[1].split(', ').includes(SLOTS[s].does.toLowerCase())) : []; }));
const HAS: Record<NonNullable<Product['has']>[number], SlotId> = { 'valve-trim': 'valve', 'shower-head': 'shower-head', 'shower-arm': 'shower-arm', 'hand-shower': 'hand-shower', 'tub-spout': 'tub-spout' };

const mmPair = (p: [string, string] | null | undefined): [number, number] | null => p ? [tidy(lengthMm(p[0])), tidy(lengthMm(p[1]))] : null;
export const keyOf = (i: Item) => i.sku ?? i.name;
/** The finished opening over the curb: its length less the tile on the walls at its ends. Null without a curb. */
export function doorway(job: Job, w: Work = workGroups(job)): { width: number; curb: Surface } | null {
  const flat = (w.groups.get('curb') ?? []).filter(s => Math.abs(s.place.tiltDeg) < 45), long = (s: Surface) => { const b = bounds([s.outline]); return Math.max(b.x1 - b.x0, b.y1 - b.y0); }, curb = flat.sort((a, b) => long(b) - long(a))[0];
  if (!curb) return null;
  const walls = new Set(w.all.flatMap(m => m.one.surface === curb ? [m.other.surface] : m.other.surface === curb ? [m.one.surface] : []).filter(s => s.type === 'wall'));
  return { width: tidy(long(curb) - [...walls].reduce((n, s) => n + faceOf(job, s), 0)), curb };
}
/** How high above the floor the tile over a tub starts: side walls may run past the tub to the floor, so the highest foot counts. Null without a tub. */
export function tileOver(job: Job, w: Work = workGroups(job)): number | null {
  const feet = (w.groups.get('wet-walls') ?? []).filter(s => s.type === 'wall' && Math.abs(s.place.tiltDeg - 90) < 10).map(s => s.place.z + bounds([s.outline]).y0), most = Math.max(...feet);
  return feet.length && most > inches(8) ? tidy(most) : null;
}
/** The place a tub has between the boards, long side and front to back: how long the walls are where they stand on its rim, for side walls may run past it to the floor. A tub that is drawn says it where the walls do not. */
export function tubPlace(job: Job, w: Work = workGroups(job)): [number, number] | null {
  const foot = tileOver(job, w), drawn = job.things.find(t => t.kind === 'tub'), on = foot === null ? [] : (w.groups.get('wet-walls') ?? []).filter(s => s.type === 'wall' && Math.abs(s.place.tiltDeg - 90) < 10).map(s => ({ turn: s.place.turnDeg, long: s.outline.reduce((n, a, i) => { const b = s.outline[(i + 1) % s.outline.length]; return Math.abs(a[1] - b[1]) < 1 && Math.abs(s.place.z + a[1] - foot) < 1 ? n + Math.abs(a[0] - b[0]) : n; }, 0) })).filter(x => x.long > 1).sort((a, b) => b.long - a.long);
  const ends = on.slice(1).filter(x => Math.abs(Math.sin((x.turn - on[0].turn) * Math.PI / 180)) > 0.9); return on.length && ends.length ? [tidy(on[0].long), tidy(Math.min(...ends.map(x => x.long)))] : drawn ? [drawn.size[0], drawn.size[1]] : null;
}
/** Which end of the tub the water is at, for someone who stands before it: that of the wall the valve goes on. Null where the valve is on the long wall, or nobody can tell. */
function drainEnd(w: Work, valve: Surface | null): 'left' | 'right' | null {
  const long = (w.groups.get('wet-walls') ?? []).filter(s => s.type === 'wall' && s !== valve && Math.abs(s.place.tiltDeg - 90) < 10).map(s => ({ s, b: bounds([s.outline]) })).sort((a, b) => (b.b.x1 - b.b.x0) - (a.b.x1 - a.b.x0))[0]; if (!valve || !long) return null;
  const { s, b } = long, v = bounds([valve.outline]); if (v.x1 - v.x0 > b.x1 - b.x0 + 1) return null; const mid = toRoom(valve, [(v.x0 + v.x1) / 2, 0]), o = toRoom(s, [b.x0, 0]), e = toRoom(s, [b.x1, 0]), wide = b.x1 - b.x0, across = ((mid[0] - o[0]) * (e[0] - o[0]) + (mid[1] - o[1]) * (e[1] - o[1])) / wide;
  return across < 0.2 * wide ? 'left' : across > 0.8 * wide ? 'right' : null;
}
/** The end a tub drains at, by the name of the item; null for one in the middle or that does not say. */
const drainsAt = (i: Item | null): 'left' | 'right' | null => { const m = /\b(left|right)[ -](hand )?drain\b/i.exec(i?.name ?? ''); return m ? m[1].toLowerCase() as 'left' | 'right' : null; };
/** What a tub of this height leaves wrong under tile that starts at `foot`. The lip of a tub reaches about an inch up behind the tile, so less than that is no matter. */
export const tubGap = (height: number, foot: number): number => Math.abs(height - foot) <= inches(1) + 1 ? 0 : height - foot;
/** The wall the valve goes on: where one is drawn already, or the narrowest wet wall without a niche or window. */
function valveWall(job: Job, w: Work, asked: string): Surface | null {
  const walls = (w.groups.get('wet-walls') ?? []).filter(s => s.type === 'wall' && Math.abs(s.place.tiltDeg - 90) < 10), named = walls.find(s => s.id === asked);
  if (asked && !named) throw new Error(`There is no wet wall “${asked}”. There are: ${walls.map(s => s.id).join(', ') || 'none'}.`);
  const drawn = job.things.filter(t => t.kind === 'shower-valve' || t.kind === 'shower-head').map(t => holeFor(job, t)?.surface).find(s => s), wide = (s: Surface) => { const b = bounds([s.outline]); return b.x1 - b.x0; };
  return named ?? drawn ?? walls.filter(s => wide(s) > 500).sort((a, b) => Number(a.openings.some(o => o.type !== 'pipe')) - Number(b.openings.some(o => o.type !== 'pipe')) || wide(a) - wide(b))[0] ?? null;
}

const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter(x => x.length > 3 && !/^(shower|valve|trim|with|series|collection|bath|faucet|handle|single|inch|function|setting)$/.test(x));
const shineOf = (finish: string): Thing['finish'] => /matte|flat/i.test(finish) ? 'matte' : /polished|chrome/i.test(finish) && !/brushed|satin/i.test(finish) ? 'gloss' : 'satin';
/** What is only known roughly is said in steps of 1/8 in or 1 mm. */
const rough = (n: number, units: Job['units']) => units === 'in' ? Math.round(n / EIGHTH) * EIGHTH : Math.round(n);
const slides = (p: Product) => /slid|bypass/i.test(`${p.name} ${p.about}`);
/** Facts that matter while the wall is open or the glass is ordered. */
const SETS = /depth|rough|plaster|thick|thin|mounting|plumb|curb|threshold|flange|spout drop|blocking|backing|cabinet|cut-?out/i;
/** mm: a hole is drawn in steps the trade has bits for. */
const EIGHTH = 3.175;

/** Finds a place along a wall for a toilet or basin that is not drawn yet, with what it stands on (view/stage.ts, which knows the room). Null when there is none. */
export type Stand = (job: Job, kind: 'toilet' | 'basin', size: Thing['size'], /** A basin that is fixed under the counter, not one that stands on it. */ under: boolean) => Thing[] | null;
/** The handles of cabinets that are drawn go with the metal of the room; they are on no list. A color that somebody gave them stays. */
export function withHandles(job: Job, family: Family): Job {
  const metal = FAMILY_COLORS[family], ours = new Set(Object.values(FAMILY_COLORS)), goes = (t: Thing) => /^(vanity|base-cabinets|wall-cabinets)$/.test(t.kind) && t.metal !== metal && (t.metal === undefined || ours.has(t.metal));
  return family === 'white' || !job.things.some(goes) ? job : { ...job, things: job.things.map(t => goes(t) ? { ...t, metal } : t) };
}
/** Chooses the fixtures and puts them into a copy of the job. What an earlier run put in is taken out first. */
export function chooseFixtures(start: Job, c: Catalog, wish: Wish, stand: Stand = () => null): FixturePlan {
  const w = workGroups(start), called = calledFor(start, w), asked = new Set([...called, ...wish.add]), out = (s: SlotId) => wish.without.includes(s),
    /** A hand shower that is all there is gets its water straight from the valve: nothing to choose between. */ alone = asked.has('hand-shower') && (out('shower-head') || !asked.has('shower-head')) && (out('tub-spout') || !asked.has('tub-spout')),
    had = start.parts.filter(p => p.fixture), /** What feeds a hand shower goes when it goes, unless it is asked for once more: somebody else may bring the hand shower. */ handLess = asked.has('hand-shower') && out('hand-shower'), boughtHand = had.some(p => p.fixture!.slot === 'hand-shower'), dry = (s: SlotId) => handLess && (FOR_HAND as readonly SlotId[]).includes(s) && (boughtHand || !wish.add.includes(s === 'diverter-valve' ? 'diverter' : s)),
    wanted = SLOT_IDS.filter(s => { if (asked.has('hand-shower')) withHand(asked); if (asked.has('basin')) asked.add('faucet'); return asked.has(s) && !dry(s) && !(alone && /^diverter/.test(s) && !wish.add.includes(s)); }), lines: FixtureLine[] = [], warnings: string[] = [], notes: string[] = [], fresh = new Set<string>(), len = (n: number) => formatLength(n, start.units), about8 = (n: number) => len(rough(n, start.units));
  let job: Job = { ...start, parts: start.parts.filter(p => !p.fixture) };
  const tub = wanted.includes('tub-spout'), foot = tub ? tileOver(start, w) : null, door = doorway(start, w), boxed = new Map<SlotId, string>();
  let lead: Product | null = null, wall: Surface | null | undefined, newBar = '';

  for (const slot of wanted) {
    const s = slotOf(slot), base = { slot, does: s.does, inBox: '', part: '', skipped: wish.without.includes(slot) }, from = boxed.get(slot);
    if (from) { lines.push({ ...base, skipped: false, product: null, item: null, finish: '', why: '', check: '', source: '', inBox: from, others: [] }); if (base.skipped) warnings.push(`${s.does}: left out, but it comes in the box of ${from}. Take a trim that is sold by itself.`); continue; }
    const trim: Product | null = lines.find(l => l.slot === s.behind && !l.skipped)?.product ?? null, needs = trim?.needs;
    // A trim that says nothing about a valve either has it in its box or was not read closely enough: no valve is guessed for it.
    const all = c.products.filter(p => s.kinds.includes(p.kind) && suits(slot, p) && (!s.behind || !!needs?.includes(p.id)) && (slot !== 'shower-door' || /tub/i.test(p.name) === tub) && (p.kind !== 'shower-set' || p.has!.includes('valve-trim') && (tub || !p.has!.includes('tub-spout'))));
    if (s.behind && (!trim || !needs)) {
      if (trim) lines.push({ ...base, product: null, item: null, finish: '', why: '', check: `The sheet of ${trim.name} names no separate valve in the catalog. Read whether its valve is in the box.`, source: '', others: [] });
      continue;
    }
    /** A screen that is drawn stays a screen, and a door a door. */
    const screen = start.things.some(t => t.kind === 'glass' && drawsAs(t, 'shower-door', start)) || !door, fixed = (p: Product) => /fixed|screen|walk-in/i.test(p.name) && !/door/i.test(p.name);
    const like = words(wish.like), leadWords = lead ? words(lead.name) : [];
    const opening = (p: Product) => { const o = mmPair(p.fit?.opening); return slot !== 'shower-door' || !door || !o ? 1 : door.width > o[0] - 1 && door.width < o[1] + 1 ? 0 : 2; };
    const high = (p: Product) => { const h = slot === 'tub' && foot !== null ? p.fit?.body[2] : null; return h ? lengthMm(h) : null; };
    /** How far a tub of the catalog is from the place it has, long side and front to back; less than 3/4 in short of it or 1/4 in over is no matter. Tile usually runs on a little past the front of a tub, so one that stands out past its side walls is the worse choice (our own weight). */
    const place = slot === 'tub' ? tubPlace(start, w) : null, off2 = (p: Product): [number, number] => { const [a, b] = [0, 1].map(k => { const own = p.fit?.body[k], d = place && own ? lengthMm(own) - place[k] : 0; return d <= inches(0.25) + 0.1 && d >= -inches(0.75) - 0.1 ? 0 : d; }); return [a, b]; }, misfit = (p: Product) => off2(p).reduce((n, d) => n + (d > 0 ? 4 * d : -d), 0);
    const end = slot === 'tub' && w.groups.has('wet-walls') ? drainEnd(w, wall ??= valveWall(start, w, wish.wall)) : null, wrongEnd = (i: Item) => !!end && !!drainsAt(i) && drainsAt(i) !== end;
    const rank = (p: Product, i: Item): number[] => {
      const text = `${p.name} ${p.about}`.toLowerCase(), family = familyOf(i.name), metal = finishIn(i, wish.finish) !== undefined;
      return [Number(p.kind === 'shower-set' && p.has!.some(x => HAS[x] !== slot && out(HAS[x]))), slot === 'shower-door' ? Number(fixed(p) !== screen) : 0, opening(p), Number(wrongEnd(i)), s.own ? family === 'white' || family === null ? 0 : 1 : metal ? 0 : 1, -like.filter(x => text.includes(x)).length, wish.maker && p.maker !== wish.maker ? 1 : 0, misfit(p), high(p) === null ? 0 : Math.abs(tubGap(high(p)!, foot!)), lead && p.maker !== lead.maker ? 1 : 0, -leadWords.filter(x => text.includes(x)).length,
        slot === 'valve' && tub ? Number(!p.has?.includes('tub-spout')) : 0, Number(i.sku === null)];
    };
    const ranked = all.flatMap(p => p.items.map(i => ({ p, i, r: rank(p, i) }))).sort((a, b) => { const k = a.r.findIndex((x, n) => x !== b.r[n]); return k < 0 ? 0 : a.r[k] - b.r[k]; });
    const pick = wish.picks.find(x => x.slot === slot), mine = pick && ranked.find(x => x.p.id === pick.product && (keyOf(x.i) === pick.item || !pick.item)), own = mine ?? ranked[0];
    if (pick && !mine) warnings.push(s.behind ? `The valve chosen before does not go with this trim, so another was taken.` : `${s.does}: ${pick.item || pick.product} is not in the catalog any more, so the app chose again.`);
    // One of each other product first, in the best finish it has, then the other finishes.
    const firsts = [...new Map(ranked.toReversed().map(x => [x.p.id, x])).values()].reverse(), fits = slot === 'shower-door' && ranked.some(x => opening(x.p) === 0), others = [...new Set([...firsts, ...ranked])].filter(x => !fits || opening(x.p) === 0).filter(x => x.i !== own?.i).slice(0, 60).map(({ p, i }) => ({ product: p.id, item: keyOf(i), name: `${p.maker} ${itemName(p, i)}` }));
    if (!own) { lines.push({ ...base, product: null, item: null, finish: '', why: '', check: 'Not in the catalog yet. Add one by hand under Buying list.', source: '', others }); continue; }
    // Without a curb nobody knows how wide the opening is, so no ready glass is put on the list unasked.
    const bare = slot === 'shower-door' && !door && !start.things.some(t => drawsAs(t, slot, start));
    if (bare && !mine) { lines.push({ ...base, product: null, item: null, finish: '', why: '', check: base.skipped ? '' : NO_CURB, source: '', others }); if (!base.skipped) notes.push(`Glass: ${NO_CURB}`); continue; }
    // Drawn at the width of the opening, a door that is not made for it would show glass nobody sells, and be ordered.
    const none = slot === 'shower-door' && !!door && !mine && !fits && opening(own.p) === 2;
    if (none) { const check = `${NO_GLASS} The opening is about ${about8(door!.width)} between finished walls. So none is put on the list or drawn. An open shower with one fixed sheet is made the same way.`; lines.push({ ...base, product: null, item: null, finish: '', why: '', check: base.skipped ? '' : check, source: '', others }); if (!base.skipped) notes.push(`Glass: ${check}`); continue; }
    const { p, i } = own, f = p.fit, several = finishesOf(i.name).length > 1, finish = !s.own && finishIn(i, wish.finish) || finishesOf(i.name)[0] || p.name, off = !s.own && familyOf(finish) !== wish.finish, checks: string[] = [];
    if (off && !mine) checks.push(`Not found in ${FAMILIES[wish.finish].toLowerCase()}: this one is ${finish}.`);
    if (i.sku === null) checks.push('No item number was found for it.');
    if (slot === 'shower-door' && door) { const o = mmPair(f?.opening); checks.push(!o ? `Its sheet gives no opening. Yours is about ${about8(door.width)} between finished walls.` : opening(p) === 2 ? `It fits openings from ${len(o[0])} to ${len(o[1])}, and yours is about ${about8(door.width)}.` : `Measure the opening when the tile is on: it is about ${about8(door.width)} in the drawing.`); }
    if (slot === 'shower-door' && door && opening(p) === 2 && !fits) checks.push(NO_GLASS);
    if (bare) checks.push('It is on the list and not drawn: without a curb the app does not know where it stands. Draw the glass at its place, and measure the opening when the tile is on.');
    const rim = high(p) !== null && tubGap(high(p)!, foot!) ? `It is ${len(high(p)!)} high, and the tile starts ${about8(foot!)} above the floor. Take another tub, or draw the tile from the rim of this one.` : ''; if (rim) checks.push(rim);
    if (place) {
      const [long, deep] = off2(p), body = [0, 1].map(k => len(lengthMm(p.fit?.body[k] ?? '0 in')));
      if (long) checks.push(`It is ${body[0]} long, and the place drawn for it is ${len(place[0])}: ${long > 0 ? 'it does not go in there' : `${len(-long)} stay open that have to be built up`}. Take another tub, or measure between the studs again.`);
      if (deep) checks.push(`It is ${body[1]} from front to back, and the side walls are ${len(place[1])}: ${deep > 0 ? `its front stands ${len(deep)} out past the tile` : `they run ${len(-deep)} on past its front, where the tile needs to go down to the floor or end on a trim`}.`);
    }
    if (slot === 'tub' && drainsAt(i)) { const other = p.items.find(x => drainsAt(x) === end); checks.push(!end ? `Its drain is at the ${drainsAt(i)} end as you stand before it, and the drawing does not say at which end the water comes: check it before ordering.` : wrongEnd(i) ? `WRONG END: its drain is on the ${drainsAt(i)} as you stand before the tub, and the valve is on the wall at the ${end}.${other ? ` Take ${itemName(p, other)}${other.sku ? `, item ${other.sku}` : ''}.` : ''}` : `Its drain is on the ${end} as you stand before it, under the valve. Compare it with the drain that is in the floor.`); }
    if (s.wall && f && !f.hole && f.plate && slot !== 'shower-head') checks.push('Its sheet gives no hole size, so a starting size is used.');
    const why = mine ? 'Your choice.' : [s.behind ? `${trim!.name} needs it.` : slot === 'shower-door' && opening(p) === 0 ? 'Fits the opening.' : '', !s.own && !off ? `${FAMILIES[wish.finish]}${lead && p.maker === lead.maker ? ', by the same maker as the trim' : ''}.` : '', slot === 'valve' && p.kind === 'shower-set' ? 'One box for trim and head.' : ''].filter(Boolean).join(' ') || 'The first that fits.';
    const line: FixtureLine = { ...base, product: p, item: i, finish, why, check: checks.join(' '), ...rim ? { rim } : {}, source: sourceLine(c, p, 'sku'), others };
    lines.push(line);
    if (base.skipped) continue;
    lead ??= s.own ? null : p;
    const box = p.kind === 'shower-set' ? p.has!.map(x => HAS[x]).filter(x => x !== slot) : [];
    for (const x of box) boxed.set(x, p.name);
    const before = had.find(x => x.product === p.id && x.sku === (i.sku ?? '')), id = newId(`${p.maker} ${i.sku ?? p.name}`, job.parts.map(x => x.id)), at = new Set(start.things.filter(t => drawsAs(t, slot, start)).map(t => t.id)), count = Math.max(1, before?.count ?? 0, slot === 'hook' ? 1 : at.size);
    const part: Part = { ...asPart(c, p, i, id, count, `${s.does}${several ? `. Order it in ${finish}` : ''}${box.length ? `. In the box: ${box.map(x => SLOTS[x].does.toLowerCase()).join(', ')}.` : ''}`), price: before?.price ?? listPartPrice(c, p, i), verified: before?.verified ?? false,
      fixture: { slot, finish, hole: mmPair(f?.hole), plate: f?.plate ? tidy(lengthMm(f.plate)) : null, depth: mmPair(f?.depth), opening: mmPair(f?.opening), notes: p.facts.filter(x => SETS.test(x.label) && !(slot === 'shower-door' && !door && /curb|threshold/i.test(x.label))).map(x => `${x.label}: ${x.value.replace(/\.+$/, '')}`).join('. '), needs: p.needs ?? [] } };
    job = { ...job, parts: [...job.parts, part] }; line.part = id;
    // ---- In the room ----
    for (const draw of [slot, ...box]) {
      const d = slotOf(draw);
      if (!d.draws) continue;
      const old = job.things.filter(t => drawsAs(t, draw, start));
      if (!old.length && (draw === 'toilet' || draw === 'basin')) {
        const usual = PRESETS[d.draws].size.map(inches), size = usual.map((n, k) => { const own = f?.body[k]; return own ? lengthMm(own) : n; }) as Thing['size'], hung = /under-?mount/i.test(p.name), into = draw === 'basin' ? inVanity(job, size, hung) : null, made = into ? null : stand(job, draw, size, hung);
        if (into) { job = into.job; old.push(into.basin); line.check = [line.check, 'Drawn on the cabinet of the vanity that stood there, in place of the basin and faucet it was drawn with.'].filter(Boolean).join(' '); }
        else if (made) { job = { ...job, things: [...job.things, ...made] }; old.push(made.at(-1)!); }
        if (!into) line.check = [line.check, made ? `Drawn at a wall where there was room, as a start: move it to where its drain is.${draw === 'basin' ? ' The cabinet and counter are only drawn, and on no list.' : ''}` : 'No free wall was found for it, so it is on the list and not drawn.'].filter(Boolean).join(' ');
      }
      // A faucet for a basin that stands on a cabinet goes behind it.
      const bowl = draw === 'faucet' && !old.length && job.things.find(t => t.kind === 'basin'), on = bowl && job.things.find(t => t.name === COUNTER && Math.abs(t.at.z - bowl.at.z - bowl.size[2]) < 5), under = bowl && (on || job.things.find(t => t.name === UNDER && Math.abs(t.at.z + t.size[2] - bowl.at.z) < 5));
      if (bowl && under) { const fresh = newThing(job, d.draws), [x, y, z] = toRoom(backOf(bowl), [(bowl.size[0] - fresh.size[0]) / 2, 0], -inches(3.5)); old.push({ ...fresh, at: { x: tidy(x), y: tidy(y), z: tidy(on ? on.at.z + on.size[2] : z) }, turnDeg: bowl.turnDeg }); job = { ...job, things: [...job.things, ...old] }; }
      if (!old.length) {
        const on = d.wall ? wall ??= valveWall(start, w, wish.wall) : draw === 'grab-bar' ? widest(w) : draw === 'shower-door' ? door?.curb ?? null : null;
        if (!on && draw === 'faucet' && job.things.some(t => t.kind === 'vanity')) line.check = [line.check, 'The vanity in the drawing shows a faucet of its own, so this one is on the list and not drawn. Add a basin too, and both are drawn on that cabinet.'].filter(Boolean).join(' ');
        if (!on) continue; // where a toilet or a tub goes is not guessed
        const one = newThing(job, d.draws, on); if (d.wall) fresh.add(one.id);
        old.push(d.wall ? toRound(draw === 'hand-shower' ? beside(job, one, on) : draw === 'diverter' ? above(job, one, on) : one, start.units) : one); if (draw === 'grab-bar') { newBar = one.id; line.check = [line.check, `Drawn in the middle of ${on.name}, ${len(grabUp(start.units))} above the floor line to its middle, as a start of our own: ask the user where they want to hold on, and move it there.`].filter(Boolean).join(' '); } job = { ...job, things: [...job.things, ...old] };
        if (draw === 'shower-door' && door) old[0].size = [door.width, old[0].size[1], old[0].size[2]];
        if (draw === 'shower-door') job = { ...job, things: job.things.map(t => t === old[0] ? centred(newThing(start, d.draws!, on), old[0].size) : t) }, old[0] = job.things.at(-1)!;
      }
      const mm = draw === slot ? f?.body.map(x => x === null ? null : lengthMm(x)) ?? [] : [], named = draw === 'grab-bar' && !mm[0] && /^(\d+(?:\.\d+)?) in\b/.exec(i.name); if (named) mm[0] = inches(+named[1]); // a bar is sold by its length
      const plate = draw === slot && part.fixture!.plate;
      for (const t of old) {
        const size = t.size.map((n, k) => draw === 'shower-door' ? k === 2 || k === 0 && !door ? mm[k] ?? n : n : draw === 'valve' ? k === 1 ? mm[1] ?? n : plate || n : draw === 'shower-head' ? k === 0 ? mm[0] ?? n : n : mm[k] ?? n).map(n => tidy(Math.max(1, n!))) as Thing['size'];
        const next: Thing = { ...centred(t, size), name: `${SLOTS[draw].does}`, part: id, ...draw === 'shower-door' ? { metal: FAMILY_COLORS[familyOf(finish) ?? wish.finish], ...slides(p) ? { kind: 'glass-slider' as const, size: [size[0], inches(2.5), size[2]] as Thing['size'] } : t.kind === 'glass-slider' ? { kind: 'glass-door' as const, size: [size[0], inches(0.375), size[2]] as Thing['size'] } : {} } : { color: i.color ?? (d.own ? t.color : FAMILY_COLORS[familyOf(finish) ?? wish.finish]), finish: d.own ? t.finish : shineOf(finish) } };
        if (draw === 'grab-bar' && t.id === newBar) next.at = { ...next.at, z: tidy(grabUp(start.units) - size[2] / 2) };
        job = { ...job, things: job.things.map(x => x.id === t.id ? next : x) };
      }
    }
  }
  if (lead) job = withHandles(job, wish.finish);
  // The holes come last, when the arm that covers the hole of the head is known.
  if (wish.holes) for (const t of job.things) {
    const slot = SLOT_IDS.find(s => slotOf(s).wall && drawsAs(t, s, job));
    if (!slot || !t.part || !holeFor(job, t)) continue;
    const asked = asksOf(job, t), gap = gapAt(job, holeFor(job, t)!.surface), most = asked.plate === null ? Infinity : asked.plate - 2 * (gap + COVER), middle = asked.hole && Math.max(asked.hole[0], Math.min((asked.hole[0] + asked.hole[1]) / 2, most));
    const one = middle === null ? undefined : asked.hole![0] === asked.hole![1] ? middle : Math.max(asked.hole![0], Math.floor(middle / EIGHTH + 1e-6) * EIGHTH);
    job = { ...job, surfaces: cutHole(job, t, one && tidy(one)) };
  }
  // A usual height is only a start, so fittings that were not on the wall before go to the tile. One that somebody has placed stays.
  const piped = wish.holes && fresh.size ? pipesToTile(job, fresh) : null;
  if (piped) { job = piped.job; notes.push(`Moved from the usual place so that their holes leave no strip of tile that breaks: ${pipeWords(job, piped.moved)}. ${piped.now ? `${piped.now} narrow pieces beside them stay. ` : ''}Give the plumber the new places; if the pipes are in the wall already, put the fittings where those are.`); }
  // Glass that this tool drew for a door goes with the door. A pane or door that somebody drew without a product stays.
  const noDoor = wish.without.includes('shower-door') ? job.things.filter(t => drawsAs(t, 'shower-door', job) && (start.parts.some(p => p.id === t.part) ? start.parts.some(p => p.id === t.part && p.fixture?.slot === 'shower-door') : /* its product went off the list before */ t.name === SLOTS['shower-door'].does)) : [];
  if (noDoor.length) { job = { ...job, things: job.things.filter(t => !noDoor.includes(t)) }; notes.push(`Taken out of the drawing with the glass that is left out: ${noDoor.map(t => t.name.toLowerCase()).join(', ')}. Glass made to measure is drawn by shower_glass.`); }
  // Pictures of what is not in the job any more lose their product, and keep their place.
  job = { ...job, things: job.things.map(t => { if (!t.part || job.parts.some(p => p.id === t.part)) return t; const { part: _, ...rest } = t; return rest; }) };
  const still = lines.filter(l => l.skipped && slotOf(l.slot).draws && job.things.some(t => drawsAs(t, l.slot, job))).map(l => l.does.toLowerCase()); if (still.length) notes.push(`Left out of the list and still drawn: ${still.join(', ')}. That is right when somebody else brings it. If nothing goes there, remove it from the drawing, and its hole.`);
  const glass = cornerGlass(w); if (glass.length) notes.push(`The glass turns a corner, and the catalog has no ready one: have a glass shop make it to measure. Along the middle of the curb, from the finished wall to the corner of the glass, it is about ${glass.map(g => `${about8(g.length)} on ${g.run.top.name.replace(/, top$/, '')}`).join(' and ')}. The shop measures again when the tile is on.`);
  const left = job.things.some(t => t.kind === 'diverter' && !t.part) ? ' Its diverter is still drawn: remove it with its hole if nothing goes there.' : '';
  if (handLess && !wanted.some(s => (FOR_HAND as readonly SlotId[]).includes(s))) notes.push('The diverter, its valve and the supply elbow feed the hand shower, so they are left out with it. If somebody else brings the hand shower, add “diverter” and “elbow” again.' + left);
  const lone = lines.some(l => l.slot === 'elbow' && l.part) && !job.things.some(t => t.kind === 'hand-shower'); if (lone) warnings.push('The supply elbow of the hand shower is on the list, but no hand shower is drawn, so its water has no place and no hole. Settle it with the plumber before the wall is closed.');
  const onto = wish.wall ? valveWall(start, w, wish.wall) : null, stays = onto && !wall ? job.things.filter(t => (t.kind === 'shower-valve' || t.kind === 'shower-head') && t.part).flatMap(t => { const s = holeFor(job, t)?.surface; return s && s.id !== onto.id ? [{ t, s }] : []; }) : [];
  if (stays.length) warnings.push(`Not moved to ${onto!.name}: ${stays.map(x => `${x.t.name.toLowerCase()} on ${x.s.name}`).join(', ')}. What is drawn keeps its place. To move it, take it out of the drawing with its hole first, then choose again with this wall.`);
  const makers = new Set(lines.filter(l => l.part && !slotOf(l.slot).own && l.slot !== 'shower-door').map(l => l.product!.maker));
  if (makers.size > 1) warnings.push(`The metal comes from ${[...makers].join(' and ')}. Finishes of two makers seldom match exactly: compare samples before you order.`);
  // With a seat in the shower the bar is for getting up from it, so it hangs beside the seat and not in the middle of the widest wall.
  const seated = newBar ? barAtSeat(job, newBar, w.groups.get('wet-walls') ?? []) : null;
  if (seated) { job = seated.job; const at = grabBars(job).find(b => b.thing.id === newBar); for (const l of lines) if (l.slot === 'grab-bar') l.check = l.check.replace(/Drawn in the middle of .*?, as a start of our own: /, `Drawn ${len(seated.aside)} from ${seated.seat.name}, for getting up from it${at ? `: ${barPlace(job, at)}` : ` on ${seated.wall.name}`}. A start of our own: `); }
  // Over a niche or a window nothing holds a grab bar.
  const clear = clearBars(job); if (clear.said.length) { job = clear.job; notes.push(...clear.said); for (const l of lines) if (l.part && clear.moved.includes(l.part)) l.check = l.check.replace('Drawn in the middle of ', 'Drawn on '); }
  return { job, lines, warnings, notes, more: SLOT_IDS.filter(s => !wanted.includes(s) && !slotOf(s).behind && c.products.some(p => slotOf(s).kinds.includes(p.kind) && suits(s, p))) };
}

const NO_GLASS = 'No ready glass in the catalog fits: have a glass shop make it to measure.';
const NO_CURB = 'There is no curb to stand it on, so its opening is not known and no ready glass is put on the list. Have a glass shop measure the entrance when the tile is on and make it, or choose a ready screen yourself.';
/** What a basin without a place of its own is stood on. */
export const UNDER = 'Cabinet under the basin', COUNTER = 'Counter over the basin';
/** mm: thickness of that counter, as where a basin finds its own place (view/stage.ts). */
const TOP = 28;
/** A vanity is drawn in one piece, with a basin and a gray faucet that nobody chose. For a real basin its cabinet stays and they go. Null without one that is large enough. */
function inVanity(job: Job, size: Thing['size'], hung: boolean): { job: Job; basin: Thing } | null {
  const v = job.things.find(t => t.kind === 'vanity' && t.size[0] >= size[0] + inches(2) && t.size[1] >= size[1] + inches(3)); if (!v) return null;
  const rest = job.things.filter(t => t !== v), named = (t: Thing, taken: Thing[]): Thing => ({ ...t, id: newId(t.name, [...rest, ...taken].map(x => x.id)) }), [w, deep, h] = v.size, low = hung ? h - TOP : Math.max(inches(20), h - size[2]), { metal: _, ...body } = v;
  const cabinet = named({ ...body, name: UNDER, kind: 'base-cabinets', size: [w, deep, low] }, []), [x, y, z] = toRoom(backOf(cabinet), [(w - size[0]) / 2, hung ? low - size[2] : low], deep - size[1] - inches(hung ? 2 : 1)), over = hung ? [named({ ...cabinet, name: COUNTER, kind: 'box', at: { ...v.at, z: tidy(v.at.z + low) }, size: [w, deep, TOP], color: '#efece6' }, [cabinet])] : [];
  const basin = named({ ...cabinet, name: 'Wash basin', kind: 'basin', at: { x: tidy(x), y: tidy(y), z: tidy(z) }, size, color: PRESETS.basin.color, finish: PRESETS.basin.finish }, [cabinet, ...over]); return { job: { ...job, things: [...rest, cabinet, ...over, basin] }, basin };
}
/** Our own starting height of a grab bar, from the floor line to its middle (in), how far a hand shower starts beside the valve, and a diverter over it. */
const GRAB = 34, ASIDE = 12, OVER = 9, grabUp = (units: Job['units']): number => units === 'in' ? inches(GRAB) : 860;
/** The widest wet wall, for what is not plumbed. */
const widest = (w: Work): Surface | null => { const wide = (s: Surface) => { const b = bounds([s.outline]); return b.x1 - b.x0; }; return (w.groups.get('wet-walls') ?? []).filter(s => s.type === 'wall' && Math.abs(s.place.tiltDeg - 90) < 10).sort((a, b) => wide(b) - wide(a))[0] ?? null; };
/** A hand shower next to the valve instead of over it, on the side with more room. */
function beside(job: Job, t: Thing, wall: Surface): Thing {
  const valve = job.things.find(x => (x.kind === 'shower-valve' || x.kind === 'shower-head') && holeFor(job, x)?.surface.id === wall.id), pipe = PIPES[t.kind]!;
  if (!valve) return t;
  const b = bounds([wall.outline]), middle = (x: Thing, part: number) => onSurface(wall, toRoom(backOf(x), [x.size[0] * part, 0]))[0], at = middle(valve, 0.5), to = at + (b.x1 - at > at - b.x0 ? 1 : -1) * inches(ASIDE), [x, y] = toRoom(backOf(t), [to - middle(t, pipe.x), 0]);
  return to > b.x0 + inches(3) && to < b.x1 - inches(3) ? { ...t, at: { x: tidy(x), y: tidy(y), z: t.at.z } } : t;
}
/** A diverter over the valve, on one line with it, as plumbers set them. How far is a start of our own. */
function above(job: Job, t: Thing, wall: Surface): Thing {
  const valve = job.things.find(x => x.kind === 'shower-valve' && holeFor(job, x)?.surface.id === wall.id); if (!valve) return t;
  const middle = (x: Thing) => onSurface(wall, toRoom(backOf(x), [x.size[0] / 2, x.size[2] / 2])), [a, b] = [middle(valve), middle(t)], [x, y] = toRoom(backOf(t), [a[0] - b[0], 0]);
  return { ...t, at: { x: tidy(x), y: tidy(y), z: tidy(t.at.z + a[1] + inches(OVER) - b[1]) } };
}
/** A new fitting with its pipe at a round height above the floor line, which is what a plumber measures from. */
function toRound(t: Thing, units: Job['units']): Thing {
  const pipe = PIPES[t.kind]!, z = toRoom(backOf(t), [t.size[0] * pipe.x, t.size[2] * pipe.y])[2], step = units === 'in' ? inches(1) : 10;
  return { ...t, at: { ...t.at, z: tidy(t.at.z + Math.round(z / step) * step - z) } };
}
/** A thing in another size: it keeps its middle along the wall, and what covers a pipe keeps the pipe where it is. */
function centred(t: Thing, size: Thing['size']): Thing {
  const pipe = PIPES[t.kind], [fx, fy] = pipe && pipe.out === undefined ? [pipe.x, pipe.y] : [0.5, 0], [x, y, z] = toRoom(backOf(t), [(t.size[0] - size[0]) * fx, (t.size[2] - size[2]) * fy]);
  return { ...t, size, at: { x: tidy(x), y: tidy(y), z: tidy(z) } };
}

export type FixtureProblem = { text: string; /** The surface it belongs to, when it has one. */ surface: string | null };
/** What does not go together among the fixtures of a job, in words for the user. */
export function fixtureProblems(job: Job): FixtureProblem[] {
  const mine = job.parts.filter(p => p.fixture && p.count > 0), len = (n: number) => formatLength(n, job.units), about8 = (n: number) => len(rough(n, job.units)), out: FixtureProblem[] = [...inDoorway(job), ...onOneSpot(job)];
  if (!mine.length) return out;
  out.push(...barProblems(job));
  for (const p of mine) {
    const f = p.fixture!, drawn = job.things.filter(t => t.part === p.id), at = drawn.map(t => holeFor(job, t)?.surface.id).find(x => x) ?? null, say = (text: string) => out.push({ text, surface: at });
    const behind = f.needs.length ? job.parts.filter(x => f.needs.includes(x.product)).reduce((n, x) => n + x.count, 0) : p.count;
    if (behind < p.count) say(`${p.name}${p.sku ? ` (${p.sku})` : ''} needs a valve behind the wall that fits it, and ${behind ? 'there are fewer in the job than trims' : 'none is in the job'}. It has to be in before the wall is closed.`);
    if (f.slot === 'diverter' && !drawn.length) say(`${p.name} is on the list and has no place on a wall, so its hole is on no sheet. Choose the fixtures again under Fixtures: it is then drawn over the valve.`);
    const show = drawn.filter(t => slotOf(f.slot as SlotId)?.draws && t.kind === slotOf(f.slot as SlotId).draws).length;
    if (show > p.count) say(`${p.name}: ${show} are drawn in the room and ${p.count} on the buying list.`);
    for (const t of drawn) {
      const { hole } = asksOf(job, t), s = job.surfaces.find(s => s.openings.some(o => o.id === holeId(t))), o = s?.openings.find(o => o.id === holeId(t)), d = o && roundOf(o)?.d;
      if (hole && d && (d < hole[0] - 0.6 || d > hole[1] + 0.6)) out.push({ text: `${t.name}: its hole is drawn ${len(d)} wide, and the maker’s sheet asks for ${hole[0] === hole[1] ? len(hole[0]) : `${len(hole[0])} to ${len(hole[1])}`}.`, surface: s!.id });
    }
    if (f.slot === 'tub') { const foot = tileOver(job), t = drawn.find(t => t.kind === 'tub'), rim = t ? t.at.z + t.size[2] : 0, gap = t && foot !== null ? tubGap(rim, foot) : 0; if (gap) say(gap < 0 ? `${p.name}: its rim is ${len(rim)} above the floor, and the tile starts at ${about8(foot!)}, so about ${about8(-gap)} of wall stays bare. Take a higher tub, or draw the tile from its rim.` : `${p.name}: its rim is ${len(rim)} above the floor, and the tile starts at ${about8(foot!)}, so the tub covers about ${about8(gap)} of tile. Take a lower tub, or draw the tile from its rim.`); }
    if (f.slot === 'shower-door' && f.opening) { const door = doorway(job); if (door && (door.width < f.opening[0] - 1 || door.width > f.opening[1] + 1)) out.push({ text: `${p.name} fits an opening from ${len(f.opening[0])} to ${len(f.opening[1])}, and the one over the curb is about ${about8(door.width)} between finished walls.`, surface: door.curb.id }); }
  }
  return out;
}

/** Valves with a square guard that has to come through the tile. The sheets say why the hole is square, and in a drawing that still has it round, that it has to be cut square. */
export function guards(job: Job): { surface: Surface; text: string }[] {
  const len = (n: number) => formatLength(n, job.units), guard = guardOf(job); if (!guard) return [];
  const [a, b] = guard;
  return job.things.filter(t => t.kind === 'shower-valve').flatMap(t => {
    const surface = holeFor(job, t)?.surface, o = surface?.openings.find(o => o.id === holeId(t)), r = o && roundOf(o); if (!surface || !r) return [];
    return [{ surface, text: `${o.name}: cut this hole square. It has to take the plasterguard of the valve, ${len(a)} × ${len(b)}, whose front stands flush with the finished tile. ${r.square ? `It is drawn ${len(r.d)} square, and the tile is cut larger by its edge gap.` : `The drawing shows it round, ${len(r.d)} across, only for its place.`} Hold the trim against the hole before you cut: its plate has to cover it all round.` }];
  });
}

export type ValveHole = { surface: Surface; opening: Surface['openings'][number]; outline: Point[]; square: boolean; d: number };
/** Holes of valves that do not take the valve behind them, and the one each needs: still round where its guard is square, or not in the size its sheet asks for. */
export const valveHoles = (job: Job): ValveHole[] => { const guard = guardOf(job); return job.things.filter(t => t.kind === 'shower-valve').flatMap((t): ValveHole[] => {
  const surface = holeFor(job, t)?.surface, opening = surface?.openings.find(o => o.id === holeId(t)), r = opening && roundOf(opening), { hole } = asksOf(job, t); if (!surface || !opening || !r) return [];
  if (guard) return r.square ? [] : [{ surface, opening, outline: holeRing({ at: r.at, d: Math.max(...guard), square: true }), square: true, d: Math.max(...guard) }];
  return !hole || r.d > hole[0] - 0.6 && r.d < hole[1] + 0.6 ? [] : [{ surface, opening, outline: holeRing({ at: r.at, d: hole[1] }), square: false, d: hole[1] }];
}); };

export type ScheduleRow = { part: Part; slot: string; /** Empty for what nobody sees. */ finish: string; /** Behind the wall, so not of interest to the client. */ hidden: boolean; /** Where it is, as far as it is drawn. */ where: string; hole: string; /** How deep it is set, from the finished tile to where its sheet measures. */ depth: string; notes: string };
/** The fixtures as the plumber and the tile setter need them: where, which, how big a hole and how deep. */
export function schedule(job: Job): ScheduleRow[] {
  const bars = grabBars(job);
  const len = (n: number) => formatLength(n, job.units), range = (r: [number, number] | null) => !r ? '' : r[0] === r[1] ? len(r[0]) : `${len(r[0])} to ${len(r[1])}`, order = (p: Part) => SLOT_IDS.indexOf(p.fixture!.slot as SlotId);
  return job.parts.filter(p => p.fixture && p.count > 0).sort((a, b) => order(a) - order(b)).map(part => {
    const f = part.fixture!, spots = job.things.filter(t => t.part === part.id).flatMap(t => {
      const want = holeFor(job, t), s = want?.surface, o = s?.openings.find(o => o.id === holeId(t)) ?? want?.opening;
      if (!s || !o) return [];
      const b = bounds([s.outline]), q = bounds([o.outline]), floor = toRoom(s, [(q.x0 + q.x1) / 2, (q.y0 + q.y1) / 2])[2];
      return [`${t.name === slotOf(f.slot as SlotId)?.does ? '' : `${t.name}: `}${s.name}, middle ${len((q.x0 + q.x1) / 2 - b.x0)} from the left and ${s.type === 'wall' ? `${len(floor)} above the floor line` : `${len((q.y0 + q.y1) / 2 - b.y0)} up`}`];
    }), deep = part.fixture!.depth, held = bars.filter(b => b.part === part);
    const t = job.things.find(t => t.part === part.id) ?? (slotOf(f.slot as SlotId)?.behind ? job.things.find(t => t.kind === 'shower-valve') : undefined), wall = t && holeFor(job, t)?.surface, skin = wall ? faceOf(job, wall) : 0, board = wall?.wet && job.build?.walls === 'studs' ? boardThick(job) : 0, hidden = !!slotOf(f.slot as SlotId)?.behind;
    const drawn = job.things.filter(t => t.part === part.id).flatMap(t => { const o = job.surfaces.flatMap(s => s.openings).find(o => o.id === holeId(t)), r = o && roundOf(o); return r ? [`${t.name === slotOf(f.slot as SlotId)?.does ? '' : `${t.name} `}${len(r.d)}${r.square ? ' square' : ''}`] : []; });
    return { part, slot: slotOf(f.slot as SlotId)?.does ?? 'Fixture', where: [...spots, ...held.map(b => barPlace(job, b))].join('; '), finish: hidden ? '' : f.finish, hidden, hole: range(f.slot === 'rough-valve' && t ? asksOf(job, t).hole ?? f.hole : f.hole) || (drawn.length ? `drawn ${drawn.join(', ')}; the sheet gives none` : ''), depth: deep ? `${range(deep)}${skin > 0 ? board ? `; tile and mortar take ${len(skin)} of it and the board ${len(board)}, which leaves ${range([Math.max(0, deep[0] - skin - board), Math.max(0, deep[1] - skin - board)])} behind the face of the studs` : `; tile and mortar take ${len(skin)} of it` : ''}` : '', notes: [f.notes.replace(/\.+$/, ''), ...held.map(b => barWood(job, b))].filter(Boolean).join('. ') };
  });
}
