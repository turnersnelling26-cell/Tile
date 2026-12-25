import type { Listed } from '../../server/store.ts';

/** Wants a picture: it has none, or its job was changed after it was made. The app sends one a moment after each change, so a little later is not old. */
export const wantsPicture = (j: Pick<Listed, 'picture' | 'at' | 'surfaces' | 'problem'>): boolean => !j.problem && j.surfaces > 0 && (!j.picture || Number(j.picture) < Date.parse(j.at) - 1000);
