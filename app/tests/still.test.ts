// Realistic pictures against the drawing, on this PC's graphics card.
import test from 'node:test';
import { canRender, job, keep, matchesDrawing, open3d, still } from './room.ts';

test('a realistic picture matches the drawing', async t => {
  const j = job(), page = await open3d(j);
  if (!await canRender(page)) return t.skip('this PC has no WebGPU');
  for (const v of j.views) {
    const png = await still(page, v.name, 1200, 900);
    keep(`still-${v.id}`, png);
    await matchesDrawing(page, j, v, png, 1200, 900, 'picture');
  }
});
