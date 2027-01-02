// Scaffold shared by every crown set view.
//   export const build = stage(async S => { S.G.box(...); S.light(...); S.prop('door', obj); });
import * as THREE from '../../../vendor/three.module.min.js';
import { Geo } from './geo.js';
import { loadMats } from './mats.js';
import { Atlas, canvasTex, fonts } from './paint.js';
import { rng } from '../../../core/math.js';
import { MODELS, GLB } from './models.js';
import './models2.js';
import './models3.js';
import './models4.js';

let blobTex, beamTex;
function blob() { return (blobTex ||= canvasTex(64, 64, (x, w) => { const g = x.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.5, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, w); })); }
function beam() { return (beamTex ||= canvasTex(64, 128, (x, w, h) => { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); x.globalCompositeOperation = 'destination-in'; const s = x.createLinearGradient(0, 0, w, 0); s.addColorStop(0, 'rgba(0,0,0,0)'); s.addColorStop(0.5, 'rgba(0,0,0,1)'); s.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = s; x.fillRect(0, 0, w, h); })); }

export async function loadGlb(R, name) {
  const g = await R.assets.gltf(`assets/crown/${name}.glb`); g.scene.updateMatrixWorld(true); return g.scene;
}
const _v = new THREE.Vector3(), _n = new THREE.Vector3();
// Copy a GLB's triangles into a batcher, mapping its materials onto crown's.
export function mergeGlb(G, src, o = {}) {
  src.traverse(n => {
    if (!n.isMesh) return;
    const named = k => { for (let q = n; q && q !== src; q = q.parent) if (q.name === k) return true; return false; };
    if ((o.only && !named(o.only)) || (o.skip && named(o.skip))) return;
    const mn = n.material.name || '', geo = n.geometry, P = geo.attributes.position, N = geo.attributes.normal, U = geo.attributes.uv, C = geo.attributes.color;
    let spec;
    if (mn.startsWith('vc_')) spec = mn[3] + '#ffffff';
    else if (mn.startsWith('glow_')) spec = mn[5] + '#' + mn.slice(7, 13);
    else if (mn.startsWith('lib_')) { const [id, t] = mn.slice(4).split('__'); spec = (o.swap?.[id] || id) + (t ? '|#' + t : ''); }
    else spec = { mat: n.material };
    if (o.swap?.[mn]) spec = o.swap[mn];
    const b = G.use(spec), r = G.cur, i0 = b.count, nm = new THREE.Matrix3().getNormalMatrix(n.matrixWorld), tint = o.tint ? new THREE.Color(o.tint) : null;
    const keep = r.uv; r.uv = r.glb || 1;
    for (let i = 0; i < P.count; i++) {
      _v.fromBufferAttribute(P, i).applyMatrix4(n.matrixWorld); _n.fromBufferAttribute(N, i).applyMatrix3(nm);
      G.v(_v.x, _v.y, _v.z, _n.x, _n.y, _n.z, U ? U.getX(i) : 0, U ? -U.getY(i) : 0);
      if (b.vc && C) { const k = b.c.length - 3; b.c[k] *= C.getX(i) * (tint ? tint.r : 1); b.c[k + 1] *= C.getY(i) * (tint ? tint.g : 1); b.c[k + 2] *= C.getZ(i) * (tint ? tint.b : 1); }
    }
    r.uv = keep;
    if (geo.index) for (let i = 0; i < geo.index.count; i++) b.i.push(i0 + geo.index.getX(i)); else for (let i = 0; i < P.count; i++) b.i.push(i0 + i);
  });
}
const glbCache = new WeakMap();
GLB.loader = async (S, file, o) => {
  let c = glbCache.get(S.mats); if (!c) glbCache.set(S.mats, c = new Map());
  const key = file + JSON.stringify(o); if (!c.has(key)) c.set(key, loadGlb(S.R, file).then(src => { const G = new Geo(S.mats, { detail: 2 }); mergeGlb(G, src, o); const out = G.done(); out.traverse(n => { n.userData.own = false; }); return out; }));
  return (await c.get(key)).clone();
};
export function disposeOwn(root) {
  root.traverse(n => { if (n.userData.own) n.geometry?.dispose(); if (n.isInstancedMesh && n.userData.own) n.dispose(); });
}

export const stage = fn => async ctx => {
  const { R, root, def, variant, q, world } = ctx;
  const [mats] = await Promise.all([loadMats(R), fonts()]);
  const detail = q.detail ?? 2;
  const owned = [], tickers = [], crowds = [], props = {}, hooks = {}, lights = [], resets = [];
  const S = {
    ...ctx, THREE, mats, detail, hi: detail >= 2, lo: detail < 1, rand: rng(def.seed || 17), props, hooks, state: {},
    G: new Geo(mats, { detail }),
    is: v => variant === v,
    // A fresh batcher for a movable piece.
    geo: o => new Geo(mats, { detail, ...o }),
    make(f, o) { const g = new Geo(mats, { detail, ...o }); f(g); return g.done(); },
    add(o, x = 0, y = 0, z = 0, ry = 0, s) { o.position.set(x, y, z); o.rotation.y = ry; if (s) o.scale.setScalar(s); root.add(o); return o; },
    kit(kind, x, y, z, ry = 0, s = 1, o) { const p = world.prop(kind, o || {}); if (!p) return new THREE.Group(); return S.add(p, x, y, z, ry, s !== 1 ? s : 0); },
    scatter(kind, list, o) { if (!list.length) return null; const p = world.scatter(kind, list, o); if (p) root.add(p); return p; },
    // Blender-built model. By default it is merged into the static batch; pass {live:true} for a movable copy.
    async glb(name, x = 0, y = 0, z = 0, ry = 0, s = 1, o = {}) {
      const src = await loadGlb(R, name);
      if (o.live || o.into) { const G = o.into || S.geo(); G.at(o.into ? x : 0, o.into ? y : 0, o.into ? z : 0, o.into ? ry : 0, () => mergeGlb(G, src, o), o.into ? s : 1); if (o.into) return null; return S.add(G.done(), x, y, z, ry, s !== 1 ? s : 0); }
      S.G.at(x, y, z, ry, () => mergeGlb(S.G, src, o), s); return null;
    },
    model(name, x = 0, y = 0, z = 0, ry = 0, s = 1, d = {}) { const m = MODELS[name](S, { data: d, size: d.size || [1, 1, 1] }); return S.add(m, x, y, z, ry, s !== 1 ? s : 0); },
    // Merge a model straight into the static batch.
    bake(name, x, y, z, ry = 0, s = 1, d = {}) { S.G.at(x, y, z, ry, g => MODELS[name].geo(g, d, S), s); },
    own(o) { owned.push(o); return o; },
    tick(f) { tickers.push(f); return f; },
    onReset(f) { resets.push(f); },
    // Lights are declared most important first; the tier decides how many are real.
    light(pos, color = '#ffc880', intensity = 20, range = 14, o = {}) { lights.push({ pos, color, intensity, range, ...o }); return lights[lights.length - 1]; },
    tex(w, h, draw, o) { const k = detail < 1 ? 0.5 : 1; return S.own(canvasTex(w * k, h * k, draw, o)); },
    // Painted material. o: {glow, alpha, double, rough}
    painted(w, h, draw, o = {}) { return S.texMat(S.tex(w, h, draw, o), o); },
    texMat(map, o = {}) {
      let m = new THREE.MeshStandardMaterial({ map, roughness: o.rough ?? 0.8, metalness: 0, side: o.double ? THREE.DoubleSide : THREE.FrontSide, transparent: !!o.alpha, alphaTest: o.cut || 0, depthWrite: !o.alpha });
      if (o.glow) { m.emissive = new THREE.Color('#ffffff'); m.emissiveMap = map; m.emissiveIntensity = o.glow; }
      else if (!o.alpha) m = R.shade?.(m, { kind: o.kind || 'cloth', wear: 0.2 }) || m;
      S.own(m); return { mat: m, shadow: !!o.shadow };
    },
    // Shared atlas for small painted things in this set.
    get atlas() { if (!S._atlas) { S._atlas = new Atlas(detail < 1 ? 1024 : 2048); S._atlasK = detail < 1 ? 0.5 : 1; S.atlasMat = S.texMat(S.own(S._atlas.texture()), { rough: 0.7 }); } return S._atlas; },
    tile(w, h, draw, seed) { const a = S.atlas, uv = a.add(w * S._atlasK, h * S._atlasK, draw, seed); a.texture().needsUpdate = true; return uv; },
    // Painted card from the atlas, in the current frame of G, facing +Z.
    pic(x, y, z, w, h, draw, o = {}) { const px = o.px || 256, k = px / Math.max(w, h); (o.G || S.G).card(S.atlas && S.atlasMat, x, y, z, w, h, S.tile(w * k, h * k, draw, o.seed)); },
    // Soft contact shadow on the floor.
    blob(x, z, rx, rz = rx, y = 0.015, a = 1) { (S._blobs ||= []).push([x, y, z, rx, rz, a]); },
    // A shaft of light from a to b.
    shaft(a, b, w0, w1, color = '#ffe0a0', k = 0.25) {
      if (detail < 1) return;
      if (!mats.placeholder && R.addVolume) return R.addVolume({ type: 'shaft', pos: a, to: b, radius0: w0 * 0.6, radius: w1 * 0.6, color, intensity: k * 5 });
      (S._shafts ||= []).push({ a, b, w0, w1, color, k });
    },
    glow(pos, size, color = '#ffb060', k = 0.5) { (S._glows ||= []).push({ pos, size, color, k }); },
    crowd(n, kind, spots, anim = 'idle', o = {}) {
      const list = spots.slice(0, Math.max(1, Math.round(Math.min(n, spots.length) * Math.max(0.3, q.crowd ?? 1))));
      let c; try { c = ctx.cast.crowd(list.length, { kind, anim, seed: 5, scaled: true, ...o }); } catch (e) { console.warn(e); return null; }
      if (!c) return null;
      list.forEach((s, i) => { if (i < (c.count ?? list.length)) c.set(i, [s[0], s[1], s[2]], s[3] || 0); });
      c.play?.(anim); root.add(c.object); crowds.push(c);
      if (o.name) { hooks[o.name] = a => { if (a === 'hide' || a === 'show') c.object.visible = a === 'show'; else c.play?.(a); }; resets.push(() => { c.play?.(anim); c.object.visible = !o.hidden; }); if (o.hidden) c.object.visible = false; }
      return c;
    },
    prop(id, obj) { props[id] = obj; if (!obj.parent) root.add(obj); return obj; },
    water(o) { return R.addWater({ parent: root, ...o }); },
    volume(o) { return !mats.placeholder && detail >= 1 ? R.addVolume?.(o) : null; },
    mirror(o) { return !mats.placeholder && R.addReflector ? R.addReflector(o) : null; },
    terrain(o) { const t = world.terrain(o); root.add(t); return t; },
    grass(o) { if (detail < 1) return; try { const t = world.grass?.(o); if (t) root.add(t); } catch (e) { console.warn(e); } },
    backdrop(o) { try { const t = world.backdrop?.(o); if (t) root.add(t); } catch (e) { console.warn(e); } },
    decal(kind, pos, normal = [0, 1, 0], size = 1, o = {}) { if (detail < 1) return; try { const d = world.decal?.(kind, { pos, normal, size, ...o }); if (d) root.add(d); } catch { /* optional */ } },
    clutter(o) { if (detail < 1) return; try { const d = world.clutter?.(o); if (d) root.add(d); } catch { /* optional */ } },
  };
  const extra = (await fn(S)) || {};
  S.G.done(root);

  // contact shadows
  if (S._blobs?.length) {
    const g = new Geo(() => ({ mat: S.own(new THREE.MeshBasicMaterial({ map: blob(), color: '#000000', transparent: true, opacity: 0.45, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })), shadow: false }));
    for (const [x, y, z, rx, rz] of S._blobs) g.floor('b', x - rx, z - rz, x + rx, z + rz, y, [0, 0, 1, 1]);
    const m = g.done(root); m.children.forEach(c => { c.renderOrder = 1; c.receiveShadow = false; });
  }
  if (S._shafts?.length) {
    const mat = S.own(new THREE.MeshBasicMaterial({ map: beam(), vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    const g = new Geo(c => ({ mat, vc: true, color: c, shadow: false }));
    for (const s of S._shafts) {
      const A = new THREE.Vector3(...s.a), B = new THREE.Vector3(...s.b), D = B.clone().sub(A).normalize();
      const u = new THREE.Vector3().crossVectors(D, Math.abs(D.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).normalize(), v = new THREE.Vector3().crossVectors(D, u);
      const col = '#' + new THREE.Color(s.color).multiplyScalar(s.k).getHexString();
      for (let i = 0; i < 3; i++) {
        const an = i / 3 * Math.PI, d = u.clone().multiplyScalar(Math.cos(an)).addScaledVector(v, Math.sin(an));
        const P = (c, w) => c.clone().addScaledVector(d, w).toArray();
        g.face(col, [P(B, -s.w1), P(B, s.w1), P(A, s.w0), P(A, -s.w0)], [[0, 0], [1, 0], [1, 1], [0, 1]]);
      }
    }
    g.done(root).children.forEach(c => { c.renderOrder = 5; c.receiveShadow = false; });
  }
  if (S._glows?.length && detail >= 1) {
    // camera-facing halos, one draw call
    const n = S._glows.length, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
    S._glows.forEach((s, i) => { pos.set(s.pos, i * 3); const c = new THREE.Color(s.color).multiplyScalar(s.k); col.set([c.r, c.g, c.b], i * 3); size[i] = s.size; });
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
    const mat = S.own(new THREE.ShaderMaterial({ uniforms: { map: { value: blob() }, scale: { value: 400 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute float size; attribute vec3 color; varying vec3 vC; uniform float scale; void main(){ vC=color; vec4 mv=modelViewMatrix*vec4(position,1.0); gl_PointSize=min(512.0,size*scale/max(0.1,-mv.z)); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'uniform sampler2D map; varying vec3 vC; void main(){ float a=texture2D(map,gl_PointCoord).a; gl_FragColor=vec4(vC*a*a,1.0); }' }));
    const pts = new THREE.Points(geo, mat); pts.userData.own = true; pts.frustumCulled = false; pts.renderOrder = 6; root.add(pts);
    const v2 = new THREE.Vector2();
    pts.onBeforeRender = (r, sc, cam) => { r.getDrawingBufferSize(v2); mat.uniforms.scale.value = v2.y * 0.5 * cam.projectionMatrix.elements[5]; };
  }
  const maxL = mats.placeholder ? Math.max(2, q.lights ?? 8) : 40;
  S.lights = lights.slice(0, maxL).map((l, i) => { const h = R.addLight({ priority: Math.max(0, 0.6 - i * 0.15), ...l }); if (l.name) S.state[l.name] = h; return h; });

  let gen = ctx.g?.gen;
  const fresh = g => { if (g && g.gen !== gen) { gen = g.gen; for (const r of resets) r(); } };
  const wrapped = {}; for (const k in hooks) wrapped[k] = (a, V) => { fresh(V?.g || ctx.g); return hooks[k](a, V); };
  const out = {
    props, hooks: wrapped, S,
    prop(p) { const f = p.kind && MODELS[p.kind]; return f ? f(S, p) : null; },
    pickup(p) { const f = MODELS[p.model || p.kind]; if (!f) return null; const o = f(S, { data: p.data || {}, size: [0.5, 0.5, 0.5], pickup: true }); const w = new THREE.Group(); o.position.y = -(f.h || 0.5) / 2; w.add(o); return w; },
    held(id) { const f = MODELS[id]; return f ? f(S, { data: {}, size: [0.3, 0.3, 0.3], held: true }) : null; },
    update(dt, rdt, g) {
      fresh(g);
      for (const t of tickers) t(dt, g.time, g);
      for (const c of crowds) c.update?.(dt);
      extra.update?.(dt, rdt, g);
    },
    dispose() { for (const c of crowds) c.dispose?.(); extra.dispose?.(); disposeOwn(root); for (const o of owned) o.dispose?.(); },
    ...Object.fromEntries(Object.entries(extra).filter(([k]) => k !== 'update' && k !== 'dispose')),
  };
  return out;
};

// Standalone model context for use outside crown sets (g.addProp model on the shared ship).
export async function modelCtx(V) {
  const mats = await loadMats(V.R); await fonts();
  const detail = V.q.detail ?? 2;
  const S = { V, R: V.R, THREE, mats, detail, hi: detail >= 2, lo: detail < 1, world: V.world, rand: rng(3), own: o => o, geo: o => new Geo(mats, { detail, ...o }), make(f, o) { const g = new Geo(mats, { detail, ...o }); f(g); return g.done(); }, tex: (w, h, d, o) => canvasTex(w, h, d, o) };
  S.texMat = (map, o = {}) => { const m = new THREE.MeshStandardMaterial({ map, roughness: o.rough ?? 0.8, side: o.double ? THREE.DoubleSide : THREE.FrontSide, transparent: !!o.alpha, alphaTest: o.cut || 0, depthWrite: !o.alpha }); if (o.glow) { m.emissive = new THREE.Color('#fff'); m.emissiveMap = map; m.emissiveIntensity = o.glow; } return { mat: m, shadow: false }; };
  S.painted = (w, h, d, o) => S.texMat(S.tex(w, h, d, o), o);
  return S;
}
