// Tile that is not flat, on the job: how thick it is at its high and low points, which way its ribs run, and what that means at corners, trim, glass, cover plates, floors and grout.
// The depths are those the pictures are drawn with (view/shaped.ts). Where no source is named, a limit or an advice here is our own judgment.
import { workGroups } from './amounts.ts';
import { GLASS, paneEnds } from './base.ts';
import { bounds, intersect, poly, rect, type Box, type Point } from './geometry.ts';
import { glassOpenings, readyDoor } from './glassOrder.ts';
import { cutFrom, isDrawing, isShaped, type Job, type Layer, type Material, type Opening, type Surface } from './job.ts';
import type { Piece, SurfaceLayout } from './layout.ts';
import { beside, edgeAt, meetings, miters, sidesOf, type Meeting, type Side } from './sides.ts';
import { flightsOf } from './stairs.ts';
import { onSurface } from './things.ts';
import { formatLength, inches } from './units.ts';

export const RAISED_SOURCES = {
  ledger: { title: 'MSI, how to install stacked stone ledger panels', url: 'https://www.msisurfaces.com/blogs/post/2024/07/22/diy-guide-how-to-install-stacked-stone-ledger-panels.aspx' },
  release: { title: 'Custom Building Products, Aqua Mix Grout Release data sheet TDS-168', url: 'https://www.custombuildingproducts.com/product-pdf?id=4736' },
};
/** mm: a face that is less uneven than this is worked like flat tile. */
const NOTICE = 1;
/** mm: cushion edges up to this deep are usual on floor tile. */
const CUSHION = 2;
/** mm: a tile whose piece comes this near to the edge of a surface ends there: edge gap, trim and corner lie between. */
const AT_EDGE = 40;
/** mm: how far a cover plate usually reaches past its hole, and how much wall a hinge or a glass clamp takes on each side of the glass. */
const PLATE = 30, HINGE = inches(2);
/** mm: stacked stone under this with a thickness that nobody read is to be measured. Our own. */
const ASSUMED_BELOW = 12;
/** Percent: MSI asks for this much more stacked stone than the wall measures. */
const LEDGER_WASTE = 10;

/** How far the lowest point of a face lies below its highest (mm), as it is drawn: never more than 65% of the tile. 0 for what is worked like flat tile. */
export const raisedBy = (m: Material): number => { const d = isShaped(m) ? Math.min(m.relief.height, m.thickness * 0.65) : 0; return d < NOTICE ? 0 : d; };
/** Thickness at the lowest points of the face (mm). */
export const lowOf = (m: Material): number => m.thickness - raisedBy(m);
/** Whether tile of a layer is set tight, stone on stone. Then its joints take no grout. Tile on sheets has the joints of its sheet. */
export const setTight = (job: Job, l: Layer): boolean => l.type === 'field' && l.joint === 0 && cutFrom(l).every(id => !job.materials.find(m => m.id === id)?.sheet);

/** The tiles with a raised face that a surface has. Pieces of a drawing are cut from slabs, so those are left out. */
export const raisedOn = (job: Job, s: Surface): Material[] => { const ids = new Set(job.layers.filter(l => l.surface === s.id && !isDrawing(l)).flatMap(cutFrom)); return job.materials.filter(m => ids.has(m.id) && raisedBy(m) > 0); };
const LINES = ['flutes', 'waves', 'ledger'];
/** What stands out of the face, in the middle of a sentence. */
export const RAISED_WORDS: Record<string, string> = { flutes: 'ribs', waves: 'waves', ledger: 'stones' };

const flat = (s: Surface) => Math.abs(s.place.tiltDeg) < 45;
const raisedPieces = (layout: SurfaceLayout | null): Piece[] => layout?.layers.flatMap(l => isDrawing(l.layer) ? [] : l.pieces.filter(p => raisedBy(p.material) > 0)) ?? [];
const within = (p: Piece, b: Box): boolean => { const a = bounds([p.shape.outer]); return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0 && intersect([p.shape], [poly(rect(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0))]).length > 0; };
const wider = (o: Opening, by: number): Box => { const b = bounds([o.outline]); return { x0: b.x0 - by, y0: b.y0 - by, x1: b.x1 + by, y1: b.y1 + by }; };
const endsAt = (side: Side, pieces: Piece[]): Material[] => { const strip = beside(side, 0, AT_EDGE); return [...new Set(pieces.filter(p => intersect([p.shape], [strip]).length).map(p => p.material))]; };

export type Way = 'level' | 'upright' | 'both' | 'slanted';
/** Which way the ribs, waves or courses of a tile run as it lies: along its long side, or along its first one when it is square, as they are drawn. Null for a face without a direction. */
export function wayOf(m: Material, layout: SurfaceLayout | null): Way | null {
  if (!LINES.includes(m.bumps ?? '')) return null;
  const ways = new Set(raisedPieces(layout).filter(p => p.material === m).map(({ whole, turn = 0 }) => {
    const by = turn * Math.PI / 180, spun = ([x, y]: Point): Point => [x * Math.cos(by) - y * Math.sin(by), x * Math.sin(by) + y * Math.cos(by)], long = whole.map((a, i): Point => { const b = whole[(i + 1) % whole.length]; return spun([b[0] - a[0], b[1] - a[1]]).map(Math.abs) as Point; }).reduce((a, b) => Math.hypot(...b) > Math.hypot(...a) + 0.01 ? b : a);
    return long[1] < 0.02 * long[0] ? 'level' : long[0] < 0.02 * long[1] ? 'upright' : 'slanted';
  }));
  return !ways.size ? null : ways.size === 1 ? [...ways][0] : ways.has('slanted') ? 'slanted' : 'both';
}

export type RaisedAt = {
  /** Outside corners where raised tile is mitered. */ mitered: { side: Side; tiles: Material[] }[];
  /** Trims it ends at, with the height of the profile. */ trims: { trim: Material; tile: Material }[];
  /** Glass stands against it. */ glass: boolean; /** Pipes, valves and outlets whose plate lies on it. */ plates: Opening[];
};
/** The places on a surface where a raised face is in the way. */
export function raisedAt(job: Job, s: Surface, layout: SurfaceLayout | null, all?: Meeting[]): RaisedAt {
  const pieces = raisedPieces(layout), out: RaisedAt = { mitered: [], trims: [], glass: false, plates: [] }; if (!pieces.length) return out;
  out.mitered = miters(job, s, all ?? meetings(job)).flatMap(c => { const tiles = endsAt(c.one, pieces); return tiles.length ? [{ side: c.one, tiles }] : []; });
  const add = (id: string, tiles: Material[]) => { const trim = job.materials.find(m => m.id === id); if (trim && trim.type === 'strip' && trim.thickness >= 1 /* a sealing band, not a profile */) for (const tile of tiles) if (!out.trims.some(t => t.trim === trim && t.tile === tile)) out.trims.push({ trim, tile }); };
  for (const side of sidesOf(s)) { const e = edgeAt(side); if (e.strips.length && (e.free || typeof e.laps === 'number' && e.laps > 0)) { const tiles = endsAt(side, pieces); for (const id of e.strips) add(id, tiles); } }
  for (const l of layout!.layers) if (l.layer.type === 'field' && l.layer.trim) add(l.layer.trim.strip, [...new Set(l.pieces.map(p => p.material).filter(m => raisedBy(m) > 0))]);
  if (!flat(s)) {
    out.plates = s.openings.filter(o => (o.type === 'pipe' || o.type === 'outlet') && pieces.some(p => within(p, wider(o, PLATE))));
    const b = bounds([s.outline]), touches = (x: number) => pieces.some(p => within(p, { x0: x - HINGE, x1: x + HINGE, y0: b.y0, y1: b.y1 }));
    // Glass that is drawn: one of its ends lies at this wall.
    out.glass = job.things.filter(t => GLASS.has(t.kind)).some(t => paneEnds(t).some(([x, y]) => { const [u, v, off] = onSurface(s, [x, y, t.at.z + t.size[2] / 2]); return Math.abs(off) < 60 && u > b.x0 - 5 && u < b.x1 + 5 && v > b.y0 && v < b.y1 && touches(u); }));
    // Glass that is only ordered: the wall where the opening ends.
    if (!out.glass && (job.glass?.length || readyDoor(job))) {
      const w = workGroups(job), open = glassOpenings(job, w);
      if (typeof open !== 'string') out.glass = open.filter(o => o.use !== 'none' && (o.wanted || o.use || readyDoor(job))).some(o => Object.values(o.ends).some(e => e.kind === 'wall' && e.wall?.id === s.id && (e.wood?.at == null ? true : touches(e.wood.from === 'left' ? b.x0 + e.wood.at : b.x1 - e.wood.at))));
    }
  }
  return out;
}

const list = (all: string[]) => all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
export const thickWords = (job: Job, m: Material): string => `${formatLength(m.thickness, job.units)} thick at its high points and ${formatLength(lowOf(m), job.units)} at its low ones`;
/** How a profile goes with both thicknesses of a tile. */
export function trimWords(job: Job, trim: Material, tile: Material): string {
  const len = (n: number) => formatLength(n, job.units), over = trim.thickness - lowOf(tile), under = tile.thickness - trim.thickness;
  return `${trim.name} is ${len(trim.thickness)} high, and ${tile.name} is ${thickWords(job, tile)}: ${[over > 0.3 ? `the profile stands ${len(over)} above the low points` : 'the profile is level with the low points', ...under > 0.3 ? [`the high points stand ${len(under)} above the profile`] : []].join(', and ')}. Hold a cut piece in the profile before you order it.`;
}

/** To put right: raised tile where people walk or water stands, and stone, ribs or waves that are mitered. */
export function raisedProblems(job: Job, s: Surface, layout: SurfaceLayout | null): string[] {
  const tiles = raisedOn(job, s); if (!tiles.length) return [];
  const out: string[] = [], deep = tiles.filter(m => !(m.bumps === 'cushion' && raisedBy(m) <= CUSHION)), walked = s.type === 'floor' || s.type === 'other' && flightsOf(job).some(f => f.steps.some(x => x.tread?.surface.id === s.id));
  // What its maker says is not for floors is named already.
  if (flat(s) && (walked || s.wet)) for (const m of deep) if (!(s.type === 'floor' && m.floors === 'no')) out.push(`${m.name} has a face that is ${formatLength(raisedBy(m), job.units)} deep. ${walked ? `Underfoot it is rough to stand on${s.wet ? ', and holds water' : ' and to clean'}` : 'Lying flat it holds water'}: choose a flat tile here, unless its maker lists this one for it.`);
  const at = raisedAt(job, s, layout).mitered.filter(c => c.tiles.some(m => LINES.includes(m.bumps!)));
  if (at.length) { const m = at.flatMap(c => c.tiles).find(m => LINES.includes(m.bumps!))!; out.push(`${m.name} is set to be mitered at ${list(at.map(c => c.side.name.replace(/^Side/, 'side')))}, and its face is not flat: the two faces meet only where high points meet high points. Use its maker’s corner pieces${m.bumps === 'ledger' ? '' : ' or an edge profile'}, or let one tile run past the other.`); }
  return out;
}
/** To look at before ordering and cutting. No more than one line for each matter. */
export function raisedNotes(job: Job, s: Surface, layout: SurfaceLayout | null): string[] {
  const tiles = raisedOn(job, s); if (!tiles.length) return [];
  const { trims, glass, plates } = raisedAt(job, s, layout), out = trims.map(t => trimWords(job, t.trim, t.tile));
  if (glass || plates.length) out.push(`${flatPlaces(glass, plates)} on tile with a raised face. Plan a flat place there: flat tile of the same thickness, or the relief ground down, and ask the glass shop or the maker of the trim how deep a groove its seal can fill.`);
  const loose = job.layers.filter(l => l.surface === s.id && l.type === 'field' && l.joint > 0 && cutFrom(l).some(id => tiles.some(m => m.id === id && m.bumps === 'ledger')));
  if (loose.length) out.push(`${loose[0].name}: stacked stone is usually set tight, without grout, and this has a joint of ${formatLength(loose[0].joint, job.units)}. If its maker says so too, lay it with a joint of 0: then no grout is counted.`);
  const guessed = tiles.find(m => m.bumps === 'ledger' && /gives no thickness: .* is assumed/.test(m.source) && m.thickness < ASSUMED_BELOW);
  if (guessed) out.push(`${guessed.name}: its maker’s page gives no thickness, and the job counts with ${formatLength(guessed.thickness, job.units)}, which is thin for stacked stone. Measure a panel at its high points and enter that: corners, trim and mantel go by it.`);
  if (tiles.some(m => m.bumps === 'ledger') && job.rules.wastePercent < LEDGER_WASTE) out.push(`The buying list counts ${job.rules.wastePercent}% waste. MSI asks for ${LEDGER_WASTE}% more of its stacked stone (${RAISED_SOURCES.ledger.url}).`);
  return out;
}
export const flatPlaces = (glass: boolean, plates: Opening[]): string => { const what = [...glass ? ['The shower glass'] : [], ...plates.length ? [`${glass ? 'the' : 'The'} cover plate${plates.length > 1 ? 's' : ''} of ${list(plates.map(o => o.name))}`] : []]; return `${what.join(' and ')} ${what.length > 1 || plates.length > 1 ? 'land' : 'lands'}`; };

/** For an answer in words, once for each tile: what is different about it. */
export const raisedSaid = (job: Job, tiles: Material[]): string[] => tiles.filter(m => raisedBy(m) > 0).map(m => `${m.name} is not flat: ${thickWords(job, m)}. Its grooves need more time for setting and cleaning, and cut pieces fit in fewer places, so allow more waste than for flat tile (our own judgment; the job counts ${job.rules.wastePercent}%). The installer’s sheet has a part on it.`);

/** The corner piece that MSI sells for each of its stacked stone panels, by item number: the job does not carry the catalog, and the buying list needs it. `raised.test.ts` holds it against the catalog. */
const LEDGER_CORNERS: Record<string, string> = {
  'LPNLDLAGBLO924': 'LPNLDLAGBLO918COR', 'LPNLDMOUBLU624': 'LPNLDMOUBLU618COR', 'LPNLLCANOAK924': 'LPNLLCANOAK918COR', 'LPNLLCLABLO924': 'LPNLLCLABLO918COR',
  'LPNLLMAYWHI624': 'LPNLLMAYWHI618COR', 'LPNLLMAYWHI924': 'LPNLLMAYWHI918COR', 'LPNLLTAJCRE924': 'LPNLLTAJCRE918COR', 'LPNLLTAJCRE924-3DH': 'LPNLLTAJCRE918COR-3DH',
  'LPNLLTAJCRE924SB-3D': 'LPNLLTAJCRE918CORSB-3D', 'LPNLLTAJCRE924SB-XLP': 'LPNLLTAJCRE918CORSB-XLP', 'LPNLMALAGRY624': 'LPNLMALAGRY618COR', 'LPNLMALAGRY624-3DH': 'LPNLMALAGRY618COR-3DH',
  'LPNLMALAGRY624-MULTI': 'LPNLMALAGRY618COR-MULTI', 'LPNLMALAGRY924': 'LPNLMALAGRY918COR', 'LPNLMARACAR624': 'LPNLMARACAR618COR', 'LPNLMARAVEN924': 'LPNLMARAVEN918COR',
  'LPNLMARCWHI624-3DH': 'LPNLMARCWHI618COR-3DH', 'LPNLMARCWHI624-MULTI': 'LPNLMARCWHI618COR-MULTI', 'LPNLMATLBLU924': 'LPNLMATLBLU918COR', 'LPNLMCALCRE624-3DH': 'LPNLMCALCRE618COR-3DH',
  'LPNLMCOSBLK624': 'LPNLMCOSBLK618COR', 'LPNLMCOSBLK624-3DW': 'LPNLMCOSBLK618COR-3DW', 'LPNLMCOSGRY624': 'LPNLMCOSGRY618COR', 'LPNLMCOSGRY624-3DW': 'LPNLMCOSGRY618COR-3DW',
  'LPNLMCOSWHI624': 'LPNLMCOSWHI618COR', 'LPNLMCOSWHI624-3DW': 'LPNLMCOSWHI618COR-3DW', 'LPNLMGLABLK624': 'LPNLMGLABLK618COR', 'LPNLMGLAGRY624': 'LPNLMGLAGRY618COR',
  'LPNLMGRYOAK624': 'LPNLMGRYOAK618COR', 'LPNLMGRYOAK624-3DH': 'LPNLMGRYOAK618COR-3DH', 'LPNLMLAGGRA924': 'LPNLMLAGGRA918COR', 'LPNLMLUNGRY624': 'LPNLMLUNGRY618COR',
  'LPNLMMARNER624': 'LPNLMMARNER618COR', 'LPNLMOCEBLU924': 'LPNLMOCEBLU918COR', 'LPNLMROYCRE924': 'LPNLMROYCRE918COR', 'LPNLMROYCRE924-3DH': 'LPNLMROYCRE918COR-3DH',
  'LPNLMSIESEL924': 'LPNLMSIESEL918COR', 'LPNLMSILCAN624': 'LPNLMSILCAN618COR', 'LPNLMSTOPEA924': 'LPNLMSTOPEA918COR', 'LPNLMTUSCRE924': 'LPNLMTUSCRE918COR',
  'LPNLMWHIOAK624': 'LPNLMWHIOAK618COR', 'LPNLMWHIOAK624-3DH': 'LPNLMWHIOAK618COR-3DH', 'LPNLQAMBFAL624': 'LPNLQAMBFAL618COR', 'LPNLQARCGLD624': 'LPNLQARCGLD618COR',
  'LPNLQARCWHI624': 'LPNLQARCWHI618COR', 'LPNLQARCWHI924': 'LPNLQARCWHI918COR', 'LPNLQCANCRE624': 'LPNLQCANCRE618COR', 'LPNLQCOACAN624': 'LPNLQCOACAN618COR',
  'LPNLQCOACAN924': 'LPNLQCOACAN918COR', 'LPNLQGLDHON624': 'LPNLQGLDHON618COR', 'LPNLQGLDHON924': 'LPNLQGLDHON918COR', 'LPNLQGLDWHI624': 'LPNLQGLDWHI618COR',
  'LPNLQGLDWHI924': 'LPNLQGLDWHI918COR', 'LPNLQGOLCAN924': 'LPNLQGOLCAN918COR', 'LPNLQROYWHI624': 'LPNLQROYWHI618COR', 'LPNLQROYWHI924': 'LPNLQROYWHI918COR',
  'LPNLQSEDGRY624': 'LPNLQSEDGRY66COR', 'LPNLQSIEBLU624': 'LPNLQSIEBLU618COR', 'LPNLQSIEBLU924': 'LPNLQSIEBLU918COR', 'LPNLQSPAAUT624': 'LPNLQSPAAUT618COR',
  'LPNLQSUNSIL624': 'LPNLQSUNSIL618COR', 'LPNLSCALGLD624': 'LPNLSCALGLD618COR', 'LPNLSCALGLD924': 'LPNLSCALGLD918COR', 'LPNLSGLDRUS624': 'LPNLSGLDRUS618COR',
  'LPNLSPREBLK624': 'LPNLSPREBLK618COR', 'LPNLSPREBLK924': 'LPNLSPREBLK918COR', 'LPNLSRUSGLD624': 'LPNLSRUSGLD618COR', 'LPNLTDURCRE624': 'LPNLTDURCRE618COR',
  'LPNLTICEGRY624': 'LPNLTICEGRY618COR', 'LPNLTPHI624': 'LPNLTPHI618COR', 'LPNLTPHI924': 'LPNLTPHI918COR', 'LPNLTROMBEI624': 'LPNLTROMBEI618COR',
  'LPNLTROMBEI924': 'LPNLTROMBEI918COR', 'LPNLTSCA624': 'LPNLTSCA618COR', 'LPNLTSIL624': 'LPNLTSIL618COR', 'LPNLTSIL924': 'LPNLTSIL918COR',
};
/** The item number of the corner piece that goes with a panel, where the catalog has one. */
export const ledgerCorner = (m: Material): string | undefined => m.maker === 'MSI' && m.sku ? LEDGER_CORNERS[m.sku] : undefined;
