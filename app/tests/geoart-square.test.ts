// The geometric designs at 54 x 54 in, through the inlay engine.
import { GEO_ART } from '../src/core/geoArt.ts';
import { holds } from './geoart-sizes.ts';

holds(GEO_ART.map(a => a.id), [[54, 54]]);
