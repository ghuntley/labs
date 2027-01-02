// Dresses figures from the cast table.
import * as THREE from './three.js';
import { loadBody, Figure, grip, trimCast } from './actors.js';
import { instance, loadModels, MODELS } from './models.js';
import { applyLight } from './cast/light.js';
import { CAST } from '../../core/cast.js';
export { trimCast };

export const bodiesOf = looks => [...new Set(looks.map(l => CAST[l]?.body).filter(Boolean))];
export async function preload(looks) {
  await loadModels();
  await Promise.all(bodiesOf(looks).map(loadBody));
}

// Who fills the background in each place.
const CROWDS = {
  ninsei: ['civ0', 'civ2', 'civ5', 'civ8', 'civ9', 'civ10', 'civ11', 'civ3', 'sailor', 'civ12'],
  chat: ['civ2', 'civ4', 'civ6', 'civ9', 'civ11', 'sailor', 'civ13', 'civ3'],
  arcade: ['civ6', 'civ9', 'civ10', 'civ11', 'civ12', 'civ2'],
  dome: ['civ4', 'civ6', 'civ9', 'civ11', 'civ13', 'civ2'],
  sprawl: ['civ1', 'civ4', 'civ7', 'civ13', 'civ14', 'civ15', 'civ0', 'civ6'],
  lobby: ['civ0', 'civ1', 'civ3', 'civ5', 'civ7', 'civ14', 'civ16'],
  bazaar: ['civ17', 'civ18', 'civ19', 'civ4', 'civ15', 'civ8'],
  freeside: ['civ20', 'civ21', 'civ22', 'civ23', 'civ16', 'civ1', 'civ24'],
  resto: ['civ16', 'civ24', 'civ0', 'civ25', 'civ14', 'civ23'],
};
CROWDS.meadow = CROWDS.freeside; CROWDS.alley = CROWDS.bazaar; CROWDS.phones = CROWDS.lobby; CROWDS.jarre = CROWDS.chat; CROWDS.train = CROWDS.sprawl;
export const crowdFor = id => CROWDS[id] || ['civ0', 'civ1', 'civ2', 'civ3', 'civ4', 'civ5', 'civ6', 'civ7'];

export async function person(id, extra = {}) {
  const look = { ...(CAST[id] || { body: 'civ0' }), ...extra };
  if (!look.body) return null;
  const [def] = await Promise.all([loadBody(look.body), loadModels()]);
  const f = new Figure(def, look); f.gear = []; f.id = id;
  if (look.prop) arm(f, look.prop);
  else f.onCup = n => cup(f, n);
  if (look.body === 'molly' && look.prop) { f.claws = instance('claws', { wear: 0.2 }); f.gear.push(f.claws); f.claws.visible = false; f.bone('handR').add(f.claws); }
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

// Small things people in a crowd hold.
function simple(name, parts) {
  if (MODELS[name]) return name;
  const P = [], N = [], C = [], M = [], idx = [];
  for (const [g, col, rough = 0.35, glow = 0] of parts) {
    const o = P.length / 3, a = g.attributes, c = new THREE.Color(col);
    for (let i = 0; i < a.position.count; i++) { P.push(a.position.getX(i), a.position.getY(i), a.position.getZ(i)); N.push(a.normal.getX(i), a.normal.getY(i), a.normal.getZ(i)); C.push(c.r, c.g, c.b); M.push(glow, rough, 0, 0); }
    for (const i of g.index.array) idx.push(o + i);
    g.dispose();
  }
  MODELS[name] = { name, size: [0.1, 0.1, 0.1], marks: {}, parts: [{ key: 'hero', P: Float32Array.from(P), N: Float32Array.from(N), C: Float32Array.from(C), M: Float32Array.from(M), idx: Uint16Array.from(idx) }] };
  return name;
}
function cup(f, n) {
  if (f.cupObj) { f.cupObj.removeFromParent(); f.gear.splice(f.gear.indexOf(f.cupMesh), 1); f.cupMesh.userData.mat?.dispose(); f.cupObj = null; }
  if (!n) return;
  // in the grip frame +y runs out past the thumb, +z along the fingers and -x out of the palm
  const id = n === 'glass' ? simple('cup-glass', [[new THREE.CylinderGeometry(0.034, 0.028, 0.11, 12).translate(-0.022, 0.02, 0), '#b87828', 0.15], [new THREE.CylinderGeometry(0.035, 0.034, 0.018, 12).translate(-0.022, 0.08, 0), '#e8e0d0', 0.8]])
    : simple('cup-slate', [[new THREE.BoxGeometry(0.01, 0.07, 0.14).translate(-0.004, 0.01, 0.02), '#18181c'], [new THREE.BoxGeometry(0.002, 0.06, 0.12).translate(-0.01, 0.01, 0.02), '#80c0ff', 0.3, 1.5]]);
  const m = f.cupMesh = instance(id, { wear: 0, shadow: false }); f.gear.push(m); if (f.u.uLoc) m.userData.mat.userData.u.uLoc.value.copy(f.u.uLoc.value);
  f.cupObj = f.hold(m);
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
  part(new THREE.CapsuleGeometry(0.014, 0.12, 4, 10), -0.012, 0, 0);
  for (const s of [1, -1]) part(new THREE.CylinderGeometry(0.022, 0.028, 0.032, 16), 0.004, s * 0.075, 0, Math.PI / 2);
  MODELS.receiver = { name: 'receiver', size: [0.05, 0.2, 0.06], marks: {}, parts: [{ key: 'hero', P: Float32Array.from(P), N: Float32Array.from(N), C: Float32Array.from(C), M: Float32Array.from(M), idx: Uint16Array.from(idx) }] };
}
export function receiver(f) {
  if (f.receiver) return f.receiver;
  receiverModel(); const G = grip(f.def), m = instance('receiver', { wear: 0.2 }), inv = G.q.clone().invert();
  m.quaternion.copy(inv); m.position.copy(G.wrist).negate().applyQuaternion(inv); m.visible = false;
  f.gear.push(m); f.bone('handR').add(m);
  return f.receiver = m;
}

export function lightPerson(f, c, L = null) {
  applyLight(f, c, L);
  for (const g of f.gear) g.userData.mat?.userData.u?.uLoc.value.set(c[0] + 0.3, c[1] + 0.3, c[2] + 0.3);
}
export function dropPerson(f) { if (!f) return; for (const g of f.gear || []) g.userData.mat?.dispose(); f.dispose(); }
export const headPos = (f, out = new THREE.Vector3()) => f.bone('head').getWorldPosition(out);
