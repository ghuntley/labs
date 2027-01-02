// attire: hair, clothing, armour and their secondary motion. See README.md.
import * as THREE from '../three.js';
import { registerMaterial } from '../core/engine.js';
import { CATALOG } from './catalog.js';
import { FABRICS, HAIR_COLORS } from './fabrics.js';
import { normalize, colorOf, fabricOf } from './recipe.js';
import { TUNING } from './tuning.js';

export { CATALOG, FABRICS, HAIR_COLORS, TUNING, normalize };

function stubMaterial(p, engine) {
  const f = fabricOf(p.fabric), c = colorOf(p.color ?? p.hex ?? f.hex);
  const m = new THREE.MeshStandardMaterial({ color: new THREE.Color(...c), map: p.map || null, normalMap: p.normalMap || null, roughness: p.roughness ?? f.rough, metalness: p.metalness ?? f.metal });
  m.userData.kit = { set() {}, setLight() {} };
  return m;
}

export async function install(engine, options = {}) {
  if (engine.services.attire) return engine.services.attire;
  registerMaterial(engine.backend, 'cloth', stubMaterial);
  registerMaterial(engine.backend, 'hair', (p, e) => stubMaterial({ hex: HAIR_COLORS.brown, roughness: 0.5, ...p }, e));
  const api = {
    async load() {},
    list(q) { return Object.values(CATALOG).filter(e => !q || e.kind === q || e.tags.includes(q) || e.setting === q).map(e => e.id); },
    info: id => CATALOG[id] || null,
    has: () => false,
    async dress(figure, recipe) {
      const look = { figure, recipe: normalize(recipe), meshes: [], cover: { regions: [] }, hidesHair: false,
        set() {}, setColor() {}, setWind() {}, setGravity() {}, setLod() {}, setLight() {}, reset() {}, show() {},
        dispose() { if (figure.attire === look) figure.attire = null; } };
      figure.attire = look; return look;
    },
    setWind() {}, setGravity() {}, trim() {},
    dispose() { engine.remove(api); delete engine.services.attire; },
  };
  engine.add(api); engine.services.attire = api;
  return api;
}
