// Dresses figures from the cast table.
import * as THREE from './three.js';
import { loadBody, Figure, grip } from './actors.js';
import { instance, loadModels, MODELS } from './models.js';
import { CAST } from '../../core/cast.js';

export async function preload(looks) {
  await loadModels();
  await Promise.all([...new Set(looks.map(l => CAST[l]?.body).filter(Boolean))].map(loadBody));
}

// Measure the face so eyewear and hats sit on it.
function fit(def) {
  if (def.fit) return def.fit;
  const P = def.g.attributes.position.array, [ex, ey, ez] = def.eye; let face = ez, w = 0.07, front = ez, back = ez - 0.15;
  for (let i = 0; i < P.length; i += 3) {
    const x = Math.abs(P[i]), y = P[i + 1] - ey, z = P[i + 2];
    if (Math.abs(x - ex) < 0.014 && y > -0.012 && y < 0.03 && z > face && z < ez + 0.06) face = z;
    if (y > 0.04 && y < 0.07 && x < 0.13) { if (x > w) w = x; if (z > front) front = z; if (z < back) back = z; }
  }
  return def.fit = { face, w: Math.min(w, 0.11), cz: (front + Math.max(back, front - 0.24)) / 2, d: Math.min(0.24, front - back) };
}
const EYEWEAR = { mirrors: -0.006, shades: -0.008, specs: -0.01, patch: -0.004 };

export async function person(id, extra = {}) {
  const look = { ...(CAST[id] || { body: 'civ0' }), ...extra };
  if (!look.body) return null;
  const [def] = await Promise.all([loadBody(look.body), loadModels()]);
  const f = new Figure(def, look); f.gear = []; f.id = id;
  const gear = (n, o = {}) => { const m = instance(n, { wear: 0.2, ...o }); f.gear.push(m); return m; };
  const [ex, ey] = def.eye, F = fit(def);
  for (const w of look.wear || []) {
    const m = gear(w, w === 'dreads2' ? { tint: '#a8a8a8' } : {});
    if (w in EYEWEAR) { m.position.set(0, ey, F.face + EYEWEAR[w]); m.scale.setScalar(ex / 0.032); }
    else { // skull-centred pieces are modelled around z = -0.085 with half width 0.09
      const s = Math.min(1.25, Math.max(0.92, F.w / 0.086)); m.scale.set(s, Math.min(s, 1.1), Math.min(1.25, Math.max(0.92, F.d / 0.2)));
      m.position.set(0, ey + (w.startsWith('dread') ? 0.012 : w === 'headband' ? -0.008 : 0), F.cz + 0.085 * m.scale.z);
    if (w.startsWith('dread')) m.scale.multiplyScalar(1.06);
    }
    f.attach('head', m);
  }
  if (look.arm) { const m = gear(look.arm); m.scale.set(1, 1.3, 1.3); f.bone('faR').add(m); f.bone('handR').scale.setScalar(0.01); }
  if (look.back) { const m = gear(look.back); m.position.set(0, 0.02, -0.17); f.bone('chest2').add(m); }
  if (look.prop) arm(f, look.prop);
  if (look.body === 'molly' && look.prop) { f.claws = gear('claws'); f.claws.visible = false; f.bone('handR').add(f.claws); }
  return f;
}

export function arm(f, prop) {
  if (f.held) { f.held.removeFromParent(); f.held = null; }
  f.prop = prop; if (!prop) return;
  const m = instance(prop, { wear: 0.2 }); f.gear.push(m);
  if (prop === 'knife' || prop === 'cobra') { m.rotation.x = Math.PI / 2 - 0.5; }
  else if (prop === 'bow') { m.position.set(0, -0.1, -0.16); m.rotation.z = 0.5; f.bone('chest2').add(m); f.held = m; return; }
  else m.rotation.x = 0.18;
  f.held = f.hold(m);
}

// A telephone receiver, +x toward the face and +y toward the ear, held in the right hand.
function receiverModel() {
  if (MODELS.receiver) return;
  const P = [], N = [], C = [], M = [], idx = [];
  const part = (g, x, y, z, rz = 0) => {
    g.rotateZ(rz).translate(x, y, z); const o = P.length / 3, a = g.attributes;
    for (let i = 0; i < a.position.count; i++) { P.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i)); N.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); C.push(0.03, 0.03, 0.035); M.push(0, 0.35, 0, 0); }
    for (const i of g.index.array) idx.push(o + i);
    g.dispose();
  };
  part(new THREE.CapsuleGeometry(0.016, 0.12, 4, 10), -0.012, 0, 0);
  for (const s of [1, -1]) part(new THREE.CylinderGeometry(0.027, 0.034, 0.04, 16), 0.004, s * 0.078, 0, 0, Math.PI / 2);
  MODELS.receiver = { name: 'receiver', size: [0.05, 0.2, 0.06], marks: {}, parts: [{ key: 'hero', P: Float32Array.from(P), N: Float32Array.from(N), C: Float32Array.from(C), M: Float32Array.from(M), idx: Uint16Array.from(idx) }] };
}
export function receiver(f) {
  if (f.receiver) return f.receiver;
  receiverModel(); const G = grip(f.def), m = instance('receiver', { wear: 0.2 }), inv = G.q.clone().invert();
  m.quaternion.copy(inv); m.position.copy(G.wrist).negate().applyQuaternion(inv); m.visible = false;
  f.gear.push(m); f.bone('handR').add(m);
  return f.receiver = m;
}

export function lightPerson(f, c) {
  f.u.uLoc.value.set(c[0], c[1], c[2]);
  for (const g of f.gear) g.userData.mat?.userData.u?.uLoc.value.set(c[0] + 0.3, c[1] + 0.3, c[2] + 0.3);
}
export function dropPerson(f) { for (const g of f.gear || []) g.userData.mat?.dispose(); f.dispose(); }
export const headPos = (f, out = new THREE.Vector3()) => f.bone('head').getWorldPosition(out);
