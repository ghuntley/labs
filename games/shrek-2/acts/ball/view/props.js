// Loose props for act 3. Most are baked into assets/ball/props.glb; a few are drawn procedurally in live.js.
import * as live from './live.js';
import { load, meshes, own, halos, beam, free, THREE } from './base.js';

let lib = null;
const library = R => { if (lib?.R !== R) lib = { R, p: load(R, 'props') }; return lib.p; };

const copy = (L, id) => { const g = new THREE.Group(), c = L.parts[id].clone(); c.position.set(0, 0, 0); g.add(c); g.name = 'bal_' + id; return g; };
const cleanup = g => { g.addEventListener('removed', () => free(g)); return g; };

// Carriages shared with the first act, so that they match across the story.
const BORROWED = { limo: 'arr-limo', fairycar: 'arr-fairy' };

// Per-model touches after cloning.
const DRESS = {
  teacup(g, V, p) {
    const m = new THREE.MeshStandardMaterial({ color: '#6a3010', roughness: 0.08, emissive: '#ff3a90', emissiveIntensity: 0 });
    const tea = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), m); tea.userData.own = true; tea.userData.gfx = true; g.add(tea);
    const brown = new THREE.Color(p.data.coffee ? '#1e100a' : '#7a3a14'), pink = new THREE.Color('#e0508a');
    g.userData.update = (dt, d) => {
      const f = Math.min(1, d.fill ?? 0.7); tea.visible = f > 0.02;
      const y = 0.028 + f * 0.052, r = y < 0.06 ? 0.03 + ((y - 0.03) / 0.03) * 0.012 : 0.042 + ((y - 0.06) / 0.025) * 0.002;
      tea.position.y = y; tea.scale.setScalar(Math.max(0.028, r));
      m.color.copy(d.laced ? pink : brown); m.emissiveIntensity = d.laced ? 0.5 + 0.2 * Math.sin(performance.now() / 300) : 0;
    };
    g.userData.update(0, p.data); return cleanup(g);
  },
  roadblock(g, V, p, L) {
    g.clear(); const w = p.size3?.[0] || 8, n = Math.max(1, Math.round(w / 4));
    for (let i = 0; i < n; i++) { const c = L.parts.roadblock.clone(); c.position.set((i - (n - 1) / 2) * (w / n), 0, 0); c.scale.x = w / n / 4; g.add(c); }
    const s = L.parts.stopsign.clone(); s.position.set(0, 1.75, 0.1); g.add(s);
    for (const x of [-1.2, 1.2]) { const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.6, 0.06), V.R.material('wood_rough')); post.position.set(x, 1.4, 0.05); g.add(post); }
    return g;
  },
  beam(g, V, p) { g.children[0].scale.x = p.size3?.[0] || 1.6; return g; },
  confetti(g, V, p) { g.children[0].scale.setScalar((p.size3?.[0] || 3) / 3); g.children[0].rotation.y = p.pos[0] * 3; return g; },
  crumbs(g, V, p) { g.children[0].rotation.y = p.pos[2] * 5; return g; },
  gumdrop(g, V, p) {
    if (p.data.color) { const c = V.R.material('wax', { tint: p.data.color, emissive: p.data.color, glow: 0.25, rough: 0.35 }); for (const n of meshes(g)) if (n.material.userData.params?.tag === 'gum') n.material = c; }
    if (p.data.spin) g.userData.update = dt => { g.children[0].rotation.y += dt * 2; };
    return g;
  },
  balloon(g, V, p) {
    const b = beam(V.R, '#fff0d8', 26, 0.3, 4, 0.18); b.position.y = -0.5; g.add(b); let t = p.pos[0];
    g.userData.update = dt => { t += dt; g.children[0].rotation.y = t * 0.08; g.children[0].position.y = Math.sin(t * 0.7) * 0.4; b.userData.aim(Math.sin(t * 0.5) * 8, -26, Math.cos(t * 0.37) * 8); };
    g.userData.update(0); return cleanup(g);
  },
  wand(g, V) { g.add(halos(V.R, [[0, 0.05, 0.27, 0.25, '#ffd890']], { k: 0.6 })); return cleanup(g); },
  vial(g, V) { g.add(halos(V.R, [[0, 0.08, 0, 0.14, '#ff4080']], { k: 0.5 })); return cleanup(g); },
  net(g) { let t = 0; g.userData.update = dt => { t += dt; const k = 1 + 0.04 * Math.sin(t * 17); g.children[0].scale.set(k, 2 - k, k); g.children[0].rotation.z = 0.05 * Math.sin(t * 11); }; return g; },
  mirror(g, V, p, L) {
    const glass = L.parts.mirrorglass.clone(); g.add(glass); const m = own(V.R, glass, 'face'); let t = 0;
    V.R.addLight({ pos: [0, 1.6, 0.8], color: '#90c8ff', intensity: 4, range: 6, parent: g, haze: 0.2, priority: 2 });
    g.userData.update = (dt, d) => { t += dt; const r = Math.abs(d.rew || 0); m.emissiveIntensity = 1.1 + 0.15 * Math.sin(t * 3) + r * 0.6 * Math.sin(t * 40); glass.position.x = r * 0.01 * Math.sin(t * 50); };
    return g;
  },
  cafe(g, V) {
    V.R.addLight({ pos: [0, 4, 10], color: '#ffc080', intensity: 80, range: 24, parent: g, haze: 0.3 });
    V.R.addLight({ pos: [0, 16, 10], color: '#ffe0c0', intensity: 120, range: 26, parent: g, haze: 0, priority: 2 });
    return g;
  },
};

export async function make(id, V, p) {
  if (live[id]) return live[id](V, p);
  if (BORROWED[id]) return V.model(BORROWED[id], p);
  const L = await library(V.R), key = id === 'coach' && p.data?.gold ? 'coach_gold' : id;
  if (!L.parts[key]) throw new Error(`no model ${id}`);
  const g = copy(L, key);
  return DRESS[id] ? DRESS[id](g, V, p, L) : g;
}
