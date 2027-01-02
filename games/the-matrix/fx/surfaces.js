// Deformable hero surfaces: liquid chrome, rippling glass facade, elastic street and liquid pools.
// All share one wave model, evaluated identically on the GPU (for drawing) and the CPU (for queries).
import * as THREE from '../vendor/three.module.min.js';
import { patch, reflective } from './materials.js';
import { vec, color, clamp, smooth, add, sub, unit } from './util.js';
import { PREMUL, fxFlags, shared } from './batch.js';
import { OUT_GLSL } from './grab.js';

const MAXW = 8;

// Wave list. Each wave: centre (x,y), start time, amplitude; speed, wavelength, decay, width.
class Waves {
  constructor(def) { this.def = def; this.list = []; this.t = 0; const z4 = () => new THREE.Vector4(0, 0, 0, 0); this.A = Array.from({ length: MAXW }, z4); this.B = Array.from({ length: MAXW }, z4); this.dent = z4(); this.dent2 = z4(); }
  add(x, y, o = {}) {
    const d = { ...this.def, ...o }, w = { x, y, t0: this.t + (o.delay || 0), amp: d.amp * (o.strength ?? 1), speed: d.speed, len: d.len, decay: d.decay, width: d.width };
    this.list.push(w); if (this.list.length > MAXW) this.list.shift(); return w;
  }
  update(dt) {
    this.t += dt; this.list = this.list.filter(w => this.t - w.t0 < w.decay * 5);
    for (let i = 0; i < MAXW; i++) { const w = this.list[i]; if (!w) { this.A[i].set(0, 0, 0, 0); continue; } this.A[i].set(w.x, w.y, this.t - w.t0, w.amp); this.B[i].set(w.speed, w.len, w.decay, w.width); }
  }
  height(x, y) {
    let h = 0;
    for (const w of this.list) {
      const age = this.t - w.t0; if (age <= 0) continue;
      const r = Math.hypot(x - w.x, y - w.y), f = r - age * w.speed, env = Math.exp(-(f * f) / (w.width * w.width)) * (f > 0 ? Math.exp(-f * f / (w.len * w.len * 0.25)) : 1);
      h += w.amp * Math.sin(f / w.len * 6.2832) * env * Math.exp(-age / w.decay) / (1 + r / (w.len * 4));
    }
    const D = this.dent; if (D.w !== 0) { const r2 = ((x - D.x) ** 2 + (y - D.y) ** 2) / (D.z * D.z); h -= D.w * (Math.exp(-r2) * (1 - this.dent2.x) + this.dent2.x / (1 + r2 * 3) * Math.exp(-r2 * 0.15)); h += D.w * this.dent2.y * Math.exp(-(((Math.sqrt(r2) - 1.6) * 2) ** 2)); }
    return h;
  }
}
const WAVE_GLSL = /* glsl */`
uniform vec4 uWA[${MAXW}]; uniform vec4 uWB[${MAXW}]; uniform vec4 uDent; uniform vec4 uDent2; uniform float uWT; uniform vec4 uIdle;
float fxWave(vec2 p) {
  float h = 0.0;
  for (int i = 0; i < ${MAXW}; i++) {
    vec4 A = uWA[i]; if (A.w == 0.0 || A.z <= 0.0) continue; vec4 B = uWB[i];
    float r = distance(p, A.xy), f = r - A.z * B.x;
    float env = exp(-(f * f) / (B.w * B.w)) * (f > 0.0 ? exp(-f * f / (B.y * B.y * 0.25)) : 1.0);
    h += A.w * sin(f / B.y * 6.2832) * env * exp(-A.z / B.z) / (1.0 + r / (B.y * 4.0));
  }
  if (uDent.w != 0.0) { vec2 d = (p - uDent.xy) / uDent.z; float r2 = dot(d, d);
    h -= uDent.w * (exp(-r2) * (1.0 - uDent2.x) + uDent2.x / (1.0 + r2 * 3.0) * exp(-r2 * 0.15));
    float e = (sqrt(r2) - 1.6) * 2.0; h += uDent.w * uDent2.y * exp(-e * e); }
  // idle swell
  h += uIdle.x * (sin(p.x * uIdle.y + uWT * uIdle.z) * 0.5 + sin(dot(p, vec2(0.6, 0.8)) * uIdle.y * 1.7 - uWT * uIdle.z * 1.3) * 0.3 + sin(dot(p, vec2(-0.8, 0.6)) * uIdle.y * 2.9 + uWT * uIdle.z * 1.9) * 0.2);
  return h;
}
`;

// A grid in local XY facing +Z, centred on the origin.
function gridGeo(w, h, seg, shape) {
  if (shape === 'disc' || shape === 'ellipse') {
    const rings = Math.max(8, seg >> 1), pos = [], uv = [], idx = [], S = 64;
    for (let r = 0; r <= rings; r++) for (let s = 0; s <= S; s++) { const a = s / S * Math.PI * 2, rr = r / rings * 0.5; pos.push(Math.cos(a) * rr * w, Math.sin(a) * rr * h, 0); uv.push(0.5 + Math.cos(a) * rr, 0.5 + Math.sin(a) * rr); }
    for (let r = 0; r < rings; r++) for (let s = 0; s < S; s++) { const i = r * (S + 1) + s; idx.push(i, i + S + 1, i + 1, i + 1, i + S + 1, i + S + 2); }
    const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); G.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); G.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); G.setIndex(idx); return G;
  }
  const asp = w / h, sx = clamp(Math.round(seg * Math.sqrt(asp)), 4, 400), sy = clamp(Math.round(seg / Math.sqrt(asp)), 4, 400);
  return new THREE.PlaneGeometry(w, h, sx, sy);
}

function surface(ctx, o, cfg) {
  const w = o.w ?? o.width ?? o.size?.[0] ?? cfg.w, h = o.h ?? o.height ?? o.d ?? o.size?.[cfg.flat && o.size?.length === 3 ? 2 : 1] ?? o.size?.[1] ?? cfg.h;
  const waves = new Waves({ ...cfg.wave, ...(o.wave || {}) });
  const seg = o.segments || Math.round((cfg.seg || 96) * [0.35, 0.5, 0.75, 1, 1.3][clamp(ctx.detail, 0, 4)]);
  const custom = !!o.geometry;
  const geo = o.geometry || gridGeo(w, h, seg, o.shape);
  const U = { uWA: { value: waves.A }, uWB: { value: waves.B }, uDent: { value: waves.dent }, uDent2: { value: waves.dent2 }, uWT: { value: 0 }, uIdle: { value: new THREE.Vector4(...(cfg.idle || [0, 1, 1]), 0) }, uHalf: { value: new THREE.Vector2(w / 2, h / 2) }, uEdge: { value: o.edge ?? cfg.edge ?? 0 }, uEps: { value: Math.max(w, h) / seg }, uFxN: { value: ctx.tex.noise }, ...(cfg.uniforms || {}) };
  if (o.idle != null) U.uIdle.value.x = o.idle;
  waves.dent2.set(cfg.sharp || 0, cfg.lip || 0, 0, 0); waves.dent.z = 1;
  const mat = cfg.material;
  const disp = `${WAVE_GLSL}
    uniform vec2 uHalf; uniform float uEdge; uniform float uEps; varying vec2 vSP; varying float vSH;
    float fxEdge(vec2 p) { if (uEdge <= 0.0) return 1.0; vec2 e = (uHalf - abs(p)) / uEdge; return smoothstep(0.0, 1.0, min(e.x, e.y)); }
    float fxH(vec2 p) { return fxWave(p) * fxEdge(p); }
    ${cfg.vertHead || ''}`;
  const vert = (sh, lit) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = disp + '\n' + sh.vertexShader;
    const body = custom ? `{ vec2 sp = vec2(position.x + position.z * 0.7, position.y); float hh = fxWave(sp); vSP = sp; vSH = hh; transformed += objectNormal * hh; }`
      : cfg.vertBody || `{ vSP = position.xy; vSH = fxH(position.xy); transformed.z += vSH; }`;
    if (lit && !custom) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      ${cfg.normBody || `{ float e = uEps; float hx = fxH(position.xy + vec2(e, 0.0)) - fxH(position.xy - vec2(e, 0.0)); float hy = fxH(position.xy + vec2(0.0, e)) - fxH(position.xy - vec2(0.0, e)); objectNormal = normalize(vec3(-hx, -hy, 2.0 * e)); }`}`);
    sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + body);
  };
  patch(mat, 'surf:' + cfg.key + (custom ? 'c' : ''), sh => {
    vert(sh, true);
    sh.fragmentShader = `${WAVE_GLSL}\nuniform vec2 uHalf; uniform sampler2D uFxN; varying vec2 vSP; varying float vSH;\n${cfg.fragHead || ''}\n` + sh.fragmentShader;
    for (const [k, v] of Object.entries(cfg.frag || {})) sh.fragmentShader = sh.fragmentShader.replace(`#include <${k}>`, () => '\n' + v.replace('$', () => `\n#include <${k}>\n`) + '\n');
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'fx:' + cfg.key; mesh.frustumCulled = false; mesh.userData.fxSurface = cfg.key;
  mesh.receiveShadow = !!cfg.shadow;
  if (cfg.shadow && ctx.R.q?.shadows) { const dm = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); patch(dm, 'surfd:' + cfg.key, sh => vert(sh, false)); mesh.customDepthMaterial = dm; }
  const holder = new THREE.Group(); holder.name = 'fx:' + cfg.key; holder.add(mesh);
  if (cfg.flat && !custom && !o.normal) mesh.rotation.x = -Math.PI / 2;
  if (o.pos) holder.position.fromArray(vec(o.pos));
  if (o.normal) holder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), new THREE.Vector3(...unit(o.normal)));
  if (o.yaw && !o.normal) holder.rotation.y = o.yaw;
  if (o.rot) holder.rotation.set(o.rot[0], o.rot[1], o.rot[2], 'YXZ');
  (o.parent || ctx.group).add(holder); holder.updateMatrixWorld(true);

  const inv = new THREE.Matrix4(), v3 = new THREE.Vector3();
  const toLocal = p => { mesh.updateWorldMatrix(true, false); inv.copy(mesh.matrixWorld).invert(); const a = vec(p); return v3.set(a[0], a[1], a[2]).applyMatrix4(inv); };
  const S = {
    object: holder, mesh, material: mat, waves, uniforms: U, w, h, kind: cfg.key, anim: [],
    local(p) { if (Array.isArray(p) && p.length === 2) return [p[0], p[1]]; const l = toLocal(p); return [l.x, l.y]; },
    world(x, y, z = 0) { mesh.updateWorldMatrix(true, false); return new THREE.Vector3(x, y, z).applyMatrix4(mesh.matrixWorld).toArray(); },
    contains(p, tol = 0.6) { const l = toLocal(p); return Math.abs(l.x) <= w / 2 && Math.abs(l.y) <= h / 2 && Math.abs(l.z) <= tol; },
    // Start a travelling ripple at a world point (or [u,v] in local metres).
    ripple(p, o2 = {}) { const [x, y] = p ? S.local(p) : [0, 0]; if (typeof o2 === 'number') o2 = { strength: o2 }; waves.add(x, y, o2); return S; },
    // Push the surface in (depth > 0 goes into the surface).
    dent(p, depth = 0.2, radius = cfg.dentR || 0.5) { if (p) { const [x, y] = S.local(p); waves.dent.x = x; waves.dent.y = y; } waves.dent.z = radius; waves.dent.w = depth; S.spring = null; return S; },
    heightAt(p) { const [x, y] = S.local(p); let e = 1; const E = U.uEdge.value; if (E > 0) e = smooth(0, 1, Math.min(w / 2 - Math.abs(x), h / 2 - Math.abs(y)) / E); return waves.height(x, y) * e; },
    tween(dur, fn, done) { S.anim.push({ t: 0, dur, fn, done }); fn(0); return S; },
    set(p = {}) { if (p.pos) holder.position.fromArray(vec(p.pos)); if (p.visible !== undefined) holder.visible = p.visible; if (p.idle != null) U.uIdle.value.x = p.idle; cfg.set?.(p, S); return S; },
    update(dt) {
      const k = dt * (S.timeScale ?? 1);
      waves.update(k); U.uWT.value = waves.t;
      if (S.anim.length) { const A = S.anim; S.anim = []; for (const a of A) { a.t += k; const u = clamp(a.t / a.dur); a.fn(u, a.t); if (u >= 1) a.done?.(); else S.anim.push(a); } }
      if (S.spring) { const s = S.spring; s.t += k; const n = Math.ceil(k / 0.008); for (let i = 0; i < n; i++) { const st = k / n; s.v += (-s.k * s.x - s.c * s.v) * st; s.x += s.v * st; } waves.dent.w = s.x; if (s.t > 0.5 && Math.abs(s.x) < 1e-3 && Math.abs(s.v) < 1e-2) { S.spring = null; waves.dent.w = 0; } }
      cfg.update?.(k, S);
    },
    remove() { if (S.dead) return; S.dead = true; ctx.untrack(S); holder.removeFromParent(); if (!custom) geo.dispose(); ctx.reflMats.delete(mat); mat.dispose(); mesh.customDepthMaterial?.dispose(); cfg.dispose?.(); },
  };
  S.dispose = S.remove; S.timeScale = o.timeScale ?? 1; S.isSurface = !custom;
  ctx.track(S, o.persist);
  return S;
}


// ------------------------------------------------------------------ chrome
export function chrome(ctx, o = {}) {
  const w = o.w ?? o.width ?? o.size?.[0] ?? 1, sc = o.scale || clamp(Math.min(w, o.h ?? o.height ?? o.size?.[1] ?? 1.5), 0.3, 4);
  const mat = reflective(ctx, new THREE.MeshStandardMaterial({ color: new THREE.Color(...color(o.color, [0.92, 0.95, 0.96])), metalness: 1, roughness: o.roughness ?? 0.04, side: THREE.DoubleSide }), 1.3);
  if (o.envMap) { ctx.reflMats.delete(mat); mat.envMap = o.envMap; }
  const U = { uHeal: { value: new THREE.Vector4(0, 0, o.cracked ? 0 : 1e3, o.cracked ? 1 : 0) }, uFlow: { value: o.flow ?? 0 }, uSc: { value: sc } };
  const S = surface(ctx, o, {
    key: 'chrome', w: 1, h: 1.6, flat: !!o.flat, seg: 128, material: mat, edge: o.geometry ? 0 : 0.08 * sc, sharp: 0.6, lip: 0.15, dentR: 0.12 * sc,
    wave: { amp: 0.008 * sc, speed: 0.6 * sc, len: 0.22 * sc, decay: 1.3, width: 0.3 * sc }, idle: [o.idle ?? 0.0015 * sc, 9 / sc, 1.5], uniforms: U,
    fragHead: `uniform vec4 uHeal; uniform float uFlow; uniform float uSc;
      vec2 ch2(vec2 p) { p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3))); return fract(sin(p) * 43758.5453); }
      // distance to the nearest cell border and a per-cell random pair
      vec3 chCells(vec2 x) { vec2 n = floor(x), f = fract(x), mg = vec2(0.0), mr = vec2(0.0); float md = 8.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = vec2(float(i), float(j)); vec2 r = g + ch2(n + g) - f; float d = dot(r, r); if (d < md) { md = d; mr = r; mg = g; } }
        md = 8.0;
        for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) { vec2 g = mg + vec2(float(i), float(j)); vec2 r = g + ch2(n + g) - f; if (dot(mr - r, mr - r) > 1e-5) md = min(md, dot(0.5 * (mr + r), normalize(r - mr))); }
        return vec3(md, ch2(n + mg + 17.0)); }`,
    frag: {
      // Before healing the mirror is a mosaic of tilted shards; `heal` sweeps them away from a point.
      map_fragment: `$ float crk = 0.0, live = 0.0; vec2 tilt = vec2(0.0); float seam = 0.0;
        if (uHeal.w > 0.0) { vec2 q = (vSP - uHeal.xy) / uSc; float r = length(q);
          float n = texture2D(uFxN, q * 0.5).r; float front = r + (n - 0.5) * 0.25;
          live = smoothstep(uHeal.z, uHeal.z + 0.12, front) * uHeal.w;
          seam = (1.0 - smoothstep(0.0, 0.1, abs(front - uHeal.z - 0.05))) * step(0.0, uHeal.z) * uHeal.w;
          if (live > 0.0) {
            // cells stretch radially away from the impact, like a struck mirror
            vec2 w = q / (0.3 + r * 0.7) * 4.0 + (texture2D(uFxN, q * 2.0).rg - 0.5) * 0.12;
            vec3 c1 = chCells(w), c2 = chCells(w * 2.7 + 5.0);
            float px = fwidth(w.x) + fwidth(w.y);
            crk = max(1.0 - smoothstep(0.004, 0.012 + px, c1.x), (1.0 - smoothstep(0.006, 0.02 + px * 2.7, c2.x)) * (1.0 - smoothstep(0.1, 0.5, r)) * 0.8) * live;
            tilt = (c1.yz - 0.5) * 0.16 * live + (c2.yz - 0.5) * 0.08 * live * (1.0 - smoothstep(0.1, 0.5, r));
            diffuseColor.rgb *= 1.0 - crk * 0.8;
          } }`,
      roughnessmap_fragment: '$ roughnessFactor = mix(roughnessFactor, 0.4, crk);',
      normal_fragment_maps: `$ normal = normalize(normal + vec3(tilt, 0.0));
        if (uFlow > 0.0 || seam > 0.0) { vec2 q = vSP / uSc * 0.8 + vec2(0.0, uWT * 0.25 * uFlow);
          vec2 g = vec2(textureLod(uFxN, q, 3.0).r - textureLod(uFxN, q + vec2(0.03, 0.0), 3.0).r, textureLod(uFxN, q, 3.0).r - textureLod(uFxN, q + vec2(0.0, 0.03), 3.0).r);
          normal = normalize(normal + vec3(g * 4.0 * (uFlow + seam * 1.5), 0.0)); }`,
    },
    set(p) { if (p.flow != null) U.uFlow.value = p.flow; if (p.heal != null) { U.uHeal.value.z = p.heal * 3; U.uHeal.value.w = p.heal >= 1 ? 0 : 1; } },
  });
  // A fingertip pressing in: dimple plus a train of ripples while held.
  S.touch = (p, o2 = {}) => { const [x, y] = S.local(p), depth = o2.depth ?? 0.03 * sc, dur = o2.dur ?? 0.6; let last = -1;
    S.tween(dur + 0.4, (u, t) => { const k = smooth(0, 0.15, t) * (1 - smooth(dur, dur + 0.4, t)); S.waves.dent.set(x, y, o2.radius ?? 0.06 * sc, depth * k); if (t < dur && t - last > 0.6) { last = t; S.waves.add(x, y, { strength: o2.strength ?? 1 }); } }); return S; };
  S.heal = (p, dur = 2) => { const [x, y] = p ? S.local(p) : [0, 0]; U.uHeal.value.set(x, y, 0, 1); S.waves.add(x, y, { strength: 1.5 }); S.tween(dur, u => { U.uHeal.value.z = u * (0.4 + 0.6 * u) * (Math.hypot(S.w, S.h) / sc * 0.8 + 0.3); }, () => { U.uHeal.value.w = 0; }); return S; };
  S.crack = (p) => { const [x, y] = p ? S.local(p) : [0, 0]; U.uHeal.value.set(x, y, -1, 1); return S; };
  if (o.reflect && ctx.R.addReflector && !o.geometry) { try { S.reflector = ctx.R.addReflector(S.mesh, { strength: 1, ...(typeof o.reflect === 'object' ? o.reflect : {}) }); } catch (e) { /* optional */ } }
  return S;
}

// ------------------------------------------------------------------ glass facade
export function facade(ctx, o = {}) {
  const w = o.w ?? o.width ?? o.size?.[0] ?? 40, h = o.h ?? o.height ?? o.size?.[1] ?? 60;
  const bay = o.bay ?? 1.8, floorH = o.floor ?? o.floorHeight ?? 3.6, band = o.band ?? 0.3;
  const nx = Math.max(1, Math.round(w / bay)), ny = Math.max(1, Math.round(h / floorH));
  // Each pane gets its own small grid so panes can tilt individually yet bend smoothly.
  const sub_ = ctx.detail >= 3 ? 5 : ctx.detail >= 1 ? 3 : 1, cap = Math.min(1, Math.sqrt(70000 / (nx * ny * (sub_ + 1) ** 2)));
  const NX = Math.max(1, Math.floor(nx * cap)), NY = Math.max(1, Math.floor(ny * cap));
  const pos = [], cen = [], idx = []; let v = 0;
  for (let j = 0; j < NY; j++) for (let i = 0; i < NX; i++) {
    const x0 = -w / 2 + i * w / NX, y0 = -h / 2 + j * h / NY, pw = w / NX, ph = h / NY;
    for (let b = 0; b <= sub_; b++) for (let a = 0; a <= sub_; a++) { pos.push(x0 + a / sub_ * pw, y0 + b / sub_ * ph, 0); cen.push(x0 + pw / 2, y0 + ph / 2); }
    for (let b = 0; b < sub_; b++) for (let a = 0; a < sub_; a++) { const k = v + b * (sub_ + 1) + a; idx.push(k, k + 1, k + sub_ + 2, k, k + sub_ + 2, k + sub_ + 1); }
    v += (sub_ + 1) ** 2;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aCen', new THREE.Float32BufferAttribute(cen, 2));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).map((_, i) => (i % 3 === 2 ? 1 : 0)), 3)); g.setIndex(idx);
  const tint = color(o.color, [0.1, 0.17, 0.18]), bandC = color(o.bandColor, [0.55, 0.85, 0.85]);
  const mat = reflective(ctx, new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.9, roughness: 0.08, side: THREE.DoubleSide }), 1.2);
  const U = { uPane: { value: new THREE.Vector4(w / NX, h / NY, band, o.stiff ?? 0.15) }, uGlass: { value: new THREE.Vector3(...tint) }, uBand: { value: new THREE.Vector3(...bandC) }, uHole: { value: new THREE.Vector4(0, 0, 0, 0) }, uLit: { value: new THREE.Vector4(o.windows ?? 0.2, o.bandGlow ?? 0.25, 0, 0) }, uExpo: ctx.light.uniforms.uExposure, uLit2: { value: 0.6 } };
  const sc = o.scale || 1;
  const S = surface(ctx, { ...o, w, h }, {
    key: 'facade', w, h, seg: 64, material: mat, edge: o.edge ?? Math.min(w, h) * 0.08, uniforms: U, sharp: 0.3, lip: 0.1, dentR: 6 * sc,
    wave: { amp: 2.0 * sc, speed: 14 * sc, len: 11 * sc, decay: 2.5, width: 12 * sc },
    vertHead: `attribute vec2 aCen; uniform vec4 uPane; uniform vec4 uHole; varying vec2 vCen;
      float fxPane(vec2 p, vec2 c) { float e = uPane.x; float hc = fxH(c); vec2 gr = vec2(fxH(c + vec2(e, 0.0)) - fxH(c - vec2(e, 0.0)), fxH(c + vec2(0.0, e)) - fxH(c - vec2(0.0, e))) / (2.0 * e);
        return mix(fxH(p), hc + dot(gr, p - c), uPane.w); }`,
    normBody: `{ float e = uPane.x * 0.5; vec2 c = mix(position.xy, aCen, uPane.w); objectNormal = normalize(vec3(fxH(c - vec2(e, 0.0)) - fxH(c + vec2(e, 0.0)), fxH(c - vec2(0.0, e)) - fxH(c + vec2(0.0, e)), 2.0 * e)); }`,
    vertBody: `{ vSP = position.xy; vCen = aCen; vSH = fxPane(position.xy, aCen); transformed.z += vSH; }`,
    fragHead: `uniform vec4 uPane; uniform vec3 uGlass; uniform vec3 uBand; uniform vec4 uHole; uniform vec4 uLit; uniform float uExpo; uniform float uLit2; varying vec2 vCen;
      float fh(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`,
    frag: {
      map_fragment: `vec2 pc = floor((vCen + uHalf) / uPane.xy); vec2 pf = (vSP - vCen) / uPane.xy + 0.5; float rnd = fh(pc);
        float holeD = 1e3; if (uHole.z > 0.0) { holeD = distance(vCen, uHole.xy) + (rnd - 0.5) * uPane.y * 1.5; if (holeD < uHole.z) discard; }
        float fw = max(fwidth(pf.x), 0.002), fwy = max(fwidth(pf.y), 0.002);
        float isBand = (1.0 - smoothstep(uPane.z - fwy, uPane.z + fwy, pf.y)) * step(0.001, uPane.z);
        float mull = 1.0 - smoothstep(0.008, 0.012 + fw * 1.5, min(pf.x, 1.0 - pf.x));
        float frame = mull * (1.0 - isBand) * 0.6;
        vec3 glassC = uGlass * (0.85 + 0.3 * rnd);
        float dmg = uHole.z > 0.0 ? 1.0 - smoothstep(uHole.z, uHole.z * 1.8 + uPane.y, holeD) : 0.0;
        float crk = dmg > 0.0 ? smoothstep(0.08, 0.0, texture2D(uFxN, vSP * 0.35 + rnd).a) * dmg : 0.0;
        diffuseColor.rgb = mix(mix(glassC, uBand, isBand), uBand * 0.6, frame); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9), crk);`,
      roughnessmap_fragment: 'float roughnessFactor = mix(mix(0.05 + 0.03 * rnd, 0.4, isBand), 0.35, max(frame, crk));',
      metalnessmap_fragment: 'float metalnessFactor = mix(1.0, 0.0, max(isBand, frame));',
      normal_fragment_maps: 'normal = normalize(normal + (vec3(fh(pc + 1.7), fh(pc + 4.1), 0.0) - vec3(0.5, 0.5, 0.0)) * 0.02 * (1.0 - isBand));',
      emissivemap_fragment: `$ { 
          // reflected sky and skyline, so the bending reads whatever the scene's environment map holds
          vec3 Vw = inverseTransformDirection(normalize(vViewPosition), viewMatrix), Nw = inverseTransformDirection(normal, viewMatrix);
          vec3 Rf = reflect(-Vw, Nw); float az = atan(Rf.z, Rf.x);
          float col_ = floor(az * 9.0), top = fh(vec2(col_, 3.0)) * 0.35 - 0.05 + 0.1 * fh(vec2(floor(az * 23.0), 8.0));
          float skyM = smoothstep(top - 0.01, top + 0.01, Rf.y);
          vec3 skyC = mix(vec3(0.75, 0.95, 0.95), vec3(0.25, 0.55, 0.65), smoothstep(0.0, 0.7, Rf.y)) * (0.8 + 0.4 * texture2D(uFxN, Rf.xz / (Rf.y + 0.3) * 0.3).r);
          vec2 win = fract(vec2(az * 90.0, Rf.y * 40.0)); float bld = fh(vec2(col_, 5.0));
          vec3 cityC = mix(vec3(0.03, 0.05, 0.05), vec3(0.16, 0.2, 0.2), bld) * (0.6 + 0.6 * step(0.5, win.y) * step(0.3, win.x));
          float fres = 0.35 + 0.65 * pow(1.0 - saturate(dot(Vw, Nw)), 4.0);
          totalEmissiveRadiance += mix(cityC, skyC, skyM) * mix(vec3(1.0), uGlass * 4.0, 0.6) * fres * uLit2 * (1.0 - isBand) * (1.0 - frame);
        }
        { float room = step(1.0 - uLit.x, fh(vec2(floor(pc.x / 3.0), pc.y) + 7.0)); float inner = smoothstep(uPane.z, 1.0, pf.y) ;
          float ceil_ = smoothstep(0.8, 0.95, inner) * step(0.2, fract(vSP.x / 2.4));
          totalEmissiveRadiance += (vec3(0.8, 0.9, 0.8) * room * (0.04 + 0.5 * ceil_) * (1.0 - isBand) * (1.0 - frame)) * uExpo;
          totalEmissiveRadiance += uBand * isBand * uLit.y * uExpo;
          totalEmissiveRadiance += vec3(1.0, 0.45, 0.12) * dmg * uHole.w * 2.0 * uExpo * (0.4 + crk); }`,
    },
    update(dt) { U.uHole.value.w = Math.max(U.uLit.value.z, U.uHole.value.w - dt * 0.15); const L = ctx.light; U.uLit2.value = (o.reflection ?? 1) * clamp((L.sky[1] + L.sun[1] * 0.5) * 1.1, 0.05, 3 * L.exposure); },
  });
  // The stock grid is replaced by the pane grid.
  S.mesh.geometry.dispose(); S.mesh.geometry = g; const rm = S.remove; S.remove = S.dispose = () => { g.dispose(); rm(); };
  // impact(point, {strength, radius, hole, delay, explode})
  S.impact = (p, o2 = {}) => {
    const [x, y] = S.local(p), k = o2.strength ?? 1, R = o2.radius ?? 7 * sc;
    S.waves.add(x, y, { strength: k }); S.waves.add(x, y, { strength: k * 0.6, delay: 0.35, speed: S.waves.def.speed * 0.7, len: S.waves.def.len * 0.6 });
    S.waves.dent.set(x, y, R, 0); S.spring = { x: 0, v: (o2.depth ?? 5 * sc) * k * 8, k: 40, c: 4, t: 0 };
    const hole = o2.hole ?? R * 0.8;
    if (hole > 0) S.tween(o2.delay ?? 0.5, () => {}, () => S.shatter([x, y], hole, o2));
    return S;
  };
  S.shatter = (p, radius = 6 * sc, o2 = {}) => {
    const [x, y] = S.local(p); U.uHole.value.set(x, y, 0.01, 1);
    S.tween(0.5, u => { U.uHole.value.z = Math.max(0.01, radius * (1 - (1 - u) ** 3)); });
    const c = S.world(x, y, 0), n = unit(sub(S.world(x, y, 1), c));
    if (o2.fx !== false) {
      if (!o2.explode) ctx.glassCloud(add(c, n, 1), radius * 1.3, n, 0.8);
      if (ctx.detail >= 2) ctx.spawn('glass_shatter', { pos: c, normal: n, dir: n, w: radius * 1.4, h: radius * 1.4, scale: 3, force: 12, pane: true });
      if (o2.explode) ctx.spawn('explosion', { pos: add(c, n, 2), kind: 'crash', normal: n, ...(o2.explode === true ? {} : { scale: o2.explode }) });
    }
    return S;
  };
  S.burn = v => { U.uLit.value.z = v; U.uHole.value.w = Math.max(U.uHole.value.w, v); return S; };
  S.reset = () => { S.waves.list.length = 0; S.waves.dent.w = 0; S.spring = null; S.anim = []; U.uHole.value.set(0, 0, 0, 0); U.uLit.value.z = 0; return S; };
  return S;
}

// ------------------------------------------------------------------ elastic ground
export function rubber(ctx, o = {}) {
  let mat;
  const src = o.material && typeof o.material === 'object' ? o.material : null;
  const adopt = m => { if (!m?.isMeshStandardMaterial) return null; const c = m.clone(); if (m.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile) { c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; } return c; };
  if (src) mat = adopt(src);
  else if (typeof o.material === 'string' && ctx.R.material) { try { mat = adopt(ctx.R.material(o.material)); } catch (e) { mat = null; } }
  const own = !mat;
  if (own) mat = new THREE.MeshStandardMaterial({ color: new THREE.Color(...color(o.color, [0.07, 0.075, 0.08])), roughness: o.roughness ?? 0.8, metalness: 0, map: o.map || null });
  const lanes = o.lanes ?? (own && !o.map ? 1 : 0);
  const U = { uRoad: { value: new THREE.Vector4(lanes, o.laneWidth || 3.5, o.stretchMarks ?? 1, 0) } };
  const S = surface(ctx, o, {
    key: 'rubber', w: 30, h: 30, flat: true, seg: 160, material: mat, shadow: true, edge: o.edge ?? 3, sharp: 0.7, lip: 0.04, dentR: o.radius || 1.8, uniforms: U,
    // Pull the surface inward around the dent, like stretched rubber.
    vertBody: `{ vSP = position.xy; vSH = fxH(position.xy); transformed.z += vSH;
      if (uDent.w != 0.0) { vec2 dd = position.xy - uDent.xy; float r2 = dot(dd, dd) / (uDent.z * uDent.z); transformed.xy -= dd * 0.35 * clamp(uDent.w / uDent.z, -0.5, 1.5) * exp(-r2 * 0.5) * fxEdge(position.xy); } }`,
    fragHead: 'uniform vec4 uRoad;',
    frag: own ? {
      map_fragment: `$ { vec2 q = vSP; float n = texture2D(uFxN, q * 0.11).r, g = texture2D(uFxN, q * 1.9).g, g2 = texture2D(uFxN, q * 7.0).r;
        ${o.map ? '' : 'diffuseColor.rgb *= 0.65 + 0.5 * n + 0.35 * (g - 0.5) + 0.4 * (g2 - 0.5);'}
        float wear = 0.55 + 0.45 * smoothstep(0.3, 0.6, g);
        if (uRoad.x > 0.0) { float lx = abs(fract(q.x / uRoad.y) - 0.5) * uRoad.y; float dash = step(0.55, fract(q.y / 7.0));
          float line = (1.0 - smoothstep(0.06, 0.08 + fwidth(q.x), lx)) * dash * step(abs(q.x), uHalf.x * 0.6);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.55) , line * wear); }
        float tar = 1.0 - smoothstep(0.0, 0.03, texture2D(uFxN, q * 0.07).a); diffuseColor.rgb *= 1.0 - tar * 0.4 * step(0.5, n);
        float st = clamp(-vSH / max(uDent.z, 0.5), 0.0, 1.2) * uRoad.z; vec2 dd = vSP - uDent.xy; float ang = atan(dd.y, dd.x + 1e-5);
        float streak = texture2D(uFxN, vec2(ang * 0.9549, length(dd) * 0.04)).g; diffuseColor.rgb *= clamp(1.0 - st * (0.5 + 0.9 * (streak - 0.3)), 0.15, 1.2); }`,
      normal_fragment_maps: own && !o.map ? '$ { float b = texture2D(uFxN, vSP * 3.1).g - 0.5, c = texture2D(uFxN, vSP * 3.1 + 0.37).r - 0.5; normal = normalize(normal + vec3(b, c, 0.0) * 0.25); }' : '$',
    } : {},
  });
  if (!own) { const uv = S.mesh.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * S.w, uv.getY(i) * S.h); } // library materials expect metres
  // impact(point, {depth, radius, freq, damping}) -> the surface plunges and rebounds.
  S.impact = (p, o2 = {}) => {
    const [x, y] = S.local(p), depth = o2.depth ?? 2.5, f = (o2.freq ?? 1.6) * 6.2832, z = o2.damping ?? 0.18;
    S.waves.dent.set(x, y, o2.radius ?? o.radius ?? 1.8, 0);
    // launch speed chosen so the first trough reaches about `depth`
    S.spring = { x: 0, v: depth * f * (1 + z * 1.6), k: f * f, c: 2 * z * f, t: 0 };
    S.waves.add(x, y, { amp: depth * 0.08, speed: 9, len: 4, decay: 0.9, width: 3, delay: 0.1 });
    return S;
  };
  S.press = (p, depth, radius) => S.dent(p, depth, radius ?? o.radius ?? 1.8);
  S.release = (o2 = {}) => { const f = (o2.freq ?? 1.6) * 6.2832, z = o2.damping ?? 0.18; S.spring = { x: S.waves.dent.w, v: 0, k: f * f, c: 2 * z * f, t: 0 }; return S; };
  // World height of the deformed surface under p.
  S.groundAt = p => { const a = vec(p); return S.object.position.y + S.heightAt(a); };
  return S;
}

// ------------------------------------------------------------------ liquids
const LIQUIDS = {
  water: { color: [0.015, 0.035, 0.04], opacity: 0.8, rough: 0.04, wave: { amp: 0.03, speed: 1.2, len: 0.35, decay: 1.6, width: 0.6 }, idle: [0.012, 3, 1.6], detail: 1 },
  goo: { color: [0.2, 0.012, 0.05], opacity: 0.78, rough: 0.06, wave: { amp: 0.04, speed: 0.6, len: 0.5, decay: 1.0, width: 0.5 }, idle: [0.012, 4, 0.8], detail: 0.5, glow: [0.09, 0.004, 0.025] },
  sewage: { color: [0.03, 0.04, 0.035], opacity: 0.95, rough: 0.08, wave: { amp: 0.03, speed: 1, len: 0.4, decay: 1.4, width: 0.6 }, idle: [0.015, 2.5, 1.2], detail: 1 },
  blood: { color: [0.12, 0.003, 0.004], opacity: 0.97, rough: 0.06, wave: { amp: 0.01, speed: 0.6, len: 0.2, decay: 0.8, width: 0.3 }, idle: [0, 3, 1], detail: 0.2 },
  oil: { color: [0.01, 0.01, 0.012], opacity: 1, rough: 0.04, wave: { amp: 0.02, speed: 0.6, len: 0.4, decay: 1, width: 0.5 }, idle: [0.004, 3, 0.7], detail: 0.3 },
};
export function liquid(ctx, o = {}) {
  const L = LIQUIDS[o.kind] || LIQUIDS.water, c = color(o.color, L.color), op = o.opacity ?? L.opacity;
  const P = { color: new THREE.Color(...c), roughness: o.roughness ?? L.rough, metalness: 0, transparent: op < 1, opacity: op, emissive: new THREE.Color(...color(o.glow, L.glow || [0, 0, 0])) };
  const mat = reflective(ctx, ctx.detail >= 2 ? new THREE.MeshPhysicalMaterial({ ...P, ior: 1.45, specularIntensity: 1 }) : new THREE.MeshStandardMaterial(P), 1.5);
  const fl = o.flow ? [o.flow[0], -(o.flow[2] ?? o.flow[1])] : [0.05, 0.03];
  const U = { uLq: { value: new THREE.Vector4(fl[0], fl[1], o.detail ?? L.detail, o.foam ?? 0) }, uSwirl: { value: new THREE.Vector4(0, 0, 1, 0) } };
  const S = surface(ctx, o, {
    key: 'liquid', w: 4, h: 4, flat: true, seg: 96, material: mat, wave: L.wave, idle: L.idle, uniforms: U, edge: 0, sharp: 0.7, dentR: 0.6, normBody: '// slope is applied per pixel',
    fragHead: 'uniform vec4 uLq; uniform vec4 uSwirl;',
    frag: {
      normal_fragment_maps: `$ { vec2 q = vSP; vec2 sd = q - uSwirl.xy; float sr = length(sd); float sw = uSwirl.w * exp(-sr / uSwirl.z);
          if (uSwirl.w > 0.0) { float a2 = sw * 5.0; q = uSwirl.xy + mat2(cos(a2), -sin(a2), sin(a2), cos(a2)) * sd; q += sd / max(sr, 1e-3) * uWT * 0.4 * sw; }
          vec2 a = q * 0.3 + uLq.xy * uWT * 0.3, b = q * 0.55 - uLq.yx * uWT * 0.4 + 0.31; float e = 0.015;
          float h0 = textureLod(uFxN, a, 2.0).r + textureLod(uFxN, b, 2.0).g, hx = textureLod(uFxN, a + vec2(e, 0.0), 2.0).r + textureLod(uFxN, b + vec2(e, 0.0), 2.0).g, hy = textureLod(uFxN, a + vec2(0.0, e), 2.0).r + textureLod(uFxN, b + vec2(0.0, e), 2.0).g;
          // exact wave slope per pixel keeps ripples crisp on coarse grids
          float we = 0.03; vec2 ws = vec2(fxWave(vSP + vec2(we, 0.0)) - fxWave(vSP - vec2(we, 0.0)), fxWave(vSP + vec2(0.0, we)) - fxWave(vSP - vec2(0.0, we))) / (2.0 * we);
          vec2 sl = ws * 1.6 + vec2(hx - h0, hy - h0) / e * 0.008 * uLq.z;
          vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vSP), du2 = dFdy(vSP);
          vec3 N0 = normalize(vNormal) * faceDirection; vec3 T = normalize((dp1 * du2.y - dp2 * du1.y) * sign(du1.x * du2.y - du2.x * du1.y) + 1e-6); vec3 B = normalize(cross(N0, T));
          if (dot(B, (dp2 * du1.x - dp1 * du2.x) * sign(du1.x * du2.y - du2.x * du1.y)) < 0.0) B = -B;
          normal = normalize(N0 - (T * sl.x + B * sl.y)); }`,
      emissivemap_fragment: '$ { float m = texture2D(uFxN, vSP * 0.35 + uWT * 0.02).r, m2 = texture2D(uFxN, vSP * 0.9 - uWT * 0.03 + m * 0.4).g; totalEmissiveRadiance *= 0.3 + 1.6 * m * m2 * 1.5; }',
      map_fragment: '$ diffuseColor.rgb *= 0.7 + 0.6 * texture2D(uFxN, vSP * 0.35 + uWT * 0.02).r;',
      opaque_fragment: `{ float fr = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 5.0); diffuseColor.a = mix(diffuseColor.a, 1.0, fr);
          float fn = texture2D(uFxN, vSP * 0.8 + uLq.xy * uWT).r * 0.6 + texture2D(uFxN, vSP * 3.1 - uLq.xy * uWT).b * 0.4; float foam = clamp(uLq.w + smoothstep(0.02, 0.08, abs(vSH)) * 0.2, 0.0, 1.0) * smoothstep(0.45, 0.75, fn); outgoingLight = mix(outgoingLight, (reflectedLight.indirectDiffuse + reflectedLight.directDiffuse) / max(diffuseColor.rgb, vec3(0.03)) * 0.5, foam * 0.6); diffuseColor.a = max(diffuseColor.a, foam); } $`,
    },
    set(p) { if (p.level != null) S.mesh.position.y = p.level; if (p.flow) U.uLq.value.set(p.flow[0], -(p.flow[2] ?? p.flow[1]), U.uLq.value.z, U.uLq.value.w); },
  });
  S.mesh.renderOrder = 3;
  // Whirlpool drain, as when the pod flushes.
  S.drain = (p, o2 = {}) => { const [x, y] = p ? S.local(p) : [0, 0], R = o2.radius ?? Math.min(S.w, S.h) * 0.3, D = o2.depth ?? R * 0.6, drop = o2.drop ?? 0, y0 = S.mesh.position.y;
    S.tween(o2.dur ?? 3, u => { const k = smooth(0, 0.4, u); U.uSwirl.value.set(x, y, R, k); S.waves.dent.set(x, y, R * 0.6, D * k); S.mesh.position.y = y0 - drop * u * u; }); return S; };
  S.splash = (p, k = 1) => { S.ripple(p, { strength: k }); const [x, y] = S.local(p); ctx.spawn('splash', { pos: S.world(x, y, 0), scale: k, noSurface: true }); return S; };
  return S;
}

// ------------------------------------------------------------------ waterfall sheet
export function waterSheet(ctx) {
  const N = 16, pos = new Float32Array((N + 1) * 2 * 3), uv = [], idx = [];
  for (let i = 0; i <= N; i++) { uv.push(0, i / N, 1, i / N); if (i < N) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  const U = { ...shared(ctx), uC: { value: new THREE.Vector3() }, uK: { value: new THREE.Vector4() } };
  const m = new THREE.ShaderMaterial({ ...PREMUL, side: THREE.DoubleSide, uniforms: U,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D uNoise; uniform vec3 uC; uniform vec4 uK; varying vec2 vUv; ${OUT_GLSL}
      void main(){ float t = uK.x; vec2 q = vec2(vUv.x * uK.z, sqrt(vUv.y + 0.02) * uK.w);
        float a = texture2D(uNoise, vec2(q.x * 1.5, q.y * 0.25 - t * 0.9)).r, b = texture2D(uNoise, vec2(q.x * 4.0 + 0.3, q.y * 0.5 - t * 1.4)).g;
        float c = texture2D(uNoise, vec2(q.x * 9.0 + 0.6, q.y * 0.9 - t * 2.0)).r;
        float s = smoothstep(0.4, 0.85, a * 0.5 + b * 0.5 + c * 0.3 + vUv.y * 0.15);
        float ex = min(vUv.x, 1.0 - vUv.x) + (a - 0.5) * 0.25; float edge = smoothstep(0.0, 0.2 + vUv.y * 0.15, ex) * smoothstep(0.0, 0.03, min(vUv.x, 1.0 - vUv.x));
        float al = clamp((0.12 + s * 0.65) * edge * uK.y * smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.85, vUv.y), 0.0, 1.0);
        gl_FragColor = vec4(fxOut(uC * (0.5 + s * 1.1)) * al, al * 0.7); }` });
  const mesh = fxFlags(new THREE.Mesh(g, m)); mesh.frustumCulled = false; mesh.renderOrder = 8; ctx.group.add(mesh);
  let key = '';
  return {
    update(dt, p, d, w, H, sp, c, k) {
      const kk = `${p}${d}${w}${H}${sp}`;
      if (kk !== key) { key = kk; const T = Math.sqrt(2 * H / 9.8); for (let i = 0; i <= N; i++) { const t = i / N * T, y = p[1] - 4.9 * t * t; for (let s = 0; s < 2; s++) { const o = (s - 0.5) * w * (1 + 0.15 * i / N); pos.set([p[0] + d[0] * sp * t - d[2] * o, y, p[2] + d[2] * sp * t + d[0] * o], (i * 2 + s) * 3); } } g.attributes.position.needsUpdate = true; }
      const l = ctx.light.at(p); U.uC.value.set(c[0] * (l[0] + 0.03), c[1] * (l[1] + 0.03), c[2] * (l[2] + 0.03)); U.uK.value.set(U.uK.value.x + dt, k, w, Math.sqrt(H) * 1.5);
    },
    dispose() { mesh.removeFromParent(); g.dispose(); m.dispose(); },
  };
}
