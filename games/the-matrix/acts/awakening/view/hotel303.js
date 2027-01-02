import { THREE, asset, take, pool, beam, flare, state, damp, full, gain, lux, clamp } from './kit.js';
import { pointOf } from './rig.js';

// Dressing for the shared hotel set on the night of the opening. Bound to a temporary prop, so it leaves with the beat.
// State: torches [actor ids], aim {id: [x,y,z] | actorId}, dropped [[x,y,z,yaw]], bulb 0..1, back 0..1,
// house 0..1 (the host set's own lights), flare (multiplier).
export async function dress(V) {
  const g = V.g, R = V.R, st = state(g), root = new THREE.Group(); root.userData.fixed = true;
  const M = await R.loadModel(asset('hotel303.glb'));
  const B = st.room, real = !!g.setDef.anchors.room_back, rich = full(R);
  const put = (n, x, y, z, yaw = 0) => { const o = take(M, n); o.position.set(x, y, z); o.rotation.y = yaw; root.add(o); return o; };
  if (B) {
    const bags = put('bags', B.e - 0.7, 0, B.n + 0.7, 0.4); bags.scale.setScalar(0.8);
    const b2 = bags.clone(); b2.position.set(B.w + 1.6, 0, B.n + 0.5); b2.rotation.y = 2; b2.scale.setScalar(0.65); root.add(b2);
    put('stencil', (B.w + B.e) / 2 + 0.6, 1.65, B.n + (real ? 0.06 : 0.03));
    const tb = g.props.get('table'); if (tb) put('rig', tb.pos[0] - 0.1, tb.pos[1] + 0.75, tb.pos[2] - 0.05, real ? Math.PI : 0);
  }

  // Dim the host set's own practicals and haze while this dressing is up.
  const undo = [], S = V.set?.S;
  const setHouse = k => {
    if (!S?.fixed) return;
    for (const f of S.fixed) if (f.l && 'intensity' in f.l) f.l.intensity = (f.base ?? f.s.intensity) * k * (f.s.k ?? 1);
    S.glow?.('bulb', k);
  };
  if (S && V.root) {
    for (const o of V.root.children) {
      const m = o.material; if (!m || !o.visible) continue;
      if (o.geometry?.isInstancedBufferGeometry && m.uniforms?.k) { const k0 = m.uniforms.k.value; m.uniforms.k.value = k0 * 0.25; undo.push(() => { m.uniforms.k.value = k0; }); }
      else if (o.userData.L || o.isPoints) { o.visible = false; undo.push(() => { o.visible = true; }); }
    }
    const b0 = S.M?.glow?.bulb?.emissiveIntensity;
    undo.push(() => { S.dimLights?.(null, 1); if (b0 !== undefined) S.M.glow.bulb.emissiveIntensity = b0; });
  }

  const src = take(M, 'torch'), col = 0xbff4ff;
  const owned = [];
  const mkLight = (d, i) => {
    if (rich) { const l = R.addLight({ temp: true, bounce: 0, ...d }); owned.push(l); return l; }
    if (i > 0) return null;
    const l = d.type === 'spot' ? new THREE.SpotLight(d.color, 0, d.range, d.angle, 0.5, 2) : new THREE.PointLight(d.color, 0, d.range, 2);
    root.add(l); if (l.target) root.add(l.target); return l;
  };
  const det = V.q.detail > 0, N = rich ? (det ? 4 : 2) : 1;
  const torches = [];
  for (let i = 0; i < 4; i++) {
    const o = new THREE.Group(), body = src.clone(), fl = flare(col, 0.5); o.add(body); root.add(o, fl);
    const l = i < N ? mkLight({ type: 'spot', pos: [0, 1, 0], target: [0, 1, 1], color: col, intensity: 0, range: 16, angle: 0.24, penumbra: 0.5, shadow: i === 0 && V.q.detail > 1, volumetric: 0, priority: 3 }, i) : null;
    const b = beam(col, 8, 0.03, 1.9, 0.3); root.add(b); let spot = null;
    if (!rich || !l) { spot = pool(col, 2.4, 2.4, 0.4, [0, 0, 0]); root.add(spot); }
    torches.push({ o, body, fl, l, b, spot, dir: new THREE.Vector3(0, 0, 1), init: false });
  }
  const fill = B ? mkLight({ type: 'point', pos: [(B.w + B.e) / 2, 2.7, (B.n + B.s) / 2], color: 0x9cc8d0, intensity: 0, range: 11, volumetric: 0 }, 0) : null;
  const back = B ? mkLight({ type: 'spot', pos: [B.e - 0.3, 2.4, (B.n + B.s) / 2], target: [B.w + 2, 0.5, (B.n + B.s) / 2 - 0.5], color: 0x60c8d8, intensity: 0, range: 12, angle: 0.6, penumbra: 0.8, volumetric: 0 }, 1) : null;

  const wash = B ? mkLight({ type: 'spot', pos: [(B.w + B.e) / 2 - 0.8, 2.6, B.n + 3], target: [(B.w + B.e) / 2 + 0.6, 1.7, B.n], color: 0x9fd8c8, intensity: 0, range: 8, angle: 0.5, penumbra: 0.9, volumetric: 0 }, 2) : null;

  const cleanup = () => { for (const l of owned) if (!l.dead) l.remove(); owned.length = 0; for (const f of undo.splice(0)) f(); };
  root.addEventListener('removed', cleanup);

  const v = new THREE.Vector3(), to = new THREE.Vector3(), d = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  let t = 0, fk = 0, first = true;
  // Is a body between the torch and the lens?
  const blocked = (o, dir, len, self) => { for (const a of g.actors.values()) { if (a === self || !a.visible) continue; for (const p of [a.eye, a.chest]) { n.fromArray(p).sub(o); const s = n.dot(dir); if (s > 0 && s < len && n.addScaledVector(dir, -s).lengthSq() < 0.03) return true; } } return false; };
  root.userData.update = dt => {
    t += dt; const tr = g.player, G = gain(R), cam = R.camera.position;
    setHouse(st.house ?? 0.15);
    const held = (st.torches || []).map(id => g.actor(id)).filter(a => a && a.visible && a.alive && a.held.handL);
    const drop = st.dropped || [];
    torches.forEach((T, i) => {
      const a = held[i], p = !a && drop[i - held.length];
      const on = !!(a || p);
      T.o.visible = T.fl.visible = T.b.visible = on; if (T.spot) T.spot.visible = on;
      if (!on) { if (T.l) T.l.intensity = 0; T.init = false; return; }
      let power = 1, reach = 99;
      if (a) {
        const f = V.figure(a); T.body.visible = false;
        if (f?.bones?.handL) { pointOf(f, 'handL', v); v.x += Math.sin(a.yaw) * 0.12; v.z += Math.cos(a.yaw) * 0.12; } else v.fromArray(a.at(-0.3, 1.55, 0.45));
        const aim = st.aim?.[a.id];
        const tgt = typeof aim === 'string' ? g.actor(aim) : !aim && tr && a.pos[0] > 1.6 && Math.hypot(tr.pos[0] - a.pos[0], tr.pos[2] - a.pos[2]) < 10 ? tr : null;
        if (Array.isArray(aim)) to.fromArray(aim);
        else if (tgt) { const e = tgt.eye; to.set(e[0] + Math.sin(t * 1.3 + i) * 0.15, e[1] - 0.4 + Math.sin(t + i * 2) * 0.1, e[2] + Math.cos(t * 1.1 + i) * 0.15); reach = v.distanceTo(to); }
        else { const y = a.yaw + Math.sin(t * 0.8 + i * 2) * 0.3; to.set(v.x + Math.sin(y) * 8, 0.2 + Math.sin(t * 1.1 + i) * 0.6, v.z + Math.cos(y) * 8); }
        d.subVectors(to, v).normalize();
        if (!T.init || T.who !== a) { T.dir.copy(d); T.init = true; T.who = a; } else T.dir.lerp(d, 1 - Math.exp(-10 * (dt || 0.016))).normalize();
      } else {
        const yaw = p[3] ?? i * 2.4 + 0.6; v.set(p[0], 0.05, p[2]); T.dir.set(Math.sin(yaw), 0.04, Math.cos(yaw)).normalize(); T.body.visible = true; power = 0.7; T.who = null;
      }
      T.o.position.copy(v); T.o.lookAt(to.copy(v).add(T.dir));
      const hit = g.world.raycast(v.toArray(), T.dir.toArray(), 14, 'shot'), len = hit ? hit.t : 12;
      // Keep the lit subject at a steady level however near the torch is.
      const far = clamp(Math.min(len, reach), 1.2, 7), k = power * (st.torch ?? 1);
      if (T.l) { T.l.position.copy(v); T.l.target.position.copy(to); T.l.target.updateMatrixWorld(); T.l.intensity = (rich ? lux(R, 0.7, far) : 20) * k; }
      c.subVectors(cam, v); const cd = c.length(); c.divideScalar(cd || 1);
      const face = Math.max(0, c.dot(T.dir));
      T.b.position.copy(v); T.b.lookAt(to); const bl = Math.min(len, reach + 1.5, 10); T.b.scale.set(bl / 8, bl / 8, bl / 8);
      T.b.material.uniforms.opacity.value = G * 0.9 * k * (1 - 0.75 * face ** 4) * clamp(bl / 5, 0.4, 1);
      if (T.spot) {
        T.spot.visible = !!hit; if (hit) { T.spot.position.set(hit.pos[0] + hit.normal[0] * 0.03, hit.pos[1] + hit.normal[1] * 0.03, hit.pos[2] + hit.normal[2] * 0.03); T.spot.quaternion.setFromUnitVectors(Z, n.fromArray(hit.normal)); T.spot.scale.setScalar(clamp(len / 4, 0.4, 1.5)); }
      }
      // Flare when the beam points at the lens and nothing stands between.
      T.fl.position.copy(v); T.fl.visible = g.world.clear(v.toArray(), cam.toArray(), 'cam') && !blocked(v, c, cd, a);
      T.fl.material.uniforms.k.value = G * power * (0.06 + 0.6 * face ** 8) * (st.flare ?? 1);
      T.fl.material.uniforms.s.value = clamp(cd * 0.16, 0.15, 2.5) * (0.5 + face);
    });
    fk = first ? (st.bulb ?? 0) : damp(fk, st.bulb ?? 0, 4, dt || 0.016); first = false;
    if (fill) fill.intensity = (rich ? lux(R, 1.1, 3) : 6) * fk;
    if (wash) wash.intensity = lux(R, 0.25, 3.4) * (st.wash ?? 0);
    if (back) back.intensity = lux(R, 1.0, 5) * (st.back ?? fk);
  };
  return root;
}
