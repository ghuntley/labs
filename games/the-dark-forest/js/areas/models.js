// Models and bodies built for each area. They add to, or replace, those in the shared kits.
import * as cast from './cast/models.js';
import * as motion from './motion/models.js';
import * as space from './space/models.js';
import * as rooms from './rooms/models.js';
import * as land from './land/models.js';
import * as town from './town/models.js';

export const ALL = { cast, motion, space, rooms, land, town };
export const MODELS = Object.assign({}, ...Object.values(ALL).map(a => a.MODELS));
export const BODIES = Object.assign({}, ...Object.values(ALL).map(a => a.BODIES));
