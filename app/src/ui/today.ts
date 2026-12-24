/** The day it is where the user is, as job files write it: 2026-12-23. */
export const today = (): string => dayOf(new Date());
export const dayOf = (d: Date): string => [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-');
/** The same day in words, for a printed page. */
export const todayWords = (): string => new Date().toLocaleDateString('en-US', { dateStyle: 'long' });
