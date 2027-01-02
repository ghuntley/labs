// Helpers for the render test scenes. Content comes from tools/render/fetch-test-assets.mjs.
import * as THREE from '../runtime/three.js';
import { rng } from '../runtime/core/util.js';

const LIB = '/lib/render/';

export async function sceneKit(engine) {
  const man = await (await fetch(LIB + 'manifest.json')).json().catch(() => { throw new Error('run node tests/book-kit/tools/render/fetch-test-assets.mjs first'); });
  const { GLTFLoader } = await import(LIB + 'jsm/loaders/GLTFLoader.js');
  const { mergeGeometries } = await import(LIB + 'jsm/utils/BufferGeometryUtils.js');
  const loader = new GLTFLoader(), tl = new THREE.TextureLoader();
  const root = new THREE.Group(); engine.scene.add(root);
  const texCache = new Map(), models = new Map(), batches = new Map(), mats = new Map();
  const rand = rng(11);

  const tex = (f, srgb) => {
    if (!texCache.has(f)) texCache.set(f, tl.loadAsync(LIB + 'tex/' + f).then(t => { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = engine.q.aniso; return t; }));
    return texCache.get(f);
  };
  const avgOf = t => {
    if (t.userData.avg) return t.userData.avg;
    const c = document.createElement('canvas'); c.width = c.height = 16; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(t.image, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data, o = [0, 0, 0], lin = t.colorSpace === THREE.SRGBColorSpace;
    for (let i = 0; i < 256; i++) for (let k = 0; k < 3; k++) o[k] += (lin ? Math.pow(d[i * 4 + k] / 255, 2.2) : d[i * 4 + k] / 255) / 256;
    return (t.userData.avg = o);
  };
  const PARS = `uniform vec4 scA; uniform vec4 scB; uniform vec4 scC;
float scH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float scN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(scH(i), scH(i + vec2(1, 0)), f.x), mix(scH(i + vec2(0, 1)), scH(i + vec2(1, 1)), f.x), f.y); }`;
  // scA: mean albedo, saturation. scB: target albedo, contrast. scC: mean rough, target rough, variation, grime.
  const SURF = `float al = max(kitLum(scA.rgb), 0.005), rl = kitLum(s.albedo) / al;
vec3 rel = mix(vec3(rl), (s.albedo + al * 0.15) / (scA.rgb + al * 0.15), scA.w); rel = max(1.0 + (rel - 1.0) * scB.w, 0.0);
vec3 alb = min(scB.rgb * rel, vec3(0.9));
float rgh = clamp(scC.y + (s.rough - scC.x) * 0.8, 0.04, 1.0);
if (scC.z + scC.w > 0.0) {
  vec2 q = s.P.xz + s.P.y * vec2(0.7, 1.3); float n = scN(q * 0.45) * 0.6 + scN(q * 1.7) * 0.4;
  alb *= 1.0 + (n - 0.5) * scC.z; rgh = clamp(rgh + (n - 0.5) * scC.z * 0.5, 0.04, 1.0);
  if (scC.w > 0.0) { float up = 1.0 - abs(s.Ng.y); float streak = scN(vec2((s.P.x + s.P.z) * 2.3, s.P.y * 0.25));
    float g = (1.0 - smoothstep(0.0, 1.6 + n * 1.5, s.P.y)) * up + smoothstep(0.55, 0.9, streak) * up * 0.35;
    alb *= mix(vec3(1.0), vec3(0.62, 0.58, 0.54), clamp(g * scC.w, 0.0, 1.0)); }
}
s.albedo = alb; s.rough = rgh;`;
  // Tiled PBR material; UVs are in metres. `alb` sets the mean albedo, `sat` and `contrast` reshape the scan,
  // `gloss` sets the mean roughness, `vary` and `grime` add large-scale breakup.
  async function surf(id, o = {}) {
    const key = id + JSON.stringify(o); if (mats.has(key)) return mats.get(key);
    const [a, n, r] = await Promise.all([tex(id + '_a.jpg', true), tex(id + '_n.jpg'), tex(id + '_r.jpg')]);
    const A = avgOf(a), R = avgOf(r)[1], tint = o.tint || [1, 1, 1];
    let m;
    if (o.alb || o.sat !== undefined || o.gloss !== undefined || o.vary || o.grime) {
      const T = (o.alb || A).map((v, i) => v * tint[i]);
      const p = { map: a, normalMap: n, roughnessMap: r, aoMap: r, roughness: 1, metalness: 0, normalScale: o.bump ?? 1, avg: T, ...(o.extra || {}) };
      m = engine.impl.lit(p, { key: 'sc', pars: PARS, surface: SURF, samplers: 0, uniforms: { scA: { value: new THREE.Vector4(...A, o.sat ?? 1) }, scB: { value: new THREE.Vector4(...T, o.contrast ?? 1) }, scC: { value: new THREE.Vector4(R, o.gloss ?? R * (o.rough ?? 1), o.vary ?? 0, o.grime ?? 0) } } });
    } else {
      const p = { map: a, normalMap: n, roughnessMap: r, aoMap: r, metalnessMap: o.metal ? r : null, roughness: o.rough ?? 1, metalness: o.metal ?? 0, color: tint, normalScale: o.bump ?? 1, ...(o.extra || {}) };
      m = o.hooks ? engine.impl.lit(p, o.hooks) : engine.material('standard', p);
    }
    m.userData.size = (man.textures[id]?.size || 2) * (o.scale || 1); m.name = id;
    mats.set(key, m); return m;
  }
  const flat = (color, roughness = 0.6, metalness = 0, extra = {}) => { const key = JSON.stringify([color, roughness, metalness, extra]); if (!mats.has(key)) mats.set(key, engine.material('standard', { color, roughness, metalness, ...extra })); return mats.get(key); };

  function put(geo, mat, m4, { cast = true } = {}) {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.clearGroups(); g.applyMatrix4(m4);
    const s = mat.userData.size;
    if (s && !geo.userData.keepUv) { // box projection in world metres
      const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
      for (let i = 0; i < P.count; i += 3) {
        let nx = 0, ny = 0, nz = 0; for (let k = 0; k < 3; k++) { nx += N.getX(i + k); ny += N.getY(i + k); nz += N.getZ(i + k); }
        const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz);
        for (let k = i; k < i + 3; k++) {
          const x = P.getX(k), y = P.getY(k), z = P.getZ(k);
          if (ay >= ax && ay >= az) U.setXY(k, x / s, (ny > 0 ? -z : z) / s); else if (ax >= az) U.setXY(k, (nx > 0 ? -z : z) / s, y / s); else U.setXY(k, (nz > 0 ? x : -x) / s, y / s);
        }
      }
    } else if (s) { const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) / s, U.getY(i) / s); }
    const key = mat.uuid + cast; if (!batches.has(key)) batches.set(key, { mat, cast, list: [] });
    batches.get(key).list.push(g);
  }
  const M = (x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), new THREE.Vector3(s, s, s));
  let frame = new THREE.Matrix4();
  const within = (m4, fn) => { const prev = frame; frame = prev.clone().multiply(m4); fn(); frame = prev; };
  const add = (geo, mat, x, y, z, ry = 0, rx = 0, rz = 0, o) => put(geo, mat, frame.clone().multiply(M(x, y, z, ry, rx, rz)), o);

  // Bevelled box.
  const bevCache = new Map();
  function bevelBox(w, h, d, b = 0.012) {
    b = Math.min(b, w / 4, h / 4, d / 4); const key = [w, h, d, b].map(v => v.toFixed(3)).join();
    if (bevCache.has(key)) return bevCache.get(key);
    let g;
    if (b < 0.002) g = new THREE.BoxGeometry(w, h, d);
    else {
      const s = new THREE.Shape(), hw = w / 2 - b, hh = h / 2 - b;
      s.moveTo(-hw, -hh); s.lineTo(hw, -hh); s.lineTo(hw, hh); s.lineTo(-hw, hh); s.closePath();
      g = new THREE.ExtrudeGeometry(s, { depth: d - 2 * b, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 1, curveSegments: 1 }); g.translate(0, 0, -(d - 2 * b) / 2);
    }
    bevCache.set(key, g); return g;
  }
  const box = (mat, w, h, d, x, y, z, ry = 0, b) => add(bevelBox(w, h, d, b), mat, x, y, z, ry);
  // Box from min/max corners.
  const span = (mat, x0, y0, z0, x1, y1, z1, b) => box(mat, Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0, b);
  const cyl = (mat, r0, r1, h, x, y, z, seg = 20) => { const g = new THREE.CylinderGeometry(r1, r0, h, seg); keep(g, 2 * Math.PI * r0, h); add(g, mat, x, y, z); };
  function keep(g, su, sv) { const U = g.attributes.uv; for (let i = 0; i < U.count; i++) U.setXY(i, U.getX(i) * su, U.getY(i) * sv); g.userData.keepUv = true; return g; }
  const lathe = (mat, prof, x, y, z, seg = 24) => { const g = new THREE.LatheGeometry(prof.map(p => new THREE.Vector2(p[0], p[1])), seg); keep(g, 2 * Math.PI * Math.max(...prof.map(p => p[0])), prof[prof.length - 1][1] - prof[0][1]); add(g, mat, x, y, z); };

  // Wall in the local XY plane from x=0..len, thickness toward -z, with openings [{x, y, w, h, arch}].
  function wall(mat, len, h, t, holes = []) {
    const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(len, 0); s.lineTo(len, h); s.lineTo(0, h); s.closePath();
    for (const o of holes) s.holes.push(opening(o));
    const g = new THREE.ExtrudeGeometry(s, { depth: t, bevelEnabled: false, curveSegments: 12 }); g.translate(0, 0, -t); add(g, mat, 0, 0, 0);
  }
  function outline(p, { x, y, w, h, arch }, e = 0) {
    const x0 = x - w / 2 - e, x1 = x + w / 2 + e, y0 = Math.max(0.001, y - e), y1 = y + h + e, r = w / 2 + e;
    p.moveTo(x0, y0); p.lineTo(x1, y0);
    if (arch) { p.lineTo(x1, y1 - r); p.absarc(x, y1 - r, r, 0, Math.PI, false); } else { p.lineTo(x1, y1); p.lineTo(x0, y1); }
    p.closePath(); return p;
  }
  const opening = (o, e) => outline(new THREE.Path(), o, e);
  function surround(mat, o, width, depth, z = 0) {
    const s = outline(new THREE.Shape(), { ...o, y: o.y }, width); s.holes.push(opening(o));
    const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 1, curveSegments: 12 }); add(g, mat, 0, 0, z);
  }
  const pane = (mat, o, z) => { const g = new THREE.ShapeGeometry(outline(new THREE.Shape(), o), 12); add(g, mat, 0, 0, z, 0, 0, 0, { cast: false }); };

  function flush(parent = root) {
    const out = [];
    for (const { mat, cast, list } of batches.values()) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = cast; m.receiveShadow = true; m.name = mat.name; parent.add(m); out.push(m); }
    batches.clear(); return out;
  }

  function load(id) {
    if (!models.has(id)) models.set(id, loader.loadAsync(`${LIB}models/${id}/model.gltf`).then(g => {
      g.scene.traverse(o => {
        if (!o.isMesh) return; const m = o.material; o.castShadow = o.receiveShadow = true;
        for (const t of [m.map, m.normalMap, m.roughnessMap]) if (t) t.anisotropy = engine.q.aniso;
        if (/glass/i.test(m.name) && m.transparent) { o.castShadow = false; m.depthWrite = false; }
        if (/flame/i.test(m.name)) { o.castShadow = false; m.depthWrite = false; m.userData.noGI = true; }
        if (m.transmission > 0) { m.transmission = 0; m.transparent = true; m.opacity = 0.3; m.depthWrite = false; o.castShadow = false; }
      });
      return g.scene;
    }));
    return models.get(id);
  }
  const pending = [];
  // Places a model. o: { s, part, ground (sit on y), center, ry, shadow, each }
  function prop(id, x, y, z, ry = 0, o = {}) {
    const holder = new THREE.Group(); holder.position.set(x, y, z); holder.rotation.y = ry; if (o.rx) holder.rotation.x = o.rx; if (o.rz) holder.rotation.z = o.rz;
    holder.scale.setScalar(o.s || 1); holder.applyMatrix4(frame); (o.parent || root).add(holder); holder.name = id;
    pending.push(load(id).then(src => {
      let obj;
      if (o.part) { src.updateMatrixWorld(true); const n = src.getObjectByName(o.part) || src.children.find(c => c.name.includes(o.part)); obj = new THREE.Group(); const c = n.clone(); n.matrixWorld.decompose(c.position, c.quaternion, c.scale); obj.add(c); }
      else obj = src.clone();
      if (o.part || o.center || o.ground) { const b = new THREE.Box3().setFromObject(obj), c = b.getCenter(new THREE.Vector3()); obj.position.set(-c.x, -b.min.y, -c.z); }
      if (o.shadow === false) obj.traverse(m => { m.castShadow = false; });
      if (o.each) obj.traverse(m => m.isMesh && o.each(m));
      holder.add(obj); holder.updateMatrixWorld(true); holder.userData.box = new THREE.Box3().setFromObject(holder); o.then?.(holder);
    }));
    return holder;
  }
  const ready = async () => { while (pending.length) await Promise.all(pending.splice(0)); };
  // Merges placed props that share a material into one mesh each.
  function mergeProps(cell = 1e9) {
    root.updateMatrixWorld(true); const groups = new Map(), done = [];
    for (const h of root.children) {
      if (!h.userData.box || h.userData.keep) continue; done.push(h);
      h.traverse(o => {
        if (!o.isMesh || !o.visible) return;
        const c = Math.floor(h.position.x / cell) + ',' + Math.floor(h.position.z / cell), key = o.material.uuid + o.castShadow + c;
        if (!groups.has(key)) groups.set(key, { mat: o.material, cast: o.castShadow, list: [] });
        const src = o.geometry, g = new THREE.BufferGeometry();
        for (const k of ['position', 'normal', 'uv']) { const a = src.attributes[k]; if (!a) return; const arr = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let j = 0; j < a.itemSize; j++) arr[i * a.itemSize + j] = a.getComponent(i, j); g.setAttribute(k, new THREE.BufferAttribute(arr, a.itemSize)); }
        g.setIndex(src.index ? Array.from(src.index.array) : Array.from({ length: src.attributes.position.count }, (_, i) => i));
        g.applyMatrix4(o.matrixWorld); groups.get(key).list.push(g);
      });
    }
    for (const h of done) root.remove(h);
    for (const { mat, cast, list } of groups.values()) { const m = new THREE.Mesh(mergeGeometries(list), mat); m.castShadow = cast; m.receiveShadow = true; m.name = mat.name; root.add(m); }
  }
  const preload = ids => Promise.all(ids.map(load));
  const sizeOf = async (id, part) => { const s = await load(id); s.updateMatrixWorld(true); return new THREE.Box3().setFromObject(part ? s.getObjectByName(part) : s); };

  function canvasTex(w, h, draw, srgb = true) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = engine.q.aniso; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
  }
  // Additive flame card; uv.y runs up.
  function fire(k = 3) {
    const m = engine.impl.shader({ lights: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { k: { value: k } },
      vertexShader: 'varying vec2 vU; varying float vS; void main(){ vU = uv; vS = modelMatrix[3].x * 7.1 + modelMatrix[3].z * 3.3; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform float k; varying vec2 vU; varying float vS;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void main(){ vec2 p = vec2(vU.x * 2.0 - 1.0, vU.y); float t = kitTime() * 1.6 + vS;
  float q = n(vec2(p.x * 3.0 + vS, p.y * 2.5 - t)) * 0.6 + n(vec2(p.x * 7.0, p.y * 6.0 - t * 1.7)) * 0.4;
  float w = (1.0 - p.y) * 0.9 + 0.05; float body = 1.0 - smoothstep(w * 0.3, w, abs(p.x + (q - 0.5) * 0.5 * p.y));
  float f = clamp(body * (1.0 - p.y) * 1.5 - q * 1.1 * (0.35 + p.y), 0.0, 1.0) * smoothstep(0.0, 0.15, p.y);
  vec3 c = mix(vec3(1.0, 0.16, 0.02), vec3(1.0, 0.55, 0.16), smoothstep(0.2, 0.9, f));
  gl_FragColor = kitFinish(c * f * f * k, 1.0, vec3(0.0)); }` });
    m.userData.noGI = true; return m;
  }
  // A stand-in person for judging how characters sit in a scene. Uses the cast module with ?cast when it is installed,
  // otherwise a scanned head on a plainly dressed body. Returns { root, head: Vector3, figure? }.
  let castApi = null;
  async function person(x, z, ry = 0, o = {}) {
    const q = new URLSearchParams(location.search);
    if (q.has('cast')) try {
      if (!castApi) { const url = '../runtime/cast/index.js'; castApi = await (await import(/* @vite-ignore */ url)).install(engine, { manifest: 'cast/cast.bin' }); await castApi.load(['adult']); }
      const { relaxedPose } = await import(/* @vite-ignore */ '../runtime/' + 'cast/rig.js'); const { BONE, makePose } = await import('../runtime/core/rig.js');
      const f = castApi.create('adult', { lod: 0 }); f.root.position.set(x, o.y || 0, z); f.root.rotation.y = ry; root.add(f.root);
      f.pose = makePose(); relaxedPose(f.pose, BONE); f.teleport(); f.step(0); f.root.updateMatrixWorld(true);
      const head = f.bone('head').getWorldPosition(new THREE.Vector3()); head.y += 0.08;
      return { root: f.root, head, figure: f };
    } catch (e) { console.warn('cast unavailable', e); }
    const g = new THREE.Group(); g.position.set(x, o.y || 0, z); g.rotation.y = ry; g.userData.kit = { character: true, dynamic: true }; root.add(g);
    const put1 = (geo, m, px, py, pz, sx = 1, sy = 1, sz = 1) => { const k = new THREE.Mesh(geo, m); k.position.set(px, py, pz); k.scale.set(sx, sy, sz); k.castShadow = k.receiveShadow = true; g.add(k); return k; };
    const coat = engine.material('standard', { color: o.coat || [0.09, 0.075, 0.06], roughness: 0.9, character: true });
    const legs = engine.material('standard', { color: [0.06, 0.055, 0.05], roughness: 0.8, character: true }), shoe = engine.material('standard', { color: [0.03, 0.02, 0.015], roughness: 0.4, character: true });
    const torso = new THREE.LatheGeometry([[0.001, 0.86], [0.17, 0.87], [0.165, 1.05], [0.19, 1.25], [0.21, 1.4], [0.18, 1.47], [0.085, 1.52], [0.075, 1.56], [0.001, 1.56]].map(p => new THREE.Vector2(...p)), 24);
    put1(torso, coat, 0, 0, 0, 1, 1, 0.62);
    for (const s of [-1, 1]) {
      put1(new THREE.CapsuleGeometry(0.05, 0.5, 6, 12), coat, s * 0.215, 1.15, 0).rotation.z = s * 0.08;
      put1(new THREE.CapsuleGeometry(0.07, 0.75, 6, 12), legs, s * 0.09, 0.5, 0); put1(new THREE.CapsuleGeometry(0.045, 0.16, 4, 10).rotateX(Math.PI / 2), shoe, s * 0.09, 0.045, 0.05);
    }
    try {
      const [gl, map, nrm] = await Promise.all([loader.loadAsync(LIB + 'head/LeePerrySmith.glb'), tl.loadAsync(LIB + 'head/Map-COL.jpg'), tl.loadAsync(LIB + 'head/Infinite-Level_02_Tangent_SmoothUV.jpg')]);
      map.colorSpace = THREE.SRGBColorSpace; map.flipY = nrm.flipY = false;
      const skin = engine.material('standard', { map, normalMap: nrm, normalScale: [0.8, -0.8], color: [0.8, 0.72, 0.68], roughness: 0.55, wrap: 0.3, character: true });
      let geo; gl.scene.traverse(m => { if (m.isMesh) geo = m.geometry; });
      geo.computeBoundingBox(); const b = geo.boundingBox, k = 0.36 / (b.max.y - b.min.y);
      put1(geo, skin, 0, 1.8 - b.max.y * k, 0.0, k, k, k);
    } catch { put1(new THREE.SphereGeometry(0.1, 24, 16), engine.material('standard', { color: [0.55, 0.36, 0.27], roughness: 0.5, character: true }), 0, 1.66, 0, 0.85, 1.1, 1); }
    g.updateMatrixWorld(true);
    return { root: g, head: new THREE.Vector3(x, (o.y || 0) + 1.67, z) };
  }

  // Shots of one person, who appears only in those shots. `spots`: { name: { at:[x,z], yaw, cam:[angle, dist, dy], fov, before, aperture } }.
  let hidePeople = null;
  function portraits(spots) {
    let who = null; const table = {};
    for (const [n, s] of Object.entries(spots)) {
      const [a, d, dy = 0] = s.cam, h = 1.66 + (s.y || 0), yaw = s.yaw + a;
      table[n] = { pos: [s.at[0] + Math.sin(yaw) * d, h + dy, s.at[1] + Math.cos(yaw) * d], at: [s.at[0], h - (s.drop ?? 0.12), s.at[1]], fov: s.fov || 35,
        focus: { distance: d, aperture: s.aperture || 2.8 }, subject: [s.at[0], h, s.at[1]],
        before: async () => { await s.before?.(); who ||= await person(0, 0, 0); who.root.visible = true; who.root.position.set(s.at[0], s.y || 0, s.at[1]); who.root.rotation.y = s.yaw; who.root.updateMatrixWorld(true); who.figure?.teleport(); who.figure?.step(0); },
        after: () => { who.figure?.step(0); }, person: true };
    }
    hidePeople = () => { if (who) who.root.visible = false; };
    return table;
  }

  function shots(table) {
    const cam = engine.camera;
    const go = async name => {
      const [n, dbg] = name.split('@'); const s = table[n]; if (!s) throw new Error('no shot ' + name);
      engine.setFocus(s.focus || null); engine.setSubject(s.subject || null);
      if (!s.person) hidePeople?.();
      await s.before?.();
      cam.position.fromArray(s.pos); cam.fov = s.fov || 50; cam.updateProjectionMatrix(); cam.lookAt(...s.at);
      engine.impl.debug?.(dbg || null);
      await s.after?.();
    };
    return go;
  }
  return { person, portraits, canvasTex, fire, avgOf, root, man, rand, surf, flat, tex, add, put, box, span, cyl, lathe, wall, surround, pane, outline, within, M, flush, prop, load, preload, sizeOf, ready, mergeProps, shots, keep, bevelBox, LIB, mergeGeometries };
}
