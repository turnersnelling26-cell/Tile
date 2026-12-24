// What versions 7 to 10 of the job file added (10 only a new kind of layer), written out by hand for the tests that open older files.
const add = (list: any[], more: object) => list.map(x => ({ ...x, ...more }));
export const NEW_RULES = { jointSpacing: 7315.2, jointSpacingExposed: 3657.6, minDcof: 0.42 };
export const addStrips = (job: any) => ({ ...job, schemaVersion: 10, layers: job.layers.map((l: any) => l.type === 'border' ? { ...l, strip: null } : l) });
export const addRecords = (job: any) => ({
  ...addStrips(job), surfaces: job.surfaces.map((s: any) => ({ ...s, ...(s.edges ? { edges: add(s.edges, { laps: null }) } : {}) })), pictures: [], approvals: [], history: [], site: { sizes: [], work: [], lots: [], punch: [] },
  offer: { intro: '', showPrice: false, materials: true, markupPercent: 0, lines: [] },
});
export const addSettingFields = (job: any) => ({
  ...addRecords(job), rules: { ...job.rules, ...NEW_RULES }, materials: add(job.materials, { dcof: null }), layers: add(addStrips(job).layers, { mortar: null, bed: 3.175 }),
  surfaces: add(job.surfaces, { substrate: '', waterproofing: null, edges: [], movementJoints: [] }),
});
