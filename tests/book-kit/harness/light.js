// light.js?set=fixture | set=/lib/light/study/ &variant=day &cam=main &debug=1|2|3 &figure=1|cast &shading=own|engine &group=lamps:0.5
// with figure=cast: who=<id>, cast=<manifest>, stand=x_z_yaw (one figure there instead of one per mark)
// shots: <camera>[@<variant>] or <camera>@<from>><to>:<t> for a point inside a crossfade
import { install } from '../runtime/light/index.js';
import { mannequin } from '../runtime/core/figure.js';

export default async (engine, P, { THREE }) => {
  if (P.get('surface')) { try { await (await import('../runtime/surface/index.js')).install(engine, { base: P.get('surface') }); } catch (e) { console.warn(e); } }
  const light = await install(engine, { ground: P.get('ground') !== '0', debug: P.has('debug'), shading: P.get('shading') || 'auto', ...(P.get('shape') ? { shape: P.get('shape') === 'off' ? false : JSON.parse(P.get('shape')) } : {}) });
  const t0 = performance.now();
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
  const loadMs = Math.round(performance.now() - t0);
  for (const g of (P.get('group') || '').split(',').filter(Boolean)) { const [n, k] = g.split(':'); set.setGroup(n, +k); }
  const figs = [];
  if (P.get('figure') === 'cast') {
    const cast = await (await import('../runtime/cast/index.js')).install(engine, { manifest: P.get('cast') || 'cast/cast.bin' });
    const { relaxedPose } = await import('../runtime/cast/rig.js'), { BONE, makePose } = await import('../runtime/core/rig.js');
    const id = P.get('who') || cast.list()[0]; await cast.load([id]);
    let marks = Object.values(set.marks);
    if (P.get('stand')) { const [x, z, yaw = 0] = P.get('stand').split('_').map(Number); marks = [{ pos: [x, set.bounds.min.y, z], yaw }]; }
    for (const m of marks) {
      const f = cast.create(id, { lod: 0 }); f.root.position.fromArray(m.pos); f.root.rotation.y = (m.yaw || 0) + +(P.get('turn') || 0);
      f.pose = makePose(); relaxedPose(f.pose, BONE); engine.scene.add(f.root); await f.ready; f.step?.(0); figs.push(f);
    }
  } else if (P.get('figure')) {
    for (const [name, m] of Object.entries(set.marks)) {
      if (m.figure === false) continue;
      const f = mannequin(); f.root.position.fromArray(m.pos); f.root.rotation.y = m.yaw || 0;
      f.bone('uaL').rotation.z = -1.25; f.bone('uaR').rotation.z = 1.25;
      f.root.traverse(o => { if (o.isMesh) o.receiveShadow = true; });
      engine.scene.add(f.root); light.attach(f.root, { character: true, offset: [0, 1.3, 0] });
    }
  }
  const look = name => {
    let c = set.cameras[name] || Object.values(set.cameras)[0]; if (!c) return;
    // face:<mark>[:dist] frames a figure
    if (name?.startsWith('at:')) { const v = name.slice(3).split('_').map(Number); c = { pos: v.slice(0, 3), target: v.slice(3, 6), fov: v[6] || 50 }; }
    else if (name?.startsWith('face:')) {
      const [, mk, d = 1.6, a = 0.5] = name.split(':'), f = figs[0]?.root;
      const m = set.marks[mk] ? { pos: set.marks[mk].pos, yaw: (set.marks[mk].yaw || 0) + +(P.get('turn') || 0) } : { pos: f.position.toArray(), yaw: f.rotation.y };
      const y = m.yaw + +a, h = +d > 2 ? 1.0 : (figs[0]?.height || 1.75) * 0.9;
      c = { pos: [m.pos[0] + Math.sin(y) * d, m.pos[1] + h + 0.05, m.pos[2] + Math.cos(y) * d], target: [m.pos[0], m.pos[1] + h, m.pos[2]], fov: +d > 2 ? 45 : 30 };
    }
    engine.camera.position.fromArray(c.pos); engine.camera.fov = c.fov || 50; engine.camera.near = 0.05; engine.camera.updateProjectionMatrix(); engine.camera.lookAt(...c.target);
    engine.impl.cut?.();
  };
  look(P.get('cam'));
  if (!light.own) await engine.impl.prepare?.();
  window.LIGHT = { THREE, light, set, figs, stats: set.stats() };
  console.log('light stats', JSON.stringify({ path: light.own ? 'own' : 'engine', loadMs, ...window.LIGHT.stats }));
  return {
    async shot(s) {
      const [c, v] = s.split('@');
      if (v?.includes('>')) {
        const [a, rest] = v.split('>'), [b, t] = rest.split(':');
        await set.setVariant(a); await set.preload(b);
        set.setVariant(b, { fade: 1000 }); while (set.variant !== b) await new Promise(r => setTimeout(r, 10));
        for (let i = 0; i < 10; i++) engine.update(+t * 100);
      } else if (v) await set.setVariant(v);
      look(c);
      for (const f of figs) { f.teleport?.(); f.lightT = 0; f.step?.(0); }
    },
  };
}
