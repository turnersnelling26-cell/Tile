// The tools for assistants that come in over the web. The server (server.ts) starts this beside itself, has looked who is there, and passes each question on with
// the key of the machine and the person it is for. Nothing else is answered: it listens on 127.0.0.1 and wants that key.
import { createServer } from 'node:http';
import { createMcpHandler } from '@modelcontextprotocol/server';
import { useJobs } from './catalog.ts';
import { calling, Client } from './client.ts';
import { Eyes } from './eyes.ts';
import { serverOf } from './mcpServer.ts';
import { keyOf } from './people.ts';
import { sayWhy } from './steps.ts';
import { makeTools, ToolError, type Tool } from './tools.ts';

const { TILE_JOBS: JOBS, TILE_SITE: SITE, TILE_AT: AT } = process.env as Record<string, string>;
const MORE = `
- This Ceramic Studio is shared by a company at ${SITE}. You work in the name of the person who connected you, on the same jobs as their colleagues: change only the job you were asked about. There are no files of theirs here: a tool that wants a “file” cannot be used. Price lists, floor plans, pictures and videos come in through the app itself, and a scan is then there by its id. What you save is given as an address: pass it on, the user opens it there. Realistic pictures are made in the app, on the user's own computer; look with the quick 3D view.`;

useJobs(JOBS);
const key = () => keyOf(JOBS), eyes = new Eyes(AT, key), say = (words: string) => console.error(words);
/** Whether anything in what a tool was given names a file: it would be one of this machine, and nobody from outside reads those. */
export const namesFile = (a: unknown): boolean => Array.isArray(a) ? a.some(namesFile) : a !== null && typeof a === 'object' && Object.entries(a).some(([k, v]) => k === 'file' && v !== undefined && v !== null || namesFile(v));

type Desk = { client: Client; tools: Tool[]; telling: Promise<unknown>; calls: number };
/** One for each assistant that is connected, with the name its changes go by. */
const desks = new Map<string, Desk>();
const desk = (person: string, assistant: string): Desk => {
  const id = `${person}:${assistant}`; let d = desks.get(id); if (d) { desks.delete(id); desks.set(id, d); return d; }
  if (desks.size >= 200) desks.delete(desks.keys().next().value!);
  const client = new Client(AT, `mcp:${assistant}`, null, key, person);
  d = { client, tools: [...makeTools({ client, eyes, open: hash => `Nobody has the app open. Give the user this address: ${SITE}/${hash}` }), sayWhy(client)], telling: Promise.resolve(), calls: 0 };
  desks.set(id, d); return d;
};

const handler = createMcpHandler(({ authInfo }) => {
  const { person, assistant } = authInfo!.extra as { person: string; assistant: string }, d = desk(person, assistant);
  const doing = (tool: string, job: unknown) => { d.telling = d.telling.then(() => d.client.doing(tool, typeof job === 'string' && /^[\w-]+$/.test(job) ? job : '')).catch(() => {}); };
  return serverOf(d.tools, async (t, args) => {
    if (namesFile(args)) throw new ToolError(`No file can be read from here. Ask the user to bring it in through the app at ${SITE}: a price list or a floor plan on the start page, a video under Scan a room, a picture in the job.`);
    const job = (args as { job?: unknown } | undefined)?.job; if (t.name !== 'say_why') doing(t.name, job);
    return calling.run(`${t.name}:${++d.calls}-${assistant}`, () => t.run(args)).finally(() => { if (t.name !== 'say_why') doing('done', job); });
  }, say, MORE);
}, { responseMode: 'sse' });

const server = createServer((req, res) => void (async () => {
  const own = key(), person = String(req.headers['x-tile-for'] ?? ''), assistant = String(req.headers['x-tile-assistant'] ?? '');
  if (!own || req.headers['x-tile-key'] !== own || !person || !/^[\w-]{1,40}$/.test(assistant)) { res.writeHead(403).end(); return; }
  const parts: Buffer[] = []; for await (const p of req) parts.push(p as Buffer);
  const headers = new Headers(); for (const [n, v] of Object.entries(req.headers)) if (typeof v === 'string' && !n.startsWith('x-tile') && !['host', 'connection', 'content-length'].includes(n)) headers.set(n, v);
  const gone = new AbortController(); res.on('close', () => { if (!res.writableEnded) gone.abort(); });
  const answer = await handler.fetch(new Request(`${SITE}/mcp`, { method: 'POST', headers, body: Buffer.concat(parts), signal: gone.signal }), { authInfo: { token: '', clientId: assistant, scopes: [], extra: { person, assistant } } });
  res.writeHead(answer.status, Object.fromEntries(answer.headers));
  if (answer.body) for await (const p of answer.body) res.write(p);
  res.end();
})().catch((e: Error) => { if (e.name !== 'AbortError') say(String(e.stack ?? e)); if (!res.headersSent) res.writeHead(500); res.end(); }));
server.requestTimeout = 0; server.keepAliveTimeout = 0;
server.listen(0, '127.0.0.1', () => console.log(`port ${(server.address() as { port: number }).port}`));
const end = () => { void eyes.close().finally(() => process.exit(0)); };
process.stdin.on('end', end).on('close', end).resume(); process.on('SIGINT', end); process.on('SIGTERM', end);
