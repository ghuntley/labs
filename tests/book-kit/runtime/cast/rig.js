// Helper bones driven from the final pose. Mirrors drive() in py/cast/skel.py.
import * as THREE from '../three.js';

const SEG = { twist: ['fa', 'hand'], uatwist: ['ua', 'fa'], thtwist: ['th', 'sh'], shTwist: ['sh', 'ft'] };
export const TWISTS = {};
for (const s of 'LR') Object.assign(TWISTS, { ['twist' + s]: ['twist', 'hand' + s, 0.65], ['uatwist' + s]: ['untwist', 'ua' + s, 0.8], ['thtwist' + s]: ['untwist', 'th' + s, 0.8] });
const I = new THREE.Quaternion();

export function makeDrivers(fig, drives) {
  const list = [];
  for (const [name, [kind, of, k]] of Object.entries(drives)) {
    const b = fig.bone(name), d = fig.bone(of); if (!b || !d) continue;
    let axis = null;
    if (kind !== 'half') {
      const seg = SEG[name.slice(0, -1)], s = name.slice(-1); if (!seg) continue;
      axis = fig.bindOf(seg[1] + s).sub(fig.bindOf(seg[0] + s)).normalize();
    }
    list.push({ b, d, kind, k, axis });
  }
  return () => {
    for (const { b, d, kind, k, axis } of list) {
      const q = d.quaternion;
      if (kind === 'half') { b.quaternion.slerpQuaternions(I, q, k); continue; }
      let a = 2 * Math.atan2(q.x * axis.x + q.y * axis.y + q.z * axis.z, q.w);
      if (a > Math.PI) a -= 2 * Math.PI; else if (a < -Math.PI) a += 2 * Math.PI;
      b.quaternion.setFromAxisAngle(axis, kind === 'twist' ? a * k : -a * k);
    }
  };
}

// A relaxed standing pose, for previews and for figures nobody animates.
export function relaxedPose(pose, BONE) {
  const q = new THREE.Quaternion(), e = new THREE.Euler();
  const set = (n, x, y, z) => q.setFromEuler(e.set(x, y, z, 'ZYX')).toArray(pose.q, BONE[n] * 4);
  for (const [s, g] of [['L', 1], ['R', -1]]) {
    set('clav' + s, 0, 0, -0.06 * g); set('ua' + s, 0.1, -0.12 * g, -1.22 * g); set('fa' + s, 0, -0.28 * g, 0);
    set('hand' + s, 0.1, 0, -0.08 * g);
    ['idx', 'fing', 'ring', 'pinky'].forEach((f, i) => { const c = 0.22 + i * 0.08; set(f + s, 0, 0, -c * g); set(f + '2' + s, 0, 0, -c * 1.3 * g); set(f + '3' + s, 0, 0, -c * 0.8 * g); });
    set('th' + s, 0, 0, 0.03 * g); set('ft' + s, 0, 0.08 * g, -0.03 * g);
  }
  return pose;
}
