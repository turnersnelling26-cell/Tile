// One design to a file, because each cut takes seconds. See vineart-sizes.ts.
import { VINE_ART } from '../src/core/vineArt.ts';
import { holds } from './vineart-sizes.ts';
holds(VINE_ART.filter((_, i) => i % 6 === 5).map(a => a.id), [144, 96]);
