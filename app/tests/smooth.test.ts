// Pictures with the grain smoothed away: cleaner than those with many more light paths, with every joint still where the drawing has it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { Page } from 'playwright-core';
import type { Point } from '../src/core/geometry.ts';
import { brightness, samplePoints } from './pixels.ts';
import { canRender, job, keep, matchesDrawing, open3d, still } from './room.ts';

test('a smoothed picture has less grain than a good one, and its joints match the drawing', async t => {
  const j = job(), page = await open3d(j), [w, h] = [1200, 900];
  if (!await canRender(page)) return t.skip('this PC has no WebGPU');
  const outside: string[] = [];
  page.on('request', r => { if (!/^(http:\/\/127\.0\.0\.1|blob:|data:)/.test(r.url())) outside.push(r.url()); });
  /** How much the middle of a tile differs from the pixels beside it, where the drawing is one flat color. */
  const grain = async (p: Page, png: Buffer) => {
    const at = samplePoints(j, 'window-field', j.views.find(v => v.id === 'field')!, w, h, [0, 0], true).map(([, tile]) => tile), beside = at.flatMap(([x, y]): Point[] => [[x, y], [x + 1, y], [x, y + 1]]), b = await brightness(p, png, beside);
    return at.reduce((n, _, i) => n + Math.abs(b[3 * i] - b[3 * i + 1]) + Math.abs(b[3 * i] - b[3 * i + 2]), 0) / at.length / 2;
  };
  const field = await still(page, 'Field', w, h, 'Clean, fast'), good = await grain(page, await still(page, 'Field', w, h, 'Good, not smoothed')), clean = await grain(page, field);
  keep('smooth-field', field); t.diagnostic(`grain ${clean.toFixed(2)}, unsmoothed ${good.toFixed(2)}`);
  assert.ok(good > 0.3, 'there is grain to take out'); assert.ok(clean < good / 2, `${clean} is not much less than ${good}`);
  for (const v of j.views) await matchesDrawing(page, j, v, v.id === 'field' ? field : await still(page, v.name, w, h, 'Clean, fast'), w, h, 'smoothed picture');
  assert.deepEqual(outside, [], 'nothing is loaded from the internet');
});

test('the weights are the published ones, with their license beside them', () => {
  const file = (name: string) => readFileSync(new URL(`../public/oidn/${name}`, import.meta.url));
  // The checksum RenderKit/oidn-weights gives for rt_hdr_alb_nrm.tza.
  assert.equal(createHash('sha256').update(file('rt_hdr_alb_nrm.tza')).digest('hex'), 'e586ef2ff48d7fbb7611986405220ed8fc5c13ca79bfc40be4dc742fbf959e1a');
  assert.match(file('LICENSE.txt').toString(), /Apache License\s+Version 2\.0/);
});
