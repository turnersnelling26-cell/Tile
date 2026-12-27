// How much text the tool list puts before an AI, and what in it is said over and over: node tools/tool-size.ts
import { z } from 'zod';
import type { Client } from '../server/client.ts';
import type { Eyes } from '../server/eyes.ts';
import { makeTools } from '../server/tools.ts';

const rows = makeTools({ client: {} as Client, eyes: {} as Eyes, open: () => {} }).map(t => { const j = JSON.stringify(z.toJSONSchema(t.input, { io: 'input' })); return { n: t.name, schema: j.length, about: t.about.length, j }; }), sum = (f: (r: typeof rows[number]) => number) => rows.reduce((n, r) => n + f(r), 0);
console.log(`${rows.length} tools: ${sum(r => r.about)} characters of description, ${sum(r => r.schema)} of arguments`);
for (const r of rows.sort((a, b) => b.schema + b.about - a.schema - a.about).slice(0, 15)) console.log(`  ${r.n}: ${r.about} + ${r.schema}`);
const seen = new Map<string, number>(); for (const r of rows) for (const m of r.j.matchAll(/"description":"((?:[^"\\]|\\.)*)"/g)) seen.set(m[1], (seen.get(m[1]) ?? 0) + 1);
console.log('Said more than three times:'); for (const [k, n] of [...seen].filter(x => x[1] > 3).sort((a, b) => b[1] * b[0].length - a[1] * a[0].length).slice(0, 8)) console.log(`  ${n} x ${k.length}: ${k.slice(0, 120)}`);
