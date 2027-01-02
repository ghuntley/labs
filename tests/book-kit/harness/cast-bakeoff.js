// Shows static heads exported by tools/cast/bakeoff.py under identical light and shading.
// Shot: "id=gnm_m;yaw=0.5;light=neutral;clay=1"
import { studio, frame } from './cast-studio.js';

export default async (engine, params, { THREE }) => {
  const dir = params.get('dir') || '/lib/bakeoff/', st = studio(engine, THREE, { ground: false }), heads = {};
  const clay = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.5, 0.42, 0.38), roughness: 0.5 });
  async function load(id) {
    if (heads[id]) return heads[id];
    const { meta, arrays } = await engine.assets.pack(dir + id + '.bin'), g = new THREE.Group();
    for (const [i, p] of meta.parts.entries()) {
      const geo = new THREE.BufferGeometry(), A = (k, n, s) => arrays[i + k] && geo.setAttribute(n, new THREE.BufferAttribute(arrays[i + k], s));
      A('p', 'position', 3); A('n', 'normal', 3); A('u', 'uv', 2); A('c', 'color', 3); geo.setIndex(new THREE.BufferAttribute(arrays[i + 'i'], 1));
      const T = (f, srgb) => f ? engine.assets.texture(dir + f, { srgb, repeat: false }) : null;
      const [map, normalMap, roughnessMap] = await Promise.all([T(p.map, true), T(p.nrm, false), T(p.rough, false)]);
      const m = new THREE.MeshStandardMaterial({ map, normalMap, roughnessMap, roughness: roughnessMap ? 1 : p.r, vertexColors: !!arrays[i + 'c'] });
      if (!map) m.color.setRGB(...p.color);
      if (normalMap) m.normalScale.set(1, -1);
      if (p.alpha) { m.alphaTest = 0.4; m.side = THREE.DoubleSide; }
      const mesh = new THREE.Mesh(geo, m); mesh.castShadow = mesh.receiveShadow = true; mesh.userData = { m, kind: p.kind }; g.add(mesh);
    }
    g.position.y = 1.6; g.userData.kit = { character: true }; engine.scene.add(g); return (heads[id] = g);
  }
  async function shot(s) {
    const o = { yaw: 0.45, light: 'neutral', size: 0.3, ...Object.fromEntries(params), ...Object.fromEntries((s || '').split(';').filter(Boolean).map(x => x.split('='))) };
    if (!o.id) return;
    const g = await load(o.id);
    for (const k in heads) heads[k].visible = k === o.id;
    for (const m of g.children) { m.material = o.clay && m.userData.kind === 'skin' ? clay : m.userData.m; m.visible = !(o.clay && m.userData.kind === 'hair'); }
    const c = new THREE.Vector3(0, 1.6 - 0.025 + +(o.dy || 0), -0.02);
    st.set(o.light, c, 0.3); frame(engine.camera, THREE, c, +o.size, +o.yaw, +(o.pitch || 0.03));
  }
  await shot('');
  return { shot };
};
