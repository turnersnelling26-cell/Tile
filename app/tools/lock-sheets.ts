// Draws the stone sheets that lock together (core/lockDraw.ts, as asked in core/lockLooks.ts) and keeps them in core/lockSheets.ts. Run it after changing either.
// node tools/lock-sheets.ts
import { writeFile } from 'node:fs/promises';
import { DROP, drawSheet } from '../src/core/lockDraw.ts';
import { LOCK_LOOKS } from '../src/core/lockLooks.ts';

const r3 = (n: number) => Math.round(n * 1000) / 1000, lines: string[] = [];
for (const [id, look] of Object.entries(LOCK_LOOKS)) {
  const made = drawSheet(look); if (!made) throw new Error(`${id}: number ${look.seed} cannot be cut. Take another.`);
  lines.push(`${JSON.stringify(id)}: {"side": ${look.side}, "drop": ${DROP}, "pieces": [\n${made.pieces.map(q => JSON.stringify([q.s, q.p.flat().map(r3)])).join(',\n')}\n]}`);
}
await writeFile(new URL('../src/core/lockSheets.ts', import.meta.url), `// Made by tools/lock-sheets.ts: the pieces of each sheet by stone, with x and y of every corner in turn. Do not edit by hand.\nexport const LOCK_SHEETS: Record<string, { side: number; drop: number; pieces: [string, number[]][] }> = {\n${lines.join(',\n')},\n};\n`);
