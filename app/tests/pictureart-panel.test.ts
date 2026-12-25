// Pictures at the size of a panel behind a range, or their least size where that is more.
import { PICTURE_ART } from '../src/core/pictureArt.ts';
import { holds } from './pictureart-sizes.ts';

for (const a of PICTURE_ART) holds([a.id], [[Math.max(48, a.least[0]), Math.max(30, a.least[1])]]);
