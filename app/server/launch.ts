// Starts Tile and opens it: `Tile.cmd` runs this. When it is running already, it only opens it. When the app's own code has changed since, the
// running one is replaced first; jobs are saved as they are changed, so nothing is lost by that.
//   node server/launch.ts            start if needed, and open the app
//   node server/launch.ts --quiet    start if needed, open nothing
//   node server/launch.ts --here     run in this terminal until Ctrl+C
//   node server/launch.ts --stop     stop the one that is running
//   node server/launch.ts --sign-in-off   for an owner who forgot the password: everybody at this PC may open Tile again, until sign-in is turned on anew
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, existsSync, mkdirSync, openSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client, hello } from './client.ts';
import { keyOf } from './people.ts';
import { HOST, startServer } from './server.ts';

const APP = fileURLToPath(new URL('..', import.meta.url)), ROOT = join(APP, '..');
export const PORT = Number(process.env.TILE_PORT ?? 8317), JOBS = process.env.TILE_JOBS ?? join(ROOT, 'jobs');
/** Tests build the app into a folder of their own and say so here; it is then taken as it is. */
const GIVEN = process.env.TILE_DIST, DIST = GIVEN ?? join(APP, 'dist'), STAMP = join(DIST, 'version.txt');
/** Only the owner's own app asks the makers' sites by itself, not one that is tried out on another folder of jobs. */
const RENEW = !GIVEN && !process.env.TILE_JOBS;
/** The same for copies beside the jobs: a trial leaves none behind. */
const BESIDE = RENEW ? join(ROOT, 'jobs-copies') : undefined;
/** With no window open and nothing asked for this long, the app stops by itself. */
const IDLE = 60 * 60 * 1000;

/** Changes when any file the app is made from does. */
export function versionOf(): string {
  if (GIVEN) return 'given';
  const hash = createHash('sha256');
  const add = (at: string) => {
    const s = statSync(at);
    if (s.isDirectory()) { for (const f of readdirSync(at).sort()) add(join(at, f)); return; }
    hash.update(`${relative(ROOT, at)} ${s.size} ${Math.round(s.mtimeMs)}\n`);
  };
  for (const part of ['src', 'server', 'samples', 'public', 'index.html', 'package-lock.json', 'vite.config.ts']) add(join(APP, part));
  for (const part of ['designs', 'borders']) if (existsSync(join(ROOT, 'inlay', part))) add(join(ROOT, 'inlay', part));
  return hash.digest('hex').slice(0, 16);
}

async function build(version: string, say: (words: string) => void): Promise<void> {
  if (GIVEN || existsSync(STAMP) && readFileSync(STAMP, 'utf8') === version) return;
  say('Preparing the app. This takes a moment after a change.');
  const { build } = await import('vite');
  await build({ root: APP, logLevel: 'error' });
  writeFileSync(STAMP, version);
}

/** Makes sure the app is running, and returns its address. One that is running is only replaced by a newer one when `newest` is set. */
export async function ensure(say: (words: string) => void = () => {}, newest = false): Promise<string> {
  const url = `http://${HOST}:${PORT}/`, now = await hello(PORT);
  if (now && !newest) return url;
  const version = versionOf();
  if (now?.version === version) return url;
  try { await build(version, say); }
  catch (e) {
    // Half-finished changes to the app's code must not keep anybody from their jobs.
    if (!existsSync(join(DIST, 'index.html'))) throw e;
    say('The newest version could not be prepared, so the last one that worked is opened.');
    if (now) return url;
  }
  if (now) {
    say('Changing over to the newer version.');
    await new Client(url, 'launcher', null, () => keyOf(JOBS)).stop();
    for (let i = 0; await hello(PORT).catch(() => null); i++) { /* it may take a last copy of the jobs along */ if (i > 150) throw new Error('The older Ceramic Studio did not stop. Restart the PC, or end “node” in the Task Manager.'); await wait(100); }
  }
  mkdirSync(JOBS, { recursive: true });
  const log = openSync(join(JOBS, 'server.log'), 'w');
  // On its own, without a window: it goes on when this one closes.
  const child = spawn(process.execPath, [fileURLToPath(import.meta.url), '--serve'], { detached: true, windowsHide: true, stdio: ['ignore', log, log], cwd: APP, env: { ...process.env, TILE_VERSION: version } });
  closeSync(log);
  let ended = false;
  child.on('exit', () => { ended = true; }); child.unref();
  for (let i = 0; i < 150; i++) {
    // On a busy PC the first answer can take longer than `hello` waits. Another program on this port ends the one just started, and is named below.
    if ((await hello(PORT).catch(() => null))?.version === version) return url;
    if (ended) break; // unless another start was a little quicker
    await wait(100);
  }
  if (await hello(PORT)) return url;
  throw new Error(`Ceramic Studio could not start. ${readFileSync(join(JOBS, 'server.log'), 'utf8').trim().split('\n').slice(0, 4).join(' ')}`);
}
const wait = (ms: number) => new Promise(done => setTimeout(done, ms));

/** Opens an address in the browser the user has chosen in Windows. */
export function openBrowser(url: string): void {
  const [program, args] = process.platform === 'win32' ? ['rundll32', ['url.dll,FileProtocolHandler', url]] : [process.platform === 'darwin' ? 'open' : 'xdg-open', [url]];
  spawn(program as string, args as string[], { detached: true, stdio: 'ignore' }).unref();
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === resolve(process.argv[1]).toLowerCase()) {
  const has = (flag: string) => process.argv.includes(flag);
  try {
    const strange = process.argv.slice(2).find(x => !['--serve', '--stop', '--here', '--quiet', '--sign-in-off'].includes(x));
    // A word it does not know starts nothing: `--help` once opened the app over the owner's jobs.
    if (strange) console.log(`${strange === '--help' || strange === '-h' ? '' : `“${strange}” is not known here.\n`}node server/launch.ts            start if needed, and open the app\n  --quiet    start if needed, open nothing\n  --here     run in this terminal until Ctrl+C\n  --stop     stop the one that is running\n  --sign-in-off   forgot the owner’s password: Ceramic Studio opens without one until sign-in is turned on again\nTILE_PORT and TILE_JOBS choose another port and folder.`);
    else if (has('--serve')) await startServer({ port: PORT, jobs: JOBS, dist: DIST, version: process.env.TILE_VERSION ?? versionOf(), idle: IDLE, renew: RENEW, beside: BESIDE, onStop: () => process.exit(0) });
    else if (has('--stop')) { if (await hello(PORT)) { await new Client(`http://${HOST}:${PORT}/`, 'launcher', null, () => keyOf(JOBS)).stop(); console.log('Ceramic Studio is stopped.'); } else console.log('Ceramic Studio is not running.'); }
    else if (has('--sign-in-off')) { const url = await ensure(console.log); await new Client(url, 'launcher', null, () => keyOf(JOBS)).signInOff(); console.log('Sign-in is off. Open Ceramic Studio and turn it on again with a new password; the other people are kept.'); if (!has('--quiet')) openBrowser(url); }
    else if (has('--here')) {
      if (await hello(PORT)) throw new Error('Ceramic Studio is running already. Stop it first with: node server/launch.ts --stop');
      await build(versionOf(), console.log);
      const { url } = await startServer({ port: PORT, jobs: JOBS, dist: DIST, version: versionOf(), renew: RENEW, beside: BESIDE, onStop: () => process.exit(0) });
      console.log(`Ceramic Studio is running at ${url}. Jobs are in ${JOBS}. Press Ctrl+C to stop.`);
      openBrowser(url);
    } else { const url = await ensure(console.log, true); if (!has('--quiet')) openBrowser(url); console.log(`Ceramic Studio is open at ${url}`); }
  } catch (e) { console.error(`\n${(e as Error).message}\n`); process.exitCode = 1; }
}
