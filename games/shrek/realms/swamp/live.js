// Models the swamp chapters use: the shared runtime kit, the hand-prop pack and the swamp's own runtime pieces.
import { live as kit } from './kit/live.js';
import { pack } from './kit/build.js';
import hand from './gen/handprops.js';

const own = ['sv_tool', 'sv_painted', 'sv_gush', 'sv_bubbles', 'sv_rope', 'sv_sheet', 'sv_mount', 'sv_brew', 'sv_chaff'];
export const live = { ...kit, ...pack('assets/swamp/handprops.glb', hand.names.join(' ')), ...Object.fromEntries(own.map(n => [n, () => import('./live.view.js').then(m => m.make[n])])) };
