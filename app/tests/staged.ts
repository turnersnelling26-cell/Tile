// Where a thing stands, seen from above, in the directions of a room that is turned by `turnDeg`.
import { bounds, type Box, type Point } from '../src/core/geometry.ts';
import type { Thing } from '../src/core/job.ts';
import { toRoom } from '../src/core/surface.ts';
import { backOf } from '../src/core/things.ts';
import { intoRoom } from '../src/view/shell.ts';

export function boundsOf(t: { at: { x: number; y: number; z: number }; turnDeg: number; size: readonly number[] }, turnDeg: number): Box {
  const back = backOf({ at: { x: t.at.x, y: t.at.y, z: t.at.z }, turnDeg: t.turnDeg, size: t.size as Thing['size'] }), { to } = intoRoom(turnDeg);
  return bounds([[0, t.size[0]].flatMap(x => [0, t.size[1]].map((d): Point => to(toRoom(back, [x, 0], d))))]);
}
