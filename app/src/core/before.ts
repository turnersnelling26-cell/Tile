// Before and after. A view that came from a scan keeps the frame of the video taken from there, so the new design can be seen exactly over the old room.
import type { Job, Picture, View } from './job.ts';

export type BeforeView = View & { before: string };
export const hasBefore = (v: View): v is BeforeView => v.before !== undefined;
const same = (a: Pick<View, 'from' | 'to' | 'fovDeg'>, b: Pick<View, 'from' | 'to' | 'fovDeg'>) => a.fovDeg === b.fovDeg && (['x', 'y', 'z'] as const).every(k => a.from[k] === b.from[k] && a.to[k] === b.to[k]);
/** How the room was, seen from where this picture was made, or null. The angle of a view is from bottom to top, so both show the same height whatever their width. */
export const beforeOf = (job: Job, p: Picture): string | null => job.views.find(v => hasBefore(v) && same(v, p))?.before ?? null;
/** The views of a scan with their frames of the video, as far as those are at hand: a view is worth having without one. */
export const withFrames = (views: View[], frames: Record<string, string>, files: Map<string, Uint8Array>): View[] => views.map(v => {
  const data = files.get(frames[v.id] ?? ''); if (!data) return v;
  let text = ''; for (let i = 0; i < data.length; i += 8192) text += String.fromCharCode(...data.subarray(i, i + 8192));
  return { ...v, before: `data:image/jpeg;base64,${btoa(text)}` };
});
