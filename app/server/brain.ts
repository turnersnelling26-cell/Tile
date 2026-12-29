// The second process of an app at a web address: it runs the tools of people's assistants (webMcp.ts), so that a long piece of work there leaves the app quick for
// everybody else. It is started when the first question comes, and again when it has stopped.
import { spawn, type ChildProcess } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export class Brain {
  readonly #env: () => Record<string, string>; #child: ChildProcess | null = null; #port: Promise<number> | null = null; #closed = false;
  /** `url`: where it finds the app on this machine. */
  constructor(jobs: string, site: string, url: () => string) { this.#env = () => ({ TILE_JOBS: jobs, TILE_SITE: site, TILE_AT: url() }); }
  /** Where it listens on this machine. */
  port(): Promise<number> {
    if (this.#closed) return Promise.reject(new Error('Ceramic Studio is stopping.'));
    return this.#port ??= new Promise<number>((done, fail) => {
      const child = this.#child = spawn(process.execPath, [fileURLToPath(new URL('./webMcp.ts', import.meta.url))], { env: { ...process.env, ...this.#env() }, stdio: ['pipe', 'pipe', 'inherit'], windowsHide: true });
      let said = ''; child.stdout!.setEncoding('utf8').on('data', (d: string) => { said += d; const n = /^port (\d+)$/m.exec(said); if (n) done(Number(n[1])); });
      const ended = () => { if (this.#child === child) { this.#child = null; this.#port = null; } fail(new Error('The part for assistants could not start.')); };
      child.on('error', ended); child.on('exit', ended); child.stdin!.on('error', () => {});
    });
  }
  /** It stops by itself when its input ends. */
  close(): void { this.#closed = true; this.#child?.stdin?.end(); }
}
