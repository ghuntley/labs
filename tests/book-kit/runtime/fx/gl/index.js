// gl backend of fx. Draws the buffers the simulation fills.
import * as THREE from '../../three.gl.js';
import { SpriteBatch } from './sprites.js';
import { RibbonBatch, MarkBatch, DebrisBatch } from './batches.js';
import { QuadBatch } from './quads.js';
import { FieldMesh } from './field.js';
import { Grab } from './grab.js';
import { dataTex, tag, PREMUL, NOISE_GLSL } from './common.js';
import { sharedFor, FAMILIES } from './materials.js';
import { decode } from '../atlas.js';
import { rampImage } from '../ramp.js';
import { objectOf } from '../util.js';

function halfTex(img) {
  const d = new Uint16Array(img.data.length); for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(img.data[i]);
  return dataTex(d, img.width, img.height, { mips: false, type: THREE.HalfFloatType });
}

// Fallback overlay for screen effects when no post chain takes them.
function overlay() {
  const u = { uFlash: { value: new THREE.Vector4() }, uO: { value: new THREE.Vector4() } };
  const m = new THREE.ShaderMaterial({ ...PREMUL, depthTest: false, uniforms: u, toneMapped: false,
    vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform vec4 uFlash; uniform vec4 uO; varying vec2 vQ; ${NOISE_GLSL}
void main(){ float r = length(vQ); float n = fxFbm3(vec3(vQ * 4.0, 1.0));
  float frost = smoothstep(1.3 - uO.x, 1.6 - uO.x * 0.6, r + (n - 0.5) * 0.8) * step(0.001, uO.x);
  float vig = smoothstep(0.5, 1.5, r) * uO.y;
  vec2 g = vQ * vec2(14.0, 8.0); vec2 c = floor(g); float h = fxHash(c); float drop = uO.z * step(0.6, h) * smoothstep(0.25, 0.1, length(fract(g) - 0.5 - (vec2(h, fract(h * 7.0)) - 0.5) * 0.4));
  vec3 col = uFlash.rgb * uFlash.a + vec3(0.75, 0.85, 1.0) * frost * 0.6 + vec3(0.5) * drop * 0.25 + vec3(uO.w);
  float a = clamp(vig + frost * 0.5 + uFlash.a * 0.3, 0.0, 1.0);
  gl_FragColor = vec4(col, a); }` });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const mesh = tag(new THREE.Mesh(g, m), 100); mesh.visible = false; mesh.name = 'fx:screen';
  return mesh;
}

export function create(fx) {
  const engine = fx.engine, U = { ...sharedFor(engine) };
  const S = sharedFor(engine);
  const grab = new Grab(fx, U);
  Object.assign(S, U); // materials read the same uniform objects
  const ramp = halfTex(rampImage());
  Object.assign(U, { uA: { value: null }, uB: { value: null }, uFlow: { value: null }, uRamp: { value: ramp }, uAspect: { value: 1 }, uMarks: { value: grab.blank }, uGrid: { value: new THREE.Vector4(4, 3, 8 / 272, 0) } });
  const root = fx.root;
  Object.assign(root.userData, { noShadow: true, kit: { noShadow: true, noGI: true, noProbe: true, dynamic: true } });

  const sprites = new SpriteBatch(U, fx.parts, fx.q);
  const ribbons = new RibbonBatch(U, fx.ribbons), trails = new RibbonBatch(U, fx.trails, 19), marks = new MarkBatch(U, fx.marks), debris = new DebrisBatch(fx, root);
  const decals = new QuadBatch(U, fx.decals, { order: 11, kind: 'decal', detail: fx.q.detail });
  const distort = new QuadBatch(U, fx.distorts, { order: 12, kind: 'distort' });
  const quads = new QuadBatch(U, fx.quads, { order: 22, kind: 'fx', detail: fx.q.detail });
  const batches = [marks, decals, distort, trails, sprites, quads, ribbons];
  let grabbed = -1, tried = false, texBytes = 0, coreBytes = 0, atlas = [], core = [];
  const fields = new Set(), shells = new Set(), geos = {};

  const touch = (r, cam, wantColor) => {
    if (grabbed === grab.frame && (!wantColor || tried)) return;
    grabbed = grab.frame; tried = tried || !!wantColor;
    grab.grab(r, cam, !!(fx.q.distort && (wantColor || fx.distorts.n > 0)));
  };
  for (const b of batches) { b.mesh.onBeforeRender = (r, s, cam) => touch(r, cam); root.add(b.mesh); }
  // A fresh render of the scene starts a fresh grab.
  const scene = engine.scene, prevHook = scene.onBeforeRender;
  const hook = function (...a) { grabbed = -1; tried = false; grab.frame++; return prevHook.apply(this, a); };
  scene.onBeforeRender = hook;
  const ov = overlay(); root.add(ov);
  const restore = () => { fx._trimmed = true; fx.settle(); };
  engine.renderer.domElement?.addEventListener?.('webglcontextrestored', restore);

  const geo = kind => (geos[kind] ||= kind === 'patch' ? new THREE.SphereGeometry(1, 24, 24, Math.PI / 2 - 0.6, 1.2, Math.PI / 2 - 0.6, 1.2) : kind === 'dome' ? new THREE.SphereGeometry(1, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2) : kind === 'wall' ? new THREE.PlaneGeometry(2, 2, 1, 1) : new THREE.SphereGeometry(1, 64, 32));

  const B = {
    maxTex: Math.min(4096, engine.renderer.capabilities?.maxTextureSize || 4096),
    grab, touch,
    get atlasTex() { return U.uA.value; },

    async loadCore(pack) {
      const a = pack.arrays, k = fx.q.detail < 1 ? 0.5 : 1, M = pack.meta.marks;
      const [mk, n1, n2, rn] = await Promise.all([decode(a.marks, Math.round(M.size[0] * k), Math.round(M.size[1] * k)), decode(a.noise), decode(a.noise2), decode(a.runes)]);
      const T = (d, o) => { const t = dataTex(new Uint8Array(d.buffer), d.w, d.h, o); core.push(t); coreBytes += d.length * 1.33; return t; };
      for (const t of core) t.dispose(); core = []; coreBytes = 0;
      U.uMarks.value = T(mk); U.uGrid.value.set(M.cols, M.rows, M.pad / M.cell, 0);
      U.uNoise.value = T(n1, { repeat: true }); U.uNoise2.value = T(n2, { repeat: true });
      const r = T(rn, { repeat: true }); r.wrapT = THREE.ClampToEdgeWrapping; U.uRunes.value = r;
    },
    setAtlas(A) {
      for (const t of atlas) t.dispose();
      U.uA.value = dataTex(A.A, A.W, A.H); U.uB.value = dataTex(A.B, A.W / 2, A.H / 2); U.uFlow.value = dataTex(A.F, A.W / 4, A.H / 4, { mips: false });
      U.uAspect.value = A.W / A.H; atlas = [U.uA.value, U.uB.value, U.uFlow.value]; texBytes = A.bytes * 1.3;
      // free the CPU copies once uploaded
      for (const t of atlas) t.onUpdate = () => { t.image.data = null; };
    },

    sync() {
      const L = fx.light;
      U.uTime.value = fx.time; U.uEmit.value = L.emit; U.uFog.value.set(L.fog[0], L.fog[1], L.fog[2], L.fogDensity);
      sprites.flush(fx.parts.n); ribbons.flush(); trails.flush(); marks.flush(); debris.flush(); decals.flush(); quads.flush(); distort.flush();
      for (const f of fields) f.sync(fx);
      for (const s of shells) { const m = s.impl.mesh; m.position.copy(s.pos); m.scale.copy(s.scale); m.quaternion.copy(s.quat); m.visible = !s.hidden; }
      const sc = fx.screenFx, st = sc.state;
      const on = fx.q.screen && sc.was && !sc.routed && (st.flash || st.frost || st.vignette || st.water || st.exposure > 0);
      ov.visible = !!on;
      if (on) { ov.material.uniforms.uFlash.value.set(...st.flashColor, st.flash); ov.material.uniforms.uO.value.set(st.frost, st.vignette, st.water, Math.max(0, st.exposure) * 0.08); }
    },

    addField(f) { f.impl = new FieldMesh(f, U); fields.add(f.impl); root.add(f.impl.mesh); },
    dropField(f) { if (f.impl) { fields.delete(f.impl); f.impl.dispose(); f.impl = null; } },
    addShell(s) {
      const mat = FAMILIES[s.family || 'shield'](s.params, engine), mesh = tag(new THREE.Mesh(s.geometry || geo(s.kind), mat), 18);
      mesh.matrixAutoUpdate = true; mesh.name = 'fx:shell'; root.add(mesh);
      const kit = mat.userData.kit; s.impl = { mesh, mat, set: (n, v) => kit.set(n, v), hit: (p, k) => kit.hit(p, k) };
      for (const n in s.state) kit.set(n, s.state[n]);
      shells.add(s);
    },
    dropShell(s) { if (!s.impl) return; s.impl.mesh.removeFromParent(); s.impl.mat.dispose(); shells.delete(s); s.impl = null; },

    apply(object, family, params = {}) {
      const o = objectOf(object), make = FAMILIES[family], saved = [], materials = [];
      if (o && make) {
        const box = new THREE.Box3().setFromObject(o), size = box.getSize(new THREE.Vector3());
        const range = [box.min.y, box.max.y];
        const one = family === 'dissolve' ? null : make({ range, hitScale: Math.max(0.3, size.length() / 3), ...params }, engine);
        if (one) materials.push(one);
        const cache = new Map();
        const swap = m => { if (one) return one; if (!cache.has(m)) { const d = make({ range, ...params, base: m }, engine); cache.set(m, d); materials.push(d); } return cache.get(m); };
        o.traverse(c => { if (c.isMesh && c.material) { saved.push([c, c.material]); c.material = Array.isArray(c.material) ? c.material.map(swap) : swap(c.material); } });
      }
      const h = { materials, set(n, v) { for (const m of materials) m.userData.kit.set(n, v); return h; }, hit(p, k) { for (const m of materials) m.userData.kit.hit(p, k); return h; },
        restore() { for (const [c, m] of saved) c.material = m; saved.length = 0; for (const m of materials) m.dispose(); } };
      return h;
    },

    renderAlone(r, cam, target) {
      const prev = r.getRenderTarget(), ac = r.autoClear, parent = root.parent;
      r.setRenderTarget(target); r.autoClear = false; grabbed = -1; tried = false; grab.frame++;
      root.parent = null;
      try { r.render(root, cam); } finally { root.parent = parent; r.autoClear = ac; r.setRenderTarget(prev); }
    },

    setTier(q) { sprites.setTier(q, fx.parts); grab.release(); },
    stats() {
      let calls = debris.calls, tris = debris.tris + fx.parts.n * 2;
      if (fx.parts.n) calls++;
      for (const b of [marks, decals, distort, trails, quads, ribbons, ...fields]) if (b.mesh.visible) { calls++; tris += b.tris; }
      for (const s of shells) { calls++; const g = s.impl.mesh.geometry; tris += (g.index ? g.index.count : g.attributes.position.count) / 3; }
      return { calls, tris: Math.round(tris), texMB: +((texBytes + coreBytes) / 1048576).toFixed(1), soft: grab.hasDepth };
    },
    dispose() {
      for (const b of batches) b.dispose(); debris.dispose();
      for (const f of fields) f.dispose(); for (const s of [...shells]) B.dropShell(s);
      for (const g of Object.values(geos)) g.dispose();
      for (const t of [...atlas, ...core, ramp]) t.dispose();
      ov.geometry.dispose(); ov.material.dispose(); ov.removeFromParent();
      if (scene.onBeforeRender === hook) scene.onBeforeRender = prevHook;
      grab.dispose(); engine.renderer.domElement?.removeEventListener?.('webglcontextrestored', restore);
    },
  };
  return B;
}
