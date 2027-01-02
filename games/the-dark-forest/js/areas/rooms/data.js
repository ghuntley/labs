// rooms: layout, lighting and surface data. Pure, with no three.js or DOM. See tests/the-dark-forest/tools/README.md.
import * as cabins from './cabins.js';
import * as hall from './hall.js';
import { TILES } from './tiles.js';

export const sets = { sphere: cabins.sphere, hall: hall.hall };
export const looks = { ...cabins.looks, ...hall.looks };
export const solids = {};
export const surfaces = { ...TILES };
export const extras = ['rooms_dome'];
export const skies = {};

// Joinery and hangings for each room's windows: [window, hanging, colour of the hanging].
const WINDOWS = {
  villa: ['rooms_lodgewin', 'curtains', [0.36, 0.3, 0.22]],
  office: ['window', 'rooms_drapes', [0.16, 0.2, 0.26]],
  study: ['window', 'rooms_drapes', [0.26, 0.09, 0.07]],
  flat: ['rooms_steelwin', 'rooms_shortcur', [0.5, 0.4, 0.28]],
  hospital: ['rooms_steelwin', 'rooms_blind', [1, 1, 1]],
};

function windows(L) {
  const [win, hang, tint] = WINDOWS[L.id] || ['window', 'curtains', [0.6, 0.56, 0.5]];
  for (const i of L.items) {
    if (i.prim || (i.m !== 'window' && i.m !== 'curtains')) continue;
    // keep the head of the window under the ceiling
    const top = L.ceil - 0.08;
    if (i.y + 1.68 * i.s > top) { i.s = Math.min(i.s, (top - 0.8) / 1.68); i.y = top - 1.68 * i.s; }
    if (i.m === 'window') { i.m = win; i.win = true; i.cast = false; continue; }
    i.m = hang; i.tint = tint;
    if (hang === 'curtains' || hang === 'rooms_drapes') { // hang to the floor from the same rod
      const rod = i.y + 1.57 * i.s, sy = (rod - 0.02) / 2.2;
      i.sv = [i.s, sy, i.s]; i.y = 0.02 + 0.63 * sy;
    }
  }
}

export function after(L, o, b, H) {
  if (L.items.some(i => i.m === 'window')) { windows(L); for (const e of L.extras) if (e.k === 'shaft') e.a *= 0.5; }
}
