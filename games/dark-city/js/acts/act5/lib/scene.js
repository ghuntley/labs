// The drawn side of a set: one hook owning materials, merged geometry, lights, effects and motion.
// Runs under the full renderer and, more plainly, under the placeholder.
import * as THREE from '../../../vendor/three.js';
import { Modeller, rgb } from './geo.js';
import { rng, clamp, smooth, lerp } from '../../../core/util.js';
import { PROPS } from '../../../core/vocab.js';
import * as assets from '../../../core/assets.js';
import { T } from './tuning.js';
import { bodies } from './body.js';
import { faceLight, trims } from './light.js';
import * as scans from './scans.js';
import { kit, noKit } from './kit.js';
import { ART } from './artmeta.js';

export { THREE, rgb };
const RELIEF = new Set(['brick', 'brickDark', 'brickPainted', 'stone', 'limestone', 'plasterWorn', 'woodPainted', 'cobble', 'paving', 'roof', 'corrugated', 'rock', 'bark', 'alienMetal', 'alienStone', 'tile']);
const EXTRA = { matte: 'plaster', metal: 'steel', window: 'glass', carpaint: 'enamel' };
const TINTED = { paint: ['painted', { seam: false }], matte: ['matte', {}], gilt: ['metal', { rough: 0.35, seam: false }], cloth: ['fabric', { side: 'double' }], glaze: ['enamel', {}], timber: ['woodPainted', { clip: false }] };
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
const DIM = '#ifdef USE_COLOR\ntotalEmissiveRadiance *= vColor.rgb;\n#endif';
// What lies behind a pane: the picture of a room, drawn back from the glass so that it shifts as the eye moves.
// `edge` holds the picture's bounds and `surf.x` how deep the room is in metres.
const DEEP = {
  vp: 'attribute vec4 edge; attribute vec4 surf; varying vec4 vCell; varying float vDeep;',
  v: 'vCell = edge; vDeep = surf.x;',
  fp: 'varying vec4 vCell; varying float vDeep;',
  emit: `{
    vec3 P = -vViewPosition, N = normalize(vNormal), V = normalize(-P);
    vec2 gx = dFdx(vEmissiveMapUv), gy = dFdy(vEmissiveMapUv);
    vec3 px = dFdx(P), py = dFdy(P), r1 = cross(py, N), r2 = cross(N, px);
    float det = dot(px, r1); det = abs(det) < 1e-14 ? 1e-14 : det;
    vec3 gu = (r1 * gx.x + r2 * gy.x) / det, gv = (r1 * gx.y + r2 * gy.y) / det;
    float cv = max(dot(N, V), 0.0);
    if (vDeep > 0.0) {
      vec2 lo = min(vCell.xy, vCell.zw), hi = max(vCell.xy, vCell.zw), mid = (lo + hi) * 0.5, half_ = (hi - lo) * 0.5;
      vec2 off = -vec2(dot(V, gu), dot(V, gv)) / max(cv, 0.35) * vDeep;
      off = clamp(off, -half_ * 0.3, half_ * 0.3);
      vec2 q = mid + (vEmissiveMapUv - mid) * 0.8 + off;
      totalEmissiveRadiance = emissive * textureGrad(emissiveMap, clamp(q, lo, hi), gx, gy).rgb;
    }
    totalEmissiveRadiance *= 1.0 - 0.6 * pow(1.0 - cv, 4.0);
  }
${DIM}`,
};
const NIL = { obj: new THREE.Object3D(), set() {}, remove() {}, stop() {}, k() {}, i: 0 };

// Registers the drawing of a set. fn(S, m) may be async.
export function scene(k, fn, o = {}) {
  k.extra.v2 = true; // staged shots here carry `ref`
  return k.draw(async ctx => {
    const S = new Scene(ctx, o);
    if (o.people !== false) { S.playExp = o.playExp; bodies(S); trims(S); }
    try { await fn(S, S.m); } catch (e) { console.error('act5:', e?.stack || e); }
    await S.finish();
    return { update: (dt, t) => S.update(dt, t), dispose: () => S.dispose() };
  });
}

export class Scene {
  constructor(c, o = {}) {
    this.c = c; this.R = c.R; this.g = c.game; this.k = c.kit; this.root = c.root; this.fx = c.fx; this.stage = c.stage;
    this.lv = c.R.q?.level ?? 2; this.real = !!c.R.geo; this.o = c.kit?.opts || {};
    this.r = rng(o.seed || c.game?.setId || 'act5');
    this.mats = new Map(); this.infos = new Map(); this.owned = []; this.ends = []; this.ticks = []; this.jobs = []; this.dec = []; this.watch = []; this.halos = [];
    this.t = 0; this.live = 0; this.nL = 0; this.uT = { value: 0 }; this.uLive = { value: 0 };
    this.motion = c.R.settings?.motion ?? 1; this.flashK = c.R.settings?.flash ?? 1; this.shakeK = c.R.settings?.shake ?? 1;
    this.m = this.modeller(); this.m.cell = o.cell || 0;
    if (c.stage) c.stage.act5 = this;
  }
  get lo() { return this.lv < 2; }
  get hi() { return this.lv >= 2; }
  get bare() { return this.lv === 0; }
  get view() { return this.stage?.cityView; }
  tier(...a) { return a[Math.min(this.lv, a.length - 1)]; }
  own(x) { this.owned.push(x); return x; }
  modeller() { const m = new Modeller(this.lv, n => this.info(n)); m.S = this; m.r = this.r; m.kit = this.kit || noKit; return m; }
  // Fetches the modelled pieces; helpers in arch.js and works.js use them from here on.
  async furnish(props = false) {
    const [k, p] = await Promise.all([kit(this, 'kit'), props ? kit(this, 'props') : noKit]);
    this.kit = this.m.kit = k; this.props = p; return k;
  }
  // One of the scanned props (tests/dark-city/act5/props.py). o: s, k, rx, rz, m, hero, mat. Returns whether it was drawn.
  found(p, x, y, z, yaw = 0, o = {}) {
    if (!this.props?.has(p)) return false;
    const a = this.props.slots(p)[0], name = o.mat || 'scan:' + a;
    if (!o.mat) this.mat(name, name, { grime: 0.6, proj: 'uv' });
    return this.props.put(o.m || this.m, p, x, y, z, yaw, { '*': [name, o.tint, o.k ?? 1] }, o);
  }

  // ---------------------------------------------------------------- materials
  // A library material under a name of our own.
  mat(name, id = name, o = {}) {
    if (this.mats.has(name)) return this.mats.get(name);
    let m;
    if (this.real) m = scans.material(this.R, id, o);
    else {
      id = scans.standIn(id);
      const p = { ...o }; if (id === 'matte') p.color ??= 0xffffff; if (id === 'window') { p.color = 0x101418; p.rough = 0.2; }
      m = this.own(this.R.material(id === 'window' ? 'enamel' : EXTRA[id] || id, p).clone()); m.vertexColors = true;
      if (o.side === 'double') m.side = THREE.DoubleSide; else if (typeof o.side === 'number') m.side = o.side;
    }
    this.mats.set(name, m); this.infos.set(name, { relief: (RELIEF.has(id) || scans.relief(id)) && o.clip !== false && o.pom !== false && this.lv >= 2, lib: this.real, tile: o.tile });
    return m;
  }
  // { name: 'id' | ['id', color | {...}, {...}] }
  palette(t) { for (const n in t) { const v = t[n]; if (typeof v === 'string') this.mat(n, v); else if (typeof v[1] === 'number') this.mat(n, v[0], { color: v[1], ...(v[2] || {}) }); else this.mat(n, v[0], v[1] || {}); } return this; }
  def(name, m, info = {}) { this.mats.set(name, m); this.infos.set(name, { lib: !!m.userData.lib, glow: !!m.userData.glow || m.transparent, ...info }); return m; }
  // A surface inside a lit room seen from the street: dry, and carrying some of the room's light in itself.
  indoor(name, id, color, k = 0.12, o = {}) {
    if (this.mats.has(name)) return this.mats.get(name);
    const { room = 0xfff0d8, ...rest } = o;
    const base = this.real ? scans.material(this.R, id, { color, wet: 0, grime: 0.4, ...rest }) : this.mat(name, id, { color, ...rest });
    const c = new THREE.Color(room).multiplyScalar(k), u = { uRoom: { value: c } };
    const m = this.ext(base, 'room', { u, fp: 'uniform vec3 uRoom;', emit: 'totalEmissiveRadiance += diffuseColor.rgb * uRoom;' });
    m.userData.room = u.uRoom.value; m.userData.room0 = c.clone();
    this.mats.set(name, m); this.infos.set(name, { relief: false, lib: this.real });
    return m;
  }
  get(name) {
    let m = this.mats.get(name); if (m) return m;
    if (name === 'glow') return this.def(name, this.glowMat(0xffffff, T.glowGain, { vc: true }));
    // shared surfaces that take their colour from the vertices
    if (TINTED[name]) return this.mat(name, TINTED[name][0], { color: 0xffffff, ...TINTED[name][1] });
    return this.mat(name);
  }
  info(name) { if (!this.infos.has(name)) this.get(name); return this.infos.get(name); }
  glowMat(c, k = 1, o = {}) {
    let m;
    if (this.real) m = this.R.glow(c, k, { map: o.map, additive: !!o.add, opacity: o.opacity, side: o.side, fog: o.fog, vertexColors: !!o.vc });
    else { m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), map: o.map || null, side: o.side ?? THREE.FrontSide, fog: o.fog ?? true }); if (o.add) Object.assign(m, { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }); else if (o.opacity !== undefined) Object.assign(m, { transparent: true, opacity: o.opacity, depthWrite: false }); }
    if (o.vc) m.vertexColors = true;
    if (o.cut) m.alphaTest = o.cut;
    if (o.alpha) Object.assign(m, { transparent: true, depthWrite: false });
    if (o.decal) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    m.userData.glow = true; m.userData.noShadow = true;
    const full = m.color.clone(); m.dim = v => { m.color.copy(full).multiplyScalar(Math.max(0.003, v)); return m; };
    return this.own(m);
  }
  // A named glow that can be dimmed on its own.
  lamp(name, c, k = 2, o = {}) { return this.def(name, this.glowMat(c, k, { vc: true, ...o })); }
  // Our own lit material around a texture.
  paint(map, o = {}) {
    const m = new THREE.MeshStandardMaterial({ map: map || null, color: o.color ?? 0xffffff, roughness: o.rough ?? 0.7, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, vertexColors: o.vc ?? true });
    if (o.lit !== undefined) { m.emissive.set(o.litColor ?? 0xffffff); m.emissiveMap = o.litMap || map; m.emissiveIntensity = o.lit; }
    if (o.normal) { m.normalMap = o.normal; m.normalScale.setScalar(o.bump ?? 1); }
    if (o.alpha) Object.assign(m, { transparent: true, depthWrite: false, opacity: o.opacity ?? 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    if (o.cut) m.alphaTest = o.cut;
    if (o.decal) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    m.userData.finish = { kind: o.kind || 'none', ...(o.finish || {}) };
    return this.own(m);
  }
  // Patches a lit shader. s: { u, vp, v, vn, fp, color, rough, metal, normal, emit, light, clip }
  ext(m, key, s, o = {}) {
    if (typeof m === 'string') m = this.get(m);
    const after = (src, inc, code) => (code ? src.replace(`#include <${inc}>`, `#include <${inc}>\n${code}\n`) : src);
    const u = { uA5: this.uT, uL5: this.uLive, ...(s.u || {}) };
    const fn = sh => {
      Object.assign(sh.uniforms, u);
      const head = 'uniform float uA5; uniform float uL5;\n';
      sh.vertexShader = after(after(after(sh.vertexShader, 'common', head + (s.vp || '')), 'beginnormal_vertex', s.vn), 'begin_vertex', s.v);
      let f = after(sh.fragmentShader, 'common', head + (s.fp || ''));
      f = after(f, 'color_fragment', s.color); f = after(f, 'roughnessmap_fragment', s.rough); f = after(f, 'metalnessmap_fragment', s.metal);
      f = after(f, 'normal_fragment_maps', s.normal); f = after(f, 'emissivemap_fragment', s.emit); f = after(f, 'lights_fragment_end', s.light);
      sh.fragmentShader = f;
    };
    if (!this.real) { const c = this.owned.includes(m) ? m : this.own(m.clone()); c.onBeforeCompile = fn; c.customProgramCacheKey = () => 'a5' + key; return c; }
    const out = this.R.extend(m, 'a5' + key, fn, { shadow: !!(s.v || s.clip), shadowClip: !!s.clip, inPlace: false, ...o });
    return this.owned.includes(out) ? out : this.own(out);
  }
  // An unlit shader of our own. u values are wrapped.
  shader(vs, fs, u = {}, o = {}) {
    const U = { uT: this.uT, uLive: this.uLive }; for (const k in u) U[k] = u[k] && u[k].value !== undefined && !u[k].isTexture ? u[k] : { value: u[k] };
    const m = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vs, fragmentShader: fs.replace(/}\s*$/, OUT + '}'), fog: false, ...o });
    return this.own(m);
  }

  // ---------------------------------------------------------------- textures
  async load(file, o = {}) {
    if (this.bare && !o.always) return null;
    try {
      const t = await assets.texture(file.includes('/') ? file : `act5/${file}.webp`, { srgb: !o.linear, repeat: !!o.repeat, max: Math.min(o.max || 4096, this.tier(256, 1024, 2048, 4096)) });
      this.ends.push(() => assets.release(t)); return t;
    } catch (e) { console.warn('act5 asset', file, e?.message); return null; }
  }
  canvas(w, h, draw, o = {}) {
    const cap = o.cap || this.tier(128, 512, 1024, 2048), k = Math.min(1, cap / Math.max(w, h));
    const c = document.createElement('canvas'); c.width = Math.max(4, Math.round(w * k)); c.height = Math.max(4, Math.round(h * k));
    const x = c.getContext('2d'); x.scale(c.width / w, c.height / h);
    draw(x, w, h, rng(o.seed || `${w}x${h}:${this.owned.length}`));
    return c;
  }
  toTex(c, o = {}) {
    const t = this.own(new THREE.CanvasTexture(c));
    if (!o.linear) t.colorSpace = THREE.SRGBColorSpace;
    if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = this.tier(1, 2, 4, 8); return t;
  }
  tex(w, h, draw, o) { return this.toTex(this.canvas(w, h, draw, o), o); }
  // An atlas packed in rows. cells: { name: [w, h, draw(x, w, h, r)] }. Returns { tex, uv(name) }.
  atlas(cells, o = {}) {
    const W = o.w || 2048, pad = 6; let x = pad, y = pad, row = 0; const at = {};
    const list = Object.entries(cells).sort((a, b) => b[1][1] - a[1][1]);
    for (const [n, [w, h]] of list) { if (x + w + pad > W) { x = pad; y += row + pad; row = 0; } at[n] = [x, y, w, h]; x += w + pad; row = Math.max(row, h); }
    const H = Math.ceil((y + row + pad) / 64) * 64;
    const draw = which => (c, _w, _h, r) => {
      if (o.bg) { c.fillStyle = which ? '#000' : o.bg; c.fillRect(0, 0, W, H); }
      for (const [n, cell] of list) { const [cx, cy, w, h] = at[n]; c.save(); c.translate(cx, cy); c.beginPath(); c.rect(0, 0, w, h); c.clip(); const f = which ? cell[3] : cell[2]; f?.(c, w, h, rng(n)); c.restore(); }
    };
    const tex = this.tex(W, H, draw(0), { cap: o.cap });
    const lit = o.lit ? this.tex(W, H, draw(1), { cap: o.cap }) : null;
    const e = 1.5;
    return { tex, lit, uv: n => { const [cx, cy, w, h] = at[n] || [0, 0, 4, 4]; return [(cx + e) / W, 1 - (cy + h - e) / H, (cx + w - e) / W, 1 - (cy + e) / H]; }, aspect: n => at[n][2] / at[n][3] };
  }
  // A sheet of pictures made ahead of time (tests/dark-city/act5/art.py), or null where it cannot be had.
  // Returns { tex, mat, uv(name), has(name), cell(name), as(mat, o) } where `as` makes another finish of the same sheet.
  async art(name, o = {}) {
    const cells = ART[name]; if (!cells || this.bare) return null;
    const tex = await this.load(name, { max: o.max }); if (!tex) return null;
    const wrap = (id, q) => {
      if (id) this.def(id, this.printed(tex, q), { ...(q.deep && this.real ? { lib: true, deep: true, noShadow: true } : {}), ...(q.info || {}) });
      const at = {};
      for (const n in cells) at[n] = q.deep ? [...cells[n], typeof q.deep === 'function' ? q.deep(n) : q.deep] : cells[n];
      return { tex, mat: id, uv: n => at[n], has: n => !!at[n], cell: n => [id, at[n]], as: wrap };
    };
    return wrap(o.mat === false ? null : o.mat || 'art:' + name, o);
  }
  // A painted surface whose vertex colour scales what it gives off as well as what it reflects.
  printed(tex, o = {}) {
    const m = this.paint(tex, o);
    if (o.lit === undefined || !this.real) return m;
    if (o.deep) return this.ext(m, 'deep', DEEP);
    return this.ext(m, 'dim', { emit: DIM });
  }
  // Tileable noise in four channels.
  noise() {
    if (this._noise) return this._noise;
    const N = 128, d = new Uint8Array(N * N * 4), r = rng(77);
    for (let ch = 0; ch < 4; ch++) {
      const acc = new Float32Array(N * N); let amp = 0.5, tot = 0;
      for (let f = [4, 8, 16, 4][ch], o = 0; o < (ch === 3 ? 5 : 4) && f <= 64; o++, f *= 2) {
        const g = Float32Array.from({ length: f * f }, () => r());
        for (let j = 0; j < N; j++) { const y = j / N * f, y0 = y | 0, ty = smooth(y - y0), y1 = (y0 + 1) % f;
          for (let i = 0; i < N; i++) { const x = i / N * f, x0 = x | 0, tx = smooth(x - x0), x1 = (x0 + 1) % f;
            acc[j * N + i] += amp * lerp(lerp(g[y0 * f + x0], g[y0 * f + x1], tx), lerp(g[y1 * f + x0], g[y1 * f + x1], tx), ty); } }
        tot += amp; amp *= 0.5;
      }
      for (let i = 0; i < N * N; i++) d[i * 4 + ch] = clamp(((acc[i] / tot - 0.5) * 2.1 + 0.5) * 255, 0, 255);
    }
    const t = this.own(new THREE.DataTexture(d, N, N)); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
    return (this._noise = t);
  }
  soft() { return this._soft ||= this.tex(64, 64, (c, W) => { const g = c.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.3, 'rgba(255,255,255,.5)'); g.addColorStop(0.65, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, W, W); }, { linear: true }); }

  // ---------------------------------------------------------------- geometry
  meshes(m, parent, o = {}) {
    const sh = (this.R.q?.shadows || 0) > 0;
    for (const [name, g] of m.geometries(n => !!this.info(n).lib)) {
      const mat = this.get(name), inf = this.info(name), me = new THREE.Mesh(g, mat);
      me.castShadow = sh && (o.shadow ?? true) && !inf.glow && !inf.noShadow; me.receiveShadow = sh && !mat.userData.glow;
      me.name = 'a5:' + name; me.userData.own = true;
      if (inf.order || mat.transparent) me.renderOrder = inf.order || 2;
      if (inf.noBake || o.noBake) me.userData.noBake = true;
      if (inf.bake) me.userData.bake = true;
      if (o.still) { me.updateMatrix(); me.matrixAutoUpdate = false; }
      parent.add(me);
    }
    return parent;
  }
  // A separate movable piece.
  part(fn, o = {}) {
    const g = new THREE.Group(), m = this.modeller();
    fn(m, g); this.meshes(m, g, o);
    if (o.at) g.position.set(o.at[0], o.at[1], o.at[2]);
    g.rotation.order = 'YXZ'; if (o.yaw) g.rotation.y = o.yaw;
    if (!o.static) g.userData.dynamic = true;
    (o.parent || this.root).add(g); return g;
  }
  group(at = [0, 0, 0], parent, yaw = 0) { const g = new THREE.Group(); g.position.set(at[0], at[1], at[2]); g.rotation.order = 'YXZ'; g.rotation.y = yaw; g.userData.dynamic = true; (parent || this.root).add(g); return g; }
  mesh(geo, mat, at, parent) { const m = new THREE.Mesh(geo, typeof mat === 'string' ? this.get(mat) : mat); m.userData.own = true; if (at) m.position.set(at[0], at[1], at[2]); (parent || this.root).add(m); return m; }
  // Instanced copies. Returns { meshes, put(i, x, y, z, rx, ry, rz, sx, sy, sz), tint(i, c), done() }.
  many(fn, n, o = {}) {
    const m = this.modeller(); fn(m); const list = [], O = new THREE.Object3D(), C = new THREE.Color();
    for (const [name, g] of m.geometries(nm => !!this.info(nm).lib)) {
      const im = new THREE.InstancedMesh(g, this.get(name), n); im.userData.own = true; im.userData.dynamic = true; im.frustumCulled = false;
      im.castShadow = !!o.shadow && this.R.q.shadows > 0 && !this.info(name).glow; im.receiveShadow = this.R.q.shadows > 0;
      (o.parent || this.root).add(im); list.push(im); this.ends.push(() => im.dispose());
    }
    O.rotation.order = 'YXZ';
    return { meshes: list, n,
      put(i, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) { O.position.set(x, y, z); O.rotation.set(rx, ry, rz); O.scale.set(sx, sy, sz); O.updateMatrix(); for (const im of list) im.setMatrixAt(i, O.matrix); },
      mat(i, M) { for (const im of list) im.setMatrixAt(i, M); },
      tint(i, c) { if (typeof c === 'number' && c <= 8 && !Number.isInteger(c)) C.setScalar(c); else if (Array.isArray(c)) C.setRGB(c[0], c[1], c[2]); else C.set(c); for (const im of list) im.setColorAt(i, C); },
      show(v) { for (const im of list) im.visible = v; },
      done() { for (const im of list) { im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true; } } };
  }
  thing(name) { return this.g.things[name]; }
  node(name) { return this.stage.things.get(name)?.inner || this.root; }
  into(name, fn, o = {}) { return this.part(fn, { ...o, parent: this.node(name) }); }
  bind(name, fn) { const th = this.g.things[name]; if (!th) return; this.watch.push({ th, fn, v: th.v }); fn(th.v, th, true); }
  val(name) { return this.g.things[name]?.v || 0; }

  // ---------------------------------------------------------------- light
  light(x, y, z, o = {}) {
    if (o.min && this.lv < o.min) return NIL;
    if (!this.real && this.nL++ > 6) return NIL;
    const { min, ...p } = o;
    const spec = { type: p.target || p.gobo || p.dir ? 'spot' : 'point', pos: [x, y, z], color: 0xffc890, intensity: 12, range: 10, parent: this.root, ...p };
    if (!this.real && spec.through) { spec.pos = spec.through; spec.intensity *= 0.1; }
    const h = this.R.light(spec); if (!h) return NIL;
    h.i = spec.intensity; h.k = k => { const v = h.i * k; if (Math.abs(v - h.obj.intensity) > 1e-4) h.set({ intensity: v }); };
    this.ends.push(() => h.remove?.()); return h;
  }
  // Light thrown through an opening at p, travelling along dir.
  through(p, dir, o = {}) {
    const l = Math.hypot(...dir), d = dir.map(v => v / l), { back = 5, beam, len = 6, ...rest } = o;
    const h = this.light(p[0] - d[0] * back, p[1] - d[1] * back, p[2] - d[2] * back, { target: [p[0] + d[0] * 5, p[1] + d[1] * 5, p[2] + d[2] * 5], through: p, size: [1.2, 1.6], gobo: 'window', intensity: 220, range: back + 12, shadow: true, ...rest });
    if (beam) this.shaft(p, { dir: d, length: len, size: rest.size || [1.2, 1.6], shape: rest.gobo || 'window', color: rest.color ?? 0xffc890, intensity: beam, count: rest.slats });
    return h;
  }
  shaft(pos, o = {}) {
    if (this.bare || (o.min && this.lv < o.min)) return NIL;
    const h = this.R.shaft?.({ pos, length: 6, radius: 1, color: 0xbfd0ff, intensity: 0.5, parent: this.root, ...o }); if (!h) return NIL;
    h.i = o.intensity ?? 0.5; h.k = k => h.set({ intensity: h.i * k }); this.ends.push(() => h.remove?.()); return h;
  }
  // Soft camera-facing glows, all in one draw.
  halo(x, y, z, size, color, k = 0.3) { if (!this.bare && T.on.halos) this.halos.push([x, y, z, size, color, k]); }
  glows(list, o = {}) {
    const n = list.length, P = new Float32Array(n * 12), C = new Float32Array(n * 16), Q = new Float32Array(n * 8), I = [];
    const put = (i, x, y, z, s, c, k) => { const [r, g, b] = rgb(c); for (let j = 0; j < 4; j++) { const v = i * 4 + j; P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z; C[v * 4] = r * k; C[v * 4 + 1] = g * k; C[v * 4 + 2] = b * k; C[v * 4 + 3] = s; } };
    list.forEach((h, i) => { put(i, ...h); Q.set([-1, -1, 1, -1, 1, 1, -1, 1], i * 8); I.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('aC', new THREE.BufferAttribute(C, 4)); g.setAttribute('aQ', new THREE.BufferAttribute(Q, 2)); g.setIndex(I);
    const m = this.shader(`attribute vec4 aC; attribute vec2 aQ; uniform float uFog, uPull; varying vec2 vQ; varying vec3 vC;
      void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = length(mv.xyz); mv.xyz -= mv.xyz / max(d, 0.01) * min(aC.w * uPull, d * 0.5); mv.xy += aQ * aC.w; vQ = aQ;
      vC = aC.rgb * exp(-d * uFog) * smoothstep(0.4, 2.5, d); gl_Position = projectionMatrix * mv; }`,
    `uniform float uK; varying vec2 vQ; varying vec3 vC; void main(){ float r = length(vQ); float a = max(1.0 - r, 0.0); gl_FragColor = vec4(vC * (a * a * a * 0.8 + exp(-r * 8.0) * 0.8 * a) * uK, 1.0); }`,
    { uK: o.k ?? 1, uFog: o.fog ?? 0.012, uPull: o.pull ?? 0.4 }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const me = this.mesh(g, m, null, o.parent); me.frustumCulled = false; me.renderOrder = 6; me.userData.noBake = true;
    return { mesh: me, k: m.uniforms.uK, put, done() { g.attributes.position.needsUpdate = true; g.attributes.aC.needsUpdate = true; } };
  }
  // A pool of added light laid on a surface, merged with all others.
  spill(x, y, z, w, h, color, k = 0.2, o = {}) {
    if (this.bare) return;
    if (!this.mats.has('spill')) this.def('spill', this.glowMat(0xffffff, 1, { map: this.soft(), add: true, vc: true, decal: true, side: THREE.DoubleSide }), { order: 3, noBake: true });
    const m = o.m || this.m, prev = m.cur?.name, col = m.col;
    m.glow(color, k, 'spill');
    if (o.up) m.at(x, y, z, o.yaw || 0, () => m.card(0, 0, 0, w, h)); else m.at(x, y, z, o.yaw || 0, () => m.flat(0, 0, 0, w, h, { uv: [0, 0, 1, 1] }));
    if (prev) { m.use(prev); m.col = col; }
  }

  // ---------------------------------------------------------------- dressing
  decal(kind, x, y, z, size = 1, o = {}) { if (!this.bare) this.dec.push({ kind, pos: [x, y, z], normal: o.n || [0, 1, 0], size, rot: o.rot ?? (o.n ? 0 : this.r() * 6.28), seed: this.dec.length + 1, ...o }); }
  emit(kind, x, y, z, o = {}) {
    if (o.min && this.lv < o.min) return NIL;
    let h; try { h = this.fx.emit(kind, { pos: [x, y, z], ...o }); } catch (e) { console.warn('act5 emit', e?.message); }
    if (!h) return NIL; this.ends.push(() => h.stop()); return h;
  }
  burst(name, pos, o = {}) { if (this.t > 0.2) try { this.fx.burst(name, { pos, ...o }); } catch { /* optional */ } }
  sfx(id, pos, vol = 1) { if (this.t > 0.2) this.stage.audio?.sfx?.(id, { pos, vol }); }
  water(kind, x, y, z, w, d, o = {}) { const h = this.fx.water({ kind, pos: [x, y, z], size: [w, d], parent: this.root, ...o }); if (h) this.ends.push(() => h.remove()); return h; }
  wait(p) { this.jobs.push(Promise.resolve(p).catch(e => console.warn('act5', e?.stack || e))); return p; }
  place(m, x, y, z, yaw, o) {
    m.position.set(x, y, z); m.rotation.order = 'YXZ'; m.rotation.set(o.rx || 0, yaw, o.rz || 0);
    if (o.s) { if (Array.isArray(o.s)) m.scale.set(...o.s); else m.scale.setScalar(o.s); }
    (o.parent || this.root).add(m);
    if (m.userData.dispose) this.ends.push(() => m.userData.dispose());
    if (o.state) m.userData.set?.(o.state);
    o.then?.(m); return m;
  }
  prop(id, x, y, z, yaw = 0, o = {}) {
    if (o.min && this.lv < o.min) return Promise.resolve(null);
    if (!PROPS[id] && !(this.c.props.has?.(id))) return Promise.resolve(null);
    const { parent, s, rx, rz, then, state, lit, min, ...p } = o;
    return this.wait(Promise.resolve(this.c.props.get(id, { seed: Math.floor(this.r() * 1000), ...p })).then(m => { if (!m) return null; this.place(m, x, y, z, yaw, o); if (lit) m.userData.illuminate?.(lit === true ? {} : lit); return m; }));
  }
  held(id, x, y, z, yaw = 0, o = {}) { return this.wait(Promise.resolve(this.c.props.held(id, { frame: o.frame || 'rest', variant: o.variant })).then(m => m && this.place(m, x, y, z, yaw, o))); }
  // Street furniture and vehicles of the city.
  street(kind, x, y, z, yaw = 0, o = {}) {
    if (o.min && this.lv < o.min) return Promise.resolve(null);
    const { parent, s, rx, rz, then, state, min, ...p } = o;
    return this.wait(Promise.resolve(this.c.streetProp(kind, { light: false, seed: Math.floor(this.r() * 1000), ...p })).then(m => m && this.place(m, x, y, z, yaw, o)));
  }
  car(kind, x, y, z, yaw = 0, o = {}) {
    if (o.min && this.lv < o.min) return Promise.resolve(null);
    const { parent, s, rx, rz, then, state, min, ...p } = o;
    return this.wait(Promise.resolve(this.c.vehicle(kind, { seed: Math.floor(this.r() * 1000), lights: 0, ...p })).then(m => m && this.place(m, x, y, z, yaw, o)));
  }
  clutter(theme, area, o = {}) {
    if (this.bare || !this.c.props.clutter) return;
    this.wait(Promise.resolve(this.c.props.clutter(theme, area, { seed: 11, avoid: this.g.world.solids, floor: o.y || 0, ...o, density: (o.density || 1) * (this.lo ? 0.5 : 1) })).then(m => {
      if (!m) return; if (!o.ground) m.position.y = o.y || 0; this.root.add(m); if (m.userData.dispose) this.ends.push(() => m.userData.dispose());
    }));
  }

  // ---------------------------------------------------------------- life
  on(fn) { this.ticks.push(fn); return fn; }
  end(fn) { this.ends.push(fn); }
  cross(name, at, fn, down = false) { const th = this.g.things[name]; if (!th) return; let was = th.v; this.on(() => { const v = th.v; if (down ? was > at && v <= at : was < at && v >= at) fn(th); was = v; }); }
  // Side light for whoever a staged shot favours. See light.js.
  faceLight(o = {}) { faceLight(this, o); }

  async finish() {
    this.meshes(this.m, this.root, { still: true });
    if (this.halos.length) this.haloSet = this.glows(this.halos, this.haloOpts);
    if (this.dec.length) {
      const plain = this.dec.filter(d => d.color === undefined && !d.emit && !d.parent && d.opacity === undefined), rest = this.dec.filter(d => !plain.includes(d));
      if (plain.length && this.R.decals) this.R.decals(this.lo ? plain.filter((_, i) => i % 2 === 0) : plain, { parent: this.root });
      for (const d of rest) this.R.decal?.(d.kind, d.pos, d.normal, d.size, { parent: this.root, ...d });
    }
    while (this.jobs.length) await Promise.all(this.jobs.splice(0));
    for (const f of this.ticks) f(0, 0);
  }
  update(dt, t) {
    this.t += dt; if (!this.g.frozen) this.live += dt;
    this.uT.value = this.t; this.uLive.value = this.live;
    for (const w of this.watch) if (w.th.v !== w.v) { w.v = w.th.v; w.fn(w.v, w.th, false); }
    for (const f of this.ticks) f(dt, this.t);
  }
  dispose() {
    for (const f of this.ends) try { f(); } catch (e) { console.warn(e); }
    for (const o of this.owned) o.dispose?.();
    this.owned.length = 0; this.ticks.length = 0;
    if (this.stage?.act5 === this) this.stage.act5 = null;
  }
}

// ---------------------------------------------------------------- easing
export const seg = (v, a, b) => smooth((v - a) / (b - a));
export const lin = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
export const outBack = t => { const c = 1.5; t = clamp(t, 0, 1); return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
export const outCubic = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
export const inOut = t => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
// Heavy machinery moving in n steps.
export const ratchet = (t, n = 4) => { const x = clamp(t, 0, 1) * n, i = Math.min(n - 1, Math.floor(x)); return (i + smooth((x - i) * 1.5)) / n; };
export const stag = (v, i, n, spread = 0.6) => clamp((v - (n > 1 ? i / (n - 1) : 0) * spread) / (1 - spread), 0, 1);
