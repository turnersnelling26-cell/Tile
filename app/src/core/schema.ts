// A small checker for data read from disk. Unknown fields are refused rather than dropped, so a job is never saved
// back with something missing.
export type Check<T> = (value: unknown, path: string) => T;
export type Infer<C> = C extends Check<infer T> ? T : never;

export class FormatError extends Error {}
const fail = (path: string, message: string): never => { throw new FormatError(`${path || 'file'}: ${message}`); };

export const str = (pattern?: RegExp): Check<string> => (v, path) =>
  typeof v !== 'string' ? fail(path, 'must be text')
    : pattern && !pattern.test(v) ? fail(path, `"${v}" is not allowed here`) : v;

export const num = (min = -Infinity, max = Infinity): Check<number> => (v, path) =>
  typeof v !== 'number' || !Number.isFinite(v) ? fail(path, 'must be a number')
    : v < min || v > max ? fail(path, `${v} is outside ${min} to ${max}`) : v;

export const bool: Check<boolean> = (v, path) => typeof v === 'boolean' ? v : fail(path, 'must be true or false');

export const oneOf = <const T extends readonly (string | number)[]>(...options: T): Check<T[number]> => (v, path) =>
  options.includes(v as T[number]) ? v as T[number] : fail(path, `must be one of ${options.join(', ')}`);

export const nullable = <T>(check: Check<T>): Check<T | null> => (v, path) => v === null ? null : check(v, path);

export const list = <T>(check: Check<T>, min = 0): Check<T[]> => (v, path) =>
  !Array.isArray(v) ? fail(path, 'must be a list')
    : v.length < min ? fail(path, `needs at least ${min} entries`) : v.map((x, i) => check(x, `${path}[${i}]`));

export const pair = <T>(check: Check<T>): Check<[T, T]> => (v, path) =>
  Array.isArray(v) && v.length === 2 ? [check(v[0], `${path}[0]`), check(v[1], `${path}[1]`)] : fail(path, 'must be a pair');

export const triple = <T>(check: Check<T>): Check<[T, T, T]> => (v, path) =>
  Array.isArray(v) && v.length === 3 ? [check(v[0], `${path}[0]`), check(v[1], `${path}[1]`), check(v[2], `${path}[2]`)] : fail(path, 'must be three numbers');

/** `extra` holds the fields that may be left out. */
export const obj = <S extends Record<string, Check<unknown>>, O extends Record<string, Check<unknown>> = {}>(shape: S, extra: O = {} as O): Check<{ [K in keyof S]: Infer<S[K]> } & { [K in keyof O]?: Infer<O[K]> }> => (v, path) => {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return fail(path, 'must be an object');
  const at = (key: string) => path ? `${path}.${key}` : key;
  for (const key of Object.keys(v)) if (!Object.hasOwn(shape, key) && !Object.hasOwn(extra, key)) fail(at(key), 'is not a known field');
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(shape)) {
    if (!Object.hasOwn(v, key)) fail(at(key), 'is missing');
    out[key] = shape[key]((v as Record<string, unknown>)[key], at(key));
  }
  for (const key of Object.keys(extra)) if ((v as Record<string, unknown>)[key] !== undefined) out[key] = extra[key]((v as Record<string, unknown>)[key], at(key));
  return out as { [K in keyof S]: Infer<S[K]> } & { [K in keyof O]?: Infer<O[K]> };
};

/** Any number of entries, whose names must fit `key`. */
export const record = <T>(key: RegExp, check: Check<T>): Check<Record<string, T>> => (v, path) =>
  typeof v !== 'object' || v === null || Array.isArray(v) ? fail(path, 'must be an object')
    : Object.fromEntries(Object.entries(v).map(([k, x]) => [key.test(k) ? k : fail(path, `"${k}" is not allowed here`), check(x, `${path}.${k}`)]));

/** Picks the checker by the value of `type`, or of another field. */
export const variant = <S extends Record<string, Check<unknown>>>(shapes: S, field = 'type'): Check<Infer<S[keyof S]>> => (v, path) => {
  const type = (v as Record<string, unknown> | null)?.[field];
  if (typeof type !== 'string' || !Object.hasOwn(shapes, type)) return fail(`${path}.${field}`, `must be one of ${Object.keys(shapes).join(', ')}`);
  return shapes[type](v, path) as Infer<S[keyof S]>;
};
