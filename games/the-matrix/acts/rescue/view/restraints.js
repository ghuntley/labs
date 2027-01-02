// What holds the prisoner in his chair: steel cuffs and chain on his wrists, electrode pads on his
// temples and the leads that run from them over his chest to the monitoring trolley.
// Everything is fitted to the body that is actually drawn, so it follows changes of costume and motion.
import { THREE, take, cable, plain, rich } from './kit.js';
import { overlay } from './pose.js';
import { fingerPose, FINGER_BONES, HAND_POSES } from '../../../anim/hands.js';
import { OFFICE as O } from '../layout.js';
import { BOUND } from '../pairs.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const _a = V3(), _b = V3(), _c = V3(), _d = V3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = V3(1, 1, 1);

// The first release's costume carried its own pads with stub wires. While that exact outfit is in use,
// leave those pieces out so that ours can take their place.
const LEGACY = ['electrodes', 'headpads'];
function stripLegacy(fig) {
  const wear = fig.rec?.wear, mesh = fig.wearMesh;
  if (!Array.isArray(wear) || !mesh || fig.rescueStripped) return !!fig.rescueStripped;
  const names = wear.map(w => (typeof w === 'string' ? w : w.g));
  if (names.join() !== 'oxfords,trousers,belt,electrodes,headpads') return false;
  const used = (fig.asm?.used || []).filter(it => names.includes(it.name));
  const l = fig.lods?.find(e => e.geo === mesh.geometry);
  if (used.length !== names.length || !l?.L?.index || !l.L.range) return false;
  // Pieces are laid end to end in each level of detail, and these two come last.
  const src = l.L.index.array, out = src.slice(), tail = used.filter(it => LEGACY.includes(it.name));
  if (used.slice(-2).some(it => !LEGACY.includes(it.name))) return false;
  const size = (list, k) => list.reduce((t, it) => t + (it.lods?.[k]?.length || 0), 0), done = new Set();
  for (const [at, n] of l.L.range) {
    if (done.has(at)) continue; done.add(at);
    // Earlier pieces may have lost hidden triangles, so take the finest level that fits.
    const lod = [2, 1, 0].find(k => size(used, k) >= n);
    if (lod === undefined) return false;
    out.fill(0, at + n - size(tail, lod), at + n);
  }
  const index = new THREE.BufferAttribute(out, 1);
  const keep = new THREE.BufferGeometry(); keep.setIndex(index); fig.own?.push(keep);
  l.L = { ...l.L, index }; mesh.geometry.setIndex(index);
  fig.rescueStripped = true;
  return true;
}

// Posed surface points of a figure, in world space, each with the bone that carries it most.
function sample(fig, most = 9000) {
  const pts = [], v = V3();
  fig.root.updateMatrixWorld(true);
  fig.root.traverse(m => {
    if (!m.isSkinnedMesh || !m.visible || /eye|lash|mouth|hair|glass|lens/i.test(m.name)) return;
    const g = m.geometry, P = g.attributes.position, J = g.attributes.skinIndex, W = g.attributes.skinWeight;
    if (!P || !J || !W) return;
    m.skeleton.update();
    const step = Math.max(1, Math.floor(P.count / (most / 3)));
    const idx = g.index, live = fig.rescueStripped && m === fig.wearMesh && idx ? new Set(idx.array.subarray(g.drawRange.start, g.drawRange.start + g.drawRange.count)) : null;
    for (let i = 0; i < P.count; i += step) {
      if (live && !live.has(i)) continue;
      m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld);
      let best = 0, bw = -1;
      for (let c = 0; c < 4; c++) { const w = W.getComponent(i, c); if (w > bw) { bw = w; best = J.getComponent(i, c); } }
      pts.push({ p: v.clone(), bone: m.skeleton.bones[best]?.name || '' });
    }
  });
  return pts;
}

// A point fixed to a bone.
const pin = (bone, world) => ({ bone, p: bone.worldToLocal(world.clone()) });
const at = (k, out) => out.copy(k.p).applyMatrix4(k.bone.matrixWorld);

// Hold the cuffed wrists together behind the chair, under its rails. Some of the animator's struggle comes through.
function bindArms(f) {
  const fingers = new Float64Array(60), pose = [...HAND_POSES.loose];
  let t = 0, strain = 0, w = 0;
  const mid = V3(), tgt = V3();
  const shape = (P, dt, a) => {
    t += dt || 0;
    const fighting = /struggle|spasm/.test(a.act?.clip || '') && a.act.t < a.act.dur;
    strain += ((fighting ? 1 : 0) - strain) * Math.min(1, (dt || 0) * 8);
    const L = P.at('handL'), R = P.at('handR'); mid.addVectors(L, R).multiplyScalar(0.5);
    const home = V3(-BOUND.mid[0], BOUND.mid[1], BOUND.mid[2]);
    // Drift of the animated hands, damped hard: the chain is short.
    const drift = mid.clone().sub(V3(0, 0.61, -0.29)).clampLength(0, 0.2).multiplyScalar(0.05);
    const tug = strain * (0.5 + 0.5 * Math.sin(t * 17));
    home.add(drift); home.x += Math.sin(t * 11) * 0.01 * strain; home.y += tug * 0.015;
    const gap = BOUND.gap + tug * 0.01;
    for (let i = 0; i < 5; i++) pose[i] = HAND_POSES.loose[i] + (HAND_POSES.fist[i] - HAND_POSES.loose[i]) * (0.5 + 0.5 * strain);
    pose[6] = 0.85 + 0.15 * strain;
    // Shoulders dragged down and back by the weight of the arms.
    P.turn('shoulderL', [0, 0, 1], -9); P.turn('shoulderR', [0, 0, 1], 9);
    P.turn('shoulderL', [0, 1, 0], 12); P.turn('shoulderR', [0, 1, 0], -12);
    // Keep the pair within reach of both arms.
    for (let k = 0; k < 3; k++) ['L', 'R'].forEach((s, i) => {
      const g = i ? -1 : 1, sh = P.at('upperArm' + s), max = P.span('arm' + s) * 0.985;
      tgt.set(home.x + g * gap / 2, home.y, home.z).sub(sh);
      const d = tgt.length(); if (d > max) home.addScaledVector(tgt, -(d - max) / d);
    });
    ['L', 'R'].forEach((s, i) => {
      const g = i ? -1 : 1;
      tgt.set(home.x + g * gap / 2, home.y, home.z);
      P.reach('arm' + s, tgt, [g * 0.5, 0.3, -1]);
      const dir = P.at('hand' + s).sub(P.at('foreArm' + s)).normalize();
      // Fists hang on along the forearm, backs of the hands turned out.
      P.hand(s, [dir.x * 0.4 + g * 0.1, -1, -0.15], [-g * 0.6, 0, 0.8]);
      fingerPose(fingers, pose, 0, i);
      FINGER_BONES[i].forEach((n, j) => P.b[n]?.quaternion.fromArray(fingers, j * 4));
    });
  };
  shape.weight = (dt, a) => {
    const on = a.base === 'sit_bound' && Math.hypot(a.pos[0], a.pos[2]) < 0.3;
    w = on ? 1 : Math.max(0, w - (dt || 0.03) * 6);
    return w;
  };
  return overlay(f, shape);
}

// Fit cuffs, pads and the path of each lead to one body.
function fit(fig) {
  const B = fig.bones, pts = sample(fig), k = (fig.height || 1.8) / 1.8;
  const W = n => B[n].getWorldPosition(V3());
  const root = fig.root.matrixWorld, dirW = (x, y, z) => V3(x, y, z).transformDirection(root);
  const out = { cuffs: [], pads: [], leads: [] };

  // Wrists: centre and size of the cross-section just above the joint.
  for (const s of ['L', 'R']) {
    const w = W('hand' + s), e = W('foreArm' + s), ax = e.clone().sub(w).normalize(), c = w.clone().addScaledVector(ax, 0.008 * k);
    const ring = pts.filter(q => Math.abs(_a.subVectors(q.p, c).dot(ax)) < 0.014 && _a.length() < 0.075).map(q => q.p.clone().sub(c).addScaledVector(ax, -_a.dot(ax)));
    let r = 0.036 * k; const off = V3();
    if (ring.length > 8) {
      for (const q of ring) off.add(q); off.multiplyScalar(1 / ring.length).clampLength(0, 0.012);
      const d = ring.map(q => q.distanceTo(off)).sort((x, y) => x - y);
      r = THREE.MathUtils.clamp(d[Math.floor(d.length * 0.8)], 0.03, 0.045);
    }
    out.cuffs.push({ s, off: B['foreArm' + s].worldToLocal(c.clone().add(off)), r });
  }

  // Outermost surface along a ray from inside the body.
  const surf = (from, dir, len = 0.3, rad = 0.018, filter) => {
    let best = -1;
    for (const q of pts) {
      if (filter && !filter(q)) continue;
      _a.subVectors(q.p, from); const t = _a.dot(dir);
      if (t < 0 || t > len || t < best) continue;
      if (_a.addScaledVector(dir, -t).lengthSq() < rad * rad) best = t;
    }
    return best;
  };
  const head = W('head'), eye = B.eyeL && B.eyeR ? W('eyeL').add(W('eyeR')).multiplyScalar(0.5) : head.clone().add(dirW(0, 0.08, 0.08).multiplyScalar(0.11));
  const hq = B.head.getWorldQuaternion(new THREE.Quaternion()), hd = (x, y, z) => V3(x, y, z).applyQuaternion(hq).normalize();
  const skull = eye.clone().addScaledVector(hd(0, 0, -1), 0.085 * k).addScaledVector(hd(0, 1, 0), 0.02 * k);
  const isHead = q => /head|jaw/.test(q.bone), isTorso = q => !/arm|Arm|hand|Hand|thumb|index|middle|ring|pinky|^ua|^fa|elbow/.test(q.bone);
  const on = (from, dir, lift, fallback, len, filter, rad) => { const t = surf(from, dir, len, rad, filter); return from.clone().addScaledVector(dir, (t > 0 ? t : fallback) + lift); };

  for (const [s, g] of [['L', 1], ['R', -1]]) {
    // Temple: above and behind the outer corner of the eye.
    const given = fig.sockets?.['temple' + s];
    let p, n;
    if (given) { given.updateMatrixWorld(true); p = given.getWorldPosition(V3()); n = V3(0, 0, 1).transformDirection(given.matrixWorld); }
    else {
      n = hd(g * 0.8, 0.22, 0.56);
      p = on(skull, n, -0.001, 0.085 * k, 0.16, isHead, 0.012);
      n = hd(g * 0.85, 0.1, 0.5);
    }
    const down = hd(0, -1, -0.15); down.addScaledVector(n, -down.dot(n)).normalize();
    const x = V3().crossVectors(down.clone().negate(), n).normalize(), y = V3().crossVectors(n, x);
    const q = new THREE.Quaternion().setFromRotationMatrix(_m.makeBasis(x, y, n));
    out.pads.push({ bone: B.head, p: B.head.worldToLocal(p.clone()), q: hq.clone().invert().multiply(q), own: !given });

    // The lead falls from the temple in one easy curve, past the jaw and down over the chest.
    const lead = [pin(B.head, p.clone().addScaledVector(down, 0.018).addScaledVector(n, 0.005))];
    lead.push(pin(B.head, p.clone().addScaledVector(down, 0.07).addScaledVector(n, 0.02).addScaledVector(hd(0, 0, -1), 0.01)));
    const neck = W('neck'), chest = W('upperChest'), mid = W('chest'), spine = W('spine');
    const fwd = dirW(0, 0, 1), side = dirW(g, 0, 0), up = V3(0, 1, 0);
    const front = (c, o, lift) => on(c.clone().addScaledVector(side, o * k), fwd, lift, 0.17 * k, 0.35, isTorso, 0.03);
    const c1 = front(chest.clone().addScaledVector(up, 0.05), 0.085 + (g > 0 ? 0.02 : 0), 0.01);
    const hang = at(lead[1], V3()).lerp(c1, 0.5);
    // Clear the jaw and collarbone on the way down.
    const clear = on(neck.clone().addScaledVector(up, 0.03), V3().subVectors(hang, neck).setY(0).normalize(), 0.02, 0.08, 0.2, isTorso, 0.03);
    if (Math.hypot(clear.x - neck.x, clear.z - neck.z) > Math.hypot(hang.x - neck.x, hang.z - neck.z)) { hang.x = clear.x; hang.z = clear.z; }
    lead.push(pin(B.neck, hang), pin(B.upperChest, c1));
    lead.push(pin(B.chest, front(mid.clone().addScaledVector(up, 0.02), 0.1 + (g > 0 ? 0.03 : -0.02), 0.012)));
    lead.push(pin(B.spine, front(spine.clone().addScaledVector(up, 0.02), 0.14, 0.03)));
    out.leads.push(lead);
  }
  return out;
}

// `M` is the office model. Returns the group that stands for the `leads` prop.
export function restraints(ctx, M) {
  const grp = new THREE.Group(); grp.userData.fixed = true; grp.userData.contact = false;
  const body = new THREE.Group(); grp.add(body);
  const hi = rich(ctx.R);
  const cuffs = [0, 1].map(() => { const c = take(M, 'cuff'); body.add(c); return c; });
  const LINKS = 5;
  let linkGeo = null, linkMat = null;
  M.parts.link?.traverse(c => { if (c.isMesh && !linkGeo) { linkGeo = plain(c.geometry); linkMat = c.material; } });
  const chain = new THREE.InstancedMesh(linkGeo || new THREE.TorusGeometry(0.006, 0.002, 4, 8), linkMat || new THREE.MeshStandardMaterial({ color: 0xaaaaaa, metalness: 1, roughness: 0.2 }), LINKS);
  chain.frustumCulled = false; chain.castShadow = hi; body.add(chain);
  const pads = [0, 1].map(() => { const p = take(M, 'pad'); p.traverse(c => { c.castShadow = false; }); body.add(p); return p; });
  const N = hi ? 64 : 32, wire = new THREE.MeshStandardMaterial({ color: 0x5c5e58, roughness: 0.5 });
  wire.userData.finish = { kind: 'plastic' };
  const leads = [0, 1].map(() => { const c = cable(N, 0.0024, 0, hi ? 6 : 4, wire, 0.05); c.castShadow = hi; c.receiveShadow = true; body.add(c); return c; });
  const syringe = take(M, 'syringe'); syringe.visible = false; grp.add(syringe);
  const Y = V3(0, 1, 0);
  const fits = new WeakMap(), ends = [V3(), V3()], curve = new THREE.CatmullRomCurve3([], false, 'centripetal');
  let last = null, age = 0;

  function update(dt, g) {
    const nd = ctx.V?.rescueNeedle; syringe.visible = !!nd;
    if (nd) { syringe.position.copy(nd.tail); _a.crossVectors(nd.dir, Y).normalize(); _b.crossVectors(nd.dir, _a); syringe.quaternion.setFromRotationMatrix(_m.makeBasis(_b, nd.dir, _a)); }
    const a = g.actors.get('morpheus'), f = a && ctx.V?.figs?.get(a), fig = f?.fig;
    const on = !!(fig?.bones?.head && a.visible && a.base === 'sit_bound' && Math.hypot(a.pos[0], a.pos[2]) < 0.3);
    body.visible = on;
    if (!on) return;
    let F = fits.get(fig);
    if (!F) {
      stripLegacy(fig);
      const ov = bindArms(f);
      if (ov) { f.an.update(0, a, { camera: ctx.V.camera, g }); fig.update?.(0, { camera: ctx.V.camera, dist: 2, g }); }
      F = { ov, wait: 2 }; fits.set(fig, F);
    }
    fig.root.updateMatrixWorld(true);
    // Measure once the pose has settled in.
    if (F.wait >= 0) { F.fit = fit(fig); F.wait--; last = null; }
    const { cuffs: C, pads: Pd, leads: Ld } = F.fit, B = fig.bones;

    // Cuffs, locks turned toward each other.
    C.forEach((c, i) => B['foreArm' + c.s].localToWorld(cuffs[i].position.copy(c.off)));
    C.forEach((c, i) => {
      const z = B['foreArm' + c.s].getWorldPosition(_a).sub(B['hand' + c.s].getWorldPosition(_b)).normalize();
      const x = _c.subVectors(cuffs[1 - i].position, cuffs[i].position); x.y -= 0.02; x.z += 0.04; x.addScaledVector(z, -x.dot(z)).normalize();
      const y = _d.crossVectors(z, x);
      cuffs[i].quaternion.setFromRotationMatrix(_m.makeBasis(x, y, z));
      const s = c.r / 0.036; cuffs[i].scale.set(s, s, 1.3);
      ends[i].set(0.076, 0, 0).applyMatrix4(cuffs[i].matrix.compose(cuffs[i].position, cuffs[i].quaternion, cuffs[i].scale));
    });
    // Chain links along a shallow sag.
    const span = ends[0].distanceTo(ends[1]), sag = Math.max(0.004, 0.07 - span) * 0.6;
    const link = (u, out) => out.lerpVectors(ends[0], ends[1], u).setY(out.y - sag * 4 * u * (1 - u));
    for (let i = 0; i < LINKS; i++) {
      const u = (i + 0.5) / LINKS, p = link(u, _a), d = link(u + 0.05, _b).sub(link(u - 0.05, _c)).normalize();
      const y = _d.set(0, i % 2 ? 1 : 0, i % 2 ? 0 : 1); y.addScaledVector(d, -y.dot(d)).normalize();
      const z = V3().crossVectors(d, y);
      _q.setFromRotationMatrix(_m.makeBasis(d, y, z));
      chain.setMatrixAt(i, _m.compose(p, _q, _s.set(Math.max(1, span / LINKS / 0.012), 1, 1)));
    }
    chain.instanceMatrix.needsUpdate = true;

    Pd.forEach((p, i) => {
      pads[i].visible = p.own; pads[i].scale.setScalar(0.85); at(p, pads[i].position);
      p.bone.getWorldQuaternion(pads[i].quaternion).multiply(p.q);
    });

    age += dt;
    if (last === fig && age < (hi ? 0 : 0.06) && dt > 0) return;
    last = fig; age = 0;
    const cx = O.cart.x, cz = O.cart.z;
    Ld.forEach((L, i) => {
      const P = L.map(k => at(k, V3())), e = P[P.length - 1], o2 = i * 0.05;
      if (nd && i === 1) { P[1].z += 0.08; P[2].z += 0.14; P[2].x -= 0.04; }   // pushed aside for the needle
      // Off the lap, down beside the chair and across the floor to the trolley.
      P.push(V3(Math.min(e.x, -0.2) - 0.06 - o2, e.y - 0.06, e.z - 0.06), V3(-0.4 - o2, 0.36, e.z + 0.02), V3(-0.5 - o2, 0.06, e.z + 0.12),
        V3(-0.72 - o2, 0.006, 0.05 + o2), V3(-1.0, 0.006, 0.3 + o2 * 1.5), V3(-1.25, 0.02, 0.28 + o2), V3(cx + 0.36, 0.3, cz - 0.3 + o2), V3(cx + 0.34, 0.56, cz - 0.3 + o2), V3(cx + 0.25, 0.64, cz - 0.3 + o2));
      curve.points = P; curve.updateArcLengths();
      const pts = leads[i].userData.points;
      for (let j = 0; j <= N; j++) { curve.getPointAt(j / N, pts[j]); if (pts[j].y < 0.005) pts[j].y = 0.005; }
      leads[i].userData.commit();
    });
  }
  return { group: grp, update };
}
