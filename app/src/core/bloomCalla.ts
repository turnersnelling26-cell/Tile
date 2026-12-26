// The calla of bloomArt.ts: ours, from how the flower is made. It is one white leaf rolled into a funnel: one margin sweeps over the other in front, and the rim turns outward and runs out into a point.
import type { P } from './geoArt.ts';
import { drawn, petal, type Flower, type Petal } from './bloomForms.ts';
import { lerp } from './pictureArtSheet.ts';

/** Some look at us, some to the side, some are turned away and a few are still furled. Every joint along the tube runs with it, never across. */
export const calla: Flower = ({ rnd, off }, _, kind) => {
  const slim = lerp(0.88, 1.12, rnd(21)), bow = off(22, 0.26), tall = lerp(0.9, 1.05, rnd(23));
  const to = ([x, y]: P): P => [x * slim + bow * Math.max(0, y) ** 2, y * (y > 0 ? tall : 1)];
  return (kind < 0.36 ? open(off) : kind < 0.66 ? aside(off) : kind < 0.86 ? away().map(({ r, p }) => ({ r, p: p.map(([x, y]): P => [x, y * 0.91]) })) : furled()).map(({ r, p }) => ({ r, p: p.map(to) }));
};
type Off = (n: number, most: number) => number;
/** Open to us: the broad inside with a crease that runs down from its point, the lip rolled out along one side, and the near margin that sweeps across the throat down to the stem. */
const open = (off: Off): Petal[] => [
  { r: 'front', p: drawn([[0.02, 0.3], [-0.22, 0.46], [-0.4, 0.66], [-0.43, 0.84], [-0.28, 0.98], [-0.04, 1.02], [0.22, 1.17]], [[0.22, 1.17], [0.17, 0.98], [0.1, 0.76], [0.02, 0.3]]) },
  { r: 'inner', p: drawn([[0.22, 1.17], [0.3, 1], [0.42, 0.86], [0.44, 0.66], [0.24, 0.46], [0.02, 0.3]], [[0.02, 0.3], [0.1, 0.76], [0.17, 0.98], [0.22, 1.17]]) },
  { r: 'back', p: drawn([[0.22, 1.17], [0.42, 1.05], [0.57, 0.86], [0.57, 0.68], [0.44, 0.52], [0.24, 0.42]], [[0.24, 0.42], [0.38, 0.6], [0.41, 0.76], [0.33, 0.94], [0.22, 1.17]]) },
  { r: 'deep', p: drawn([[-0.3, 0.6], [-0.12, 0.63], [0.02, 0.7], [0.13, 0.7], [0.24, 0.58]], [[0.24, 0.58], [0.2, 0.36], [0, 0.3], [-0.2, 0.44], [-0.3, 0.6]]) },
  { r: 'bud', p: petal([0.03, 0.32], 84 + off(5, 6), 0.54, 0.12, { belly: 0.55, tip: 0.5, bend: 0.06 }) },
  { r: 'back', p: drawn([[0.02, -0.02], [0.08, 0.14], [0.17, 0.3], [0.35, 0.42], [0.57, 0.64]], [[0.57, 0.64], [0.32, 0.58], [0.12, 0.46], [-0.02, 0.26], [0.02, -0.02]]) },
  { r: 'front', p: drawn([[0, -0.04], [-0.08, 0.14], [-0.15, 0.32], [-0.3, 0.48], [-0.42, 0.66], [-0.44, 0.82]], [[-0.44, 0.82], [-0.32, 0.64], [-0.14, 0.52], [0.04, 0.44], [0.13, 0.3], [0.1, 0.12], [0.05, -0.04], [0, -0.04]]) },
];
/** From the side: the far lip stands up behind and runs out into the point, the near one is rolled down over the body like a collar. */
const aside = (off: Off): Petal[] => [
  { r: 'back', p: drawn([[0.44, 1.14], [0.48, 0.92], [0.4, 0.64], [0.24, 0.36]], [[0.24, 0.36], [0.16, 0.6], [0.24, 0.86], [0.44, 1.14]]) },
  { r: 'front', p: drawn([[-0.38, 0.72], [-0.36, 0.88], [-0.18, 1], [0.1, 1.02], [0.44, 1.14]], [[0.44, 1.14], [0.33, 0.96], [0.3, 0.8], [0.2, 0.56]], [[0.2, 0.56], [-0.06, 0.54], [-0.38, 0.72]]) },
  { r: 'bud', p: petal([0.0, 0.46], 96 + off(5, 7), 0.44, 0.12, { belly: 0.55, tip: 0.5, bend: -0.06 }) },
  { r: 'front', p: drawn([[0, -0.04], [-0.05, 0.18], [-0.14, 0.38], [-0.3, 0.52]], [[-0.3, 0.52], [0, 0.6], [0.32, 0.76]], [[0.32, 0.76], [0.25, 0.46], [0.13, 0.2], [0.05, -0.04], [0, -0.04]]) },
  { r: 'inner', p: drawn([[-0.4, 0.78], [-0.5, 0.62], [-0.38, 0.47], [-0.1, 0.42], [0.18, 0.54], [0.34, 0.8]], [[0.34, 0.8], [0.18, 0.7], [-0.08, 0.64], [-0.4, 0.78]]) },
];
/** Turned away: the outside of the leaf, its two margins rolled over towards us and its point hanging to one side. */
const away = (): Petal[] => [
  { r: 'front', p: drawn([[0, -0.04], [-0.08, 0.18], [-0.22, 0.42], [-0.38, 0.64], [-0.36, 0.86], [-0.12, 1], [0.12, 1.02]], [[0.12, 1.02], [0.36, 0.9], [0.42, 0.7], [0.28, 0.44], [0.12, 0.2], [0.05, -0.04], [0, -0.04]]) },
  { r: 'back', p: drawn([[0.04, -0.04], [0.12, 0.18], [0.3, 0.42], [0.46, 0.68], [0.4, 0.92], [0.18, 1.04]], [[0.18, 1.04], [0.24, 0.78], [0.14, 0.5], [0.03, 0.24], [0.04, -0.04]]) },
  { r: 'inner', p: drawn([[-0.42, 0.56], [-0.52, 0.76], [-0.44, 0.98], [-0.2, 1.12], [0.06, 1.1], [0.34, 1.16]], [[0.34, 1.16], [0.2, 0.98], [-0.08, 0.94], [-0.28, 0.82], [-0.42, 0.56]]) },
];
/** Still furled: a slim leaf wound once about itself. */
const furled = (): Petal[] => [
  { r: 'back', p: drawn([[0.02, -0.04], [0.12, 0.2], [0.19, 0.46], [0.18, 0.7], [0.11, 0.86], [0.14, 0.98]], [[0.14, 0.98], [-0.04, 0.86], [-0.1, 0.6], [-0.06, 0.3], [0.02, -0.04]]) },
  { r: 'front', p: drawn([[0, -0.04], [-0.1, 0.18], [-0.19, 0.44], [-0.19, 0.68], [-0.08, 0.86], [0.14, 0.98]], [[0.14, 0.98], [0.04, 0.82], [0.06, 0.64], [0.12, 0.4], [0.1, 0.16], [0.05, -0.04], [0, -0.04]]) },
];
