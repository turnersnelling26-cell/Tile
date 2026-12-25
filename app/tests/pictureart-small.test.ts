// Pictures at their least size.
import { PICTURE_ART } from '../src/core/pictureArt.ts';
import { holds } from './pictureart-sizes.ts';

for (const a of PICTURE_ART) holds([a.id], [a.least]);
