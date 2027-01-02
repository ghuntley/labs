// The drawing side of a set: one hook that owns materials, merged geometry, lamps, effects and motion.
import * as THREE from '../../../vendor/three.js';
import { Bench, rgb } from './mesh.js';
import { rng, clamp, damp, smooth } from '../../../core/util.js';
import { PROPS } from '../../../core/vocab.js';
import { T } from './tuning.js';
import { tex, pack, drop } from '../../../core/assets.js';

const CLIP = new Set(['brick', 'brickDark', 'brickPainted', 'stone', 'limestone', 'plasterWorn', 'woodPainted', 'floorboards', 'paneling', 'tile', 'tileGreen', 'tileWhite', 'cobble', 'paving', 'roof', 'corrugated', 'rock', 'bark', 'alienMetal', 'alienStone']);

// Registers the drawing of a set. fn(S) may be async.
export function scene(k, fn, o = {}) {
  return k.draw(async ctx => {
    const S = new Scene(ctx, o);
    try { await fn(S, S.b); } catch (e) { console.error('act2:', e?.stack || e); }
    await S.finish();
    return { update: (dt, t) => S.update(dt, t), dispose: () => S.dispose() };
  });
}

export class Scene {
  constructor(ctx, o) {
    this.c = ctx; this.R = ctx.R; this.g = ctx.game; this.k = ctx.kit; this.root = ctx.root; this.fx = ctx.fx; this.stage = ctx.stage;
    this.lv = ctx.R.q.level; this.real = !!ctx.R.tune; this.o = ctx.kit.opts || {};
    this.r = rng(o.seed || ctx.game.setId || 'act2');
    this.mats = new Map(); this.tiles = {}; this.clip = new Set(); this.own = []; this.ends = []; this.ticks = []; this.jobs = []; this.dec = []; this.watch = [];
    this.halos = []; this.t = 0; this.live = 0; this.nLights = 0;
    this.b = this.bench();
    this.motion = ctx.R.settings?.motion ?? 1; this.flashK = ctx.R.settings?.flash ?? 1;
    ctx.stage.act2 = this;
  }
  get lo() { return this.lv < 2; }
  get hi() { return this.lv >= 2; }
  // Picks by tier: [min, low, medium, high, ultra] or fewer (the last repeats).
  tier(...a) { return a[Math.min(this.lv, a.length - 1)]; }

  bench() { const b = new Bench(this.lv); b.clipMats = this.clip; b.tiles = this.tiles; b.S = this; b.glow = (c, k = 1) => { b.use('glow'); b.col = rgb(c).map(v => v * k * T.glowGain); return b; }; return b; }

  // ---------------------------------------------------------------- materials
  mat(name, id = name, o = {}) {
    if (this.mats.has(name)) return this.mats.get(name);
    let m;
    if (this.real) m = this.R.material(id, o);
    else { m = this.R.material(id, o).clone(); m.vertexColors = true; if (o.side === 'double') m.side = THREE.DoubleSide; this.own.push(m); }
    this.mats.set(name, m);
    if (CLIP.has(id) && o.clip !== false && o.pom !== false && this.lv >= 2) this.clip.add(name);
    return m;
  }
  // Shorthand table: { name: 'id' | ['id', {...}] | ['id', color, {...}] }
  palette(t) {
    for (const n in t) { const v = t[n]; if (typeof v === 'string') this.mat(n, v); else if (typeof v[1] === 'number') this.mat(n, v[0], { color: v[1], ...(v[2] || {}) }); else this.mat(n, v[0], v[1] || {}); }
    return this;
  }
  getMat(name) {
    if (name === 'glow') return this.mats.get('glow') || this.def('glow', this.glowMat(0xffffff, 1, { vertexColors: true }));
    return this.mats.get(name) || this.mat(name);
  }
  def(name, m) { this.mats.set(name, m); return m; }
  glowMat(c, k = 1, o = {}) {
    const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(this.lv ? k : Math.min(k, 1.2)), vertexColors: !!o.vertexColors, map: o.map || null, side: o.side ?? THREE.FrontSide, fog: o.fog ?? true });
    if (o.add) Object.assign(m, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    else if (o.alpha) Object.assign(m, { transparent: true, opacity: o.opacity ?? 1, depthWrite: false });
    if (o.cut) m.alphaTest = o.cut;
    m.userData.glow = true; m.userData.noShadow = true;
    this.own.push(m); return m;
  }
  // A material of our own around a painted texture.
  paint(map, o = {}) {
    const m = new THREE.MeshStandardMaterial({ map, color: o.color ?? 0xffffff, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, vertexColors: o.vc ?? true });
    if (o.lit) { m.emissive.set(o.litColor ?? 0xffffff); m.emissiveMap = o.litMap || map; m.emissiveIntensity = o.lit; }
    if (o.normal) { m.normalMap = o.normal; m.normalScale.setScalar(o.bump ?? 1); }
    if (o.orm) { m.aoMap = o.orm; m.roughnessMap = o.orm; m.metalnessMap = o.orm; m.roughness = o.rough ?? 1; m.metalness = o.metal ?? 1; }
    if (o.roughMap) m.roughnessMap = o.roughMap;
    if (o.alpha) { m.transparent = true; m.depthWrite = false; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -4; m.opacity = o.opacity ?? 1; }
    if (o.cut) m.alphaTest = o.cut;
    if (o.decal) { m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
    m.userData.finish = { kind: o.kind || 'none', ...(o.finish || {}) };
    if (o.pom) m.userData.pom = o.pom;
    this.own.push(m);
    return m;
  }
  // Patches a shader. spec: { u, vp, v, vn, fp, color, rough, metal, normal, emit, light, end, clip }
  ext(m, key, s, o = {}) {
    if (typeof m === 'string') m = this.getMat(m);
    const after = (src, inc, code) => (code ? src.replace(`#include <${inc}>`, `#include <${inc}>\n${code}\n`) : src);
    const u = { uT2: this.uT ||= { value: 0 }, ...(s.u || {}) };
    const fn = sh => {
      Object.assign(sh.uniforms, u);
      const head = this.real ? 'uniform float uT2;\n' : 'uniform float uT2;\n#define uTime uT2\n';
      sh.vertexShader = after(after(after(sh.vertexShader, 'common', head + (s.vp || '')), 'beginnormal_vertex', s.vn), 'begin_vertex', s.v);
      let f = after(sh.fragmentShader, 'common', head + (this.real ? '' : '#define gP vec3(0.0)\n#define gWN vec3(0.0,1.0,0.0)\n') + (s.fp || ''));
      f = after(f, 'color_fragment', s.color); f = after(f, 'roughnessmap_fragment', s.rough); f = after(f, 'metalnessmap_fragment', s.metal);
      f = after(f, 'normal_fragment_maps', s.normal); f = after(f, 'emissivemap_fragment', s.emit); f = after(f, 'lights_fragment_end', s.light); f = after(f, 'opaque_fragment', s.end);
      sh.fragmentShader = f;
    };
    if (!this.real) { const c = m.userData.ext || o.own ? m : m.clone(); c.onBeforeCompile = fn; c.customProgramCacheKey = () => 'a2' + key; this.own.push(c); return c; }
    const out = this.R.extend(m, 'a2' + key, fn, { shadow: !!(s.v || s.clip), shadowClip: !!s.clip, ...o });
    this.own.push(out); return out;
  }

  // A baked tileable surface of our own: <file>_c, _n, _m. `size` is metres per repeat.
  async surfaces(list) {
    const want = {};
    for (const [name, [f]] of Object.entries(list)) { want[f + '_c'] = [f + '_c', { repeat: 1 }]; want[f + '_n'] = [f + '_n', { linear: 1, repeat: 1 }]; want[f + '_m'] = [f + '_m', { linear: 1, repeat: 1 }]; }
    const A = await this.load(want);
    for (const [name, [f, size, o = {}]] of Object.entries(list)) {
      if (!A[f + '_c']) { this.mat(name, o.alt || 'concrete', { color: o.altColor || 0x333333 }); continue; }
      this.def(name, this.paint(A[f + '_c'], { normal: A[f + '_n'], orm: A[f + '_m'], kind: 'stone', rough: A[f + '_m'] ? 1 : 0.7, ...o }));
      this.tiles[name] = 1 / size;
    }
  }

  // ---------------------------------------------------------------- textures
  // Loads baked maps from assets/act2: { key: 'file' | ['file', { linear, repeat }] }. Missing maps come back null.
  async load(list) {
    const out = {}, max = this.tier(256, 512, 1024, 2048);
    await Promise.all(Object.entries(list).map(async ([k, v]) => {
      const [f, o = {}] = Array.isArray(v) ? v : [v];
      try {
        if (f.endsWith('.bin')) out[k] = await pack('act2/' + f);
        else if (o.linear && this.lv < 1) out[k] = null;
        else out[k] = await tex('act2/' + f + '.webp', { srgb: !o.linear, repeat: !!o.repeat, max: o.max ? Math.min(max, o.max) : max });
      } catch (e) { console.warn('act2 asset', f, e?.message); out[k] = null; }
    }));
    if (this.lv <= 2) this.end(() => { drop('t:act2/'); });
    return out;
  }
  canvas(w, h, draw, o = {}) {
    const cap = o.cap || this.tier(128, 512, 1024, 2048), k = Math.min(1, cap / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.max(4, Math.round(w * k)); c.height = Math.max(4, Math.round(h * k));
    const x = c.getContext('2d', o.read ? { willReadFrequently: true } : undefined); x.scale(c.width / w, c.height / h);
    draw(x, w, h, rng(o.seed || `${w}x${h}${this.own.length}`));
    return c;
  }
  tex(w, h, draw, o = {}) { return this.toTex(this.canvas(w, h, draw, o), o); }
  toTex(c, o = {}) {
    const t = new THREE.CanvasTexture(c);
    if (o.linear !== true) t.colorSpace = THREE.SRGBColorSpace;
    if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = this.lv >= 2 ? 8 : 2;
    this.own.push(t); return t;
  }
  // Normal map from a height canvas (red channel).
  normals(c, strength = 2, o = {}) {
    if (this.lv < 1) return null;
    const w = c.width, h = c.height, src = c.getContext('2d').getImageData(0, 0, w, h).data;
    const out = document.createElement('canvas'); out.width = w; out.height = h;
    const x = out.getContext('2d'), im = x.createImageData(w, h), d = im.data, s = strength * w / 512;
    const H = (i, j) => src[(((j + h) % h) * w + ((i + w) % w)) * 4] / 255;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const dx = (H(i + 1, j) - H(i - 1, j)) * s, dy = (H(i, j + 1) - H(i, j - 1)) * s, l = 1 / Math.hypot(dx, dy, 1), p = (j * w + i) * 4;
      d[p] = (-dx * l * 0.5 + 0.5) * 255; d[p + 1] = (dy * l * 0.5 + 0.5) * 255; d[p + 2] = o.height ? H(i, j) * 255 : (l * 0.5 + 0.5) * 255; d[p + 3] = 255;
    }
    x.putImageData(im, 0, 0);
    return this.toTex(out, { ...o, linear: true });
  }
  // An atlas of painted cells. Returns { tex, uv(i) }.
  atlas(cols, rows, cell, draw, o = {}) {
    const ch = o.ch || cell;
    const tex = this.tex(cols * cell, rows * ch, (x, w, h, r) => {
      if (o.bg) { x.fillStyle = o.bg; x.fillRect(0, 0, w, h); }
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { x.save(); x.translate(i * cell, j * ch); x.beginPath(); x.rect(0, 0, cell, ch); x.clip(); draw(x, cell, ch, j * cols + i, r); x.restore(); }
    }, o);
    const e = 1.5 / (cols * cell), f = 1.5 / (rows * ch);
    return { tex, n: cols * rows, uv: i => { i = ((i % (cols * rows)) + cols * rows) % (cols * rows); const c = i % cols, r = Math.floor(i / cols); return [c / cols + e, 1 - (r + 1) / rows + f, (c + 1) / cols - e, 1 - r / rows - f]; } };
  }

  // ---------------------------------------------------------------- geometry
  meshes(b, parent, o = {}) {
    for (const name of b.bufs.keys()) {
      const m = this.getMat(name), lib = this.real && !!m.userData.lib;
      const g = b.geometry(name, lib); if (!g) continue;
      const me = new THREE.Mesh(g, m), glow = !!m.userData.glow || m.transparent;
      me.castShadow = (o.shadow ?? true) && this.R.q.shadows > 0 && !glow; me.receiveShadow = this.R.q.shadows > 0 && !m.userData.glow;
      me.name = name; me.userData.own = true;
      if (o.order || m.transparent) me.renderOrder = o.order || 1;
      if (o.noBake) me.userData.noBake = true;
      if (o.bake) me.userData.bake = true;
      parent.add(me);
    }
    b.bufs.clear();
    return parent;
  }
  // A separate, movable piece. o: at, yaw, parent, shadow, static.
  part(fn, o = {}) {
    const g = new THREE.Group(), b = this.bench();
    fn(b, g);
    this.meshes(b, g, o);
    if (o.at) g.position.set(o.at[0], o.at[1], o.at[2]);
    if (o.yaw) g.rotation.y = o.yaw;
    if (!o.static) g.userData.dynamic = true;
    (o.parent || this.root).add(g);
    return g;
  }
  group(at, parent, yaw = 0) { const g = new THREE.Group(); if (at) g.position.set(at[0], at[1], at[2]); g.rotation.y = yaw; (parent || this.root).add(g); return g; }
  mesh(geo, mat, at, parent) {
    const m = new THREE.Mesh(geo, typeof mat === 'string' ? this.getMat(mat) : mat); m.userData.own = true;
    if (at) m.position.set(at[0], at[1], at[2]);
    (parent || this.root).add(m); return m;
  }
  // Many copies of one piece. list: [[x, y, z, yaw, s, rx, rz], ...]
  many(fn, list, o = {}) {
    const b = this.bench(); fn(b); const out = [], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
    for (const name of b.bufs.keys()) {
      const m = this.getMat(name), g = b.geometry(name, this.real && !!m.userData.lib); if (!g) continue;
      const im = new THREE.InstancedMesh(g, m, list.length);
      list.forEach((p, i) => { E.set(p[5] || 0, p[3] || 0, p[6] || 0, 'YXZ'); Q.setFromEuler(E); const s = p[4] ?? 1; if (Array.isArray(s)) Sc.set(...s); else Sc.setScalar(s); im.setMatrixAt(i, M.compose(P.set(p[0], p[1], p[2]), Q, Sc)); if (o.color) im.setColorAt(i, o.color(i)); });
      im.castShadow = (o.shadow ?? false) && this.R.q.shadows > 0; im.receiveShadow = this.R.q.shadows > 0; im.userData.own = true;
      im.computeBoundingSphere(); (o.parent || this.root).add(im); out.push(im);
      this.ends.push(() => im.dispose());
    }
    return out;
  }
  // The group that carries a thing of the simulation.
  thing(name) { return this.g.things[name]; }
  node(name) { return this.stage.things.get(name)?.inner || this.root; }
  // Draws into a thing, in its own frame.
  into(name, fn, o = {}) { return this.part(fn, { ...o, parent: this.node(name) }); }
  // Calls fn(v, thing) whenever the thing's value changes, and once at the start.
  bind(name, fn) { const th = this.g.things[name]; if (!th) return; const w = { th, fn, v: th.v }; this.watch.push(w); fn(th.v, th, true); return w; }

  // ---------------------------------------------------------------- light
  light(x, y, z, o = {}) {
    if (o.min && this.lv < o.min) return NULL_LIGHT;
    if (!this.real && this.nLights++ > 6) return NULL_LIGHT;
    const { min, ...p } = o;
    const h = this.R.light({ type: p.target || p.gobo || p.dir ? 'spot' : 'point', pos: [x, y, z], color: 0xffc890, intensity: 12, range: 10, parent: this.root, ...p });
    if (!h) return NULL_LIGHT;
    h.i = p.intensity ?? 12;
    h.k = k => { const v = h.i * k; if (Math.abs(v - h.obj.intensity) > 1e-4) h.set({ intensity: v }); };
    this.ends.push(() => h.remove?.());
    return h;
  }
  // Light thrown through a window at (x, y, z) from outside, travelling along dir.
  through(x, y, z, dir, o = {}) {
    const l = Math.hypot(...dir), d = dir.map(v => v / l), back = o.back || 5;
    const pos = [x - d[0] * back, y - d[1] * back, z - d[2] * back], target = [x + d[0] * 4, y + d[1] * 4, z + d[2] * 4];
    const { back: _, beam, ...p } = o;
    const h = this.light(...pos, { target, through: [x, y, z], size: [1.2, 1.6], gobo: 'window', intensity: 200, range: back + 10, shadow: true, ...(this.real ? {} : { angle: 0.3 }), ...p });
    if (beam) this.shaft([x, y, z], { dir: d, length: o.len || 5, size: p.size || [1.2, 1.6], shape: p.gobo || 'window', color: p.color ?? 0xffc890, intensity: beam, count: p.slats });
    return h;
  }
  shaft(pos, o = {}) {
    if (!this.lv) return NULL_LIGHT;
    const h = this.R.shaft?.({ pos, length: 6, radius: 1, color: 0xbfd0ff, intensity: 0.5, parent: this.root, ...o });
    if (!h) return NULL_LIGHT;
    h.i = o.intensity ?? 0.5; h.k = k => h.set({ intensity: h.i * k });
    this.ends.push(() => h.remove?.()); return h;
  }
  // A soft camera-facing glow, all drawn together.
  halo(x, y, z, size, color, k = 0.3) { if (this.lv && T.on.halos) this.halos.push([x, y, z, size, ...rgb(color).map(v => v * k)]); }
  buildHalos() {
    const H = this.halos; if (!H.length) return;
    const n = H.length, P = new Float32Array(n * 12), C = new Float32Array(n * 12), Q = new Float32Array(n * 12), I = [];
    H.forEach((h, i) => { for (let j = 0; j < 4; j++) { P.set([h[0], h[1], h[2]], i * 12 + j * 3); C.set([h[4], h[5], h[6]], i * 12 + j * 3); Q.set([j & 1 ? 1 : -1, j & 2 ? 1 : -1, h[3]], i * 12 + j * 3); } I.push(i * 4, i * 4 + 1, i * 4 + 3, i * 4, i * 4 + 3, i * 4 + 2); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('hc', new THREE.BufferAttribute(C, 3)); g.setAttribute('hq', new THREE.BufferAttribute(Q, 3)); g.setIndex(I);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uK: { value: 1 } },
      vertexShader: 'attribute vec3 hc; attribute vec3 hq; varying vec3 vC; varying vec2 vQ; void main(){ vC = hc; vQ = hq.xy; vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = length(mv.xyz); mv.xyz -= mv.xyz / max(d, 0.01) * min(hq.z * 0.5, d * 0.5); mv.xy += hq.xy * hq.z; vC *= smoothstep(0.3, 2.0, d); gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'uniform float uK; varying vec3 vC; varying vec2 vQ; void main(){ float r = max(0.0, 1.0 - length(vQ)); gl_FragColor = vec4(vC * (r * r * r + 0.25 * r * r) * uK, 1.0); }' });
    this.own.push(m);
    const me = this.mesh(g, m); me.frustumCulled = false; me.renderOrder = 5; me.userData.noBake = true; this.haloK = m.uniforms.uK;
  }
  // A flat pool of added light on a surface (fake bounce, spill under doors).
  spill(x, y, z, w, h, color, k = 0.2, o = {}) {
    if (!this.lv) return null;
    this.spillTex ||= this.tex(128, 128, (c, W) => { const g = c.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,.45)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, W); }, { linear: true });
    const m = this.glowMat(color, k, { map: o.map || this.spillTex, add: true, side: THREE.DoubleSide });
    m.polygonOffset = true; m.polygonOffsetFactor = -4; m.polygonOffsetUnits = -8;
    const me = this.mesh(new THREE.PlaneGeometry(w, h), m, [x, y, z], o.parent);
    me.rotation.order = 'YXZ'; me.rotation.set(o.rx ?? -Math.PI / 2, o.yaw || 0, o.rz || 0); me.renderOrder = 3; me.userData.noBake = true;
    return me;
  }

  // ---------------------------------------------------------------- dressing
  decal(kind, x, y, z, size = 1, o = {}) { if (this.lv) this.dec.push({ kind, pos: [x, y, z], normal: o.n || [0, 1, 0], size, rot: o.rot ?? (o.n ? 0 : this.r() * 6.28), seed: this.dec.length + 1, ...o }); }
  emit(kind, x, y, z, o = {}) {
    if (o.min && this.lv < o.min) return NULL_FX;
    const h = this.fx.emit(kind, { pos: [x, y, z], ...o }); if (!h) return NULL_FX;
    this.ends.push(() => h.stop()); return h;
  }
  burst(name, pos, o = {}) { if (this.t > 0.1) this.fx.burst(name, { pos, ...o }); }
  sfx(id, pos, vol = 1) { if (this.t > 0.1) this.stage.audio?.sfx?.(id, { pos, vol }); }
  water(kind, x, y, z, w, d, o = {}) { const h = this.fx.water({ kind, pos: [x, y, z], size: [w, d], parent: this.root, ...o }); if (h) this.ends.push(() => h.remove()); return h; }
  // A shared prop. Returns a promise of the object; the set waits for all of them.
  prop(id, x, y, z, yaw = 0, o = {}) {
    if (o.min && this.lv < o.min) return Promise.resolve(null);
    if (!this.real && !PROPS[id]) return Promise.resolve(null);
    const { parent, s, rx, rz, then, state, lit, min, ...p } = o;
    const j = Promise.resolve(this.c.props.get(id, { seed: Math.floor(this.r() * 1000), ...p })).then(m => {
      if (!m) return null;
      m.position.set(x, y, z); m.rotation.order = 'YXZ'; m.rotation.set(rx || 0, yaw, rz || 0);
      if (s) { if (Array.isArray(s)) m.scale.set(...s); else m.scale.setScalar(s); }
      (parent || this.root).add(m);
      if (m.userData.dispose) this.ends.push(() => m.userData.dispose());
      if (state) m.userData.set?.(state);
      if (lit) m.userData.illuminate?.(lit === true ? {} : lit);
      then?.(m); return m;
    }).catch(e => { console.warn('act2 prop', id, e?.message); return null; });
    this.jobs.push(j); return j;
  }
  held(id, x, y, z, yaw = 0, o = {}) {
    const j = Promise.resolve(this.c.props.held(id, { frame: o.frame || 'rest', variant: o.variant })).then(m => {
      if (!m) return null; m.position.set(x, y, z); m.rotation.order = 'YXZ'; m.rotation.set(o.rx || 0, yaw, o.rz || 0); if (o.s) m.scale.setScalar(o.s);
      (o.parent || this.root).add(m); o.then?.(m); return m;
    }).catch(() => null);
    this.jobs.push(j); return j;
  }
  clutter(theme, area, o = {}) {
    if (!this.lv || !this.c.props.clutter) return;
    this.jobs.push(Promise.resolve(this.c.props.clutter(theme, area, { seed: 11, avoid: this.g.world.solids, floor: o.y || 0, ...o, density: (o.density || 1) * (this.lo ? 0.5 : 1) })).then(m => {
      if (!m) return; if (!o.ground) m.position.y = o.y || 0; this.root.add(m); if (m.userData.dispose) this.ends.push(() => m.userData.dispose());
    }).catch(e => console.warn('act2 clutter', e?.message)));
  }
  wait(p) { this.jobs.push(Promise.resolve(p).catch(e => console.warn('act2', e?.stack || e))); return p; }

  // ---------------------------------------------------------------- life
  on(fn) { this.ticks.push(fn); return fn; }
  end(fn) { this.ends.push(fn); }
  spin(obj, axis, speed, gate) { this.on(dt => { obj.rotation[axis] += speed * dt * (gate ? gate() : 1); }); return obj; }
  // Runs fn once when the value of a thing crosses `at` going up (or down).
  cross(name, at, fn, down = false) {
    const th = this.g.things[name]; if (!th) return; let was = th.v;
    this.on(() => { const v = th.v; if (down ? was > at && v <= at : was < at && v >= at) fn(th); was = v; });
  }
  // A soft key light that finds whoever the camera is looking at, so faces read in conversation.
  faceLight(o = {}) {
    if (!this.lv || !T.on.faceLight) return;
    const L = this.light(0, -50, 0, { color: o.color ?? 0xffd8b0, intensity: o.i ?? 3, range: o.range ?? 5, dynamic: true, bounce: false, haze: 0, priority: 3, cast: o.cast });
    const pos = [0, 0, 0]; let k = 0, first = true;
    this.on(dt => {
      const rig = this.stage.rig, on = rig.mode !== 'follow' && (o.when ? o.when(this.g) : true);
      let want = 0;
      if (on) {
        const at = rig.at, cp = rig.pos, dx = cp[0] - at[0], dz = cp[2] - at[2], d = Math.hypot(dx, dz) || 1;
        if (d < (o.reach || 9)) {
          want = 1; const ux = dx / d, uz = dz / d, side = o.side ?? 0.9, f = o.front ?? 1.5;
          const p = [at[0] + ux * f - uz * side, at[1] + (o.up ?? 0.7), at[2] + uz * f + ux * side];
          if (first || rig.cut || k < 0.05) { pos[0] = p[0]; pos[1] = p[1]; pos[2] = p[2]; first = false; } else for (let i = 0; i < 3; i++) pos[i] = damp(pos[i], p[i], 5, dt);
          L.obj.position.set(pos[0], pos[1], pos[2]);
        }
      }
      k = rig.cut || this.t < 0.2 ? want : damp(k, want, 4, dt); L.k(k);
    });
  }

  async finish() {
    this.meshes(this.b, this.root, { shadow: true });
    this.buildHalos();
    if (this.dec.length) {
      const plain = this.dec.filter(d => d.color === undefined && !d.emit && !d.parent), rest = this.dec.filter(d => !plain.includes(d));
      if (plain.length && this.R.decals) this.R.decals(this.lo ? plain.filter((_, i) => i % 2 === 0) : plain, { parent: this.root });
      for (const d of rest) this.R.decal?.(d.kind, d.pos, d.normal, d.size, { parent: this.root, ...d });
    }
    while (this.jobs.length) { const j = this.jobs.splice(0); await Promise.all(j); }
    for (const f of this.ticks) f(0, 0);
  }
  update(dt, t) {
    this.t = t; if (!this.g.frozen) this.live += dt;
    if (this.uT) this.uT.value = t;
    for (const w of this.watch) if (w.th.v !== w.v) { w.v = w.th.v; w.fn(w.v, w.th, false); }
    for (const f of this.ticks) f(dt, t);
  }
  dispose() {
    for (const f of this.ends) try { f(); } catch (e) { console.warn(e); }
    for (const o of this.own) o.dispose?.();
    this.own.length = 0; this.ticks.length = 0;
    if (this.stage.act2 === this) this.stage.act2 = null;
  }
}

const NULL_LIGHT = { obj: new THREE.Object3D(), set() {}, remove() {}, k() {}, i: 0 };
const NULL_FX = { set() {}, stop() {}, remove() {} };

// Portion of v between a and b, eased.
export const seg = (v, a, b) => smooth((v - a) / (b - a));
export const lin = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
export const outBack = t => { const c = 1.5; t = clamp(t, 0, 1); return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
export const outCubic = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
export const inOut = t => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
