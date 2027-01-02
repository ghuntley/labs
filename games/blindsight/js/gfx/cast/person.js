// Assembles one person on the canonical body and applies pose, face, gaze, effects and light.
import * as THREE from '../three.js';
import { Body } from '../core/figure.js';
import { BONE, VISEMES } from '../core/rig.js';
import { hub } from '../core/hub.js';
import { material, figureUniforms, shapeLight, hairDepth } from './shade.js';
import { lodGeometry } from './load.js';
import { resolver } from './face.js';
import { TUNING as K } from './tuning.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(), _m = new THREE.Matrix4();
const col = c => new THREE.Color(c[0], c[1], c[2]);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

// A deformable copy of one head part for one figure.
function morphPart(kitPart, shared, head) {
  const n = kitPart.loc.length, pos = new THREE.BufferAttribute(new Float32Array(n * 3), 3), nor = new THREE.BufferAttribute(new Float32Array(n * 3), 3);
  pos.setUsage(THREE.DynamicDrawUsage); nor.setUsage(THREE.DynamicDrawUsage);
  const { index, ...rest } = shared, attrs = { ...rest, position: pos, normal: nor };
  const part = { pos, nor, loc: kitPart.loc, geos: kitPart.lods.map(r => lodGeometry(attrs, index, [r])) };
  part.geos[0].userData.shadow = kitPart.lods[1];
  part.write = (P, N) => {
    const p = pos.array, q = nor.array, L = part.loc;
    for (let i = 0; i < n; i++) { const s = L[i] * 3, d = i * 3; p[d] = P[s]; p[d + 1] = P[s + 1]; p[d + 2] = P[s + 2]; q[d] = N[s]; q[d + 1] = N[s + 1]; q[d + 2] = N[s + 2]; }
    pos.needsUpdate = nor.needsUpdate = true;
  };
  part.write(head.P, head.N);
  return part;
}

export function createPerson(def, o, env) {
  const { pk, head } = def, hp = head.pk, kit = head.kit, level = hub.level, fine = level >= 3;
  const face = resolver(head.names, { lidUp: K.lidFollowRad, lidDown: K.lidFollowRad });
  const meta = { ...pk.meta, model: def.model, shapes: [...head.names, ...VISEMES], twist: 'cast', face: { speech: 'shapes', lids: 'cast', jawRad: kit.jaw }, marks: hp.marks };
  const b = new Body({ id: def.model, joints: Float32Array.from(def.J), height: pk.height, meta, o });
  b.autoLids = true; b.faceState = face; b.cast = def;
  b.root.updateMatrixWorld(true);
  const skel = b.skeleton = new THREE.Skeleton(b.bones);
  const u = figureUniforms(o, env), mats = [], meshes = b.meshes = [], parts = b.parts = {};
  const shadow = !o.ghost && o.shadow !== false;
  const M = (kind, own, opt) => { const m = material(kind, u, own, { fine, ...opt }); mats.push(m); return m; };
  const add = (name, geos, mat, { cast = true, from = 0, to = 9, order = 0, exact = false } = {}) => {
    const m = new THREE.SkinnedMesh(geos[0], mat); m.name = name; m.bind(skel, new THREE.Matrix4());
    m.frustumCulled = false; m.castShadow = shadow && cast; m.receiveShadow = false; m.renderOrder = order;
    { // shadows and motion vectors are drawn from a lighter copy
      let s0 = 0, c0 = 0, on = false;
      const swap = (g, grp) => { const w = g.userData.shadow; if (!w || on) return; const R = grp || g.drawRange; s0 = R.start; c0 = R.count; R.start = w[0]; R.count = w[1]; on = true; };
      const back = (g, grp) => { if (!on) return; const R = grp || g.drawRange; R.start = s0; R.count = c0; on = false; };
      if (!exact) m.onBeforeShadow = (r, o, c, sc, g, dm, grp) => swap(g, grp);
      m.onAfterShadow = (r, o, c, sc, g, dm, grp) => back(g, grp);
      m.onBeforeRender = (r, sc, c, g, mt, grp) => { if (sc.overrideMaterial) swap(g, grp); };
      m.onAfterRender = (r, sc, c, g, mt, grp) => back(g, grp);
    }
    b.root.add(m); meshes.push(m); parts[name] = { mesh: m, geos, from, to }; return m;
  };
  const X = v => ({ value: v });

  // body
  const bodyMat = M('body', { tNrm: X(def.nrm), tWeave: X(kit.tex.fabric), uWeave: X(pk.uvm / K.weaveTileM) }, { map: def.map });
  const glass = pk.glass ? M('glass', { uOpacity: X(pk.glass.opacity) }, { color: col(pk.glass.col) }) : null;
  add('body', def.geos, glass ? [bodyMat, glass] : bodyMat);

  // head
  const wr = X(new THREE.Vector3()), open = X(0);
  const skin = morphPart(kit.skin, head.skin, head), mouth = morphPart(kit.mouth, head.mouth, head);
  const mark = X(new THREE.Vector4(0, 1, 1, 0)), mk = hp.mark;
  add('head', skin.geos, M('skin', { tNrm: X(head.nrm), tHead: X(kit.tex.headmap), tPore: X(kit.tex.pores), tWr: X(kit.tex.wrinkle), uWr: wr, uMark: mark, uMarkC: X(mk ? col(mk.col) : new THREE.Color()) }, { map: head.map, mode: mk ? 'MARK' : '' }), { exact: true }); // a coarser caster would mottle the face
  add('mouth', mouth.geos, M('mouth', { uOpen: open }, { map: kit.tex.mouth }), { cast: false, to: 1 }).userData.noVelocity = true;
  const L = hp.lids, gazeM = X(new THREE.Matrix3());
  add('eyes', [head.eyes], M('eye', { tEye: X(kit.tex.eye), uIris: X(col(hp.iris)), uIris2: X(col(hp.iris2)), uShineC: X(col(hp.shineC)), uLid: X(new THREE.Vector4(...L[0])),
    uEyeK: X(new THREE.Vector4(0.36, hp.shine || 0, 1, 0)), uGazeInv: gazeM }), { cast: false }).userData.noVelocity = true;
  let lashPos = null;
  if (level >= 2) {
    lashPos = new THREE.BufferAttribute(Float32Array.from(head.lash.P), 3); lashPos.setUsage(THREE.DynamicDrawUsage);
    add('lashes', [lodGeometry({ ...head.lash.attrs, position: lashPos }, head.lash.index, [[0, head.lash.index.count]])], M('lash', { tLash: X(kit.tex.lash) }, { color: col(hp.lash) }), { cast: false, to: 0, order: 2 });
  }
  let mood = 0, flap = 0;
  const sway = X(new THREE.Vector3()); let core = null;
  if (head.hair && !meta.noHair) {
    const H = hp.hair, own = { tHair: X(kit.tex.hair), uHairC: X(col(H.col)), uHairR: X(col(H.root)), uHairT: X(col(H.tip)), uHairV: X(H.vary), uCrop: X(H.kind === 'crop' ? 1 : 0), uCore: X(0), uSway: sway }, q = hub.R?.q || {};
    // an opaque core holds depth; fine strands and feathered edges are blended over it, which stays smooth under any antialiasing
    const hm = add('hair', head.hair, M('hair', own, { mode: q.taa ? 'DITHER' : q.msaa ? 'A2C' : '' }), { cast: H.kind !== 'crop' });
    if (hm.castShadow) { hm.customDepthMaterial = hairDepth(own); mats.push(hm.customDepthMaterial); }
    core = own.uCore;
    if (fine) add('hairSoft', head.hair.map(g => g.userData.soft), M('hair', own, { mode: 'SOFT' }), { cast: false, to: 0, order: 3 });
  }
  if (meta.lamp) u.uLamp.value.set(...(meta.lampColor || [1, 0.92, 0.85]), meta.lamp * K.helmetLight);

  // sockets
  const socks = {};
  b.socket = name => {
    if (socks[name]) return socks[name];
    const s = meta.sockets?.[name]; if (!s) return b.bone(name) || null;
    const i = BONE[s.bone], ob = new THREE.Object3D(); ob.name = name;
    ob.position.set(s.pos[0] - def.J[i * 3], s.pos[1] - def.J[i * 3 + 1], s.pos[2] - def.J[i * 3 + 2]);
    if (s.rot) ob.quaternion.fromArray(s.rot);
    b.bones[i].add(ob); return (socks[name] = ob);
  };

  // level of detail
  let fixed = o.lod ?? null; const floor = level <= 2 ? 1 : 0, lodK = level <= 2 ? K.phoneLod : 1;
  const setLod = l => { b.lod = l; for (const k in parts) { const p = parts[k]; p.mesh.geometry = p.geos[Math.min(l, p.geos.length - 1)]; p.mesh.visible = l >= p.from && l <= p.to; } if (core) core.value = fine && l === 0 ? 1 : 0; };
  b.setLod = l => { fixed = l; setLod(l ?? floor); };
  setLod(fixed ?? floor);

  const shaped = { on: true, sh: new Float32Array(12), keys: [] };
  b.setLight = s => { b.light = s; const l = s?.on ? shapeLight(s, shaped, u.uKey.value) : s; if (!s?.on) u.uKey.value.w = 0; for (const m of mats) m.userData.light?.set(l); u.uFx2.value.w = s?.on ? 1 : 0; };

  // ---- fallback face, used when nothing else drives it
  let t = (o.seed ?? Math.random() * 10), blinkT = 1 + Math.random() * 3, sacT = 0, sy = 0, sp = 0, driven = null;
  const fb = { smile: 0, worry: 0, frown: 0, open: 0 };
  const fallback = (dt, s) => {
    const F = b.face, still = !!o.still, ex = meta.expressiveness ?? 1;
    blinkT -= dt * (still ? 0.3 : 1); if (blinkT < -K.blinkS) blinkT = K.blinkEveryS * (0.5 + Math.random());
    const shut = s.pose === 'dead' ? 0.7 : s.pose === 'lie' && s.asleep ? 1 : blinkT < 0 ? Math.sin(Math.PI * clamp(-blinkT / K.blinkS, 0, 1)) : 0;
    F.eyeBlinkL = F.eyeBlinkR = shut;
    const m = s.talk ? (s.mouth ?? (0.5 + 0.5 * Math.sin(t * 17) * Math.sin(t * 7.3))) : 0;
    fb.open = damp(fb.open, clamp(m, 0, 1), 25, dt);
    const cyc = Math.sin(t * 5.3) * 0.5 + 0.5, cyc2 = Math.sin(t * 3.1 + 1) * 0.5 + 0.5;
    F.jawOpen = 0; F.aa = fb.open * K.fallbackJaw * (1 - cyc * 0.6); F.E = fb.open * K.fallbackJaw * cyc * 0.7; F.O = fb.open * K.fallbackJaw * cyc2 * 0.5;
    for (const k of ['smile', 'worry', 'frown']) fb[k] = damp(fb[k], s.face === k ? 1 : 0, 6, dt);
    const sm = fb.smile * ex, wo = fb.worry * ex, fr = fb.frown * ex;
    F.mouthSmileL = sm * 0.6; F.mouthSmileR = sm * 0.55; F.cheekSquintL = F.cheekSquintR = sm * 0.4;
    F.browInnerUp = wo * 0.8 + fb.open * 0.15 * ex * cyc2; F.browOuterUpL = F.browOuterUpR = fb.open * 0.12 * ex * cyc; F.mouthFrownL = F.mouthFrownR = wo * 0.4 + fr * 0.3; F.browDownL = F.browDownR = fr * 0.7; F.eyeSquintL = F.eyeSquintR = fr * 0.3 + sm * 0.15;
    sacT -= dt; if (sacT < 0) { sacT = K.saccadeEveryS * (0.4 + Math.random() * 1.2); sy = (Math.random() - 0.5) * 2 * K.saccadeRad; sp = (Math.random() - 0.5) * K.saccadeRad; }
    let gy = 0, gp = 0;
    if (s.lookAt) {
      const h = b.bones[BONE.head]; h.updateWorldMatrix(true, false);
      _v.copy(s.lookAt).applyMatrix4(_m.copy(h.matrixWorld).invert());
      gy = Math.atan2(_v.x, _v.z); gp = Math.atan2(_v.y - 0.08, Math.hypot(_v.x, _v.z));
      if (Math.abs(gy) > 1.2) gy = gp = 0;
    }
    b.gaze.yaw = damp(b.gaze.yaw, gy + sy, 30, dt); b.gaze.pitch = damp(b.gaze.pitch, gp + sp, 30, dt);
  };

  // ---- secondary motion of the hair: a damped spring in head space
  const hv = new THREE.Vector3(), hp0 = new THREE.Vector3(), last = new THREE.Vector3(), vel = new THREE.Vector3();
  let fresh = true;
  const spring = dt => {
    if (!parts.hair) return;
    const h = b.bones[BONE.head]; h.updateWorldMatrix(true, false);
    _v.set(0, -0.05, 0).applyMatrix4(h.matrixWorld);
    if (fresh || !b.init || _v.distanceToSquared(last) > 0.25) { last.copy(_v); vel.set(0, 0, 0); hv.set(0, 0, 0); hp0.set(0, 0, 0); fresh = false; }
    if (dt <= 0) return;
    const d = Math.min(dt, 0.05);
    _w.subVectors(_v, last).divideScalar(d); last.copy(_v);
    // inertia: the hair lags behind changes of velocity
    hv.addScaledVector(_w.sub(vel), -0.5 * K.hairGain); vel.add(_w);
    hv.addScaledVector(hp0, -K.hairStiffness * d).multiplyScalar(Math.exp(-K.hairDamping * d));
    hp0.addScaledVector(hv, d).clampLength(0, K.hairMaxM);
    h.getWorldQuaternion(_q).invert();
    sway.value.copy(hp0).applyQuaternion(_q).multiplyScalar(hub.comfort?.motion ?? 1);
  };

  // ---- twist bones
  const roll = (q, ax) => { const s = ax === 0 ? q.x : q.y; return 2 * Math.atan2(s, q.w); };
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const AX = new THREE.Vector3(1, 0, 0), AY = new THREE.Vector3(0, 1, 0);
  const twist = () => {
    for (const s of ['L', 'R']) {
      const B = n => b.bones[BONE[n + s]].quaternion;
      B('twist').setFromAxisAngle(AX, wrap(roll(B('hand'), 0)) * K.twistShare);
      B('uatwist').setFromAxisAngle(AX, -wrap(roll(B('ua'), 0)) * K.untwistShare);
      B('thtwist').setFromAxisAngle(AY, -wrap(roll(B('th'), 1)) * K.untwistShare);
    }
  };

  // ---- morphs
  const P = new Float32Array(head.P.length), N = new Float32Array(head.N.length), prev = new Float32Array(head.names.length).fill(-1);
  const deform = () => {
    const w = face.w; let diff = false;
    for (let i = 0; i < w.length; i++) if (Math.abs(w[i] - prev[i]) > 0.004) { diff = true; break; }
    if (!diff) return;
    prev.set(w); P.set(head.P); N.set(head.N);
    for (let i = 0; i < w.length; i++) {
      const k = w[i]; if (k < 0.004) continue;
      const { idx, d, dn } = head.shapes[i];
      for (let j = 0; j < idx.length; j++) { const v = idx[j] * 3, c = j * 3; P[v] += d[c] * k; P[v + 1] += d[c + 1] * k; P[v + 2] += d[c + 2] * k; N[v] += dn[c] * k; N[v + 1] += dn[c + 1] * k; N[v + 2] += dn[c + 2] * k; }
    }
    skin.write(P, N); if (parts.mouth.mesh.visible) mouth.write(P, N);
    if (lashPos && parts.lashes.mesh.visible) {
      const { P: L0, anchor, shut } = head.lash, out = lashPos.array;
      for (let i = 0; i < anchor.length; i++) {
        const v = anchor[i] * 3, c = i * 3, k = L0[c] > 0 ? face.blinkL : face.blinkR;
        for (let a = 0; a < 3; a++) out[c + a] = L0[c + a] + (P[v + a] - head.P[v + a]) * (1 - k) + shut[c + a] * k;
      }
      lashPos.needsUpdate = true;
    }
  };

  b.on('apply', (dt, _, s) => {
    t += dt;
    if (driven === null) driven = b.stages.face.length > 0;
    if (!driven) fallback(dt, s);
    if (fixed === null && hub.R) {
      const cam = hub.R.cam; b.root.getWorldPosition(_v);
      const d = _v.distanceTo(cam.getWorldPosition(_w)) * (cam.fov ? cam.fov / 55 : 1) / (b.scale || 1) / lodK, h = K.lodHysteresis;
      let l = b.lod; const th = [K.lod1M, K.lod2M];
      while (l < 2 && d > th[l] * (1 + h)) l++;
      while (l > floor && d < th[l - 1] * (1 - h)) l--;
      if (l !== b.lod) { setLod(l); prev.fill(-1); }
    }
    twist();
    const gy = clamp(b.gaze.yaw || 0, -K.gazeYawMaxRad, K.gazeYawMaxRad), gp = clamp(b.gaze.pitch || 0, -K.gazePitchMaxRad, K.gazePitchMaxRad);
    _q2.setFromEuler(_e.set(-gp, gy, 0, 'YXZ'));
    b.bones[BONE.eyeL].quaternion.multiply(_q2); b.bones[BONE.eyeR].quaternion.multiply(_q2);
    gazeM.value.setFromMatrix4(_m.makeRotationFromQuaternion(b.bones[BONE.eyeL].quaternion));
    face.solve(b.face, { yaw: gy, pitch: gp }, b.autoLids);
    b.bones[BONE.jaw].quaternion.multiply(_q2.setFromAxisAngle(AX, face.jaw * kit.jaw));
    if (b.lod < 2) deform();
    wr.value.set(face.brow, face.smile, face.frown).multiplyScalar(meta.wrinkles ?? 1); open.value = clamp(face.jaw * 5, 0, 1);
    spring(dt);
    if (mk) { // the mark flutters with mood: quicker and brighter when the face is lively or speaking
      const F = b.face, live = clamp((F.mouthSmileL || 0) + (F.mouthFrownL || 0) + (F.browInnerUp || 0) + (F.browDownL || 0) + face.jaw * 2 + (b.fx.pulse || 0), 0, 1);
      mood = damp(mood, live, 3, dt);
      const mo = hub.comfort?.motion ?? 1, burst = Math.max(0, Math.sin(t * 0.9) * 1.4 - 0.6);
      flap += dt * (K.markFlutterHz * (0.4 + mood + burst)) * 6.283 * mo;
      const amp = Math.min(1, 0.15 + mood + burst) * mo;
      mark.value.set(t, 1 - 0.45 * amp * (0.5 + 0.5 * Math.sin(flap)), 0.8 + 0.6 * mood + 0.15 * mo * Math.sin(t * 1.3), 0);
    }
    const fx = b.fx;
    u.uFx.value.set(fx.ghost || 0, fx.meat || 0, fx.aura || 0, t);
    u.uFx2.value.x = (fx.hit || 0) * (hub.comfort?.flash ?? 1); u.uFx2.value.y = fx.dissolve || 0; u.uFx2.value.z = fx.pulse || 0;
    u.uAura.value.copy(fx.auraColor);
  });

  b.onDispose = () => {
    mats.forEach(m => m.dispose()); skel.dispose();
    for (const p of [skin, mouth]) p.geos.forEach(g => g.dispose());
    parts.lashes?.geos[0].dispose();
    env.drop?.(b);
  };
  return b;
}
