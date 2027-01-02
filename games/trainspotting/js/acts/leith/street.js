// Life on the streets of `leith` and `mates`: crowds that keep pace with the camera and part for runners,
// handheld chase coverage, and the gloom under a bridge.
import { mulberry, clamp, wrap } from '../../core/world.js';
import { N } from './kit.js';

export const SHOPPERS = ['man', 'woman', 'woman2', 'man3', 'oldwoman', 'woman3', 'man2', 'oldman', 'tourist'];

// The stage behind a drawing kit, once someone is standing on it.
export function stageOf(kit) {
  for (const id in kit.g.cast) { const f = kit.figure(id); if (f?.stage) return f.stage; }
  return null;
}

// Runs fn(dt) each frame once the camera has moved, so that what depends on the view is right on the frame of a cut.
export function afterCamera(kit, fn) {
  let st = null, acc = 0;
  const hook = () => { const a = acc; acc = 0; try { fn(a, st); } catch (e) { st.afterCam.delete(hook); console.error(e); } };
  return { update(dt) {
    acc += dt; if (st || !(st = stageOf(kit))) return;
    if (!st.afterCam) { const S = st, set = st.afterCam = new Set(), move = st.camera; st.camera = d => { move.call(S, d); for (const f of set) f(); }; }
    st.afterCam.add(hook);
  }, dispose() { st?.afterCam.delete(hook); } };
}

// Soft shade on the ground under many people at once.
function blobs(kit, n) {
  const { THREE } = kit, g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6,
    blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    uniforms: { uK: { value: 0.5 } },
    vertexShader: 'varying vec2 vU; void main(){ vU = uv * 2.0 - 1.0; gl_Position = projectionMatrix * viewMatrix * modelMatrix * instanceMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; varying vec2 vU; void main(){ float a = 1.0 - smoothstep(0.0, 1.0, length(vU)); gl_FragColor = vec4(0.0, 0.0, 0.0, a * a * uK); }' });
  const o = kit.add(new THREE.InstancedMesh(g, m, n)); o.frustumCulled = false; o.renderOrder = 1; o.count = 0; o.userData.m = 'blobs';
  return o;
}

// People going up and down a straight street that runs along Z.
// lanes: [{ x0, x1, share, stand, face }] across the street. The crowd fills `span` metres around wherever the camera looks,
// between z0 and z1. The handle's `lane` ({ x, half }) keeps a corridor clear; `part` is how far people step aside.
export function footfall(g, n, { lanes, z0, z1, span = 70, models = SHOPPERS, seed = 5, speed = 1.3, anims = ['idle', 'look', 'idle2', 'talk', 'arms', 'listen'], clear = [] }) {
  const R = mulberry(seed), total = lanes.reduce((s, l) => s + (l.share || 1), 0), folk = [];
  while (folk.length < n) {
    let u = R() * total, L = lanes[0]; for (const l of lanes) { u -= l.share || 1; if (u <= 0) { L = l; break; } }
    const x = L.x0 + (L.x1 - L.x0) * R(), s = R() * span, dir = R() < 0.5 ? 1 : -1, pace = 0.8 + R() * 0.4, k = R() < 0.35 ? 2 : 1;
    for (let i = 0; i < k && folk.length < n; i++) {
      const stand = !!L.stand, a = R() * 6.28;
      folk.push(stand ? { x: x + (k > 1 ? Math.sin(a + i * 3.14) * 0.45 : 0), s: s + (k > 1 ? Math.cos(a + i * 3.14) * 0.45 : 0), ry: k > 1 ? a + i * 3.14 + Math.PI : (L.face ?? R() * 6.28) + (R() - 0.5) * 0.8, anim: k > 1 ? ['talk', 'listen'][i] : anims[Math.floor(R() * anims.length)], v: 0, L }
        : { x: Math.min(L.x1, x + i * 0.6), s: s + i * 0.15, ry: dir > 0 ? 0 : Math.PI, anim: '>1.35', v: dir * speed * pace, pace, L });
    }
  }
  const mid = clamp(g.me.z, z0, z1);
  const H = g.throng(n, { at: folk.map((f, i) => [f.x, clamp(mid - span / 2 + f.s, z0, z1), f.ry, f.anim, i]) /* the index rides in y */, models, speed, seed, part: 0, lens: 1.2, vary: 1.3, shadow: false });
  const S = { H, lane: null, part: 1.5, clear, off: false, remove() { H.remove(); D.remove(); } };
  const D = g.gfx(kit => {
    const { THREE } = kit, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), F = new THREE.Vector3();
    let T = null, last = null, B = null;
    const A = afterCamera(kit, (dt, st) => {
      const t = st.throngs[H.id]; if (!t?.ready || !t.groups) return;
      if (T !== t) {
        T = t; for (const p of T.people) { p.f = folk[p.y]; p.pace = p.f.pace || 1; p.side = 0; p.ry = p.f.ry; }
        T.pose(); T.update = () => { T.root.visible = !H.hidden; };
        for (const G of T.groups) { G.a0 = G.anim.array.slice(); G.t0 = G.mesh.geometry.attributes.iTint.array.slice(); }
        B = blobs(kit, T.people.length);
      }
      const cam = kit.camera; cam.getWorldDirection(F);
      const fl = Math.hypot(F.x, F.z) || 1, fz = F.z / fl, fx = F.x / fl, edge = Math.cos(Math.min(1.5, Math.atan(Math.tan(cam.fov * Math.PI / 360) * cam.aspect) + 0.2));
      const c = cam.position.z + fz * (span / 2 - 12), jump = last === null || Math.abs(c - last) > 15; last = c;
      const runners = []; for (const id in g.cast) { const a = g.cast[id]; if (!a.hidden && !a.extra) runners.push(a); }
      const e = jump ? 1 : 1 - Math.exp(-4 * dt); let nb = 0;
      for (const G of T.groups) {
        let shown = 0; const tint = G.mesh.geometry.attributes.iTint;
        G.list.forEach((p, i) => {
          const f = p.f; f.s += f.v * dt;
          const z = c - span / 2 + ((((f.s - (c - span / 2)) % span) + span) % span);
          let x = f.x, gone = z < z0 || z > z1 || S.off || S.clear.some(q => Math.hypot(q[0] - x, q[1] - z) < q[2]);
          if (!gone && f.v === 0 && g.w.blocked(x, z, 0.25)) gone = true;
          let want = 0;
          if (S.lane) { const d = x - S.lane.x, h = S.lane.half; if (Math.abs(d) < h && z > (S.lane.z0 ?? -1e9) && z < (S.lane.z1 ?? 1e9)) want = (d < 0 ? -h : h) - d + (d < 0 ? -1 : 1) * (p.ph * 1.4 - 0.3); }
          for (const a of runners) {
            const dz = z - a.z, dx = x + want - a.x, ahead = dz * Math.cos(a.ry);
            if (ahead > -1.5 && ahead < 9 && Math.abs(dx) < S.part) want += ((dx < 0 ? -1 : 1) * S.part - dx);
          }
          if (Math.abs(z - (p.z ?? z)) > span / 2) p.side = want; else p.side += (want - p.side) * e;
          x = clamp(x + p.side, f.L.min ?? f.L.x0 - 0.4, f.L.max ?? f.L.x1 + 0.4);
          p.x = x; p.z = z; p.y = g.w.height(x, z); p.gone = gone;
          const dx = x - cam.position.x, dz = z - cam.position.z, d = Math.hypot(dx, dz);
          if (!gone && (d < (H.lens || 1.2) || (d > 4 && (dx * fx + dz * fz) / d < edge && fl > 0.5))) gone = true;
          // nobody between the lens and whoever it is on
          if (!gone && S.keep) { const k = S.keep, kx = k.x - cam.position.x, kz = k.z - cam.position.z, kl = Math.hypot(kx, kz) || 1, along = (dx * kx + dz * kz) / kl; if (along > -0.5 && along < kl + 0.5 && Math.abs(dx * kz - dz * kx) / kl < 0.7 + along * 0.25) gone = true; }
          if (gone) return;
          // only those in view are drawn
          for (let j = 0; j < 4; j++) { G.anim.array[shown * 4 + j] = G.a0[i * 4 + j]; tint.array[shown * 4 + j] = G.t0[i * 4 + j]; }
          G.mesh.setMatrixAt(shown++, M.compose(P.set(x, p.y, z), Q.setFromAxisAngle(UP, p.ry), Sc.setScalar(p.s)));
          if (d < 40) B.setMatrixAt(nb++, M.makeScale(1.1, 1, 1.1).setPosition(x, p.y + 0.02, z));
        });
        G.mesh.count = shown; G.mesh.visible = shown > 0; G.mesh.instanceMatrix.needsUpdate = G.anim.needsUpdate = tint.needsUpdate = true;
      }
      B.count = nb; B.visible = !H.hidden; B.instanceMatrix.needsUpdate = true;
    });
    return { update: A.update, dispose() { A.dispose(); if (B) { B.geometry.dispose(); B.material.dispose(); B.dispose(); } } };
  });
  return S;
}

// Saturday on Princes Street.
export function princes(g, n = 120, o = {}) {
  return footfall(g, n, { z0: -8, z1: 360, lanes: [
    { x0: 2.4, x1: 8.8, share: 6, min: 1.3, max: 9.7 },
    { x0: 9.0, x1: 9.5, share: 2, stand: true, face: Math.PI / 2, min: 8.6, max: 9.7 },
    { x0: 1.9, x1: 2.5, share: 1, stand: true, min: 1.5, max: 3 },
    { x0: -14.2, x1: -13, share: 1.2 },
  ], ...o });
}

// A handheld camera running with someone. Offsets are in their frame: `side` to their left, `fwd` ahead, `h` up.
// `look` is the point aimed at in the same terms. `shake` scales the operator's footfall.
export function chaseCam(g, who, o) { return g.cam({ mode: 'fn', fn: handheld(g, who, o) }); }
export function handheld(g, who, { side = 0, fwd = 2, h = 1.4, look = [0, 1.3, 0], fov = 50, shake = 1, to = null, sec = 4, roll = 0, dof = 0.35, rig = {} }) {
  let t = 0, base = null, x = null, z = 0;
  const p0 = g.who(who) || g.me, light = rig && { on: p0, ...rig };
  return dt => {
    const p = g.who(who) || g.me; t += dt;
    if (base === null || Math.hypot(p.x - x, p.z - z) > 4) { base = p.ry; x = p.x; z = p.z; }
    base += wrap(p.ry - base) * (1 - Math.exp(-4 * dt)); x = p.x; z = p.z;
    const u = to ? Math.min(1, t / sec) : 0, L = (a, k) => to && to[k] !== undefined ? a + (to[k] - a) * u : a;
    const m = (g.motion ?? 1) * shake, S = Math.sin(base), C = Math.cos(base);
    const W = (s, y, f) => [x + C * s + S * f, p.y + y, z - S * s + C * f];
    const bob = (Math.abs(Math.sin(t * 8.5)) - 0.6) * 0.035 * m, sw = (Math.sin(t * 4.25) * 0.02 + Math.sin(t * 1.3) * 0.04) * m, jit = Math.sin(t * 23) * 0.004 * m;
    const lk = to?.look ? look.map((v, i) => v + (to.look[i] - v) * u) : look;
    const f = L(fwd, 'fwd'), s = L(side, 'side'), y = L(h, 'h');
    return { pos: W(s + sw, y + bob + jit, f), at: W(lk[0] + sw * 0.5, lk[1] + bob * 0.6, lk[2]), fov: L(fov, 'fov'), roll: roll + Math.sin(t * 4.25) * 0.012 * m, k: 0,
      dof, focus: Math.max(0.5, Math.hypot(s, f, y - Math.min(lk[1], 1.5))), handheld: N.chaseShake * shake, rig: light };
  };
}

// Under a bridge between z0 and z1 the eye opens up for the dark: the mouth blazes and the people inside fall toward silhouette.
export function underpass(g, z0, z1, { dark = N.underpassDark, edge = 7, lift = N.underpassLift } = {}) {
  return g.gfx(kit => {
    const v = kit.view; let A = null, f0, r0, m0 = v.meterK;
    import('../../gfx/figlight.js').then(m => { A = m.figLight; f0 = A.uFill.value.clone(); r0 = A.uRim.value.clone(); });
    const inside = z => { const u = clamp(Math.min(z - Math.min(z0, z1), Math.max(z0, z1) - z) / edge, 0, 1); return u * u * (3 - 2 * u); };
    const H = afterCamera(kit, () => {
      const u = inside(kit.camera.position.z), q = 1 - (1 - dark) * u;
      if (A) { A.uFill.value.copy(f0).multiplyScalar(q); A.uRim.value.copy(r0).multiplyScalar(q); }
      if (m0 !== undefined) v.meterK = m0 * (1 - u);
      v.grade.exp = 1 + lift * u;
    });
    return { update: H.update, dispose() { H.dispose(); if (A) { A.uFill.value.copy(f0); A.uRim.value.copy(r0); } v.grade.exp = 1; if (m0 !== undefined) v.meterK = m0; } };
  });
}
