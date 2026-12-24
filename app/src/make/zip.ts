// Several files in one, so that the browser saves them in one go. Nothing is made smaller. Follows PKWARE's description of the format (APPNOTE).
const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
export function crc32(data: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of data) c = TABLE[(c ^ b) & 255] ^ c >>> 8;
  return (c ^ 0xffffffff) >>> 0;
}
/** The same files always give the same bytes: no dates are kept. */
export function zip(files: { name: string; data: Uint8Array | string }[]): Uint8Array<ArrayBuffer> {
  const parts: Uint8Array[] = [], index: Uint8Array[] = [], text = new TextEncoder();
  let at = 0;
  const head = (signature: number, size: number, fields: [number, number, 2 | 4][]) => { const v = new DataView(new ArrayBuffer(size)); v.setUint32(0, signature, true); for (const [o, n, bytes] of fields) if (bytes === 2) v.setUint16(o, n, true); else v.setUint32(o, n, true); return new Uint8Array(v.buffer); };
  for (const f of files) {
    const name = text.encode(f.name), data = typeof f.data === 'string' ? text.encode(f.data) : f.data, crc = crc32(data), JAN_1980 = 0x21, UTF8 = 0x800;
    const local = head(0x04034b50, 30, [[4, 20, 2], [6, UTF8, 2], [12, JAN_1980, 2], [14, crc, 4], [18, data.length, 4], [22, data.length, 4], [26, name.length, 2]]);
    index.push(head(0x02014b50, 46, [[4, 20, 2], [6, 20, 2], [8, UTF8, 2], [14, JAN_1980, 2], [16, crc, 4], [20, data.length, 4], [24, data.length, 4], [28, name.length, 2], [42, at, 4]]), name);
    parts.push(local, name, data); at += local.length + name.length + data.length;
  }
  const long = index.reduce((s, p) => s + p.length, 0), all = [...parts, ...index, head(0x06054b50, 22, [[8, files.length, 2], [10, files.length, 2], [12, long, 4], [16, at, 4]])];
  const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0));
  let to = 0;
  for (const p of all) { out.set(p, to); to += p.length; }
  return out;
}
