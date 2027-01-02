// Shows material families on spheres under sun, lamps and a probe.
// ?family=skin,cloth  ?module=cast  ?params={"color":[1,0,0]}  ?env=studio  ?bake  ?shape=box|plane
import { materialFamilies } from '../runtime/core/engine.js';

export async function loadModule(engine, name) {
  const base = new URL(`../runtime/${name}/`, location.href), before = new Set(materialFamilies('gpu'));
  const owned0 = new Set(engine.impl.families?.().owned || []);
  let how = null;
  const has = (new URLSearchParams(location.search).get('has') || 'index,gpu').split(',');
  const tryImport = async f => (has.includes(f.split('/')[0].replace('.js', '')) ? import(new URL(f, base).href) : null);
  const idx = await tryImport('index.js');
  if (idx?.install) { await idx.install(engine, {}); how = 'index.js'; }
  const fresh = () => (engine.impl.families?.().owned || []).filter(n => !owned0.has(n));
  if (!fresh().length) { const g = await tryImport('gpu/index.js'); if (g?.register) { await g.register(engine); how = 'gpu/index.js'; } else if (g?.install) { await g.install(engine, {}); how = 'gpu/index.js'; } }
  return { how, families: [...new Set([...fresh(), ...materialFamilies('gpu').filter(n => !before.has(n))])] };
}

export const SAMPLE = { particle: { color: [1, 0.7, 0.4] }, glass: { color: [0.6, 0.9, 0.8] }, sky: { clouds: 0.4, stars: 0.5 }, glow: { mode: 'rim' }, standard: { color: [0.5, 0.2, 0.15], roughness: 0.4 }, unlit: { color: [0.2, 0.4, 0.6] }, emissive: { color: [1, 0.5, 0.2] }, surface: { color: [0.4, 0.38, 0.35] }, dissolve: { amount: 0.45, color: [0.3, 0.3, 0.35] }, cloth: { color: [0.1, 0.2, 0.4] }, creature: { color: [0.3, 0.35, 0.2] }, eye: { color: [0.8, 0.8, 0.8] } };

export default async (engine, P, { THREE }) => {
  let names = (P.get('family') || '').split(',').filter(Boolean), mod = null;
  if (P.get('module')) { mod = await loadModule(engine, P.get('module')); if (!names.length) names = mod.families; }
  if (!names.length) names = materialFamilies(engine.backend).filter(n => n !== 'sky');
  const params = P.get('params') ? JSON.parse(P.get('params')) : null;
  engine.setEnvironment({ preset: P.get('env') || 'day', gi: false, fog: false, ...(P.get('env') ? {} : { sun: { intensity: 2.6 }, sky: { type: 'clear', intensity: 0.8 } }) });
  engine.setLook('reference');
  const cols = Math.min(names.length || 1, 6), rows = Math.ceil(names.length / cols);
  const floor = new THREE.Mesh(new THREE.BoxGeometry(60, 0.2, 60), engine.material('standard', { color: [0.16, 0.16, 0.16], roughness: 0.6 })); floor.position.y = -0.1; engine.scene.add(floor);
  const out = { module: mod, results: {} }, meshes = {};
  names.forEach((n, i) => {
    const x = ((i % cols) - (cols - 1) / 2) * 1.6, z = -Math.floor(i / cols) * 2.2;
    try {
      const flat = ['water', 'terrain', 'particle'].includes(n) || P.get('shape') === 'plane';
      const g = flat ? new THREE.PlaneGeometry(1.3, 1.3, 16, 16) : P.get('shape') === 'box' ? new THREE.BoxGeometry(1, 1, 1) : new THREE.SphereGeometry(0.6, 48, 24);
      const p = { ...(params || SAMPLE[n] || {}) };
      if (P.has('bake')) { const c = g.attributes.position.count; g.setAttribute('bakeLight', new THREE.BufferAttribute(new Float32Array(c * 4).fill(0.8), 4)); g.setAttribute('bakeDir', new THREE.BufferAttribute(new Float32Array(c * 3).fill(0.3), 3)); p.bake = { vertex: true, hasSun: true }; }
      const m = engine.material(n, p), o = new THREE.Mesh(g, m); o.position.set(x, 0.65, z); o.castShadow = true;
      if (flat && n !== 'particle') { o.rotation.x = -Math.PI / 2; o.position.y = 0.3; }
      if (n === 'sky') { o.scale.setScalar(40); o.castShadow = false; }
      engine.scene.add(o); meshes[n] = o; out.results[n] = { ok: true };
    } catch (e) { out.results[n] = { ok: false, error: String(e.stack || e) }; console.error(n, e); }
  });
  engine.addLight({ pos: [-2, 2, 1.5], temp: 3000, intensity: 6, shadow: true });
  engine.addLight({ type: 'spot', pos: [2.5, 4, 2], target: [0, 0, -1], intensity: 30, angle: 0.6, shadow: true });
  engine.addProbe({ pos: [0, 1.5, 1], box: [-10, -0.5, -12, 10, 8, 8], project: false });
  const span = Math.max(cols * 1.6, 3);
  engine.camera.position.set(0, 1.2 + span * 0.3, 1.6 + span * 0.55); engine.camera.lookAt(0, 0.4, -(rows - 1) * 1.1);
  // Draws each family alone and collects the errors it caused.
  out.check = async () => {
    const I = engine.impl, dev = engine.renderer.backend?.device;
    for (const o of Object.values(meshes)) o.visible = false;
    engine.render(0); await I.readPixels({ settle: 0 });
    for (const [n, o] of Object.entries(meshes)) {
      const before = I.errors.length; o.visible = true; dev?.pushErrorScope('validation');
      let thrown = null;
      try { engine.render(1 / 60); await I.readPixels({ settle: 0 }); } catch (err) { thrown = String(err.stack || err); }
      const ve = await dev?.popErrorScope(); await new Promise(r => setTimeout(r, 30));
      const errs = [...new Set([thrown, ve?.message, ...I.errors.slice(before)].filter(Boolean))];
      out.results[n] = errs.length ? { ok: false, error: errs.join('\n').slice(0, 3000) } : { ok: true };
      o.visible = false;
    }
    for (const o of Object.values(meshes)) o.visible = true;
    return out.results;
  };
  return out;
};
