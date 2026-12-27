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

z.config({ customError: issue => {
  const known = fieldsOf(issue.inst); if (!known.length) return undefined;
  if (issue.code === 'unrecognized_keys') {
    const at = String(issue.path?.findLast(p => typeof p === 'string') ?? ''), keys = issue.keys as string[], moved = keys.flatMap(k => ELSEWHERE[at]?.[k] ?? []);
    return `${keys.map(k => `“${k}”`).join(', ')} ${keys.length > 1 ? 'are' : 'is'} not known here. ${moved.length ? `${moved.join(' ')} ` : ''}Known are: ${listed(known)}.`;
  }
  if (issue.code === 'invalid_type' && issue.expected === 'object' && issue.input !== undefined) return `expected an object with any of: ${listed(known)}${Array.isArray(issue.input) ? '. It is not a list' : ''}.`;
  return undefined;
} });
