// Room scans: a video, or a room-scan file of a phone app, is read by the Python program in scan/ while the user goes on working. One at a time, because each takes
// most of the PC. Everything stays on this PC:
//
//   jobs/_scans/<id>/film.<type>    what was given
//   jobs/_scans/<id>/scan.json      how far it is
//   jobs/_scans/<id>/result.json    the room, as scan/src/tilescan/scan.py writes it (core/scanned.ts)
//   jobs/_scans/<id>/*.jpg          pictures of the video, and of each wall straight on
import { spawn, type ChildProcess } from 'node:child_process';
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statfsSync, writeFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Transform, type Readable } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { StoreError } from './store.ts';

export const SCANS_FOLDER = '_scans';
const ROOT = fileURLToPath(new URL('../../', import.meta.url)), WINDOWS = process.platform === 'win32';
const PYTHON = join(ROOT, '.venv', ...WINDOWS ? ['Scripts', 'python.exe'] : ['bin', 'python']);
/** Said when Python or the program is not there. Everything else in the app works without it. */
const MISSING = `The part of Ceramic Studio that reads videos is not set up yet. It needs Python 3.11 or newer. Open a terminal in ${ROOT} and run: python -m venv .venv   and then: ${WINDOWS ? '.venv\\Scripts\\python.exe' : '.venv/bin/python'} -m pip install -e scan   Then read the video again.`;
export const FILMS = ['.mp4', '.mov', '.m4v', '.avi', '.mkv', '.webm', '.3gp'], MESHES = ['.obj', '.ply'];
/** An hour of phone video is less than this. */
const LARGEST = 8 * 1024 ** 3;
/** A video that would leave less than this free on the disk is not taken: the jobs need it. */
const ROOM = 2 * 1024 ** 3;
export type ScanState = { id: string; /** The file as the user knows it. */ name: string; at: string; kind: 'film' | 'mesh'; state: 'waiting' | 'reading' | 'done' | 'failed';
  stage: string; /** How much is done, 0 to 1. */ share: number; /** Why it failed, for a person. */ error: string; files: string[]; /** Width between the side walls in mm, measured by tape and sent along with it. */ width?: number };

export class Scans {
  readonly folder: string; readonly #tell: (id: string) => void; readonly #program: string[];
  readonly #largest: number; #all = new Map<string, ScanState>(); #running: { id: string; child: ChildProcess } | null = null; #closed = false;
  /** `program`: what to run in place of the scan, for tests. */
  constructor(jobs: string, tell: (id: string) => void, program?: string[], largest = LARGEST) {
    this.#largest = largest;    this.folder = join(jobs, SCANS_FOLDER); this.#tell = tell; this.#program = program ?? [PYTHON, '-m', 'tilescan'];
    if (existsSync(this.folder)) for (const id of readdirSync(this.folder)) try {
      const s = JSON.parse(readFileSync(join(this.folder, id, 'scan.json'), 'utf8')) as ScanState;
      // It was under way when the app stopped.
      this.#all.set(id, s.state === 'waiting' || s.state === 'reading' ? { ...s, state: 'failed', error: 'Ceramic Studio was closed before this was finished. Read it again.' } : s);
    } catch { /* not a scan */ }
  }
  list(): ScanState[] { return [...this.#all.values()].sort((a, b) => b.at.localeCompare(a.at)); }
  get(id: string): ScanState { const s = this.#all.get(id); if (!s) throw new StoreError(404, `There is no scan “${id}”.`); return s; }
  #set(id: string, patch: Partial<ScanState>): void {
    const s = { ...this.get(id), ...patch };
    this.#all.set(id, s);
    writeFileSync(join(this.folder, id, 'scan.json'), JSON.stringify(s, null, 1));
    this.#tell(id);
  }

  /** Keeps the file and puts it in the line. A film that is still arriving, which can take minutes from a phone, is not in the list yet. */
  async add(name: string, data: Readable, width?: number): Promise<ScanState> {
    const type = extname(name).toLowerCase(), kind = FILMS.includes(type) ? 'film' : MESHES.includes(type) ? 'mesh' : null;
    if (!kind) throw new StoreError(415, `“${name}” is not a video or a room scan that can be read. Videos: ${FILMS.join(' ')}. Room scans: ${MESHES.join(' ')}; phone apps can export those.`);
    this.#ready();
    const at = new Date().toISOString();
    let id = at.slice(0, 19).replace(/\D/g, '');
    while (this.#all.has(id) || existsSync(join(this.folder, id))) id = String(Number(id) + 1);
    const dir = join(this.folder, id), fresh: ScanState = { id, name: name.slice(0, 200), at, kind, state: 'waiting', stage: '', share: 0, error: '', files: [], ...width === undefined ? {} : { width } };
    mkdirSync(dir, { recursive: true });
    const largest = this.#largest, disk = statfsSync(dir), free = disk.bavail * disk.bsize - ROOM, most = Math.min(this.#largest, free); let size = 0;
    const limit = new Transform({ transform(part: Buffer, _, next) { size += part.length; next(size > most ? new StoreError(413, free < largest ? 'The disk is too full for this video. Remove scans that are no longer needed.' : 'That video is too large.') : null, part); } });
    try { await pipeline(data, limit, createWriteStream(join(dir, `film${type}`))); if (!size) throw new StoreError(400, 'The file is empty.'); }
    catch (e) { rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }); throw e; }
    this.#all.set(id, fresh);
    this.#set(id, {});
    this.#next();
    return this.get(id);
  }
  again(id: string): ScanState {
    const s = this.get(id);
    if (s.state === 'failed' || s.state === 'done') { this.#ready(); this.#set(id, { state: 'waiting', error: '', share: 0, stage: '' }); this.#next(); }
    return this.get(id);
  }
  remove(id: string): void {
    this.get(id); this.#all.delete(id);
    if (this.#running?.id === id) { this.#running.child.kill(); }
    rmSync(join(this.folder, id), { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
    this.#tell(id);
  }
  result(id: string): Buffer { this.get(id); const at = join(this.folder, id, 'result.json'); if (!existsSync(at)) throw new StoreError(404, 'This scan has no result yet.'); return readFileSync(at); }
  /** One of the pictures it made. */
  picture(id: string, name: string): Buffer { if (!this.get(id).files.includes(name)) throw new StoreError(404, 'There is no such picture.'); return readFileSync(join(this.folder, id, name)); }
  close(): void { this.#closed = true; this.#running?.child.kill(); }

  #ready(): void {
    if (!existsSync(this.#program[0])) throw new StoreError(501, MISSING);
  }
  #next(): void {
    if (this.#running || this.#closed) return;
    const s = this.list().filter(x => x.state === 'waiting').at(-1);
    if (!s) return;
    const dir = join(this.folder, s.id), film = readdirSync(dir).find(f => f.startsWith('film.'));
    for (const f of readdirSync(dir)) if (f.endsWith('.jpg') || f === 'result.json') rmSync(join(dir, f));
    const [program, ...first] = this.#program, child = spawn(program, [...first, join(dir, film ?? 'film'), '--out', join(dir, 'result.json'), '--pictures', dir, '--progress'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
    // On a rented server memory can run out. Then this ends, with a message, and not the app.
    if (process.platform === 'linux') try { writeFileSync(`/proc/${child.pid}/oom_score_adj`, '700'); } catch { /* it goes on without */ }
    this.#running = { id: s.id, child };
    this.#set(s.id, { state: 'reading', stage: 'follow' });
    let line = '', errors = '', said = '';
    child.stdout.setEncoding('utf8').on('data', (d: string) => {
      const parts = (line + d).split('\n'); line = parts.pop()!;
      for (const p of parts) if (p.startsWith('{') && this.#all.has(s.id)) try { const { stage, share, error } = JSON.parse(p) as { stage?: string; share?: number; error?: string }; if (error) said = error; else if (stage !== undefined && share !== undefined) this.#set(s.id, { stage, share }); } catch { /* not for us */ }
    });
    child.stderr.setEncoding('utf8').on('data', (d: string) => { errors = (errors + d).slice(-4000); });
    let ended = false;
    const end = (code: number | null, why = '') => {
      if (ended) return;
      ended = true; this.#running = null;
      if (this.#all.has(s.id) && !this.#closed) {
        const made = existsSync(join(dir, 'result.json'));
        if (code === 0 && made) this.#set(s.id, { state: 'done', share: 1, stage: '', files: readdirSync(dir).filter(f => f.endsWith('.jpg')) });
        else this.#set(s.id, { state: 'failed', error: why || said || (errors.includes('No module named') ? MISSING : `The video could not be read. ${errors.trim().split(/\r?\n/).at(-1) ?? ''}`.trim()) });
      }
      this.#next();
    };
    child.on('error', e => end(null, `The scan could not be started. ${e.message}`)); child.on('close', code => end(code));
  }
}
