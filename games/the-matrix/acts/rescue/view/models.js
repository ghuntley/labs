// Model factories for props the rescue act places in its own and in shared sets.
import { THREE, load, take, group, instances, mat4, canvasTex, cached, resident, rng, sprite } from './kit.js';
import { LOADOUTS } from '../common.js';
export { b212 } from './heli.js';

const fetchKit = R => load(R, 'props').then(M => cached('kit', () => M, () => {}));

// Two endless rows of shelving either side of an aisle along Z.
function racks(M, q) {
  const g = new THREE.Group(), r = rng(5), bay = 2.4, near = [2, 4, 6, 8, 10][q.detail] ?? 6, far = q.detail > 1 ? 36 : 26;
  const sets = [[], [], []], lo = [];
  for (const s of [-1, 1]) for (let i = -far; i < far; i++) {
    const z = (i + 0.5) * bay, m = mat4(s * 2.75, 0, z, -s * Math.PI / 2);
    (z > -bay * near * 0.6 && z < 14 + bay * near * 0.4 ? sets[Math.floor(r() * 3)] : lo).push(m);
  }
  sets.forEach((list, i) => { if (list.length) g.add(instances(take(M, 'rack' + i), list, { cast: q.detail > 2 })); });
  g.add(instances(take(M, 'racklo'), lo, { cast: false }));
  return g;
}

const LEN = { dual_smg: 0.45, rifle: 0.85, shotgun: 1.0 };
function display(V, M, id) {
  const g = group(take(M, 'stand')), L = LOADOUTS[id] || { label: id };
  const label = cached('label:' + id, () => canvasTex(512, 96, (x, w, h) => {
    x.fillStyle = '#101412'; x.fillRect(0, 0, w, h); x.fillStyle = '#5dffa0'; x.fillRect(0, h - 6, w, 6);
    x.font = '600 44px "MX Cond", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(L.label.toUpperCase(), w / 2, h / 2, w - 30);
  }));
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.19), new THREE.MeshBasicMaterial({ map: label }));
  sign.position.set(0, 1.8, -0.195); g.add(sign);
  const guns = new THREE.Group(); guns.position.set(0, 1.36, -0.06); g.add(guns);
  const len = LEN[id] || 0.7, two = id.startsWith('dual_');
  for (let i = 0; i < (two ? 2 : 1); i++) {
    const w = V.combat?.weapon?.(id); if (!w) break;
    const hold = group(w); w.position.z = -len * 0.3; hold.rotation.y = Math.PI / 2;
    if (two) { hold.position.set(i ? 0.2 : -0.2, i ? -0.08 : 0.1, 0); hold.scale.setScalar(1.15); }
    guns.add(hold);
  }
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 1.6).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: sprite('glow'), color: 0x1fbf6a, transparent: true, opacity: 0.5, depthWrite: false }));
  halo.position.set(0, 0.01, 0.3); halo.userData.noAO = true; g.add(halo);
  let t = 0;
  g.userData.update = (dt, d, pr) => {
    t += dt; const taken = pr?.state > 0.5;
    guns.visible = !taken; halo.visible = !taken; halo.material.opacity = 0.35 + 0.15 * Math.sin(t * 3);
    guns.position.y = 1.36 + Math.sin(t * 1.5) * 0.01;
  };
  return g;
}

export async function kit(V, pr = {}) {
  const M = await fetchKit(V.R);
  if (pr.kind === 'racks') return racks(M, V.R.q);
  if (pr.kind === 'display') return display(V, M, pr.data?.weapon || '');
  if (pr.kind === 'shroud') return take(M, 'shroud' + ((pr.data?.i || 0) % 3));
  return new THREE.Group();
}
export const preload = R => fetchKit(R);
// Hand props owned by this act. Synchronous, so the set view preloads them.
export function held(V, id) { const M = id === 'rig' && resident.peek('c:kit'); return M ? take(M, 'rig') : null; }
