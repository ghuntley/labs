// What our staging borrows from the view on sets that belong to others: where heads really are,
// the player's comfort settings, and a soft light on the face in frame. Without a view it does nothing.
import { damp } from '../../core/util.js';
import { T, comfort } from './tuning.js';
import { live, headOf } from './shots.js';

const view = () => globalThis.__TRAILER__ || globalThis.DC;

function attach(stage, R, g, o) {
  const v = stage.v3.clone();
  const head = a => {
    const r = stage.figs.get(a.id), f = r?.fig; if (!f?.bone || !f.root.visible || !a.show || r.warped !== a.warped) return null;
    const p = f.root.position; if (Math.abs(p.x - a.p[0]) + Math.abs(p.z - a.p[2]) > 0.5) return null;
    f.bone('head', v); return v.y > -100 && Math.abs(v.y - a.p[1]) < 3 ? [v.x, v.y, v.z] : null;
  };
  live.head = head; live.guess = true; Object.assign(live, comfort(R));
  const K = (o.k ?? 1) * T.faceLightK * T.guestLightK, d = T.faceLightM;
  const key = T.on.faceLight && K > 0 && R.q?.level > 0 ? R.light({ type: 'point', pos: [0, -50, 0], color: o.color ?? 0xffd8a8, intensity: 0, range: 5, parent: stage.root, haze: 0, dynamic: true, bounce: false, priority: 3, cast: false }) : null;
  let k = 0, who = null;
  stage.hooks.push({
    update(dt) {
      Object.assign(live, comfort(R));
      if (!key) return;
      const rig = stage.rig; let best = null, bs = 1e9;
      if (rig.mode !== 'follow' && !g.vision) for (const a of g.actors.values()) {
        if (!a.show) continue;
        const h = headOf(a); if (Math.hypot(h[0] - rig.pos[0], h[1] - rig.pos[1], h[2] - rig.pos[2]) > 6) continue;
        const s = Math.hypot(h[0] - rig.at[0], h[1] - rig.at[1], h[2] - rig.at[2]) + (g.line?.a === a ? -0.8 : 0);
        if (s < 2 && s < bs) { bs = s; best = a; }
      }
      if (best) who = best;
      k = rig.cut || !dt ? (best ? 1 : 0) : damp(k, best ? 1 : 0, T.faceLightFadePerSec, dt);
      if (!who || k < 0.01) { key.set({ intensity: 0 }); return; }
      const h = headOf(who); let dx = rig.pos[0] - h[0], dz = rig.pos[2] - h[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      const c = Math.cos(0.7), n = Math.sin(0.7);
      key.set({ pos: [h[0] + (dx * c - dz * n) * d, h[1] + 0.6, h[2] + (dx * n + dz * c) * d], intensity: K * d * d * k });
    },
    dispose() { key?.remove?.(); if (live.head === head) { live.head = null; live.guess = false; } },
  });
}

// Returns a command for `init`. The view loads after the scene starts, so the first shot sets this up.
export const guest = (o = {}) => g => { g.guest = o; live.guess = true; };
live.visit = g => {
  if (!g.guest || g.guestOn) return;
  const V = view(); if (!V?.stage || !V.R || V.stage.g !== g || V.stage.sceneN !== g.sceneN || !V.stage.loaded) return;
  g.guestOn = true;
  try { attach(V.stage, V.R, g, g.guest); } catch (e) { console.warn('act3 guest', e.message); }
};
