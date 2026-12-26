// The vine borders, 8 in high: three or four stones each, drawn in borderScroll.ts. The drawings are ours.
import type { BorderDesign } from './borderDesign.ts';
import { scroll } from './borderScroll.ts';

/** Drawn once when they are first asked for. */
let made: BorderDesign[] | null = null;
export const borderArt = (): BorderDesign[] => made ??= [
  scroll('vine-blue-court', 'White double flowers and buds on a tan vine over blue-gray marble, between two thin lines, for a bathroom or hall floor.', { ground: 'bluestone', flower: 'petal', deep: 'shell', stem: 'almond', r: 2.5, bloom: { petals: [6], half: 0.46, notch: -0.06, full: 0.3, aside: 0 } }),
  scroll('vine-rose-mist', 'Blush double flowers and buds on a rose vine over gray-green marble, for a bedroom, bath or powder room.', { ground: 'mist', flower: 'petal', deep: 'rosato', stem: 'dustyrose', r: 2.42, bloom: { petals: [6], half: 0.48, notch: -0.03, full: 0.5, aside: 0 } }),
  scroll('vine-night', 'Pearl flowers with pointed petals on a tan vine over dark gray marble, for an entry or a bar.', { ground: 'graphite', flower: 'petal', deep: 'shell', stem: 'almond', r: 2.65, bloom: { petals: [6], half: 0.43, notch: -0.09, full: 0.1, aside: 0 } }),
  scroll('vine-ivory', 'Rose flowers with a blush heart on a soft taupe vine over cream marble, quiet enough for a whole house.', { ground: 'ivory', flower: 'blush', deep: 'dustyrose', stem: 'taupe', strip: 'taupe', r: 2.42, bloom: { petals: [6], half: 0.48, notch: -0.045, full: 0.4, aside: 0 } }),
];
