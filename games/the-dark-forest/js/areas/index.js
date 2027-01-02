// The parts of the look that are built separately: people, motion, space, interiors, open country and towns.
// Each folder holds `data.js` (pure data and layout, safe in the simulation), `models.js` (written by
// tests/the-dark-forest/art/area.py) and `gfx.js` (drawing). See tests/the-dark-forest/tools/README.md.
import * as cast from './cast/data.js';
import * as motion from './motion/data.js';
import * as space from './space/data.js';
import * as rooms from './rooms/data.js';
import * as land from './land/data.js';
import * as town from './town/data.js';

export const AREAS = { cast, motion, space, rooms, land, town };
export const merge = k => Object.assign({}, ...Object.values(AREAS).map(a => a[k] || {}));
export const SETS = merge('sets'), LOOKS = merge('looks'), SOLIDS = merge('solids'), SURFACES = merge('surfaces'), SKIES = merge('skies');
export const EXTRAS = Object.values(AREAS).flatMap(a => a.extras || []);
export function after(L, o, b, H) { for (const k in AREAS) AREAS[k].after?.(L, o, b, H); }
