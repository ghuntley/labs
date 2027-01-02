import * as THREE from '../../../vendor/three.module.min.js';
import { load, halos, shaft, bareEnv, envMap, fin } from '../view/kit.js';
import { mist, water, fall, arcs, shell } from '../view/atmos.js';

export async function build(ctx) {
  const { V, R, root, variant, q, g } = ctx;
  const M = await load(R, 'sewer'); root.add(M.root);
  const attack = variant === 'attack', landed = variant === 'landed';
  const shoal = M.node('shoal'); if (shoal) shoal.visible = landed;
  const fogC = attack ? 0x101a28 : 0x121c28;
  const env = bareEnv(ctx, { bg: fogC, fog: [fogC, 0.0085], env: 0.2, hemi: 0.8, sky: 0x6f8fb8, ground: 0x1a1c20 });

  // Key light from the central shaft and a cool fill. These are sized for a 150 m cavern.
  let key, rim, glowL, flashL, follow = null; const warm = [];
  const WARM = [[58, 20, 0xc8a080], [-58, -15, 0x7090c0], [-50, 45, 0x7090c0]];
  const K = env ? { key: 9000, rim: 0.8, glow: 500, warm: 700, flash: 6000, mist: 1 } : { key: 14000, rim: 0, glow: 900, warm: 2500, flash: 40000, mist: 0.3 };
  if (env) {
    key = new THREE.SpotLight(0x9fc0ff, K.key, 160, 0.55, 0.8, 1.4); key.position.set(6, 58, 8); key.target.position.set(0, -10, 0); root.add(key, key.target);
    if (q.shadows && q.detail > 1) { key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.camera.near = 20; key.shadow.camera.far = 120; key.shadow.bias = -0.001; }
    root.add(new THREE.HemisphereLight(0x5878a0, 0x15171a, 0.6));
    rim = new THREE.DirectionalLight(0x6a90c8, 0.8); rim.position.set(-40, 30, -50); root.add(rim);
    glowL = new THREE.PointLight(0x3aa8ff, K.glow, 60, 1.5); root.add(glowL);
    if (q.detail > 0) for (const [x, z, c] of WARM) { const l = new THREE.PointLight(c, K.warm, 70, 1.5); l.position.set(x, 20, z); root.add(l); warm.push(l); }
    flashL = new THREE.PointLight(0x88bbff, 0, 300, 1.2); root.add(flashL);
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
    flashL = L({ pos: [0, 0, 0], color: 0x88bbff, intensity: 0, range: 300, priority: 10 });
  }

  const live = [];
  const add = o => { root.add(o); if (o.userData.update) live.push(o); return o; };
  const w = add(await water(R, 200, 1000, { color: 0x0a1016, tile: 40, rough: 0.28, metal: 0.3, bump: 0.25, env: env ? envMap(R) : null, envK: 0.12 })); w.position.y = -20;
  const n = Math.round(70 * Math.max(0.3, q.particles ?? 1));
  const m1 = add(mist([-80, -22, -95, 80, -6, 95], n, { size: [30, 60], color: 0x5a6e84, k: 0.9 * K.mist, drift: [1.2, 0, 0.6], flat: 0.45 }));
  const m2 = add(mist([-70, -5, -90, 70, 40, 90], Math.round(n * 0.6), { size: [30, 55], color: 0x4a5c72, k: 0.6 * K.mist, drift: [-0.8, 0, 1], seed: 9 }));
  add(mist([-25, -18, -420, 25, 25, 420], Math.round(n * 0.8), { size: [25, 45], color: 0x40546a, k: 0.8 * K.mist, drift: [0, 0, 2], seed: 3, flat: 0.8 }));
  const BK = env ? 1 : 0.4; const beam = shaft([0, 70, 0], [0, -20, 0], 22, 46, 0x7fa8e0, 0.16 * BK); root.add(beam);
  for (const [x, z] of [[38, 30], [-40, -25], [-35, 40], [40, -38]]) root.add(shaft([x, 52, z], [x * 1.05, -20, z], 12, 22, 0x6f98d0, 0.08 * BK));
  const spouts = JSON.parse(M.extras.spouts || '[]');
  for (const s of spouts) { const l = Math.hypot(s[0], s[2]); add(fall(s, [-s[0] / l, 0, -s[2] / l], s[1] + 20, 7, { out: 6, k: 0.5 })); }
  // far tunnel glow so the view never ends in black
  const far = halos([[0, 8, -300, 160, [0.03, 0.06, 0.1]], [0, 8, 300, 160, [0.03, 0.06, 0.1]], [0, 58, 0, 60, [0.12, 0.18, 0.28]]], { kind: 'soft' }); root.add(far);

  // EMP
  const blast = shell(0x7fb0ff); root.add(blast); const blast2 = shell(0xc0a0ff); root.add(blast2);
  const bolts = arcs(28, { k: 5 }); root.add(bolts);
  const fx = { emp: -1, at: [0, 0, 0], dim: 1, alarm: attack ? 1 : 0 };
  let t = 0;
  const shipObj = () => V.props.get('ship')?.obj;

  return {
    noPlaceholders: true, fx, cache: true,
    resume() { fx.F = undefined; },
    hooks: { emp(a = {}) { fx.emp = 0; fx.at = a.pos || shipObj()?.position.toArray() || [0, 0, 0]; } },
    update(dt, rdt, g) {
      t += dt;
      for (const o of live) o.userData.update(dt);
      const s = shipObj(), pw = s?.visible ? (s.userData.state?.power ?? 1) : 0;
      if (s) glowL.position.set(s.position.x, s.position.y - 7, s.position.z);
      glowL.intensity = K.glow * pw * (0.9 + 0.1 * Math.sin(t * 13));
      key.intensity = K.key * fx.dim; rim.intensity = K.rim * fx.dim; beam.material.color.setRGB(0.5, 0.66, 0.88).multiplyScalar(0.16 * BK * fx.dim);
      if (follow) { follow.position.copy(R.camera.position); follow.position.y += 8; follow.intensity = 500 * fx.dim; }
      if (fx.alarm) for (const [i, l] of warm.entries()) { l.color.setRGB(1, 0.25, 0.15); l.intensity = K.warm * fx.dim * (0.6 + 0.4 * Math.sin(t * 4 + i * 2)); }
      const F = fin(g); if (F !== fx.F) { fx.F = F; fx.emp = -1; fx.seen = null; blast.visible = blast2.visible = bolts.visible = false; flashL.intensity = 0; }
      fx.dim = F.dim ?? 1;
      if (F.emp && F.emp !== fx.seen) { fx.seen = F.emp; fx.emp = 0; fx.at = F.emp; }
      if (fx.emp >= 0) {
        fx.emp += dt; const u = fx.emp, r = 8 + 260 * (1 - Math.exp(-u * 0.9)), k = Math.max(0, 1 - u / 4.5);
        blast.visible = blast2.visible = k > 0; blast.position.fromArray(fx.at); blast2.position.fromArray(fx.at);
        blast.scale.setScalar(r); blast2.scale.setScalar(r * 0.7);
        blast.material.uniforms.k.value = k * 1.3; blast.material.uniforms.t.value = u; blast2.material.uniforms.k.value = k * 0.8; blast2.material.uniforms.t.value = -u * 1.3;
        flashL.position.fromArray(fx.at); flashL.intensity = K.flash * k * k * (0.7 + 0.3 * Math.random());
        bolts.userData.update(dt, k > 0.15 ? () => { const d = new THREE.Vector3().randomDirection(), e = d.clone().add(new THREE.Vector3().randomDirection().multiplyScalar(0.6)).normalize(); const a = d.multiplyScalar(Math.random() < 0.4 ? 5 : r * 0.8).add(blast.position), b = e.multiplyScalar(r).add(blast.position); return [a.toArray(), b.toArray()]; } : null, 8);
        if (k <= 0) { fx.emp = -1; flashL.intensity = 0; }
      }
      env?.update();
    },
    dispose() { env?.dispose(); M.dispose(); },
  };
}
