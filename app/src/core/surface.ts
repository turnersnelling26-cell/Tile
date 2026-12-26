import { isDrawing, type Job, type Surface } from './job.ts';
import { area, bounds, crossesItself, poly, rect, signedArea, subtract, union, type Point, type Poly } from './geometry.ts';

/** The area to be tiled: the outline without its openings. */
export const tileable = (s: Surface): Poly[] =>
  subtract(union([poly(s.outline)]), union(s.openings.map(o => poly(o.outline))));

/** The strips left open for movement joints, from edge to edge and a little past it. */
export const movementArea = (s: Surface): Poly[] => {
  if (!s.movementJoints.length) return [];
  const b = bounds([s.outline]);
  return union(s.movementJoints.map(({ runs, at, width: w }) => poly(runs === 'across' ? rect(b.x0 - 1, at - w / 2, b.x1 - b.x0 + 2, w) : rect(at - w / 2, b.y0 - 1, w, b.y1 - b.y0 + 2))));
};

export type Vec3 = [number, number, number];
/** Turns a point on the surface (mm, y up the surface) into room coordinates (mm, z up). `out` moves it off the face. */
export function toRoom(s: Surface, [u, v]: Point, out = 0): Vec3 {
  const { x, y, z, turnDeg, tiltDeg } = s.place, rad = Math.PI / 180;
  const c = Math.cos(turnDeg * rad), n = Math.sin(turnDeg * rad), ct = Math.cos(tiltDeg * rad), st = Math.sin(tiltDeg * rad);
  // Across the surface: (c, n, 0). Up the surface: (-n ct, c ct, st). Out of its face: the cross product of the two.
  return [x + u * c - v * n * ct + out * n * st, y + u * n + v * c * ct - out * c * st, z + v * st + out * ct];
}

/** An outline that crosses itself has no clear inside, so nothing on this surface can be laid out. */
export const crossed = (job: Job, s: Surface): boolean =>
  [s, ...s.openings].some(o => crossesItself(o.outline)) || job.layers.some(l => l.surface === s.id && !isDrawing(l) && l.region !== null && crossesItself(l.region));

/** Things that stop a surface from being laid out properly, in words for the user. */
export function surfaceProblems(s: Surface): string[] {
  const problems: string[] = [];
  if (crossesItself(s.outline)) problems.push('The outline crosses itself.');
  const whole = [poly(s.outline)];
  for (const o of s.openings) {
    if (crossesItself(o.outline)) { problems.push(`${o.name}: the outline crosses itself.`); continue; }
    if (o.ready) { const b = bounds([o.outline]); if (Math.abs(b.x1 - b.x0 - o.ready.size[0]) > 1 || Math.abs(b.y1 - b.y0 - o.ready.size[1]) > 1) problems.push(`${o.name} is not drawn in the size of its ready-made niche. Pick the niche again.`); }
    const outside = area(subtract([poly(o.outline)], whole));
    if (outside >= area([poly(o.outline)]) - 1) problems.push(`${o.name} is not on the surface.`);
    else if (outside > 1) problems.push(`${o.name} runs past the edge of the surface.`);
  }
  const total = s.openings.reduce((sum, o) => sum + area([poly(o.outline)]), 0);
  if (total - area(union(s.openings.map(o => poly(o.outline)))) > 1) problems.push('Two openings overlap.');
  if (Math.abs(signedArea(s.outline)) < 1) problems.push('The surface has no area.');
  return problems;
}

/** How far a four-sided surface is out of square: the difference between its diagonals (mm). Null for other shapes. */
export function outOfSquare(s: Surface): number | null {
  if (s.outline.length !== 4) return null;
  const [a, b, c, d] = s.outline;
  return Math.abs(Math.hypot(a[0] - c[0], a[1] - c[1]) - Math.hypot(b[0] - d[0], b[1] - d[1]));
}

/** mm: what faces down and is narrower is the top of a niche or window, not a ceiling. Our own choice, 16 in. */
const CEILING = 406.4;
/** A surface over the head, such as the ceiling of a shower: it faces down, at most 45° out of level. */
export const isCeiling = (s: Surface): boolean => {
  if (s.type === 'floor' || s.type === 'countertop' || s.ready || s.outline.length < 4 || Math.abs(s.place.tiltDeg) < 135 - 0.01) return false;
  const b = bounds([s.outline]); return Math.min(b.x1 - b.x0, b.y1 - b.y0) >= CEILING - 0.1;
};

export const findSurface = (job: Job, id: string): Surface => job.surfaces.find(s => s.id === id)!;
