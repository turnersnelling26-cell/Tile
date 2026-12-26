// A shower without a curb: how high its tile would stand at the entrance over the tile outside, and so how much lower the subfloor under it has to lie; and how far
// the waterproofing goes on into the room. Neither can be drawn yet: both stay open until the contractor writes down how they are solved.
import type { Work } from './amounts.ts';
import { lengthMm } from './catalog.ts';
import type { Base } from './base.ts';
import { cutFrom, type Entry, type Job, type Surface } from './job.ts';
import { toRoom } from './surface.ts';
import { formatCut } from './units.ts';
import { entrances, type Face } from './wet.ts';

/** Read on 2026-12-25 in copies that sellers and the maker's own file server give out. None of them names a distance. */
export const CURBLESS_SOURCES = {
  schluter: 'Schluter Shower System Installation Handbook, 10/2024 (https://cdn.shopify.com/s/files/1/0274/8776/4551/files/Shower_System_Installation_Handbook.pdf), pages 13, 15 and 41',
  laticrete: 'LATICRETE Barrier Free Shower Pan Installation Manual, DS-010.5-1116 (https://cdnmdm.laticrete.com/ProductAssets/Product%20Documents/ds0125-barrier-free-shower-pan-installation-manual-la-en.pdf)',
};
/** How the lines begin that settle the two points. */
export const ENTRANCE_NOTE = 'Shower entrance:', MEMBRANE_NOTE = 'Membrane past the entrance:';
/** The same as the Spanish sheets ask for it. */
const IN_SPANISH: Record<string, string> = { [ENTRANCE_NOTE]: 'Entrada de la ducha:', [MEMBRANE_NOTE]: 'Membrana más allá de la entrada:' };

export type Layer = { what: string; /** mm */ thick: number };
export type Curbless = {
  /** Every stretch without wall or curb, the one that lies level and is longest first. `rise`: how much higher one end of it lies than the other. */
  open: { length: number; floor: Surface | null; rise: number | null }[];
  /** What lies on the subfloor at the entrance, and in the room: from the bottom up. */ shower: Layer[]; room: Layer[]; roomName: string;
  /** What has to be known first, in words. */ missing: string[];
  /** Only the height of the tray is missing: what comes to it for the rest (mm), below 0 when it is taken off. */ rest: number | null;
  /** How much higher the tile of the shower would stand (mm); below 0 when it is lower. Null as long as something is missing. */ step: number | null;
  /** The drain is a channel at the entrance. */ channel: boolean; /** Who makes the membrane or the tray, when that is one whose rules were read. */ maker: 'schluter' | 'laticrete' | null;
  /** What the contractor wrote down; empty as long as it is open. */ solved: string; membrane: string;
};
const UNREAD_TRAY = 'the height of this tray at its edge, which is not in the catalog';
/** mm: floors this near each other meet; a tape reads no closer. */
export const MEETS = 1.6;

/** What was written after such a beginning: in the notes of the job, or as work done on the site. The last one counts. */
export function written(job: Job, begins: string): string {
  const lines = [...job.notes.split('\n'), ...job.site.work.map(w => [w.what, w.note].filter(t => t.trim()).join(' '))].map(l => l.trim());
  return lines.flatMap(l => { const by = [begins, IN_SPANISH[begins] ?? begins].find(x => l.toLowerCase().startsWith(x.toLowerCase())); return by ? l.slice(by.length).trim() || [] : []; }).at(-1) ?? '';
}
/** The ways the two floors are brought together, in words. */
export const FLOOR_WAYS: Record<Exclude<Entry['floor'], null>, string> = { 'joists-lower': 'joists lowered or cut down', 'subfloor-between': 'subfloor set between the joists', 'room-raised': 'floor of the room raised', other: 'solved another way' };
/** How the heights are solved, and how far the membrane runs into the room: from the fields of the job, else from what was written. Empty as long as it is open. */
export const solvedOf = (job: Job): string => job.entry?.floor ? [FLOOR_WAYS[job.entry.floor], job.entry.note.trim()].filter(Boolean).join(', ') : written(job, ENTRANCE_NOTE);
export const membraneOf = (job: Job): string => job.entry?.membrane === 'whole' ? 'the whole floor of the room' : typeof job.entry?.membrane === 'number' ? `${formatCut(job.entry.membrane, job.units)} into the room` : written(job, MEMBRANE_NOTE);
const tileOn = (job: Job, all: Surface[]): Layer | null => {
  const ids = new Set(all.map(s => s.id)), found = job.layers.filter(l => ids.has(l.surface)).flatMap(cutFrom).flatMap(id => job.materials.find(m => m.id === id) ?? []).filter(m => m.thickness > 0).sort((a, b) => b.thickness - a.thickness)[0];
  return found ? { what: found.name, thick: found.thickness } : null;
};

export function curblessOf(w: Work, face: Face, b: Pick<Base, 'low' | 'high' | 'fall' | 'parts' | 'drain' | 'tray'>, atOpenSide: boolean): Curbless | null {
  const ways = entrances(w, face); if (!ways.length) return null;
  const { job } = w, lowest = Math.min(...face.surfaces.flatMap(s => s.outline.map(p => toRoom(s, p)[2])));
  // Over the subfloor: a tray with one slope and a bed rise from the drain as the drawing does; the edge of a tray that falls to its middle is level all round.
  const over = (z: number): number | null => b.high === null ? null : b.low === null || b.fall < 1 ? b.high : b.low + (b.high - b.low) * (z - lowest) / b.fall;
  const open = ways.map(e => { const [p, q] = [e.a, e.b].map(x => over(toRoom(e.on, x)[2])); return { length: e.length, floor: e.floor, rise: p === null || q === null ? null : Math.abs(p - q), top: p === null || q === null ? null : Math.max(p, q) }; })
    .sort((x, y) => Number((x.rise ?? 0) > MEETS) - Number((y.rise ?? 0) > MEETS) || y.length - x.length), [main] = open;
  const missing: string[] = [], shower: Layer[] = [], room: Layer[] = [], { tray, bed } = b.parts, floor = open.find(o => o.floor)?.floor ?? null;
  if (main.top !== null && (tray || bed)) shower.push({ what: tray ? 'Tray at the entrance' : 'Mortar bed at the entrance', thick: main.top });
  else missing.push(tray ? UNREAD_TRAY : 'a tray or a mortar bed for the shower');
  const under = (s: Surface) => { const m = job.materials.find(m => m.id === s.waterproofing); return m && m.thickness > 0 ? [{ what: m.name, thick: m.thickness }] : []; };
  shower.push(...under(face.surfaces[0]));
  const inside = tileOn(job, face.surfaces); if (inside) shower.push(inside); else missing.push('the tile of the shower floor');
  if (floor) {
    const board = job.parts.find(p => p.role === 'floor-board' && p.count > 0), thick = board && /(\d+\/\d+ in)\b/.exec(board.name)?.[1];
    if (board && thick) room.push({ what: board.name, thick: lengthMm(thick) });
    room.push(...under(floor));
    const outside = tileOn(job, [floor]); if (outside) room.push(outside); else missing.push(`the tile of ${floor.name}`);
  } else missing.push('the floor outside the entrance, with its mat and tile, because none is drawn there');
  const sum = (l: Layer[]) => l.reduce((t, x) => t + x.thick, 0), product = [job.materials.find(m => m.id === face.surfaces[0].waterproofing)?.product, tray?.product, b.parts.drain?.product].filter(p => p !== undefined);
  return { open: open.map(({ length, floor, rise }) => ({ length, floor, rise })), shower, room, roomName: floor?.name ?? '', missing, rest: missing.length === 1 && missing[0] === UNREAD_TRAY ? sum(shower) - sum(room) : null, step: missing.length ? null : sum(shower) - sum(room), channel: atOpenSide,
    maker: product.some(p => p!.startsWith('schluter')) ? 'schluter' : product.some(p => p!.startsWith('laticrete')) ? 'laticrete' : null, solved: solvedOf(job), membrane: membraneOf(job) };
}

type Len = (mm: number) => string;
/** A thickness that would read as nothing is said as what it is. */
export const thickWords = (mm: number, len: Len): string => mm < 0.8 ? 'under 1 mm' : len(mm);
export const together = (l: Layer[]): number => l.reduce((t, x) => t + x.thick, 0);
const listed = (l: Layer[], len: Len) => l.map(x => `${x.what} ${thickWords(x.thick, len)}`).join(' + ');

/** The step in one or two sentences: what has to lie lower, and by how much. */
export function stepWords(c: Curbless, len: Len): string[] {
  if (c.step === null) return [`This shower has no curb, so its floor and the floor outside have to meet at the entrance. How much lower the subfloor under the shower has to lie cannot be worked out yet. ${c.rest !== null ? `Measure the height of the tray at its edge${Math.abs(c.rest) < 0.8 ? ': it is that height' : c.rest < 0 ? ` and take off ${len(-c.rest)}` : ` and add ${len(c.rest)}`}. It is not in the catalog.` : c.missing.map(m => `Missing: ${m}.`).join(' ')}`];
  const by = Math.abs(c.step);
  if (by <= MEETS) return ['This shower has no curb. As planned, its tile and the tile outside meet at the entrance, without thin-set. Hold the real parts against each other before the subfloor is closed.'];
  return [c.step > 0 ? `This shower has no curb, and as planned its tile would stand ${len(by)} higher at the entrance than the tile outside. So that both meet, the subfloor under the shower has to lie ${len(by)} lower, or the floor of the room ${len(by)} higher.`
    : `This shower has no curb, and as planned its tile would lie ${len(by)} lower at the entrance than the tile outside. So that both meet, the shower has to be built up by ${len(by)}, or the floor of the room has to lie that much lower.`];
}
/** Who decides about the floor. The app never says how it is lowered. */
export const FRAMING_WORDS = 'How the floor is lowered or raised, and whether it can be, is for whoever designs the framing to say, and they have to agree before anything is built. No joist is touched without that.';
export const NOT_COUNTED = 'Thin-set is not counted on either side, nor is self-leveler or plywood that lies under only one of them.';
const writeDown = (begins: string) => `Write down how it is solved, in the notes of the job or under Work done, in a line that begins “${begins}”.`;

/** What is open about the heights. Empty once it is written down, except for what no note can mend. */
export function heightPoints(c: Curbless, len: Len): string[] {
  const out = c.solved ? [] : [...stepWords(c, len), ...c.step !== null && Math.abs(c.step) <= MEETS ? [] : [`${FRAMING_WORDS} ${writeDown(ENTRANCE_NOTE)}`]];
  if (!c.solved) for (const o of c.open) if (o.rise !== null && o.rise > MEETS) out.push(`Along the open side of ${len(o.length)} the shower floor falls by ${len(o.rise)}, so a level floor outside can meet it at one end only. Settle what closes that side, or how the floor outside follows it.`);
  if (c.channel) out.push('The drain is a channel at the entrance. How its collar is joined to the floor of the room was not read: take it from the instructions that come with it.');
  return out;
}
/** How far the waterproofing goes on into the room: a question, because no maker's page that was read names a distance. */
export function membranePoints(c: Pick<Curbless, 'maker' | 'membrane'>): string[] {
  if (c.membrane) return [];
  return [`How far does the waterproofing go on past the entrance into the room? ${c.maker === 'schluter' ? 'Schluter wants it on every floor that gets wet, the drying area too, and ideally on the whole floor (handbook of 10/2024, pages 15 and 41). It names no distance.' : c.maker === 'laticrete' ? 'LATICRETE’s manual for barrier free showers (DS-010.5-1116) names no distance.' : 'What its maker wants was not read.'} ${writeDown(MEMBRANE_NOTE)}`];
}
/** Everything about it in words, with every layer, for lists that have no table. */
export function curblessWords(c: Curbless, len: Len): string[] {
  const layers = c.shower.length || c.room.length ? [`Over the subfloor${c.shower.length ? `, in the shower: ${listed(c.shower, len)} = ${len(together(c.shower))}` : ''}${c.room.length ? `${c.shower.length ? '; ' : ', '}in ${c.roomName}: ${listed(c.room, len)} = ${len(together(c.room))}` : ''}. ${NOT_COUNTED}`] : [];
  const [first, ...rest] = heightPoints(c, len);
  return [...c.solved ? [] : [[first, ...layers].filter(Boolean).join(' ')], ...c.solved ? [first, ...rest].filter(Boolean) : rest, ...membranePoints(c)];
}
/** For the sheet of the framing: the number the carpenter needs, or that it is not known. */
export function framingWords(c: Curbless, len: Len): string[] {
  if (c.solved) return [`Entrance without a curb, as written down: ${c.solved}`];
  return c.step !== null && Math.abs(c.step) <= MEETS ? [] : [...stepWords(c, len), `${FRAMING_WORDS} The layers are on the sheet of the shower base.`];
}
/** The floors do not meet as they are, or nobody knows yet: a task of its own before tray and boards. */
export const needsRecess = (c: Curbless): boolean => c.solved !== '' || c.step === null || Math.abs(c.step) > MEETS;
/** For the work plan and the order of work: what comes before everything that stands on the floor. */
export const recessWords = (c: Curbless, len: Len): string[] => [...framingWords(c, len).map(t => t.replace(' The layers are on the sheet of the shower base.', '')), 'This comes before tray, boards and tile. Check the heights again when it is done, with the real parts on the floor.'];
/** The same question for the sheets of the waterproofing, from the maker its rule names. */
export const membraneOpen = (job: Job, maker: string): string[] => membranePoints({ maker: maker === 'Schluter' ? 'schluter' : maker === 'LATICRETE' ? 'laticrete' : null, membrane: membraneOf(job) });
