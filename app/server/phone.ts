// A film straight from the phone. The app itself answers only this PC. While the user has asked for it, and for one film, a second, very small server answers on the
// home network: it shows one page (how to film, and a button to send), takes one film, and closes. Nothing of the jobs can be reached through it.
//
//   - It listens on one address of this PC in a private network, never on all of them, and only while it is open.
//   - It answers only devices in the same network, only at the address with the code in it, and closes when somebody tries codes.
//   - It closes by itself after the film has arrived, after 20 minutes without one, when the scan screen is left, and with the app.
//   - The film travels unencrypted inside that network, as with any device at home that has no certificate. The screen says to use one's own Wi-Fi.
import { randomBytes, randomInt } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname } from 'node:path';
import { Transform } from 'node:stream';
import { formatLength, parseLength, type Units } from '../src/core/units.ts';
import { phonePage } from './phonePage.ts';
import { FILMS, MESHES, type Scans } from './scans.ts';
import { StoreError } from './store.ts';

export type Address = { address: string; /** Of the connection, as Windows calls it. */ name: string; netmask: string };
export type PhoneState = { /** Whether another device is answered now. */ open: boolean; url: string; /** Where it listens, and where else it could. */ address: string; others: { address: string; name: string }[]; /** When it closes by itself. */ until: string;
  /** Whether the page was opened on a phone. */ seen: boolean; /** The film on its way, and how much of it is here, 0 to 1. */ coming: { name: string; share: number } | null; /** The scan it became. */ got: string | null; /** Why it closed, when that was not wanted. */ problem: string };

const MINUTES = 20, TRIES = 20;
/** No letters or digits that look alike. */
const LETTERS = 'abcdefghjkmnpqrstuvwxyz23456789';
const shut = (): PhoneState => ({ open: false, url: '', address: '', others: [], until: '', seen: false, coming: null, got: null, problem: '' });
const number = (ip: string) => ip.split('.').reduce((n, p) => n * 256 + Number(p), 0);
export const isPrivate = (ip: string) => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
export const sameNetwork = (a: string, b: string, mask: string) => { const m = number(mask); return /^\d+(\.\d+){3}$/.test(a) && ((number(a) & m) >>> 0) === ((number(b) & m) >>> 0); };
/** The addresses of this PC in networks at home or in the shop. Those of programs that make networks of their own (virtual PCs, tunnels) come last. */
export function homeAddresses(all = networkInterfaces()): Address[] {
  const own = (name: string) => /vethernet|wsl|virtual|vmware|docker|tailscale|zerotier|vpn|hamachi/i.test(name) ? 1 : 0;
  return Object.entries(all).flatMap(([name, list]) => (list ?? []).filter(a => a.family === 'IPv4' && !a.internal && isPrivate(a.address)).map(a => ({ address: a.address, name, netmask: a.netmask }))).sort((a, b) => own(a.name) - own(b.name));
}

export class Phone {
  readonly #scans: Scans; readonly #tell: () => void; readonly #find: () => Address[]; readonly #wait: number;
  #state = shut(); #server: Server | null = null; #timer: NodeJS.Timeout | null = null; #ends = 0;
  constructor(scans: Scans, tell: () => void, { addresses = homeAddresses, minutes = MINUTES }: { /** For tests. */ addresses?: () => Address[]; minutes?: number } = {}) { this.#scans = scans; this.#tell = tell; this.#find = addresses; this.#wait = minutes * 60_000; }
  state(): PhoneState { return this.#state; }
  #set(patch: Partial<PhoneState>) { this.#state = { ...this.#state, ...patch }; this.#tell(); }

  async open(units: Units, wanted?: string): Promise<PhoneState> {
    this.close();
    const all = this.#find(), at = all.find(a => a.address === wanted) ?? all[0];
    if (!at) throw new StoreError(409, 'This PC is not in a home network now. Connect it to the same Wi-Fi as the phone and try again, or copy the video over by cable.');
    const code = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join('').replace(/^(.{4})/, '$1-');
    let wrong = 0, taking = false, own = '';
    const server: Server = createServer((req, res) => {
      const say = (status: number, data: unknown) => { if (!res.headersSent) res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...status >= 400 ? { Connection: 'close' } : {} }).end(JSON.stringify(data)); };
      const from = (req.socket.remoteAddress ?? '').replace(/^::ffff:/, '');
      if (!sameNetwork(from, at.address, at.netmask)) { req.socket.destroy(); return; }
      if (req.headers.host !== own || req.headers.origin !== undefined && req.headers.origin !== `http://${own}`) return say(403, { error: 'Not here.' });
      const u = new URL(req.url ?? '/', `http://${own}`), [given, what, ...more] = u.pathname.slice(1).split('/');
      if (given !== code) {
        // What browsers ask for by themselves, such as an icon, is not a try.
        if (/^[a-z0-9]{4}-?[a-z0-9]{4}$/i.test(given) && ++wrong >= TRIES) this.close(`Closed, because a device in your network (${from}) tried many wrong codes.`);
        return say(404, { error: 'Not here.' });
      }
      if (req.method === 'GET' && what === undefined) { this.#page(res, units); if (!this.#state.seen) this.#set({ seen: true }); return; }
      if (more.length === 0 && req.method === 'GET' && what === 'size') { const mm = this.#width(u.searchParams.get('width') ?? '', units); return mm === null ? say(422, { error: WIDTH }) : say(200, { words: formatLength(mm, units) }); }
      if (more.length === 0 && req.method === 'POST' && what === 'film') {
        if (taking) return say(409, { error: 'A video is on its way already.' });
        taking = true;
        void this.#take(req, u.searchParams, units).then(id => {
          // The phone hears that all is well before the door closes behind it.
          res.once('close', () => setTimeout(() => { if (this.#server === server) this.#end({ got: id }); }, 300)); say(201, { ok: true });
        }, (e: Error) => { taking = false; this.#ends = Date.now() + this.#wait; if (this.#server === server) this.#set({ coming: null, until: new Date(this.#ends).toISOString() }); if (!(e instanceof StoreError)) req.resume(); say(e instanceof StoreError ? e.status : 500, { error: e instanceof StoreError ? e.message : 'The video did not arrive whole. Send it again.' }); });
        return;
      }
      say(404, { error: 'Not here.' });
    });
    // A long film over a slow connection may take its time, but a phone that says nothing for two minutes is gone.
    server.requestTimeout = 0; server.setTimeout(120_000); server.maxConnections = 20;
    await new Promise<void>((done, fail) => { server.once('error', e => fail(new StoreError(500, `This PC would not open the connection. ${e.message}`))); server.listen(0, at.address, done); });
    own = `${at.address}:${(server.address() as { port: number }).port}`;
    this.#server = server; this.#ends = Date.now() + this.#wait;
    this.#timer = setInterval(() => { if (!this.#state.coming && Date.now() > this.#ends) this.close('Closed, because no video came. Open it again when you are ready to film.'); }, Math.min(5000, this.#wait)); this.#timer.unref();
    this.#set({ ...shut(), open: true, url: `http://${own}/${code}`, address: at.address, others: all.filter(a => a !== at).map(({ address, name }) => ({ address, name })), until: new Date(this.#ends).toISOString() });
    return this.#state;
  }

  #page(res: ServerResponse, units: Units) {
    const nonce = randomBytes(12).toString('base64');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY',
      'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; img-src data:; base-uri 'none'; form-action 'none'` }).end(phonePage(nonce, units));
  }
  /** A width between two walls that somebody could have measured, or null. */
  #width(text: string, units: Units): number | null { const mm = text.length < 40 ? parseLength(text, units) : null; return mm !== null && mm >= 300 && mm <= 15000 ? mm : null; }

  async #take(req: IncomingMessage, asked: URLSearchParams, units: Units): Promise<string> {
    const typed = asked.get('width')?.trim() ?? '', width = typed ? this.#width(typed, units) : null, type = req.headers['content-type'] ?? '';
    if (typed && width === null) throw new StoreError(422, WIDTH);
    // Some phones give a film no proper name, only a kind.
    let name = (asked.get('name') ?? '').replace(/[^\p{L}\p{N} ._()-]/gu, '').slice(-120) || 'Phone video';
    if (![...FILMS, ...MESHES].includes(extname(name).toLowerCase())) { const end = { 'video/quicktime': '.mov', 'video/mp4': '.mp4', 'video/3gpp': '.3gp', 'video/webm': '.webm' }[type]; if (end) name += end; }
    const whole = Number(req.headers['content-length']) || 0; let here = 0, told = 0;
    this.#set({ coming: { name, share: 0 } });
    const count = new Transform({ transform: (part: Buffer, _, next) => { here += part.length; if (whole && Date.now() - told > 300) { told = Date.now(); this.#set({ coming: { name, share: Math.min(1, here / whole) } }); } next(null, part); } });
    req.on('error', e => count.destroy(e)); req.on('close', () => { if (!req.complete) count.destroy(new Error('The connection broke off.')); });
    return (await this.#scans.add(name, req.pipe(count), width ?? undefined)).id;
  }

  #end(patch: Partial<PhoneState>) {
    if (!this.#server) return;
    if (this.#timer) clearInterval(this.#timer);
    this.#server.close(); this.#server.closeAllConnections(); this.#server = null; this.#timer = null;
    this.#set({ ...shut(), ...patch });
  }
  close(problem = ''): PhoneState { if (this.#server) this.#end({ problem }); else if (!problem && (this.#state.problem || this.#state.got)) this.#set(shut()); return this.#state; }
}
const WIDTH = 'That is not a width between two walls. Type it like 5\' 0 1/2" or 1525 mm, or leave it out.';
