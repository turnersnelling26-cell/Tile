// Calls the app's MCP tools from a terminal, the way an LLM's program does. For trying the tools, and for headline runs in a session without MCP.
//   node tools/mcp-try.ts                       lists the tools
//   node tools/mcp-try.ts --tool compose          one tool with every nested argument, as a real client gets it (its input schema)
//   node tools/mcp-try.ts steps.json [folder]   runs [["tool", {arguments}], ...] in order; pictures go into the folder
// A step without "job" gets the job made or named last, and "@1" stands for the first material a set_material added, "@2" for the second. TILE_JOBS and TILE_PORT keep a trial away from the real jobs; without TILE_JOBS steps run only with --real.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const asked = process.argv.indexOf('--tool'), only = asked > 0 ? process.argv[asked + 1] : '', [file, folder = '.'] = only ? [] : process.argv.slice(2).filter(x => x !== '--real'), client = new Client({ name: 'mcp-try', version: '1' });
if (file && !process.env.TILE_JOBS && !process.argv.includes('--real')) { console.error('This would write into the real jobs. Set TILE_JOBS (and TILE_PORT) in the same command, or add --real.'); process.exit(2); }
/** On a busy PC even the first answer can take minutes, and the usual minute of the library is not enough. */
const PATIENT = { timeout: 600000 };
await client.connect(new StdioClientTransport({ command: process.execPath, args: [fileURLToPath(new URL('../server/mcp.ts', import.meta.url))], env: { ...process.env } as Record<string, string>, stderr: 'inherit' }), PATIENT);
if (only) { const t = (await client.listTools(undefined, PATIENT)).tools.find(x => x.name === only); console.log(t ? `${t.name}: ${t.description}\n${JSON.stringify(t.inputSchema, null, 1)}` : `No tool ${only}.`); }
else if (!file) for (const t of (await client.listTools(undefined, PATIENT)).tools) console.log(`${t.name}: ${t.description}\n${Object.entries((t.inputSchema.properties ?? {}) as Record<string, { description?: string }>).map(([k, v]) => `    ${k}${(t.inputSchema.required as string[] | undefined)?.includes(k) ? ' (needed)' : ''}${v.description ? `: ${v.description}` : ''}`).join('\n')}\n`);
else {
  let job = '';
  const made: string[] = [], filled = (v: unknown) => JSON.parse(JSON.stringify(v).replace(/"@(\d+)"/g, (_, n) => JSON.stringify(made[n - 1]))) as Record<string, unknown>;
  mkdirSync(folder, { recursive: true });
  for (const [i, [name, args]] of (JSON.parse(readFileSync(file, 'utf8')) as [string, Record<string, unknown>][]).entries()) {
    if (typeof args.job === 'string') job = args.job;
    const start = Date.now(), answer = await client.callTool({ name, arguments: ['create_job', 'start_session', 'list_jobs', 'find_products', 'my_library', 'design_guide'].includes(name) ? args : { job, ...filled(args) } }, PATIENT), content = answer.content as { type: string; text?: string; data?: string }[];
    const text = content.map(c => c.text ?? '').join('\n').trim(), picture = content.find(c => c.type === 'image')?.data;
    if (name === 'create_job' || name === 'start_session') job = /\(id ([a-z0-9-]+)\)/.exec(text)?.[1] ?? job;
    if (name === 'set_material' && !args.id) made.push(/^Added\.\n(\S+)/.exec(text)?.[1] ?? '');
    console.log(`\n### ${i} ${name}${answer.isError ? ' FAILED' : ''}, ${((Date.now() - start) / 1000).toFixed(1)} s\n${text}`);
    if (picture) { const to = join(folder, `${String(i).padStart(2, '0')}.jpg`); writeFileSync(to, Buffer.from(picture, 'base64')); console.log(`Picture: ${to}, ${Math.round(picture.length / 1024)} KB as sent`); }
  }
}
await client.close();
