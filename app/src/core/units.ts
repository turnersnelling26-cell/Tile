// Lengths are stored in millimetres everywhere in the app. Inches exist only in what the user types and reads.
export type Units = 'in' | 'mm';
export const MM_PER_IN = 25.4;

/** Rounds to a millionth of a millimetre, so 1/64 in (0.396875 mm) is stored exactly and sums stay tidy. */
export const tidy = (mm: number): number => {
  const r = Math.round(mm * 1e6) / 1e6;
  return r === 0 ? 0 : r; // no negative zero: JSON would not keep it
};
export const SQFT_MM2 = 304.8 ** 2;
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
  let total = 0, last = Infinity, inch = false;
  while (rest) {
    const m = PART.exec(rest);
    if (!m || last === 0) return null;
    const unit = m[2].toLowerCase();
    // A bare number after feet is inches: 5' 6. A bare fraction after inches belongs to them: 2'2"13/32, as a laser types it.
    const tail: boolean = !unit && inch && /^\d+\s*\/\s*\d+$/.test(m[1].trim()), size: number = unit ? TO_MM[unit] : last === 304.8 || tail ? 25.4 : TO_MM[units];
    if (size > last || size === last && !tail) return null; // "3 in 2 ft" or "3 4" is a typing mistake, not a sum
    total += parseNumber(m[1]) * size;
    inch = size === 25.4 && unit !== '';
    last = tail ? 0 : size; // nothing comes after that fraction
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

/** The size of a cut as it is marked on a tile: to the nearest 1/16 in or 1 mm. */
export const roundCut = (mm: number, units: Units): number => units === 'mm' ? Math.round(mm) : inches(Math.round(mm / MM_PER_IN * 16) / 16);
export const formatCut = (mm: number, units: Units, withUnit = true): string => formatLength(roundCut(mm, units), units, withUnit);

export function formatArea(mm2: number, units: Units): string {
  return units === 'mm' ? `${(mm2 / 1e6).toFixed(3)} m²` : `${(mm2 / SQFT_MM2).toFixed(2)} sq ft`;
}

/** A length to buy: feet or metres, to one or two decimals. */
export const formatRun = (mm: number, units: Units): string => units === 'mm' ? `${(mm / 1000).toFixed(2)} m` : `${(mm / 304.8).toFixed(1)} ft`;

/** A part of a floor in feet and inches to the nearest 1/4 in, "10 ft 1 1/4 in", or whole millimetres. To read, not to cut by. */
export function formatSpan(mm: number, units: Units): string {
  if (units === 'mm') return `${Math.round(mm)} mm`;
  const all = Math.round(mm / MM_PER_IN * 4) / 4, feet = Math.floor(all / 12), rest = all - feet * 12;
  return feet < 1 ? formatLength(inches(rest), 'in') : `${feet} ft${rest ? ` ${formatLength(inches(rest), 'in')}` : ''}`;
}

/** Reads "10.76 sq ft" or "1.2 m²" and returns mm², or null. A bare number is square feet or m², by the job's units. */
export function parseArea(text: string, units: Units): number | null {
  const m = /^(\d*\.?\d+|\d+\.)\s*(sq\.?\s*ft\.?|sqft|sf|ft2|ft²|m2|m²|sqm|sq\.?\s*m\.?|)$/i.exec(text.trim());
  if (!m) return null;
  const metric = m[2] ? /m/i.test(m[2]) : units === 'mm';
  return tidy(Number(m[1]) * (metric ? 1e6 : SQFT_MM2));
}

// Exact by definition: 1 in = 25.4 mm, 1 US gallon = 231 cu in.
const CU_IN = 0.016387064, LITRES: Record<string, number> = { '': 1, l: 1, litre: 1, litres: 1, liter: 1, liters: 1, ml: 0.001, cuin: CU_IN, cuft: CU_IN * 1728, gal: CU_IN * 231 };
/** Reads "0.22 cu ft", "2.5 gal" or "6 l" and returns litres, or null. A bare number is litres. */
export function parseVolume(text: string): number | null {
  const m = /^(\d*\.?\d+|\d+\.)\s*([a-z. ]*)$/i.exec(text.trim()), size = m && LITRES[m[2].toLowerCase().replace(/[. ]/g, '')];
  return m && size ? tidy(Number(m[1]) * size) : null;
}

/** An area as it is said, to the nearest whole square foot or tenth of a square metre: the lines of the price have the exact one. */
export const areaWords = (mm2: number, units: Units) => units === 'in' ? `about ${Math.max(1, Math.round(mm2 / SQFT_MM2))} sq ft` : `about ${Math.max(0.1, Math.round(mm2 / 1e5) / 10)} m²`;
