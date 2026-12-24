// Turns a file the user brings (CSV, Excel, PDF) into tables of words, for core/brand.ts to read. The file is only looked at: nothing in it is run, and formulas and
// macros are not touched. A PDF has no tables, only words with places, so its columns are found from the empty strips between them.
import { extname } from 'node:path';
import { strFromU8, unzipSync } from 'fflate';
import type { Table } from '../../src/core/brand.ts';

/** What the user can do about it, in words. */
export class Unreadable extends Error {}
export const LISTS = ['.csv', '.tsv', '.txt', '.xlsx', '.xlsm', '.pdf'];
/** More than any price list has, and little enough to work with. */
const ROWS = 40000, COLUMNS = 60, UNPACKED = 200 * 1024 * 1024;

export async function readTables(name: string, data: Uint8Array): Promise<Table[]> {
  const type = extname(name).toLowerCase();
  if (!data.length) throw new Unreadable('The file is empty.');
  if (type === '.xls' || type === '.numbers' || type === '.ods') throw new Unreadable(`“${name}” is a kind of spreadsheet that cannot be read here. Open it, save it as .xlsx or CSV, and bring that.`);
  if (!LISTS.includes(type)) throw new Unreadable(`“${name}” is not a list that can be read. Bring a PDF, an Excel file (.xlsx) or a CSV file.`);
  const all = type === '.pdf' ? await pdfTables(data) : type.startsWith('.xls') ? xlsxTables(data) : [{ name: '', rows: csvRows(words(data)) }];
  const good = all.map(t => ({ name: t.name, rows: t.rows.filter(r => r.cells.some(c => c.trim())).slice(0, ROWS).map(r => ({ at: r.at, cells: r.cells.slice(0, COLUMNS).map(c => c.replace(/\s+/g, ' ').trim().slice(0, 500)) })) })).filter(t => t.rows.length > 1);
  if (!good.length) throw new Unreadable(type === '.pdf' ? 'This PDF has no words in it, only pictures of pages, as a scanner makes them. Ask the seller for the list as Excel, CSV or a PDF made from it.' : 'There is no table in this file.');
  return good;
}

/** Excel saves CSV in the old Windows letters unless told otherwise. */
function words(data: Uint8Array): string { if (data[0] === 0xff && data[1] === 0xfe) return new TextDecoder('utf-16le').decode(data); try { return new TextDecoder('utf-8', { fatal: true }).decode(data); } catch { return new TextDecoder('windows-1252').decode(data); } }

export function csvRows(text: string): Table['rows'] {
  const s = text.replace(/^\uFEFF/, '').replace(/^sep=(.)\r?\n/i, ''), head = s.split(/\r?\n/).slice(0, 30).join('\n').replace(/"[^"]*"/g, ''), mark = [',', ';', '\t', '|'].map(m => [m, head.split(m).length] as const).sort((a, b) => b[1] - a[1])[0][0];
  const rows: Table['rows'] = []; let row: string[] = [], cell = '', quoted = false, line = 1, from = 1;
  const end = () => { row.push(cell); cell = ''; }, next = () => { end(); rows.push({ at: `row ${from}`, cells: row }); row = []; from = line; };
  for (let i = 0; i < s.length; i++) {
    const c = s[i]; if (c === '\n') line++;
    if (quoted) { if (c !== '"') cell += c; else if (s[i + 1] === '"') { cell += '"'; i++; } else quoted = false; }
    // An inch mark inside a word (3" x 6") is not the beginning of a quoted cell.
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; } else if (c === mark) end(); else if (c === '\n') next(); else if (c !== '\r') cell += c;
  }
  if (cell || row.length) next();
  return rows;
}

const plain = (s: string) => s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(lt|gt|quot|apos|amp));/gi, (_, h, d, n) => h ? String.fromCodePoint(parseInt(h, 16)) : d ? String.fromCodePoint(+d) : ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' } as Record<string, string>)[n.toLowerCase()]).replace(/_x000D_/g, '');
const attr = (tag: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`).exec(tag)?.[1];
const texts = (xml: string) => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, '').matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map(m => plain(m[1])).join('');
export function xlsxTables(data: Uint8Array): Table[] {
  let files: Record<string, Uint8Array>, size = 0;
  try { files = unzipSync(data, { filter: f => { if (!/^xl\/(?:workbook|sharedStrings|styles|worksheets\/[^/]+|_rels\/workbook)\.xml(?:\.rels)?$/.test(f.name)) return false; size += f.originalSize; if (size > UNPACKED) throw new Unreadable('This workbook is too large to read.'); return true; } }); }
  catch (e) { if (e instanceof Unreadable) throw e; throw new Unreadable('This Excel file cannot be opened. It may be damaged or locked with a password: open it, save it as a new .xlsx or CSV file, and bring that.'); }
  const get = (n: string) => files[n] ? strFromU8(files[n]) : '', shared = [...get('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map(m => texts(m[1] ?? '')), styles = get('xl/styles.xml');
  const formats = new Map([...styles.matchAll(/<numFmt\s([^>]*)\/?>/g)].map(m => [Number(attr(m[1], 'numFmtId')), plain(attr(m[1], 'formatCode') ?? '')])), used = [.../<cellXfs[^>]*>([\s\S]*?)<\/cellXfs>/.exec(styles)?.[1].matchAll(/<xf\s([^>]*)>/g) ?? []].map(m => Number(attr(m[1], 'numFmtId') ?? 0));
  const shown = (v: string, style: number): string => {
    const n = Number(v), id = used[style] ?? 0, f = formats.get(id) ?? ''; if (!Number.isFinite(n)) return v;
    // Item numbers with zeros in front are often numbers that are only shown that way.
    if (/^0+$/.test(f) && f.length > 1) return String(Math.round(n)).padStart(f.length, '0');
    if (id >= 14 && id <= 22 || /[dy]/i.test(f.replace(/"[^"]*"|\[[^\]]*\]|\\./g, ''))) { const d = new Date(Math.round((n - 25569) * 864e5)); if (Number.isNaN(d.getTime())) return v; // Excel takes “3/8” for the eighth of March
      return id === 16 || /^d-mmm/i.test(f) ? `${d.getUTCMonth() + 1}/${d.getUTCDate()}` : d.toISOString().slice(0, 10); }
    return String(Number(n.toPrecision(12)));
  };
  const links = new Map([...get('xl/_rels/workbook.xml.rels').matchAll(/<Relationship\s([^>]*)\/?>/g)].map(m => [attr(m[1], 'Id'), attr(m[1], 'Target') ?? '']));
  return [...get('xl/workbook.xml').matchAll(/<sheet\s([^>]*)\/?>/g)].filter(m => !/hidden/i.test(attr(m[1], 'state') ?? '')).map(m => {
    const to = links.get(attr(m[1], 'r:id')) ?? '', xml = get(to.startsWith('/') ? to.slice(1) : `xl/${to}`), rows: Table['rows'] = []; let last = 0;
    for (const r of xml.matchAll(/<row\b([^>]*?)(?:\/>|>([\s\S]*?)<\/row>)/g)) {
      const n = Number(attr(r[1], 'r')) || last + 1, cells: string[] = []; last = n; if (rows.length > ROWS) break;
      let at = -1;
      for (const c of (r[2] ?? '').matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const name = /^[A-Z]+/.exec(attr(c[1], 'r') ?? '')?.[0], col = name ? [...name].reduce((t, l) => t * 26 + l.charCodeAt(0) - 64, 0) - 1 : at + 1; at = col; if (col >= COLUMNS) continue;
        const type = attr(c[1], 't'), v = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(c[2] ?? '')?.[1];
        cells[col] = type === 's' ? shared[Number(v)] ?? '' : type === 'inlineStr' ? texts(c[2] ?? '') : v === undefined || type === 'e' ? '' : type === 'str' ? plain(v) : type === 'b' ? (v === '1' ? 'yes' : 'no') : shown(v, Number(attr(c[1], 's') ?? 0));
      }
      rows.push({ at: `row ${n}`, cells: Array.from(cells, x => x ?? '') });
    }
    return { name: plain(attr(m[1], 'name') ?? ''), rows };
  });
}

type Word = { x: number; to: number; y: number; h: number; s: string };
export async function pdfTables(data: Uint8Array): Promise<Table[]> {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  let doc; try { doc = await getDocument({ data: new Uint8Array(data), disableFontFace: true, useSystemFonts: false, verbosity: 0 }).promise; }
  catch (e) { throw new Unreadable((e as Error).name === 'PasswordException' ? 'This PDF is locked with a password. Bring one without.' : 'This PDF cannot be opened. It may be damaged.'); }
  const pages: Word[][] = [];
  try {
    for (let n = 1; n <= doc.numPages && n <= 1500; n++) {
      const page = await doc.getPage(n), { items } = await page.getTextContent(), found: Word[] = [];
      for (const i of items) if ('str' in i && i.str.trim()) { const [a, b, , , x, y] = i.transform as number[]; if (Math.abs(b) > Math.abs(a) * 0.1) continue; // words that stand upright are not in a table
        found.push({ x, to: x + i.width, y, h: i.height || Math.abs(a), s: i.str }); }
      pages.push(found); page.cleanup();
    }
  } finally { await doc.loadingTask.destroy(); }
  return pageTables(pages);
}

/** Words that nearly touch, one cell of a line. */
type Run = Word & { words: Word[] };
type Line = Run[];
const joined = (words: Word[], size: number): Run => ({ ...words[0], words, to: Math.max(...words.map(w => w.to)), s: words.reduce((s, w, n) => { const gap = n ? w.x - words[n - 1].to : 0; return `${s}${n && gap > size * 0.12 && !/\s$/.test(s) && !/^\s/.test(w.s) ? ' ' : ''}${w.s}`; }, '') });
const middleSize = (found: Word[]) => found.map(w => w.h).sort((a, b) => a - b)[found.length >> 1] || 8;
function linesOf(found: Word[], size: number): Line[] {
  const lines: Word[][] = [];
  // “$ 12.79 $” is the end of one column and the beginning of the next.
  const single = found.flatMap(w => { const each = (w.to - w.x) / w.s.length, at = [0, ...[...w.s.matchAll(/(?<=\d\s*)\$/g)].map(m => m.index), w.s.length]; return at.slice(1).map((end, n) => ({ ...w, x: w.x + at[n] * each, to: w.x + (at[n] + w.s.slice(at[n], end).trimEnd().length) * each, s: w.s.slice(at[n], end) })); });
  for (const w of single.sort((a, b) => b.y - a.y || a.x - b.x)) { const l = lines.at(-1); if (l && Math.abs(l[0].y - w.y) < size * 0.45) l.push(w); else lines.push([w]); }
  return lines.map(l => { const out: Word[][] = []; for (const w of l.sort((a, b) => a.x - b.x)) { const p = out.at(-1); const open = p && /(?:\$|\d\s*["”]?\s*x)\s*$/i.test(p.at(-1)!.s) && /^\s*[\d.]/.test(w.s); // “$” stands away from its amount, and “12 x” from its 24
    const anew = p && /^\s*\$/.test(w.s) && /\d/.test(p.at(-1)!.s);
    if (p && !anew && w.x - p.at(-1)!.to < (open ? size * 6 : size * 0.75)) p.push(w); else out.push([w]); } return out.map(words => joined(words, size)); });
}
type Strip = [from: number, to: number];
/** Where one column ends and the next begins: strips that few lines of the table write in. */
function cutsOf(lines: Line[]): Strip[] {
  const table = lines.filter(r => r.length >= 3); if (table.length < 2) return [];
  const left = Math.floor(Math.min(...table.flat().map(w => w.x))), right = Math.ceil(Math.max(...table.flat().map(w => w.to))), ink = new Uint32Array(right - left + 2), few = Math.floor(table.length * 0.2);
  const write = (w: Word, n: number) => { for (let x = Math.floor(w.x) - left; x <= Math.ceil(w.to) - left; x++) ink[x] += n; };
  const strips = () => { const out: Strip[] = []; let from = -1; for (let x = 0; x < ink.length; x++) if (ink[x] <= few) { if (from < 0) from = x; } else { if (from > 0 && x - from >= 2) out.push([left + from, left + x]); from = -1; } return out; };
  for (const r of table) for (const w of r) write(w, 1);
  // A column that is seldom filled stands by itself in such a strip; a long text only reaches into it from the side.
  const wide = strips(); for (const r of table) for (const w of r) if (wide.some(([a, b]) => w.x > a + 1 && w.to < b - 1)) write(w, few + 1);
  return strips();
}
/** Two texts that nearly touch come as one, with a space: it is parted at the space that lies where the next column begins. Letters are not all alike wide, so that is only about right. */
function parted(w: Word, cuts: Strip[], size: number): Word[] {
  const next = cuts.find(([a, b]) => w.x < a && w.to > b + size * 0.5); if (!next) return [w];
  const [, b] = next, each = (w.to - w.x) / w.s.length, best = [...w.s.matchAll(/\s+(?=\S)/g)].map(m => ({ at: m.index, then: m.index + m[0].length })).filter(m => m.at > 0).map(m => ({ ...m, off: Math.abs(w.x + m.then * each - b) })).sort((p, q) => p.off - q.off)[0];
  return !best || best.off > size * 1.6 ? [w] : [{ ...w, to: Math.min(next[0], w.x + best.at * each), s: w.s.slice(0, best.at) }, ...parted({ ...w, x: b, s: w.s.slice(best.then) }, cuts.filter(c => c !== next), size)];
}
const cut = (r: Line, cuts: Strip[], size: number): string[] => {
  if (r.length === 1 && r[0].words.length === 1) return [r[0].s];
  const cells = Array<string>(cuts.length + 1).fill(''), put = (words: Word[]) => { const w = joined(words, size), mid = (w.x + w.to) / 2, at = cuts.findIndex(([a, b]) => mid < (a + b) / 2), k = at < 0 ? cuts.length : at; cells[k] = cells[k] ? `${cells[k]} ${w.s}` : w.s; };
  if (r.length === 1) return [r[0].s];
  // A long text can nearly touch the next column: it is parted where a word begins just behind a cut.
  for (const one of r) { const run = { ...one, words: one.words.flatMap(w => parted(w, cuts, size)) }; let from = 0; run.words.forEach((w, n) => { if (n && cuts.some(([a, b]) => run.words[n - 1].x < a && w.x > a && w.x < b + size * 0.3)) { put(run.words.slice(from, n)); from = n; } }); put(run.words.slice(from)); }
  return cells;
};
/** The pages of a document as tables. Pages laid out alike are one table; where the columns change, a new one begins. */
export function pageTables(pages: Word[][]): Table[] {
  const parts: { from: number; to: number; lines: { page: number; n: number; line: Line }[]; cuts: Strip[]; /** The most columns seen, so that a part does not lose them one by one. */ most: number }[] = [], size = middleSize(pages.flat());
  pages.forEach((found, k) => {
    if (!found.length) return;
    const lines = linesOf(found, size).map((line, n) => ({ page: k + 1, n: n + 1, line })), only = lines.map(l => l.line), last = parts.at(-1), few = only.filter(l => l.length >= 3).length < 3, own = cutsOf(only), both = last ? cutsOf([...last.lines.map(l => l.line), ...only]) : [];
    if (last && (few || both.length >= 0.85 * Math.max(last.most, own.length))) { last.lines.push(...lines); last.to = k + 1; if (!few) { last.cuts = both; last.most = Math.max(last.most, both.length); } }
    else parts.push({ from: k + 1, to: k + 1, lines, cuts: own, most: own.length });
  });
  return parts.map(p => ({ name: parts.length < 2 ? '' : p.from === p.to ? `Page ${p.from}` : `Pages ${p.from} to ${p.to}`, rows: twoPrices(p.lines.map(l => ({ at: `page ${l.page}, line ${l.n}`, cells: cut(l.line, p.cuts, size) }))) }));
}
/** Two prices beside each other, by the piece and by the square foot, can stand too close for a strip between them on every page: "$ 28.75 $ 15.07". */
export function twoPrices(rows: Table['rows']): Table['rows'] {
  const wide = rows.reduce((n, r) => Math.max(n, r.cells.length), 0), two = /^(\$\s*[\d,.]+)(?:\s+(?=\d)|\s*(?=\$))(\$?\s*[\d,.]+)$/, heads = /^(.*?\/\s*[^\s/]+)\s+(.*\/\s*[^\s/]+)$/;
  for (let c = wide - 1; c >= 0; c--) { const all = rows.filter(r => /^\$/.test(r.cells[c] ?? '')); if (all.length > 2 && all.filter(r => two.test(r.cells[c])).length > all.length / 2) rows = rows.map(r => { if (r.cells.length <= c) return r; const m = two.exec(r.cells[c]) ?? heads.exec(r.cells[c]); return { ...r, cells: r.cells.toSpliced(c, 1, ...m ? [m[1], m[2]] : [r.cells[c], '']) }; }); }
  return rows;
}
