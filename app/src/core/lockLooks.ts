// The sheets that lock together, as they are asked of lockDraw.ts. `seed` was chosen out of fifty, by eye among those with no thin part and no gap.
import type { LockLook } from './lockDraw.ts';

const USUAL = { side: 15, lean: 9, inner: 0.64, heart: 3, middle: 0.27, vine: 0.42, clear: 0.42, turns: [230, 400] as [number, number], tight: [0.75, 1.15] as [number, number], leaves: 2, leafLong: [2, 2.8] as [number, number], broad: 0.46, petals: 6, shape: 'pointed' as const };
export const LOCK_LOOKS: Record<string, LockLook> = {
  'lock-blue-court': { ...USUAL, seed: 20, ground: 'bluestone', flower: 'shell', stem: 'almond', flowers: [[3.4, 3.6, 3.15], [11, 7.4, 2.55], [5, 11.4, 2.6]] },
  'lock-rose-mist': { ...USUAL, seed: 46, ground: 'mist', flower: 'blush', stem: 'dustyrose', petals: 5, shape: 'round', lean: 7, inner: 0.62, flowers: [[4, 4.4, 3.1], [11.6, 10.6, 2.75], [11.6, 2.6, 2.3]], leaves: 3, broad: 0.5 },
  'lock-night': { ...USUAL, seed: 7, ground: 'graphite', flower: 'shell', stem: 'almond', petals: 7, shape: 'slender', lean: 8, inner: 0.6, middle: 0.26, flowers: [[4, 4.6, 3.4], [11.6, 11.8, 2.95]], turns: [280, 450], leaves: 2, broad: 0.38 },
  'lock-ivory': { ...USUAL, seed: 42, ground: 'ivory', flower: 'blush', stem: 'almond', shape: 'round', lean: 12, inner: 0.67, middle: 0.28, vine: 0.46, flowers: [[3.8, 4.4, 3.05], [11.2, 3, 2.4], [8, 11, 2.8]], leaves: 3, broad: 0.5, leafLong: [2.2, 3] },
};
