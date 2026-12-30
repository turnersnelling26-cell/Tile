// The app with its own server and a jobs folder of its own, as Tile.cmd starts it.
import { after } from 'node:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
/** Built once by check.py for all test files. A file that runs by itself builds its own. */
const ready = process.env.TILE_TEST_DIST;
/** The built app, and an empty folder for jobs. Both go away after the tests of a file, but not the app that all share. */
export const dist = ready ?? join(root, 'node_modules', '.app-tests', `home-${process.pid}`);
export const jobs = await mkdtemp(join(tmpdir(), 'tile-jobs-'));
if (!ready) await build({ root, logLevel: 'error', build: { outDir: dist, emptyOutDir: true, reportCompressedSize: false } });
/** For what still uses the folders; it runs before they are removed. */
export const ending: (() => Promise<unknown> | undefined)[] = [];
after(async () => {
  for (const end of ending.reverse()) await end();
  for (const f of ready ? [jobs] : [dist, jobs]) await rm(f, { recursive: true, force: true, maxRetries: 5 });
});
