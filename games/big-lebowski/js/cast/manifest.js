// Which bodies have been built.
import { ROSTER } from './fig/roster.js';
import { KIND } from './anim/beast.js';
export const BUILT = [...Object.keys(ROSTER), ...Object.keys(KIND)];
