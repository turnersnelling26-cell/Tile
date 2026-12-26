// Steam showers: what each maker says about steam, in one table with the page it was read on, and what a job with one still has open. Water is held by any
// membrane of a shower; vapor is not, so only what a sheet says of steam counts here. Where nothing was read, that is said and the maker is to be asked.
import { inGroups, workGroups, type Work } from './amounts.ts';
import type { Group, Job, Surface } from './job.ts';
import { cutFrom, isTile, settingOf } from './job.ts';
import { insideOf } from './openings.ts';
import { bounds, type Box } from './geometry.ts';
import { isCeiling, toRoom } from './surface.ts';

export type SteamWord = {
  /** Its sheet names steam rooms or steam showers, or rules them out. `alone`: only in front of something else that holds the vapor. */ steam: 'yes' | 'no' | 'alone';
  /** Holds the vapor back itself: a sheet, coat or board for the whole wall. */ holds?: true;
  /** In the words of the sheet where they stand in quotation marks. */ says: string; at: string; url: string;
  /** What has to be done for it to be so. */ but?: string;
};
/** Read on 2026-12-25, those with a figure in perms and HYDRO BAN and its board anew; the others as the catalog has them. `tests/steam.test.ts` holds it against the catalog. */
export const STEAM: Record<string, SteamWord> = {
  'schluter-kerdi-ds': { steam: 'yes', holds: true, says: '“very low water vapor permeance for use in continuous use steam rooms and similar applications”, 0.19 perms', at: 'Schluter Illustrated Price List USA, page 108', url: 'https://cdn.shopify.com/s/files/1/0418/4267/1782/files/Schluter_Price_List_USA.pdf' },
  'laticrete-hydro-ban-sheet': { steam: 'yes', holds: true, says: '“approved for steam showers / rooms as single membrane”, 0.06 perms', at: 'HYDRO BAN Sheet Membrane data sheet, page 1', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/57/Datasheet_NA_en_57.pdf' },
  'laticrete-hydro-ban-board': { steam: 'yes', holds: true, says: 'for walls, floors and ceilings, “as well as in steam rooms and steam showers”', at: 'HYDRO BAN Board data sheet, pages 1 to 4', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/42/Datasheet_NA_en_42.pdf',
    but: 'In a steam room its joints, corners, pipes and screws have to be sealed with HYDRO BAN Sheet Membrane Sealing Tape, corners and collars in fortified thin-set (option 2, page 3). On a ceiling it also needs tab washers, framing no more than 16 in apart, and a finish of 7.5 psf at most in 1/2 in (pages 2 and 4).' },
  'laticrete-hydro-ban-sheet-tape': { steam: 'yes', says: '“Steam Showers / Steam Rooms” among its uses', at: 'HYDRO BAN Sealing Tape data sheet DS-65494, page 1', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/51337/Datasheet_NA_en_51337.pdf' },
  'laticrete-hydro-ban-corners': { steam: 'yes', says: 'named in the steps for HYDRO BAN Board in a steam room, which are the only ones allowed there', at: 'HYDRO BAN Board data sheet, page 3 (option 2)', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/42/Datasheet_NA_en_42.pdf' },
  'laticrete-hydro-ban-seals': { steam: 'yes', says: 'named in the steps for HYDRO BAN Board in a steam room, which are the only ones allowed there', at: 'HYDRO BAN Board data sheet, page 3 (option 2)', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/42/Datasheet_NA_en_42.pdf' },
  'custom-redgard-fabric': { steam: 'yes', holds: true, says: '“commercial and residential steam showers”, under 0.5 perms', at: 'RedGard Fabric Membrane data sheet, page 1', url: 'https://www.custombuildingproducts.com/wp-content/uploads/RedGard-Fabric-Membrane-edits-11-4-26.pdf' },
  'custom-redgard': { steam: 'yes', holds: true, says: '“Meets low perm requirements for steam room vapor barriers”, 0.35 perms at 30 mils dry', at: 'RedGard data sheet TDS-104, pages 1 and 3', url: 'https://www.custombuildingproducts.com/wp-content/uploads/TDS-104-021425.pdf',
    but: 'That figure is for a film 30 mils thick when dry. The pails here are counted for ordinary waterproofing, which is about 29 mils while still wet, so it takes more: ask Custom for the coats and the coverage.' },
  'laticrete-hydro-ban': { steam: 'alone', says: 'for steam rooms only “when used in conjunction with a vapor barrier”, and “Do not use as a vapor barrier (especially in steam rooms)”', at: 'HYDRO BAN data sheet, pages 1 and 2', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/40/Datasheet_NA_en_40.pdf' },
  'laticrete-hydro-ban-drain-collar': { steam: 'no', says: '“Not for use in steam showers or steam rooms”', at: 'LATICRETE HYDRO BAN Drain Collar data sheet, page 2', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/51334/Datasheet_NA_en_51334.pdf' },
  'ardex-dg-1': { steam: 'no', says: 'not for pools or steam rooms', at: 'ARDEX DG 1 One-Component Grout technical data', url: 'https://www.ardexamericas.com/wp-content/uploads/2022/03/ARDEX-DG-1-TDS-2026-09-04-English-2.pdf' },
  'bostik-dimension': { steam: 'no', says: '“Not for use in hot tubs, steam showers, or areas to be submerged in water”', at: 'Dimension with EzClean Technology, technical data sheet B176706, page 4', url: 'https://www.bostik.com/files/live/sites/shared_bostik/files/documents-brochures/united-states/Documents/TDS/dimension-with-ezclean-technology-tds.pdf' },
  'bostik-tub-tile-caulk': { steam: 'no', says: 'do not use in steam rooms, commercial showers and kitchens', at: 'Tub & Tile Caulk, technical data sheet T1385, page 2', url: 'https://www.bostik.com/files/live/sites/shared_bostik/files/documents-brochures/united-states/Documents/TDS/tub_tile_caulk_tds.pdf' },
  'custom-prism-scg': { steam: 'no', says: '“Not for use in constant submersion (pools, water features), steam rooms or steam showers”', at: 'Prism SCG Ultimate Performance Pre-Mixed Single Component Grout, TDS-454, page 1', url: 'https://www.custombuildingproducts.com/product-pdf?id=6982' },
  'custom-simplegrout': { steam: 'no', says: '“Do not use in steam rooms, areas exposed to prolonged water exposure or underwater”', at: 'SimpleGrout Pre-Mixed Grout, TDS-181, page 1', url: 'https://www.custombuildingproducts.com/wp-content/uploads/SimpleGrout%C2%AE-Pre-Mixed-Grout-1-14-26.pdf' },
  'custom-simplefix-adhesive-grout': { steam: 'no', says: '“Do not use on shower floors or areas exposed to prolonged water exposure or steam”', at: 'SimpleFix Pre-Mixed Adhesive & Grout, TDS-180, page 1', url: 'https://www.custombuildingproducts.com/product-pdf?id=2040' },
  'laticrete-ready-to-use': { steam: 'no', says: '“Not for use in steam rooms or submerged applications”', at: 'READY-TO-USE Pre-Mixed Grout data sheet, page 2', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/156/Datasheet_NA_en_156.pdf' },
  'custom-acrylpro': { steam: 'no', says: '“Do not use for steam rooms, shower floors or underwater”', at: 'AcrylPro Professional Tile Adhesive, TDS-127, page 1', url: 'https://www.custombuildingproducts.com/product-pdf?id=1374' },
  'custom-omnigrip': { steam: 'no', says: '“Do not use for steam rooms, shower floors or underwater”', at: 'OmniGrip Premium Lightweight Tile Adhesive, TDS-126, page 1', url: 'https://www.custombuildingproducts.com/product-pdf?id=1373' },
  'custom-simpleset': { steam: 'no', says: '“Do not use on shower floors or areas exposed to prolonged water exposure or steam”', at: 'SimpleSet Pre-Mixed Thin-Set Mortar, TDS-182, page 1', url: 'https://www.custombuildingproducts.com/product-pdf?id=1376' },
  'laticrete-125-tri-max': { steam: 'no', says: '“Not for use in submerged or steam room applications”', at: '125 TRI MAX data sheet, page 2', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/1/Datasheet_NA_en_1.pdf' },
  'laticrete-hydro-ban-adhesive-sealant': { steam: 'no', says: '“Not for use in steam rooms or steam showers”', at: 'HYDRO BAN Adhesive & Sealant data sheet, page 2', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/41/Datasheet_NA_en_41.pdf' },
  'wedi-vapor-85': { steam: 'yes', holds: true, says: '“Building Panel for Steam Rooms/Showers”', at: 'wedi Technical Handbook, product order information, page 103', url: 'https://pdf.lowes.com/productdocuments/9e406abf-94e9-4065-840b-0e7337ce87d4/68803036.pdf' },
  'wedi-sealant-620': { steam: 'yes', says: 'sealant for steam rooms', at: 'wedi Technical Handbook, product order information', url: 'https://pdf.lowes.com/productdocuments/9e406abf-94e9-4065-840b-0e7337ce87d4/68803036.pdf' },
  'wedi-subliner-dry-collars': { steam: 'yes', says: '“These can be installed in all shower and steam room installations”', at: 'wedi Technical Handbook, product order information, page 110', url: 'https://pdf.lowes.com/productdocuments/9e406abf-94e9-4065-840b-0e7337ce87d4/68803036.pdf' },
  'ardex-fl': { steam: 'yes', says: 'for showers and steam showers', at: 'ARDEX FL Rapid-Set, Flexible, Sanded Grout technical data', url: 'https://www.ardexamericas.com/wp-content/uploads/2018/05/ARDEX-FL-TDS-2024-10-31-English.pdf' },
  'bostik-trucolor': { steam: 'yes', says: '“including showers, steam showers, and outdoor applications”', at: 'TruColor with EzClean Technology, technical data sheet B127809, page 4', url: 'https://www.bostik.com/files/live/sites/shared_bostik/files/documents-brochures/united-states/Documents/TDS/trucolor-with-ezclean-technology-tds.pdf' },
  'schluter-all-set': { steam: 'yes', says: '“Steam shower walls, floors, and ceilings”', at: 'Schluter ALL-SET technical data sheet, page 1', url: 'https://pdf.lowes.com/productdocuments/815736dc-9b57-4fad-87b3-65d2b5c6c279/98635146.pdf' },
  'laticrete-permacolor': { steam: 'yes', says: 'steam 14 days after grouting', at: 'PERMACOLOR Grout data sheet', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/5600/Datasheet_NA_en_5600.pdf' },
  'laticrete-permacolor-select': { steam: 'yes', says: 'steam 14 days after grouting', at: 'PERMACOLOR Select data sheet', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/410/Datasheet_NA_en_410.pdf' },
  'laticrete-1500-sanded': { steam: 'yes', says: 'steam 14 days after grouting', at: '1500 Sanded Grout data sheet', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/3/Datasheet_NA_en_3.pdf' },
  'laticrete-1600-unsanded': { steam: 'yes', says: 'steam 14 days after grouting', at: '1600 Unsanded Grout data sheet', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/4/Datasheet_NA_en_4.pdf' },
  'laticrete-spectralock-pro': { steam: 'yes', says: 'steam 10 days after grouting', at: 'SPECTRALOCK PRO Premium Grout data sheet, page 2', url: 'https://cdnmdm.laticrete.com/ProductAssets/Product%20Documents/ds-681-la-en.pdf' },
  'laticrete-spectralock-1': { steam: 'yes', says: 'steam 14 days after grouting', at: 'SPECTRALOCK 1 Pre-Mixed Grout data sheet, page 4', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/190/Datasheet_NA_en_190.pdf' },
  'laticrete-permacolor-select-ns': { steam: 'yes', says: 'steam 14 days after grouting', at: 'PERMACOLOR Select NS Grout Base data sheet', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/151/Datasheet_NA_en_151.pdf' },
  'laticrete-spectralock-pro-translucent': { steam: 'yes', says: 'steam 10 days after grouting', at: 'SPECTRALOCK PRO Premium Translucent Grout data sheet', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/406/Datasheet_NA_en_406.pdf' },
  'laticrete-spectralock-1-translucent': { steam: 'yes', says: 'steam 14 days after grouting', at: 'SPECTRALOCK 1 Translucent Pre-Mixed Grout data sheet, page 2', url: 'https://cdnmdm.laticrete.com/Datasheet/NA/5602/Datasheet_NA_en_5602.pdf' },
  'mapei-keracolor-s': { steam: 'yes', says: 'steam 14 days after grouting', at: 'Keracolor S Sanded Grout technical data sheet, page 4', url: 'https://pdf.lowes.com/productdocuments/306ad811-3044-496c-b8e2-0b90b32fc87e/68394096.pdf' },
  'mapei-keracolor-u': { steam: 'yes', says: 'steam 14 days after grouting', at: 'Keracolor U Unsanded Grout technical data sheet, page 3', url: 'https://pdf.lowes.com/productdocuments/d48c46b1-ddbc-49ed-a5ba-0b373cc13f37/64203598.pdf' },
};
/** Said of the plain sheet of a maker who names another one for steam. */
const INSTEAD: Record<string, string> = { 'schluter-kerdi': 'KERDI has 0.90 perms, and Schluter’s price list names KERDI-DS, with 0.19, for steam rooms (page 108).' };
/** What a search for steam finds besides the words of the product. Those it is ruled out for are no hit. */
export const steamHit = (words: string[], product: string): 'no' | 'first' | '' => { if (!words.some(w => /^(steam|vapou?r)/.test(w))) return ''; const s = STEAM[product]; return s && s.steam !== 'yes' && words.includes('steam') ? 'no' : s?.holds ? 'first' : ''; };
export const steamText = (product: string): string => { const s = STEAM[product]; return s?.steam === 'yes' ? ` for steam shower steam room${s.holds ? ' vapor retarder vapor barrier waterproofing membrane' : ''}` : ''; };
export const steamLine = (product: string): string => { const s = STEAM[product]; return s ? `${{ yes: 'yes', no: 'NO', alone: 'not by itself' }[s.steam]}: ${s.says} (${s.at}, ${s.url}).${s.but ? ` ${s.but}` : ''}` : ''; };

export const hasSteam = (job: Job): boolean => job.surfaces.some(s => s.steam);
const SHOWER: Group[] = ['pan', 'curb', 'wet-walls', 'niches', 'ready-niches', 'seats', 'ready-seats'];
/** mm: a ceiling is over a floor when they share more than this both ways. Our own choice. */
const OVER = 100;
/** Hangs over the room and looks down, and is not the top of a niche. */
const overhead = (w: Work, s: Surface): boolean => isCeiling(s) && !inGroups(w, ['niches', 'ready-niches']).includes(s);
/** The wet surfaces of the shower: all that hang together with a shower floor, or every wet wall where none is drawn, such as over a bought base. */
export function showerSurfaces(job: Job): Surface[] {
  const w = workGroups(job), wet = inGroups(w, SHOWER), start = w.groups.get('pan') ?? wet, found = new Set(start);
  for (const s of found) {
    for (const m of w.all) { const o = m.one.surface === s ? m.other.surface : m.other.surface === s ? m.one.surface : null; if (o && wet.includes(o)) found.add(o); }
    for (const o of s.openings) if (o.type === 'niche') for (const id of insideOf(s, o, w.all)) { const x = wet.find(x => x.id === id); if (x) found.add(x); }
  }
  // A ceiling that hangs over it belongs to it, also where it is drawn a little off the walls.
  const plan = (s: Surface): Box => bounds([s.outline.map(p => { const [x, y] = toRoom(s, p); return [x, y] as [number, number]; })]), floor = start.map(plan);
  for (const s of wet) if (overhead(w, s)) { const a = plan(s); if (floor.some(b => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > OVER && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > OVER)) found.add(s); }
  return job.surfaces.filter(s => found.has(s));
}
/** The job with its shower as a steam shower, or not. The same job when that changes nothing. */
export function withSteam(job: Job, on: boolean): Job {
  const mine = new Set(on ? showerSurfaces(job).map(s => s.id) : []), is = (s: Surface) => on ? !!s.steam || mine.has(s.id) : false;
  return job.surfaces.every(s => !!s.steam === is(s)) ? job : { ...job, surfaces: job.surfaces.map(s => { if (!!s.steam === is(s)) return s; const { steam: _, ...rest } = s; return is(s) ? { ...rest, steam: true } : rest; }) };
}

/** Said once: what is not planned here. */
export const STEAM_NOTE = 'Steam shower: the app plans no steam generator, nor its pipe, power, drain or controls. Who designs the wall decides about a vapor retarder and insulation behind it, and about the walls around the shower.';
const list = (all: string[]) => all.length < 2 ? all.join('') : `${all.slice(0, -1).join(', ')} and ${all.at(-1)}`;
const refused = (name: string, s: SteamWord) => s.steam === 'no' ? `${name} is ruled out for a steam shower by its maker: ${s.says} (${s.at}). Choose another.`
  : `${name} does not hold steam back by itself: ${s.says} (${s.at}). Put a sheet for steam rooms there.`;
/** Parts that steam reaches or that have to hold it. Drains, screws and mesh tape are not asked about. */
const PART = /board$|tray|^bed$|^curb$|band|corners$|seals$|sealant|^ready-|membrane/;

export type SteamFound = { /** By surface: at length on the first, in short on the others. */ wrong: Map<string, string[]>; /** Each of them once. */ out: string[]; /** For the maker, or for a person to settle, once for the whole shower. */ open: string[]; /** What has to be done for a product to be right for steam, also in `open`, and what was read of none. */ buts: string[]; ask: string[]; /** Where that is said. */ head: string };
export function steamFound(job: Job): SteamFound | null {
  const rooms = job.surfaces.filter(s => s.steam); if (!rooms.length) return null;
  const w = workGroups(job), ids = new Set(rooms.map(s => s.id)), head = (rooms.find(s => w.groups.get('pan')?.includes(s)) ?? rooms[0]).id, wrong = new Map<string, string[]>(), ask = new Set<string>(), open: string[] = [], but = new Set<string>(), out = new Map<string, string>();
  const no = (at: string, text: string) => wrong.set(at, [...new Set([...wrong.get(at) ?? [], text])]), line = (m: { product?: string; name: string }) => m.name.split(', ')[0];
  const look = (at: string, x: { product?: string; name: string }, holds: boolean) => {
    const s = STEAM[x.product ?? ''];
    if (s?.steam === 'no' || s?.steam === 'alone' && holds) { const first = !out.has(x.name); if (first) out.set(x.name, refused(x.name, s)); no(at, first ? out.get(x.name)! : `${x.name} is not for a steam shower, by its maker’s sheet.`); } else if (s?.but && holds) but.add(`${line(x)}: ${s.but}`); else if (!s && !(holds && INSTEAD[x.product ?? ''])) ask.add(line(x));
    if (holds && INSTEAD[x.product ?? '']) but.add(`${INSTEAD[x.product!]} Work the build-up out again, or ask Schluter.`);
  };
  for (const s of rooms) {
    const used = new Set([...job.layers.filter(l => l.surface === s.id).flatMap(l => [...cutFrom(l), l.grout]), ...settingOf(job, s)]);
    // Tile whose sheet is silent is not asked about one by one, because its suitability for wet areas is looked at anyway, nor is metal trim.
    for (const m of job.materials) if (used.has(m.id) && (STEAM[m.product ?? ''] || !isTile(m) && m.type !== 'set' && (m.type !== 'strip' || /band|tape|fabric|mesh/i.test(m.name)))) look(s.id, m, s.waterproofing === m.id);
  }
  const mine = [...w.groups].flatMap(([g, all]) => all.some(s => ids.has(s.id)) ? [g] : []);
  for (const p of job.parts) {
    const on = p.counts?.on ?? p.dry; if (p.count <= 0 && !p.counts || on && !on.some(g => mine.includes(g)) || !on && !STEAM[p.product ?? '']) continue;
    if (STEAM[p.product ?? ''] || p.role && PART.test(p.role) && !/mortar|tape|screws/.test(p.role)) look(head, p, p.role === 'wall-board');
  }
  if (!rooms.some(s => overhead(w, s))) {
    const over = job.surfaces.find(s => overhead(w, s));
    open.push(over ? `Is ${over.name} the ceiling of the steam shower? It is not marked as part of it. Mark it as wet, see that it hangs over the shower floor, and choose the steam shower again.` : 'No ceiling is drawn over the steam shower. Is it tiled, and built like the walls? Steam reaches it too, so settle it before the board goes up, and draw it to have it counted.');
  }
  for (const s of rooms) if (overhead(w, s) && !job.layers.some(l => l.surface === s.id)) open.push(`${s.name} is in the steam shower and has no tile. What finishes it?`);
  open.push(...but); if (ask.size) open.push(`Nothing was read about steam on: ${list([...ask])}. Ask the maker before you order.`);
  open.push(STEAM_NOTE);
  return { wrong, out: [...out.values()], open, buts: [...but], ask: [...ask], head };
}
/** The same for one surface, for its list of findings. */
export function steamFindings(job: Job, surface: Surface): { wrong: string[]; unsure: string[] } {
  const f = surface.steam ? steamFound(job) : null;
  return { wrong: f?.wrong.get(surface.id) ?? [], unsure: f?.head === surface.id ? f.open : [] };
}
