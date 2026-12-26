// See vineart-sizes.ts.
import { VINE_ART } from '../src/core/vineArt.ts';
import { holds } from './vineart-sizes.ts';
holds(VINE_ART.map(a => a.id), [36, 36], [1, 2]);
// Drawings that once had a weak piece: mended in their place since (`weakest` in core/vineArt.ts).
holds(['vine-meadow-floor'], [48, 48], [1, 3]); holds(['vine-rose-mist'], [48, 48], [2]); holds(['vine-ivory-garden'], [60, 60], [2]);
holds(['vine-blue-court'], [60, 60], [1, 2]); holds(['vine-clematis-night'], [72, 36], [3]); holds(['vine-rose-mist'], [60, 60], [6]);
