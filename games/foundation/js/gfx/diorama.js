// Close sets for two set pieces, built from Blender models (tests/foundation/art/props.py)
// and lit like every other solid scene: Ponyets's transmuter in an Askonian hall,
// and the lounge of the Far Star replayed by Mallow's Visual Record.
import * as THREE from './three.js';
import { tex, loadPack, U, fsMat, ADD } from './core.js';
import { Env, Shadow, loadSky, skyRot, sunDir } from './env.js';
import { Library, Materials, Decals, Shells, Lighting, surface, variant, geometry, instances, solid, prepare } from './pbr.js';
import { loadFigures, figureMaterial, figure } from './figures.js';
import { rng } from '../../core/galaxy.js';
import { GLINT } from '../../core/trials.js';
import { defaultFx } from './post.js';
import { motes, halos } from './outdoor.js';
import { flare } from './ships.js';

const mul = (c, k) => c.map(v => v * k), mixc = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v)), ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };
const CARVE = { stone: .04, floor: .02, wall: .07, metal: .012, dark: .006, paint: .008, paint2: .008, wood: .008 };
const V3 = (a) => new THREE.Vector3(...a);

let PACK = null;
function load() {
  return PACK ||= loadPack('props').then(pk => {
    const cache = {};
    return { pk, get(name) {
      return cache[name] ||= prepare(pk.models[name], { depth: s => CARVE[pk.slots[s]] || 0, least: 0.004, seed: name.length * 5 + name.charCodeAt(1) });
    } };
  }).catch(e => { PACK = null; throw e; });
}

// Crackling arcs between the cathode and the anode.
function arcs(top, bottom, r, n = 7) {
  const seg = 10, pos = new Float32Array(n * seg * 6), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ ...ADD, color: new THREE.Color(1, 1, 1) }));
  l.frustumCulled = false; l.renderOrder = 4;
  const R = rng(9);
  l.userData.strike = (k, col) => {
    l.visible = k > 0.05; if (!l.visible) return;
    l.material.color.setRGB(col[0] * 6 * k, col[1] * 6 * k, col[2] * 6 * k);
    let o = 0;
    for (let i = 0; i < n; i++) {
      const a = R() * 6.283, rr = r * (0.3 + R() * 0.7), ex = Math.cos(a) * rr, ez = Math.sin(a) * rr, live = R() < 0.3 + k;
      let px = top.x, py = top.y, pz = top.z;
      for (let s = 1; s <= seg; s++) {
        const t = s / seg, j = 0.05 * Math.sin(t * Math.PI);
        const x = top.x + ex * t + (R() - .5) * j, y = top.y + (bottom - top.y) * t, z = top.z + ez * t + (R() - .5) * j;
        pos.set(live ? [px, py, pz, x, y, z] : [0, 0, 0, 0, 0, 0], o); o += 6; px = x; py = y; pz = z;
      }
    }
    g.attributes.position.needsUpdate = true;
  };
  return l;
}

// The quartz of the chamber: a faint skin, brighter at grazing angles.
function quartz(r, h) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 40, 1, true), new THREE.ShaderMaterial({ ...ADD, side: THREE.DoubleSide, uniforms: { uC: U(new THREE.Vector3(.5, .6, 1)), uA: U(0) },
    vertexShader: `varying vec3 vN,vV; varying float vY; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalMatrix*normal; vV=-mv.xyz; vY=uv.y; gl_Position=projectionMatrix*mv; }`,
    fragmentShader: `uniform vec3 uC; uniform float uA; varying vec3 vN,vV; varying float vY; void main(){ vec3 n=normalize(vN); float f=pow(1.-abs(dot(n,normalize(vV))),3.);
      float streak=pow(max(dot(n,normalize(vec3(-.6,.2,.75))),0.),60.)*.5;
      gl_FragColor=vec4(vec3(.5,.55,.6)*(f*.25+streak)+uC*uA*(f*1.5+.12*(1.-vY)),1.); }` }));
  m.renderOrder = 3; return m;
}

// The sign hidden on the missionary's hand.
function letters() {
  const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 256, 128); x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '600 112px Plex, monospace';
  x.shadowColor = '#fff'; x.shadowBlur = 10; x.fillStyle = 'rgba(255,255,255,.3)'; x.fillText('KSP', 128, 68);
  x.shadowBlur = 0; x.fillStyle = x.strokeStyle = '#fff'; x.lineWidth = 5; x.strokeText('KSP', 128, 68); x.fillText('KSP', 128, 68);
  return new THREE.CanvasTexture(c);
}

const SETS = {
  gold: { layers: ['hull', 'trim', 'stone', 'blocks', 'paving', 'cloth', 'rock'], sky: 'gold' },
  record: { layers: ['hull', 'trim', 'cloth', 'rock', 'paving'], sky: 'night' },
};

export class DioramaView {
  constructor(gfx) {
    this.gfx = gfx; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(38, 1, 0.05, 200);
    this.time = 0; this.look = { x: 0, y: 0 }; this.motion = 1; this.offsetX = 0; this.offsetY = 0; this.room = { w: 1, h: 1 };
    this.fx = Object.assign(defaultFx(), { cam: this.cam }); this.state = {};
  }
  reset() { this.want = (this.want || 0) + 1; this.asked = null; this.clear(); this.env?.dispose(); this.shadow?.dispose(); this.env = this.shadow = null; }
  clear() { if (!this.cur) return; for (const o of this.cur.trash) o.dispose(); this.scene.clear(); this.cur = null; }

  async show(name) {
    const id = this.want = (this.want || 0) + 1;
    if (this.cur?.name === name) return;
    const S = SETS[name]; this.asked = name;
    const lib = new Library(this.gfx, S.layers, Math.min(this.gfx.q.tex, 1024));
    let got;
    try { got = await Promise.all([load(), loadSky(S.sky), tex('noise.webp', { srgb: false, repeat: true }), loadFigures(), lib.load()]); }
    catch (e) { lib.dispose(); if (id === this.want) this.asked = null; throw e; }
    const [kit, sky, noise, folk] = got;
    if (id !== this.want) { lib.dispose(); return; }
    this.asked = null;
    this.clear();
    const gfx = this.gfx, q = gfx.q, trash = [lib], keep = o => (trash.push(o), o);
    if (!this.env) { this.env = new Env(gfx); this.shadow = q.shadow ? new Shadow(gfx, q.shadow) : null; }
    const L = this.light = new Lighting(gfx, this.env, this.shadow);
    const M = keep(new Materials(lib, 48)), D = keep(new Decals(32)), shells = keep(new Shells(2048));
    const C = this.cur = { name, trash, keep, kit, folk, M, D, shells, L, sky, noise, geos: {}, R: rng(21) };
    C.base = keep(surface(gfx, L, { mats: M, shells, decals: D, age: 0.6 }));
    C.plain = keep(surface(gfx, L, { mats: M, shells, decals: D, age: 0.6, defines: { POM: 0, SELF: 0 } }));
    this.state = {}; this.t0 = this.time; this.zoom = 0; this.camPath = null;
    this[name](C);
    this.dirty = 2;
  }
  geo(name, dec) {
    const C = this.cur, k = name + (dec || '');
    return C.geos[k] ||= C.keep(geometry(C.kit.get(name), C.shells, { mat: s => C.M.id(C.kit.pk.slots[s]), dec }));
  }
  put(name, x = 0, y = 0, z = 0, r = 0, s = 1, o = {}) {
    const m = solid(this.geo(name, o.dec), o.mat || this.cur.base, o.cast ?? true);
    m.position.set(x, y, z); m.rotation.y = r; m.scale.setScalar(s); this.scene.add(m); return m;
  }
  many(name, list) {
    if (!list.length) return;
    const m4 = new THREE.Matrix4(), qt = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
    const mesh = instances(this.geo(name), this.cur.base, list.map(([x, y, z, r, s = 1, t = 1], i) => ({ m: m4.compose(new THREE.Vector3(x, y, z), qt.setFromAxisAngle(up, r), new THREE.Vector3(s, s, s)).clone(), tint: [t, t, t], seed: (i * .618) % 1 })));
    this.cur.keep(mesh); this.scene.add(mesh);
  }
  own(set) { return this.cur.keep(variant(this.cur.base, set)); }
  add(o) { this.cur.keep(o.geometry); this.cur.keep(o.material); if (o.userData.tex) this.cur.keep(o.userData.tex); this.scene.add(o); return o; }
  person(name, o) {
    const C = this.cur, f = figure(C.folk.figs[name], C.keep(figureMaterial(this.gfx, C.L, C.folk, o)));
    C.keep(f.geo); this.scene.add(f.mesh); return f;
  }
  backdrop(top, low) {
    return this.back = this.cur.keep(fsMat(`uniform vec3 a,b; void main(){ gl_FragColor=vec4(mix(b,a,smoothstep(.2,.9,vUv.y)),0.); }`, { a: U(V3(top)), b: U(V3(low)) }));
  }
  common(M, k = 1, detail = .7) {
    const metal = { tex: 'hull', tile: 1.2 * k, depth: .012, wear: .7, wearWidth: .025, imperf: .9, detail, bump: .4 + detail * .6 };
    M.add('metal', { ...metal, base: [.36, .36, .37], metal: .8, rough: .9 });
    M.add('dark', { ...metal, tile: .8 * k, depth: .006, base: [.07, .07, .075], metal: 1, rough: .9 });
    M.add('trim', { tex: 'trim', tile: .6, depth: 0, base: [.6, .6, .62], metal: 1, rough: .6, wear: 0, imperf: .9 });
    M.add('copper', { tex: 'trim', tile: .5, depth: 0, base: [.85, .45, .28], metal: 1, rough: .65, wear: 0, imperf: .8 });
    M.add('gold', { tex: 'trim', tile: .8, depth: 0, base: [1, .72, .36], metal: 1, rough: .55, wear: 0, imperf: .6, weather: .4 });
    M.add('wood', { tex: 'rock', tile: .8, depth: .006, base: [.22, .12, .06], detail: .5, under: [.3, .2, .12], underMetal: 0, underRough: .7, wear: .3, wearWidth: .03 });
    M.add('ceramic', { base: [.62, .58, .5], roughAdd: .25, bump: 0, wear: 0, weather: .2, imperf: .3, sss: [1, .8, .6, .3] });
    return metal;
  }

  // ------------------------------------------------------------ iron into gold
  gold(C) {
    const { M, D, L, R } = C, u = L.u, q = this.gfx.q;
    const sun = sunDir(-Math.PI / 2 - 0.55, 0.42), sunC = [10, 6.6, 3.6];
    this.env.build({ src: C.sky, ground: true, rot: skyRot(-2), gain: [.42, .34, .3], floor: [.1, .07, .05], sun, glow: [1.2, .8, .4] });
    u.uSunD.value.copy(sun); u.uSunC.value.set(...sunC); u.uAmb.value.setScalar(.5);
    u.uBounceD.value.set(.3, -1, .2).normalize(); u.uBounceC.value.set(.16, .1, .06);
    u.uRimD.value.set(.6, .4, -.7).normalize(); u.uRimC.value.set(.9, .6, .35);
    u.uGrime.value.set(.4, .34, .28, .6); u.uDust.value.set(.4, .33, .25, .12);
    this.backdrop([1.6, 1.2, .9], [2.6, 1.7, 1]);

    const metal = this.common(M);
    const st = c => ({ under: mul(c, 1.25), underMetal: 0, underRough: .8, wear: .35, wearWidth: .08 });
    M.add('stone', { tex: 'stone', base: [.42, .36, .28], tile: 2.5, depth: .03, detail: .8, ...st([.42, .36, .28]), sss: [1, .8, .6, .15] });
    M.add('floor', { tex: 'paving', base: [.3, .26, .22], tile: 4, depth: .02, wear: 0, rough: .8 });
    M.add('wall', { tex: 'blocks', base: [.4, .33, .25], tile: 3.5, depth: .07, detail: .8, ...st([.4, .33, .25]) });
    M.add('paint', { ...metal, tile: .9, depth: .008, base: [.42, .16, .06], metal: 0, rough: .85, detail: .5, wear: 1 });
    M.add('paint2', { ...metal, tile: .9, depth: .008, base: [.14, .24, .24], metal: 0, rough: .85, detail: .5, wear: 1 });
    M.add('lamp', { kind: 'glow', col: [1, .5, .18], emit: 6 });
    M.add('coil', { kind: 'glow', col: [.45, .65, 1], emit: 8 });
    M.add('anode', { kind: 'glow', col: [.5, .6, 1], emit: 6 });
    M.add('screen', { kind: 'glow', col: [.4, 1, .6], emit: 2.5 });
    M.add('cloth', { tex: 'cloth', tile: .6, depth: 0, base: [.35, .05, .04], wear: 0, coat: .6 });
    M.add('drape', { tex: 'cloth', tile: 1.2, depth: 0, base: [.3, .06, .05], wear: 0, coat: .7, sss: [1, .4, .3, .6], through: 1 });
    M.add('iron', { tex: 'trim', tile: .3, depth: 0, base: [.2, .19, .19], metal: 1, rough: 1.1, roughAdd: .1, wear: 0, imperf: 1 });
    C.charge = M.add('charge', { tex: 'trim', tile: .25, depth: 0, col: [.22, .2, .2], metal: 1, rough: .9, wear: 0, imperf: .7, weather: 0 });

    const F = [0, 0, 1], UP = [0, 1, 0], ink = { a: [.85, .8, .7], rough: .5, worn: .5, depth: .06 };
    const d0 = D.n;
    D.add('hazard', [-.27, .46, .46], F, UP, [.4, .2], { a: [.8, .55, .05], b: [.03, .03, .03], depth: .02, worn: .5 });
    D.add('atom', [-.74, .38, .04], F, UP, .16, { ...ink, a: [.05, .05, .05] });
    D.add('num', [.58, .35, -.1], [1, 0, 0], UP, .3, { ...ink, depth: .3 });
    D.add('foundation', [.7, .32, .2], F, UP, .16, { ...ink, a: [.9, .85, .7], b: [.95, .7, .25] });
    D.add('cargo', [2.35, .2, .05], F, UP, .3, ink);
    D.add('scorch', [0, .64, -.02], UP, [0, 0, -1], 1.1, { alpha: .7, depth: .05, rough: .9 });
    const dec = [d0, D.n - d0];
    const h0 = D.n;
    D.add('oil', [.6, 0, .3], UP, [0, 0, -1], 1.6, { alpha: .6, depth: .1, rough: .3 });
    D.add('crack', [-1.6, 0, .8], UP, [1, 0, 0], 1.8, { alpha: .7, depth: .1, rough: .9 });
    D.add('crack', [1.5, 0, -1.4], UP, [0, 0, 1], 1.5, { alpha: .6, depth: .1, rough: .9 });

    this.put('hall', 0, 0, 0, 0, 1, { dec: [h0, D.n - h0] });
    C.machine = this.put('transmuter', 0, 0, 0, 0, 1, { dec, mat: this.own({ uPower: .1 }) });
    const A = V3(C.kit.pk.models.transmuter.anode); C.A = A;
    const cm = C.keep(variant(C.plain, {}));
    const cg = C.keep(geometry(C.kit.get('buckle'), C.shells, { mat: () => C.charge }));
    C.buckles = [[-.08, .05, .4], [.09, -.06, -.5]].map(([x, z, r]) => { const b = solid(cg, cm); b.position.set(A.x + x, A.y + .002, A.z + z); b.rotation.y = r; b.scale.setScalar(1.15); this.scene.add(b); return b; });
    C.glass = this.add(quartz(.33, .74)); C.glass.position.set(A.x, 1.09, A.z);
    C.arcs = this.add(arcs(new THREE.Vector3(A.x, 1.3, A.z), A.y + .01, .2, q.motes ? 8 : 4));
    C.glow = this.add(flare([.5, .65, 1], .7)); C.glow.position.set(A.x, A.y + .15, A.z);

    // the watching council and the trader's clutter
    const fires = [[-3.6, -2.6], [3.6, -2.6]];
    for (const [x, z] of fires) this.put('brazier', x, -.2, z, R() * 3);
    C.halo = this.add(halos(fires.map(([x, z]) => ({ p: [x, 1.1, z], s: 1.1, c: [.5, .25, .08] }))));
    for (const [x, z, s] of [[-2.3, -4.1, 1], [-1.5, -4.5, .96], [1.6, -4.4, 1.02], [2.5, -4.0, .98], [-3.1, -3.7, 1]]) {
      const f = this.person('elder', { tint: [.7 + R() * .6, .6 + R() * .4, .6 + R() * .5] });
      f.mesh.position.set(x, -.2, z); f.mesh.rotation.y = Math.atan2(-x, -z); f.mesh.scale.setScalar(s);
    }
    const n = Math.round(4 + 8 * q.clutter), urns = [], ing = [];
    for (let i = 0; i < n; i++) { const a = Math.PI * (1.05 + R() * .9), r = 4.2 + R() * 1.6, x = Math.cos(a) * r * 1.5, z = Math.sin(a) * r; if (Math.abs(x) > 3.4 || z < -4.8) urns.push([x, -.2, Math.max(z, -5.8), R() * 6, .8 + R() * .7, .6 + R() * .5]); }
    for (let i = 0; i < 2 + Math.round(4 * q.clutter); i++) ing.push([-1.5 - R() * .8, 0, .2 + (i - 2) * .42 + R() * .1, R() * 3, 1, .8 + R() * .4]);
    this.many('urn', urns); this.many('ingots', ing);
    this.put('toolbox', 1.25, 0, .75, -.5); this.put('spool', 1.5, 0, -1.1, 1);
    C.air = q.motes ? this.add(motes(q.motes * 2, { color: [1, .8, .55], size: .006, fall: -.02, wind: [.05, .03], box: 8, glow: 1.2 })) : null;

    this.shadow?.fit(new THREE.Vector3(0, 1.5, -1), 7, sun, 14);
    Object.assign(this.fx, defaultFx(), { cam: this.cam, light: L, noise: C.noise, ao: 1, aoRadius: .35, contact: .6, contactLen: .12,
      fog: .04, fogFall: .05, fogStart: 4, fogTint: [.05, .035, .025], fogSky: 0, fogMax: .7, fogSun: .01, fogSkyDist: 30,
      vol: .016, volReach: 16, volG: .55, volFall: 0, aperture: 1.1, maxBlur: .01, near: .6 });
    this.exposure = .7; C.frame = { at: new THREE.Vector3(.1, 1.05, 0), w: 2.9, h: 2.5, yaw: .32, pitch: .2, narrow: { at: new THREE.Vector3(0, 1.05, 0), w: 2.1, h: 2.5 } };
    C.lights = [{ p: [A.x, A.y + .25, A.z + .1], r: 5, c: [0, 0, 0] }, { p: [-1.6, 1.8, 2.4], r: 7, c: [5, 3.6, 2.4] }, { p: [-3.6, 1.4, -2.6], r: 6, c: [8, 4, 1.4] }, { p: [3.6, 1.4, -2.6], r: 6, c: [8, 4, 1.4] }, { p: [1, .1, 1.5], r: 4, c: [1.2, .8, .5], soft: 1 }];
    C.tick = 0; C.pw = 0;
  }
  stepGold(dt) {
    const C = this.cur, s = this.state, fill = s.fill || 0, pw = s.power || 0, hot = s.burn || 0;
    C.pw += ((s.live ? pw : .08) - C.pw) * (1 - Math.exp(-10 * dt)); if (!dt) C.pw = s.live ? pw : .08;
    const k = s.won ? 0 : C.pw, col = mixc(mixc([.45, .62, 1], [1, .7, .3], fill * .6), [1, .25, .1], hot);
    const fl = .85 + .15 * Math.sin(this.time * 40) * Math.sin(this.time * 23) * (this.calm ? 0 : 1);
    C.machine.material.uniforms.uPower.value = s.won ? .05 : .12 + k * 1.1 * fl;
    // iron warms through to gold
    const d = C.M.t.data, o = C.charge * 32, c = mixc([.2, .19, .19], [1, .66, .22], ease(fill * 1.1));
    d[o] = c[0] / .614; d[o + 1] = c[1] / .614; d[o + 2] = c[2] / .614; d[o + 6] = 1.1 - fill * .6; d[o + 14] = k * .2 + (s.won ? .12 : 0); C.M.t.tex.needsUpdate = true;
    C.glass.material.uniforms.uC.value.set(...col); C.glass.material.uniforms.uA.value = k * .8;
    C.glow.material.uniforms.uC.value.setRGB(...col); C.glow.material.uniforms.uA.value = k * .35 * fl + (s.won ? .12 : 0);
    if (s.won) C.glow.material.uniforms.uC.value.setRGB(1, .75, .35);
    if (k <= .25) C.arcs.visible = false;
    else if ((C.tick -= dt) <= 0) { C.tick = this.calm ? .5 : .06; C.arcs.userData.strike(k, col); }
    C.lights[0].c = s.won ? [2.4, 1.7, .8] : mul(col, 5 * k * fl);
    const shake = s.live && !s.won ? k * .003 * this.motion : 0;
    C.machine.position.x = Math.sin(this.time * 70) * shake;
    this.zoom += ((s.won ? 1 : 0) - this.zoom) * (dt ? 1 - Math.exp(-2 * dt) : 1);
  }

  // ------------------------------------------------------------ the Visual Record
  record(C) {
    const { M, D, L, R, keep } = C, u = L.u, q = this.gfx.q;
    const sun = sunDir(Math.PI * .7, .95), sunC = [2.2, 2.1, 3.4];
    this.env.build({ src: C.sky, ground: true, rot: skyRot(1), gain: [.3, .28, .45], floor: [.04, .03, .08], sun, glow: [.3, .25, .6] });
    u.uSunD.value.copy(sun); u.uSunC.value.set(...sunC); u.uAmb.value.setScalar(.45);
    u.uBounceD.value.set(0, -1, 0); u.uBounceC.value.set(.08, .06, .16);
    u.uRimD.value.set(-.3, .5, -1).normalize(); u.uRimC.value.set(.5, .45, 1.2);
    u.uGrime.value.set(.4, .38, .4, .5);
    this.backdrop([.004, .004, .012], [.02, .015, .04]);

    const metal = this.common(M, 3, .35);
    M.add('stone', { tex: 'paving', base: [.08, .08, .1], tile: 5, depth: 0, wear: 0, rough: .6 });
    M.add('floor', { tex: 'hull', base: [.1, .1, .12], tile: 5, depth: .012, metal: .6, wear: 0, rough: .8, detail: .4, bump: .6 });
    M.add('paint', { ...metal, tile: 3, depth: .01, base: [.26, .26, .27], metal: 0, wear: .8 });
    M.add('paint2', { ...metal, tile: 3, depth: .01, base: [.24, .13, .07], metal: 0, wear: .8 });
    M.add('lamp', { kind: 'glow', col: [1, .8, .55], emit: 5 });
    M.add('coil', { kind: 'glow', col: [1, .3, .2], emit: 5 });
    M.add('screen', { kind: 'glow', col: [.4, .35, 1], emit: .7 });
    M.add('drape', { tex: 'cloth', tile: .8, depth: 0, base: [.12, .14, .2], wear: 0, coat: .7, sss: [.6, .6, 1, .4], through: .6 });
    M.add('seat', { tex: 'cloth', tile: .5, depth: 0, base: [.2, .12, .08], wear: 0, coat: .5 });

    const UP = [0, 1, 0], d0 = D.n, wall = (deg, y) => { const a = deg * Math.PI / 180; return { p: [3.52 * Math.cos(a), y, -3.52 * Math.sin(a)], n: [-Math.cos(a), 0, Math.sin(a)] }; };
    let w = wall(107.5, 1.7); D.add('farstar', w.p, w.n, UP, .8, { a: [.85, .85, .8], b: [.95, .7, .25], depth: .1, worn: .4 });
    w = wall(125, 1.7); D.add('num', w.p, w.n, UP, .6, { a: [.1, .1, .1], depth: .1, worn: .4 });
    w = wall(37.5, 1.7); D.add('foundation', w.p, w.n, UP, .6, { a: [.85, .85, .8], b: [.95, .7, .25], depth: .1, worn: .4 });
    w = wall(72.5, .5); D.add('hazard', w.p, w.n, UP, [.9, .45], { a: [.8, .55, .05], b: [.03, .03, .03], depth: .1, worn: .5 });
    const dec = [d0, D.n - d0], f0 = D.n;
    D.add('scorch', [.6, 0, .4], UP, [0, 0, -1], 1.4, { alpha: .5, depth: .05, rough: .9 });
    D.add('lane', [1.6, 0, -1.6], UP, [-.5, 0, .86], [.8, 1.6], { a: [.8, .6, .1], depth: .05, worn: .6, alpha: .6 });
    this.put('projector', 0, 0, 0, 0, 1, { dec: [f0, D.n - f0] });
    this.put('lounge', 0, 0, 0, 0, 1, { dec });
    const onWall = (deg, r, y) => { const a = deg * Math.PI / 180; return [r * Math.cos(a), y, -r * Math.sin(a), a - Math.PI / 2]; };
    const [lx, ly, lz, lr] = onWall(142.5, 3.52, 2.25); this.put('wallamp', lx, ly, lz, lr);
    C.lamp = new THREE.Vector3(lx * .97, ly, lz * .97);
    let p = onWall(142, 3.1, 0); this.put('locker', ...p);
    p = onWall(90, 3.1, 0); this.put('console', ...p);
    this.put('table', -1.9, 0, -1.5); this.put('chair', -2.6, 0, -1.0, 2.2); this.put('chair', -1.5, 0, -2.3, -.3);
    const cases = []; for (let i = 0; i < 1 + Math.round(4 * q.clutter); i++) { const [x, , z, r] = onWall(24 + i * 9 + R() * 4, 3.05 - (i % 2) * .1, 0); cases.push([x, i === 4 ? .4 : 0, z, r + R() * .5, .8 + R() * .3, .8 + R() * .3]); }
    if (cases[4]) { cases[4][0] = cases[0][0]; cases[4][2] = cases[0][2]; }
    this.many('case', cases);

    // who stands where, and how each moves through the recording
    const cast = (name, set, from, to, face, keys) => ({ f: this.person(name, set), from, to, face, keys });
    C.cast = {
      mallow: cast('mallow', {}, [-1.3, .5], [-1.0, .4], [.8, .2], [0, .3, .55, 1]),
      parma: cast('parma', { mark: keep(letters()), markC: [.25, .6, 2.2] }, [1.7, -2.2], [.75, .15], [-.6, 3], [0, .4, GLINT, 1]),
      officer: cast('officer', {}, [2.9, -.2], [2.15, .75], [.6, .1], [0, .35, GLINT, 1]),
      officer2: cast('officer', {}, [1.9, -2.8], [-.1, -1.3], [.8, .3], [.1, .45, .75, 1]),
      twer: cast('twer', {}, [-2.2, -.3], [-1.75, -.35], [.5, .2], [0, .3, .6, 1]),
    };
    C.gun = this.put('blaster', 0, 0, 0, 0, 1, { mat: C.plain });
    C.badge = this.put('badge', 0, 0, 0, 0, 1.3, { mat: C.plain, cast: false });
    C.glint = this.add(flare([.55, .75, 1], .3)); C.glint.material.depthTest = false; C.glint.renderOrder = 6;
    C.air = q.motes ? this.add(motes(q.motes, { color: [.6, .6, 1], size: .008, fall: -.03, wind: [.03, .02], box: 10, glow: 1 })) : null;
    this.shadow?.fit(new THREE.Vector3(0, 1, -.5), 4.6, sun, 8);
    Object.assign(this.fx, defaultFx(), { cam: this.cam, light: L, noise: C.noise, ao: 1, aoRadius: .5, contact: .6, contactLen: .15,
      fog: .05, fogFall: 0, fogStart: 7, fogTint: [.015, .012, .035], fogSky: 0, fogMax: .8, fogSun: 0, fogSkyDist: 40,
      vol: .006, volReach: 14, volG: .4, volFall: 0, volCol: [.7, .6, 1], aperture: .5, maxBlur: .01, near: .5 });
    this.exposure = .85; C.frame = { at: new THREE.Vector3(.3, 1.15, -.2), w: 5.2, h: 2.7, yaw: .08, pitch: .13, narrow: { at: new THREE.Vector3(.45, 1.2, 0), w: 3.1, h: 2.6 } };
    C.lights = [{ p: [1.5, 2.4, 3.2], r: 9, c: [2.2, 2.2, 3.2] }, { p: [0, 1, 0], r: 1.6, c: [0, 0, 0] }, { p: [C.lamp.x * .85, 2.2, C.lamp.z * .85], r: 5, c: [5, 3.6, 2.2] }, { p: [0, .2, -1], r: 5, c: [.6, .5, 1.4], soft: 1 }];
    C.pos = -1;
    // where each clue lies in the frozen frame
    this.arrange(GLINT);
    C.clues = { hand: C.cast.parma.f.mark('hand'), face: C.cast.parma.f.mark('face'), gun: C.cast.mallow.f.mark('gun'), lamp: C.lamp.clone(), badge: C.cast.officer.f.mark('badge') };
    const o = C.cast.parma.f.dir('out'); C.face = Math.atan2(o.x, o.z);
  }
  arrange(t) {
    const C = this.cur;
    for (const k in C.cast) {
      const c = C.cast[k], K = c.keys, m = ease(t / K[2]);
      let x = 0; for (let i = 0; i < 3; i++) if (t >= K[i]) x = i + clamp((t - K[i]) / (K[i + 1] - K[i]));
      const px = c.from[0] + (c.to[0] - c.from[0]) * m, pz = c.from[1] + (c.to[1] - c.from[1]) * m;
      c.f.mesh.position.set(px, 0, pz); c.f.mesh.rotation.y = Math.atan2(c.face[0] - px, c.face[1] - pz); c.f.mesh.updateMatrixWorld(true); c.f.pose(x);
    }
    const M = C.cast.mallow.f, g = M.mark('gun', _a), a = M.mark('aim', _b);
    C.gun.position.copy(g); C.gun.lookAt(a);
    const O = C.cast.officer.f; O.mark('badge', C.badge.position); C.badge.rotation.y = O.mesh.rotation.y;
  }
  stepRecord(dt) {
    const C = this.cur, s = this.state, t = s.pos ?? GLINT;
    if (t !== C.pos) { C.pos = t; this.arrange(t); this.dirty = 1; }
    this.zoom += ((s.won ? 1 : 0) - this.zoom) * (dt ? 1 - Math.exp(-2.2 * dt) : 1);
    const g = s.won ? 1 : s.glint || 0, P = C.cast.parma.f, h = P.mark('hand', _a);
    C.glint.position.copy(h); C.glint.material.uniforms.uA.value = g * (1 - this.zoom * .9) * (.8 + .2 * Math.sin(this.time * 9));
    C.lights[1].p = [h.x, h.y, h.z + .15]; C.lights[1].c = mul([.5, .6, 1], g * 1.5);
    P.mesh.material.uniforms.uMark.value = ease(this.zoom * 1.5 - .4);
    C.lights[1].c = mul(C.lights[1].c, 1 - this.zoom * .8);
    this.fx.aperture = .5 + this.zoom * .6;
  }

  // ------------------------------------------------------------ camera
  // Distance at which the framed subject fills the room the panels leave free.
  fit(w, h) {
    const c = this.cam, t = Math.tan(c.fov * Math.PI / 360);
    return Math.max(h / 2 / (t * this.room.h), w / 2 / (t * c.aspect * this.room.w));
  }
  aim(c, zoom) {
    // In an upright frame, close in on what matters most.
    const F = this.cur.frame, n = ease((1.5 - this.room.w * c.aspect / this.room.h) / .6), at = _c.copy(F.at).lerp(F.narrow.at, n);
    let d = this.fit(F.w + (F.narrow.w - F.w) * n, F.h + (F.narrow.h - F.h) * n), yaw = F.yaw, pitch = F.pitch;
    if (this.cur.name === 'gold') {
      yaw += (Math.sin((this.time - this.t0) * .15) * .12 + this.look.x * .08) * this.motion;
      at.lerp(_a.copy(this.cur.A).setY(this.cur.A.y + .05), zoom); d += (this.fit(.75, .6) - d) * zoom; pitch += .3 * zoom; yaw *= 1 - zoom;
    } else if (zoom > 0) {
      const e = ease(zoom); at.lerp(this.cur.clues.hand, e); d = Math.exp(Math.log(d) + (Math.log(this.fit(.34, .3)) - Math.log(d)) * e); pitch *= 1 - e; yaw += (this.cur.face - yaw) * .7 * e;
    }
    c.position.set(at.x + Math.sin(yaw) * Math.cos(pitch) * d, at.y + Math.sin(pitch) * d, at.z + Math.cos(yaw) * Math.cos(pitch) * d);
    c.lookAt(at); return d;
  }
  lens(c) {
    const { w, h } = this.gfx; c.aspect = w / h; c.fov = 38;
    if (this.offsetX || this.offsetY) c.setViewOffset(w, h, this.offsetX, this.offsetY, w, h); else c.clearViewOffset();
    c.updateProjectionMatrix();
  }
  // Screen positions of the clues as the unzoomed camera sees them.
  clues() {
    if (this.cur?.name !== 'record') return null;
    const c = this.still ||= new THREE.PerspectiveCamera(); this.lens(c); this.aim(c, 0); c.updateMatrixWorld();
    return Object.fromEntries(Object.entries(this.cur.clues).map(([k, v]) => [k, this.project(v, c)]));
  }
  project(v, c = this.cam) { _a.copy(v).project(c); return [(_a.x * .5 + .5) * this.gfx.w, (-_a.y * .5 + .5) * this.gfx.h]; }

  update(dt) {
    const C = this.cur; if (!C) return;
    this.time += dt; this.light.u.uTime.value = this.time;
    if (C.name === 'gold') this.stepGold(dt); else this.stepRecord(dt);
    this.light.setLights(C.lights);
    const c = this.cam; this.lens(c);
    let d = this.aim(c, this.zoom);
    if (this.camPath) { this.camPath(c, this.time - this.t0); d = this.focus || d; }
    c.updateMatrixWorld(); this.fx.focus = d;
    if (C.air) { C.air.material.uniforms.uTime.value = this.time; C.air.material.uniforms.uScale.value = this.gfx.ph / (2 * Math.tan(c.fov * Math.PI / 360)); }
    this.light.sync(c);
  }
  render() {
    if (!this.cur) return;
    if (this.shadow && this.dirty > 0) { this.shadow.render(this.scene); this.dirty--; }
    this.gfx.pass(this.back, this.gfx.rt); this.gfx.draw(this.scene, this.cam);
    this.gfx.fx = this.fx;
  }
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
