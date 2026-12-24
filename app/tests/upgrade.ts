// What versions 7 to 13 of the job file added (10 only a new kind of layer), written out by hand for the tests that open older files.
const add = (list: any[], more: object) => list.map(x => ({ ...x, ...more }));
export const NEW_RULES = { jointSpacing: 7315.2, jointSpacingExposed: 3657.6, minDcof: 0.42 };
/** Version 11: how much tiles differ, sheets, and the limits for joints and level edges. */
const LEVEL = { jointPerSpread: 3, longTile: 381, longOffset: 0.33, maxStep: 0.79375 };
/** Version 13: tile made in clay, and which way veins run. */
const CLAY = { way: 'cutters', bed: [256, 256], wall: 1.2, plate: 2, vent: 5, slab: [400, 300], gap: 8, bit: 3.175, spares: 20, least: 8, longest: 150, slender: 4 };
export const addClay = (job: any) => ({ ...job, schemaVersion: 13, materials: add(job.materials, { clay: null, grain: 'any' }), clay: CLAY });
/** Version 12: stone on hand. */
export const addStock = (job: any) => ({ ...addClay(job), stock: [] });
export const addMake = (job: any) => ({ ...addStock(job), rules: { ...job.rules, ...LEVEL }, materials: add(addClay(job).materials, { spread: { size: null, bow: null }, sheet: null }) });
export const addStrips = (job: any) => ({ ...addMake(job), layers: job.layers.map((l: any) => l.type === 'border' ? { ...l, strip: null } : l) });
export const addRecords = (job: any) => ({
  ...addStrips(job), surfaces: job.surfaces.map((s: any) => ({ ...s, ...(s.edges ? { edges: add(s.edges, { laps: null }) } : {}) })), pictures: [], approvals: [], history: [], site: { sizes: [], work: [], lots: [], punch: [] },
  offer: { intro: '', showPrice: false, materials: true, markupPercent: 0, lines: [] },
});
export const addSettingFields = (job: any) => ({
  ...addRecords(job), rules: { ...addMake(job).rules, ...NEW_RULES }, materials: add(addMake(job).materials, { dcof: null }), layers: add(addStrips(job).layers, { mortar: null, bed: 3.175 }),
  surfaces: add(job.surfaces, { substrate: '', waterproofing: null, edges: [], movementJoints: [] }),
});
