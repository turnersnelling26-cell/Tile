// Says more in the answer when a tool is called with a wrong field: which fields there are, and where one that was meant for elsewhere belongs. An LLM then gets it
// right the second time instead of the fourth.
import { z } from 'zod';

/** Fields that programs have put in the wrong place, by the field they were put into, and where they belong. */
const ELSEWHERE: Record<string, Record<string, string>> = { space: { in: '“in” goes beside “space”, not inside it.', name: '“name” goes beside “space”, not inside it.', job: '“job” goes beside “space”, not inside it.', tile: 'The tile comes afterwards, with lay_tile.',
  counter_height: 'The height of the counter over the floor is “counter”.', counter_depth: 'The depth of a counter is “top”, and only when the counter itself is tiled.', outlets: 'Outlets go into “holes”: {"type": "outlet", "across": …, "up": …, "width": "2 1/4 in"}.', windows: 'Windows go into “holes”, with “type”: "window".', length: 'How long it is along the wall is “width”.' } };
const MOST = 40;
/** The fields of an object, also of one that may be left out or has a start value. */
export function fieldsOf(schema: unknown): string[] {
  let s = schema as { shape?: Record<string, unknown>; def?: { innerType?: unknown } } | undefined;
  for (let i = 0; s && !s.shape && i < 6; i++) s = s.def?.innerType as typeof s;
  return Object.keys(s?.shape ?? {});
}
const listed = (keys: string[]) => `${keys.slice(0, MOST).join(', ')}${keys.length > MOST ? ' and others' : ''}`;

/** Names that programs use for one and the same field. A name the tool does not know is taken for the one of its group that it has, when that one was not given. */
const SAME = [['surface', 'surfaces', 'wall', 'walls'], ['text', 'query', 'search', 'words'], ['tile', 'material'], ['layer', 'layers'], ['finish', 'metal'], ['ask', 'question']];
/** `reads`: the tool changes nothing, so a job it has no use for does no harm. */
export function takeSynonyms(input: z.ZodObject, reads: boolean): z.ZodObject {
  const shape = input.shape as Record<string, z.ZodType>, inner = input as unknown as { _zod: { run: (p: { value: unknown }, ctx: unknown) => unknown } }, run = inner._zod.run;
  inner._zod.run = (payload, ctx) => { payload.value = renamed(shape, payload.value, reads); return run(payload, ctx); };
  return input;
}
const fits = (s: z.ZodType, v: unknown) => s.safeParse(v).success;
function renamed(shape: Record<string, z.ZodType>, value: unknown, reads: boolean): unknown {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return value;
  const out: Record<string, unknown> = { ...value };
  if (reads && 'job' in out && !shape.job) delete out.job;
  // A product and its item beside the other fields, where the tool wants them as its tile.
  if (typeof out.product === 'string' && !shape.product && shape.tile && !('tile' in out)) { const { product, item, ...rest } = out, tile = { product, ...item === undefined ? {} : { item } }; if (!shape.item && fits(shape.tile, tile)) return renamed(shape, { ...rest, tile }, reads); }
  for (const k of Object.keys(out)) {
    if (shape[k]) continue; const to = SAME.find(g => g.includes(k))?.filter(x => shape[x]) ?? []; if (to.length !== 1 || to[0] in out) continue;
    const v = out[k], given = [v, ...Array.isArray(v) && v.length === 1 ? [v[0]] : [], ...typeof v === 'string' ? [[v]] : []].find(x => fits(shape[to[0]], x)); if (given === undefined) continue;
    delete out[k]; out[to[0]] = given;
  }
  // “surface” where a layer is wanted: the tool finds the field tile of that surface.
  if (shape.layer && !shape.surface && !shape.surfaces && !('layer' in out)) for (const k of ['surface', 'surfaces', 'wall']) { const v = Array.isArray(out[k]) && (out[k] as unknown[]).length === 1 ? (out[k] as unknown[])[0] : out[k]; if (typeof v === 'string' && fits(shape.layer, v)) { delete out[k]; out.layer = v; break; } }
  return out;
}

z.config({ customError: issue => {
  const known = fieldsOf(issue.inst); if (!known.length) return undefined;
  if (issue.code === 'unrecognized_keys') {
    const at = String(issue.path?.findLast(p => typeof p === 'string') ?? ''), keys = issue.keys as string[], moved = keys.flatMap(k => ELSEWHERE[at]?.[k] ?? []);
    return `${keys.map(k => `“${k}”`).join(', ')} ${keys.length > 1 ? 'are' : 'is'} not known here. ${moved.length ? `${moved.join(' ')} ` : ''}Known are: ${listed(known)}.`;
  }
  if (issue.code === 'invalid_type' && issue.expected === 'object' && issue.input !== undefined) return `expected an object with any of: ${listed(known)}${Array.isArray(issue.input) ? '. It is not a list' : ''}.`;
  return undefined;
} });
