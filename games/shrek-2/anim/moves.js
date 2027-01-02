// The biped move library.
import { prepare } from './clip.js';
import S from './stances.js';
import gestures from './gestures.js';
import actions from './actions.js';
import combat from './combat.js';
import { attach } from './perform.js';
import { attachBrawl } from './brawl.js';
export { idle, FIDGETS, air } from './stances.js';

export const LIB = { ...S, ...gestures, ...actions, ...combat };
for (const n in LIB) prepare(n, LIB[n]);
attach(LIB);
attachBrawl(LIB);
