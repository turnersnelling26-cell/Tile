// Lets an LLM drive the app through MCP (Model Context Protocol). The LLM's program starts this file and talks to it over its input and output; this
// starts the app when it is not running, and works on the same jobs folder. docs/MCP.md says how to connect it.
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { calling, Client } from './client.ts';
import { Eyes } from './eyes.ts';
import { useJobs } from './catalog.ts';
import { ensure, JOBS, openBrowser } from './launch.ts';
import { keyOf } from './people.ts';
import { sayWhy } from './steps.ts';
import { serverOf } from './mcpServer.ts';
import { makeTools } from './tools.ts';

/** Everything printed goes to the error output: the other one carries the protocol. */
const say = (words: string) => console.error(words);
useJobs(JOBS);
let url = await ensure(say);
const by = `mcp:${crypto.randomUUID()}`, key = () => keyOf(JOBS), eyes = new Eyes(url, key), client = new Client(url, by, () => ensure(say), key), tools = [...makeTools({ client, eyes, open: hash => openBrowser(url + hash) }), sayWhy(client)];
/** Tells those who watch, in order, and never keeps a tool waiting. */
let telling: Promise<unknown> = Promise.resolve(), calls = 0;
const doing = (tool: string, job: unknown) => { telling = telling.then(() => client.doing(tool, typeof job === 'string' && /^[\w-]+$/.test(job) ? job : '')).catch(() => {}); };

const handle = serveStdio(() => {
  return serverOf(tools, async (t, args) => {
    url = await ensure(say); // it stops by itself after a long rest, and may have been replaced by a newer one
    const job = (args as { job?: unknown } | undefined)?.job; if (t.name !== 'say_why') doing(t.name, job);
    return calling.run(`${t.name}:${++calls}-${process.pid}`, () => t.run(args)).finally(() => { if (t.name !== 'say_why') doing('done', job); });
  }, say);
}, { onerror: e => say(e.message) });

const end = () => { void Promise.allSettled([eyes.close(), handle.close()]).then(() => process.exit(0)); };
process.stdin.on('end', end); process.stdin.on('close', end); process.on('SIGINT', end); process.on('SIGTERM', end);
