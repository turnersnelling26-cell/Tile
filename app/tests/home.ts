// The app with its own server and a jobs folder of its own, as Tile.cmd starts it.
import { after } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
/** The built app, and an empty folder for jobs. Both go away after the tests of a file. */
export const dist = join(root, 'node_modules', '.app-tests', `home-${process.pid}`);
export const jobs = await mkdtemp(join(tmpdir(), 'tile-jobs-'));
await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true, reportCompressedSize: false } });
/** For what still uses the folders; it runs before they are removed. */
export const ending: (() => Promise<unknown> | undefined)[] = [];
after(async () => {
  for (const end of ending.reverse()) await end();
  for (const f of [dist, jobs]) await rm(f, { recursive: true, force: true, maxRetries: 5 });
});
