// The geometric designs that are not lattices of rounds or stars: fans, rays, peaks, a key border and one large disc. See geoArt.ts.
import { arc, areaOf, box, clip, clipAll, fit, frame, grown, polar, round, run, sector, swap, times, type P, type Piece } from './geoArt.ts';

// ---------------------------------------------------------------- roman
export function meander(w: number, h: number): Piece[] {
  // The key is 5 units high and 6 long. The bands beside it take up what whole octagons leave.
  const unit = Math.min(1.25, Math.max(0.85, Math.min(w, h) / 50)), t = 5 * unit, edge = 1.2, { nx, ny, sx, sy, b, w: vw, h: vh } = fit(w, h, { m: Math.min(9 * grown(w, h, 1.2), Math.min(w, h) / 6), b: [t + edge + 1.2, t + edge + 4.2] }), X = vw / 2 - b, Y = vh / 2 - b, rest = b - t, a = rest * 0.45, out: Piece[] = [];
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const x = -X + (i + 0.5) * sx, y = -Y + (j + 0.5) * sy, c = 0.23, at = (u: number, v: number): P => [x + u * sx, y + v * sy];
    out.push({ s: (i + j) % 2 ? 'travertine' : 'crema', p: [at(-0.5 + c, -0.5), at(0.5 - c, -0.5), at(0.5, -0.5 + c), at(0.5, 0.5 - c), at(0.5 - c, 0.5), at(-0.5 + c, 0.5), at(-0.5, 0.5 - c), at(-0.5, -0.5 + c)] });
  }
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = -X + i * sx, y = -Y + j * sy, c = 0.23; out.push({ s: (i + j) % 2 ? 'nero' : 'rosso', p: [[x - c * sx, y], [x, y - c * sy], [x + c * sx, y], [x, y + c * sy]] }); }
  const key = run(vw / 2 - a, vh / 2 - a, t, 6 * unit, at => {
    const bar = (s: string, u0: number, v0: number, u1: number, v1: number): Piece => ({ s, p: [at(u0 / 6, v0 / 5), at(u1 / 6, v0 / 5), at(u1 / 6, v1 / 5), at(u0 / 6, v1 / 5)] });
    return [bar('nero', 0, 4, 6, 5), bar('nero', 0, 0, 1, 4), bar('nero', 1, 0, 5, 1), bar('nero', 4, 1, 5, 3), bar('nero', 2, 2, 4, 3), bar('calacatta', 1, 1, 4, 2), bar('calacatta', 1, 2, 2, 3), bar('calacatta', 1, 3, 5, 4), bar('calacatta', 5, 0, 6, 4)];
  }, at => {
    // The line at the foot of the key turns the corner here, round a red square.
    const bar = (s: string, u0: number, v0: number, u1: number, v1: number): Piece => ({ s, p: [at(u0 / 5, v0 / 5), at(u1 / 5, v0 / 5), at(u1 / 5, v1 / 5), at(u0 / 5, v1 / 5)] });
    return [bar('nero', 0, 0, 4, 1), bar('nero', 4, 0, 5, 4), bar('nero', 1, 4, 5, 5), bar('nero', 0, 1, 1, 5), bar('calacatta', 1, 1, 3, 2), bar('calacatta', 3, 1, 4, 3), bar('calacatta', 2, 3, 4, 4), bar('calacatta', 1, 2, 2, 4), bar('rosso', 2, 2, 3, 3)];
  });
  return [...clipAll(out, X, Y), ...frame(vw / 2, vh / 2, a, 'travertine'), ...key, ...frame(X + rest - a, Y + rest - a, rest - a, 'travertine')];
}

// ---------------------------------------------------------------- deco
export function fans(w: number, h: number): Piece[] {
  // Neighbors in a row overlap a little, so the valley between two is a real angle and not a needle; the next row begins exactly in that valley.
  const A = 0.94, D = Math.sqrt(1 - A * A), pitch = 1 - D, { nx, ny, sx, sy, b, w: vw, h: vh } = fit(w, h, { m: Math.min(10.5 * grown(w, h), Math.min(w, h) / 4), b: [1.8, 5], wide: n => 2 * A * n, tall: n => 1 + pitch * (n - 1) }), X = vw / 2 - b, Y = vh / 2 - b, ky = sy / sx, R = sx, out: Piece[] = [];
  const top = -Y / ky;
  // The ground above the first row is jointed at the top of each fan, where it is narrowest.
  out.push(...times(nx + 1, i => ({ s: 'nero', p: clip(box(-X + 2 * A * R * (i - 0.5), top, -X + 2 * A * R * (i + 0.5), top + R), -X, top, X, -top) })));
  for (let j = 0; j < ny; j++) for (let i = 0; i <= nx - (j % 2 ? 0 : 1); i++) {
    const c: P = [-X + A * R * (2 * i + (j % 2 ? 0 : 1)), top + R + j * pitch * R], one: Piece[] = [], x0 = Math.max(-X, c[0] - A * R), x1 = Math.min(X, c[0] + A * R), last = j === ny - 1,
      // The fans below hide the first and last 24 degrees. The lowest row shows them, and has a rib more on each side.
      ends = [...(last ? [168] : []), last ? 203.5 : 168, ...times(8, n => 218.3 + 14.77 * n), last ? 336.5 : 372, ...(last ? [372] : [])];
    for (let k = 0; k + 1 < ends.length; k++) one.push({ s: (k + (last ? 1 : 0)) % 2 ? 'jade' : 'verde', p: sector(c, 0.36 * R, 0.8 * R, ends[k], ends[k + 1]) });
    one.push(...[[165, 217], [217, 252], [252, 288], [288, 323], [323, 375]].map(([a, z]) => ({ s: 'calacatta', p: sector(c, 0.8 * R, R, a, z) })), { s: 'travertine', p: round(c, 0.36 * R) });
    out.push(...one.map(q => ({ s: q.s, p: clip(q.p, x0, top, x1, -top) })));
  }
  return [...out.filter(q => q.p.length > 2 && areaOf(q.p) > 0.05).map(q => ({ s: q.s, p: q.p.map(([x, y]): P => [x, y * ky]) })), ...frame(X + 0.8, Y + 0.8, 0.8, 'calacatta'), ...frame(vw / 2, vh / 2, b - 0.8, 'nero')];
}

export function sunrise(w: number, h: number): Piece[] {
  const b = Math.min(3.4, Math.max(2.2, Math.min(w, h) * 0.045)), X = w / 2 - b, Y = h / 2 - b, f: P = [-0.3 * X, Y], out: Piece[] = [], small = Math.min(w, h), r0 = Math.max(5, Math.min(9, 0.14 * small)), split = 2.6 * r0;
  const angle = (p: P) => { const a = Math.atan2(p[1] - f[1], p[0] - f[0]) * 180 / Math.PI; return a <= 0 ? a + 360 : a; };
  // A ray begins and ends exactly in each corner, so none is cut across one.
  const stops = [180, angle([-X, -Y]), angle([X, -Y]), 360], rays = stops.slice(1).flatMap((to, i) => { const n = Math.max(1, Math.round((to - stops[i]) / 11.5)); return times(n, k => [stops[i] + (to - stops[i]) * k / n, stops[i] + (to - stops[i]) * (k + 1) / n]); });
  const reach = (a: number) => { const u = Math.cos(a * Math.PI / 180), v = Math.sin(a * Math.PI / 180); return Math.min(u > 1e-9 ? (X - f[0]) / u : u < -1e-9 ? (-X - f[0]) / u : Infinity, v < -1e-9 ? 2 * Y / -v : Infinity); };
  const ray = (a: number, z: number, from: number, step: number, tone: (r: number) => string) => {
    const least = Math.min(reach(a), reach(z)), n = Math.max(1, Math.round((least - from) / step)), at = times(n, k => from + (least - from) * k / n);
    at.forEach((r, k) => out.push({ s: tone(r), p: k + 1 < n ? sector(f, r, at[k + 1], a, z) : clip([polar(f, 4 * (X + Y), a), polar(f, 4 * (X + Y), z), ...arc(f, r, a, z).reverse()], -X, -Y, X, Y) }));
  };
  const STEP = [0, 2, 1, 3, 1, 2], TONES = ['giallo', 'crema', 'travertine', 'emperador', 'nero'];
  rays.forEach(([a, z], i) => {
    const m = (a + z) / 2;
    // A ray that soon meets the edge stays whole: its end would be a scrap.
    if (Math.min(reach(a), reach(z)) < split + 4) return void out.push({ s: i % 2 ? 'nero' : 'giallo', p: clip([polar(f, 4 * (X + Y), a), polar(f, 4 * (X + Y), z), ...arc(f, r0, a, z).reverse()], -X, -Y, X, Y) });
    out.push({ s: i % 2 ? 'nero' : 'giallo', p: sector(f, r0, split, a, z) });
    [[a, m], [m, z]].forEach(([p, q], k) => {
      const n = 2 * i + k, far = (Math.hypot(X, 2 * Y) - split) / 4.4, light = n % 2;
      // Every other ray is dark from the start; the pale ones step down in tone, each at another height, like a skyline.
      ray(p, q, split, 7.5 + (n % 3), r => light ? 'nero' : TONES[Math.min(3, Math.max(0, Math.floor((r - split) / far + STEP[(n / 2) % 6] * 0.34)))]);
    });
  });
  out.push(...rays.map(([a, z]) => ({ s: 'calacatta', p: sector(f, r0 * 0.72, r0, a, z) })), { s: 'giallo', p: sector(f, 0, r0 * 0.72, 180, 270) }, { s: 'giallo', p: sector(f, 0, r0 * 0.72, 270, 360) });
  return [...out, ...frame(X + 0.9, Y + 0.9, 0.9, 'giallo'), ...frame(w / 2, h / 2, b - 0.9, 'nero')];
}

// ---------------------------------------------------------------- modern
export function flame(w: number, h: number): Piece[] {
  const { nx, ny, sx, sy, b, w: vw, h: vh } = fit(w, h, { m: Math.min(4.2 * grown(w, h), Math.min(w, h) / 8), b: [1.6, 4.2] }), X = vw / 2 - b, Y = vh / 2 - b, out: Piece[] = [], TONES = ['nero', 'ocean', 'macaubas', 'carrara', 'calacatta', 'travertine', 'emperador'];
  // How far the line of peaks has climbed at each joint between columns: tall, short, short, tall.
  const line = [1]; for (let leg = 0, up = 1; line.length <= nx; leg++, up = -up) for (let k = 0; k < [3, 2, 2, 4, 3, 2][leg % 6]; k++) line.push(line.at(-1)! + up);
  for (let i = 0; i < nx; i++) for (let k = -12; k < ny + 12; k++) {
    const at = (e: number, v: number): P => [-X + (i + e) * sx, -Y + (k + v - line[i + e]) * sy], p = clip([at(0, 0), at(1, 0), at(1, 1), at(0, 1)], -X, -Y, X, Y);
    if (p.length > 2 && areaOf(p) > 0.05) out.push({ s: TONES[((k % 7) + 7) % 7], p });
  }
  return [...out, ...frame(vw / 2, vh / 2, b, 'nero')];
}

export function eclipse(w: number, h: number): Piece[] {
  if (h > 1.25 * w) return swap(eclipse(h, w));
  const b = 1.5, X = w / 2 - b, Y = h / 2 - b, R = Math.min(0.365 * Math.min(2 * X, 2 * Y) * (w > 1.6 * h ? 1.08 : 1), 40), c: P = [w > 1.25 * h ? -0.3 * X : -0.16 * X, 0.07 * Y], out: Piece[] = [], disc = round(c, R);
  // Courses of three heights. They are laid out from the disc, so that its top and foot always fall well inside a course.
  const n = Math.max(3, Math.round(R / 2.1 / grown(w, h, 1.3))), inner = 2 * R / (n - 0.9), ys: number[] = times(n, k => c[1] - R + inner * (k + 0.05 + 0.45));
  if (Y - ys.at(-1)! < 0.65 * inner) ys.pop(); // the last course would be a strip
  const fill = (from: number, to: number) => { const k = Math.max(1, Math.round((to - from) / inner)); return times(k, i => from + (to - from) * (i + 1) / k); };
  const lines = [-Y, ...fill(-Y, ys[0]), ...ys.slice(1), ...fill(ys.at(-1)!, Y)], count = lines.length - 1, WALL = ['calacatta', 'carrara', 'bardiglio', 'macaubas', 'ocean', 'nero'], DISC = ['nero', 'emperador', 'terracotta', 'travertine', 'crema', 'calacatta'];
  // The wall goes from pale to dark on the way down and the disc from dark to pale, cool against warm, so its edge shows at every height.
  const tone = (k: number, inside: boolean) => (inside ? DISC : WALL)[Math.min(5, Math.floor(6 * (k + 0.5) / count))];
  for (let k = 0; k < count; k++) {
    const y0 = lines[k], y1 = lines[k + 1], long = [9.6, 11.2, 8.2][k % 3], m = Math.max(3, Math.round(2 * X / long)), step = 2 * X / m, shift = k % 2 ? 0.5 : 0;
    const cuts = [-X, ...times(m, i => -X + (i + 1 - shift) * step).filter(x => x > -X + 1 && x < X - 1), X];
    // No joint ends near the edge of the disc: it would leave a splinter there.
    const edges = [y0, y1].flatMap(y => { const d = R * R - (y - c[1]) ** 2; return d > 0 ? [c[0] - Math.sqrt(d), c[0] + Math.sqrt(d)] : []; }), clear = cuts.filter((x, i) => !i || i === cuts.length - 1 || edges.every(e => Math.abs(e - x) > 1.6));
    clear.slice(1).forEach((x, i) => out.push({ s: tone(k, false), p: box(clear[i], y0, x, y1) }));
    if (y1 > c[1] - R && y0 < c[1] + R) clear.slice(1).forEach((x, i) => { const p = clip(disc, clear[i], y0, x, y1); if (p.length > 2 && areaOf(p) > 0.05) out.push({ s: tone(k, true), p }); });
  }
  return [...out, ...frame(w / 2, h / 2, b, 'nero')];
}
