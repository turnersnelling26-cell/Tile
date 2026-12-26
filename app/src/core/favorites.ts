// The designs of the library the user marked with a star, kept for all jobs together, so that the screen and the MCP tools know the same ones.
import { FormatError } from './schema.ts';

/** A plain list of names, as a browser kept it before, is read too. */
export function readFavorites(text: string): string[] {
  let d: unknown;
  try { d = JSON.parse(text); } catch { throw new FormatError('This file holds no favorites: it is not valid JSON.'); }
  const all = Array.isArray(d) ? d : (d as { designs?: unknown } | null)?.designs;
  if (!Array.isArray(all)) throw new FormatError('This file holds no favorites.');
  return [...new Set(all.filter((x): x is string => typeof x === 'string' && /^[\w-]{1,80}$/.test(x)))];
}
export const writeFavorites = (all: string[]): string => JSON.stringify({ kind: 'tile-favorites', designs: [...new Set(all)] }, null, 2) + '\n';
export const starred = (all: string[], id: string, on: boolean): string[] => on ? all.includes(id) ? all : [...all, id] : all.filter(x => x !== id);
