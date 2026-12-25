// Small drawings of the kinds of space, seen from above at an angle. Drawn by rule from the same few faces, so they belong together and follow light and dark.
import type { ReactNode } from 'react';

type P3 = readonly [x: number, y: number, z: number]; // x runs right and forward, y left and forward, z up
type P2 = readonly [number, number];
const at = ([x, y, z]: P3): P2 => [(x - y) * 0.866, (x + y) * 0.5 - z];
const add = (a: P3, u: P3, s: number, v: P3, t: number): P3 => [a[0] + u[0] * s + v[0] * t, a[1] + u[1] * s + v[1] * t, a[2] + u[2] * s + v[2] * t];
const line = (points: P2[], close = true) => points.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(3)} ${p[1].toFixed(3)}`).join('') + (close ? 'Z' : '');

/** One flat face from a corner along two directions, with its joints. `tone`: l is lit, m is turned away, d is in shade, a is glaze. */
function Face({ o, u, v, tone, grid, bond }: { o: P3; u: P3; v: P3; tone: 'l' | 'm' | 'd' | 'a' | 'b'; grid?: P2; bond?: boolean }) {
  const q = (s: number, t: number) => at(add(o, u, s, v, t)), joints: string[] = [];
  if (grid) {
    const [n, m] = grid;
    for (let j = 1; j < m; j++) joints.push(line([q(0, j / m), q(1, j / m)], false));
    for (let j = 0; j < (bond ? m : 1); j++) for (let i = 0; i <= n; i++) {
      const s = (i + (bond && j % 2 ? 0.5 : 0)) / n;
      if (s > 0 && s < 1) joints.push(bond ? line([q(s, j / m), q(s, (j + 1) / m)], false) : line([q(s, 0), q(s, 1)], false));
    }
  }
  return <><path className={`tone-${tone}`} d={line([q(0, 0), q(1, 0), q(1, 1), q(0, 1)])} />{joints.length > 0 && <path className="joints" d={joints.join('')} />}</>;
}
/** Shapes laid on a face, given in parts of its width and height. */
const Laid = ({ o, u, v, tone, ring }: { o: P3; u: P3; v: P3; tone: string; ring: P2[] }) => <path className={`tone-${tone}`} d={line(ring.map(([s, t]) => at(add(o, u, s, v, t))))} />;
const round = (x: number, y: number, r: number, k = 1, n = 28): P2[] => Array.from({ length: n }, (_, i) => [x + r * Math.cos(i / n * 2 * Math.PI), y + r * k * Math.sin(i / n * 2 * Math.PI)]);
/** The top and the two near sides of a box. */
const Box = ({ o: [x, y, z], w, d, h, tones = ['l', 'm', 'd'] }: { o: P3; w: number; d: number; h: number; tones?: ('l' | 'm' | 'd' | 'a' | 'b')[] }) => <>
  <Face o={[x + w, y, z]} u={[0, d, 0]} v={[0, 0, h]} tone={tones[2]} /><Face o={[x, y + d, z]} u={[w, 0, 0]} v={[0, 0, h]} tone={tones[1]} /><Face o={[x, y, z + h]} u={[w, 0, 0]} v={[0, d, 0]} tone={tones[0]} /></>;

/** A star of small diamonds, for the middle of a floor. */
const star: P2[] = Array.from({ length: 16 }, (_, i) => { const r = i % 2 ? 0.085 : 0.2, a = i / 16 * 2 * Math.PI; return [0.5 + r * Math.cos(a) * 0.8, 0.5 + r * Math.sin(a)]; });

const ART = {
  shower: <><Face o={[0, 0, 0]} u={[2.2, 0, 0]} v={[0, 0, 3]} tone="l" grid={[4, 9]} bond /><Face o={[0, 0, 0]} u={[0, 2, 0]} v={[0, 0, 3]} tone="m" grid={[4, 9]} bond />
    <Face o={[0.7, 0, 1.33]} u={[0.8, 0, 0]} v={[0, 0, 0.67]} tone="a" grid={[4, 3]} /><Face o={[0, 0, 0]} u={[2.2, 0, 0]} v={[0, 2, 0]} tone="b" grid={[11, 10]} />
    <Laid o={[0, 0, 0]} u={[2.2, 0, 0]} v={[0, 2, 0]} tone="d" ring={[[0.42, 0.42], [0.58, 0.42], [0.58, 0.58], [0.42, 0.58]]} />
    <path className="glass" d={line([at([2.2, 0, 0]), at([2.2, 2, 0]), at([2.2, 2, 2.6]), at([2.2, 0, 2.6])])} /></>,
  backsplash: <><Face o={[0, 0, 0]} u={[4, 0, 0]} v={[0, 0, 3.1]} tone="l" /><Face o={[0, 0, 1]} u={[4, 0, 0]} v={[0, 0, 1.2]} tone="a" grid={[8, 5]} bond />
    <Box o={[0, 0, 0]} w={4} d={0.95} h={1} tones={['l', 'm', 'd']} /><Box o={[0, 0, 2.2]} w={1.3} d={0.5} h={0.9} /><Box o={[2.7, 0, 2.2]} w={1.3} d={0.5} h={0.9} /></>,
  room: <><Face o={[0, 0, 0]} u={[3.4, 0, 0]} v={[0, 0, 1.2]} tone="l" /><Face o={[0, 0, 0]} u={[0, 2.7, 0]} v={[0, 0, 1.2]} tone="m" />
    <Face o={[0, 0, 0]} u={[3.4, 0, 0]} v={[0, 2.7, 0]} tone="a" /><Face o={[0.3, 0.3, 0]} u={[2.8, 0, 0]} v={[0, 2.1, 0]} tone="l" grid={[8, 6]} />
    <Laid o={[0, 0, 0]} u={[3.4, 0, 0]} v={[0, 2.7, 0]} tone="b" ring={round(0.5, 0.5, 0.21, 1.26)} /><Laid o={[0, 0, 0]} u={[3.4, 0, 0]} v={[0, 2.7, 0]} tone="a" ring={star} /></>,
  mural: <><Box o={[0, 0, 0]} w={3.6} d={0.22} h={2.7} /><Face o={[0.15, 0.22, 0.15]} u={[3.3, 0, 0]} v={[0, 0, 2.4]} tone="a" />
    <Laid o={[0.15, 0.22, 0.15]} u={[3.3, 0, 0]} v={[0, 0, 2.4]} tone="l" ring={round(0.68, 0.66, 0.15, 1.375)} />
    <Laid o={[0.15, 0.22, 0.15]} u={[3.3, 0, 0]} v={[0, 0, 2.4]} tone="d" ring={[[0, 0], [1, 0], [1, 0.42], [0.86, 0.5], [0.68, 0.33], [0.48, 0.6], [0.3, 0.44], [0.17, 0.54], [0, 0.38]]} />
    <Laid o={[0.15, 0.22, 0.15]} u={[3.3, 0, 0]} v={[0, 0, 2.4]} tone="b" ring={[[0, 0], [1, 0], [1, 0.16], [0.8, 0.25], [0.55, 0.14], [0.3, 0.27], [0, 0.17]]} /></>,
  fireplace: <><Box o={[0, 0, 0]} w={3.2} d={2.1} h={0.14} /><Box o={[0, 0, 0.14]} w={3.2} d={0.7} h={2.5} /><Face o={[0, 0.7, 0.14]} u={[3.2, 0, 0]} v={[0, 0, 2]} tone="a" grid={[8, 8]} />
    <Laid o={[0, 0.7, 0.14]} u={[3.2, 0, 0]} v={[0, 0, 2.5]} tone="k" ring={[[0.25, 0], [0.75, 0], [0.75, 0.5], [0.25, 0.5]]} /><Box o={[-0.1, 0, 2.14]} w={3.4} d={1} h={0.16} /></>,
  tub: <><Face o={[0, 0, 0]} u={[3.2, 0, 0]} v={[0, 0, 2.9]} tone="l" grid={[6, 9]} bond /><Face o={[0, 0, 0]} u={[0, 1.5, 0]} v={[0, 0, 2.9]} tone="m" grid={[3, 9]} bond />
    <Face o={[0, 0, 1.6]} u={[3.2, 0, 0]} v={[0, 0, 0.32]} tone="a" grid={[12, 1]} /><Face o={[0, 0, 1.6]} u={[0, 1.5, 0]} v={[0, 0, 0.32]} tone="a" grid={[6, 1]} />
    <Box o={[0, 0, 0]} w={3.2} d={1.5} h={0.85} /><Laid o={[0, 0, 0.85]} u={[3.2, 0, 0]} v={[0, 1.5, 0]} tone="b" ring={round(0.5, 0.5, 0.43, 0.84)} /></>,
  steps: <>{[0, 1, 2, 3].map(i => <g key={i}><Face o={[2.9, i * 0.62, 0]} u={[0, 0.62, 0]} v={[0, 0, (4 - i) * 0.5]} tone="d" />
    <Face o={[0, i * 0.62, (4 - i) * 0.5]} u={[2.9, 0, 0]} v={[0, 0.62, 0]} tone="l" /><Face o={[0, (i + 1) * 0.62, (3 - i) * 0.5]} u={[2.9, 0, 0]} v={[0, 0, 0.5]} tone="a" grid={[7, 1]} /></g>)}</>,
  patio: <><Face o={[0, 0, 0]} u={[3.4, 0, 0]} v={[0, 0, 1.9]} tone="l" grid={[1, 9]} /><Laid o={[0, 0, 0]} u={[3.4, 0, 0]} v={[0, 0, 1.9]} tone="d" ring={[[0.3, 0], [0.68, 0], [0.68, 0.8], [0.3, 0.8]]} />
    <Face o={[0, 0, 0]} u={[3.4, 0, 0]} v={[0, 2.6, 0]} tone="b" grid={[4, 6]} bond /><Face o={[3.4, 0, -0.18]} u={[0, 2.6, 0]} v={[0, 0, 0.18]} tone="d" /><Face o={[0, 2.6, -0.18]} u={[3.4, 0, 0]} v={[0, 0, 0.18]} tone="m" /></>,
  draw: ((ring: P3[]) => <><path className="tone-b" d={line(ring.map(at))} /><path className="pen-line" d={line(ring.map(at))} />{ring.map((p, i) => <circle key={i} className="pen-dot" cx={at(p)[0]} cy={at(p)[1]} r={0.12} />)}</>)(
    [[0, 0, 0], [3.4, 0, 0], [3.4, 1.5, 0], [2, 1.5, 0], [2, 3, 0], [0, 3, 0]]),
} satisfies Record<string, ReactNode>;
export type SpaceKind = keyof typeof ART;

/** How much of the drawing board each one takes: left, top, width, height. Same shape for all, so the cards line up. */
const BOX: Record<SpaceKind, string> = {
  shower: '-3.3 -3.15 6.8 5.44', backsplash: '-2.35 -3.3 7.2 5.76', room: '-3.2 -1.75 6.6 5.28', mural: '-2.05 -2.95 6.4 5.12',
  fireplace: '-3.0 -2.75 7 5.6', tub: '-2.6 -3.1 6.9 5.52', steps: '-3.0 -2.35 6.4 5.12', patio: '-2.95 -2.1 6.8 5.44', draw: '-3.2 -0.85 6.6 5.28',
};
export const SpaceArt = ({ kind }: { kind: SpaceKind }) => <svg className="art" viewBox={BOX[kind]} aria-hidden="true">{ART[kind]}</svg>;
