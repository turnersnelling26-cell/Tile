// The gallery: finished designs as pictures, the user's own and the samples, to look through alone or with a customer. What each one is called, which
// room it is and which tile it wears comes from the job itself. Nothing private goes in: no client, price or note.
import { spokenName, tilesByCover } from './choices.ts';
import type { Job } from './job.ts';
import { jobKinds } from './resultsAll.ts';
import { FormatError } from './schema.ts';

/** What one looks for, as a customer would say it. */
export const ROOMS = { shower: 'Showers', tub: 'Tubs', kitchen: 'Kitchens', floor: 'Floors', wall: 'Walls' } as const;
export type RoomKind = keyof typeof ROOMS;
export type GalleryTile = { name: string; maker: string; color: string };

/** A shower or tub names its room, however large the floor around it is. What stands in it tells more than where its tile begins: a range is in a kitchen, even one
 *  tiled down to the floor, and a wall of bottles is a bar. */
export function roomKind(job: Job): RoomKind {
  const kinds = jobKinds(job), [most] = kinds;
  const has = (...what: string[]) => job.things.some(t => what.includes(t.kind));
  return kinds.includes('shower') ? 'shower' : kinds.includes('tub') || has('tub') ? 'tub' : has('range') ? 'kitchen' : has('bar-bottles') ? 'wall' : most === 'backsplash' ? 'kitchen' : most === 'floor' || most === 'steps' || most === 'patio' ? 'floor' : 'wall';
}
/** Its tile, what covers most first. */
export const galleryTile = (job: Job, most = 6): GalleryTile[] => [...new Map(tilesByCover(job).map(({ tile }) => [`${spokenName(tile)} ${tile.maker}`, { name: spokenName(tile), maker: tile.maker, color: tile.color }])).values()].slice(0, most);
/** The first two, of different series where there are any: “Casablanca Carrara with Casablanca Carrara” tells nobody anything. */
export function tileWords(tile: GalleryTile[]): string {
  const [first] = tile, series = (t: GalleryTile) => t.name.split(', ')[0], other = tile.slice(1).find(t => series(t) !== series(first));
  return first ? [first, ...other ? [other] : []].map(t => t.name).join(' with ') : '';
}

/** What a sample is called in the list of what is hidden. An own job is there under its id, which has no slash. */
export const sampleKey = (file: string): string => `sample/${file}`;
const KEY = /^(?:sample\/)?[\w-]{1,120}$/;
/** What the user took out of the gallery: kept for all jobs together, so that the screen and the MCP tools show the same. The jobs stay as they are. */
export function readHidden(text: string): string[] {
  let d: unknown;
  try { d = JSON.parse(text); } catch { throw new FormatError('This file is not the list of the gallery: it is not valid JSON.'); }
  const all = (d as { hidden?: unknown } | null)?.hidden;
  if (!Array.isArray(all)) throw new FormatError('This file is not the list of the gallery.');
  return [...new Set(all.filter((x): x is string => typeof x === 'string' && KEY.test(x)))];
}
export const writeHidden = (hidden: string[]): string => JSON.stringify({ kind: 'tile-gallery', hidden: [...new Set(hidden)] }, null, 2) + '\n';
export const hide = (all: string[], key: string, on: boolean): string[] => on ? all.includes(key) ? all : [...all, key] : all.filter(x => x !== key);
