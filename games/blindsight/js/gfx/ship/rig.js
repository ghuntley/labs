// The moving parts of each set: the dome's eyelids, the BioMed hoop, loose straps and idle teleoperators.
import * as THREE from '../three.js';
import { TUNE } from './tuning.js';

const smooth = t => t * t * (3 - 2 * t);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

// Re-centres a tagged group on a pivot without moving what it holds.
function pivot(g, at) {
  const p = new THREE.Group(); p.position.fromArray(at); g.parent.add(p);
  for (const c of [...g.children]) { c.matrixAutoUpdate = false; c.matrix.premultiply(new THREE.Matrix4().makeTranslation(-at[0], -at[1], -at[2])); c.matrixWorldNeedsUpdate = true; p.add(c); }
  return p;
}

export function rig(h, L, ctx) {
  const D = h.data, ticks = [], motion = () => ctx.hub.comfort.motion ?? 1;

  if (D.dome) {
    const H = h.hooks.dome = { k: 0, want: 0 };
    const lids = D.dome.lids.map(l => h.tagged[l.tag] && { p: pivot(h.tagged[l.tag], D.dome.at), ax: new THREE.Vector3(...l.axis), a: l.swing ?? TUNE.domeSwingRad, lag: l.lag || 0 }).filter(Boolean);
    const set = () => {
      for (const l of lids) { const k = smooth(clamp((H.k - l.lag) / (1 - l.lag), 0, 1)); l.p.quaternion.setFromAxisAngle(l.ax, k * l.a); }
      ctx.hub.services.light?.setGroup('out', 0.05 + 0.95 * smooth(H.k));
    };
    set();
    ticks.push(dt => {
      const was = H.k;
      H.k = dt ? clamp(H.k + Math.sign(H.want - H.k) * Math.min(Math.abs(H.want - H.k), dt / TUNE.domeOpenS), 0, 1) : H.want;
      if (H.k !== was || !H.seen) { H.seen = true; set(); }
    });
  }
  for (const s of D.spin || []) {
    const g = h.tagged[s.tag]; if (!g) continue;
    const p = pivot(g, s.at), ax = new THREE.Vector3(...(s.axis || [0, 0, 1])); let a = s.phase || 0;
    const rate = (s.rate ?? TUNE.hoopRadPerS) * (D.spinK ?? 1);
    p.quaternion.setFromAxisAngle(ax, a);
    ticks.push(dt => { a += dt * rate * motion(); p.quaternion.setFromAxisAngle(ax, a); });
  }
  (D.sway || []).forEach((s, i) => {
    const g = h.tagged[s.tag]; if (!g) return;
    const p = pivot(g, s.at), amp = (s.amp ?? 1) * (s.arm ? TUNE.armRad : TUNE.swayRad), w = (s.arm ? TUNE.armHz : TUNE.swayHz) * Math.PI * 2;
    ticks.push((dt, t) => { const k = amp * motion(); p.rotation.set(Math.sin(t * w + i * 1.7) * k, s.arm ? Math.sin(t * w * 0.7 + i) * k * 1.5 : 0, Math.cos(t * w * 0.8 + i * 2.3) * k); });
  });
  return ticks.length ? (dt, t) => { for (const f of ticks) f(dt, t); } : null;
}
