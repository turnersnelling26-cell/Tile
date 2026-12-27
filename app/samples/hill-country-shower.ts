// The headline job: "build a Texas Hill Country themed shower with a beautiful patterned floor, pick the hardware and fixtures and the tile", made only by calling the MCP tools
// in steps/hill-country-shower.json, as an LLM does. Written again with: node samples/hill-country-shower.ts [another file in steps, such as marble-bathroom]
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { readJob, type Job } from '../src/core/job.ts';

/** The samples that are made by the tools alone. */
export const BY_TOOLS = ['hill-country-shower', 'marble-bathroom', 'rose-wall-bath', 'restaurant-bar', 'corner-shower', 'painted-kitchen', 'white-star-tub', 'emerald-shower'] as const;
/** Rooms composed of real tile, shown first on the start page. */
export const ROOMS = ['deep-water-shower', 'green-kitchen', 'curtain-powder-room', 'cube-kitchen', 'tree-ring-tub', 'herringbone-shower', 'golden-string-bar', 'star-entry', 'green-to-white-shower'] as const;
const stepsOf = (name: string) => JSON.parse(readFileSync(new URL(`./steps/${name}.json`, import.meta.url), 'utf8')) as [string, Record<string, unknown>][];
/** Carries out the steps that change the job, and gives the job without the dates of its changes. `read` gives the saved file of a job. */
export async function headline(call: (name: string, args: Record<string, unknown>) => Promise<string>, read: (id: string) => Promise<string> | string, sample: string = BY_TOOLS[0]): Promise<Job> {
  let id = '';
  for (const [name, args] of stepsOf(sample)) {
    if (name === 'look' || name === 'save_package') continue;
    const text = await call(name, name === 'create_job' ? args : { job: id, ...args });
    if (name === 'create_job') id = /\(id ([a-z0-9-]+)\)/.exec(text)![1];
  }
  return { ...readJob(await read(id)), history: [] };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const name = process.argv[2] ?? BY_TOOLS[0], { writeJob } = await import('../src/core/job.ts'), jobs = mkdtempSync(join(tmpdir(), 'tile-sample-')), env = { ...process.env, TILE_JOBS: jobs, TILE_PORT: '8397' } as Record<string, string>, file = (f: string) => fileURLToPath(new URL(f, import.meta.url));
  const client = new Client({ name: 'sample', version: '1' });
  try {
    await client.connect(new StdioClientTransport({ command: process.execPath, args: [file('../server/mcp.ts')], env, stderr: 'inherit' }));
    const job = await headline(async (name, args) => { const a = await client.callTool({ name, arguments: args }, { timeout: 600000 }), text = (a.content as { text?: string }[]).map(c => c.text ?? '').join(''); if (a.isError) throw new Error(`${name}: ${text}`); return text; }, id => readFileSync(join(jobs, id, 'job.json'), 'utf8'), name);
    writeFileSync(file(`./${name}.json`), writeJob(job));
  } finally { await client.close(); spawnSync(process.execPath, [file('../server/launch.ts'), '--stop'], { env, stdio: 'inherit' }); rmSync(jobs, { recursive: true, force: true, maxRetries: 5 }); }
}
