// Dresses figures from the cast table.
import * as THREE from './three.js';
import { loadBody, Figure } from './actors.js';
import { instance, loadModels } from './models.js';
import { CAST, bodyFor } from '../../core/cast.js';

export async function preload(list, chapter) {
  await loadModels();
  await Promise.all([...new Set(list.map(([id, m]) => bodyFor(id, m, chapter)).filter(Boolean))].map(loadBody));
}

// Measure the face so eyewear sits on it.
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

export async function person(id, { model, chapter = 1, ...extra } = {}) {
  const look = { ...(CAST[id] || { body: 'civ1' }), ...extra }, body = bodyFor(id, model, chapter);
  if (!body) return null;
  const [def] = await Promise.all([loadBody(body), loadModels()]);
  const f = new Figure(def, look); f.gear = []; f.id = id;
  if (look.wear && !look.holo) {
    const [ex, ey] = def.eye, F = fit(def), m = instance(look.wear, { wear: 0.2 }); f.gear.push(m);
    if (look.wear === 'specs') { m.position.set(0, ey, F.face - 0.008); m.scale.setScalar(ex / 0.032); }
    else { const s = Math.min(1.2, Math.max(0.9, F.w / 0.086)); m.scale.set(s, 1.05, Math.min(1.2, Math.max(0.9, F.d / 0.2))); m.position.set(0, ey, F.cz + 0.085 * m.scale.z); }
    f.attach('head', m);
  }
  if (look.prop) hold(f, look.prop);
  return f;
}
export function hold(f, prop) {
  if (f.held) { f.held.removeFromParent(); f.held = null; }
  if (!prop) return;
  const m = instance(prop, { wear: 0.2 }); f.gear.push(m); m.rotation.x = 0.2; f.held = f.hold(m);
}
export function lightPerson(f, c, min = 0.25) {
  const l = Math.max(c[0], c[1], c[2]), k = l < min ? min - l : 0, cap = l > 2.2 ? 2.2 / l : 1;
  f.u.uLoc.value.set(c[0] * cap + k, c[1] * cap + k, c[2] * cap + k);
  for (const g of f.gear) { const u = g.userData.mat?.userData.u; if (u) { u.uLoc.value.set(c[0] * cap + k + 0.2, c[1] * cap + k + 0.2, c[2] * cap + k + 0.2); u.uLocK.value.copy(f.u.uKey.value); } }
}
export function dropPerson(f) { for (const g of f.gear || []) g.userData.mat?.dispose(); f.dispose(); }
export const headPos = (f, out = new THREE.Vector3()) => f.bone('head').getWorldPosition(out);
