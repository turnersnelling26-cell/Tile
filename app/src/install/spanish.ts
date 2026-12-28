// The installer's sheets in Spanish, or in both languages. The finished English page is put into Spanish sentence by sentence with the phrase book
// (phrases.ts, phrasesAccess.ts, phrasesGlass.ts, phrasesMap.ts and phrasesPanels.ts), so that a drawing, a size and a number can never differ between the two. What the book lacks stays in English and is reported.
import type { Job } from '../core/job.ts';
import { escape } from '../make/cutfile.ts';
import { PHRASES } from './phrases.ts';
import { PHRASES_ACCESS } from './phrasesAccess.ts';
import { PHRASES_BOOK } from './phrasesBook.ts';
import { PHRASES_FLOOR } from './phrasesFloor.ts';
import { PHRASES_GLASS } from './phrasesGlass.ts';
import { PHRASES_MAP } from './phrasesMap.ts';
import { PHRASES_PANELS } from './phrasesPanels.ts';

/** English, Spanish, or Spanish with the English beside it. */
export type Speech = 'en' | 'es' | 'both';
export const SPEECH_WORDS: Record<Speech, string> = { en: 'English', es: 'Español', both: 'Español + English' };

const NUMBER = String.raw`(?:≈ )?[-−]?\d+(?:,\d{3})*(?:\.\d+| \d+\/\d+|\/\d+)?`, UNIT = 'sq ft|m²|in|mm|cm|ft|m|lb|kg|gal|litres|ml|l', SLOT = { '#': `(${NUMBER})`, '@': `(${NUMBER}(?: ?(?:${UNIT}|″|"))?)`, '*': '(.+?)', '~': '(.+?)' };
type Kind = keyof typeof SLOT;
type Phrase = { test: RegExp; kinds: Kind[]; /** The longest part without a slot: looked for first, which is much quicker. */ has: string; weight: number; es: string };
const quote = (s: string) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
const isSlot = (s: string): s is Kind => s === '#' || s === '@' || s === '*' || s === '~';

const BOOK: Phrase[] = `${PHRASES}${PHRASES_ACCESS}${PHRASES_BOOK}${PHRASES_FLOOR}${PHRASES_GLASS}${PHRASES_MAP}${PHRASES_PANELS}`.split('\n').filter(l => l.includes(' → ')).map((line): Phrase => {
  const [en, es] = line.split(' → '), bits = en.split(/([#@*~])/), plain = bits.filter(b => !isSlot(b));
  return { test: new RegExp(`^${bits.map(b => isSlot(b) ? SLOT[b] : quote(b)).join('')}$`), kinds: bits.filter(isSlot), has: plain.reduce((a, b) => b.length > a.length ? b : a, ''), weight: plain.join('').length, es };
}).sort((a, b) => b.weight - a.weight);
const WHOLE = new Map(BOOK.filter(p => !p.kinds.length).map(p => [p.has, p.es])), OPEN = BOOK.filter(p => p.kinds.length);

const MONTHS = 'January February March April May June July August September October November December'.split(' '), MESES = 'enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre'.split(' ');
const DAYS = 'Monday Tuesday Wednesday Thursday Friday Saturday Sunday'.split(' '), DIAS = 'lunes martes miércoles jueves viernes sábado domingo'.split(' ');
const DATE = new RegExp(`^(?:(${DAYS.join('|')}),?)?(?: ?(${MONTHS.join('|')}) (\\d+)(?:, (\\d{4}))?)?$`);
const date = (s: string): string | null => { const m = s ? DATE.exec(s) : null; return m && [m[1] ? DIAS[DAYS.indexOf(m[1])] : '', m[2] ? `${m[3]} de ${MESES[MONTHS.indexOf(m[2])]}${m[4] ? ` de ${m[4]}` : ''}` : ''].filter(Boolean).join(' ') + (s.endsWith(',') ? ',' : ''); };
/** A size keeps its number: only the word for the unit changes. */
const measure = (s: string) => s.replace(/(\d) ?in$/, '$1 pulg').replace(/sq ft$/, 'pies²').replace(/(\d) ft$/, '$1 pies').replace(/litres$/, 'litros');
const ONLY_SIZES = new RegExp(`^${NUMBER}(?: (?:${UNIT}))?$`), WORDS = /\p{L}{2}/u;

/** What people and makers named: products, item numbers, sources, the client. These stay as they are, unless the book knows them. */
function namesOf(job: Job): Set<string> {
  const out = new Set<string>(), keys = new Set(['name', 'maker', 'sku', 'lot', 'by', 'client', 'source', 'finish', 'text', 'url', 'product', 'metal', 'around']);
  const walk = (x: unknown, key = ''): void => { if (typeof x === 'string') { if (keys.has(key) && x.trim()) out.add(x.trim()); } else if (Array.isArray(x)) x.forEach(y => walk(y, key)); else if (x && typeof x === 'object') for (const [k, y] of Object.entries(x)) walk(y, k); };
  walk(job);
  // A sentence often leaves the size of a product off: “LevelQuik RS” for “LevelQuik RS, 50 lb bag”.
  for (const m of [...job.materials, ...job.parts]) { const short = m.name.split(', ')[0]; if (short.length > 6) out.add(short); }
  // And a sheet with several tiles of one series says only what tells them apart: “Twilight”.
  for (const m of job.materials) for (const part of m.name.split(', ')) if (part.length > 2) out.add(part);
  return out;
}

/** Labels of pieces, T1 to T5, and links. */
const LABELS = /^[A-Z]\d+(?:(?:, | to | and )[A-Z]\d+)*$/, LINK = /^https?:\S+$/, labels = (t: string) => t.replace(/\b([A-Z]\d+) to (?=[A-Z]\d)/g, '$1 a ').replace(/\b([A-Z]\d+) and (?=[A-Z]\d)/g, '$1 y ');

export type Translator = { (text: string): string; /** What stayed in English although it is not a name. */ left: Set<string> };
export function translator(job: Job): Translator {
  const names = namesOf(job), known = new Map<string, Said>(), left = new Set<string>();
  // A name with a comma, a colon or a number in it would be cut in two by a sentence round it, so one sign stands for it meanwhile.
  const hidden = [...names].filter(n => n.length > 3 && /[\d,.:;]/.test(n)).sort((a, b) => b.length - a.length), sign = (i: number) => String.fromCharCode(0xe000 + i);
  const hide = (s: string) => hidden.reduce((t, n, i) => t.includes(n) ? t.replaceAll(n, sign(i)) : t, s), show = (s: string) => s.replace(/[\ue000-\uf8ff]/g, c => hidden[c.charCodeAt(0) - 0xe000] ?? c);

  type Said = { text: string; /** The parts the book does not have. */ miss: string[] };
  const lost = (x: Said) => x.miss.reduce((n, m) => n + m.length, 0);
  /** One sentence, name or part of one. */
  function say(s: string, deep = 0): Said {
    const had = known.get(s);
    if (had) return had;
    const out = find(s, deep);
    known.set(s, out);
    return out;
  }
  function find(s: string, deep: number): Said {
    const bare = show(s), one = WHOLE.get(bare) ?? date(bare);
    if (one) return { text: one, miss: [] };
    if (ONLY_SIZES.test(bare)) return { text: measure(bare), miss: [] };
    if (!WORDS.test(bare) || LINK.test(bare) || LABELS.test(bare)) return { text: labels(bare), miss: [] };
    let best: Said = { text: bare, miss: [bare] };
    const better = (x: Said) => { if (lost(x) < lost(best)) best = x; return !best.miss.length; };
    if (deep < 8) {
      for (const t of new Set([s, bare])) for (const p of OPEN) {
        const m = t.includes(p.has) ? p.test.exec(t) : null;
        // A sign never stands for the end of one sentence and the start of the next: English would slip through unseen.
        if (!m || m.some((v, i) => i > 0 && /[\p{Ll}\d)%”][.!?] [\p{Lu}☐]/u.test(v))) continue;
        const count: Record<string, number> = {}, by = new Map<string, string>(), miss: string[] = [];
        p.kinds.forEach((k, i) => {
          const said = k === '*' ? say(m[i + 1], deep + 1) : { text: k === '~' ? labels(show(m[i + 1])) : measure(m[i + 1]), miss: [] };
          miss.push(...said.miss); count[k] = (count[k] ?? 0) + 1; by.set(k + count[k], said.text);
        });
        const next: Record<string, number> = {}, text = p.es.replace(/[#@*~]/g, k => { next[k] = (next[k] ?? 0) + 1; return by.get(k + next[k]) ?? ''; });
        if (better({ text, miss })) return best;
      }
      if (names.has(bare)) return { text: bare, miss: [] };
      if (/[.:]$/.test(s)) { const x = say(s.slice(0, -1), deep + 1); if (better({ text: x.text + s.at(-1), miss: x.miss })) return best; }
      // A list: every part of it by itself.
      for (const [by, join] of [['; ', '; '], [' + ', ' + '], [', ', ', '], [' and ', ' y ']]) if (s.includes(by)) {
        // “tile benches, curbs and sills” is one thing in a list of several.
        const own = s.split(by), parts: Said[] = [];
        for (let i = 0; i < own.length;) { let n = Math.min(4, own.length - i); while (n > 1 && !WHOLE.has(own.slice(i, i + n).join(by))) n--; parts.push(say(own.slice(i, i + n).join(by), deep + 1)); i += n; }
        if (better({ text: parts.map(x => x.text).join(join), miss: parts.flatMap(x => x.miss) })) return best;
      }
    }
    return names.has(bare) ? { text: bare, miss: [] } : best;
  }

  const put = ((raw: string) => {
    const [, before, body, after] = /^([\s\u00a0]*(?:[.,;:)] )?)([\s\S]*?)([\s\u00a0]*)$/.exec(raw)!;
    if (!WORDS.test(body)) return raw;
    // Sentence by sentence, taking as many together as the book has in one line (“No. 2 lumber” is not the end of one).
    const all = say(hide(body)), s = hide(body).split(/(?<=[\p{L}\d)%°”"²\ue000-\uf8ff][.!?:]) (?=[\p{Lu}\d“☐†\ue000-\uf8ff])/u), out: Said[] = [];
    if (all.miss.length) for (let i = 0; i < s.length;) {
      let n = Math.min(s.length - i, 4);
      while (n > 1 && say(s.slice(i, i + n).join(' ')).miss.length) n--;
      out.push(say(s.slice(i, i + n).join(' '))); i += n;
    }
    const said = all.miss.length && out.reduce((n, x) => n + lost(x), 0) < lost(all) ? { text: out.map(x => x.text).join(' '), miss: out.flatMap(x => x.miss) } : all;
    for (const m of said.miss) left.add(m);
    return before + said.text + after;
  }) as Translator;
  put.left = left;
  return put;
}

const plain = (s: string) => s.replace(/&nbsp;/g, '\u00a0').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&'), coded = (s: string) => escape(s).replace(/\u00a0/g, '&nbsp;');
/** Sizes and item numbers read the same in both languages, so the English is not said again. */
const same = (en: string, es: string) => en.split(/[,×()]| to /).every(x => !x.trim() || ONLY_SIZES.test(x.trim())) || es === en.replace(/, item /g, ', artículo ');
const NOTE = 'El programa tradujo esta hoja; todavía no la ha revisado un azulejero de habla hispana. Si algo no queda claro o no coincide con la hoja en inglés, pregunte antes de cortar. Los nombres de productos y lo que escribió el contratista quedan como están.';

/** A printed page of a job in the language asked for. `left` lists what is still in English. */
export function speak(html: string, job: Job, speech: Speech): { html: string; left: string[] } {
  if (speech === 'en') return { html, left: [] };
  const put = translator(job);
  let drawing = 0, style = false, title = false;
  const body = html.split(/(<[^>]*>)/).map(bit => {
    if (bit.startsWith('<')) {
      if (/^<svg/.test(bit)) drawing++; else if (bit === '</svg>') drawing--;
      if (/^<\/?style/.test(bit)) style = bit[1] !== '/'; if (/^<\/?title/.test(bit)) title = bit[1] !== '/';
      return bit;
    }
    if (style || !WORDS.test(bit)) return bit;
    const en = plain(bit), es = put(en);
    // A drawing has no room for a second language, nor has the name of the page.
    return es === en ? bit : speech === 'both' && !drawing && !title && !same(en.trim(), es.trim()) ? `${coded(es)} <span class="en" lang="en">${bit.trim()}</span> ` : coded(es);
  }).join('');
  const left = [...put.left], note = `<p class="bad" data-spanish="">${NOTE}${left.length ? ` ${left.length === 1 ? 'Una frase sigue' : `${left.length} frases siguen`} en inglés.` : ''}</p>`;
  return { html: body.replace('<html lang="en">', '<html lang="es">').replace('</style></head>', '.en { color: #5d676b; font-size: .86em; font-weight: 400; font-style: italic }</style></head>').replace(/<\/h1>/, `</h1>${note}`), left };
}
