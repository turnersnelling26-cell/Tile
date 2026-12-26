// What versions 7 to 50 of the job file added (10 only a new kind of layer), written out by hand for the tests that open older files.
import { SCHEMA_VERSION } from '../src/core/job.ts';
const add = (list: any[], more: object) => list.map(x => ({ ...x, ...more }));
export const NEW_RULES = { jointSpacing: 7315.2, jointSpacingExposed: 3657.6, minDcof: 0.42 };
/** Version 11: how much tiles differ, sheets, and the limits for joints and level edges. */
const LEVEL = { jointPerSpread: 3, longTile: 381, longOffset: 0.33, maxStep: 0.79375 };
/** Version 51 only added what may be left out: a steam room, and kinds of things. Version 50 only added a way for veins to run in an inlay. Version 49 only splits a labor line for waterproofing where a dry floor has a mat, which these files do not have. Version 48 only added what may be left out: profiles in movement joints, and the joints of the slab. Version 47 only added what may be left out: a scanned space redrawn to the new board. Version 46 only added what may be left out: what is known of steps, and split layers among the markings. Version 45 only added what may be left out: shelves among the kinds of things. Version 44 only added what may be left out: ready-made niches. Version 43 only added what may be left out: a furnished room, and kinds of things. Version 42 only added what may be left out: hours, receipts and leftovers. Version 41 only added what may be left out: water tests, tile left with the client, the end of the job. Version 40 only added a kind of thing, the mantel. Version 39 only added what may be left out: the floor under the tile. Version 38 only added what may be left out: the beam of a lamp, daylight through the window, tile that lies flat. Version 37 only added what may be left out: change orders and invoices. Version 36 only added what may be left out: what a finish is made of, and how the sides are made. Version 35 only added what may be left out: taking out the old, and spaces from a video. Version 34 only added what may be left out: more kinds of markings and relief. Version 33 only added what may be left out: the frame of the video on a view from a scan. Version 32 only added what may be left out: the look of the room round the job. Version 30 only added what may be left out: any grout and the setter's trowels in the build-up. Version 29 only added what may be left out: waterproofing laid strip by strip. Version 28 only added what may be left out: board laid sheet by sheet. Version 26 only added what may be left out: real fixtures. Version 25 only added what may be left out: the build-up behind the tile. Version 24: labor, options, tax and terms in the offer. */
const OFFER = { labor: [], taxPercent: 0, taxOn: 'materials', itemized: true, depositPercent: 0, validDays: 30, from: '', excludes: '', terms: '' };
export const addOffer = (job: any) => ({ ...job, schemaVersion: SCHEMA_VERSION, ...job.offer ? { offer: { ...job.offer, ...OFFER, lines: add(job.offer.lines, { optional: false }) } } : {} });
/** Version 23: parts bought by the piece. Item numbers are only there when one is known. */
export const addParts = (job: any) => ({ ...addOffer(job), parts: [] });
/** Version 22 only added a choice for the ground of an inlay, version 21 a way to place its seams. Version 20 added shapes of tile, and what is on hand. */
export const addOnHand = (job: any) => ({ ...addParts(job), onHand: [] });
/** Version 19 only added kinds of things and of readings on site. Version 18: how long the points of a picket are. */
export const addPoint = (job: any) => ({ ...addOnHand(job), materials: job.materials.map((m: any) => ({ ...m, point: 0 })) });
/** Version 17 only added kinds of things and round holes. Version 16: things in the room. Version 15: other tile mixed into field tile, and single tiles changed by hand. */
export const addThings = (job: any) => ({ ...addPoint(job), things: [] });
export const addMix = (job: any) => ({ ...addThings(job), layers: job.layers.map((l: any) => l.type === 'field' ? { ...l, mix: null, soldAs: null, swaps: [] } : l) });
/** Version 14: flatness, steps and photos in the site record, the limits for flatness, and trim where tile stops. */
const FLAT = { flatGap: 6.35, flatGapLong: 3.175, flatNear: 1.5875 };
export const addSite = (job: any) => ({ ...addMix(job), layers: addMix(job).layers.map((l: any) => l.type === 'field' ? { ...l, trim: null } : l), rules: { ...job.rules, ...FLAT }, site: { ...job.site, level: [], photos: [] } });
/** Version 13: tile made in clay, and which way veins run. */
const CLAY = { way: 'cutters', bed: [256, 256], wall: 1.2, plate: 2, vent: 5, slab: [400, 300], gap: 8, bit: 3.175, spares: 20, least: 8, longest: 150, slender: 4 };
export const addClay = (job: any) => ({ ...addSite(job), materials: add(addSite(job).materials, { clay: null, grain: 'any' }), clay: CLAY });
/** Version 12: stone on hand. */
export const addStock = (job: any) => ({ ...addClay(job), stock: [] });
export const addMake = (job: any) => ({ ...addStock(job), rules: { ...addClay(job).rules, ...LEVEL }, materials: add(addClay(job).materials, { spread: { size: null, bow: null }, sheet: null }) });
export const addStrips = (job: any) => ({ ...addMake(job), layers: addMake(job).layers.map((l: any) => l.type === 'border' ? { ...l, strip: null } : l) });
export const addRecords = (job: any) => ({
  ...addStrips(job), surfaces: job.surfaces.map((s: any) => ({ ...s, ...(s.edges ? { edges: add(s.edges, { laps: null }) } : {}) })), pictures: [], approvals: [], history: [], site: { sizes: [], work: [], lots: [], punch: [], level: [], photos: [] },
  offer: { intro: '', showPrice: false, materials: true, markupPercent: 0, lines: [], ...OFFER },
});
export const addSettingFields = (job: any) => ({
  ...addRecords(job), rules: { ...addMake(job).rules, ...NEW_RULES }, materials: add(addMake(job).materials, { dcof: null }), layers: add(addStrips(job).layers, { mortar: null, bed: 3.175 }),
  surfaces: add(job.surfaces, { substrate: '', waterproofing: null, edges: [], movementJoints: [] }),
});
