// Scanned surfaces of act 5's own, lent to the renderer's library so that they take its relief, weathering and rain.
// Maps are in assets/act5/tex/, built by tests/dark-city/act5/surfaces.py. Ask for one as 'scan:<name>'.
// Where the library cannot take them, the nearest of its own stands in.
import { SURFACES } from '../../../gfx/surfaces.js';
import { META } from '../../../gfx/meta.js';
import { SCANMETA } from './scanmeta.js';

// [stand-in, metres per repeat, kind, extras as in js/gfx/surfaces.js]
export const SCANS = {
  stock: ['brick', 1.75, 'stone', { depth: 0.01, clip: 1 }],
  pressed: ['brick', 1.5, 'stone', { depth: 0.01, clip: 1 }],
  soot: ['brickDark', 1.9, 'stone', { depth: 0.012, clip: 1 }],
  wash: ['brickPainted', 2.0, 'stone', { depth: 0.008, clip: 1, worn: 0x6e4a38 }],
  setts: ['cobble', 2.2, 'tar', { depth: 0.022, pool: 0.8 }],
  render: ['plasterWorn', 2.6, 'plaster', { depth: 0.004, bump: 0.9 }],
  dressed: ['concrete', 1.4, 'stone', { depth: 0.004, bump: 0.9 }],
  poured: ['concrete', 2.4, 'stone', { depth: 0.008 }],
  timber: ['wood', 0.8, 'wood', { depth: 0.006 }],
  boards: ['wood', 1.5, 'wood', { depth: 0.008 }],
  cast: ['rust', 1.2, 'metal', { metalMap: 1, depth: 0.002 }],
  // atlases of the props in props.bin
  yard: ['wood', 1, 'wood', { metalMap: 1 }],
  yard2: ['wood', 1, 'wood', { metalMap: 1 }],
  chair: ['leather', 1, 'leather', { metalMap: 1 }],
};

const idOf = n => 'a5_' + n;
let lent = false;
function lend() {
  if (lent) return; lent = true;
  for (const n in SCANS) {
    const [, m, kind, o] = SCANS[n], tex = `../../act5/tex/${n}`;
    if (!SCANMETA[n] || !META?.tex || !SURFACES) continue;
    META.tex[tex] = SCANMETA[n];
    SURFACES[idOf(n)] = { tex, m, kind, depth: 0, bump: 1, ...o };
  }
}

export const isScan = id => typeof id === 'string' && id.startsWith('scan:');
export const standIn = id => (isScan(id) ? SCANS[id.slice(5)]?.[0] || 'matte' : id);
export const relief = id => isScan(id) && !!SCANS[id.slice(5)]?.[3].clip;

// A material of the renderer's for `id`, which may name a scan.
export function material(R, id, o) {
  if (!isScan(id)) return R.material(id, o);
  const n = id.slice(5);
  lend();
  if (SURFACES?.[idOf(n)]) {
    const m = R.material(idOf(n), o);
    if (m?.userData?.lib === idOf(n)) return m;
  }
  return R.material(standIn(id), o);
}
