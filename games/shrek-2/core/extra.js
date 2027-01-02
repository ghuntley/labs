// Ids added by providers beyond core/ids.js. Each provider lists its additions in its own extra.js.
import * as gfx from '../gfx/extra.js';
import * as fx from '../fx/extra.js';
import * as audio from '../audio/extra.js';
// Beats per minute of each recorded music cue.
export const TEMPO = audio.TEMPO || {};
export const EXTRA = { lighting: gfx.LIGHTING, fx: fx.EFFECTS, emitter: fx.EMITTERS, music: audio.MUSIC, ambience: audio.AMBIENCE, sound: audio.SOUNDS };
