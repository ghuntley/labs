import * as THREE from '../../../vendor/three.module.min.js';
import { load, halos, bareEnv, envMap, fin } from '../view/kit.js';
import { beams } from '../view/beams.js';
import { mist, water, fall } from '../view/atmos.js';

export async function build(ctx) {
  const { V, R, root, variant, q, g } = ctx;
  const M = await load(R, 'sewer'); root.add(M.root);
  // The key light hangs inside the vault, so the walls shade next to nothing. Lower tiers let only the machines cast.
  if (q.detail < 3 || q.handheld) M.root.traverse(n => { if (n.isMesh) n.castShadow = false; });
  const attack = variant === 'attack', landed = variant === 'landed';
  const shoal = M.node('shoal'); if (shoal) shoal.visible = landed;
  const fogC = attack ? 0x101a28 : 0x121c28;
  const env = bareEnv(ctx, { bg: fogC, fog: [fogC, 0.0085], env: 0.2, hemi: 0.8, sky: 0x6f8fb8, ground: 0x1a1c20 });

  // Key light from the central shaft and a cool fill. These are sized for a 150 m cavern.
  let key, rim, glowL, follow = null; const warm = [];
  const WARM = [[58, 20, 0xc8a080], [-58, -15, 0x7090c0], [-50, 45, 0x7090c0]];
  const K = env ? { key: 9000, rim: 0.8, glow: 500, warm: 700, mist: 1 } : { key: 14000, rim: 0, glow: 900, warm: 2500, mist: 0.3 };
  if (env) {
    key = new THREE.SpotLight(0x9fc0ff, K.key, 160, 0.55, 0.8, 1.4); key.position.set(6, 58, 8); key.target.position.set(0, -10, 0); root.add(key, key.target);
    if (q.shadows && q.detail > 1) { key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = 20; key.shadow.camera.far = 120; key.shadow.bias = -0.001; }
    root.add(new THREE.HemisphereLight(0x5878a0, 0x15171a, 0.6));
    rim = new THREE.DirectionalLight(0x6a90c8, 0.8); rim.position.set(-40, 30, -50); root.add(rim);
    glowL = new THREE.PointLight(0x3aa8ff, K.glow, 60, 1.5); root.add(glowL);
    if (q.detail > 0) for (const [x, z, c] of WARM) { const l = new THREE.PointLight(c, K.warm, 70, 1.5); l.position.set(x, 20, z); root.add(l); warm.push(l); }
  } else {
    const L = d => R.addLight({ radius: 4, volumetric: 0.3, ...d });
    key = L({ type: 'spot', pos: [6, 58, 8], target: [0, -10, 0], color: 0x9fc8ff, intensity: K.key, range: 160, angle: 0.6, penumbra: 0.8, shadow: true, priority: 4 });
    rim = { intensity: 0 };
    glowL = L({ pos: [0, -7, 0], color: 0x3aa8ff, intensity: K.glow, range: 70, priority: 4 });
    for (const [x, z, c] of WARM) warm.push(L({ pos: [x, 20, z], color: c, intensity: K.warm, range: 90 }));
    // pools of light down both tunnels
    for (let z = 120; z <= 400; z += 70) for (const sg of [-1, 1]) L({ pos: [(z / 10) % 2 ? 18 : -18, 30, z * sg], color: 0x6aa8c8, intensity: 1800, range: 90 });
    // a soft fill that travels with the camera so close shots of machines read
    follow = L({ pos: [0, 10, 0], color: 0x90c0d8, intensity: 500, range: 70, priority: 5, bounce: 0, volumetric: 0 });
  }

  const live = [];
  const add = o => { root.add(o); if (o.userData.update) live.push(o); return o; };
  const w = add(await water(R, 200, 1000, { color: 0x0c1418, tile: 40, rough: 0.16, bump: 0.3, env: env ? envMap(R) : null, envK: 0.5 })); w.position.y = -20;
  const n = Math.round(70 * Math.max(0.3, q.particles ?? 1));
  const m1 = add(mist([-80, -22, -95, 80, -6, 95], n, { size: [30, 60], color: 0x5a6e84, k: 0.9 * K.mist, drift: [1.2, 0, 0.6], flat: 0.45 }));
  const m2 = add(mist([-70, -5, -90, 70, 40, 90], Math.round(n * 0.6), { size: [30, 55], color: 0x4a5c72, k: 0.6 * K.mist, drift: [-0.8, 0, 1], seed: 9 }));
  add(mist([-25, -18, -420, 25, 25, 420], Math.round(n * 0.8), { size: [25, 45], color: 0x40546a, k: 0.8 * K.mist, drift: [0, 0, 2], seed: 3, flat: 0.8 }));
  // Light falling through the openings in the vault. Sized for a 150 m cavern.
  const B = beams(ctx), BK = env ? 1 : 0.4, col = { type: 'cone', density: 0.012, soft: 0.7, falloff: 0.8, noise: 0.6, noiseScale: 0.08, aniso: 0.5, wind: [0.1, 0.05, 0.2] };
  const shafts = [B.add({ ...col, pos: [0, 62, 0], target: [0, -20, 0], r0: 12, radius: 24, color: 0x7fa8e0, intensity: 4.5, card: 0.16 * BK })];
  for (const [x, z, r] of [[38, 30, 8], [-40, -25, 9], [-35, 40, 7], [40, -38, 8]]) shafts.push(B.add({ ...col, pos: [x, 52, z], target: [x * 1.05, -20, z], r0: r * 0.8, radius: r * 1.5, color: 0x6f98d0, intensity: 3.5, card: 0.08 * BK }));
  const spouts = JSON.parse(M.extras.spouts || '[]');
  for (const s of spouts) { const l = Math.hypot(s[0], s[2]); add(fall(s, [-s[0] / l, 0, -s[2] / l], s[1] + 20, 7, { out: 6, k: 0.5 })); }
  // far tunnel glow so the view never ends in black
  const far = halos([[0, 8, -300, 160, [0.03, 0.06, 0.1]], [0, 8, 300, 160, [0.03, 0.06, 0.1]], [0, 58, 0, 60, [0.12, 0.18, 0.28]]], { kind: 'soft' }); root.add(far);

  const fx = { dim: 1, alarm: attack ? 1 : 0 };
  let t = 0;
  const shipObj = () => V.props.get('ship')?.obj;

  return {
    noPlaceholders: true, fx, cache: true,
    // The pulse itself belongs to the effects library.
    hooks: { emp(a = {}) { V.fx?.spawn('emp', { pos: a.pos || shipObj()?.position.toArray() || [0, 0, 0], radius: 45, dur: 3.5, ...a }); } },
    update(dt, rdt, g) {
      t += dt;
      for (const o of live) o.userData.update(dt);
      const s = shipObj(), pw = s?.visible ? (s.userData.state?.power ?? 1) : 0;
      if (s) glowL.position.set(s.position.x, s.position.y - 7, s.position.z);
      glowL.intensity = K.glow * pw * (0.9 + 0.1 * Math.sin(t * 13));
      key.intensity = K.key * fx.dim; rim.intensity = K.rim * fx.dim; for (const b of shafts) b.set(fx.dim); B.update(rdt || dt);
      if (follow) { follow.position.copy(R.camera.position); follow.position.y += 8; follow.intensity = 500 * fx.dim; }
      if (fx.alarm) for (const [i, l] of warm.entries()) { l.color.setRGB(1, 0.25, 0.15); l.intensity = K.warm * fx.dim * (0.6 + 0.4 * Math.sin(t * 4 + i * 2)); }
      fx.dim = fin(g).dim ?? 1;
      env?.update();
    },
    dispose() { B.dispose(); w.userData.dispose?.(); env?.dispose(); M.dispose(); },
  };
}
