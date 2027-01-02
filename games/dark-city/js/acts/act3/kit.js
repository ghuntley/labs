// Shared scaffolding for dressing the sets of act 3.
import * as THREE from '../../vendor/three.js';
import * as assets from '../../core/assets.js';
import { rng, clamp, smooth, damp } from '../../core/util.js';
import { solid } from '../../core/world.js';
import { imageFor } from '../../view/art.js';
import { Geo, palette, lin, hex } from './geo.js';
import { T, comfort } from './tuning.js';
import { live, headOf } from './shots.js';

export const N = Math.PI, S = 0, E = Math.PI / 2, W = -Math.PI / 2;
export const glow = (c, k = 2) => `glow${hex(c)}*${k}`;
export const col = (f, c, k) => `${f}${hex(c)}${k !== undefined ? '*' + k : ''}`;
// Progress of one part of a transformation: part i of n starts later than the one before.
export const stag = (v, i, n, spread = T.staggerFrac) => smooth((v - (n > 1 ? i / (n - 1) : 0) * spread) / (1 - spread));
export const seg = (v, a, b) => smooth((v - a) / (b - a));
export const tremor = (t, seed = 0, k = 1) => (T.on.tremor ? (Math.sin(t * T.tremorHz * 6.283 + seed) * 0.6 + Math.sin(t * T.tremorHz * 3.7 + seed * 2.3) * 0.4) * T.tremorM * k : 0);
// A gentle, irregular dip for failing lamps, never faster than T.flickerMaxHz.
export const flicker = (t, seed = 0, depth = T.flickerDepth) => {
  if (!T.on.flicker) return 1;
  const f = t * T.flickerMaxHz + seed * 7.1, n = Math.sin(f * 3.1) * Math.sin(f * 1.3 + seed) * Math.sin(f * 0.37 + seed * 3);
  return 1 - depth * (live.flash) * clamp(n * 2.2 - 0.3, 0, 1);
};

// ---------------------------------------------------------------- on the simulation side
// Clears drawn entries of the base set. Collision stays.
export const wipe = (k, keep = () => false) => k.strip(o => !keep(o));
export const wipeThing = (k, name, keep = () => false) => { const th = k.things[name]; if (th) k.strip(o => !keep(o), th.ops); return th; };
// Removes colliders of the base set.
export const unsolid = (k, pred) => { k.world.solids = k.world.solids.filter(s => !pred(s)); k.world.nav = null; };
export const block = (k, x, y, z, w, h, d, o = {}) => k.world.add(solid(x, y, z, w, h, d, o));

// Takes a building out of the city's drawing. It keeps its collision and still answers to its id.
export function undrawn(k, id) {
  const c = k.world.city, b = c.get(id);
  c.list.splice(c.list.indexOf(b), 1);
  const own = { ...c, list: [b], byId: new Map([[id, b]]) };
  Object.setPrototypeOf(own, Object.getPrototypeOf(c));
  const w = k.world, floor = w.floor.bind(w), collide = w.collide.bind(w), ray = w.ray.bind(w);
  const up = c.update.bind(c);
  c.update = dt => { up(dt); own.update(dt); };
  w.floor = (x, z, y = 1e6, step = 0.45) => { const f = floor(x, z, y, step), u = w.under, g = own.floorAt(x, z, y, step); if (g.on && g.y > f) { w.under = g.on; return g.y; } w.under = u; return f; };
  w.collide = (p, r = 0.3, h = 1.7, step = 0.45) => { const a = collide(p, r, h, step); return !!own.collide(p, r, h, step) || a; };
  w.ray = (o, d, max = 100, mode = 'cam') => { const t = ray(o, d, max, mode), h = own.ray(o, d, t); return h && h.t > 0 ? h.t : t; };
  return b;
}

// Declares the drawing of a set. fn(D) builds everything once the renderer is there.
export function dressWith(k, fn, o = {}) {
  k.draw(async ctx => {
    const D = new Dressing(ctx, o);
    await D.prepare(o);
    try { await fn(D); } catch (e) { console.error('act3:', e?.stack || e); }
    await D.finish();
    return D.hook();
  });
}

// ---------------------------------------------------------------- painted atlas
const FONTS = { deco: 'Deco, Georgia, serif', sans: 'Geo, "Century Gothic", sans-serif', type: 'Type, "Courier New", monospace', serif: 'Georgia, "Times New Roman", serif', bold: '"Arial Narrow", "Helvetica Neue", Arial, sans-serif', hand: '"Segoe Print", "Bradley Hand", cursive' };
export const font = (f, px, w) => `${w ?? (f === 'sans' ? 600 : f === 'deco' || f === 'type' ? 400 : 'bold')} ${px}px ${FONTS[f] || f}`;

let grain;
function grainCanvas() {
  if (grain) return grain;
  grain = document.createElement('canvas'); grain.width = grain.height = 256;
  const x = grain.getContext('2d'), r = rng(5);
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${r() < 0.7 ? '20,14,6' : '230,220,190'},${r() * 0.12})`; x.beginPath(); x.arc(r() * 256, r() * 256, r() * 3 + 0.5, 0, 7); x.fill(); }
  for (let i = 0; i < 26; i++) { const px = r() * 256, py = r() * 256, rr = 10 + r() * 50, g = x.createRadialGradient(px, py, 0, px, py, rr); g.addColorStop(0, `rgba(40,28,10,${0.1 + r() * 0.15})`); g.addColorStop(1, 'rgba(40,28,10,0)'); x.fillStyle = g; x.fillRect(px - rr, py - rr, rr * 2, rr * 2); }
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(20,14,6,${r() * 0.08})`; x.fillRect(r() * 256, r() * 100, 1 + r() * 4, 60 + r() * 160); }
  return grain;
}
// Ages a painted rectangle.
export function age(x, w, h, k = 1) {
  x.save(); x.globalAlpha = Math.min(1, k); x.fillStyle = x.createPattern(grainCanvas(), 'repeat'); x.fillRect(0, 0, w, h);
  const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, 'rgba(30,20,8,0)'); g.addColorStop(1, `rgba(30,20,8,${0.35 * k})`); x.fillStyle = g; x.fillRect(0, 0, w, h);
  x.restore();
}
// Fits lines of text into a box.
export function text(x, str, cx, cy, w, h, o = {}) {
  const L = String(str).split('\n'), f = o.font || 'sans', sq = o.squeeze || 1, gap = o.lead || 1.1;
  let px = o.px || h / (L.length * gap);
  x.font = font(f, px, o.weight);
  const sp = o.track || 0;
  const wid = l => x.measureText(l).width + sp * px * (l.length - 1);
  const m = Math.max(...L.map(wid)) * sq;
  if (m > w) { px *= w / m; x.font = font(f, px, o.weight); }
  x.save(); x.textBaseline = 'middle'; x.textAlign = 'center'; x.fillStyle = o.fg || '#e8dcc0';
  L.forEach((l, i) => {
    const y = cy + (i - (L.length - 1) / 2) * px * gap + px * (o.dy ?? (f === 'sans' ? 0.08 : 0.04));
    const lw = wid(l) * sq, ox = o.align === 'left' ? cx - w / 2 + lw / 2 : o.align === 'right' ? cx + w / 2 - lw / 2 : cx;
    x.save(); x.translate(ox, y); x.scale(sq, 1);
    const each = fn => { if (!sp) return fn(l, 0); let at = -wid(l) / 2; for (const ch of l) { const cw = x.measureText(ch).width; fn(ch, at + cw / 2); at += cw + sp * px; } };
    if (o.shadow) { x.save(); x.fillStyle = o.shadow; x.translate(px * 0.05, px * 0.06); each((s, a) => x.fillText(s, a, 0)); x.restore(); }
    if (o.stroke) { x.strokeStyle = o.stroke; x.lineWidth = px * (o.sw || 0.08); x.lineJoin = 'round'; each((s, a) => x.strokeText(s, a, 0)); }
    if (o.blur) { x.shadowColor = o.glowCol || o.fg; x.shadowBlur = px * o.blur; }
    each((s, a) => x.fillText(s, a, 0));
    x.restore();
  });
  x.restore();
  return px;
}
// A plain sign painter: sign('EXIT', { fg, bg, font, border, age })
export const sign = (str, o = {}) => (x, w, h) => {
  if (o.bg !== null) { x.fillStyle = o.bg || '#1b1a16'; x.fillRect(0, 0, w, h); }
  const u = Math.min(w, h);
  if (o.border) { x.strokeStyle = o.border; x.lineWidth = u * (o.bw || 0.04); const i = u * 0.08; x.strokeRect(i, i, w - 2 * i, h - 2 * i); if (o.double) { x.lineWidth = u * 0.015; x.strokeRect(i * 1.7, i * 1.7, w - 3.4 * i, h - 3.4 * i); } }
  const pad = o.pad ?? 0.14;
  text(x, str, w / 2, h / 2, w - 2 * u * pad, h - 2 * u * pad, o);
  if (o.bg !== null && o.age !== 0) age(x, w, h, o.age ?? 0.8);
};

class Atlas {
  constructor(D, size) { this.D = D; this.size = size; this.items = []; this.keys = new Map(); this.geos = []; }
  add(key, w, h, paint) {
    let it = this.keys.get(key);
    if (!it) { it = { key, w, h, paint, uv: [0, 0, 1, 1] }; this.items.push(it); this.keys.set(key, it); }
    return it;
  }
  pack() {
    const S = this.size, pad = 4, list = [...this.items].sort((a, b) => b.h - a.h);
    let k = Math.min(1, Math.sqrt(S * S * 0.8 / Math.max(1, list.reduce((s, i) => s + i.w * i.h, 0))));
    for (let tries = 0; tries < 20; tries++, k *= 0.9) {
      let x = pad, y = pad, row = 0, ok = true;
      for (const it of list) {
        const w = Math.max(4, Math.min(S - 2 * pad, Math.round(it.w * k))), h = Math.max(4, Math.round(it.h * k));
        if (x + w + pad > S) { x = pad; y += row + pad; row = 0; }
        if (y + h + pad > S) { ok = false; break; }
        Object.assign(it, { X: x, Y: y, W: w, H: h }); x += w + pad; row = Math.max(row, h);
      }
      if (ok) { this.used = Math.min(S, 2 ** Math.ceil(Math.log2(Math.max(64, y + row + pad)))); break; }
    }
    const c = this.canvas = document.createElement('canvas'); c.width = S; c.height = this.used || S;
    const x = c.getContext('2d');
    for (const it of list) {
      x.save(); x.translate(it.X, it.Y); x.beginPath(); x.rect(0, 0, it.W, it.H); x.clip();
      try { it.paint(x, it.W, it.H, rng(it.key)); } catch (e) { console.error('act3 paint', it.key, e); }
      x.restore();
      // bleed the border so that mips stay clean
      x.drawImage(c, it.X, it.Y, it.W, 1, it.X, it.Y - 2, it.W, 2); x.drawImage(c, it.X, it.Y + it.H - 1, it.W, 1, it.X, it.Y + it.H, it.W, 2);
      x.drawImage(c, it.X, it.Y - 2, 1, it.H + 4, it.X - 2, it.Y - 2, 2, it.H + 4); x.drawImage(c, it.X + it.W - 1, it.Y - 2, 1, it.H + 4, it.X + it.W, it.Y - 2, 2, it.H + 4);
      it.uv = [(it.X + 0.5) / S, 1 - (it.Y + it.H - 0.5) / c.height, (it.X + it.W - 0.5) / S, 1 - (it.Y + 0.5) / c.height];
    }
    for (const [g, spans] of this.geos) {
      const U = g.attributes.uv;
      for (const [a, b, it] of spans) for (let i = a; i < b; i++) U.setXY(i, it.uv[0] + (it.uv[2] - it.uv[0]) * U.getX(i), it.uv[1] + (it.uv[3] - it.uv[1]) * U.getY(i));
      U.needsUpdate = true;
    }
    const t = this.tex = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    return t;
  }
}

// ---------------------------------------------------------------- the drawing side
const decoded = new Map();
export function image(path) {
  if (!decoded.has(path)) decoded.set(path, assets.bytes(path).then(async b => {
    const i = new Image(), u = URL.createObjectURL(new Blob([b], { type: path.endsWith('.png') ? 'image/png' : /\.jpe?g$/.test(path) ? 'image/jpeg' : 'image/webp' }));
    i.src = u; try { await i.decode(); } finally { URL.revokeObjectURL(u); } return i;
  }).catch(e => { console.warn('act3:', e.message); return null; }));
  return decoded.get(path);
}
let fontsReady;
const fonts = () => (fontsReady ||= Promise.race([Promise.all(['20px Deco', '600 20px Geo', '20px Type'].map(f => document.fonts?.load(f).catch(() => {}))), new Promise(r => setTimeout(r, 3000))]));

class Dressing {
  constructor(ctx, o) {
    Object.assign(this, { ctx, R: ctx.R, root: ctx.root, game: ctx.game, kit: ctx.kit, fx: ctx.fx, stage: ctx.stage, city: ctx.city, THREE });
    this.lv = ctx.R.q.level; this.hi = this.lv >= 2; this.lo = this.lv <= 1; this.min = this.lv === 0;
    this.P = palette(ctx.R); this.P.reset(); this.real = this.P.real;
    this.r = rng(ctx.game.setId || 'act3');
    this.ticks = []; this.ends = []; this.jobs = []; this.parts = []; this.decals = []; this.t = 0; this.tris = 0;
    Object.assign(live, comfort(ctx.R));
    const hv = new THREE.Vector3();
    live.guess = false;
    live.head = a => { // where the drawn head really is
      const f = this.stage.figs.get(a.id)?.fig; if (!f?.bone || !f.root.visible || !a.show) return null;
      const p = f.root.position; if (Math.abs(p.x - a.p[0]) + Math.abs(p.z - a.p[2]) > 0.5) return null;
      f.bone('head', hv); return hv.y > -100 && Math.abs(hv.y - a.p[1]) < 3 ? [hv.x, hv.y, hv.z] : null;
    };
    this.ends.push(() => { live.head = null; });
    this.atlas = new Atlas(this, (o.atlas ? [512, 1024, 2048, 2048, 2048] : [512, 1024, 1024, 2048, 2048])[this.lv]);
    const am = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0, alphaTest: 0.5, side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 1 });
    am.name = 'act3art'; am.userData.finish = { kind: 'none' };
    this.artMat = this.ext(am, 'act3art', {
      vpars: 'attribute float lit; varying float vLit;', vmain: 'vLit = lit;',
      fpars: 'varying float vLit;',
      emit: 'totalEmissiveRadiance = diffuseColor.rgb * vLit; diffuseColor.rgb *= 1.0 - min(vLit, 1.0) * 0.6;',
    }, { shadow: false });
    this.P.own('art', this.artMat, { art: true, plain: true, noShadow: true });
    this.g = this.geo();
    this.imgs = {};
  }
  async prepare(o) {
    const want = (o.images || []).map(p => (p.includes('/') ? p : `act3/${p}`));
    const shared = (o.shared || []).map(s => { const [kind, seed] = [].concat(s); const f = imageFor(kind, seed || 1); return f ? [kind + (seed ? seed : ''), f] : null; }).filter(Boolean);
    await Promise.all([fonts(),
      ...want.map(p => image(p).then(i => { this.imgs[p.replace(/^act3\//, '').replace(/\.\w+$/, '')] = i; })),
      ...(this.min ? [] : shared.map(([n, f]) => image(f.src).then(i => { this.imgs[n] = i; if (i) i.over = f.over; }))),
      o.props && this.ctx.props.preload?.(o.props), o.mats && this.R.preload?.(o.mats), o.load?.(this)]);
  }

  // ---- geometry
  geo(seed) { const g = new Geo(this.R, { seed: seed ?? Math.floor(this.r() * 1e6) }); g.D = this; g.subs = this.subs || null; g.spans = []; g.lits = []; return g; }
  // Builds a Geo into a group under parent.
  out(g, parent = this.root, o = {}) {
    const grp = o.into || new THREE.Group();
    const ab = [...g.bufs.values()].find(b => b.f.art);
    this.tris += g.tris;
    const before = grp.children.length;
    g.build(grp, o);
    if (ab && ab.i.length) {
      const me = grp.children.slice(before).find(m => m.material === this.artMat);
      me.geometry.setAttribute('lit', new THREE.Float32BufferAttribute(g.lits, 1));
      this.atlas.geos.push([me.geometry, g.spans]); g.spans = []; g.lits = [];
    }
    if (o.at) grp.position.set(...o.at);
    if (o.yaw) grp.rotation.y = o.yaw;
    if (o.name) grp.name = o.name;
    if (!o.into) parent.add(grp);
    return grp;
  }
  // A separate movable piece: D.part((g) => {...}, parent, { at, yaw })
  part(fn, parent = this.root, o = {}) { const g = this.geo(); if (o.subs || this.partSubs) g.subs = { ...this.partSubs, ...o.subs }; fn(g); return this.out(g, parent, { dynamic: true, ...o }); }
  // The group that carries a thing of the simulation.
  inner(name) { return this.stage.things.get(name)?.inner || this.root; }
  // Draws into a thing.
  on(name, fn, o = {}) { return this.part(fn, this.inner(name), o); }
  // Many copies of one piece. Returns { set(i, x, y, z, ry, rx, rz, s), done(), group }.
  many(n, fn, parent = this.root, o = {}) {
    const src = this.part(fn, new THREE.Group(), o), grp = new THREE.Group(), list = [];
    for (const me of [...src.children]) {
      const im = new THREE.InstancedMesh(me.geometry, me.material, n);
      im.name = me.name; im.castShadow = me.castShadow; im.receiveShadow = me.receiveShadow; im.renderOrder = me.renderOrder; im.userData = { ...me.userData, dynamic: true }; im.frustumCulled = false;
      grp.add(im); list.push(im); this.ends.push(() => im.dispose());
    }
    parent.add(grp);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), Sc = new THREE.Vector3();
    return {
      group: grp, list,
      set(i, x, y, z, ry = 0, rx = 0, rz = 0, s = 1) { M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), typeof s === 'number' ? Sc.setScalar(s) : Sc.set(s[0], s[1], s[2])); for (const im of list) im.setMatrixAt(i, M); },
      mat(i, m) { for (const im of list) im.setMatrixAt(i, m); },
      done() { for (const im of list) im.instanceMatrix.needsUpdate = true; },
    };
  }
  group(parent = this.root, at, yaw = 0) { const g = new THREE.Group(); if (at) g.position.set(...at); g.rotation.y = yaw; parent.add(g); return g; }
  th(name) { return this.game.things[name]; }
  // A value driven by the story with { vista: { name: v } }.
  v(name, d = 0) { return this.game.vista?.[name] ?? d; }

  // ---- materials
  def(name, id, o, base) { return this.P.def(name, id, o, base); }
  own(name, mat, o) { this.ends.push(() => mat.dispose()); return this.P.own(name, mat, o); }
  // Extends a material with snippets. { uniforms, vpars, vmain, vnormal, fpars, color, rough, metal, normal, emit, light }
  ext(mat, key, s, o = {}) {
    const U = s.uniforms || {};
    const decl = Object.entries(U).map(([k, u]) => { const v = u.value; const t = u.type || (typeof v === 'number' ? 'float' : v.isVector2 ? 'vec2' : v.isVector3 || v.isColor ? 'vec3' : v.isVector4 ? 'vec4' : v.isMatrix4 ? 'mat4' : v.isTexture ? 'sampler2D' : 'float'); return `uniform ${t} ${k};`; }).join('\n');
    const pre = this.real ? '' : 'uniform float uTime;\n';
    const fn = sh => {
      for (const k in U) sh.uniforms[k] = U[k];
      if (!this.real) sh.uniforms.uTime = this.R.shared.uTime;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${pre}${decl}\n${s.vpars || ''}`);
      if (s.vnormal) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${s.vnormal}`);
      if (s.vmain) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n${s.vmain}`);
      let f = sh.fragmentShader.replace('#include <common>', `#include <common>\n${pre}${this.real ? '' : 'varying vec3 vWP;'}${decl}\n${s.fpars || ''}`);
      if (!this.real) { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWP;').replace('#include <project_vertex>', '#include <project_vertex>\nvWP = (modelMatrix * vec4(transformed, 1.0)).xyz;'); f = f.replace(/\bgP\b/g, 'vWP'); }
      const put = (c, code) => { if (code) f = f.replace(`#include <${c}>`, `#include <${c}>\n${code}`); };
      put('color_fragment', s.color); put('roughnessmap_fragment', s.rough); put('metalnessmap_fragment', s.metal); put('normal_fragment_maps', s.normal); put('emissivemap_fragment', s.emit); put('lights_fragment_end', s.light);
      sh.fragmentShader = f;
    };
    const src = typeof mat === 'string' ? this.R.material(mat, { ...(o.m || {}), unique: true }) : mat;
    if (!this.real && src === mat) return this.R.extend(src, key, fn);
    const m = this.real ? this.R.extend(src, key, fn, { shadow: o.shadow, shadowClip: o.shadowClip, kind: o.kind || 'none', rim: o.rim ?? 0 }) : this.R.extend(src.clone(), key, fn);
    return m;
  }
  // A private copy of a finish, extended.
  extFinish(name, id, o, key, s, base = null, eo = {}) {
    const m = this.ext(id, key, s, { ...eo, m: base != null ? { ...o, color: base } : o });
    if (!this.real) m.vertexColors = true;
    return this.own(name, m, { id, base, tint: base != null, inv: base != null ? lin(base).map(v => 1 / Math.max(v, 0.004)) : null, ...eo.f });
  }
  // An unlit, vertex-coloured material of its own whose brightness can be driven.
  lampMat(name, o = {}) {
    const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: o.double ? THREE.DoubleSide : THREE.FrontSide, ...(o.add ? { transparent: true, blending: THREE.AdditiveBlending, depthWrite: false } : {}) });
    m.userData.noShadow = true;
    this.own(name, m, { glow: true, noShadow: true, keepUv: !!o.uv });
    return m;
  }
  // A finish drawn by a shader of its own. Vertices carry `color` and, with aux, a vec4 from g.aux.
  custom(name, o, f = {}) { const m = this.shader({ vertexColors: true, ...o }); this.P.own(name, m, { raw: true, aux: true, plain: true, noShadow: true, ...f }); return m; }
  // A ShaderMaterial with the renderer's fog available as fogK(worldPos) and uFogCol.
  shader(o) {
    const G = this.R.shared || {};
    const uniforms = { uTime: G.uTime || { value: 0 }, uFogCol: G.uFogCol || { value: new THREE.Color(0.01, 0.012, 0.012) }, uFog: G.uFog || { value: new THREE.Vector4(0.005, 0, 0.03, 0.9) }, uAmbCol: G.uAmbCol || { value: new THREE.Color(0.2, 0.2, 0.2) }, ...(o.uniforms || {}) };
    const m = new THREE.ShaderMaterial({ ...o, uniforms, fragmentShader: `uniform float uTime; uniform vec3 uFogCol; uniform vec4 uFog; uniform vec3 uAmbCol;
float fogK(vec3 p){ float d = length(p - cameraPosition); return min(1.0 - exp(-uFog.x * exp(-uFog.z * max((p.y + cameraPosition.y) * 0.5 - uFog.y, 0.0)) * d), max(uFog.w, 0.0)); }
${o.fragmentShader}`, vertexShader: `uniform float uTime;\n${o.vertexShader}` });
    this.ends.push(() => m.dispose());
    return m;
  }
  mesh(geo, mat, parent = this.root, o = {}) {
    const m = new THREE.Mesh(geo, mat); m.userData.own = true; m.userData.noBake = true;
    if (o.order) m.renderOrder = o.order; if (o.at) m.position.set(...o.at); if (o.always) m.frustumCulled = false;
    parent.add(m); return m;
  }

  // ---- painted surfaces
  // Registers a painting and returns a handle for D.art / g.art.
  paint(key, w, h, painter) { const k = [0.4, 0.6, 1, 1.3, 1.3][this.lv]; return this.atlas.add(key, w * k, h * k, painter); }
  label(str, w, h, o = {}) { const px = o.res || 256; return this.paint(`s:${str}:${(w / h).toFixed(2)}:${JSON.stringify(o)}`, px * w / h, px, sign(str, o)); }
  // A picture from a loaded image, covering the frame.
  pic(name, aspect = 1.5, px = 384, over) {
    const img = this.imgs[name];
    return this.paint(`p:${name}:${aspect.toFixed(2)}`, px * Math.min(aspect, 1.6), px * Math.min(aspect, 1.6) / aspect, (x, w, h, r) => {
      if (img) { cover(x, img, w, h); img.over?.(x, w, h, r); } else { x.fillStyle = '#3a342a'; x.fillRect(0, 0, w, h); }
      over?.(x, w, h, r);
    });
  }
  // A standalone texture for one painting, for surfaces that change or stand apart.
  canvasTex(w, h, painter, o = {}) {
    const k = this.lo ? 0.5 : 1, c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k);
    painter(c.getContext('2d'), c.width, c.height, rng(o.seed || 3));
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    this.ends.push(() => t.dispose()); return t;
  }
  async tex(path, o = {}) { const t = await assets.texture(path.includes('/') ? path : `act3/${path}`, { max: [256, 512, 1024, 2048, 2048][this.lv], ...o }); this.ends.push(() => assets.release(t)); return t; }

  // ---- light, air, wear
  light(pos, o = {}) {
    if (o.lv && this.lv < o.lv) return { set() {}, obj: new THREE.Object3D(), remove() {} };
    const { lv, ...l } = o;
    const h = this.R.light({ type: l.target || l.dir || l.gobo ? 'spot' : 'point', pos, color: 0xffc080, intensity: 10, range: 10, parent: this.root, ...l });
    h.i = l.intensity ?? 10; h.k = k => h.set({ intensity: h.i * k });
    this.ends.push(() => h.remove?.());
    return h;
  }
  // Light thrown through an opening at `at`, travelling along dir.
  through(at, dir, size, o = {}) {
    const back = o.back ?? 4, l = Math.hypot(...dir), d = dir.map(v => v / l);
    const pos = at.map((v, i) => v - d[i] * back), target = at.map((v, i) => v + d[i] * 6);
    const { back: _, ...rest } = o;
    return this.light(pos, { target, through: at, size, gobo: 'window', intensity: 120, range: back + 12, shadow: true, ...rest });
  }
  shaft(pos, o = {}) { if (this.min) return { set() {} }; const h = this.R.shaft?.({ pos, length: 6, radius: 1, intensity: 0.5, color: 0xffd8a0, parent: this.root, ...o }); if (h) this.ends.push(() => h.remove?.()); return h || { set() {} }; }
  emit(kind, pos, o = {}) { if (this.min && !o.keep) return { set() {}, stop() {} }; const h = this.fx.emit(kind, { pos, ...o }); if (h) this.ends.push(() => h.stop()); return h || { set() {}, stop() {} }; }
  burst(name, pos, o = {}) { if (!this.min) this.fx.burst(name, { pos, ...o }); }
  decal(kind, pos, normal = [0, 1, 0], size = 1, o = {}) { if (!this.min) this.decals.push({ kind, pos, normal, size, ...o }); }
  // Scatters decals over a floor.
  litter(kinds, n, x0, z0, x1, z1, y = 0, s0 = 0.6, s1 = 1.8) { for (let i = 0; i < n * (this.lo ? 0.5 : 1); i++) this.decal(this.r.pick(kinds), [this.r.range(x0, x1), y + 0.004, this.r.range(z0, z1)], [0, 1, 0], this.r.range(s0, s1)); }

  // ---- shared props
  prop(id, x, y, z, yaw = 0, o = {}) {
    if (o.lv && this.lv < o.lv) return Promise.resolve(null);
    const { parent = this.root, s, state, rx = 0, rz = 0, then, lv, ...rest } = o;
    const j = Promise.resolve(this.ctx.props.get(id, { seed: Math.floor(this.r() * 1000), ...rest })).then(m => {
      if (!m) return null;
      m.position.set(x, y, z); m.rotation.set(rx, yaw, rz, 'YXZ');
      if (s) Array.isArray(s) ? m.scale.set(...s) : m.scale.setScalar(s);
      if (state) m.userData.set?.(state);
      parent.add(m); if (m.userData.dispose) this.ends.push(() => m.userData.dispose());
      then?.(m); return m;
    }).catch(e => { console.warn('act3 prop', id, e.message); return null; });
    this.jobs.push(j); return j;
  }
  held(id, x, y, z, yaw = 0, o = {}) {
    const j = Promise.resolve(this.ctx.props.held?.(id, { frame: o.frame || 'rest', variant: o.variant })).then(m => {
      if (!m) return null; m.position.set(x, y, z); m.rotation.set(o.rx || 0, yaw, o.rz || 0, 'YXZ'); if (o.s) m.scale.setScalar(o.s);
      (o.parent || this.root).add(m); if (m.userData.dispose) this.ends.push(() => m.userData.dispose()); return m;
    }).catch(() => null);
    this.jobs.push(j); return j;
  }
  clutter(theme, area, o = {}) {
    if (this.min) return;
    const { y = 0, parent = this.root, ...rest } = o;
    this.jobs.push(Promise.resolve(this.ctx.props.clutter?.(theme, area, { seed: Math.floor(this.r() * 997), avoid: this.kit.world.solids, floor: y, ...rest, density: (o.density || 1) * (this.lo ? 0.5 : 1), ...(o.count ? { count: Math.ceil(o.count * (this.lo ? 0.5 : 1)) } : {}) })).then(m => {
      if (!m) return; m.position.y = y; parent.add(m); if (m.userData.dispose) this.ends.push(() => m.userData.dispose());
    }).catch(e => console.warn('act3 clutter', e.message)));
  }

  // A soft key and a rim that find whoever a cinematic shot is looking at, so that faces read.
  faces(o = {}) {
    if (!T.on.faceLight || this.min) return;
    const K = (o.k ?? 1) * T.faceLightK, RK = (o.rim ?? 1) * T.rimLightK, d = T.faceLightM;
    const key = this.light([0, -50, 0], { color: o.color ?? 0xffd8a8, intensity: 0, range: 5, haze: 0, dynamic: true, bounce: false, priority: 3, cast: false });
    const rim = RK > 0 ? this.light([0, -50, 0], { color: o.rimColor ?? 0x9fc0c8, intensity: 0, range: 4, haze: 0, dynamic: true, bounce: false, priority: 2, cast: false }) : null;
    let k = 0, who = null;
    this.tick(dt => {
      const rig = this.stage.rig, g = this.game;
      let best = null, bs = 1e9;
      if (rig.mode !== 'follow' && !g.vision) for (const a of g.actors.values()) {
        if (!a.show) continue;
        const h = headOf(a), dc = Math.hypot(h[0] - rig.pos[0], h[1] - rig.pos[1], h[2] - rig.pos[2]);
        if (dc > (o.reach || 7)) continue;
        const s = Math.hypot(h[0] - rig.at[0], h[1] - rig.at[1], h[2] - rig.at[2]) + (g.line?.a === a ? -0.8 : 0);
        if (s < 2.2 && s < bs) { bs = s; best = a; }
      }
      if (best) who = best;
      const want = best ? this.v('face', 1) : 0;
      k = rig.cut || !dt ? want : damp(k, want, T.faceLightFadePerSec, dt);
      if (who && k > 0.01) {
        const h = headOf(who); let dx = rig.pos[0] - h[0], dz = rig.pos[2] - h[2]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
        const s = o.side ?? 0.75, c = Math.cos(s), n = Math.sin(s), kx = dx * c - dz * n, kz = dx * n + dz * c;
        key.set({ pos: [h[0] + kx * d, h[1] + (o.up ?? 0.6), h[2] + kz * d], intensity: K * d * d * k });
        rim?.set({ pos: [h[0] - kx * d * 0.9, h[1] + 0.7, h[2] - kz * d * 0.9], intensity: RK * d * d * k });
      } else { key.set({ intensity: 0 }); rim?.set({ intensity: 0 }); }
    });
  }

  // Hides far pieces.
  cull(obj, at, far) { (this.far ||= []).push([obj, at, far]); if (this.far.length === 1) this.tick(() => { const c = this.R.camera.position; for (const [o, p, f] of this.far) { const q = typeof p === 'function' ? p() : p; o.visible = Math.hypot(q[0] - c.x, q[1] - c.y, q[2] - c.z) < f; } }); return obj; }

  // ---- life
  tick(fn) { this.ticks.push(fn); return fn; }
  end(fn) { this.ends.push(fn); }
  // Calls fn(v) whenever a value changes, and once now.
  watch(get, fn) { let last; const f = () => { const v = get(); if (v !== last) { fn(v, last); last = v; } }; f(); this.ticks.push(f); }

  async finish() {
    this.out(this.g, this.root, { name: 'act3', casters: this.casters });
    if (this.atlas.items.length) { const t = this.atlas.pack(); this.artMat.map = t; this.artMat.needsUpdate = true; this.ends.push(() => { t.dispose(); this.artMat.dispose(); }); }
    else this.artMat.dispose();
    if (this.decals.length) try { this.R.decals?.(this.decals, { parent: this.root }); } catch (e) { console.warn('act3 decals', e.message); }
    await Promise.all(this.jobs);
    this.stage.act3 = this;
  }
  hook() {
    for (const f of this.ticks) f(0, 0);
    return {
      update: dt => {
        Object.assign(live, comfort(this.R));
        this.t += dt;
        for (const f of this.ticks) f(dt, this.t);
      },
      dispose: () => { for (const f of this.ends) try { f(); } catch (e) { console.warn(e); } if (this.stage.act3 === this) this.stage.act3 = null; },
    };
  }
}

export function cover(x, img, w, h, ox = 0, oy = 0) {
  const k = Math.max(w / img.width, h / img.height);
  x.drawImage(img, ox + (w - img.width * k) / 2, oy + (h - img.height * k) / 2, img.width * k, img.height * k);
}

// ---- painted geometry
function artSpan(g, it, lit, fn) {
  const o = [g.spec, g.f, g.c, g.b, g.jit, g.tone, g.shadeFn];
  g.m('art'); g.jit = 0; g.tone = 1; g.shadeFn = null;
  const a = g.b.k; fn(); const b = g.b.k;
  const L = g.lv === 0 ? Math.min(lit, 1) : lit;
  for (let i = a; i < b; i++) g.lits.push(L);
  g.spans.push([a, b, it]);
  [g.spec, g.f, g.c, g.b, g.jit, g.tone, g.shadeFn] = o;
  return g;
}
// A painting centred on x, y facing +Z. o: lit, crop [u0,v0,u1,v1], both, tone
Geo.prototype.art = function (it, x, y, z, w, h, o = {}) {
  const [u0, v0, u1, v1] = o.crop || [0, 0, 1, 1], uv = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
  return artSpan(this, it, o.lit || 0, () => {
    if (o.tone !== undefined) this.tone = o.tone;
    this.rect(x, y, z, w, h, { uv });
    if (o.both) this.quad([x + w / 2, y - h / 2, z - 0.002], [x - w / 2, y - h / 2, z - 0.002], [x - w / 2, y + h / 2, z - 0.002], [x + w / 2, y + h / 2, z - 0.002], { uv });
  });
};
Geo.prototype.artQ = function (it, a, b, c, d, o = {}) {
  const [u0, v0, u1, v1] = o.crop || [0, 0, 1, 1];
  return artSpan(this, it, o.lit || 0, () => { if (o.tone !== undefined) this.tone = o.tone; this.quad(a, b, c, d, { uv: [[u0, v0], [u1, v0], [u1, v1], [u0, v1]] }); });
};
// A painting over a parametric surface f(u, v).
Geo.prototype.artS = function (it, nu, nv, f, o = {}) {
  return artSpan(this, it, o.lit || 0, () => { if (o.tone !== undefined) this.tone = o.tone; this.surf(nu, nv, f, { uv: o.crop || [0, 0, 1, 1], out: o.out }); });
};
// A painting cut to an outline in XY.
Geo.prototype.artP = function (it, pts, z, [x0, y0, x1, y1], o = {}) {
  return artSpan(this, it, o.lit || 0, () => this.poly(pts, z, { uv: (x, y) => [(x - x0) / (x1 - x0), (y - y0) / (y1 - y0)] }));
};
// Decal in the current frame, on the XY plane facing +Z.
Geo.prototype.decal = function (kind, x, y, size = 1, o = {}) { this.D.decal(kind, this.w(x, y, o.z || 0), this.dir(0, 0, 1), size, o); return this; };
// Light in the current frame.
Geo.prototype.light = function (x, y, z, o = {}) { const l = { ...o }; if (l.target) l.target = this.w(...l.target); if (l.dir) l.dir = this.dir(...l.dir); if (l.through) l.through = this.w(...l.through); return this.D.light(this.w(x, y, z), l); };

export { clamp, smooth, damp };
