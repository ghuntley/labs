// Static decals from one shared atlas. Single decals and merged batches use the same material.
import * as THREE from '../vendor/three.module.min.js';
import { patch, FLATN } from '../gfx/shade.js';
import { solid } from '../gfx/tex.js';
import { rgb } from '../gfx/looks.js';
import { hash } from '../core/math.js';
import { DECAL_GRID, DECAL_CELLS } from './decalcells.js';
import { DECAL as T } from './tuning.js';

const U = { tD: { value: solid(0, 0, 0, 0, true), shared: true }, tDN: { value: FLATN, shared: true } };
let loading = null, mat = null;
export function loadDecals(R) {
  return (loading ||= Promise.all([
    R.texture('assets/world/decals.webp', { keep: true, clamp: true, srgb: true, cap: R.q.detail >= 2 ? 2048 : 1024 }).then(t => { U.tD.value = t; }),
    R.q.detail > 0 ? R.texture('assets/world/decals_n.webp', { keep: true, clamp: true, cap: 1024 }).then(t => { U.tDN.value = t; }) : null,
  ]));
}

// Families pick a variant from the position unless one is named.
const FAMILY = {};
for (const k in DECAL_CELLS) (FAMILY[k.replace(/\d+$/, '')] ||= []).push(k);
export const DECAL_KINDS = Object.keys(FAMILY);
const ALIAS = { cracks: ['crack'], burn: ['scorch'], burnt: ['scorch'], scorch_mark: ['scorch'], stains: ['stain'], oil: ['stain2'], grease: ['stain2'], wine: ['spill'], beer: ['spill'], coffee: ['spill'],
  leaf: ['leaves'], autumn_leaves: ['autumn'], fall: ['autumn'], water: ['puddle'], puddles: ['puddle'], paint: ['splat', '#3a70c8'], goo: ['splat', '#7ac030'], slime: ['splat', '#7ac030'], cream: ['splat', '#fff4e0'], tomato: ['splat'],
  poster_show: ['poster2'], show: ['poster2'], playbill: ['poster7'], joust: ['poster3'], decree: ['poster8'], sale: ['poster6'], lost: ['poster5'], fair: ['poster4'],
  web: ['cobweb'], spiderweb: ['cobweb'], cobwebs: ['cobweb'], tracks: ['footprints'], steps: ['footprints'], hoofprints: ['pawprints'], wheel: ['ruts'],
  hay: ['straw'], roses: ['petals'], rose: ['petals'], vines: ['ivy'], vine: ['ivy'], magic: ['rune'], sigil: ['rune'], circle: ['rune'], chalk: ['hopscotch'], x: ['mark'],
  leak: ['drip'], streaks: ['drip'], streak: ['drip'], drips: ['drip'], damp: ['grime'], dirt_wall: ['grime'], plaster: ['chipped'], damage: ['chipped'], bricks: ['chipped'], chip: ['chipped'],
  paper: ['papers'], litter: ['papers'], compass: ['medallion'], inlay: ['medallion'], drain: ['grate'], sewer: ['grate'], tag: ['graffiti'], earth: ['dirt'], soil: ['dirt'], path: ['dirt'], coals: ['embers'], scratches: ['scuff'], wear: ['scuff'], shadow: ['stain2'] };

export function decalCell(kind, variant, seed = 0) {
  let k = String(kind || 'stain'), tint;
  if (ALIAS[k]) [k, tint] = ALIAS[k];
  const fam = FAMILY[k];
  if (fam) k = variant === undefined || variant === null ? fam[seed % fam.length] : DECAL_CELLS[variant] ? variant : DECAL_CELLS[k + variant] ? k + variant : fam[(typeof variant === 'number' ? Math.abs(Math.floor(variant)) : hash(variant)) % fam.length];
  else if (!DECAL_CELLS[k]) k = 'stain';
  return { name: k, ...DECAL_CELLS[k], ...(tint ? { tint } : {}) };
}
export const hasDecal = k => !!(DECAL_CELLS[k] || FAMILY[k] || ALIAS[k]);

function material() {
  if (mat) return mat;
  mat = new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4, roughness: 0.9 });
  patch(mat, {
    key: 'wdecal', uniforms: U,
    vHead: 'attribute vec4 dC; attribute vec4 dP; attribute vec3 dT; varying vec2 vDU; varying vec4 vDC; varying vec4 vDP; varying vec3 vDT;',
    vWorld: 'vDU = uv; vDC = dC; vDP = dP; vDT = mat3(modelMatrix) * dT;',
    fHead: 'uniform sampler2D tD, tDN; varying vec2 vDU; varying vec4 vDC; varying vec4 vDP; varying vec3 vDT;',
    fColor: '',
    fMap: `vec4 dc = texture2D(tD, vDU); float da = dc.a * vDC.a; if (da < .01) discard;
      vec3 dcol = dc.rgb * vDC.rgb; float wetK = vDP.z, rg = vDP.x; vec3 dN = gWN;
      #if S3Q > 0
      vec3 dn = texture2D(tDN, vDU).rgb; vec2 dnxy = dn.xy * 2. - 1.;
      vec3 dTg = normalize(vDT - gWN * dot(gWN, vDT)); vec3 dB = cross(gWN, dTg);
      dN = normalize(gWN + dTg * dnxy.x + dB * dnxy.y);
      if (wetK > 0.) {
        // only the deep middle of a puddle mirrors
        float core = smoothstep(.6, .95, dc.a) * wetK;
        rg = mix(.5, rg, core); gCoat = core * .8;
        vec2 rp = texture2D(tNoise, vW.xz * .8 + uTime * .05).rg - .5;
        dN = normalize(mix(dN, normalize(gWN + vec3(rp.x, 0., rp.y) * .1), core));
      }
      #endif
      diffuseColor = vec4(dcol, da); gRim = 0.;`,
    fRough: 'float roughnessFactor = rg;',
    fNormal: 'normal = normalize((viewMatrix * vec4(dN, 0.)).xyz);',
    fEmit: `if (vDP.y > 0.) totalEmissiveRadiance += dcol * vDP.y * (.8 + .2 * sin(uTime * 2.));
      if (vDP.w > 0.) totalEmissiveRadiance += dcol * smoothstep(.3, .7, dc.r) * vDP.w * (2.5 + sin(uTime * 3. + vW.x * 4.));`,
    fEnd: 'if (vDP.y > 0.) outgoingLight = totalEmissiveRadiance;',
  });
  mat.name = 'decal';
  return mat;
}

const _n = new THREE.Vector3(), _t = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

class Builder {
  constructor() { this.P = []; this.N = []; this.UV = []; this.C = []; this.D = []; this.T = []; this.I = []; }
  add(kind, o, ctx) {
    let pos = o.pos || o.at || o.position || [0, 0, 0];
    if (pos.isVector3) pos = pos.toArray();
    const hf = typeof o.height === 'function' ? o.height : o.on?.userData?.heightAt || null;
    if (pos.length === 2) pos = [pos[0], (hf ? hf(pos[0], pos[1]) : ctx.groundAt?.(pos[0], pos[1])) ?? o.y ?? 0, pos[1]];
    const seed = hash(`${Math.round(pos[0] * 10)},${Math.round(pos[1] * 10)},${Math.round(pos[2] * 10)}`);
    const d = decalCell(kind, o.variant ?? o.v, seed);
    let nrm = o.normal || o.n;
    if (!nrm && o.yaw !== undefined && d.wall) nrm = [Math.sin(o.yaw), 0, Math.cos(o.yaw)];
    if (nrm?.isVector3) _n.copy(nrm); else if (nrm) _n.fromArray(nrm); else _n.set(0, 1, 0);
    _n.normalize();
    const floor = _n.y > 0.7;
    let w, h; const s = o.size ?? (o.radius ? o.radius * 2 : d.size || 2);
    if (Array.isArray(s)) [w, h] = s; else { h = s * (o.scale || 1); w = h * (o.aspect || d.aspect || 1); }
    // frame: _t right, _b up the picture
    if (Math.abs(_n.y) > 0.95) { _b.set(0, 0, -1); _t.crossVectors(_b, _n).normalize(); _b.crossVectors(_n, _t); }
    else { _t.crossVectors(UP, _n).normalize(); _b.crossVectors(_n, _t); }
    const upright = d.wall || /footprints|pawprints|ruts|hopscotch/.test(d.name);
    const rot = o.rot ?? o.rotation ?? o.angle ?? (floor && o.yaw !== undefined ? o.yaw : upright && (!floor || !d.wall) ? (d.name.startsWith('poster') || d.name === 'wanted' ? ((seed % 100) / 100 - 0.5) * 0.12 : 0) : (seed % 6283) / 1000);
    if (rot) { _t.applyAxisAngle(_n, rot); _b.applyAxisAngle(_n, rot); }
    const tint = o.tint ?? o.color ?? d.tint, c = tint != null ? rgb(tint) : [1, 1, 1];
    const alpha = (o.opacity ?? o.alpha ?? 1) * (d.opacity ?? 1);
    const P4 = [o.rough ?? d.rough ?? 0.85, o.glow ?? d.glow ?? 0, d.wet || 0, d.ember || 0];
    const [gx, gy] = DECAL_GRID, cx = d.i % gx, cy = Math.floor(d.i / gx), e = 0.004;
    // drape over uneven ground
    let ground = floor ? hf : null;
    if (floor && !ground && o.drape !== false) { const t = ctx.terrainAt?.(pos[0], pos[2]); if (t && Math.abs(t.userData.heightAt(pos[0], pos[2]) - pos[1]) < 0.6) ground = t.userData.heightAt; }
    let n = 1;
    if (ground) { const r = Math.max(w, h) / 2, y0 = ground(pos[0], pos[2]) ?? pos[1]; const dev = Math.max(...[[r, 0], [-r, 0], [0, r], [0, -r]].map(([a, b]) => Math.abs((ground(pos[0] + a, pos[2] + b) ?? y0) - y0))); if (dev > 0.01) n = Math.max(2, Math.min(T.maxDrape, Math.ceil((r * 2) / T.drapeCellM))); }
    const lift = o.lift ?? T.liftM, i0 = this.P.length / 3, flip = o.flip ? -1 : 1;
    const g0 = ground ? ground(pos[0], pos[2]) ?? pos[1] : 0, base = ground ? Math.max(0, Math.min(0.05, pos[1] - g0)) : 0;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const u = i / n, v = j / n;
      _c.set(pos[0], pos[1], pos[2]).addScaledVector(_t, (u - 0.5) * w).addScaledVector(_b, (v - 0.5) * h);
      if (ground) { _c.y = (ground(_c.x, _c.z) ?? g0) + base + lift + (n > 1 ? 0.02 : 0); } else _c.addScaledVector(_n, lift);
      this.P.push(_c.x, _c.y, _c.z); this.N.push(_n.x, _n.y, _n.z); this.T.push(_t.x, _t.y, _t.z);
      const uu = flip < 0 ? 1 - u : u;
      this.UV.push((cx + e + uu * (1 - 2 * e)) / gx, (cy + e + (1 - v) * (1 - 2 * e)) / gy);
      this.C.push(c[0], c[1], c[2], alpha); this.D.push(...P4);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = i0 + j * (n + 1) + i; this.I.push(a, a + 1, a + n + 2, a, a + n + 2, a + n + 1); }
    return d;
  }
  mesh() {
    const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.BufferAttribute(new Float32Array(a), k);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3)); g.setAttribute('uv', f(this.UV, 2)); g.setAttribute('dC', f(this.C, 4)); g.setAttribute('dP', f(this.D, 4)); g.setAttribute('dT', f(this.T, 3));
    g.setIndex(this.I); g.computeBoundingSphere(); g.computeBoundingBox();
    const m = new THREE.Mesh(g, material()); m.receiveShadow = true; m.castShadow = false; m.renderOrder = 1; m.userData.s3skip = true; m.userData.own = true; m.name = 'decal';
    m.userData.dispose = () => { g.dispose(); m.removeFromParent(); };
    m.raycast = () => {};
    return m;
  }
}

export function createDecals(R, ctx) {
  const made = new Set();
  const keep = m => { made.add(m); R.noReflect?.(m); const d = m.userData.dispose; m.userData.dispose = () => { made.delete(m); d(); }; return m; };
  return {
    clear() { for (const m of [...made]) { let p = m; while (p.parent) p = p.parent; if (!p.isScene) m.userData.dispose(); } },
    // decal(kind, { pos, normal, size, rot, opacity, tint, variant })
    decal(kind, o = {}) {
      if (kind && typeof kind === 'object') { o = kind; kind = o.kind || o.type; }
      if (Array.isArray(o)) o = { pos: o };
      loadDecals(R);
      const B = new Builder(), d = B.add(kind, o || {}, ctx), m = B.mesh();
      // keep the object's origin at the decal so callers can move it
      const c = new THREE.Vector3(); m.geometry.boundingBox.getCenter(c);
      m.geometry.translate(-c.x, -c.y, -c.z); m.position.copy(c); m.name = 'decal:' + d.name; m.userData.kind = d.name;
      return keep(m);
    },
    // Many decals in one draw: [{ kind, pos, ... }]
    decals(list = []) {
      loadDecals(R);
      const B = new Builder(); for (const o of list) B.add(o.kind || o.type, o, ctx);
      const m = B.mesh(); m.name = 'decals'; return keep(m);
    },
  };
}
