// The surface of a world: a spaceport assembled from the Blender kit around a
// seeded plan (core/site.js), lit by a photographed sky.
import * as THREE from './three.js';
import { tex, loadPack, U, fsMat } from './core.js';
import { Env, Shadow, loadSky, skyRot, sunDir, SKIES } from './env.js';
import { Library, Materials, Decals, Shells, Lighting, DECAL, surface, geometry, instances, solid, prepare } from './pbr.js';
import { freeShell, SHELL_W } from '../../core/relief.js';
import { plan, siteKey } from '../../core/site.js';
import { rng } from '../../core/galaxy.js';
import { T } from '../../core/tuning.js';
import { fleet, Yard, plume, CLASSES } from './ships.js';
import { defaultFx } from './post.js';
import { aimSky } from './galaxy.js';
import { skyDome, water, motes, flames, smoke, halos } from './outdoor.js';
import { BIOMES, skyLook, layersFor } from './looks.js';

const CARVE = { wall: .07, wall2: .07, stone: .09, metal: .035, paint: .02, paint2: .02, rock: .16, ice: .05, roof: .03, wood: .02, leaf: .35, dark: .015 };
const FOLK = new Set(['man', 'woman', 'talker', 'walker', 'envoy', 'lady', 'waver']);
const FLORA = new Set(['tree', 'tree_far', 'cypress', 'pine', 'shrub', 'tuft', 'banner', 'stall']);
const hexLin = h => [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
const mul = (c, k) => c.map(v => v * k), mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// Prepared kit pieces outlive any one site.
let KIT = null;
function loadKit() {
  return KIT ||= loadPack('port').then(pk => {
    const cache = {};
    const depth = s => CARVE[pk.slots[s]] || 0;
    return { pk, has: name => !!cache[name], get(name) {
      if (!cache[name]) {
        const m = pk.models[name], folk = FOLK.has(name), big = Math.max(...m.hi.map((v, i) => v - m.lo[i]));
        const R = prepare(m, { depth: folk || name === 'tuft' || name === 'tree_far' || name === 'pebbles' || big > 100 ? () => 0 : s => depth(s) * (pk.slots[s] === 'rock' ? Math.min(6, Math.max(0.5, big / 3)) : 1), least: 0.012, seed: name.length * 3 + name.charCodeAt(0) });
        const sway = FLORA.has(name) ? (y, s) => { const k = pk.slots[s]; return k === 'leaf' ? Math.max(0, y) * (name === 'tuft' ? 0.12 : 0.012) : k.startsWith('cloth') ? (name === 'banner' ? Math.max(0, 6.5 - y) * 0.05 : 0.01) : 0; } : null;
        cache[name] = { R, sway, m };
      }
      return cache[name];
    } };
  }).catch(e => { KIT = null; throw e; });
}

// Per-piece markings in the piece's own space.
function markings(D, name, P) {
  const s = D.n, F = [0, 0, 1], Bk = [0, 0, -1], UP = [0, 1, 0];
  const em = P.emblem, ink = { a: [.85, .85, .8], rough: .5, worn: .4 };
  const crest = P.d.realm === 'empire' ? { a: [.8, .55, .18], b: [.9, .85, .75], metal: .8, rough: .3, worn: .1 } : { a: [.9, .9, .88], b: [.95, .7, .25], rough: .4, worn: .15 };
  const both = (c, y, z, size, o, x = 0) => { D.add(c, [x, y, z], F, UP, size, o); D.add(c, [x, y, -z], Bk, UP, size, o); };
  switch (name) {
    case 'crate': both('cargo', .55, .57, .8, { ...ink, depth: .1 }); D.add('num', [.57, .6, 0], [1, 0, 0], UP, .7, { ...ink, depth: .1 }); break;
    case 'crate_long': both('hazard', .3, .52, [2, 1], { a: [.8, .55, .05], b: [.03, .03, .03], depth: .1 }); D.add('atom', [0, .96, 0], UP, [0, 0, -1], .7, { ...ink, a: [.05, .05, .05], depth: .1 }); break;
    case 'container': both(em || 'cargo', 1.3, 1.22, em ? 1.9 : 2.6, { ...(em ? crest : ink), metal: 0, depth: .2 }, -1.2); both('num', 1.5, 1.22, 1.4, { ...ink, depth: .2 }, 1.6); break;
    case 'barrel': D.add('atom', [0, .45, .3], F, UP, .3, { ...ink, a: [.05, .05, .05], depth: .15 }); break;
    case 'banner': if (em) both(em, 5.1, .12, 1.15, { ...crest, metal: .3, depth: .3 }); else both('chevron', 5, .12, 1, { ...crest, depth: .3 }); break;
    case 'barrier': both('chevron', .45, .25, .6, { ...ink, a: [.6, .1, .05], depth: .2 }); break;
    case 'terminal': for (const x of [-13.5, 13.5]) D.add(em || 'chevron', [x, 5, 3.25], F, UP, 2.1, { ...crest, depth: .3 }); D.add('drip', [0, 7.6, 10.2], F, UP, [30, 3], { alpha: .5, depth: 1, rough: .8 }); break;
    case 'hangar': D.add('num', [-8.6, 5, 12.65], F, UP, 4.5, { ...ink, depth: .5 }); D.add(em || 'hazard', [8.6, 5, 12.65], F, UP, 4.5, { ...crest, metal: 0, depth: .5 }); D.add('drip', [8.6, 6, 12.65], F, UP, [7, 6], { alpha: .6, depth: .5, rough: .8 }); break;
    case 'gate': for (const x of [-6, 6]) D.add(em || 'chevron', [x, 6.5, 1.84], F, UP, 1.6, { ...crest, depth: .2 }); break;
    case 'tanks': D.add('atom', [-4, 4, 3.2], F, UP, 2.4, { ...ink, a: [.7, .5, .05], depth: 1 }); D.add('num', [4, 4, 3.2], F, UP, 2.2, { ...ink, a: [.1, .1, .1], depth: 1 }); break;
    case 'reactor': D.add('atom', [0, 3.8, 6.6], F, UP, 3, { a: [.85, .6, .1], depth: 1.2, glow: .5 }); break;
    case 'control': D.add(em || 'num', [0, 5.4, 3.3], F, UP, 1.6, { ...crest, depth: .8 }); break;
    case 'obelisk': D.add(em || 'chevron', [0, 1.2, 1.9], F, UP, .75, { ...crest, depth: .2 }); break;
    case 'statue': if (em) D.add(em, [0, 1.3, .92], F, UP, .55, { a: [.2, .12, .05], b: [.2, .12, .05], depth: .1 }); break;
    case 'rampart': case 'brokenwall': case 'block': case 'hab': {
      const z = { rampart: 1.3, brokenwall: .5, block: 7, hab: 4.5 }[name];
      D.add('drip', [-3, 4, z], F, UP, [6, 5], { alpha: .55, depth: 1, rough: .8 }); D.add('crack', [3.5, 2, z], F, UP, 4, { alpha: .8, depth: 1, rough: .9 });
      if (P.d.ruin > .3) D.add('scorch', [0, 3, z], F, UP, 7, { alpha: .8, depth: 1.5, rough: .9 });
      break;
    }
    case 'car': if (em) for (const k of [1, -1]) D.add(em, [k * .95, .68, .2], [k, 0, 0], UP, .45, { ...crest, depth: .2 }); break;
  }
  return [s, D.n - s];
}

function terrainGeometry(land, n, shells) {
  // rings that widen with distance
  const seg = Math.round(n * 1.5), rings = n, pos = [], nrm = [], idx = [];
  const rad = i => 150 * i / rings + 4000 * (i / rings) ** 4;
  pos.push(0, land.height(0, 0), 0); nrm.push(0, 1, 0);
  for (let i = 1; i <= rings; i++) {
    const r = rad(i), e = Math.max(0.5, r * 0.02);
    for (let j = 0; j < seg; j++) {
      const a = (j + (i & 1) * 0.5) / seg * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, y = land.height(x, z);
      pos.push(x, y, z);
      const hx = land.height(x + e, z) - land.height(x - e, z), hz = land.height(x, z + e) - land.height(x, z - e), l = Math.hypot(hx, 2 * e, hz);
      nrm.push(-hx / l, 2 * e / l, -hz / l);
    }
  }
  const at = (i, j) => 1 + (i - 1) * seg + (j % seg);
  for (let j = 0; j < seg; j++) idx.push(0, at(1, j + 1), at(1, j));
  for (let i = 1; i < rings; i++) for (let j = 0; j < seg; j++) { const a = at(i, j), b = at(i, j + 1), c = at(i + 1, j), d = at(i + 1, j + 1); idx.push(a, b, c, b, d, c); }
  const nv = pos.length / 3, R = { pos: new Float32Array(pos), nrm: new Float32Array(nrm), tan: new Float32Array(nv * 4), uv: new Float32Array(nv * 2), curv: new Float32Array(nv * 2), info: new Float32Array(nv * 4), idx: new Uint32Array(idx), shells: new Float32Array(SHELL_W * 8) };
  R.shells.set(freeShell(0), 0); R.shells.set(freeShell(0.2), SHELL_W * 4);
  for (let i = 0; i < nv; i++) { R.tan[i * 4] = 1; R.tan[i * 4 + 3] = 1; R.uv[i * 2] = pos[i * 3]; R.uv[i * 2 + 1] = -pos[i * 3 + 2]; R.info[i * 4] = 1; R.info[i * 4 + 2] = 1; }
  return geometry(R, shells);
}

// Ground markings painted once into a map seen from above.
let painter;
function paintGround(gfx, decals, atlas, extent, size) {
  const rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  rt.texture.anisotropy = 4;
  painter ||= fsMat(`uniform sampler2D t; uniform vec4 uXf,uSz; uniform vec3 uA,uB; uniform vec2 uCell; uniform float uK,uDark;
    void main(){ vec2 p=(vUv*2.-1.)*uK-uXf.xy; vec2 l=vec2(p.x*uXf.z-p.y*uXf.w, -(p.x*uXf.w+p.y*uXf.z))/uSz.xy;
      if(abs(l.x)>1.||abs(l.y)>1.) discard;
      vec3 m=textureLod(t,(uCell+clamp(l*.5+.5,.01,.99))*.25,uSz.w).rgb;
      vec3 c; float a;
      if(uDark>0.){ c=uA; a=m.b; } else { a=clamp(m.r+m.g,0.,1.); c=(uA*m.r+uB*m.g)/max(m.r+m.g,1e-3); }
      a*=uSz.z; gl_FragColor=vec4(pow(c,vec3(1./2.2))*a,a); }`,
    { t: U(null), uXf: U(new THREE.Vector4()), uSz: U(new THREE.Vector4()), uA: U(new THREE.Vector3()), uB: U(new THREE.Vector3()), uCell: U(new THREE.Vector2()), uK: U(1), uDark: U(0) },
    { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
  const r = gfx.r, u = painter.uniforms, cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha();
  r.setRenderTarget(rt); r.setClearColor(0x000000, 0); r.clear();
  u.t.value = atlas; u.uK.value = extent;
  // stains first, paint over them
  for (const d of [...decals].sort((a, b) => (a.a ? 1 : 0) - (b.a ? 1 : 0))) {
    const [w, h] = Array.isArray(d.size) ? d.size : [d.size, d.size], cell = DECAL[d.c], rot = d.rot || 0;
    u.uXf.value.set(d.x, d.z, Math.cos(rot), Math.sin(rot)); u.uSz.value.set(w / 2, h / 2, d.alpha ?? 1, Math.max(0, Math.log2(384 / (w / (2 * extent) * size))));
    u.uCell.value.set(cell % 4, 3 - Math.floor(cell / 4)); u.uDark.value = d.a ? 0 : 1;
    u.uA.value.set(...(d.a || (d.c === 'oil' ? [0, 0, 0.01] : [0.01, 0, 0]))); u.uB.value.set(...(d.b || d.a || [0, 0, 0]));
    // scissor to the decal's footprint
    const e = Math.hypot(w, h) / 2, px = v => (v / extent * 0.5 + 0.5) * size;
    rt.scissor.set(Math.floor(px(d.x - e)), Math.floor(px(d.z - e)), Math.ceil(px(e * 2) - size / 2) + 2, Math.ceil(px(e * 2) - size / 2) + 2); rt.scissorTest = true;
    gfx.pass(painter, rt);
  }
  rt.scissorTest = false; r.setClearColor(cc, ca); r.setRenderTarget(null);
  return rt;
}

const LIGHTS = { lamp: [[1, .72, .42], 60], flood: [[.85, .92, 1], 160], fire: [[1, .5, .18], 40], field: [[.35, .7, 1], 70], flare: [[.85, .92, 1], 70], temple: [[1, .72, .4], 380] };

export class SiteView {
  constructor(gfx) {
    this.gfx = gfx; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(45, 1, 0.3, 9000);
    this.time = 0; this.look = { x: 0, y: 0 }; this.motion = 1; this.offsetX = 0; this.offsetY = 0;
    this.view = { yaw: 0, pitch: 0.12, dist: 40, ty: 5 }; this.goal = { ...this.view };
    this.fx = Object.assign(defaultFx(), { cam: this.cam }); this.libs = new Map();
  }
  async lib(names) {
    const key = names.join() + this.gfx.q.tex;
    if (!this.libs.has(key)) {
      // keep two sets of ground textures at most
      for (const [k, p] of this.libs) if (this.libs.size > 1 && p !== this.cur?.libP) { this.libs.delete(k); p.then(l => l.dispose(), () => {}); }
      const p = new Library(this.gfx, names, Math.min(this.gfx.q.tex, 1024)).load(); this.libs.set(key, p); p.catch(() => this.libs.delete(key));
    }
    return this.libs.get(key);
  }
  reset() { this.want = (this.want || 0) + 1; this.clear(); for (const p of this.libs.values()) p.then(l => l.dispose(), () => {}); this.libs.clear(); this.env?.dispose(); this.shadow?.dispose(); this.env = this.shadow = null; }
  clear() {
    if (!this.cur) return;
    for (const o of this.cur.trash) o.dispose();
    this.cur.yard.dispose(); this.scene.clear(); this.cur = null;
  }

  // Fetch and prepare what any landing needs.
  warm() { return this.warming ||= loadKit().then(async kit => { for (const k of Object.keys(kit.pk.models)) { if (kit.has(k)) continue; kit.get(k); await new Promise(r => setTimeout(r, 40)); } }).catch(() => { this.warming = null; }); }
  // stay: keep the camera where it is, for the same place changed by events.
  async show(d, stay) {
    const id = this.want = (this.want || 0) + 1, key = siteKey(d) + this.gfx.qname;
    if (this.cur?.key === key) { this.asked = null; return; }
    this.asked = d;
    try { await this.fetch(d, id, key, stay); } finally { if (id === this.want) this.asked = null; }
  }
  async fetch(d, id, key, stay) {
    const kind = d.snow ? 'ice' : BIOMES[d.kind] ? d.kind : 'terra', B = BIOMES[kind];
    const R = rng((d.seed || 1) * 31 + 1), skyName = d.sky || B.skies[Math.floor(R() * B.skies.length)], S = skyLook(skyName);
    const libP = this.lib(layersFor(B));
    const moonTex = { terra: 'desert', ocean: 'giant', desert: 'giant', ice: 'desert', ember: 'giant', city: 'desert' }[kind];
    const [kit, F, lib, sky, noise, stars, gal, moon] = await Promise.all([loadKit(), fleet(this.gfx), libP, loadSky(S.sky), tex('noise.webp', { srgb: false, repeat: true }),
      S.stars || d.galaxy ? tex('sky.webp') : null, d.galaxy ? tex('galaxy.webp', { srgb: false, aniso: 8 }) : null, tex(moonTex + '.webp', { aniso: 8 })]);
    if (id !== this.want) return;
    // prepare pieces a few at a time so the page stays responsive
    const P = plan(d, this.gfx.q.clutter);
    let t0 = performance.now();
    for (const k of new Set(P.items.map(i => i.k))) { kit.get(k); if (performance.now() - t0 > 30) { await new Promise(r => setTimeout(r, 0)); t0 = performance.now(); if (id !== this.want) return; } }
    const was = stay && this.cur ? { view: { ...this.view }, goal: { ...this.goal }, t0: this.t0, drop: this.drop } : null;
    this.clear();
    this.build(P, B, S, { kit, F, lib, sky, noise, stars, gal, moon, R, key, libP, kind });
    if (was) Object.assign(this, was);
  }
  arrive() { this.home(true); this.drop = 1; this.touched = undefined; this.idle = 1; this.spin = { x: 0, y: 0 }; }

  materials(lib, P, B, S) {
    const M = new Materials(lib, 96), d = P.d, ban = hexLin(d.color || '#c9a45c');
    const mx = Math.max(...ban), l0 = (ban[0] + ban[1] + ban[2]) / 3, flag = mul(mixc(ban, [l0, l0, l0], .35), 0.3 / mx), night = S.night;
    const imp = P.style === 'imperial', worn = 0.4 + d.ruin * 0.6 + (P.old ? 0.3 : 0);
    const stoneUnder = c => ({ under: mul(c, 1.25), underMetal: 0, underRough: 0.8, wear: 0.35, wearWidth: 0.12 });
    const masonry = (n, [t, c], k = 1) => M.add(n, { tex: t, base: mul(c, k), tile: t === 'blocks' ? 4.5 : t === 'stone' ? 4 : 6, depth: t === 'blocks' ? 0.09 : 0.05, detail: 0.8, imperf: 0.5, ...stoneUnder(mul(c, k)), ...(t === 'stone' ? { sss: [1, .8, .6, .15] } : {}) });
    const wallC = imp ? [B.wall[0], mixc(B.wall[1], [.6, .56, .5], .4)] : P.style === 'feudal' ? B.stone : P.style === 'civic' ? ['concrete', mixc(B.wall[1], [.66, .66, .64], .5)] : B.wall;
    masonry('wall', wallC); masonry('wall2', P.style === 'feudal' || wallC[0] === 'blocks' ? ['stone', mul(B.stone[1], .7)] : ['concrete', mul(wallC[1], .62)]); masonry('stone', B.stone);
    const metal = { tex: 'hull', tile: 4, depth: .035, wear: .5 * worn + .2, wearWidth: .06, imperf: .7 };
    M.add('metal', { ...metal, base: [.42, .42, .43], metal: .7, rough: .9, detail: .7 });
    M.add('dark', { ...metal, tile: 2.5, depth: .015, base: [.07, .07, .075], metal: 1, rough: .9 });
    M.add('trim', { tex: 'trim', tile: 1.5, depth: 0, base: [.55, .55, .56], metal: 1, rough: .7, wear: 0, imperf: .8 });
    M.add('gold', { tex: 'trim', tile: 2, depth: 0, base: [1, .72, .36], metal: 1, rough: .6, wear: 0, imperf: .6, weather: .5 });
    const paints = [mixc(flag, [.3, .3, .3], .35), [.42, .2, .06], [.12, .2, .26], [.36, .34, .3]];
    const paint = (n, c) => M.add(n, { ...metal, tile: 2.5, depth: .02, base: c, metal: 0, rough: .85, detail: .5, wear: .6 + worn * .5, wearWidth: .05 });
    // four liveries; instances step between them
    const order = ['paint', 'paint2', 'coat', 'cloth2', 'skin', 'leaf'];
    const coats = [[.16, .15, .14], [.08, .1, .16], [.3, .26, .2], d.crowd > 40 ? [.12, .14, .1] : mul(flag, .6)], skins = [[.55, .36, .27], [.36, .22, .15], [.2, .12, .08], [.5, .34, .24]];
    const cloth2 = [[.4, .3, .18], [.3, .1, .08], [.12, .2, .22], [.35, .33, .28]];
    for (let v = 0; v < 4; v++) {
      paint('paint' + v, paints[v]); paint('paint2' + v, [[.5, .36, .08], [.2, .24, .2], [.4, .4, .42], [.3, .12, .08]][v]);
      M.add('coat' + v, { tex: 'cloth', tile: .8, depth: 0, base: coats[v], wear: 0, coat: .6, weather: .2, imperf: .2 });
      M.add('cloth2' + v, { tex: 'cloth', tile: 1.5, depth: 0, base: cloth2[v], wear: 0, coat: .5, sss: [1, .8, .6, .5], through: .8, weather: .5 });
      M.add('skin' + v, { kind: 'skin', base: skins[v], roughAdd: .45, wear: 0, weather: 0, imperf: 0, sss: [1, .35, .2, 1], through: .15 });
      M.add('leaf' + v, { kind: 'leaf', tex: 'leaf', tile: 1.8, depth: .3, base: mul(mixc(B.leaf, [.14, .13, .03], v * .12), .85 + v * .1), wear: 0, sss: [.7, 1, .3, .8], through: 1.2, imperf: .3, bump: 1.2 });
    }
    const glowK = 0.5 + night * night * 3;
    const on = d.blackout ? 0 : 1;
    M.add('glow', { kind: 'glow', col: [1, .66, .36], emit: on * glowK * 1.5 * (0.5 + d.tech * 0.6) * (1 - d.ruin * 0.6), x: [1.1, 0, 0, 0] });
    M.add('shrine', { kind: 'glow', col: [1, .75, .42], emit: 5, x: [1.1, 0, 0, 0] });
    M.add('lamp', { kind: 'glow', col: P.old ? [1, .5, .2] : [1, .85, .65], emit: on * (1 + night * 6) });
    M.add('screen', { kind: 'glow', col: [.3, .7, 1], emit: on * (1.5 + night * 4) });
    M.add('glass', { kind: 'glass', tex: 'trim', tile: 3, col: [1, .7, .4], emit: on * (.05 + night * .25), roughAdd: .05, wear: 0, weather: 0, depth: 0 });
    M.add('facade', { kind: 'facade', tex: 'concrete', tile: 8, depth: 0, base: mul(wallC[1], .8), detail: .5, wear: 0, sss: [1, .7, .4, 0], x: [2.6, 3.6, (0.1 + 0.4 * d.tech) * (0.3 + night * 0.7) * (1 - d.ruin * .8) * on, 0.4 + night * 1.3] });
    M.add('cloth', { tex: 'cloth', tile: 2.5, depth: 0, bump: .5, detail: .5, base: flag, wear: 0, coat: .6, sss: [1, .8, .7, .5], through: .9, weather: .3 });
    M.add('bark', { tex: 'rock', tile: 1.5, depth: 0, base: [.12, .09, .07], wear: 0 });
    M.add('rock', { tex: B.rock[0], tile: 3.5, depth: .16, base: B.rock[1], wear: 0, imperf: .4, bump: 1.2 });
    M.add('crag', { tex: B.rock[0], tile: 16, depth: 1, base: B.rock[1], wear: 0, imperf: .4, bump: 1.2 });
    M.add('ice', { tex: 'ice', tile: 3, depth: .05, base: [.6, .78, .9], wear: 0, sss: [.3, .7, 1, 1], through: 1, weather: .3, rough: .8 });
    M.add('hair', { base: [.05, .035, .025], roughAdd: .5, wear: 0, weather: 0, imperf: 0 });
    M.add('wood', { tex: 'rock', tile: 1.2, depth: .02, base: [.3, .2, .12], detail: .6, ...stoneUnder([.3, .2, .12]), wearWidth: .04 });
    const cry = d.kind === 'ember' ? [1, .35, .08] : d.kind === 'desert' ? [.9, .6, .3] : [.5, .75, 1];
    M.add('crystal', { kind: 'skin', tex: 'ice', tile: 1, depth: 0, base: mul(cry, .6), rough: .5, wear: 0, weather: 0, sss: [...cry, 1], through: 1.5, emit: d.kind === 'ember' ? 2.5 : on * (.3 + night) });
    M.add('roof', P.style === 'feudal' || imp ? { tex: 'trim', tile: 6, depth: .03, base: imp ? [.5, .36, .2] : mixc(B.roof, [.22, .36, .32], .5), metal: .85, rough: 1.2, roughAdd: .1, wear: .2, imperf: .9 } : { ...metal, tile: 6, base: mul(B.roof, 1.6), metal: .8 });
    // ground
    const g = (n, [t, c, tile], depth, x = {}) => M.add(n, { tex: t, base: c, tile, depth, wear: 0, imperf: .5, ...x });
    const G = {
      pave: g('g.pave', [...B.pave, B.pave[0] === 'stone' ? 5 : 8], .022, { rough: .9 }),
      soil: g('g.soil', B.soil, .08, B.soil[0] === 'snow' ? { sss: [.5, .7, 1, .6], through: .1 } : B.soil[0] === 'grass' ? { sss: [.6, .8, .3, .3] } : {}),
      rock: g('g.rock', B.rock, .2), alt: g('g.alt', B.alt, .08, B.alt[0] === 'ice' ? { sss: [.3, .7, 1, .8] } : {}),
      shore: g('g.shore', [...(B.shore || B.alt), 5], .06),
      deck: g('g.deck', ['paving', mul(B.pave[1], .8), 11], .02, { rough: .8 }),
    };
    const slot = (name, piece) => name === 'rock' && (piece === 'crag' || piece === 'mesa') ? M.id('crag') : order.includes(name) ? M.id(name + '0') : M.id(name);
    return { M, G, slot, swap: n => order.includes(n), stride: order.length };
  }

  build(P, B, S, A) {
    const gfx = this.gfx, q = gfx.q, d = P.d, R = A.R, trash = [];
    const keep = o => (trash.push(o), o);
    if (!this.env) { this.env = new Env(gfx); this.shadow = q.shadow ? new Shadow(gfx, q.shadow) : null; }
    const L = this.light = new Lighting(gfx, this.env, this.shadow), u = L.u;

    // ---- sun and sky. The sun stands off to one side and a little behind the subject.
    const K = SKIES[S.sky], home = P.side * 0.42;
    // camera at azimuth `home` measured from +z; sun azimuth in the xz convention of sunDir
    const camAz = Math.atan2(Math.cos(home), Math.sin(home));
    const az = camAz + Math.PI + (d.sunOff ?? ((R() < 0.5 ? -1 : 1) * (1.5 + R() * 0.6)));
    const el = Math.max(K.el, d.el ?? S.el), sun = sunDir(az, el), rot = skyRot(az);
    const sunC = mul(S.sun, S.power), gain = S.gain;
    const skyIrr = K.sky.map((c, i) => c * gain[i] * S.amb); u.uAmb.value.setScalar(S.amb);
    const groundAlb = mixc(B.soil[1], B.pave[1], .5);
    const bounce = groundAlb.map((c, i) => c * (sunC[i] * Math.sin(el) / Math.PI + skyIrr[i]));
    this.env.build({ src: A.sky, ground: true, rot, gain, floor: bounce, sun, sat: S.sat });
    u.uSunD.value.copy(sun); u.uSunC.value.set(...sunC);
    // the lower hemisphere of the environment already holds some of this; add the near field
    u.uBounceD.value.set(-sun.x * .5, -1, -sun.z * .5).normalize(); u.uBounceC.value.set(...mul(bounce, .6));
    u.uRimD.value.set(-sun.x * .6 - Math.cos(camAz) * .6, .4, -sun.z * .6 - Math.sin(camAz) * .6).normalize(); u.uRimC.value.set(...sunC.map((c, i) => c * .05 + skyIrr[i] * .5));
    const age = Math.min(1, .3 + d.ruin * .6 + (P.old ? .3 : 0) + (1 - d.dev) * .2);
    u.uGrime.value.set(.42, .37, .32, .35 + age * .5);
    u.uDust.value.set(B.dust[0], B.dust[1], B.dust[2], B.dust[3] * (d.snow ? 1.2 : 1));
    u.uWet.value.set(d.wet ?? B.wet, 0, .55, 1.6);

    const dome = this.dome ||= skyDome(), du = dome.uniforms;
    du.tSrc.value = A.sky; du.uRot.value.copy(rot); du.uGain.value.set(...gain); du.uSunD.value.copy(sun); du.uSunC.value.set(...mul(sunC, S.sky === 'mist' ? .1 : 1)); du.uGround.value.set(...mul(bounce, .8));
    du.tStars.value = A.stars; du.tGal.value = A.gal; du.tMoon.value = A.moon;
    const moonOn = !d.galaxy && A.kind !== 'city' && (d.moon ?? R() < .8), mAz = camAz + Math.PI + P.side * (0.12 + R() * 0.2), mDir = sunDir(mAz, 0.24 + R() * 0.08);
    du.uMoon.value.set(mDir.x, mDir.y, mDir.z, moonOn ? 0.55 + S.night * 0.3 : 0); du.uMoonRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.3, R() * 6, 0.2)));
    // a gibbous phase reads better than whatever the true sun would give
    du.uMoonL.value.copy(sun).addScaledVector(mDir, -sun.dot(mDir)).normalize().multiplyScalar(0.9).addScaledVector(mDir, -0.45).normalize();
    du.uFx.value.set(S.stars ? 0.6 : 0, d.galaxy ? 0.5 : 0, S.sat, moonOn ? 0.06 + R() * 0.06 : 0);
    // lay the Galaxy across the sky ahead
    const gdir = sunDir(camAz + Math.PI, 0.3), gq = new THREE.Quaternion().setFromUnitVectors(gdir, new THREE.Vector3(0, -1, 0));
    du.uGalRot.value.setFromMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(gq));

    // ---- materials and markings
    const { M, G, slot, swap, stride } = this.materials(A.lib, P, B, S); keep(M);
    const D = keep(new Decals(96)), shells = keep(new Shells(4096));
    const extent = 72, paint = keep(paintGround(gfx, P.decals, A.lib.decals, extent, q.tex >= 1024 ? 2048 : q.tex >= 512 ? 1024 : 512));
    const apron = U(new THREE.Vector4(P.apron, P.land.sea !== undefined ? P.land.sea + 1.8 : -1e4, G.shore, extent));
    const base = keep(surface(gfx, L, { mats: M, shells, decals: D, age }));
    const swaying = keep(surface(gfx, L, { mats: M, shells, decals: D, age, sway: 1 }));
    // what is never carved, or always far off, skips the march and keeps early depth rejection
    const plain = keep(surface(gfx, L, { mats: M, shells, decals: D, age, defines: { POM: 0, SELF: 0 } }));
    const plainSway = keep(surface(gfx, L, { mats: M, shells, decals: D, age, sway: 1, defines: { POM: 0, SELF: 0 } }));
    const groundM = keep(surface(gfx, L, { mats: M, shells, age, defines: { GROUND: 1 }, uniforms: { uGround: U(new THREE.Vector4(G.pave, G.soil, G.rock, G.alt)), uApron: apron, uFar: U(new THREE.Vector4(B.cap ?? 1e5, A.kind === 'desert' ? 0.3 : 0.08, 14, 0)), tNoise: U(A.noise), tPaint: U(paint.texture) } }));
    const deckM = keep(surface(gfx, L, { mats: M, shells, age, defines: { PAINT: 1 }, uniforms: { uApron: apron, tPaint: U(paint.texture) } }));
    const ground = solid(keep(terrainGeometry(P.land, q.ground, shells)), groundM, false); ground.frustumCulled = false; ground.renderOrder = 1; this.scene.add(ground);
    if (B.water && P.land.sea !== undefined) { const w = water(gfx, L, A.noise, { level: P.land.sea, ...B.water }); keep(w.geometry); keep(w.material); this.scene.add(w); }

    // ---- the kit
    const groups = new Map();
    for (const it of P.items) { if (!groups.has(it.k)) groups.set(it.k, []); groups.get(it.k).push(it); }
    const ships = [];
    const yard = new Yard(gfx, A.F, L);
    // hulls are kept cleaner than the buildings around them
    yard.base.uniforms.uGrime = U(new THREE.Vector4(.45, .42, .4, .3 + age * .25)); yard.base.uniforms.uWet = U(new THREE.Vector4(u.uWet.value.x * .5, 0, 0, 1));
    for (const s of P.ships) {
      const g = new THREE.Group(), hull = yard.make(s.k); g.add(hull); g.scale.setScalar(s.s); g.rotation.y = s.r;
      const bb = A.F.geo[s.k].boundingBox;
      if (s.landed) {
        const lift = 1.3; g.position.set(s.x, s.y + lift - bb.min.y * s.s, s.z);
        const len = (bb.max.z - bb.min.z) * s.s, wid = (bb.max.x - bb.min.x) * s.s;
        if (!groups.has('strut')) groups.set('strut', []);
        for (const [fx, fz] of [[0, -.28], [-.22, .22], [.22, .22]]) {
          const p = new THREE.Vector3(fx * wid, 0, fz * len + (bb.max.z + bb.min.z) / 2 * s.s).applyAxisAngle(UP, s.r);
          groups.get('strut').push({ k: 'strut', x: s.x + p.x, y: s.y, z: s.z + p.z, r: s.r + (fx > 0 ? Math.PI : 0), s: 0.95, v: 0, tint: 1 });
        }
      } else {
        g.position.set(s.x, s.y, s.z); hull.userData.cast = false;
        if (q.vol) for (const j of A.F.jets[s.k].slice(0, 2)) { const p = plume(CLASSES[s.k].pal[5], j.r, j.r * 8); p.position.set(j.x, j.y, j.z); g.add(p); keep(p.geometry); keep(p.material); }
      }
      g.userData = s; this.scene.add(g); ships.push(g);
    }
    const shrine = P.items.find(i => i.tag === 'landmark')?.k, names = A.kit.pk.slots, m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), one = new THREE.Vector3(), at = new THREE.Vector3();
    for (const [k, list] of groups) {
      const { R: rel, sway } = A.kit.get(k), dec = markings(D, k, P);
      const geo = keep(geometry(rel, shells, { mat: s => k === 'pad' && names[s] === 'wall' ? G.deck : d.blackout && k === shrine && names[s] === 'glow' ? M.id('shrine') : slot(names[s], k), dec, swap: s => swap(names[s]), sway }));
      const inst = list.map((it, i) => {
        m4.compose(at.set(it.x, it.y, it.z), qt.setFromAxisAngle(UP, it.r), one.setScalar(it.s));
        const t = it.tint ?? 1; return { m: m4.clone(), tint: [t, t, t], seed: k === 'pad' ? 0 : ((i * 0.618 + it.x * 0.137) % 1 + 1) % 1, swap: (it.v || 0) % 4 * stride };
      });
      const far = list[0].tag === 'far';
      const flat = far || rel.shells.length <= SHELL_W * 4;
      const mesh = instances(geo, k === 'pad' ? deckM : flat ? (sway ? plainSway : plain) : sway ? swaying : base, inst, !far && k !== 'tuft' && k !== 'pebbles');
      keep(mesh); this.scene.add(mesh);
    }

    // ---- lamps, fires, air
    const night = S.night, lk = night * night * 1.3;
    const lights = P.lights.map(l => { const [c, p] = LIGHTS[l.c]; return { p: l.p, r: l.r, c: mul(c, p * lk * (l.c === 'fire' ? 1.5 : 1)), kind: l.c, d: Math.hypot(l.p[0] - P.side * 10, l.p[2] - 10) }; });
    // favour a spread of the nearest
    const rank = l => l.d - (l.kind === 'flood' ? 30 : l.kind === 'flare' || l.kind === 'temple' ? 500 : 0);
    lights.sort((a, b) => rank(a) - rank(b));
    const chosen = []; for (const l of lights) if (chosen.every(c => Math.hypot(c.p[0] - l.p[0], c.p[2] - l.p[2]) > 9)) chosen.push(l);
    // sunlight thrown back off the bright apron onto the hull's flank
    const fill = { p: [sun.x * 16, 0.5, sun.z * 16], r: 34, c: mul(bounce, 5), soft: 1 };
    const useL = [...chosen.slice(0, Math.max(1, (q.lights || 4) - 1)), fill];
    L.setLights(useL);
    const anim = [];
    if (lights.length && night > .2) { const h = halos(lights.map(l => ({ p: l.p, s: { flood: 5, flare: 3.5, temple: 30 }[l.kind] || 2.6, c: mul(LIGHTS[l.kind][0], .25 * night * ({ flood: 1.6, flare: 1.8, temple: .35 }[l.kind] || 1)) }))); keep(h.geometry); keep(h.material); this.scene.add(h); }
    if (P.fires.length) { const f = flames(P.fires, A.noise); keep(f.geometry); keep(f.material); this.scene.add(f); anim.push(f); }
    if (P.plumes.length) { const f = smoke(P.plumes, A.noise, L); keep(f.geometry); keep(f.material); this.scene.add(f); anim.push(f); }
    const mo = B.motes, nm = Math.round(q.motes * 4 * mo.n);
    let air = null;
    if (nm) { air = motes(nm, { ...mo, additive: !mo.solid, color: mo.solid ? mul(mo.color, (skyIrr[1] + sunC[1] * .15)) : mo.color, glow: mo.solid ? 1 : mo.glow }); keep(air.geometry); keep(air.material); this.scene.add(air); anim.push(air); }

    if (this.shadow) { this.shadow.fit(new THREE.Vector3(0, 0, -22), 78, sun, 150); this.shadowDirty = 2; }

    Object.assign(this.fx, defaultFx(), {
      cam: this.cam, light: L, noise: A.noise, ao: 1, aoRadius: 1.8, contact: .55, contactLen: .5,
      fog: B.fog * (d.fog ?? 1), fogFall: .004, fogBase: 0, fogStart: 40, fogTint: [1, 1, 1], fogSky: 1, fogGain: .9, fogMax: .9, fogSun: .06, fogSkyDist: 2500,
      vol: B.vol * (d.vol ?? 1), volReach: 160, volG: .65, volFall: .035, volCol: [1, 1, 1],
      aperture: .55, maxBlur: .008, near: .6,
    });
    this.exposure = S.exp;
    this.cur = { key: A.key, P, trash, yard, ships, anim, air, libP: A.libP, lights: useL, base: useL.map(l => l.c) };
    this.home(true); this.t0 = this.time; this.camPath = null; this.drop = 1;
  }

  // ---- camera
  home(snap) {
    const s = this.cur?.P.side || 1, tall = this.gfx.w < this.gfx.h;
    Object.assign(this.goal, { yaw: s * 0.42, pitch: 0.05, dist: tall ? 44 : 31, ty: 4 }, this.cur?.P.d.cam || {});
    if (snap) Object.assign(this.view, this.goal);
  }
  orbit(dx, dy) { const g = this.goal, k = T.siteDragRadPerPx; g.yaw -= dx * k; g.pitch = Math.max(T.sitePitchMin, Math.min(T.sitePitchMax, g.pitch + dy * k * 0.8)); this.clampGoal(); this.touched = this.time; }
  fling(vx, vy) { this.spin = { x: Math.max(-900, Math.min(900, vx)), y: Math.max(-500, Math.min(500, vy)) }; }
  hold() { this.spin = null; }
  zoom(f) { this.spin = null; this.goal.dist *= f; this.clampGoal(); this.touched = this.time; }
  clampGoal() { const g = this.goal, h = (this.cur?.P.side || 1) * 0.42; g.dist = Math.max(T.siteMinDist, Math.min(T.siteMaxDist, g.dist)); g.yaw = Math.max(h - T.siteYawRange, Math.min(h + T.siteYawRange, g.yaw)); }

  update(dt) {
    const C = this.cur; if (!C) return;
    this.time += dt; const t = this.time - this.t0; this.light.u.uTime.value = this.time;
    for (const a of C.anim) a.material.uniforms.uTime.value = this.time;
    for (const s of C.ships) {
      const d = s.userData; if (d.landed) continue;
      const run = ((t * d.speed + d.ph) % 1200) - 600; // along its heading, wrapping out of sight
      s.position.set(d.x - Math.sin(d.r) * run, d.y, d.z - Math.cos(d.r) * run);
      for (const c of s.children) if (c.material.uniforms.uA) c.material.uniforms.uTime.value = this.time;
    }
    C.lights.forEach((l, i) => { if (l.kind === 'fire' || l.kind === 'flare') { const f = .8 + .2 * Math.sin(this.time * 11 + i) * Math.sin(this.time * 7.3 + i * 2); l.c = mul(C.base[i], f); } });
    this.light.setLights(C.lights);

    const c = this.cam, v = this.view, g = this.goal; c.aspect = this.gfx.w / this.gfx.h; c.fov = c.aspect < 1 ? 62 : 46;
    if (this.camPath) this.camPath(c, t);
    else {
      const k = 1 - Math.exp(-T.camSmoothK * dt);
      if (this.spin) { const s = this.spin, f = Math.exp(-T.camInertiaDecay * dt); this.orbit(s.x * dt, s.y * dt); s.x *= f; s.y *= f; if (Math.abs(s.x) + Math.abs(s.y) < 5) this.spin = null; }
      for (const key in v) v[key] += (g[key] - v[key]) * k;
      this.drop = Math.max(0, this.drop - dt / T.siteDropSec);
      const e = this.drop * this.drop * (3 - 2 * this.drop) * this.motion;
      const idle = this.touched !== undefined && this.time - this.touched < 6 ? 0 : 1; this.idle = (this.idle ?? 1) + (idle - (this.idle ?? 1)) * (1 - Math.exp(-dt));
      this.lookS = (this.lookS || 0) + (this.look.x - (this.lookS || 0)) * (1 - Math.exp(-3 * dt));
      const yaw = v.yaw + (Math.sin(t * 0.07) * 0.22 * this.idle + this.lookS * 0.05) * this.motion + e * 0.5 * C.P.side;
      const pitch = v.pitch + e * 0.5, dist = v.dist * (this.pull || 1) * (1 + e * 0.8), cp = Math.cos(pitch);
      c.position.set(Math.sin(yaw) * cp * dist, Math.max(1.2, v.ty + Math.sin(pitch) * dist), Math.cos(yaw) * cp * dist);
      c.lookAt(0, v.ty + 2.5 * Math.max(0, 1 - v.pitch * 2), 0);
    }
    if (this.offsetX || this.offsetY) c.setViewOffset(this.gfx.w, this.gfx.h, this.offsetX, this.offsetY, this.gfx.w, this.gfx.h); else c.clearViewOffset();
    c.updateProjectionMatrix(); c.updateMatrixWorld();
    this.fx.focus = this.focus || v.dist * (this.pull || 1) * 0.85;
    // close in, the lens opens up; far off, everything holds focus
    this.fx.aperture = this.aperture ?? 0.12 + 0.9 * Math.max(0, 1 - this.fx.focus / 32) ** 1.5;
    if (C.air) C.air.material.uniforms.uScale.value = this.gfx.ph / (2 * Math.tan(c.fov * Math.PI / 360));
    this.light.sync(c);
  }
  render() {
    if (!this.cur) return;
    if (this.shadow && this.shadowDirty > 0) { this.shadow.render(this.scene); this.shadowDirty--; }
    aimSky(this.dome, this.cam); this.gfx.pass(this.dome, this.gfx.rt); this.gfx.draw(this.scene, this.cam);
    this.gfx.fx = this.fx;
  }
}
const UP = new THREE.Vector3(0, 1, 0);
