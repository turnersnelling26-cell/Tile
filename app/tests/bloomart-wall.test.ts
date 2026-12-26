// Blooms from edge to edge on a shower wall.
import { BLOOM_ART } from '../src/core/bloomArt.ts';
import { holds } from './pictureart-sizes.ts';

for (const a of BLOOM_ART) holds([a.id], [[60, 96]]);
