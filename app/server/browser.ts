// The browser without a window that takes pictures (eyes.ts) and prints papers (press.ts).
import { chromium, type Browser } from 'playwright-core';

/** A rented server has no graphics card: Chrome then draws 3D by itself, which it does only when it is told to. Pictures of customers are opened in there, so it stays in its own sandbox where the server allows that. */
const args = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'], first = (e: unknown) => String((e as Error).message).split('\n')[0];
const onServer = () => chromium.launch({ channel: 'chrome', args, chromiumSandbox: true }).catch((e: unknown) => { console.error(`Chrome does not start in its sandbox here, and is tried without: ${first(e)}`); return chromium.launch({ channel: 'chrome', args }); });
/** `what` could not be made without it. */
export const hiddenBrowser = (what: string): Promise<Browser> => process.env.TILE_SITE ? onServer().catch((e: Error) => { console.error(e.message); throw new Error(`${what} Chrome on the server, and it could not be started.`); })
  : chromium.launch({ channel: 'msedge' }).catch(() => chromium.launch({ channel: 'chrome' })).catch(() => { throw new Error(`${what} Edge or Chrome on this PC, and neither could be started.`); });
