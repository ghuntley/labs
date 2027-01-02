import * as THREE from '../../../vendor/three.module.min.js';
import { stage } from '../view/set.js';
import { halos } from '../view/kit.js';
import { mist } from '../view/atmos.js';

export async function build(ctx) {
  const { R, root, variant, q } = ctx;
  const esc = variant === 'escape', day = variant === 'day' || esc;
  const S = await stage(ctx, 'hotel', {
    env: day ? { env: 0.25, hemi: esc ? 1.3 : 0.5, sky: 0xc8d8b8, ground: 0x34362a, fog: [0xa8b4a8, esc ? 0.006 : 0.004], sun: { dir: [0.35, 0.75, -0.6], color: 0xfff4dc, intensity: 2.6, at: [0, -3, -30], r: 42 } }
      : { env: 0.12, hemi: 0.35, sky: 0x7aa8a0, ground: 0x10140f, fog: [0x070c0c, 0.03] },
    sky: day ? { top: 0x7c94a0, hor: 0xc8d0c4, sun: [0.35, 0.75, -0.6], cloud: 0.7 } : { top: 0x04080a, hor: 0x1a2a2a, low: 0x050808, cloud: 0.2, sunC: 0x000000 },
    lights: l => {
      if (l.tag === 'neon') return esc || !day ? { ...l, intensity: day ? 12 : 30 } : null;
      if (day) return { ...l, color: l.tag === 'daylight' ? l.color : l.color === '#ffd0a0' || l.color === '#ffc890' ? l.color : '#d4e4b8', intensity: l.intensity * (l.tag === 'daylight' ? 1.2 : 0.75), halo: l.tag === 'daylight' ? 0 : 1.8 };
      if (l.tag === 'daylight') return { ...l, color: '#5ab0b0', intensity: l.intensity * 0.7, halo: 0 };
      if (l.tag === 'room') return l.color === '#ffd0a0' ? { ...l, intensity: 5 } : null;
      if (l.tag === 'hall') return l.pos[2] > 0 ? { ...l, color: '#80c0b0', intensity: 4 } : null;
      return { ...l, color: l.tag === 'cross' ? l.color : '#90c8b8', intensity: l.intensity * 0.6 };
    },
  });
  const { M } = S;
  const sash = M.node('sash'); if (sash) sash.visible = !esc;
  const across = M.node('across'); if (across && !esc) across.removeFromParent();   // the far side of the street, seen only from the alley
  if (!day) { S.glow('tube', 0.08); S.glow('work', 0.15); const m = M.glow.slit; if (m) { m.emissive.set(0x4a90a0); m.emissiveIntensity = 0.8; } }
  else S.glow('sodium', 0.1);

  // light through the end window and the boarded window
  const beamC = day ? 0xe8f0d8 : 0x4a90a0, B = S.beams;
  B.add({ pos: [0, 1.6, -14.1], target: [0, -0.6, -5.5], size: [1.25, 2.3], spread: 1.5, color: beamC, intensity: day ? 2 : 1.4, density: 0.3, soft: 0.5, falloff: 1.3, noise: 0.6, card: day ? 0.22 : 0.14 });
  B.add({ type: 'blinds', pos: [8.9, 1.75, 2], target: [4.6, 0.2, 1.6], size: [1.8, 1.9], slats: 8, open: 0.4, spread: 1.2, color: beamC, intensity: day ? 4.5 : 5, density: 0.5, soft: 0.25, falloff: 1.1, noise: 0.4, card: 0.1 });
  // lamps hanging in the dust
  B.add({ type: 'cone', pos: [-5.5, 2.6, 2.8], target: [-5.5, 0, 2.8], r0: 0.1, radius: 1.3, color: 0xffc890, intensity: 2, soft: 0.8, near: 16, card: 0 });
  B.add({ type: 'cone', pos: [5.2, 2.65, 1.3], target: [5.2, 0, 1.3], r0: 0.1, radius: 1.8, color: 0xffd0a0, intensity: 1.5, soft: 0.9, near: 14, card: 0 });
  if (day) {
    B.add({ type: 'cone', pos: [8.4, 2.0, 4.2], target: [5.5, 0.6, 1.8], r0: 0.12, radius: 1.6, color: 0xffd8a8, intensity: 1.8, soft: 0.8, near: 14, card: 0 });
    B.add({ type: 'cone', pos: [-1.2, 3.1, 10.4], target: [-1.2, 0, 10.4], r0: 0.5, radius: 1.8, color: 0xd4e4b8, intensity: 1.8, soft: 0.9, near: 16, card: 0 });
  }
  // Dust hangs in the daylight. At night these cards would only lift the blacks.
  if (day && q.detail > 0) {
    S.add(mist([-1, 0.3, -13, 1, 2.6, 13], 16, { size: [2.5, 4], color: 0xb8c0a8, k: 0.18, drift: [0, 0, 0.15], flat: 0.8 }));
    S.add(mist([2, 0.3, -2, 8.5, 2.6, 4.5], 10, { size: [2.5, 4], color: 0xb8c0a8, k: 0.15, drift: [0.1, 0, 0.05], flat: 0.8, seed: 8 }));
  }
  const n = M.marks.neon; if (n) root.add(halos([[n[0] - 0.6, n[1], n[2] + 0.5, 7, [0.05, 0.25, 0.22]]], { kind: 'soft' }));
  // a soft fill that follows the action indoors in the escape variant, where the sun is blocked
  let fill = null;
  if (esc && S.isBare) { fill = new THREE.PointLight(0xe8f0dc, 0, 12, 1.4); root.add(fill); }

  const phone = S.props.phone?.userData.rig.piv;
  let fl = 1, acc = 0;
  return S.view({
    reset() { S.dimLights(null, 1); },
    update(dt, rdt, g, F) {
      acc -= rdt;
      if (acc < 0) {
        acc = 0.07; const on = Math.sin(S.t * 1.3) + Math.sin(S.t * 3.7) > 1.1 ? (Math.random() < 0.5 ? 0.15 : 1) : 1;
        const v = (R.settings?.flash ?? 1) < 0.3 ? 1 : on;
        if (v !== fl) { fl = v; S.glow('tube2', v); S.dimLights('flicker', v); }
      }
      if (phone) { phone.rotation.z = F.ring ? Math.sin(S.t * 70) * 0.04 * (Math.sin(S.t * 3) > 0 ? 1 : 0) : 0; }
      if (fill) {
        const c = R.camera.position, inside = c.z > -14 && c.y > -0.5;
        fill.intensity = inside ? 3 : 0; fill.position.set(c.x, 2.7, c.z);
        S.env.hemi.intensity = inside ? 0.55 : 1.3;
      }
    },
  });
}
