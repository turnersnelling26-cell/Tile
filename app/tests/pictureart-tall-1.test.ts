// Pictures on a tall shower wall, part 1 of 2: cutting takes a while.
import { madeFits } from '../src/core/artShelf.ts';
import { PICTURE_ART } from '../src/core/pictureArt.ts';
import { holds } from './pictureart-sizes.ts';

holds(PICTURE_ART.slice(0, 5).filter(a => madeFits(a, [36, 80])).map(a => a.id), [[36, 80]]);
