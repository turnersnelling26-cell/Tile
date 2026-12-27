// Lighting typed in by a program: every wrong field told in one answer, with what is allowed, instead of one at a time as the job is read. The limits are those of job.ts, which has the last word.
import { newId, type Lighting } from './job.ts';

type Field = { from: number; to: number; says: string };
const LIGHT: Record<string, Field> = {
  daylight: { from: 0, to: 200000, says: 'lux from sky and windows; 400 is usual, 0 is night' }, daylightFromDeg: { from: -360, to: 360, says: 'where it comes from: 0 along x, 90 along y' },
  brightness: { from: 0.05, to: 20, says: 'exposure of the picture, 1 is usual' }, whiteBalance: { from: 2000, to: 10000, says: 'kelvin that looks neutral' },
}, LAMP: Record<string, Field> = {
  turnDeg: { from: -360, to: 360, says: 'degrees' }, lumens: { from: 0, to: 1e6, says: 'a recessed light has about 800' }, kelvin: { from: 1700, to: 20000, says: 'color: 2700 warm, 4000 neutral' }, beam: { from: 10, to: 110, says: 'degrees; makes it a round light' },
};
/** What people call these fields. */
const MEANT: Record<string, string> = { warmth: 'kelvin', temperature: 'kelvin', colortemperature: 'kelvin', cct: 'kelvin', color: 'kelvin', power: 'lumens', brightness: 'lumens', intensity: 'lumens', watts: 'lumens', output: 'lumens', position: 'at', place: 'at', location: 'at', width: 'size', diameter: 'size', angle: 'beam', beamangle: 'beam', rotation: 'turnDeg', exposure: 'brightness', sun: 'daylight', sky: 'daylight', window: 'throughWindow' };
const list = (f: Record<string, Field>) => Object.entries(f).map(([k, x]) => `${k} ${x.from} to ${x.to} (${x.says})`).join('; '), isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v), held = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const LIGHT_FIELDS = `Lighting has: ${list(LIGHT)}; throughWindow true or false; mood day, evening, graze or even, in place of all others; lamps, a list. Each lamp: at {x, y, z} in the room, z up; size [across, deep]; ${list(LAMP)}; name. Example: {"at": "lighting", "set": {"lamps": [{"name": "Shower light", "at": {"x": "30 in", "y": "-18 in", "z": "8 ft"}, "size": ["6 in", "6 in"], "lumens": 800, "kelvin": 2700, "beam": 60}]}}`;

/** Lamps with what can be filled in filled in, or everything that is wrong with what was typed. */
export function readLighting(values: Record<string, unknown>, was: Lighting): { values: Record<string, unknown>; wrong: string[] } {
  const wrong: string[] = [], unknown = (at: string, k: string, own: Record<string, unknown>) => { const hint = Object.hasOwn(MEANT, k.toLowerCase()) ? MEANT[k.toLowerCase()] : null; wrong.push(`${at}${k}: not a field${hint && hint !== k && Object.hasOwn(own, hint) ? `, meant is ${hint}` : ''}`); };
  const ranged = (at: string, k: string, v: unknown, f: Field) => { if (!isNum(v)) wrong.push(`${at}${k}: must be a number, ${f.from} to ${f.to}`); else if (v < f.from || v > f.to) wrong.push(`${at}${k}: ${v} is outside ${f.from} to ${f.to}`); };
  for (const [k, v] of Object.entries(values)) {
    if (Object.hasOwn(LIGHT, k)) ranged('', k, v, LIGHT[k]); else if (k === 'throughWindow') { if (typeof v !== 'boolean' && v !== null) wrong.push('throughWindow: must be true or false'); }
    else if (k !== 'lamps') unknown('', k, { ...LIGHT, throughWindow: 1, lamps: 1 });
  }
  if (!('lamps' in values)) return { values, wrong };
  if (!Array.isArray(values.lamps)) return { values, wrong: [...wrong, 'lamps: must be a list, and it takes the place of the lamps there were'] };
  const taken: string[] = [], lamps = values.lamps.map((x, i) => {
    const at = `lamps[${i}].`; if (!held(x)) { wrong.push(`lamps[${i}]: must be a lamp with its fields`); return x; }
    const old = was.lamps.find(l => l.id === x.id), lamp: Record<string, unknown> = { turnDeg: 0, name: `Lamp ${i + 1}`, ...old, ...x }; lamp.id ??= newId(String(lamp.name), taken); taken.push(String(lamp.id));
    for (const [k, v] of Object.entries(lamp)) {
      if (Object.hasOwn(LAMP, k)) { if (k !== 'beam' || v !== undefined && v !== null) ranged(at, k, v, LAMP[k]); }
      else if (k === 'at') { const bad = held(v) ? [...['x', 'y', 'z'].filter(a => !isNum(v[a])), ...Object.keys(v).filter(a => !['x', 'y', 'z'].includes(a))] : ['x', 'y', 'z']; if (bad.length) wrong.push(`${at}at: ${bad.join(', ')} not right; needs numbers or lengths for x, y and z`); }
      else if (k === 'size') { if (!Array.isArray(v) || v.length !== 2 || v.some(n => !isNum(n) || n < 1 || n > 10000)) wrong.push(`${at}size: must be two lengths, across and deep`); }
      else if (k === 'id' || k === 'name') { if (typeof v !== 'string') wrong.push(`${at}${k}: must be text`); } else unknown(at, k, { ...LAMP, at: 1, size: 1 });
    }
    const missing = ['at', 'size', 'lumens', 'kelvin'].filter(k => lamp[k] === undefined); if (missing.length) wrong.push(`lamps[${i}]: ${missing.join(', ')} missing`);
    return lamp;
  });
  return { values: { ...values, lamps }, wrong };
}
