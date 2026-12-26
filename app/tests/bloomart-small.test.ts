// Blooms from edge to edge at 36 x 36 in, and at the least size they are offered for.
import { BLOOM_ART } from '../src/core/bloomArt.ts';
import { holds } from './pictureart-sizes.ts';

for (const a of BLOOM_ART) holds([a.id], [a.least, [36, 36]]);
