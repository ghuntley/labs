// light.js?set=fixture | set=/lib/light/study/ &variant=day &cam=main &debug=1|2|3 &figure=1 &shading=own|engine
import { install } from '../runtime/light/index.js';
import { mannequin } from '../runtime/core/figure.js';

export default async (engine, P, { THREE }) => {
  if (P.get('surface')) { try { await (await import('../runtime/surface/index.js')).install(engine, { base: P.get('surface') }); } catch (e) { console.warn(e); } }
  const light = await install(engine, { debug: P.has('debug'), shading: P.get('shading') || 'auto' });
  const set = await light.loadSet(P.get('set') || 'fixture', { variant: P.get('variant') || undefined, keepVariants: true, ...(P.get('look') ? { look: P.get('look') } : {}) });
  if (P.get('debug')) { if (set.shading) set.shading.debug(+P.get('debug')); else engine.impl.debug?.(['', 'indirect', 'light', 'shadow'][+P.get('debug')] || P.get('debug')); }
  if (set.shading) for (const [k, u, c] of [['refl', 'klK2', 'y'], ['dirk', 'klK2', 'z'], ['spec', 'klK2', 'w']]) if (P.has(k)) set.shading.u[u].value[c] = +P.get(k);
  // the placeholder backend has a fixed, tiny shadow frustum: fit it to the set
  if (light.own && !engine.impl.setEnvironment) engine.scene.traverse(o => {
    if (!o.isDirectionalLight) return;
    const c = set.bounds.getCenter(new THREE.Vector3()), r = Math.min(40, set.bounds.getSize(new THREE.Vector3()).length() / 2 + 1);
    o.target.position.copy(c);
    Object.assign(o.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 1, far: 100 + r * 2 }); o.shadow.camera.updateProjectionMatrix();
    o.shadow.mapSize.setScalar(engine.q.shadow || 512); o.shadow.bias = -0.0003; o.shadow.normalBias = 0.02; o.shadow.radius = 2;
    const R = engine.renderer, draw = R.render.bind(R);
    R.render = (sc, cam) => { o.position.copy(c).addScaledVector(engine.env.sunDir, 50); draw(sc, cam); };
  });
  if (P.get('exposure')) engine.env.exposure = +P.get('exposure');
  if (P.get('figure')) {
    for (const [name, m] of Object.entries(set.marks)) {
      if (m.figure === false) continue;
      const f = mannequin(); f.root.position.fromArray(m.pos); f.root.rotation.y = m.yaw || 0;
      f.bone('uaL').rotation.z = -1.25; f.bone('uaR').rotation.z = 1.25;
      f.root.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
      engine.scene.add(f.root); light.attach(f.root, { character: true, offset: [0, 1.3, 0] });
    }
  }
  const look = name => {
    const c = set.cameras[name] || Object.values(set.cameras)[0]; if (!c) return;
    engine.camera.position.fromArray(c.pos); engine.camera.fov = c.fov || 50; engine.camera.near = 0.05; engine.camera.updateProjectionMatrix(); engine.camera.lookAt(...c.target);
    engine.impl.cut?.();
  };
  look(P.get('cam'));
  if (!light.own) await engine.impl.prepare?.();
  window.LIGHT = { light, set, stats: set.stats() };
  console.log('light stats', JSON.stringify({ path: light.own ? 'own' : 'engine', ...window.LIGHT.stats }));
  return {
    // shot names: <camera> or <camera>@<variant>
    async shot(s) { const [c, v] = s.split('@'); if (v) await set.setVariant(v); look(c); },
  };
}
