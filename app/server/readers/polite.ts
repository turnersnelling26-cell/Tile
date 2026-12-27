// Reads a maker's public pages the way a careful visitor would: only what robots.txt allows, one page at a time with a pause between, never again when the
// site says a page has not changed, and not one more request once the site refuses. Pages are kept packed in a folder, so that a reading which was broken off goes on where it stopped.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { replace } from '../store.ts';

/** The site does not want to be read. Nobody may try again in another way. */
export class Refused extends Error {}
/** The site did not answer, or not in a usable way. Another day may be better. */
export class Unreachable extends Error {}
export type Answer = { status: number; body: Uint8Array; /** Day the file was changed last and its mark, where the site says so. */ changed?: string; mark?: string; /** Seconds it asks to wait, with a 429. */ wait?: number };
export type Get = (url: string, /** Only asks about it, without fetching it. */ only?: 'head') => Promise<Answer>;
/** Says what it is, and nothing about who runs it. */
const AGENT = 'Mozilla/5.0 (compatible; tile-catalog-reader)';
export const webGet: Get = async (url, only) => {
  const r = await fetch(url, { method: only ? 'HEAD' : 'GET', headers: { 'user-agent': AGENT, accept: 'text/html,application/xml,image/png;q=0.9,*/*;q=0.5' }, signal: AbortSignal.timeout(60_000) });
  const day = Date.parse(r.headers.get('last-modified') ?? '');
  return { status: r.status, body: new Uint8Array(await r.arrayBuffer()), ...Number.isFinite(day) ? { changed: new Date(day).toISOString().slice(0, 10) } : {}, mark: r.headers.get('etag') ?? r.headers.get('content-length') ?? '', ...Number(r.headers.get('retry-after')) > 0 ? { wait: Number(r.headers.get('retry-after')) } : {} };
};

export type Robots = { rules: { allow: boolean; path: string }[]; /** Seconds it asks for between two pages. */ delay: number };
/** The rules of robots.txt for everybody ("*"). The longest one that fits decides, and allowing wins a tie. */
export function readRobots(text: string): Robots {
  const out: Robots = { rules: [], delay: 0 }; let agents: string[] = [], open = false;
  for (const raw of text.split(/\r?\n/)) {
    const m = /^\s*([a-z-]+)\s*:\s*(.*?)\s*$/i.exec(raw.replace(/#.*/, '')); if (!m) continue;
    const key = m[1].toLowerCase(), value = m[2];
    if (key === 'user-agent') { if (!open) agents = []; agents.push(value.toLowerCase()); open = true; continue; }
    if (key === 'sitemap') continue;
    open = false;
    if (key === 'crawl-delay' && (agents.includes('*') || !agents.length)) out.delay = Math.max(out.delay, Number(value) || 0);
    if (agents.includes('*') && (key === 'allow' || key === 'disallow') && value) out.rules.push({ allow: key === 'allow', path: value });
  }
  return out;
}
export function allowed(robots: Robots, url: string): boolean {
  const u = new URL(url), path = u.pathname + u.search;
  const fits = robots.rules.filter(r => new RegExp(`^${r.path.replace(/[.+?^{}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\?\$$/, '$')}`).test(path)).sort((a, b) => b.path.length - a.path.length || Number(b.allow) - Number(a.allow));
  return fits[0]?.allow ?? true;
}

type Entry = { /** The day the site says it changed it last. */ changed: string; /** The day it was read. */ read: string; /** The site answered that there is no such page. */ gone?: true };
export type Pages = {
  /** A page, from the folder when it has not changed since; null when the site has none there. */ page(url: string, changed?: string): Promise<{ text: string; read: string } | null>;
  /** The same without asking the site. */ kept(url: string): { text: string; read: string; changed: string } | null;
  /** What is not worth keeping; null when the site has nothing there. */ bytes(url: string): Promise<Uint8Array | null>;
  /** Whether it is there and when it was changed, without fetching it. */ about(url: string): Promise<Answer>;
  /** Writes down what has been read. */ save(): void; /** Requests made to the site. */ asked(): number;
};
export type Reading = { /** Empty to keep no pages. */ folder: string; get?: Get; /** ms from one request to the next; robots.txt may ask for more. */ pause?: number; /** For a site known to say 429 when it is asked too fast: wait as long as it asks, at least five minutes, and go on; the third 429 for one page is a refusal. */ patient?: boolean; today?: string; sleep?: (ms: number) => Promise<void> };

export function politePages({ folder, get = webGet, pause = 1500, patient = false, today = new Date().toISOString().slice(0, 10), sleep = ms => new Promise(r => setTimeout(r, ms)) }: Reading): Pages {
  if (folder) mkdirSync(folder, { recursive: true });
  const listed = join(folder, 'index.json'), index: Record<string, Entry> = folder && existsSync(listed) ? JSON.parse(readFileSync(listed, 'utf8')) : {}, robots = new Map<string, Robots>(), last = new Map<string, number>();
  let asked = 0, unsaved = 0; const refused = new Map<string, Refused>();
  const file = (url: string) => join(folder, `${createHash('sha1').update(url).digest('hex')}.gz`);
  const save = () => { replace(listed, `${JSON.stringify(index, null, 0)}\n`); unsaved = 0; };
  async function ask(url: string, only?: 'head'): Promise<Answer> {
    const host = new URL(url).host, wait = Math.max(pause, (robots.get(host)?.delay ?? 0) * 1000);
    for (let turn = 0, asks = 0; ; turn++) {
      const rest = (last.get(host) ?? 0) + wait - Date.now(); if (rest > 0) await sleep(rest);
      last.set(host, Date.now()); asked++;
      let answer: Answer | null = null, why = '';
      try { answer = await get(url, only); } catch (e) { why = (e as Error).message; }
      if (answer?.status === 429 && patient && ++asks <= 2) { await sleep(Math.max(300, answer.wait ?? 0) * 1000); turn--; continue; }
      if (answer && [401, 403, 429, 451].includes(answer.status)) { const no = new Refused(`${host} refuses to be read (${answer.status}), so the reading stopped.`); refused.set(host, no); throw no; }
      if (answer && answer.status < 500) return answer;
      if (turn === 2) throw new Unreachable(`${url} could not be read: ${why || answer!.status}`);
      await sleep(5000 * (turn + 1));
    }
  }
  async function open(url: string, only?: 'head'): Promise<Answer> {
    const { host, origin } = new URL(url); if (refused.has(host)) throw refused.get(host)!;
    if (!robots.has(host)) { const r = await ask(`${origin}/robots.txt`); robots.set(host, r.status === 200 ? readRobots(Buffer.from(r.body).toString('utf8')) : { rules: [], delay: 0 }); }
    if (!allowed(robots.get(host)!, url)) throw new Refused(`robots.txt of ${host} does not allow ${url}`);
    return ask(url, only);
  }
  const kept: Pages['kept'] = url => { const e = index[url]; return e && !e.gone && existsSync(file(url)) ? { text: gunzipSync(readFileSync(file(url))).toString('utf8'), read: e.read, changed: e.changed } : null; };
  return {
    kept, save, asked: () => asked,
    async page(url, changed = '') {
      const e = index[url];
      if (e && changed && e.changed === changed) { if (e.gone) return null; const had = kept(url); if (had) return had; }
      const r = await open(url);
      if (r.status === 404 || r.status === 410) { index[url] = { changed, read: today, gone: true }; return null; }
      if (r.status !== 200) throw new Unreachable(`${url} answered ${r.status}`);
      writeFileSync(file(url), gzipSync(r.body)); index[url] = { changed, read: today };
      if (++unsaved >= 25) save();
      return { text: Buffer.from(r.body).toString('utf8'), read: today };
    },
    about: url => open(url, 'head'),
    async bytes(url) { const r = await open(url); return r.status === 200 ? r.body : null; },
  };
}

/** Address and last change of every page in a sitemap. */
export const readSitemap = (xml: string): { url: string; changed: string }[] => [...xml.matchAll(/<url>([\s\S]*?)<\/url>/g)].map(([, x]) => ({ url: /<loc>\s*([^<\s]+)/.exec(x)?.[1].replaceAll('&amp;', '&') ?? '', changed: /<lastmod>\s*([^<\s]+)/.exec(x)?.[1] ?? '' })).filter(x => x.url);
/** The same, following a list of lists (Shopify has one) to those of its parts that fit. Null when the site has none there. */
export async function listedPages(text: (url: string) => Promise<string | null>, url: string, lists?: RegExp): Promise<{ url: string; changed: string }[] | null> {
  const top = await text(url); if (top === null || !lists || !/<sitemapindex/.test(top)) return top === null ? null : readSitemap(top);
  const all: { url: string; changed: string }[] = [];
  for (const [, x] of top.matchAll(/<sitemap>([\s\S]*?)<\/sitemap>/g)) { const at = /<loc>\s*([^<\s]+)/.exec(x)?.[1].replaceAll('&amp;', '&'); if (at && lists.test(at)) all.push(...readSitemap(await text(at) ?? '')); }
  return all;
}
