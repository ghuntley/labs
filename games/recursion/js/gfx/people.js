// Dresses figures from the cast table.
import * as THREE from './three.js';
import { loadBody, Figure, grip } from './actors.js';
import { instance, loadModels } from './models.js';
import { CAST } from '../../core/cast.js';

export async function preload(looks) {
  await loadModels();
  await Promise.all([...new Set(looks.map(l => CAST[l]?.body).filter(Boolean))].map(loadBody));
}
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
export async function person(id, extra = {}) {
  const look = { ...(CAST[id] || { body: 'civ0' }), ...extra };
  const [def] = await Promise.all([loadBody(look.body), loadModels()]);
  const f = new Figure(def, look); f.gear = []; f.id = id;
  const [ex, ey] = def.eye;
  if (!look.holo) for (const w of look.wear || []) {
    const F = fit(def), m = instance(w, { wear: 0.2 }); f.gear.push(m);
    if (w === 'specs') { m.position.set(0, ey, F.face - 0.01); m.scale.setScalar(ex / 0.032); }
    else { const s = Math.min(1.3, Math.max(0.95, F.w / 0.084)); m.scale.set(s, Math.min(s, 1.1), Math.min(1.3, Math.max(0.95, F.d / 0.2))); m.position.set(0, ey, F.cz + 0.085 * m.scale.z); }
    f.attach('head', m);
  }
  return f;
}
// A phone held to the right ear.
export function receiver(f) {
  if (f.receiver) return f.receiver;
  const G = grip(f.def), m = instance('phone', { wear: 0.2 }), inv = G.q.clone().invert();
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
