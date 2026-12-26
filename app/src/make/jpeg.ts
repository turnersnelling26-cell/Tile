// Writes a picture as a JPEG (ITU-T T.81, baseline, no thinning of the colors), the same bytes wherever it runs. The app needs it because a browser's own writer differs from one version to the next, and Node has none.
const ZIGZAG = [0, 1, 8, 16, 9, 2, 3, 10, 17, 24, 32, 25, 18, 11, 4, 5, 12, 19, 26, 33, 40, 48, 41, 34, 27, 20, 13, 6, 7, 14, 21, 28, 35, 42, 49, 56, 57, 50, 43, 36, 29, 22, 15, 23, 30, 37, 44, 51, 58, 59, 52, 45, 38, 31, 39, 46, 53, 60, 61, 54, 47, 55, 62, 63];
// Tables K.1 to K.6 of the standard, which are examples that nearly every writer uses.
const LUMA = [16, 11, 10, 16, 24, 40, 51, 61, 12, 12, 14, 19, 26, 58, 60, 55, 14, 13, 16, 24, 40, 57, 69, 56, 14, 17, 22, 29, 51, 87, 80, 62, 18, 22, 37, 56, 68, 109, 103, 77, 24, 35, 55, 64, 81, 104, 113, 92, 49, 64, 78, 87, 103, 121, 120, 101, 72, 92, 95, 98, 112, 100, 103, 99];
const CHROMA = [17, 18, 24, 47, 99, 99, 99, 99, 18, 21, 26, 66, 99, 99, 99, 99, 24, 26, 56, 99, 99, 99, 99, 99, 47, 66, 99, 99, 99, 99, 99, 99, ...Array<number>(32).fill(99)];
const DC = [[[0, 1, 5, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]], [[0, 3, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0, 0, 0, 0, 0], [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]]];
const hex = (s: string) => s.match(/../g)!.map(x => parseInt(x, 16));
const AC = [[[0, 2, 1, 3, 3, 2, 4, 3, 5, 5, 4, 4, 0, 0, 1, 125], hex('01020300041105122131410613516107227114328191a1082342b1c11552d1f02433627282090a161718191a25262728292a3435363738393a434445464748494a535455565758595a636465666768696a737475767778797a838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae1e2e3e4e5e6e7e8e9eaf1f2f3f4f5f6f7f8f9fa')],
  [[0, 2, 1, 2, 4, 4, 3, 4, 7, 5, 4, 4, 0, 1, 2, 119], hex('0001020311040521310612415107617113223281081442 91a1b1c109233352f0156272d10a162434e125f11718191a262728292a35363738393a434445464748494a535455565758595a636465666768696a737475767778797a82838485868788898a92939495969798999aa2a3a4a5a6a7a8a9aab2b3b4b5b6b7b8b9bac2c3c4c5c6c7c8c9cad2d3d4d5d6d7d8d9dae2e3e4e5e6e7e8e9eaf2f3f4f5f6f7f8f9fa'.replace(' ', ''))]];
type Codes = { code: Uint16Array; long: Uint8Array };
function codesOf([counts, values]: number[][]): Codes { const code = new Uint16Array(256), long = new Uint8Array(256); let c = 0, k = 0; counts.forEach((n, i) => { for (let j = 0; j < n; j++) { code[values[k]] = c++; long[values[k++]] = i + 1; } c <<= 1; }); return { code, long }; }
const COS = Float32Array.from({ length: 64 }, (_, i) => Math.cos((2 * (i & 7) + 1) * (i >> 3) * Math.PI / 16) * (i >> 3 ? 0.5 : Math.SQRT1_2 / 2)); // [frequency * 8 + place]

/** `rgb` holds three bytes a pixel, row by row from the top. `quality` from 1 to 100, `dpi` as written into the file. */
export function jpeg(rgb: Uint8Array, w: number, h: number, quality = 92, dpi = 72): Uint8Array {
  let out = new Uint8Array(Math.max(4096, w * h >> 1)), at = 0, bits = 0, held = 0;
  const byte = (v: number) => { if (at === out.length) { const more = new Uint8Array(out.length * 2); more.set(out); out = more; } out[at++] = v; }, word = (v: number) => { byte(v >> 8); byte(v & 255); };
  const put = (v: number, n: number) => { held = held << n | v; bits += n; while (bits >= 8) { const b = held >> bits - 8 & 255; byte(b); if (b === 255) byte(0); bits -= 8; } held &= (1 << bits) - 1; };
  const scale = quality < 50 ? 5000 / quality : 200 - 2 * quality, tables = [LUMA, CHROMA].map(t => t.map(v => Math.min(255, Math.max(1, Math.floor((v * scale + 50) / 100)))));
  word(0xffd8); word(0xffe0); word(16); for (const c of 'JFIF\0') byte(c.charCodeAt(0)); word(0x0101); byte(1); word(Math.round(dpi)); word(Math.round(dpi)); word(0);
  tables.forEach((t, i) => { word(0xffdb); word(67); byte(i); for (const z of ZIGZAG) byte(t[z]); });
  word(0xffc0); word(17); byte(8); word(h); word(w); byte(3); for (let i = 0; i < 3; i++) { byte(i + 1); byte(0x11); byte(i ? 1 : 0); }
  [DC, AC].forEach((kind, k) => kind.forEach(([counts, values], i) => { word(0xffc4); word(19 + values.length); byte(k << 4 | i); counts.forEach(byte); values.forEach(byte); }));
  word(0xffda); word(12); byte(3); for (let i = 0; i < 3; i++) { byte(i + 1); byte(i ? 0x11 : 0); } byte(0); byte(63); byte(0);
  const dc = DC.map(codesOf), ac = AC.map(codesOf), last = [0, 0, 0], own = [0, 1, 2].map(() => new Float32Array(64)), half = new Float32Array(64), flat = new Int32Array(64);
  for (let y = 0; y < h; y += 8) for (let x = 0; x < w; x += 8) {
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const p = 3 * (Math.min(h - 1, y + j) * w + Math.min(w - 1, x + i)), r = rgb[p], g = rgb[p + 1], b = rgb[p + 2], k = j * 8 + i; own[0][k] = 0.299 * r + 0.587 * g + 0.114 * b - 128; own[1][k] = -0.168736 * r - 0.331264 * g + 0.5 * b; own[2][k] = 0.5 * r - 0.418688 * g - 0.081312 * b; }
    for (let c = 0; c < 3; c++) {
      const s = own[c], q = tables[c ? 1 : 0], codes = dc[c ? 1 : 0], more = ac[c ? 1 : 0];
      for (let j = 0; j < 8; j++) for (let u = 0; u < 8; u++) { let t = 0; for (let i = 0; i < 8; i++) t += s[j * 8 + i] * COS[u * 8 + i]; half[j * 8 + u] = t; }
      for (let u = 0; u < 8; u++) for (let v = 0; v < 8; v++) { let t = 0; for (let j = 0; j < 8; j++) t += half[j * 8 + u] * COS[v * 8 + j]; flat[v * 8 + u] = Math.round(t / q[v * 8 + u]); }
      const step = flat[0] - last[c]; last[c] = flat[0]; const size = 32 - Math.clz32(Math.abs(step)); put(codes.code[size], codes.long[size]); if (size) put(step > 0 ? step : step + (1 << size) - 1, size);
      let none = 0;
      for (let k = 1; k < 64; k++) { const v = flat[ZIGZAG[k]]; if (!v) { none++; continue; } while (none > 15) { put(more.code[0xf0], more.long[0xf0]); none -= 16; } const n = 32 - Math.clz32(Math.abs(v)), sign = none << 4 | n; put(more.code[sign], more.long[sign]); put(v > 0 ? v : v + (1 << n) - 1, n); none = 0; }
      if (none) put(more.code[0], more.long[0]);
    }
  }
  if (bits) put((1 << 8 - bits) - 1, 8 - bits);
  word(0xffd9); return out.slice(0, at);
}
/** The same as an address that can stand in a drawing or a page. */
export function dataUrl(bytes: Uint8Array, type = 'image/jpeg'): string { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000)); return `data:${type};base64,${btoa(s)}`; }
