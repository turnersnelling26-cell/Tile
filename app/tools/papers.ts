// Makes the PDFs of a job without the app, and contact sheets of their pages to look at: node tools/papers.ts <job.json> <folder> [part of a name] [en|es|both]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { catalog } from '../server/catalog.ts';
import { papersOf } from '../server/papers.ts';
import { Press } from '../server/press.ts';
import { readPlan } from '../server/readers/plan.ts';
import { readJob } from '../src/core/job.ts';
import type { Speech } from '../src/install/spanish.ts';

const [file, to, only = '', speech = 'en'] = process.argv.slice(2), press = new Press(), WIDE = 800, ACROSS = 2, EACH = 4;
mkdirSync(to, { recursive: true });
for (const p of await papersOf(readJob(readFileSync(file, 'utf8')), 'December 25, 2026', { catalog: catalog(), speech: speech as Speech })) if (p.html && p.name.includes(only)) {
  const from = Date.now(), pdf = await press.print(p.html), took = Date.now() - from, first = await readPlan('a.pdf', pdf), count = first.sheet.pages, sizes = new Set<string>();
  writeFileSync(join(to, `${p.name}.pdf`), pdf);
  for (let i = 0; i < count; i += EACH) {
    const seen = await Promise.all(Array.from({ length: Math.min(EACH, count - i) }, async (_, j) => { const { sheet, png } = await readPlan('a.pdf', pdf, i + j + 1); sizes.add(`${+(sheet.width / 72).toFixed(1)} x ${+(sheet.height / 72).toFixed(1)} in`); return loadImage(png); }));
    const high = Math.max(...seen.map(s => Math.round(s.height * WIDE / s.width))), canvas = createCanvas(WIDE * ACROSS + 10, (high + 10) * Math.ceil(seen.length / ACROSS)), c = canvas.getContext('2d');
    c.fillStyle = '#456'; c.fillRect(0, 0, canvas.width, canvas.height);
    seen.forEach((s, j) => c.drawImage(s, (j % ACROSS) * (WIDE + 10), Math.floor(j / ACROSS) * (high + 10), WIDE, Math.round(s.height * WIDE / s.width)));
    writeFileSync(join(to, `${p.name}-${String(i + 1).padStart(2, '0')}.png`), await canvas.encode('png'));
  }
  console.log(`${p.name}: ${count} pages, ${Math.round(pdf.length / 1024)} KB, ${took} ms; ${[...sizes].join(' and ')}`);
}
await press.close();
