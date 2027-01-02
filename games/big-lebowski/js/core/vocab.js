// Names added by each part of the production (js/vocab/<owner>.js).
import cast from '../vocab/cast.js';
import lanes from '../vocab/lanes.js';
import early from '../vocab/early.js';
import late from '../vocab/late.js';
import anim from '../vocab/anim.js';

export const VOCAB = { models: {}, moves: {}, once: {}, sfx: [] };
for (const v of [cast, anim, lanes, early, late]) {
  Object.assign(VOCAB.models, v.models); Object.assign(VOCAB.moves, v.moves); Object.assign(VOCAB.once, v.once); VOCAB.sfx.push(...(v.sfx || []));
}
