// Shared view helpers for act 1 sets.
import * as THREE from '../../../vendor/three.module.min.js';
export { THREE };
export const asset = n => `assets/awakening/${n}`;
const EMPTY = {};
// Per-beat state written by the chapter script.
export const state = g => (g.awk && g.awk.gen === g.gen ? g.awk : EMPTY);
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export function rng(s = 1) { return () => ((s = (s * 16807) % 2147483647) / 2147483647); }

export async function load(ctx, name, parent = ctx.root) {
  const m = await ctx.R.loadModel(asset(name + '.glb')); parent.add(m);
  m.traverse(o => { if (o.isMesh && /^(glow|scr|fx)_/.test(o.material?.name || '')) { o.castShadow = false; } });
  return m;
}
export const node = (root, n) => root.getObjectByName(n) || new THREE.Group();
// Detach a node from its model so it can be bound to a prop or cloned.
export function take(root, n) { const o = root.getObjectByName(n); if (!o) return new THREE.Group(); o.removeFromParent(); o.position.set(0, 0, 0); o.rotation.set(0, 0, 0); return o; }
export function meshes(o, re) { const out = []; o.traverse(m => { if (m.isMesh && (!re || re.test(m.material.name))) out.push(m); }); return out; }
// Give matching meshes their own material copy.
export function own(o, re) { let mat = null; for (const m of meshes(o, re)) { mat ||= m.material.clone(); m.material = mat; } return mat || new THREE.MeshStandardMaterial(); }

// Lights, most important first. Extra lights beyond the tier budget are dropped.
export function lights(ctx, list) {
  const max = Math.max(2, (ctx.q.maxLights ? ctx.q.maxLights : ctx.q.lights) || 4), out = [];
  list.forEach((d, i) => {
    if (i >= max) { out.push({ set() {}, move() {}, aim() {}, l: null, base: d.intensity }); return; }
    const l = ctx.R.addLight({ type: d.target ? 'spot' : 'point', ...d });
    const h = { l, base: d.intensity ?? 10, k: 1, set(k) { h.k = k; if (l && 'intensity' in l) l.intensity = h.base * k; else l?.set?.({ intensity: h.base * k }); },
      move(p) { if (l?.position) l.position.set(p[0], p[1], p[2]); else l?.set?.({ pos: p }); },
      aim(p) { if (l?.target) { l.target.position.set(p[0], p[1], p[2]); l.target.updateMatrixWorld(); } } };
    out.push(h);
  });
  return out;
}

// ---------------------------------------------------------------- canvas textures
const texCache = new Map();
export function canvasTex(w, h, draw, key) {
  if (key && texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  t.redraw = (...a) => { draw(x, w, h, ...a); t.needsUpdate = true; }; t.redraw();
  if (key) texCache.set(key, t); return t;
}
export const glowTex = () => canvasTex(64, 64, (c, w) => { const g = c.createRadialGradient(w / 2, w / 2, 0, w / 2, w / 2, w / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.2, 'rgba(255,255,255,0.5)'); g.addColorStop(0.5, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); }, 'glow');
export const smokeTex = () => canvasTex(128, 128, (c, w) => { const r = rng(7); for (let i = 0; i < 40; i++) { const a = r() * 6.28, d = r() * w * 0.25, x = w / 2 + Math.cos(a) * d, y = w / 2 + Math.sin(a) * d, s = w * (0.1 + r() * 0.15), g = c.createRadialGradient(x, y, 0, x, y, s); g.addColorStop(0, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, w); } }, 'smoke');
export const additive = (color, map, opacity = 1, o = {}) => new THREE.MeshBasicMaterial({ color, map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false, ...o });

// Soft halo sprite.
export function halo(color, size, opacity = 0.6, pos) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
  s.scale.setScalar(size); if (pos) s.position.fromArray(pos); s.userData.noAO = true; return s;
}
// Light pool on the ground or a wall.
export function pool(color, w, h, opacity, pos, rot = [-Math.PI / 2, 0, 0]) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), additive(color, glowTex(), opacity)); m.position.fromArray(pos); m.rotation.set(...rot); m.renderOrder = 2; return m;
}
// Fake volumetric cone from the origin along +Z.
const beamVS = `varying float vA; varying vec3 vN; varying vec3 vV; void main(){ vA=uv.y; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`;
const beamFS = `uniform vec3 color; uniform float opacity; varying float vA; varying vec3 vN; varying vec3 vV; void main(){ float f=clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.); float v=clamp(vA,0.,1.); float a=f*f*pow(v,1.6)*smoothstep(1.,.93,v); gl_FragColor=vec4(color*a*opacity,1.); }`;
export function beam(color, len, r0, r1, opacity = 0.3) {
  const g = new THREE.CylinderGeometry(r0, r1, len, 20, 1, true); g.translate(0, -len / 2, 0); g.rotateX(-Math.PI / 2);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { color: { value: new THREE.Color(color) }, opacity: { value: opacity } }, vertexShader: beamVS, fragmentShader: beamFS, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.renderOrder = 3; m.userData.noAO = true; return m;
}
export function aimBeam(m, from, to) { m.position.fromArray(from); m.lookAt(to[0], to[1], to[2]); return m; }

// A screen in the world. draw(ctx, w, h, ...args).
export function screen(w, h, px, draw, o = {}) {
  const t = canvasTex(px, Math.round(px * h / w), draw);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(o.k || 1.2, o.k || 1.2, o.k || 1.2), toneMapped: true, transparent: !!o.transparent, side: o.side ?? THREE.FrontSide }));
  m.userData.draw = t.redraw; m.userData.tex = t; return m;
}
export function place(o, p, yaw = 0, parent) { o.position.fromArray(p); o.rotation.y = yaw; parent?.add(o); return o; }

// Hinged door: the model holds child nodes named leaf* whose origin is the hinge.
export function door(model, name, swing = 1.6) {
  const g = take(model, name); g.userData.swing = swing;
  g.userData.leaves = g.children.filter(c => /leaf/.test(c.name));
  return g;
}
export function setDoor(g, v) { for (const l of g.userData.leaves || []) { const dir = l.userData.dir ?? (l.position.x > 0.01 ? -1 : 1); l.rotation.y = -dir * v * g.userData.swing; } }

// Drifting haze cards.
export function haze(n, box, color, opacity, size, seed = 3) {
  const g = new THREE.Group(), r = rng(seed);
  for (let i = 0; i < n; i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex(), color, transparent: true, opacity, depthWrite: false, rotation: r() * 6 })); s.position.set(lerp(box[0], box[3], r()), lerp(box[1], box[4], r()), lerp(box[2], box[5], r())); s.scale.setScalar(size * (0.7 + r() * 0.6)); s.userData.p = r() * 6; g.add(s); }
  g.userData.tick = t => { for (const s of g.children) { s.material.rotation = s.userData.p + t * 0.03; } };
  return g;
}

// Simple falling rain around the camera, used when the fx module draws none.
export function rain(n = 1500, box = 24) {
  const pos = new Float32Array(n * 6), r = rng(11);
  for (let i = 0; i < n; i++) { const x = r() * box, y = r() * box, z = r() * box; pos.set([x, y, z, x, y + 1, z], i * 6); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Vector3() }, k: { value: 0.25 }, B: { value: box }, vel: { value: new THREE.Vector3(0.6, -14, 0) } },
    vertexShader: `uniform float t; uniform vec3 c; uniform float B; uniform vec3 vel; varying float a; void main(){ float e=mod(float(gl_VertexID),2.); vec3 p=position-vec3(0.,e,0.); p=mod(p+vel*t-c,B)-B*.5+c; p-=normalize(vel)*e*.45; a=1.-e; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: `uniform float k; varying float a; void main(){ gl_FragColor=vec4(vec3(.6,.75,.8)*k*a,1.); }` });
  const l = new THREE.LineSegments(g, m); l.frustumCulled = false; l.userData.noAO = true;
  l.userData.tick = (t, cam) => { m.uniforms.t.value = t; m.uniforms.c.value.copy(cam.position); };
  return l;
}
// True while the effects module is still the placeholder.
export const fxStub = V => !V.fx?.chrome;

// Distant skyline ring of boxes with lit windows, for backdrops.
export function skyline(o = {}) {
  const { n = 120, r0 = 150, r1 = 500, h0 = 30, h1 = 160, y = -40, seed = 5, night = true, cx = 0, cz = 0, skip } = o, r = rng(seed);
  const tex = canvasTex(256, 512, (c, w, h) => { const q = rng(seed + 1); c.fillStyle = night ? '#070a0a' : '#5d6a68'; c.fillRect(0, 0, w, h);
    for (let j = 0; j < 64; j++) { const row = q() < 0.3; for (let i = 0; i < 16; i++) { const on = q() < (row ? 0.6 : 0.12); if (night) { if (!on) continue; c.fillStyle = ['#ffcf8a', '#ffe8c0', '#bfe6ff', '#9fffd8'][(q() * 4) | 0]; c.globalAlpha = 0.3 + q() * 0.7; } else { c.fillStyle = q() < 0.5 ? '#3c4a4a' : '#7f908c'; } c.fillRect(i * 16 + 3, j * 8 + 2, 10, 4); } } c.globalAlpha = 1; }, 'sky' + night + seed);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  const P = [], U = [], I = []; let k = 0;
  for (let i = 0; i < n; i++) {
    const a = r() * Math.PI * 2, d = lerp(r0, r1, Math.sqrt(r())), x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d, w = 12 + r() * 22, dd = 12 + r() * 22, h = lerp(h0, h1, r() ** 2) * (0.6 + d / r1);
    if (skip && skip(x, z)) continue;
    const u0 = r(), c = [[-w, -dd], [w, -dd], [w, dd], [-w, dd]].map(([a, b]) => [x + a / 2, z + b / 2]);
    for (let s = 0; s < 4; s++) { const A = c[s], B = c[(s + 1) % 4], L = Math.hypot(B[0] - A[0], B[1] - A[1]);
      P.push(A[0], y, A[1], B[0], y, B[1], B[0], y + h, B[1], A[0], y + h, A[1]); U.push(u0, 0, u0 + L / 50, 0, u0 + L / 50, h / 200, u0, h / 200); I.push(k, k + 2, k + 1, k, k + 3, k + 2); k += 4; }
    P.push(...c.flatMap(q => [q[0], y + h, q[1]])); U.push(0, 0, 0, 0, 0, 0, 0, 0); I.push(k, k + 2, k + 1, k, k + 3, k + 2); k += 4;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
  const m = new THREE.Mesh(g, night ? new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.9, 0.9, 0.9) }) : new THREE.MeshLambertMaterial({ map: tex }));
  return m;
}
// Gradient dome behind everything, for sets that need a guaranteed backdrop.
export function dome(top, mid, bottom, r = 1500) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 12), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color(top) }, b: { value: new THREE.Color(mid) }, c: { value: new THREE.Color(bottom) } },
    vertexShader: `varying float h; void main(){ h=normalize(position).y; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform vec3 a,b,c; varying float h; void main(){ vec3 col = h>0.? mix(b,a,pow(clamp(h*1.6,0.,1.),.6)) : mix(b,c,clamp(-h*4.,0.,1.)); gl_FragColor=vec4(col,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
    }` }));
  m.renderOrder = -10; m.frustumCulled = false; m.userData.noAO = true; m.onBeforeRender = (rr, s, cam) => { m.position.copy(cam.position); m.updateMatrixWorld(); }; return m;
}

// Wrap a set view with common plumbing.
export function view(ctx, o) {
  let t = 0;
  return { noPlaceholders: true, cache: true, ...o,
    update(dt, rdt, g) { t += dt; o.tick?.(dt, rdt, g, state(g), t); },
    onProp(p, obj) { if (obj.userData.leaves) setDoor(obj, p.state); o.sync?.(p, obj); },
    dispose() { o.dispose?.(); ctx.root.traverse(m => { if (m.userData.tex) { m.userData.tex.dispose(); m.material.dispose(); m.geometry.dispose(); } }); },
  };
}
export const flashK = ctx => ctx.V.settings?.flash ?? 1;

// True while the renderer is still the placeholder (no skies of its own).
export const gfxStub = R => !R.stashSet && !R.fxLight && !R.getSceneBuffers;
export function backdrop(ctx, kind = 'night', o = {}) {
  const g = new THREE.Group(); ctx.root.add(g);
  const night = kind !== 'day';
  if (gfxStub(ctx.R)) g.add(night ? dome(0x020504, 0x1c2e2a, 0x050807) : dome(0x6f8f92, 0xc4d2cc, 0x6a7672));
  if (o.skyline !== false) {
    const s = skyline({ night, n: Math.round((o.n || 110) * (ctx.q.detail ? 1 : 0.4)), ...o }); s.userData.noGI = true;
    // The full renderer has interior-mapped facades and its own fog.
    if (!gfxStub(ctx.R)) { s.material.dispose(); s.geometry.deleteAttribute('uv'); s.material = ctx.R.material(night ? 'facade_office' : 'facade_glass', { uv: 'world' }); }
    g.add(s);
  }
  return g;
}
// Background pedestrians or dancers from the cast module, with a guard for missing support.
export function crowd(ctx, n, o = {}) {
  n = Math.max(0, Math.round(n * (ctx.q.crowd ?? 1)));
  if (!n || !ctx.V.cast?.crowd || !ctx.V.cast.list) return null;
  try { const c = ctx.V.cast.crowd(n, o); if (c?.object) ctx.root.add(c.object); return c; } catch (e) { console.warn('crowd', e); return null; }
}

// Repeat a template node at many places with one draw call per material. list: [[x, y, z, yaw, scale]]
export function scatter(tpl, list, parent) {
  tpl.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(tpl.matrixWorld).invert(), M = new THREE.Matrix4(), L = new THREE.Matrix4(), out = [];
  tpl.traverse(o => {
    if (!o.isMesh || !list.length) return;
    L.multiplyMatrices(inv, o.matrixWorld);
    const im = new THREE.InstancedMesh(o.geometry, o.material, list.length);
    list.forEach(([x, y, z, yaw = 0, s = 1], i) => { M.makeRotationY(yaw); if (s !== 1) M.scale(new THREE.Vector3(s, s, s)); M.setPosition(x, y, z).multiply(L); im.setMatrixAt(i, M); });
    im.castShadow = o.castShadow; im.receiveShadow = true; im.computeBoundingSphere(); parent.add(im); out.push(im);
  });
  return out;
}
