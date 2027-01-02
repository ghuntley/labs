// Stand-in figures and the reference implementation of the Figure interface.
import * as THREE from '../vendor/three.module.min.js';
import { BONES, PARENT, REF, SOCKETS } from '../engine/rig.js';
import { castInfo } from '../engine/vocab.js';
import { hash } from '../engine/math.js';

const TINT = { shrek: [0x8fae3a, 0xd8ccb0], fiona: [0xf0c8a8, 0x3f7a3a], farquaad: [0xe8b898, 0xa01818], donkey: [0x8a8480, 0x5a5450], dragon: [0xa04050, 0xd08070], hood: [0xe0b090, 0x2f6a2a], gingy: [0xa8683a, 0xa8683a] };

export function skeleton(k = 1, wide = 1, o = {}) {
  const bones = {}, legs = o.legs ?? 1, arms = o.arms ?? 1, hip = REF.thighL[1];
  const at = n => {
    let [x, y, z] = REF[n];
    y = y <= hip ? y * legs : hip * legs + (y - hip) * (o.torso ?? 1);
    if (/^(fore|hand|thumb|index|middle|ring|pinky)/.test(n)) x = Math.sign(x) * (0.19 * wide + (Math.abs(x) - 0.19) * arms); else x *= wide;
    return [x * k, y * k, z * k * (o.deep ?? 1)];
  };
  for (const n of BONES) { const b = bones[n] = new THREE.Bone(), p = PARENT[n], a = at(n), o = p ? at(p) : [0, 0, 0]; b.name = n; b.position.set(a[0] - o[0], a[1] - o[1], a[2] - o[2]); if (p) bones[p].add(b); }
  return bones;
}

export function socketNode(name, k = 1) {
  const s = SOCKETS[name] || SOCKETS.handR, o = new THREE.Object3D(); o.name = 'socket_' + name; o.position.fromArray(s.at).multiplyScalar(k);
  if (s.fwd) { const z = new THREE.Vector3(...s.fwd), y = new THREE.Vector3(...s.up); o.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(y, z), y, z)); }
  return o;
}

const ball = new THREE.SphereGeometry(1, 16, 12), tube = new THREE.CapsuleGeometry(0.5, 1, 4, 10);
export function standIn(id, o = {}) {
  const c = castInfo(id) || castInfo('villager'), root = new THREE.Group(), k = c.h / 1.8;
  const [skinC, clothC] = c.costume.startsWith('ogre') ? [0x9ab048, c.costume === 'ogre' ? 0x3f7a3a : 0xf4f0e8] : TINT[c.id] || [0xd8a888, new THREE.Color().setHSL((hash(c.id + (o.seed || 0)) % 360) / 360, 0.4, 0.4)];
  const skin = new THREE.MeshStandardMaterial({ color: skinC, roughness: 0.6 }), cloth = new THREE.MeshStandardMaterial({ color: /bride/.test(c.costume) ? 0xf4f0e8 : clothC, roughness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x111111 });
  const part = (parent, geo, mat, sx, sy, sz, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, mat); m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
  const sockets = {}; let bones = {}, mouth, body, shape;
  if (c.rig === 'biped') {
    const w = { ogre: 1.9, big: 1.4, round: 1.8, short: 1.3, f: 0.9 }[c.build] || 1;
    const prop = { ogre: { legs: 0.85, torso: 0.95 }, short: { legs: 0.6, torso: 1.0, arms: 0.85 }, round: { legs: 0.6, torso: 0.95, arms: 0.8 }, tiny: { legs: 0.8 } }[c.build] || {};
    bones = skeleton(k, w > 1 ? 1 + (w - 1) * 0.55 : w, prop);
    root.add(bones.hips); const P = (b, geo, m, ...v) => part(bones[b], geo, m, ...v.map(x => x * k));
    const L = n => bones[n].position.length() / k, th = 1 + (w - 1) * 0.6;
    P('spine', ball, cloth, 0.17 * w, 0.26, 0.12 * w, 0, 0.1, 0.03 * (w - 1)); P('chest2', ball, cloth, 0.19 * (1 + (w - 1) * 0.6), 0.14, 0.12 * th, 0, 0.02); P('hips', ball, cloth, 0.17 * w, 0.13, 0.12 * w);
    const hs = c.head / 2 / k; P('head', ball, skin, hs * 0.85, hs, hs * 0.9, 0, hs * 0.6, 0.02);
    for (const s of [-1, 1]) P('head', ball, dark, hs * 0.12, hs * 0.15, hs * 0.1, s * hs * 0.35, hs * 0.8, hs * 0.85);
    P('head', ball, skin, hs * 0.15, hs * 0.18, hs * 0.2, 0, hs * 0.55, hs * 0.95);
    mouth = P('head', ball, dark, hs * 0.3, hs * 0.06, hs * 0.1, 0, hs * 0.25, hs * 0.85);
    shape = { belly: [0.17 * w * k, 0.12 * w * k], head: hs * k, mouth: [0, hs * 0.25 * k, hs * 0.85 * k] };
    for (const [s, d] of [['L', 1], ['R', -1]]) {
      const ua = L('fore' + s), fa = L('hand' + s), tl = L('shin' + s), sl = L('foot' + s);
      P('arm' + s, tube, cloth, 0.1 * th, ua / 2, 0.1 * th, ua / 2 * d).rotation.z = Math.PI / 2; P('fore' + s, tube, skin, 0.085 * th, fa / 2, 0.085 * th, fa / 2 * d).rotation.z = Math.PI / 2;
      P('hand' + s, ball, skin, 0.06 * th, 0.022 * th, 0.045 * th, 0.05 * d); P('middle1' + s, ball, skin, 0.045, 0.018 * th, 0.04 * th, 0.03 * d); P('thumb1' + s, ball, skin, 0.03, 0.016, 0.016, 0.02 * d, 0, 0.015);
      P('thigh' + s, tube, cloth, 0.15 * th, tl / 2, 0.15 * th, 0, -tl / 2); P('shin' + s, tube, cloth, 0.12 * th, sl / 2, 0.12 * th, 0, -sl / 2);
      P('foot' + s, ball, dark, 0.055 * th, 0.045, 0.13, 0, -0.045, 0.06);
    }
  } else {
    body = new THREE.Group(); root.add(body); const h = c.h, [ey, ef] = c.eye;
    if (c.build === 'prop') { part(body, tube, cloth, 1.4, 1.1, 0.2, 0, 1.1, 0); mouth = part(body, ball, skin, 0.3, 0.4, 0.1, 0, ey, ef); }
    else {
      part(body, ball, skin, h * 0.28, h * 0.28, Math.max(h * 0.5, ef), 0, h * 0.55, 0);
      part(body, ball, skin, c.head * 0.4, c.head * 0.45, c.head * 0.65, 0, ey - c.head * 0.1, ef);
      for (const s of [-1, 1]) { part(body, ball, dark, c.head * 0.08, c.head * 0.1, c.head * 0.08, s * c.head * 0.25, ey + c.head * 0.1, ef + c.head * 0.45); for (const f of [-1, 1]) part(body, tube, cloth, h * 0.12, h * 0.25, h * 0.12, s * h * 0.15, h * 0.25, f * h * 0.3); }
      mouth = part(body, ball, dark, c.head * 0.2, c.head * 0.05, c.head * 0.1, 0, ey - c.head * 0.35, ef + c.head * 0.55);
      if (c.build === 'dragon') for (const s of [-1, 1]) part(body, ball, cloth, h * 0.7, h * 0.03, h * 0.35, s * h * 0.7, h * 0.8, -h * 0.1);
    }
  }
  const m0 = mouth.scale.y; let ph = 0;
  const fig = {
    id: c.id, costume: c.costume, info: c, root, bones, body: shape, height: c.h, scale: k, hipHeight: REF.hips[1] * k,
    rest: Object.fromEntries(Object.entries(bones).map(([n, b]) => [n, b.position.clone()])),
    socket(name) {
      if (!sockets[name]) { if (c.rig === 'biped') { sockets[name] = socketNode(name, k); bones[(SOCKETS[name] || SOCKETS.handR).bone].add(sockets[name]); }
        else { const s = sockets[name] = new THREE.Object3D(), seat = c.seat || [c.h, 0]; if (name === 'mouth' || name.startsWith('hand')) s.position.set(0, c.eye[0] - c.head * 0.4, c.eye[1] + c.head * 0.5); else s.position.set(0, seat[0], seat[1] - (name === 'seat2' ? c.h * 0.25 : 0)); body.add(s); } }
      return sockets[name];
    },
    attach(name, obj) { fig.socket(name).add(obj); return obj; },
    setFace(w) {}, setMouth(open, viseme) { mouth.scale.y = m0 * (1 + open * 3); }, setGaze(p) {},
    setFx(name, v) { if (name === 'flash') cloth.emissive.setScalar(v * 0.6); if (name === 'fade') root.visible = v < 0.95; },
    // Figures with their own rig animate themselves here.
    animate: c.rig === 'own' ? (dt, a, ctx) => { ph += dt * (2 + a.speed * 2); body.position.y = Math.abs(Math.sin(ph)) * c.h * (a.speed > 0.1 ? 0.05 : 0.005); body.rotation.x = a.act && !a.act.ended ? -0.2 * Math.sin(Math.PI * a.act.t / a.act.dur) : 0; fig.setMouth(a.mouth); } : null,
    update(dt, ctx) {}, teleport() {}, setDetail(n) {},
    dispose() { root.removeFromParent(); skin.dispose(); cloth.dispose(); dark.dispose(); },
  };
  return fig;
}
