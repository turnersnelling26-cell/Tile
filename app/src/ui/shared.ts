// What belongs to the user and not to one job: the material library and the ratings of designs. With the app's server it is a file in the jobs folder,
// which every browser and the MCP tools see. Without one it stays in this browser. What a browser kept before is moved into the file, once.
import { atHome, hear, HomeError, readShared, writeShared } from './home.ts';

export type Shared<T> = {
  /** Fails, in words, when what is kept cannot be read. It is then left as it is. */ read: () => Promise<T>;
  /** Reads again before changing, so what another window did is kept. Fails when it cannot be saved. */ change: (how: (now: T) => T) => Promise<T>;
  /** Exactly what is kept, even when it cannot be read; null when there is nothing. */ text: () => Promise<string | null>;
  /** Starts again with nothing. The jobs folder keeps the old file under another name. */ clear: () => Promise<void>;
  /** Runs `heard` when another window or the assistant changes it. Returns how to stop. */ hear: (heard: () => void) => () => void;
};

/** `join` puts what this browser kept before into what is in the folder already. */
export function shared<T>(name: 'materials' | 'ratings' | 'usual' | 'ways' | 'brands' | 'favorites' | 'kiln' | 'learning' | 'gallery', key: string, none: () => T, parse: (text: string) => T, write: (what: T) => string, join: (here: T, brought: T) => T): Shared<T> {
  const read = (text: string | null) => text === null ? none() : parse(text);
  // One thing at a time, in the order it was asked for.
  let last: Promise<unknown> = Promise.resolve();
  const inLine = <R>(what: () => Promise<R>): Promise<R> => { const next = last.then(what, what); last = next.catch(() => {}); return next; };
  async function change(how: (now: T) => T): Promise<T> {
    for (let tries = 0; ; tries++) {
      const { text, rev } = await readShared(name), next = how(read(text));
      try { await writeShared(name, write(next), rev); return next; }
      catch (e) { if (!(e instanceof HomeError && e.status === 409) || tries > 5) throw e; }
    }
  }
  /** Whether there is a folder, with what this browser still had put into it. */
  async function home(): Promise<boolean> {
    if (!await atHome()) return false;
    const old = localStorage.getItem(key);
    if (old !== null) { const brought = parse(old); await change(now => join(now, brought)); putAway(old); }
    return true;
  }
  /** The browser's own copy stays, under a name that nothing reads. */
  const putAway = (old: string) => { localStorage.setItem(`${key}-moved`, old); localStorage.removeItem(key); };
  return {
    read: () => inLine(async () => read(await home() ? (await readShared(name)).text : localStorage.getItem(key))),
    change: how => inLine(async () => {
      if (await home()) return change(how);
      const next = how(read(localStorage.getItem(key)));
      localStorage.setItem(key, write(next));
      return next;
    }),
    text: () => inLine(async () => localStorage.getItem(key) ?? (await atHome() ? (await readShared(name)).text : null)),
    clear: () => inLine(async () => {
      const old = localStorage.getItem(key), there = await atHome();
      if (old !== null) { if (there) putAway(old); else localStorage.removeItem(key); }
      else if (there) await writeShared(name, write(none()), (await readShared(name)).rev);
    }),
    hear: heard => {
      const listen = (e: StorageEvent) => { if (e.key === key || e.key === null) heard(); };
      addEventListener('storage', listen);
      let on = true, stop = () => {};
      void atHome().then(there => { if (there && on) stop = hear(t => { if (t.type === 'back' || t.type === 'shared' && t.id === name) heard(); }); });
      return () => { on = false; stop(); removeEventListener('storage', listen); };
    },
  };
}
