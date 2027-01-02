// The clip library. Every id in core/vocab.js CLIPS has an entry; creatures reinterpret the same poses.
import { CLIPS } from '../../core/vocab.js';
import { CLIP_META as MB } from '../meta.js';
import { CLIP_META as MP } from '../../people/meta.js';
import loops from './clips/loops.js';
import gestures from './clips/gestures.js';
import actions from './clips/actions.js';
import combat from './clips/combat.js';

export const LIB = { ...loops, ...gestures, ...actions, ...combat };
// Gaits handled by the locomotion system. 'auto' stands idle when not moving; 'tread' keeps stepping in place.
export const LOCO = { walk: 'auto', run: 'auto', sprint: 'auto', sneak: 'auto', fight_walk: 'auto', carry_walk: 'auto', charge_run: 'auto', crawl: 'auto', push: 'auto',
  tiptoe: 'auto', skip: 'auto', march: 'auto', strut: 'auto', stagger_walk: 'auto', panic_run: 'auto' };
for (const k in LOCO) if (!LIB[k]) LIB[k] = Object.assign((P, t, c) => loops.idle(P, t, c), { loco: 1 });

const INTERNAL = { _look: 2.4, _shift: 3, _stretch: 2.6, _rise: 1, _unknown: 1, _qshake: 1.0, _qgraze: 3.2, _qstamp: 1.2 };
const META = { ...CLIPS, ...MP, ...MB };
export const addMeta = m => Object.assign(META, m);
for (const k in INTERNAL) META[k] = { dur: INTERNAL[k], loop: false, hold: false, upper: false, hits: [] };
const FALLBACK = { dur: 1, loop: false, hold: false, upper: false, hits: [] };
export const meta = n => META[n] || FALLBACK;
export const hasClip = n => !!LIB[n];
