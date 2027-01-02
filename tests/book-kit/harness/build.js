// build demo. ?v=<scene> shows a baked vignette from /lib/build/scenes/<v>/; shots are its camera names.
// ?props=a,b or ?props=all lines props up in a neutral studio.
import { install } from '../runtime/build/index.js';

export default async (engine, P, { THREE }) => {
  const base = P.get('lib') || '/lib/build/';
  if (P.has('surface')) { try { await (await import('../runtime/surface/index.js')).install(engine, { base: '/lib/surface/' }); } catch (e) { console.warn(e); } }
  if (P.has('fx')) { try { await (await import('../runtime/fx/index.js')).install(engine); } catch (e) { console.warn(e); } }
  const build = await install(engine, { base, catalog: P.has('nocat') ? false : undefined });
  const cam = engine.camera;
  const look = c => { cam.position.fromArray(c.pos); cam.fov = c.fov || 50; cam.near = 0.05; cam.far = 500; cam.updateProjectionMatrix(); cam.lookAt(...c.target); cam.updateMatrixWorld(true); build.refresh(); engine.impl?.cut?.(); };
  const report = () => { const i = engine.renderer.info; window.BUILD_STATS = { ...build.stats(), calls: i.render.calls, tris: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures }; };

  if (P.has('props')) {
    const ids = P.get('props') === 'all' ? build.list(P.get('q') || undefined).map(e => e.id) : P.get('props').split(',');
    // studio environment: soft sky with a few bright panels
    const w = 256, h = 128, d = new Float32Array(w * h * 3);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const v = 1 - (y / h) * 2, u = x / w; let c = v > 0 ? 0.35 + 0.5 * v : 0.18;
      if (v > 0.15 && v < 0.6 && ((u > 0.1 && u < 0.2) || (u > 0.55 && u < 0.6))) c = 5;
      if (v > 0.8) c = 2.5;
      d.set([c, c * 0.98, c * 0.95], (y * w + x) * 3);
    }
    const env = build.backend?.environment(engine, d, w, h);
    if (env) { engine.scene.environment = env.texture; engine.scene.environmentIntensity = 0.8; }
    engine.scene.background = new THREE.Color(0.16, 0.16, 0.17);
    engine.scene.traverse(l => { if (l.isHemisphereLight) l.visible = false; });
    const objs = await Promise.all(ids.map(id => build.prop(id, { lod: +(P.get('lod') || 0), lights: false, fx: false })));
    let x = 0, maxH = 0; const cols = Math.ceil(Math.sqrt(objs.length * 2.2));
    const cells = objs.map(o => { const b = new THREE.Box3().setFromObject(o); return { o, b, s: b.getSize(new THREE.Vector3()) }; });
    const norm = P.has('fit');
    let z = 0, rowD = 0, rowW = 0;
    cells.forEach((c, i) => {
      if (i && i % cols === 0) { x = 0; z += rowD + 0.3; rowD = 0; }
      const k = norm ? 1 / Math.max(c.s.x, c.s.y, c.s.z) : 1; c.o.scale.setScalar(k);
      const sx = c.s.x * k, sz = c.s.z * k;
      c.o.position.set(x + sx / 2 - ((c.b.min.x + c.b.max.x) / 2) * k, -c.b.min.y * k, z + sz / 2 - ((c.b.min.z + c.b.max.z) / 2) * k);
      c.o.rotation.y = +(P.get('yaw') || 0.5); engine.scene.add(c.o); x += sx + 0.25 * (norm ? 1 : Math.max(0.3, sx)); rowD = Math.max(rowD, sz); rowW = Math.max(rowW, x); maxH = Math.max(maxH, c.s.y * k);
    });
    const all = new THREE.Box3(); cells.forEach(c => all.expandByObject(c.o));
    const ctr = all.getCenter(new THREE.Vector3()), size = all.getSize(new THREE.Vector3()), r = size.length() / 2;
    const g = new THREE.Mesh(new THREE.PlaneGeometry(r * 20, r * 20), new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.8 })); g.rotation.x = -Math.PI / 2; g.position.set(ctr.x, 0, ctr.z); g.receiveShadow = true; engine.scene.add(g);
    engine.scene.traverse(l => { if (l.isDirectionalLight) { l.visible = false; } });
    const L = new THREE.DirectionalLight(0xfff0e0, 2.5); L.position.copy(ctr).add(new THREE.Vector3(-1, 1.6, 1.2).multiplyScalar(r * 2)); L.target.position.copy(ctr); L.castShadow = true;
    Object.assign(L.shadow.camera, { left: -r * 1.2, right: r * 1.2, top: r * 1.2, bottom: -r * 1.2, near: 0.1, far: r * 10 }); L.shadow.mapSize.set(2048, 2048); L.shadow.normalBias = r * 0.004; L.shadow.camera.updateProjectionMatrix();
    engine.scene.add(L, L.target);
    const dist = Math.max(size.x / 1.7, size.y + size.z * 0.5) / (2 * Math.tan((20 * Math.PI) / 180)) * 1.15 + size.z / 2;
    const view = a => look({ pos: [ctr.x + Math.sin(a) * dist, ctr.y + dist * 0.35, ctr.z + Math.cos(a) * dist], target: ctr.toArray(), fov: 40 });
    view(0);
    return { shot: n => view(+n || 0), update: report };
  }

  const v = P.get('v') || 'apartment';
  const s = await build.scene(`${base}scenes/${v}/scene.bin`, { exposure: +(P.get('x') || 1), own: P.has('own') });
  const cams = s.cameras, first = P.get('cam') || Object.keys(cams)[0];
  look(cams[first]);
  if (P.has('dress')) await build.dress({ ...s.layout, seed: P.get('dress') });
  await engine.impl?.prepare?.(s.root);
  return { shot: n => look(cams[n] || cams[first]), update: report };
};
