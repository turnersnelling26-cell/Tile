// The geometric designs at their least size and as a long one, through the inlay engine.
import { GEO_ART } from '../src/core/geoArt.ts';
import { holds } from './geoart-sizes.ts';

for (const a of GEO_ART) holds([a.id], [a.least, [a.least[0], 60]]);
