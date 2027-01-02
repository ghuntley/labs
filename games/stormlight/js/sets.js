// Further building and dressing for each kind of place, kept apart from world.js.
// An entry of SETS runs after world.js has built that environment and before its
// static geometry is merged: (W, L, R, B, K) => void. An entry of BUILD replaces
// the builder in world.js outright: (W, L, R, B, K, was) => void, where `was()` runs the old one.
// `K` carries the helpers of world.js.
import * as indoors from './sets-in.js';
import * as outdoors from './sets-out.js';

export const SETS = { ...indoors.SETS, ...outdoors.SETS };
export const BUILD = { ...indoors.BUILD, ...outdoors.BUILD };
