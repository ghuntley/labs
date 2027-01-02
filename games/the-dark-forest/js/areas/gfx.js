// Drawing hooks of every area, gathered for the view.
import * as cast from './cast/gfx.js';
import * as motion from './motion/gfx.js';
import * as space from './space/gfx.js';
import * as rooms from './rooms/gfx.js';
import * as land from './land/gfx.js';
import * as town from './town/gfx.js';

export const AREAS = Object.values({ cast, motion, space, rooms, land, town });
const merge = k => Object.assign({}, ...AREAS.map(a => a[k] || {}));
export const BUILD = merge('build'), MODELS = merge('models'), SURFACES = merge('surfaces'), MODES = merge('modes'), GROUND = merge('ground');
export const call = (k, ...a) => { for (const A of AREAS) A[k]?.(...a); };
export const all = (k, ...a) => Promise.all(AREAS.map(A => A[k]?.(...a)));
