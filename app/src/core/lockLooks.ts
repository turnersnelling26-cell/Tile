// The sheets that lock together, as they are asked of lockDraw.ts. `seed` was chosen out of about a hundred, by eye among those where every piece can be cut.
import type { LockLook } from './lockDraw.ts';

const USUAL = { side: 15, least: 0.33, lean: 9, inner: 0.66, heart: 5, middle: 0.24, vine: 0.42, clear: 0.42, turns: [280, 430] as [number, number], tight: [0.68, 1.02] as [number, number], leaves: 2, leafLong: [2.4, 3.1] as [number, number], broad: 0.46, petals: 6, shape: 'pointed' as const };
export const LOCK_LOOKS: Record<string, LockLook> = {
  'lock-blue-court': { ...USUAL, seed: 3, ground: 'bluestone', flower: 'shell', stem: 'almond', flowers: [[3.4, 3.6, 2.8], [11, 7.4, 2.15], [4.6, 11.6, 2.4]] },
  'lock-rose-mist': { ...USUAL, seed: 30, ground: 'mist', flower: 'rosato', stem: 'dustyrose', petals: 5, shape: 'round', lean: 7, inner: 0.62, flowers: [[4, 4.4, 2.8], [11.6, 9.6, 2.4], [5, 12, 2.05]], leaves: 3, broad: 0.5 },
  'lock-night': { ...USUAL, seed: 47, ground: 'graphite', flower: 'shell', stem: 'almond', petals: 7, shape: 'slender', lean: 8, inner: 0.6, flowers: [[4, 4.6, 3], [11.6, 10, 2.4]], leaves: 2, broad: 0.38 },
  'lock-ivory': { ...USUAL, seed: 14, least: 0.27, ground: 'ivory', flower: 'dustyrose', stem: 'taupe', shape: 'round', lean: 12, inner: 0.67, vine: 0.46, flowers: [[3, 4, 2.75], [8.6, 12.6, 2.4], [12.4, 4.6, 2.1]], leaves: 3, broad: 0.5, leafLong: [2.2, 3] },
};
