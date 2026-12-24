// Lengths are stored in millimetres everywhere in the app. Inches exist only in what the user types and reads.
export type Units = 'in' | 'mm';
export const MM_PER_IN = 25.4;

/** Rounds to a millionth of a millimetre, so 1/64 in (0.396875 mm) is stored exactly and sums stay tidy. */
export const tidy = (mm: number): number => {
  const r = Math.round(mm * 1e6) / 1e6;
  return r === 0 ? 0 : r; // no negative zero: JSON would not keep it
};
export const inches = (n: number): number => tidy(n * MM_PER_IN);

const NUMBER = String.raw`(?:\d+\s*[-\s]\s*\d+\s*/\s*\d+|\d+\s*/\s*\d+|\d*\.\d+|\d+\.?)`;
const PART = new RegExp(String.raw`^(${NUMBER})\s*(mm|cm|m|in|inches|inch|ft|feet|foot|'|"|)\s*`, 'i');
const TO_MM: Record<string, number> = {
  mm: 1, cm: 10, m: 1000, in: 25.4, inch: 25.4, inches: 25.4, '"': 25.4, ft: 304.8, foot: 304.8, feet: 304.8, "'": 304.8,
};

function parseNumber(text: string): number {
  const fraction = /^(?:(\d+)\s*[-\s]\s*)?(\d+)\s*\/\s*(\d+)$/.exec(text.trim());
  if (!fraction) return Number(text);
  const [, whole, top, bottom] = fraction;
  return Number(whole ?? 0) + Number(top) / Number(bottom);
}

/** Reads "12 3/8", "5' 6 1/2\"", "120 mm" or "3.5" and returns millimetres, or null if it is not a length. */
export function parseLength(text: string, units: Units): number | null {
  let rest = text.trim().replace(/[′’]/g, "'").replace(/[″”]/g, '"');
  let sign = 1;
  if (/^[-−]/.test(rest)) { sign = -1; rest = rest.slice(1).trim(); }
  if (!rest) return null;
  let total = 0, last = Infinity;
  while (rest) {
    const m = PART.exec(rest);
    if (!m) return null;
    const unit = m[2].toLowerCase();
    // A bare number after feet is inches: 5' 6
    const size = unit ? TO_MM[unit] : last === 304.8 ? 25.4 : TO_MM[units];
    if (size >= last) return null; // "3 in 2 ft" or "3 4" is a typing mistake, not a sum
    total += parseNumber(m[1]) * size;
    last = size;
    rest = rest.slice(m[0].length);
  }
  return Number.isFinite(total) ? tidy(sign * total) : null;
}

/** Inches to the nearest 1/32 (marked with ≈ when that is not exact), or millimetres to 0.1. */
export function formatLength(mm: number, units: Units, withUnit = true): string {
  if (units === 'mm') {
    const r = Math.round(mm * 10) / 10;
    return `${Math.abs(r - mm) > 0.0005 ? '≈ ' : ''}${r === 0 ? 0 : r}${withUnit ? ' mm' : ''}`;
  }
  const total = Math.round(Math.abs(mm) / MM_PER_IN * 32);
  const approx = Math.abs(total * MM_PER_IN / 32 - Math.abs(mm)) > 0.0005 ? '≈ ' : '';
  const whole = Math.floor(total / 32);
  let top = total % 32, bottom = 32;
  while (top && top % 2 === 0) { top /= 2; bottom /= 2; }
  const body = top ? `${whole ? whole + ' ' : ''}${top}/${bottom}` : String(whole);
  return `${approx}${mm < 0 && total ? '-' : ''}${body}${withUnit ? ' in' : ''}`;
}

export function formatArea(mm2: number, units: Units): string {
  return units === 'mm' ? `${(mm2 / 1e6).toFixed(3)} m²` : `${(mm2 / 304.8 ** 2).toFixed(2)} sq ft`;
}
