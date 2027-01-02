// Bodies for the animation harness: cast figures when available, else development bodies
// built by py/anim/devbody.py, else the core mannequin.
import * as THREE from '../runtime/three.js';
import { Figure, mannequin } from '../runtime/core/figure.js';
import * as assets from '../runtime/core/assets.js';

const DEV = '/lib/anim/dev/';
let cast = null;

export async function useCast(engine, ids) {
  try {
    const mod = await import('../runtime/cast/index.js');
    cast = await mod.install(engine, { manifest: '/lib/cast/cast/cast.bin', auto: false });
    await cast.load(ids);
    return cast;
  } catch (e) { console.warn('cast unavailable', e.message); cast = null; return null; }
}

export async function body(id = 'm1', o = {}) {
  if (cast?.has?.(id)) return cast.create(id, { manual: true, ...o });
  let pk;
  try { pk = await assets.pack(DEV + id + '.bin'); } catch { const f = mannequin(o.height || 1.75); f.meta = { sex: id[0] === 'f' ? 'f' : 'm' }; return f; }
  const { meta, arrays: a } = pk;
  const f = new Figure({ id, joints: a.joints, height: meta.height, meta: { sex: meta.sex, age: meta.age } });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.nrm, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
  g.setAttribute('skinIndex', new THREE.BufferAttribute(a.joints4, 4));
  g.setAttribute('skinWeight', new THREE.BufferAttribute(a.weights, 4, true));
  g.setIndex(new THREE.BufferAttribute(a.idx, 1));
  const mats = await Promise.all(meta.groups.map(async (gr, i) => {
    g.addGroup(gr.start, gr.count, i);
    const map = gr.color ? await assets.texture(DEV + gr.color, { repeat: false }) : null;
    const normalMap = gr.normal ? await assets.texture(DEV + gr.normal, { srgb: false, repeat: false }) : null;
    const m = new THREE.MeshStandardMaterial({ map, normalMap, roughness: gr.kind === 'head' ? 0.55 : 0.8, metalness: 0 });
    if (normalMap) m.normalScale.set(1, -1);
    if (gr.kind === 'opacity') { m.alphaTest = 0.4; m.side = THREE.DoubleSide; }
    return m;
  }));
  const mesh = new THREE.SkinnedMesh(g, mats);
  f.root.updateMatrixWorld(true);
  f.root.add(mesh); mesh.bind(new THREE.Skeleton(f.bones), new THREE.Matrix4());
  mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
  f.mesh = mesh;
  return f;
}
