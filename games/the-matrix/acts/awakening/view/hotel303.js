import { THREE, model, take, pool, beam, flare, state, damp, full, gain, lux, clamp, own } from './kit.js';
import { pointOf } from './rig.js';

// Dressing for the shared hotel set on the night of the opening. Bound to a temporary prop, so it leaves with the beat.
// State: torches [actor ids], aim {id: [x,y,z] | actorId}, dropped [[x,y,z,yaw]], bulb 0..1, back 0..1,
// house 0..1 (the host set's own lights), flare (multiplier), hall 0..1 (light down the corridor),
// stage {at, k} (key and wall wash that travel with the camera for the frozen kick).
export async function dress(V) {
  const g = V.g, R = V.R, st = state(g), root = new THREE.Group(); root.userData.fixed = true;
  const M = await model(R, 'hotel303');
  const B = st.room, real = !!g.setDef.anchors.room_back, rich = full(R);
  const put = (n, x, y, z, yaw = 0) => { const o = take(M, n); o.position.set(x, y, z); o.rotation.y = yaw; root.add(o); return o; };
  let boards = null;
  if (B) {
    const bags = put('bags', B.e - 0.7, 0, B.n + 0.7, 0.4); bags.scale.setScalar(0.8);
    const b2 = bags.clone(); b2.position.set(B.w + 1.6, 0, B.n + 0.5); b2.rotation.y = 2; b2.scale.setScalar(0.65); root.add(b2);
    const wall = put('stencil', (B.w + B.e) / 2 + 0.4, 0, B.n + (real ? 0.08 : 0.04)); wall.scale.x = Math.min(1, (B.e - B.w - 1) / 6.4); boards = own(wall, /stencil/);
    const tb = g.props.get('table'); if (tb) put('rig', tb.pos[0] - 0.1, tb.pos[1] + 0.75, tb.pos[2] - 0.05, real ? Math.PI : 0);
  }

  // Dim the host set's own practicals and haze while this dressing is up.
  const undo = [], S = V.set?.S;
  // The renderer shortens every range once too many lights overlap, and nothing makes up for that under
  // fixed exposure. So the host's lamps in the room give way to ours, and the rest stay short and nearby.
  const host = (S?.fixed || []).filter(f => f.l && 'intensity' in f.l).map(f => {
    const p = f.s.pos, d0 = f.l.distance, mine = !!(rich && B && p);
    if (mine && d0) { f.l.distance = Math.min(d0, 6); undo.push(() => { f.l.distance = d0; }); }
    return { f, p: mine ? p : null, off: mine && p[0] > B.w && p[0] < B.e && p[2] > B.n - 0.5 && p[2] < B.s + 0.5 };
  });
  const setHouse = (k, cam) => {
    if (!S?.fixed) return;
    for (const { f, p, off } of host) f.l.intensity = off || p && Math.hypot(p[0] - cam.x, p[2] - cam.z) > 9 ? 0 : (f.base ?? f.s.intensity) * k * (f.s.k ?? 1);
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
    if (rich) { const l = R.addLight({ temp: true, bounce: 0, fxShare: 0.3, ...d }); owned.push(l); return l; }
    if (i > 0) return null;
    const l = d.type === 'spot' ? new THREE.SpotLight(d.color, 0, d.range, d.angle, 0.5, 2) : new THREE.PointLight(d.color, 0, d.range, 2);
    root.add(l); if (l.target) root.add(l.target); return l;
  };
  const det = V.q.detail > 0, N = rich ? (det ? 3 : 1) : 1;
  const torches = [];
  for (let i = 0; i < 4; i++) {
    const o = new THREE.Group(), body = src.clone(), fl = flare(col, 0.5); o.add(body); root.add(o, fl);
    const l = i < N ? mkLight({ type: 'spot', pos: [0, 1, 0], target: [0, 1, 1], color: col, intensity: 0, range: 10, angle: 0.24, penumbra: 0.5, shadow: i === 0 && V.q.detail > 1 && !st.bulb, volumetric: 0, priority: 3 }, i) : null;
    const b = beam(col, 8, 0.03, 1.9, 0.3); root.add(b); let spot = null;
    if (!rich || !l) { spot = pool(col, 2.4, 2.4, 0.4, [0, 0, 0]); root.add(spot); }
    torches.push({ o, body, fl, l, b, spot, dir: new THREE.Vector3(0, 0, 1), init: false });
  }
  const fill = B ? mkLight({ type: 'point', pos: [(B.w + B.e) / 2, 2.7, (B.n + B.s) / 2], color: 0x9cc8d0, intensity: 0, range: 8, volumetric: 0, priority: 3, contact: false }, 0) : null;
  const back = B ? mkLight({ type: 'spot', pos: [B.e - 0.3, 2.4, (B.n + B.s) / 2], target: [B.w + 2, 0.5, (B.n + B.s) / 2 - 0.5], color: 0x60c8d8, intensity: 0, range: 9, angle: 0.6, penumbra: 0.8, volumetric: 0 }, 1) : null;
  const wash = B ? mkLight({ type: 'spot', pos: [(B.w + B.e) / 2 - 0.8, 2.6, B.n + 3], target: [(B.w + B.e) / 2 + 0.6, 1.7, B.n], color: 0x9fd8c8, intensity: 0, range: 6, angle: 0.7, penumbra: 0.9, volumetric: 0, contact: false }, 2) : null;

  // Corridor: a glow at the far end to cut silhouettes against, and a softer one over the officers.
  const hall = B && st.hall ? [mkLight({ type: 'point', pos: [0, 2.5, 11], color: 0x70c8d0, intensity: 0, range: 9, volumetric: 0, priority: 2 }, 3), mkLight({ type: 'point', pos: [0.3, 2.8, 3], color: 0x90c8d0, intensity: 0, range: 7, volumetric: 0, priority: 2 }, 4)] : [];
  const glow = B && st.hall ? pool(0x50b8c8, 5, 3.6, 0.3, [0, 1.7, 13.8], [0, Math.PI, 0]) : null; if (glow) { glow.visible = false; root.add(glow); }
  // Frozen kick: a hard key beside the lens throws her shadow on the wall, and a wash lifts that wall.
  const key = B && st.bulb ? mkLight({ type: 'spot', pos: [0, 2, 0], target: [0, 1, 1], color: 0xe8f0e0, intensity: 0, range: 10, angle: 0.5, penumbra: 0.7, radius: 0.08, shadow: V.q.detail > 1, volumetric: 0, priority: 6, specular: 0.8, fxShare: 0 }, 0) : null;
  const wallK = B && st.bulb ? mkLight({ type: 'spot', pos: [0, 2, 0], target: [0, 1, 1], color: 0x90d0d0, intensity: 0, range: 9, angle: 0.7, penumbra: 1, only: 'world', volumetric: 0, priority: 5, fxShare: 0, contact: false }, 5) : null;

  // Cold light slanting in from the east side, and down the corridor.
  const vol = d => { if (!rich || !det) return null; const v = R.addVolume({ type: 'shaft', temp: true, ...d }); owned.push(v); return v; };
  const ray = B ? vol({ pos: [B.e - 0.2, 2.5, (B.n + B.s) / 2], target: [B.w + 2, 0, (B.n + B.s) / 2 - 0.5], size: [1.1, 1.6], color: 0x60c8d8, intensity: 0, soft: 0.7 }) : null;
  const hallRay = B && st.hall ? vol({ pos: [0, 2.6, 13.5], target: [0, 0.2, 5], size: [1.6, 1.8], color: 0x70c8d0, intensity: 0, soft: 0.8 }) : null;
  const cleanup = () => { for (const l of owned) if (!l.dead) l.remove(); owned.length = 0; for (const f of undo.splice(0)) f(); };
  root.addEventListener('removed', cleanup);

  const v = new THREE.Vector3(), to = new THREE.Vector3(), d = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  let t = 0, fk = 0, first = true;
  // Is a body between the torch and the lens?
  const blocked = (o, dir, len, self) => { for (const a of g.actors.values()) { if (a === self || !a.visible) continue; for (const p of [a.eye, a.chest]) { n.fromArray(p).sub(o); const s = n.dot(dir); if (s > 0 && s < len && n.addScaledVector(dir, -s).lengthSq() < 0.03) return true; } } return false; };
  root.userData.update = dt => {
    t += dt; const tr = g.player, G = gain(R), cam = R.camera.position;
    const S0 = st.stage, hk = st.hall ?? 0, inRoom = !B || cam.x > B.w - 0.2;
    setHouse(S0 ? 0 : st.house ?? 0.15, cam);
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
      const far = clamp(Math.min(len, reach), 1.2, 7), k = power * (st.torch ?? 1), lamp = reach > 50 ? 2.2 : 1.2;
      if (T.l) {
        T.l.position.copy(v); T.l.target.position.copy(to); T.l.target.updateMatrixWorld();
        if (rich) T.l.distance = clamp(len + 2, 4, 11);
        T.l.intensity = S0 && i > 0 ? 0 : (rich ? lux(R, 0.6 * lamp, far) : 20) * k;
      }
      c.subVectors(cam, v); const cd = c.length(); c.divideScalar(cd || 1);
      const face = Math.max(0, c.dot(T.dir));
      T.b.position.copy(v); T.b.lookAt(to); const bl = Math.min(len, reach + 1.5, 10); T.b.scale.set(bl / 8, bl / 8, bl / 8);
      T.b.material.uniforms.opacity.value = G * 0.9 * k * (st.haze ?? 1) * (1 - 0.75 * face ** 4) * clamp(bl / 5, 0.4, 1);
      if (T.spot) {
        T.spot.visible = !!hit; if (hit) { T.spot.position.set(hit.pos[0] + hit.normal[0] * 0.03, hit.pos[1] + hit.normal[1] * 0.03, hit.pos[2] + hit.normal[2] * 0.03); T.spot.quaternion.setFromUnitVectors(Z, n.fromArray(hit.normal)); T.spot.scale.setScalar(clamp(len / 4, 0.4, 1.5)); }
      }
      // Flare when the beam points at the lens and nothing stands between.
      T.fl.position.copy(v); T.fl.visible = g.world.clear(v.toArray(), cam.toArray(), 'cam') && !blocked(v, c, cd, a);
      T.fl.material.uniforms.k.value = G * power * (0.06 + 0.6 * face ** 8) * (st.flare ?? 1);
      T.fl.material.uniforms.s.value = clamp(cd * 0.16, 0.15, 2.5) * (0.5 + face);
    });
    fk = first ? (st.bulb ?? 0) : damp(fk, st.bulb ?? 0, 4, dt || 0.016); first = false;
    if (fill) fill.intensity = (rich ? lux(R, 0.9, 3) : 6) * fk;
    if (wash) wash.intensity = S0 ? 0 : lux(R, 0.5, 3.4) * (st.wash ?? 0);
    if (hall[0]) hall[0].intensity = lux(R, 2.5, 4) * hk;
    if (hall[1]) hall[1].intensity = lux(R, 0.6, 3) * hk;
    if (glow) { glow.visible = hk > 0; glow.material.opacity = 0.4 * hk * G; }
    // During the frozen kick the boards give back less ambient light and the key makes it up, so her shadow reads.
    const hard = S0 && key?.castShadow ? 1 : 0;
    if (boards) boards.color.setScalar(hard ? 0.55 : 1);
    if (key) {
      key.intensity = 0; if (wallK) wallK.intensity = 0;
      if (S0) {
        to.fromArray(S0.at); d.subVectors(cam, to); d.y = 0; d.normalize();
        // Swung a little off the lens axis, so her shadow stands beside her on the boards.
        c.set(d.x * 0.965 + d.z * 0.26, 0, d.z * 0.965 - d.x * 0.26);
        v.copy(to).addScaledVector(c, 3.2); v.y = 1.8; v.x = clamp(v.x, B.w + 0.2, B.e - 0.2); v.z = clamp(v.z, B.n + 0.2, B.s - 0.2);
        key.position.copy(v); key.target.position.copy(to).addScaledVector(c, -0.6); key.target.position.y -= 0.1; key.target.updateMatrixWorld();
        key.intensity = (rich ? lux(R, hard ? 5 : 2.6, v.distanceTo(to)) : 20) * S0.k;
        if (wallK) {
          // Darker walls further round the orbit take more light.
          v.copy(to).addScaledVector(d, 1.2); v.y = 2.4; n.copy(to).addScaledVector(d, -4); n.y = 1.7;
          wallK.position.copy(v); wallK.target.position.copy(n); wallK.target.updateMatrixWorld();
          wallK.intensity = lux(R, 0.3 + 3.2 * clamp(1 - d.z * 1.2, 0, 1), 3.5) * S0.k;
        }
      }
    }
    if (back) back.intensity = S0 || !inRoom ? 0 : lux(R, 0.8, 5) * (st.back ?? fk);
    if (ray) ray.intensity = S0 || !inRoom ? 0 : 0.8 * Math.min(1, st.back ?? fk);
    if (hallRay) hallRay.intensity = 0.5 * hk;
  };
  return root;
}
