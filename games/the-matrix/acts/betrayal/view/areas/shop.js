// The TV repair shop and what act 3 adds to the ship's deck. See ../set.js for the hooks an area module may export.
import { THREE, proto, sprite, puffTex, std, mesh, box, once, own } from '../core.js';
import { grp, phone, shaft, haze } from '../kit.js';
import { shotRig } from '../rig.js';

/** Head-worn props the cast does not provide. */
function held(id) {
  if (id === 'btr-headset') {
    // One-sided operator's headset: a thin band, a single cup and a boom microphone.
    return once('headset', headset).clone(true);
  }
  return null;
}
function headset() {
  const g = new THREE.Group(), m = std(0x1c1e20, 0.45, 0.4), pad = std(0x0c0c0c, 0.9); g.position.set(0, -0.08, -0.1);
  const band = mesh(new THREE.TorusGeometry(0.088, 0.005, 6, 24, Math.PI), m, 0, 0.1, 0.005, g); band.scale.set(1, 1.28, 2);
  mesh(new THREE.CylinderGeometry(0.028, 0.03, 0.022, 16).rotateZ(Math.PI / 2), m, -0.09, 0.085, 0.005, g);
  mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.012, 16).rotateZ(Math.PI / 2), pad, -0.078, 0.085, 0.005, g);
  box(0.012, 0.03, 0.03, pad, 0.086, 0.11, 0.005, g);
  const curve = new THREE.CatmullRomCurve3([[-0.095, 0.075, 0.02], [-0.09, 0.045, 0.07], [-0.065, 0.025, 0.115], [-0.035, 0.02, 0.135]].map(p => new THREE.Vector3(...p)));
  mesh(new THREE.TubeGeometry(curve, 12, 0.003, 5), m, 0, 0, 0, g);
  mesh(new THREE.SphereGeometry(0.009, 8, 6), pad, -0.035, 0.02, 0.135, g);
  return grp(g);
}

/** Builders by prop kind: (K, prop, V, S) -> Object3D */
export const kinds = {
  deskphone: (K, p, V) => phone(K, 'k_deskphone', V),
  jackchair: K => proto(K, 'k_jackchair'),
  arcrifle: K => { const o = proto(K, 'k_arcrifle'); o.rotation.z = Math.PI / 2; o.position.y = 0.05; return grp(o); },
  stash: K => { const tarp = proto(K, 'k_tarp'), g = grp(proto(K, 'k_stash'), tarp); g.userData.update = (dt, d, p) => { const s = Math.min(1, p.state); tarp.position.set(0, 0, -s * 0.6); tarp.scale.y = 1 - s * 0.7; }; return g; },
};

/** Per-set staging, run once the model, lamps and props are in place. May be async. */
export const sets = {
  tvshop(S) {
    shotRig(S, { key: '#eef0e4', rim: '#b8e0d8', k: 0.95, r: 1.2, ang: 62, from: [-6, 2, 1.5] });
    const bars = { type: 'blinds', slats: 7, open: 0.8, side: [0, 1, 0] };   // slats run upright like the window bars
    for (const x of [-2.2, 2.2]) shaft(S, [x, 1.9, -7], [x * 0.75, 0.2, -1], 2.4, 1.4, 0xd8f0e8, 0.7, bars);
    shaft(S, [0, 1.5, -7], [0, 0.3, -2.5], 1.1, 2.2, 0xd8f0e8, 0.4);
    shaft(S, [-3.6, 2.1, 1.5], [0.8, 0.3, 2.5], 2.0, 1.3, 0xd8ece4, 0.7, bars);
    if (haze(S, { box: [-3.4, 0, -6.8, 3.4, 1.4, 6.8], density: 0.03, color: '#c8d8d0' })) return;
    for (let i = 0; i < 5; i++) { const s = sprite(S.root, [(i - 2) * 1.1, 1.2 + (i % 2), -5 + i * 1.5], 0x809890, 4, 0.12, puffTex(), false); S.ups.push(() => { s.material.rotation = S.t * 0.03 + i; }); }
  },
};

/** What act 3 adds while it visits a shared set. `room` holds that set's lamps, `kept` their original values. */
export const guests = {
  'neb-core'(S, { room }) {
    // Seven wide lamps overlap everywhere on the deck. Shorter reach leaves room for the shot's own.
    for (const l of room) l.distance = Math.min(l.distance, l.kind === 'spot' ? 9 : 7.5);
    shotRig(S, { key: '#e4eeec', rim: '#60c8d8', k: 1.0, r: 1.3, ang: 62, el: 28, zone: p => (p[2] < -5 && Math.abs(p[0]) < 1.2 ? { key: '#e0ece8', k: 1.5, ang: 85, el: 25, side: -1, track: false, r: 1.7, rang: 35 } : null) });
  },
};

export const worn = { 'btr-headset': held };
