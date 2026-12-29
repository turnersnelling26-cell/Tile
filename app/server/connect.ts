// Lets a person connect their own Claude to an app at a web address (OAuth 2.1, as MCP asks for it): Claude sends them here, they sign in and allow it,
// and Claude gets keys of its own that work for /mcp only and in their name. Nobody types a password into Claude.
//
//   jobs/_people/connected.json   who connected what, and hashes of the keys; never a key
//
// Only Claude is let in: its answer goes to the address of claude.ai, or to the person's own computer (Claude Code). Claude introduces itself each
// time it is connected (dynamic client registration), so nothing of that is kept: what counts is where the answer goes and who allowed it.
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PEOPLE_FOLDER, type Person } from './people.ts';
import { replace, StoreError } from './store.ts';

/** Where the hosted Claude apps take the answer (claude.com/docs/connectors/building/authentication, read 2026-12-28). */
const HOSTED = 'https://claude.ai/api/mcp/auth_callback';
/** Our own choices (ms): a request to connect, a code, a key, and how long without use until a connection ends. `AGAIN`: a new pair of keys may have been lost on the way. */
const ASKED = 10 * 60 * 1000, CODE = 60 * 1000, KEY = 60 * 60 * 1000, UNUSED = 60 * 86400 * 1000, AGAIN = 60 * 1000, MOST_ASKED = 5000, /** From one address: people of one office share it. */ MOST_FROM = 20;
export const SCOPE = 'studio';

type Kept = { id: string; person: string; app: string; client: string; at: string; used: string; key: string; keyUntil: number; next: string; /** The one before, for a moment. */ was?: string; wasUntil?: number };
/** One assistant that is connected, for a person to look at. */
export type Connected = { id: string; app: string; at: string; used: string };
type Asked = { client: string; back: string; state: string | null; challenge: string; until: number; /** The address it came from. */ from: string };
type Code = Asked & { person: string };

const sha = (text: string) => createHash('sha256').update(text).digest('hex'), same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const token = () => randomBytes(32).toString('base64url');
/** Which app an answer goes to, or null for an address that gets none. A program on the person's own computer takes any free port. */
export function appAt(back: string): string | null {
  if (back === HOSTED) return 'Claude';
  try { const u = new URL(back); return u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname) && u.pathname === '/callback' && !u.username && !u.password && !u.hash ? 'Claude Code' : null; } catch { return null; }
}
/** Said to the program in its own terms (RFC 6749, 5.2). */
export class NotGiven extends Error { readonly code: string; constructor(code: string, words: string) { super(words); this.code = code; } }

export class Connect {
  readonly #folder: string; readonly #site: string; readonly #who: (id: string) => Person | null; #kept: Kept[] = []; #asked = new Map<string, Asked>(); #codes = new Map<string, Code>();
  /** `site`: the address of the app, without a slash at its end. `who`: somebody who may work here now. */
  constructor(jobs: string, site: string, who: (id: string) => Person | null) {
    this.#folder = join(jobs, PEOPLE_FOLDER); this.#site = site; this.#who = who; const at = join(this.#folder, 'connected.json');
    // One that cannot be read costs everybody one more sign-in, nothing else.
    if (existsSync(at)) try { const all: unknown = JSON.parse(readFileSync(at, 'utf8')); if (Array.isArray(all)) this.#kept = all as Kept[]; } catch (e) { console.error(`Connected assistants could not be read and have to be connected again: ${(e as Error).message}`); }
  }
  get resource(): string { return `${this.#site}/mcp`; }
  /** What Claude reads first. */
  aboutResource = () => ({ resource: this.resource, authorization_servers: [this.#site], scopes_supported: [SCOPE], bearer_methods_supported: ['header'], resource_name: 'Ceramic Studio' });
  aboutServer = () => ({ issuer: this.#site, authorization_endpoint: `${this.#site}/oauth/authorize`, token_endpoint: `${this.#site}/oauth/token`, registration_endpoint: `${this.#site}/oauth/register`, scopes_supported: [SCOPE], response_types_supported: ['code'], response_modes_supported: ['query'], grant_types_supported: ['authorization_code', 'refresh_token'], token_endpoint_auth_methods_supported: ['none'], code_challenge_methods_supported: ['S256'], authorization_response_iss_parameter_supported: true });
  /** The header that makes Claude ask the person to sign in. */
  get call(): string { return `Bearer resource_metadata="${this.#site}/.well-known/oauth-protected-resource/mcp", scope="${SCOPE}"`; }

  register(said: unknown): Record<string, unknown> {
    const { redirect_uris } = (said ?? {}) as { redirect_uris?: unknown };
    if (!Array.isArray(redirect_uris) || !redirect_uris.length || !redirect_uris.every(u => typeof u === 'string' && appAt(u))) throw new NotGiven('invalid_redirect_uri', 'Only Claude can be connected here.');
    return { client_id: `claude-${randomBytes(12).toString('hex')}`, client_id_issued_at: Math.floor(Date.now() / 1000), redirect_uris, token_endpoint_auth_method: 'none', grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], client_name: appAt(redirect_uris[0] as string) };
  }
  /** Claude sends somebody here. Returns the number of the request, for the page they allow it on. */
  ask(q: URLSearchParams, from = ''): string {
    const back = q.get('redirect_uri') ?? '', client = q.get('client_id') ?? '', challenge = q.get('code_challenge') ?? '', resource = q.get('resource');
    if (!appAt(back)) throw new StoreError(400, 'Only Claude can be connected here.');
    if (!client || client.length > 200 || q.get('response_type') !== 'code' || q.get('code_challenge_method') !== 'S256' || !/^[\w-]{43}$/.test(challenge) || resource !== null && resource.replace(/\/$/, '') !== this.resource || (q.get('state')?.length ?? 0) > 4000) throw new StoreError(400, 'Claude asked in a way that is not understood here. Remove the connector in Claude and add it again.');
    // Anybody may ask, so nobody's asking may push out that of others: each address has places of its own, and its oldest makes room.
    const now = Date.now(); for (const [id, a] of this.#asked) if (a.until < now || this.#asked.size >= MOST_ASKED) this.#asked.delete(id);
    const mine = [...this.#asked].filter(([, a]) => a.from === from); if (mine.length >= MOST_FROM) this.#asked.delete(mine[0][0]);
    const id = token(); this.#asked.set(id, { client, back, state: q.get('state'), challenge, until: now + ASKED, from }); return id;
  }
  #one(id: string): Asked { const a = this.#asked.get(id); if (!a || a.until < Date.now()) throw new StoreError(404, 'This request has run out. Go back to Claude and connect again.'); return a; }
  asked(id: string): { app: string; at: string } { const { back } = this.#one(id); return { app: appAt(back)!, at: back === HOSTED ? 'claude.ai' : 'this computer' }; }
  /** Yes or no by the person. Returns where their browser goes with it. */
  answer(id: string, person: Person, yes: boolean): string {
    const a = this.#one(id), to = new URL(a.back); this.#asked.delete(id);
    if (yes) { const now = Date.now(), code = token(); for (const [c, x] of this.#codes) if (x.until < now) this.#codes.delete(c); this.#codes.set(sha(code), { ...a, person: person.id, until: now + CODE }); to.searchParams.set('code', code); } else to.searchParams.set('error', 'access_denied');
    if (a.state !== null) to.searchParams.set('state', a.state); to.searchParams.set('iss', this.#site); return to.href;
  }

  give(q: URLSearchParams): Record<string, unknown> {
    const how = q.get('grant_type'), client = q.get('client_id') ?? '', gone = () => new NotGiven('invalid_grant', 'This connection has ended. Connect again.'), resource = q.get('resource');
    if (resource !== null && resource.replace(/\/$/, '') !== this.resource) throw new NotGiven('invalid_target', 'There is no such address here.');
    if (how === 'authorization_code') {
      const name = sha(q.get('code') ?? ''), c = this.#codes.get(name); this.#codes.delete(name); // once only, right or wrong
      if (!c || c.until < Date.now() || c.client !== client || c.back !== q.get('redirect_uri') || !same(createHash('sha256').update(q.get('code_verifier') ?? '').digest('base64url'), c.challenge) || !this.#who(c.person)) throw gone();
      const now = new Date().toISOString(); return this.#keys({ id: randomBytes(6).toString('hex'), person: c.person, app: appAt(c.back)!, client, at: now, used: now, key: '', keyUntil: 0, next: '' });
    }
    if (how === 'refresh_token') {
      // It begins with the number of its connection, so that one from any time before is known as such.
      const text = q.get('refresh_token') ?? '', given = sha(text), now = Date.now(), k = this.#kept.find(k => text.startsWith(`${k.id}-`));
      if (!k) throw gone();
      const old = !same(k.next, given);
      // An old one that turns up later was taken by somebody, or this one was: nobody keeps the connection then.
      if (k.client !== client || !this.#who(k.person) || Date.parse(k.used) < now - UNUSED || old && !(k.was && same(k.was, given) && (k.wasUntil ?? 0) >= now)) { this.#save(this.#kept.filter(x => x !== k)); throw gone(); }
      return this.#keys(k, old ? k.was : k.next);
    }
    throw new NotGiven('unsupported_grant_type', 'Not a way to get a key here.');
  }
  #keys(k: Kept, was?: string): Record<string, unknown> {
    const key = token(), next = `${k.id}-${token()}`, now = Date.now();
    this.#save([...this.#kept.filter(x => x.id !== k.id && Date.parse(x.used) > now - UNUSED), { ...k, used: new Date(now).toISOString(), key: sha(key), keyUntil: now + KEY, next: sha(next), ...was ? { was, wasUntil: now + AGAIN } : {} }]);
    return { access_token: key, token_type: 'Bearer', expires_in: KEY / 1000, refresh_token: next, scope: SCOPE };
  }
  /** Whose assistant this is, and which. */
  who(header: string | undefined): { person: Person; id: string } | null {
    const given = /^Bearer ([\w-]{43})$/i.exec(header ?? '')?.[1]; if (!given) return null;
    const hash = sha(given), k = this.#kept.find(k => same(k.key, hash)), person = k && k.keyUntil > Date.now() ? this.#who(k.person) : null;
    return k && person ? { person, id: k.id } : null;
  }
  list(person: string): Connected[] { return this.#kept.filter(k => k.person === person).map(({ id, app, at, used }) => ({ id, app, at, used })); }
  /** Ends one connection of a person, or all of them. */
  end(person: string | null, id?: string): void { const left = this.#kept.filter(k => person !== null && k.person !== person || id !== undefined && k.id !== id); if (left.length < this.#kept.length) this.#save(left); for (const [c, x] of this.#codes) if (person === null || x.person === person) this.#codes.delete(c); }
  #save(kept: Kept[]): void { this.#kept = kept; mkdirSync(this.#folder, { recursive: true }); replace(join(this.#folder, 'connected.json'), JSON.stringify(kept, null, 1)); }
}
