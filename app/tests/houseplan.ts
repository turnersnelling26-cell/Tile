// A made-up house plan of known sizes, as a PDF: two baths, a kitchen, an entry and a slanted sunroom, with doors, fittings, dimensions and labels, as an architect draws them.
/** Real inches, y down, from the upper left corner of the house. Rooms are between the faces of their walls. */
export const ROOMS = {
  'Bath 1': { w: 60, h: 96, area: 60 * 66 }, // the tub takes 30 of its 96 in
  'Bath 2': { w: 99.5, h: 96, area: 99.5 * 96 },
  Kitchen: { w: 156, h: 144, area: 156 * 144 - 72 * 36 },
  Entry: { w: 84, h: 100.5, area: 84 * 100.5 - 30 * 24 },
};
export type PlanStyle = { /** Walls filled in, or drawn as two lines. */ filled: boolean; /** Paper inches in a foot. */ scale: number; note?: string };

export function housePlan({ filled, scale, note = `SCALE: ${scale === 0.25 ? '1/4' : scale === 0.125 ? '1/8' : scale}" = 1'-0"` }: PlanStyle, pages = 1): Buffer {
  const k = scale / 12 * 72, W = 24 * 72, H = 18 * 72, ox = 150, oy = 150, out: string[] = [], n = (v: number) => (Math.round(v * 1000) / 1000).toString(), X = (x: number) => n(ox + x * k), Y = (y: number) => n(H - oy - y * k);
  const line = (x0: number, y0: number, x1: number, y1: number) => out.push(`${X(x0)} ${Y(y0)} m ${X(x1)} ${Y(y1)} l S`);
  const box = (x: number, y: number, w: number, h: number, how = 'S') => out.push(`${X(x)} ${Y(y + h)} ${n(w * k)} ${n(h * k)} re ${how}`);
  const text = (x: number, y: number, s: string, size = 9) => out.push(`BT /F1 ${size} Tf ${n(Number(X(x)) - s.length * size * 0.28)} ${Y(y)} Td (${s.replace(/([()\\])/g, '\\$1')}) Tj ET`);
  const T = 4.5, wall = (x: number, y: number, w: number, h: number) => { if (filled) box(x, y, w, h, 'f'); else box(x, y, w, h); };
  /** Hinge, which way the leaf stands open, and which way it closes. */
  const door = (hx: number, hy: number, leaf: [number, number], shut: [number, number], r: number) => {
    line(hx, hy, hx + leaf[0] * r, hy + leaf[1] * r); const c = 0.5523 * r, p = (a: number, b: number) => `${X(hx + leaf[0] * a + shut[0] * b)} ${Y(hy + leaf[1] * a + shut[1] * b)}`;
    out.push(`${p(r, 0)} m ${p(r, c)} ${p(c, r)} ${p(0, r)} c S`);
  };
  out.push('0.6 w 0 g 0 G');
  // Bath 1: 0..60 by 0..96; Bath 2 to its right: 64.5..164; the kitchen under them: 0..156 by 100.5..244.5; the entry right of it: 160.5..244.5 by 100.5..201.
  wall(-T, -T, 164 + 2 * T, T); wall(-T, 0, T, 244.5); wall(60, 0, T, 96); wall(164, 0, T, 96);
  // Between baths and kitchen, with two doors into the baths: 8..38 and 70..102.
  wall(-T, 96, 12.5, T); wall(38, 96, 32, T); wall(102, 96, 142.5 + T + 4.5, T);
  wall(-T, 244.5, 160.5 + 2 * T, T); wall(156, 100.5, T, 20); wall(156, 156.5, T, 88); // an opening of 36 without a door
  wall(244.5, 100.5, T, 100.5); wall(160.5, 201, 24, T); wall(220.5, 201, 24 + T, T); // the front door: 184.5..220.5
  door(8, 96, [0, -1], [1, 0], 30); door(70, 96, [0, -1], [1, 0], 32); door(184.5, 201, [0, -1], [1, 0], 36);
  if (filled) { line(8, 96, 38, 96); line(70, 96, 102, 96); } // some draw the threshold
  // Fittings: a tub, toilets, vanities, an island and counters are only lines.
  box(0, 0, 60, 30); box(3, 3, 54, 24); box(40, 60, 20, 8); out.push(`${X(44)} ${Y(64)} 12 0 360 re n`.replace(/.*/, '')); box(142, 40, 22, 36); box(66, 40, 8, 20);
  box(48, 156, 72, 36); box(220.5, 100.5, 24, 30);
  for (let i = 0; i < 5; i++) line(48 + i * 4, 156, 48 + i * 4 + 3, 158);
  text(28, 48, 'BATH 1'); text(28, 56, `5'-0" x 8'-0"`, 7); text(108, 60, 'BATH 2'); text(108, 68, `8'-3 1/2" x 8'-0"`, 7); text(80, 215, 'KITCHEN'); text(80, 223, `13'-0" x 12'-0"`, 7); text(200, 150, 'ENTRY');
  // Dimensions outside, and a title.
  line(-T, -30, 168.5, -30); line(-T, -34, -T, -26); line(168.5, -34, 168.5, -26); text(80, -33, `14'-5"`, 7); text(120, 290, 'FIRST FLOOR PLAN', 14); text(120, 302, note);
  // A room with a slanted wall, to trace by hand.
  out.push(`${X(300)} ${Y(0)} m ${X(420)} ${Y(0)} l ${X(420)} ${Y(72)} l ${X(360)} ${Y(120)} l ${X(300)} ${Y(120)} l h S`); text(350, 60, 'SUNROOM');
  const body = out.filter(Boolean).join('\n'), kids = Array.from({ length: pages }, (_, i) => `${5 + i} 0 R`).join(' ');
  const objects = ['<< /Type /Catalog /Pages 2 0 R >>', `<< /Type /Pages /Kids [${kids}] /Count ${pages} >>`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>', `<< /Length ${body.length} >>\nstream\n${body}\nendstream`, ...Array.from({ length: pages }, () => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 3 0 R >> >> >>`)];
  let file = '%PDF-1.4\n'; const at = objects.map((o, i) => { const here = file.length; file += `${i + 1} 0 obj\n${o}\nendobj\n`; return here; }), xref = file.length;
  file += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${at.map(a => `${String(a).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(file, 'latin1');
}
/** Where on the sheet (points, y down) a place of the house is. */
export const onSheet = (x: number, y: number, scale: number): [number, number] => [150 + x * scale / 12 * 72, 150 + y * scale / 12 * 72];
