// What the tool `accessible` takes, does and says: a shower and its bathroom beside the limits of the 2010 ADA Standards. The rules are in src/core/access.ts.
import { z } from 'zod';
import { ACCESS_KINDS, ACCESS_SOURCE, ACCESS_WORDS, accessOf, accessSum, type AccessKind } from '../src/core/access.ts';
import type { Job } from '../src/core/job.ts';
import { reachWords } from '../src/core/seatReach.ts';
import { accessWood } from '../src/install/accessSheet.ts';

export const accessTitle = 'Accessible bathroom';
export const accessAbout = 'For a client in a wheelchair, or one who wants to grow old in the house: compares the largest shower and the bathroom floor, doors, toilet and basin that are drawn with the 2010 ADA Standards, line by line: fits, does not fit and by how much, or not known and what to measure, with the tool that changes it. Without “shower” and “on” it only reads. With “shower” the job keeps the kind, and the installer’s package gets a sheet with the heights to build to. The limits are written for public places; a private house is normally not bound by them. Never tell the user that a bathroom “meets code” or “is ADA compliant” from this.';
export const accessShape = {
  shower: z.enum(Object.keys(ACCESS_KINDS) as [AccessKind, ...AccessKind[]]).optional().describe(`Which kind the client needs; ask them or their therapist. ${Object.entries(ACCESS_KINDS).map(([k, x]) => `${k}: ${x.name}. ${x.about}`).join(' ')}`),
  on: z.boolean().optional().describe('false: nobody asks for access in this job any more, and its sheet goes. true without “shower”: keeps the kind the drawing comes nearest to'),
  try: z.enum(Object.keys(ACCESS_KINDS) as [AccessKind, ...AccessKind[]]).optional().describe('Only compares with this kind and keeps nothing'),
};
export type AccessAsk = { [K in keyof typeof accessShape]?: z.infer<(typeof accessShape)[K]> };
/** Whether the call changes the job. Fails in words when it asks for two things at once. */
export function accessChanges(a: AccessAsk): boolean {
  if (a.on === false && a.shower) throw new Error('“on”: false takes access out of the job, so leave “shower” out.');
  if (a.try && (a.shower || a.on !== undefined)) throw new Error('“try” keeps nothing, so give it alone.');
  return a.shower !== undefined || a.on !== undefined;
}
export function withAccess(job: Job, a: AccessAsk): Job {
  if (!accessChanges(a)) return job;
  if (a.on === false) { const { access: _, ...rest } = job; return rest; }
  return { ...job, access: a.shower ?? accessOf(job).kind };
}
/** The answer, the most pressing first. */
export function accessSaid(job: Job, a: AccessAsk = {}): string {
  if (a.on === false) return 'Nobody asks for access in this job any more. Its sheet is out of the installer’s package.';
  const x = accessOf(job, a.try ?? job.access ?? null), k = ACCESS_KINDS[x.kind], wood = accessWood(job), kept = job.access === x.kind && !a.try;
  return [`${k.name}. ${k.about} ${kept ? 'Kept in the job, with a sheet in the installer’s package.' : `${x.chosen ? 'Only tried' : 'Nobody chose a kind yet; this is the one the drawing comes nearest to'}: nothing is kept. Ask the user which kind the client needs, then give it as “shower”.`}`,
    `${accessSum(x)}.`, ...x.lines.map(l => `- ${ACCESS_WORDS[l.state].toUpperCase()}: ${l.what}. ${l.here} Limit: ${l.limit} (${l.sections.join(', ')}).${l.fix ? ` ${l.fix}` : ''}${l.tool ? ` With: ${l.tool}.` : ''}`),
    ...reachWords(job, true),
    ...wood.length ? ['WOOD IN THE WALL', ...wood.map(t => `- ${t}`)] : [], 'NOT IN ANY DRAWING, to read on the product’s sheet or to try', ...x.asks.map(q => `- ${q.text} (${q.section})`),
    'SAY THIS TO THE USER', ...x.notes.map(t => `- ${t}`), `Source: ${ACCESS_SOURCE.name}, ${ACCESS_SOURCE.url}, read on ${ACCESS_SOURCE.read}.`].join('\n');
}
