// What version 7 of the job file added, written out by hand for the tests that open older files.
const add = (list: any[], more: object) => list.map(x => ({ ...x, ...more }));
export const NEW_RULES = { jointSpacing: 7315.2, jointSpacingExposed: 3657.6, minDcof: 0.42 };
export const addSettingFields = (job: any) => ({
  ...job, schemaVersion: 7, rules: { ...job.rules, ...NEW_RULES }, materials: add(job.materials, { dcof: null }), layers: add(job.layers, { mortar: null, bed: 3.175 }),
  surfaces: add(job.surfaces, { substrate: '', waterproofing: null, edges: [], movementJoints: [] }),
});
