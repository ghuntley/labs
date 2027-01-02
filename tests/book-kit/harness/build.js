// build demo. ?v=<scene> shows a baked vignette from /lib/build/scenes/<v>/; shots are its camera names.
// ?props=a,b or ?props=all&q=#seat lines props up in a neutral studio. &each shows one prop per shot (shot name = id).
// &x=<multiplier> exposure, &look=<preset>, &debug=<view>, &dress=<seed> dresses the scene's layout at runtime.
import { install } from '../runtime/build/index.js';

export default async (engine, P, { THREE }) => {
  const base = P.get('lib') || '/lib/build/';
  if (P.has('surface')) { try { await (await import('../runtime/surface/index.js')).install(engine, { base: '/lib/surface/' }); } catch (e) { console.warn(e); } }
  if (P.has('fx')) { try { await (await import('../runtime/fx/index.js')).install(engine); } catch (e) { console.warn(e); } }
  const build = await install(engine, { base, catalog: P.has('nocat') ? false : undefined });
  const cam = engine.camera;
  const look = c => {
    cam.position.fromArray(c.pos); cam.fov = c.fov || 50; cam.near = 0.05; cam.far = 800; cam.updateProjectionMatrix(); cam.lookAt(...c.target); cam.updateMatrixWorld(true);
    engine.setFocus?.(c.focus ? { distance: c.focus, strength: c.dof ?? 0.5 } : null);
    build.refresh(); engine.cut?.();
  };
  const report = () => { window.BUILD_STATS = { ...build.stats(), ...engine.stats?.() }; };
  if (P.get('debug')) engine.impl?.debug?.(P.get('debug'));

  if (P.has('props')) {
    const ids = P.get('props') === 'all' ? build.list(P.get('q') || undefined).map(e => e.id) : P.get('props').split(',');
    const objs = await Promise.all(ids.map(id => build.prop(id, { lod: +(P.get('lod') || 0), lights: false, fx: false })));
    const yaw = +(P.get('yaw') ?? 0.55);
    engine.setEnvironment({ preset: 'studio', sun: { dir: [-0.5, 0.75, 0.6], intensity: 2.6, softness: 2.5, range: 30 }, background: [0.2, 0.2, 0.21] });
    engine.setLook({ preset: 'reference', exposure: { auto: false, fixed: +(P.get('x') || 1) } });
    const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), engine.material('standard', { color: [0.22, 0.22, 0.22], roughness: 0.85 })); g.rotation.x = -Math.PI / 2; g.receiveShadow = true; engine.scene.add(g);
    const cells = objs.map((o, i) => { o.rotation.y = yaw; o.updateMatrixWorld(true); const b = new THREE.Box3().setFromObject(o); return { o, id: ids[i], b, s: b.getSize(new THREE.Vector3()), c: b.getCenter(new THREE.Vector3()) }; });
    const frame = (all, a = 0, lift = 0.3, pad = 1.1) => {
      const ctr = all.getCenter(new THREE.Vector3()), size = all.getSize(new THREE.Vector3()), t = Math.tan((18 * Math.PI) / 180);
      const dist = Math.max(size.x / cam.aspect, size.y + size.z * lift) / (2 * t) * pad + size.z / 2;
      look({ pos: [ctr.x + Math.sin(a) * dist, ctr.y + dist * lift, ctr.z + Math.cos(a) * dist], target: ctr.toArray(), fov: 36 });
    };
    if (P.has('each')) {
      for (const c of cells) { c.o.position.set(-c.c.x, -c.b.min.y, -c.c.z); c.o.visible = false; engine.scene.add(c.o); }
      const show = n => {
        const c = cells.find(c => c.id === n) || cells[0]; for (const k of cells) k.o.visible = k === c;
        frame(c.b.clone().translate(c.o.position), 0, c.s.y < Math.max(c.s.x, c.s.z) * 0.4 ? 0.8 : 0.3, 1.15); engine.impl?.invalidate?.();
      };
      show(ids[0]); window.BUILD_IDS = ids;
      return { shot: show, update: report };
    }
    let x = 0, z = 0, rowD = 0; const cols = Math.ceil(Math.sqrt(objs.length * 2.2)), norm = P.has('fit');
    cells.forEach((c, i) => {
      if (i && i % cols === 0) { x = 0; z += rowD + 0.3; rowD = 0; }
      const k = norm ? 1 / Math.max(c.s.x, c.s.y, c.s.z) : 1; c.o.scale.setScalar(k);
      const sx = c.s.x * k, sz = c.s.z * k;
      c.o.position.set(x + sx / 2 - c.c.x * k, -c.b.min.y * k, z + sz / 2 - c.c.z * k);
      engine.scene.add(c.o); x += sx + 0.25 * (norm ? 1 : Math.max(0.3, sx)); rowD = Math.max(rowD, sz);
    });
    const all = new THREE.Box3(); cells.forEach(c => all.expandByObject(c.o));
    frame(all);
    return { shot: n => frame(all, +n || 0), update: report };
  }

  const v = P.get('v') || 'apartment';
  const s = await build.scene(`${base}scenes/${v}/scene.bin`, { exposure: +(P.get('x') || 1), own: P.has('own'), look: P.get('look') || undefined, bake: P.has('live') ? false : undefined });
  window.BUILD_SCENE = s;
  const cams = s.cameras, first = P.get('cam') || Object.keys(cams)[0];
  look(cams[first]);
  if (P.has('dress')) await build.dress({ ...s.layout, seed: P.get('dress') });
  await engine.prepare?.();
  return { shot: n => look(cams[n] || cams[first]), update: report };
};
