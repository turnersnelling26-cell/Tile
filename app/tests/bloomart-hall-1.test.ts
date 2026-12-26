// Blooms from edge to edge on a whole wall of a room.
import { BLOOM_ART } from '../src/core/bloomArt.ts';
import { holds } from './pictureart-sizes.ts';

holds(BLOOM_ART.slice(0, 2).map(a => a.id), [[144, 96]]);
