// Who may use the app, once the owner has turned sign-in on. Until then there are no people and everybody at this PC may do everything, as before.
//
//   jobs/_people/people.json   names, roles and salted hashes of passwords, and hashes of who is signed in; never a password
//   jobs/_people/first         on a server at a web address: hash of the code the first owner signs in with, until it is used
//   jobs/_people/key           what the programs of this PC (MCP, the launcher, the browser that takes pictures) show instead of a password
//
// Whoever can read the jobs folder itself, in Windows, can read the jobs and this key. Sign-in guards the app, not the disk.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { replace, StoreError } from './store.ts';

export type Role = 'owner' | 'designer';
export type Person = { id: string; name: string; role: Role; /** The password was chosen by the owner, and has to be changed first. */ fresh: boolean; /** When they last signed in; null for never. */ last: string | null };
type Kept = Person & { salt: string; hash: string; /** Hashes of the last addresses they signed in from, at a web address. */ places?: string[] };
type Session = { /** Hash of what the browser holds. */ token: string; person: string; until: string };
type File = { on: boolean; people: Kept[]; sessions: Session[] };
/** Who asks: a person, a program of this PC, or anybody at all while sign-in is off. */
export type Caller = { kind: 'anybody' } | { kind: 'pc'; /** Whose assistant it is, at a web address. */ person?: Person } | { kind: 'person'; person: Person };
export type Me = { on: boolean; who: Person | null; /** The app is at a web address (server.ts, `web`). It is then never open to everybody. */ web?: boolean };

export const PEOPLE_FOLDER = '_people';
/** Our own choices: how long somebody stays signed in, how short a password may be, and how long to wait after too many wrong ones. */
const DAYS = 30, SHORTEST = 10, LONGEST = 200, FREE_TRIES = 5, FIRST_WAIT = 30 * 1000, LONGEST_WAIT = 5 * 60 * 1000;
/** At a web address strangers can try too. Tries count for each name from each address, for each address, and, much later, for the name from everywhere: where somebody has signed in before, that last one does not hold them up. */
const PLACES = 10, FREE_FROM = 20, FREE_ANYWHERE = 100, FORGET = 60 * 60 * 1000, CODE_HOURS = 24, MOST_WAITING = 20;
/** scrypt as OWASP advises (N = 2^17, r = 8, p = 1): about 128 MB and a fraction of a second for each try. */
const COST = { N: 2 ** 17, r: 8, p: 1, maxmem: 256 * 1024 * 1024 };

const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
/** Where somebody comes from. A line with IPv6 has a whole block of addresses, so its first half counts. */
export function placeOf(ip: string): string {
  const four = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(ip)?.[1]; if (four || !ip.includes(':')) return four ?? ip;
  const [head, tail] = ip.toLowerCase().split('::'), a = head ? head.split(':') : [], b = tail ? tail.split(':') : [];
  return [...a, ...tail === undefined ? [] : Array<string>(Math.max(0, 8 - a.length - b.length)).fill('0'), ...b].slice(0, 4).map(g => g.replace(/^0+(?=.)/, '')).join(':');
}
const tidy = (name: unknown) => typeof name === 'string' ? name.normalize('NFC').replace(/\s+/g, ' ').trim() : '';
const like = (name: string) => tidy(name).toLowerCase();
const open = ({ id, name, role, fresh, last }: Kept): Person => ({ id, name, role, fresh, last });

/** The key of this PC, or null while sign-in was never turned on. */
export const keyOf = (jobs: string): string | null => { try { return readFileSync(join(jobs, PEOPLE_FOLDER, 'key'), 'utf8').trim() || null; } catch { return null; } };
/** Cookies do not keep the ports of one PC apart, so each app has a name of its own. */
export const cookieName = (port: number) => `tile_${port}`;

export class People {
  readonly #folder: string; readonly #jobs: string; #file: File; readonly web: boolean;
  #tries = new Map<string, { wrong: number; until: number; at: number }>(); #line: Promise<unknown> = Promise.resolve(); #waiting = 0;
  /** `web`: the app is at a web address. Without people it is then closed to everybody, and the first owner needs a code. */
  constructor(jobs: string, { web = false }: { web?: boolean } = {}) {
    this.web = web; this.#jobs = jobs; this.#folder = join(jobs, PEOPLE_FOLDER); const at = join(this.#folder, 'people.json');
    // A list that cannot be read must not open the door, so the app does not start with it.
    if (!existsSync(at)) this.#file = { on: false, people: [], sessions: [] };
    else try { const f = JSON.parse(readFileSync(at, 'utf8')) as File; if (typeof f.on !== 'boolean' || !Array.isArray(f.people) || !Array.isArray(f.sessions) || f.on && !f.people.some(p => p.role === 'owner')) throw new Error('it is not complete'); this.#file = f; }
    catch (e) { throw new Error(`The list of people who may sign in cannot be read (${at}): ${(e as Error).message}. Take it back from a copy. Without it Ceramic Studio would be open to everybody at this PC.`); }
    if (web && !keyOf(jobs)) this.#key();
  }
  #key(): void { mkdirSync(this.#folder, { recursive: true }); replace(join(this.#folder, 'key'), randomBytes(32).toString('base64url')); }
  get on(): boolean { return this.#file.on; }
  list(): Person[] { return this.#file.people.map(open); }
  /** Somebody who may work here now. */
  one(id: string): Person | null { const p = this.on ? this.#file.people.find(p => p.id === id) : undefined; return p && !p.fresh ? open(p) : null; }

  /** A code for the first owner of an app at a web address, for whoever may work on the server itself. The one before it no longer counts. */
  code(): string {
    if (this.on) throw new StoreError(409, 'Sign-in is on already.');
    const letters = 'abcdefghjkmnpqrstuvwxyz23456789', code = Array.from({ length: 16 }, () => letters[randomInt(letters.length)]).join('').replace(/(.{4})(?=.)/g, '$1-');
    mkdirSync(this.#folder, { recursive: true }); replace(join(this.#folder, 'first'), JSON.stringify({ hash: sha(code), until: new Date(Date.now() + CODE_HOURS * 3600000).toISOString() })); return code;
  }
  #codeIs(given: unknown): boolean { try { const f = JSON.parse(readFileSync(join(this.#folder, 'first'), 'utf8')) as { hash: string; until: string }; return typeof given === 'string' && same(sha(given.trim().toLowerCase()), f.hash) && Date.parse(f.until) > Date.now(); } catch { return false; } }

  /** Who holds this. `cookie` comes from a browser, `key` from a program of this PC. Null: nobody known. */
  caller(cookie: string | null, key: string | null, /** Whether it comes from this machine. From outside the key of it opens nothing. */ inside = true): Caller | null {
    if (!this.on && !this.web) return { kind: 'anybody' };
    const own = inside ? keyOf(this.#jobs) : null, given = key ?? cookie;
    if (own && given && same(sha(given), sha(own))) return { kind: 'pc' };
    if (key || !cookie || !this.on) return null;
    const token = sha(cookie), s = this.#file.sessions.find(s => same(s.token, token)), p = s && Date.parse(s.until) > Date.now() ? this.#file.people.find(p => p.id === s.person) : undefined;
    return p ? { kind: 'person', person: open(p) } : null;
  }

  /** Turns sign-in on, with the first owner. People from before are kept; an owner of the same name gets the new password. */
  async start(name: unknown, password: unknown, code?: unknown, from = ''): Promise<string> {
    if (this.on) throw new StoreError(409, 'Sign-in is on already.');
    if (this.web) { const right = this.#count([[`code ${from}`, FREE_TRIES]]); if (!this.#codeIs(code)) throw new StoreError(401, 'That code is not right, or older than a day. The server gives a new one: docs/HOSTING.md, “The first owner”.'); right(); }
    const said = this.#name(name, this.#file.people.find(p => p.role === 'owner' && like(p.name) === like(tidy(name)))?.id), made = await this.#hash(this.#password(password, said));
    if (this.on) throw new StoreError(409, 'Sign-in is on already.');
    if (!keyOf(this.#jobs)) this.#key();
    const was = this.#file.people.find(p => p.role === 'owner' && like(p.name) === like(said)), p: Kept = { id: was?.id ?? randomBytes(6).toString('hex'), name: said, role: 'owner', fresh: false, last: null, ...made };
    this.#file = { on: true, people: [p, ...this.#file.people.filter(x => x !== was)], sessions: [] };
    rmSync(join(this.#folder, 'first'), { force: true });
    return this.#session(p.id);
  }
  /** Everybody at this PC may do everything again; at a web address nobody may do anything. The people are kept for the next time. */
  stop(): void { this.#file = { ...this.#file, on: false, sessions: [] }; this.#save(); }

  /** What the browser is to hold from now on. Says the same for a wrong name and a wrong password. */
  async signIn(name: unknown, password: unknown, /** The address it is tried from, at a web address. */ from = ''): Promise<string> {
    if (!this.on) throw new StoreError(409, 'Sign-in is off.');
    const p = this.#file.people.find(p => like(p.name) === like(tidy(name)));
    if (!await this.#right(p, like(tidy(name)), password, from)) throw new StoreError(401, 'That name and password do not go together.');
    // Meanwhile the owner may have taken them off, or given them another password.
    if (!p || !this.on || this.#file.people.find(x => x.id === p.id)?.hash !== p.hash) throw new StoreError(401, 'That name and password do not go together.');
    return this.#session(p.id);
  }
  signOut(cookie: string | null): void { if (!cookie) return; const token = sha(cookie); this.#file = { ...this.#file, sessions: this.#file.sessions.filter(s => s.token !== token) }; this.#save(); }
  /** Their own new password. They are signed out everywhere else. */
  async change(id: string, now: unknown, next: unknown): Promise<string> {
    const p = this.#one(id); if (!await this.#right(p, like(p.name), now)) throw new StoreError(422, 'The password you have now is not right.');
    if (now === next) throw new StoreError(422, 'Choose another password than the one you have.');
    const made = await this.#hash(this.#password(next, p.name));
    this.#put({ ...this.#one(id), ...made, fresh: false }); return this.#session(id);
  }

  async add(name: unknown, role: unknown, password: unknown): Promise<Person> {
    const said = this.#name(name), what = this.#role(role), made = await this.#hash(this.#password(password, said));
    this.#name(said); // asked again: somebody else may have been added meanwhile
    const p: Kept = { id: randomBytes(6).toString('hex'), name: said, role: what, fresh: true, last: null, ...made };
    this.#file = { ...this.#file, people: [...this.#file.people, p] }; this.#save(); return open(p);
  }
  /** Another role, or a password they have to change when they next sign in. */
  async alter(id: string, { role, password }: { role?: unknown; password?: unknown }): Promise<Person> {
    const made = password === undefined ? null : await this.#hash(this.#password(password, this.#one(id).name)), p = this.#one(id), next = role === undefined ? p.role : this.#role(role);
    if (next !== 'owner') this.#notLast(p);
    this.#put({ ...p, role: next, ...made ? { ...made, fresh: true } : {} }); return open(this.#one(id));
  }
  remove(id: string): void { this.#notLast(this.#one(id)); this.#file = { ...this.#file, people: this.#file.people.filter(p => p.id !== id), sessions: this.#file.sessions.filter(s => s.person !== id) }; this.#save(); }

  #one(id: string): Kept { const p = this.#file.people.find(p => p.id === id); if (!p) throw new StoreError(404, 'That person is not on the list any more.'); return p; }
  #notLast(p: Kept): void { if (p.role === 'owner' && this.#file.people.filter(x => x.role === 'owner').length < 2) throw new StoreError(422, 'There has to be at least one owner.'); }
  /** With a new password or role they have to sign in again. */
  #put(p: Kept): void { this.#file = { ...this.#file, people: this.#file.people.map(x => x.id === p.id ? p : x), sessions: this.#file.sessions.filter(s => s.person !== p.id) }; this.#save(); }
  #save(): void { mkdirSync(this.#folder, { recursive: true }); replace(join(this.#folder, 'people.json'), JSON.stringify(this.#file, null, 1)); }
  #session(id: string): string {
    const token = randomBytes(32).toString('base64url'), now = Date.now();
    this.#file = { ...this.#file, people: this.#file.people.map(p => p.id === id ? { ...p, last: new Date(now).toISOString() } : p), sessions: [...this.#file.sessions.filter(s => Date.parse(s.until) > now), { token: sha(token), person: id, until: new Date(now + DAYS * 86400000).toISOString() }] };
    this.#save(); return token;
  }
  #role(role: unknown): Role { if (role !== 'owner' && role !== 'designer') throw new StoreError(422, 'A person is an owner or a designer.'); return role; }
  #name(name: unknown, but?: string): string {
    const said = tidy(name); if (!said || said.length > 60) throw new StoreError(422, 'Give a name of up to 60 letters.');
    if (this.#file.people.some(p => p.id !== but && like(p.name) === like(said))) throw new StoreError(409, `There is a ${said} already.`);
    return said;
  }
  #password(password: unknown, name: string): string {
    if (typeof password !== 'string' || [...password].length < SHORTEST) throw new StoreError(422, `A password needs at least ${SHORTEST} characters. A few words are easy to remember.`);
    if (password.length > LONGEST) throw new StoreError(422, `A password may have up to ${LONGEST} characters.`);
    if (like(password) === like(name) || new Set(password).size < 4) throw new StoreError(422, 'That password is too easy to guess.');
    return password;
  }
  /** One at a time: each takes a good deal of memory. */
  #scrypt(password: string, salt: string): Promise<string> {
    if (this.#waiting >= MOST_WAITING) return Promise.reject(new StoreError(503, 'Too many people are signing in at once. Try again in a moment.'));
    this.#waiting++;
    const mine = this.#line.then(() => new Promise<string>((done, fail) => scrypt(password.normalize('NFC'), Buffer.from(salt, 'hex'), 32, COST, (e, key) => e ? fail(e) : done(key.toString('hex')))));
    this.#line = mine.catch(() => {}).then(() => { this.#waiting--; }); return mine;
  }
  async #hash(password: string): Promise<{ salt: string; hash: string }> { const salt = randomBytes(16).toString('hex'); return { salt, hash: await this.#scrypt(password, salt) }; }
  /** Counts a try before it looks, so that many at once are no way round the wait. What it returns forgets the tries again, for when it was right. */
  #count(keys: (readonly [key: string, free: number])[]): () => void {
    const now = Date.now(), had = (k: string) => { const t = this.#tries.get(k); return t && Math.max(t.at, t.until) > now - FORGET ? t : { wrong: 0, until: 0, at: now }; };
    const until = Math.max(...keys.map(([k]) => had(k).until));
    if (until > now) { const s = Math.ceil((until - now) / 1000); throw new StoreError(429, `Too many wrong tries. Wait ${s > 90 ? `${Math.ceil(s / 60)} minutes` : `${s} seconds`}, then try again.`); }
    if (this.#tries.size > 5000) for (const [n, x] of this.#tries) if (Math.max(x.at, x.until) < now - FORGET) this.#tries.delete(n);
    if (this.#tries.size > 50000) throw new StoreError(503, 'Too many wrong tries by others. Try again in an hour.');
    for (const [k, free] of keys) { const wrong = had(k).wrong + 1; this.#tries.set(k, { wrong, at: now, until: wrong < free ? 0 : now + Math.min(LONGEST_WAIT, FIRST_WAIT * 2 ** Math.min(10, wrong - free)) }); }
    return () => { for (const [k] of keys) this.#tries.delete(k); };
  }
  /** An unknown name takes as long as a known one. */
  async #right(p: Kept | undefined, name: string, password: unknown, from = ''): Promise<boolean> {
    if (typeof password !== 'string' || password.length > LONGEST || name.length > 60) return false;
    const place = from && p ? sha(`${p.salt} ${from}`) : '', known = !!p?.places?.includes(place);
    const good = this.#count(from ? [[`${name}\n${from}`, FREE_TRIES], [`\n${from}`, FREE_FROM], ...known ? [] : [[`${name}\n`, FREE_ANYWHERE] as const]] : [[name, FREE_TRIES]]);
    const got = await this.#scrypt(password, p?.salt ?? '00'.repeat(16)), right = !!p && same(got, p.hash);
    if (right) { good(); if (place && !known) { this.#file = { ...this.#file, people: this.#file.people.map(x => x.id === p!.id ? { ...x, places: [place, ...x.places ?? []].slice(0, PLACES) } : x) }; this.#save(); } }
    return right;
  }
}

/** What only an owner may do. All else in the app is open to a designer too. */
const OWNERS: [method: string, path: RegExp, words: string][] = [
  ['DELETE', /^jobs\/[^/]+$/, 'take a job off the list'],
  ['PUT', /^copies$/, 'choose where copies go'],
  ['POST', /^copies\/back$/, 'bring something back from a copy'],
  ['POST', /^stop$/, 'stop Ceramic Studio'],
];
/** Why this may not be done by who asks, or null. `by` is what they call themselves. */
export function forbidden(caller: Caller | null, method: string, path: string[], by: string): { status: number; error: string } | null {
  const at = path.join('/'), [first] = path, me = first === 'me', people = first === 'people', no = (status: number, error: string) => ({ status, error });
  if (at === 'hello' || me) return null; // `me` looks for itself
  if (!caller) return no(401, 'Sign in first.');
  if (people) {
    // Who may use the app is for a person at the screen to say, not for a program that drives it. The launcher may turn sign-in off, for an owner who forgot their password.
    if (caller.kind === 'pc') return by === 'launcher' && (method === 'PUT' && at === 'people/on' || method === 'POST' && at === 'people/code') ? null : no(403, 'Only an owner can do this, in the app.');
    if (caller.kind === 'anybody') return by.startsWith('mcp') ? no(403, 'Only a person can turn sign-in on, in the app.') : null;
    if (caller.person.role !== 'owner') return no(403, 'Only an owner can do this.');
  }
  if (caller.kind === 'pc' && method !== 'GET' && by.startsWith('app')) return no(403, 'A program cannot speak for a person.');
  // An assistant that works for somebody may do no more than they may.
  const { person } = caller.kind === 'anybody' ? {} as { person?: Person } : caller; if (!person) return null;
  if (person.fresh) return no(403, 'Choose your own password first.');
  if (person.role === 'owner') return null;
  const owners = OWNERS.find(([m, p]) => m === method && p.test(at)); return owners ? no(403, `Only an owner can ${owners[2]}.`) : null;
}
