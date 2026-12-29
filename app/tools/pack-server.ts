// Makes the one file that goes to the rented server: `node tools/pack-server.ts` in app/. It holds the built app, the server and what they read; no jobs, no library,
// no people. hosting/setup.sh and hosting/update.sh put it in its place (docs/HOSTING.md).
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build, DIST, versionOf } from '../server/launch.ts';

const ROOT = fileURLToPath(new URL('../../', import.meta.url)), OUT = process.argv[2] ?? join(ROOT, 'server-package');
/** Everything the server reads while it runs. What people keep (jobs, copies, grades) is named nowhere here, and so cannot slip in. */
const PARTS = ['app/dist', 'app/server', 'app/src', 'app/samples', 'app/package.json', 'app/package-lock.json', 'docs/DESIGNING.md', 'inlay/designs', 'inlay/borders', 'inlay/engine', 'scan/pyproject.toml', 'scan/src', 'hosting'];

const version = versionOf(); await build(version, w => console.log(w));
const name = `ceramic-studio-${version}`, work = mkdtempSync(join(tmpdir(), 'ceramic-pack-')), top = join(work, name);
try {
  for (const part of PARTS) { const from = join(ROOT, part); if (!existsSync(from)) throw new Error(`${part} is missing.`); cpSync(from, join(top, part), { recursive: true, filter: f => !/[\\/](node_modules|__pycache__|[^\\/]+\.egg-info)([\\/]|$)/.test(f) }); }
  // The scripts run on Linux, which reads no Windows line endings.
  for (const f of ['setup.sh', 'update.sh', 'ceramic.service', 'Caddyfile']) { const at = join(top, 'hosting', f); writeFileSync(at, readFileSync(at, 'utf8').replace(/\r\n/g, '\n')); }
  writeFileSync(join(top, 'version.txt'), `${version}\n`); mkdirSync(OUT, { recursive: true });
  const file = join(OUT, `${name}.tar.gz`); execFileSync('tar', ['-czf', `${name}.tar.gz`, name], { cwd: work }); cpSync(join(work, `${name}.tar.gz`), file);
  const data = readFileSync(file); writeFileSync(`${file}.sha256`, `${createHash('sha256').update(data).digest('hex')}  ${name}.tar.gz\n`);
  console.log(`${file}, ${(data.length / 1e6).toFixed(1)} MB`);
} finally { rmSync(work, { recursive: true, force: true, maxRetries: 5 }); }
