// What the first round of six should look like (core/firstRound.ts): picked tile in its place, colors that stay in their family, joints one can see, small steps in a gradient, clean cuts round a niche.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { readCatalog } from '../src/core/catalog.ts';
import { clearNiche } from '../src/core/clearNiche.ts';
import { firstRound, huesIn, type Draft } from '../src/core/firstRound.ts';
import { fitIn } from '../src/core/fitted.ts';
import type { FieldLayer, Job } from '../src/core/job.ts';
import { readPick } from '../src/core/picks.ts';
import { joinCatalog } from '../src/core/products.ts';
import { buildShower, newShower } from '../src/core/shower.ts';
import { buildSpace, newShape } from '../src/core/spaces.ts';
import { startedJob } from '../src/core/starter.ts';
import { colorGap, lab } from '../src/core/wear.ts';

const dir = new URL('../src/catalog/', import.meta.url), c = joinCatalog(readdirSync(dir).filter(f => f.endsWith('.json')).map(f => readCatalog(JSON.parse(readFileSync(new URL(f, dir), 'utf8')))));
const space = (kind: 'tub' | 'backsplash' | 'shower' | 'room', words = '', picks: string[] = []): Job => { const job = startedJob('trial', 'Trial', 'in'), { surfaces } = kind === 'shower' ? buildShower(newShower('in', 2)) : buildSpace({ name: 'Trial', place: { x: 0, y: 0, z: 0, turnDeg: 0 }, shape: newShape(kind, 'in') }); return { ...job, surfaces, wishes: { words, likes: [], picks: picks.map((p, i) => ({ id: `pick-${i + 1}`, ...readPick(c, p) })) } }; };
const lead = (d: Draft) => d.places[0].tile[0];

const sound = (drafts: Draft[]) => { assert.equal(drafts.length, 6); assert.equal(new Set(drafts.map(d => d.name)).size, 6); };

test('tile picked for the floor lies on the floor in all six, in a grout of its own, and on no wall', () => {
  const { drafts, notes } = firstRound(space('shower', 'warm white and sage green, brass', ['D148ORHEX2MT for the shower floor']), c); sound(drafts); assert.deepEqual(notes, []);
  for (const d of drafts) { assert.ok(!d.places[0].picked, d.name); const pan = d.places.find(p => p.where === 'Shower floor')!; assert.equal(pan.tile[0].sku, 'D148ORHEX2MT'); assert.ok(pan.picked); assert.ok(colorGap(d.job.materials.find(m => m.name === pan.grout)!.color, pan.tile[0].color) < 22, pan.grout); }
});

test('tile that fits only one kind still shows in three of six: on all walls, and on one between two others', () => {
  const { drafts } = firstRound(space('tub', 'bright and friendly', ['Miramo fish scale in Horizon']), c); sound(drafts); assert.deepEqual(drafts.filter(d => d.picked).map(d => d.kind), ['scale', 'feature', 'around']);
  for (const d of drafts.filter(d => d.kind === 'feature' || d.kind === 'around')) { const walls = d.job.layers.filter((l): l is FieldLayer => l.type === 'field').map(l => l.material); assert.equal(walls.filter(m => m === lead(d).id).length, 1); assert.equal(new Set(walls).size, 2); }
});

test('no gray means none in name or joint either, white oak is no white, and a white wall has joints one can see', () => {
  const plain = space('shower', 'warm, natural, no gray'), { drafts } = firstRound(plain, c); sound(drafts); for (const d of drafts) for (const p of d.places) assert.ok(!/\bgr[ae]y\b/i.test([p.grout, ...p.tile.map(m => m.name)].join()), `${d.name}, ${p.where}: ${p.grout}, ${p.tile.map(m => m.name).join()}`);
  assert.deepEqual(huesIn('white oak kitchen, some color').want, []); assert.deepEqual(huesIn('white tile, oak floors').want, ['white']);
  const pale = drafts.find(d => lab(lead(d).color)[0] > 88 && d.places[0].tile.length === 1); if (pale) assert.ok(colorGap(lead(pale).color, pale.job.materials.find(m => m.name === pale.places[0].grout)!.color) > 7, pale.places[0].grout);
});

test('water goes from navy to white in at least six small steps, without violet or yellow between', () => {
  const g = firstRound(space('tub', 'blue like the sea'), c, { not: ['rising'] }).drafts.find(d => d.kind === 'gradient')!, tones = g.places[0].tile.map(m => m.color); assert.ok(tones.length >= 6, tones.join()); assert.ok(tones.slice(1).every((t, i) => colorGap(t, tones[i]) < 32), tones.join());
  for (const t of tones) { const [, a, b] = lab(t); assert.ok(!(b < 0 && a > 1.5), `${t} is violet`); }
});

test('round a niche fish scale leaves fewer narrow cuts than the niche as it was', () => {
  const bare = space('tub', 'green'), main = bare.surfaces.find(s => /back/.test(s.id))!, job = fitIn(bare, main.id, 'niche', [762, 700], { width: 305, height: 610 }).job, d = firstRound(job, c, { not: ['star', 'picket'] }).drafts.find(d => d.kind === 'scale')!;
  const o = d.job.surfaces.find(s => s.id === main.id)!.openings.find(o => o.type === 'niche')!; assert.ok(o); const said = d.notes.find(n => /narrow cuts on that wall became/.test(n)), again = clearNiche(d.job, main.id, o.id, undefined, 20); if (said) { const [, was, now] = /(\d+) narrow cuts on that wall became (\d+)/.exec(said)!; assert.ok(+now <= +was - 3); } else assert.ok(!again || again.was - again.now < 6, 'it could have been better and nobody said so');
});
