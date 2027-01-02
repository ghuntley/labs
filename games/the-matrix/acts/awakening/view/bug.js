import { THREE, take, own, halo, clamp, lerp } from './kit.js';

// The tracking bug, assembled from parts modelled in Blender. Head toward +Z.
// userData.pose(t, alive 0..1, frenzy 0..1, glow 0..1)
export function makeBug(src) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const part = n => (src.userData.bug ||= {})[n] ||= take(src, n);
  const head = part('bug_head').clone(), segs = [0, 1, 2].map(i => part('bug_seg' + i)), leg = part('bug_leg'), sting = part('bug_sting').clone();
  const core = own(head, /bugcore/), glow = halo(0xff3010, 0.08, 0.6, [0, 0.012, 0.004]); head.add(glow);
  body.add(head);
  const chain = [], legs = [], N = 9;
  for (let i = 0; i < N; i++) {
    const s = segs[Math.min(2, (i / 3) | 0)].clone(); s.scale.setScalar(1 - (i % 3) * 0.08); body.add(s); chain.push(s);
    if (i < 7) for (const k of [-1, 1]) { const l = new THREE.Group(), m = leg.clone(); if (k < 0) m.rotation.y = Math.PI; l.add(m); l.scale.setScalar(1.1 - i * 0.08); body.add(l); legs.push({ l, i, k }); }
  }
  body.add(sting);
  // Feelers: tapered tubes rebuilt each frame.
  const fm = new THREE.MeshStandardMaterial({ color: 0x2a302c, metalness: 0.8, roughness: 0.35, side: THREE.DoubleSide });
  const feelers = [[-1, 0.11, 0.5], [1, 0.11, 0.5], [-1, 0.07, 1.1], [1, 0.07, 1.1], [-1, 0.05, 1.6], [1, 0.05, 1.6]].map(([k, len, spread], i) => {
    const S = 12, geo = new THREE.BufferGeometry(), pos = new Float32Array((S + 1) * 9), idx = [];
    for (let j = 0; j < S; j++) for (let a = 0; a < 3; a++) { const p = j * 3 + a, q = j * 3 + (a + 1) % 3; idx.push(p, q, p + 3, q, q + 3, p + 3); }
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setIndex(idx);
    const m = new THREE.Mesh(geo, fm); m.frustumCulled = false; body.add(m); return { k, len, spread, i, S, geo, pos };
  });
  g.traverse(o => { if (o.isMesh) o.castShadow = false; });
  g.userData.pose = (t, alive = 1, frenzy = 0, lit = 1) => {
    const sp = 7 + frenzy * 14, amp = (0.004 + frenzy * 0.008) * alive, T = t * sp;
    head.rotation.set(Math.sin(T * 0.7) * 0.1 * alive, Math.sin(T * 0.5) * 0.2 * alive, 0);
    let x = 0, y = 0, z = -0.016, ang = 0, pitch = 0;
    chain.forEach((s, i) => {
      ang = Math.sin(T - i * 0.7) * amp * 40 * (0.4 + i / N); pitch = lerp(0, 0.12, alive) * Math.sin(T * 0.6 - i * 0.5) + (1 - alive) * 0.02;
      const step = 0.0125 - i * 0.0005;
      x -= Math.sin(ang) * step; y += Math.sin(pitch) * step; z -= Math.cos(ang) * step;
      s.position.set(x, y, z); s.rotation.set(pitch, ang, 0, 'YXZ');
    });
    sting.position.set(x, y, z - 0.006); sting.rotation.set(pitch - 0.3 * alive, ang, 0, 'YXZ');
    for (const { l, i, k } of legs) {
      const s = chain[i], ph = T * 1.8 + i * 1.1 + (k > 0 ? Math.PI : 0);
      l.position.set(s.position.x + k * 0.01, s.position.y, s.position.z);
      l.rotation.set(0, k * (0.5 - i * 0.17) * alive + k * 1.3 * (1 - alive) + Math.sin(ph) * 0.35 * alive, k * (Math.cos(ph) * 0.25 * alive - 0.5 * (1 - alive)));
      l.scale.setScalar((1.15 - i * 0.08) * (0.3 + 0.7 * clamp(alive * 1.5 - i * 0.07, 0, 1)));
    }
    for (const f of feelers) {
      const L = f.len * clamp(alive * 1.3 - 0.2, 0.02, 1); let px = f.k * 0.008, py = 0.006, pz = 0.02;
      for (let j = 0; j <= f.S; j++) {
        const u = j / f.S, r = 0.0013 * (1 - u * 0.85);
        for (let a = 0; a < 3; a++) { const an = a * 2.094; f.pos.set([px + Math.cos(an) * r, py + Math.sin(an) * r, pz], j * 9 + a * 3); }
        const yaw = f.k * (f.spread * (0.6 + u) + Math.sin(T * 0.8 + f.i - u * 3) * 0.5 * u), el = 0.5 - u * 0.9 + Math.cos(T * 0.6 + f.i * 2 - u * 4) * 0.5 * u, d = L / f.S;
        px += Math.sin(yaw) * Math.cos(el) * d; py += Math.sin(el) * d; pz += Math.cos(yaw) * Math.cos(el) * d;
      }
      f.geo.attributes.position.needsUpdate = true; f.geo.computeVertexNormals();
    }
    const p = lit * (0.7 + 0.3 * Math.sin(t * 9)); core.emissiveIntensity = 5 * p; glow.material.opacity = 0.6 * p; glow.visible = p > 0.01;
  };
  g.userData.pose(0, 0);
  return g;
}
