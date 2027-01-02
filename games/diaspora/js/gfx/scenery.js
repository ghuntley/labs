// Turns a layout into lit geometry, and keeps the moving parts of each place alive.
import * as THREE from './three.js';
import { model, instance, Batch, trimModels } from './kit.js';
import { material, U, noiseTexture } from './materials.js';
import { terrain, water, grass } from './ground.js';
import { sweep } from './assets.js';
import { toColor, paint, finish, flipInside, primGeometry } from './shapes.js';
import { Decals } from './decals.js';
import { cu, glowMat, solidMat, own, dispose, flare, makeStar, makePlanet, loadPlanetTex, makeGalaxy, points, Lines, webLines } from './glow.js';
import { pictures, pictureCell } from './pictures.js';
import { course } from '../engines.js';
import { rng, fbm, damp, lerp, clamp, smooth, TAU } from '../util.js';

const Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();
const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const col = c => new THREE.Color(c);
const KIT = { pigs: ['piglet', 'pigwing'], kites: ['kite'] };
const MATS = { tunnel: ['crag'], gorge: ['crag'], lava: ['lava'], torusfloor: ['gloss'] };
// Large shells that should not cast shadows over the people inside them.
const SHELL = new Set(['hall', 'heart', 'cabinroom', 'facility', 'dodeca', 'chamber', 'station', 'pinatubo', 'bighull', 'isle', 'courtyard', 'deck']);

// A tube following a flight course.
function courseTube(path, r, len, seg = 24, step = 20, bump = 0) {
  const n = Math.ceil((len + 200) / step), P = [], T = [], I = [];
  for (let i = 0; i <= n; i++) {
    const d = -200 + i * step, c = course(path, d);
    for (let j = 0; j <= seg; j++) {
      const a = j / seg * TAU, k = 1 + (bump ? (fbm(Math.cos(a) * 1.5 + d * 0.02, Math.sin(a) * 1.5, 5, 3) - 0.5) * bump : 0);
      P.push(c.x + Math.cos(a) * r * k, c.y + Math.sin(a) * r * k * 0.85, c.z); T.push(j / seg, d / 100);
    }
  }
  for (let i = 0; i < n; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + seg + 1; I.push(a, b, a + 1, a + 1, b, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setIndex(I); g.computeVertexNormals();
  return g;
}

export class Scenery {
  constructor(R, fx) { this.R = R; this.fx = fx; this.root = null; this.tagged = {}; this.tick = []; this.hooks = {}; this.lights = []; }

  dispose() {
    if (!this.root) return;
    dispose(this.root); this.root = null; this.tagged = {}; this.hooks = {}; this.tick = []; this.sliced = []; this.fx.clear(); this.R.setLights([]);
  }

  async setLook(env) {
    this.env = env;
    await this.R.setEnv(env);
    const G = this.R.post.grade;
    this.base = { fog: G.uFog.value.clone(), exp: env.exp ?? 1, sun: this.R.sun.intensity, hemi: this.R.hemi.intensity, env: this.R.scene.environmentIntensity, glow: U.uGlow.value, gain: G.uGain.value.clone() };
    this.fx.setWeather(env.weather);
  }

  async build(L, env, alive = () => true) {
    const R = this.R, q = R.q;
    const names = new Set(L.needs), mats = new Set();
    for (const it of L.items) (it.prim ? mats : names).add(it.m);
    if (L.flight) { names.add(L.flight.rock); if (L.flight.fleet) names.add(L.flight.fleet.m); }
    for (const e of L.extras) { for (const k of KIT[e.k] || []) names.add(k); for (const m of MATS[e.k] || []) mats.add(m); }
    trimModels(2, q.detail ? 160e6 : 60e6); sweep(q.detail ? 3 : 1);
    const [mods, mt] = await Promise.all([Promise.all([...names].map(async n => [n, await model(n)])), Promise.all([...mats].map(async n => [n, await material(n)]))]);
    const K = Object.fromEntries(mods), MT = Object.fromEntries(mt);
    const ground = L.terrain ? await terrain({ height: L.height, ...L.terrain }) : null;
    if (!alive()) { if (ground) dispose(ground); return false; }
    this.dispose();
    const root = new THREE.Group(), home = new THREE.Group(), air = new THREE.Group(); root.add(home, air);
    this.root = root; this.home = home; this.air = air; this.L = L; this.K = K; this.MT = MT; this.tick = []; this.tagged = {}; this.hooks = {}; this.sliced = []; this.flying = false;
    this.lights = L.lights.map(l => ({ ...l, pos: V3(l.x, l.y, l.z) }));
    await this.setLook(env);
    if (ground) home.add(ground);
    if (L.water) home.add(water({ ...L.water, R }));
    if (L.grass && q.grass) { const g = grass({ height: L.height, ...L.grass, density: (L.grass.density || 1) * q.grass }); if (g) home.add(g); }

    const groups = new Map(), r = rng(L.seed);
    const group = it => {
      const key = `${it.fly ? 'f' : 'h'}|${it.tag || ''}|${it.slice ?? ''}|${it.room && SHELL.has(it.m) ? 's' : ''}`;
      let g = groups.get(key);
      if (!g) {
        const o = new THREE.Group(); (it.fly ? air : home).add(o);
        g = { o, batch: new Batch(), shell: key.endsWith('s'), fly: it.fly }; groups.set(key, g);
        if (it.tag) (this.tagged[it.tag] ||= []).push(o);
        if (it.slice !== undefined) this.sliced.push({ o, slice: it.slice });
      }
      return g;
    };
    const counts = {}; for (const it of L.items) if (it.many) counts[it.m] = (counts[it.m] || 0) + 1;
    const decals = new Decals((x, z) => L.ground(x, z));
    for (const it of L.items) {
      if (it.many && !it.keep && (counts[it.m] > 30 || it.clutter) && r() > q.density) continue;
      E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); Q.setFromEuler(E);
      const G = group(it);
      if (it.anim) { this.animate(it, K[it.m], G.o); continue; }
      const m = new THREE.Matrix4().compose(V.set(it.x, it.y, it.z), Q, S.setScalar(it.s || 1));
      if (it.prim) { G.batch.add({ name: 'prim', box: new THREE.Box3(), parts: [{ name: it.m, geo: primGeometry(it), mat: MT[it.m] }] }, m); continue; }
      const md = K[it.m];
      if (it.many || it.shadow === false) G.batch.many(md, m, toColor(it.tint), it.shadow !== false);
      else G.batch.add(md, m, toColor(it.tint));
      // soft occlusion where things stand on the ground
      if (!it.fly && !it.room && !it.tag && it.slice === undefined && !L.float && !it.rx && Math.abs(it.y - L.height(it.x, it.z)) < 0.3) {
        const b = md.box, s = it.s || 1, w = (b.max.x - b.min.x) * s, d = (b.max.z - b.min.z) * s, tree = md.parts.some(p => p.name === 'leaf');
        if (b.max.y * s > 0.25 && w < 40 && !(tree && it.many)) decals.add('contact', it.x, L.terrain ? null : it.y, it.z, (tree ? Math.min(w, 3) : w) * 1.35, { ry: it.ry, aspect: tree ? 1 : clamp(d / w, 0.3, 3), a: 0.55 });
      }
    }
    for (const g of groups.values()) for (const b of g.batch.build(g.o, g.fly ? 600 : 120)) if (g.shell || g.fly) b.castShadow = false;
    for (const d of L.decals) decals.add(d.kind, d.x, d.y ?? (L.terrain ? null : 0), d.z, d.size, d);
    const dm = decals.build(); if (dm) home.add(dm);
    R.setLights(this.lights);
    for (const e of L.emitters) this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.color);
    const pics = [];
    for (const e of L.extras) {
      if (e.k === 'picture') { pics.push(e); continue; }
      await this.extra(e, e.fly ? air : home);
      if (!alive()) return false;
    }
    if (pics.length) this.pictures(pics, home);
    this.setFlying(false);
    R.scene.add(root);
    return true;
  }
  show(tag, on) { for (const o of this.tagged[tag] || []) o.visible = on; }
  setSlice(s) { for (const x of this.sliced || []) x.o.visible = x.slice === s; }
  // Flights that leave a place swap its scenery for the course.
  setFlying(on) {
    const L = this.L; this.flying = on;
    if (!L.flight) return;
    if (L.onlyFlight) { this.air.visible = true; return; }
    this.air.visible = on; this.home.visible = !on; this.R.setLights(on ? [] : this.lights);
    for (const t of this.fx.temp) if (t.life === Infinity) t.o.visible = !on;
  }

  animate(it, md, parent) {
    let o;
    if (it.tint !== undefined) { o = new THREE.Group(); const b = new Batch(); b.add(md, new THREE.Matrix4(), toColor(it.tint)); for (const m of b.build(o)) if (it.fly) m.castShadow = false; }
    else o = instance(md, { shadow: !it.fly });
    o.position.set(it.x, it.y, it.z); o.rotation.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); o.scale.setScalar(it.s || 1); parent.add(o);
    const ph = it.x * 0.7 + it.z * 0.3;
    const f = {
      spin: (dt, t) => { o.rotation.y = (it.ry || 0) + t * 0.05; },
      bob: (dt, t) => { o.position.y = it.y + Math.sin(t * 0.8 + ph) * 0.3 * Math.max(0.5, it.s); o.rotation.y = (it.ry || 0) + Math.sin(t * 0.3 + ph) * 0.5; },
      swing: (dt, t) => { o.rotation.x = Math.sin(t * 2 + ph) * 0.35; },
      beat: (dt, t) => { const b = Math.pow(Math.max(0, Math.sin(t * 3.5)), 6) * 0.012; o.scale.set(1 + b, 1 + b * 1.5, 1 + b); },
      swim: (dt, t) => { const a = t * 0.4 + ph; o.position.set(it.x + Math.cos(a) * 3, it.y + Math.sin(a * 1.3) * 0.5, it.z + Math.sin(a) * 3); o.rotation.y = -a; },
      circle: (dt, t) => { const a = t * 0.6 + ph; o.position.set(it.x + Math.cos(a) * 5, it.y + Math.sin(a * 2), it.z + Math.sin(a) * 5); o.rotation.set(0, -a, -0.4, 'YXZ'); },
    }[it.anim];
    if (f) this.tick.push(f);
    return o;
  }

  pictures(list, parent) {
    const P = [], T = [], C = [], I = [];
    for (const e of list) {
      const [u, v, du, dv] = pictureCell(e.i), c = Math.cos(e.ry), s = Math.sin(e.ry), b = P.length / 3, k = (e.dim || 1) * 1.1;
      for (const [i, j] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const lx = (i - 0.5) * e.w; P.push(e.x + lx * c, e.y + (j - 0.5) * e.h, e.z - lx * s); T.push(u + i * du, v + j * dv); C.push(k, k, k); }
      I.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    own(parent, g, new THREE.MeshBasicMaterial({ map: pictures(), vertexColors: true, side: THREE.DoubleSide }));
  }

  async extra(e, root) {
    const R = this.R, fx = this.fx, q = R.q, K = this.K, tick = f => this.tick.push(f);
    const at = (o = new THREE.Group()) => { o.position.set(e.x || 0, e.y || 0, e.z || 0); root.add(o); if (e.slice !== undefined) this.sliced.push({ o, slice: e.slice }); return o; };
    const flat = (w, d = w, n = 1) => new THREE.PlaneGeometry(w, d, n, n).rotateX(-Math.PI / 2);
    switch (e.k) {
      case 'shaft': fx.shaft(V3(e.x, e.y, e.z), V3(e.tx, e.ty, e.tz), e.r, e.color, e.a * 1.6); break;
      case 'plain': {
        const m = own(root, flat(6000), e.glow ? solidMat(`void main(){ vec2 p=vW.xz*.004; float n=nz(p); float c=1.-smoothstep(0.,.02,abs(n-.5)); float c2=1.-smoothstep(0.,.015,abs(texture2D(tNoise,p*3.).g-.5));
          gl_FragColor=vec4(uC*(.6+.8*n)+uC2*(c*2.+c2*.6),1.); }`, cu(e.color, 1, e.glow)) : new THREE.MeshStandardMaterial({ color: e.color, roughness: 1 }), 0, e.y, 0);
        m.receiveShadow = !e.glow; break;
      }
      case 'dust': {
        const r = rng(3), n = Math.round(e.n * Math.max(0.4, q.fx)), P = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) {
          if (e.len) { const c = course(e.path, r.range(-100, e.len)); P.set([c.x + r.range(-e.r, e.r), c.y + r.range(-e.r, e.r) * 0.6, c.z], i * 3); }
          else P.set([r.range(-e.r, e.r), r.range(-e.r, e.r) * 0.6, r.range(-e.r, e.r)], i * 3);
        }
        const pts = points(root, P, e.color, e.len ? 120 : 50, e.len ? 0.8 : 1.2);
        if (!e.len) tick(dt => { pts.rotation.y += dt * 0.02; });
        break;
      }
      case 'planet': { const g = makePlanet(root, e, await loadPlanetTex(e), R.sunDir); g.position.set(e.x, e.y, e.z); tick(dt => { g.userData.body.rotation.y += dt * 0.01; }); break; }
      case 'star': { const s = makeStar(root, e.r, e.color); s.position.set(e.x, e.y, e.z); break; }
      case 'galaxy': {
        const g = at(); g.rotation.x = e.tilt || 0; const m = await makeGalaxy(g, e.r, e.mono, e.a);
        tick(dt => { m.rotation.y += dt * 0.01; });
        if (e.lance) { const L = new Lines(4); L.seg(0, 0, 0, 0, e.r * 3, 0, col(0xff6040), e.r * 0.02, 4); L.seg(0, 0, 0, 0, e.r * 3, 0, col(0xff3020), e.r * 0.08, 0.8); const l = L.done(); l.visible = false; g.add(l); this.hooks.lance = l; }
        break;
      }
      case 'portal': {
        const g = at(); g.rotation.y = e.ry || 0;
        own(g, new THREE.CircleGeometry(e.r, 64), (e.dark ? solidMat : glowMat)(`void main(){ vec2 p=vUv*2.-1.; float r=length(p), a=atan(p.y,p.x);
          float n=nz(vec2(a*.5+r*1.5-uTime*.15,r*.8-uTime*.2)), m=texture2D(tNoise,vec2(a+r*2.+uTime*.1,r*1.5-uTime*.3)).g;
          float sw=smoothstep(.35,.8,n*.7+m*.5)*smoothstep(0.,.9,r); float rim=smoothstep(.8,1.,r);
          vec3 c=uC*(sw*1.2+rim*2.)+vec3(1.)*exp(-r*6.)*${e.dark ? '0.' : '1.5'}; gl_FragColor=vec4(c*uA,1.); }`, cu(e.color, 1), { side: THREE.DoubleSide }));
        flare(g, e.color, e.r * 2.2, e.dark ? 0.2 : 0.4); break;
      }
      case 'lattice': {
        // readings of the memory held inside the crystal, circling it
        const g = at(), L = new Lines(2400), r = rng(240), c = col(e.color);
        for (let i = 0; i < 40; i++) { const y = r.range(-e.h, e.h), a = r() * TAU, k = r.range(0.3, 1.2); L.path(24, t => { const b = a + t * (0.4 + (i % 7) * 0.3) ; return [Math.cos(b) * e.r, y + Math.sin(t * 3 + i) * 0.5, Math.sin(b) * e.r]; }, c, e.r * 0.006, k); }
        for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; L.seg(Math.cos(a) * e.r, -e.h, Math.sin(a) * e.r, Math.cos(a) * e.r, e.h, Math.sin(a) * e.r, c, e.r * 0.008, 0.8); }
        const m = L.done(); m.material.uniforms.uRun.value = 1; g.add(m);
        flare(g, e.color, e.h * 3, 0.25);
        tick((dt, t) => { g.rotation.y = -t * 0.04; }); break;
      }
      case 'trail': { const L = new Lines(200), c = new THREE.CatmullRomCurve3(e.pts.map(p => V3(...p))); L.path(60, t => c.getPoint(t).toArray(), col(e.color), 0.08, 2); const m = L.done(); m.material.uniforms.uRun.value = 1; root.add(m); break; }
      case 'beam': { const L = new Lines(2), c = col(e.color); L.seg(...e.a, ...e.b, c, e.w, 3); L.seg(...e.a, ...e.b, c, e.w * 4, 0.4); root.add(L.done()); break; }
      case 'pigs': {
        const n = Math.round(e.n * Math.max(0.5, q.density)), body = K.piglet.parts[0], wing = K.pigwing.parts[0];
        const B = new THREE.InstancedMesh(body.geo, body.mat, n), W = new THREE.InstancedMesh(wing.geo, wing.mat, n * 2); B.frustumCulled = W.frustumCulled = false; root.add(B, W);
        const m = new THREE.Matrix4(), w = new THREE.Matrix4(), o = new THREE.Object3D();
        tick((dt, t) => {
          for (let i = 0; i < n; i++) {
            const u = (t * 0.22 + i / n) % 1, a = i * 2.4, d = u * 3.4;
            o.position.set(e.x + Math.sin(a) * d, e.y + u * 5 - u * u * 8.6, e.z + Math.cos(a) * d); o.rotation.set(-1 + u * 2.4, a, 0, 'YXZ'); o.scale.setScalar(2.2 * smooth(u * 8) * smooth((1 - u) * 10) + 0.001); o.updateMatrix();
            B.setMatrixAt(i, o.matrix); const fl = Math.sin(t * 22 + i) * 0.7;
            for (const s of [0, 1]) { w.makeRotationZ(fl); if (s) w.premultiply(m.makeScale(-1, 1, 1)); W.setMatrixAt(i * 2 + s, m.multiplyMatrices(o.matrix, w)); }
          }
          B.instanceMatrix.needsUpdate = W.instanceMatrix.needsUpdate = true;
        });
        break;
      }
      case 'kites': {
        const L = new Lines(e.n * 8), cs = [0xff4040, 0xffc030, 0x40c0ff, 0x80ff60, 0xff60c0, 0xc080ff, 0xff8030];
        const ks = Array.from({ length: e.n }, (_, i) => { const o = instance(K.kite, { shadow: false }); o.scale.setScalar(1.8); root.add(o); const p = o.children[0]; p.material = new THREE.MeshStandardMaterial({ color: cs[i % 7], side: THREE.DoubleSide, roughness: 0.8, emissive: cs[i % 7], emissiveIntensity: 0.15 }); p.userData.ownMat = true; return { o, x: e.x + (i - 3) * 4, z: e.z + 10 + (i % 2) * 4, h: 12 + (i % 3) * 5 }; });
        root.add(L.mesh); const c = col(0x888888);
        tick((dt, t) => { L.clear(); ks.forEach((k, i) => { const p = V3(k.x + Math.sin(t * 0.7 + i) * 2 + 4, k.h + Math.sin(t * 1.1 + i * 2), k.z - 10); k.o.position.copy(p); k.o.rotation.set(-0.4, 0.3, Math.sin(t * 1.3 + i) * 0.3); L.path(6, u => [lerp(k.x, p.x, u), lerp(1, p.y, u) - Math.sin(u * 3.14) * 1.5, lerp(k.z, p.z, u)], c, 0.01, 0.5); }); L.done(); });
        break;
      }
      case 'grid': {
        const len = e.len || e.r * 2, w = e.len ? 1600 : e.r * 2;
        const m = own(root, flat(w, len), glowMat(`void main(){ vec2 p=vW.xz/${e.cell.toFixed(1)}; vec2 g=abs(fract(p-.5)-.5)/fwidth(p); float l=1.-min(min(g.x,g.y),1.);
          vec2 p2=p/5.; vec2 g2=abs(fract(p2-.5)-.5)/fwidth(p2); l+=1.-min(min(g2.x,g2.y),1.);
          float d=length(vW.xz-cameraPosition.xz); float f=${e.len ? '1.-smoothstep(100.,700.,d)' : `1.-smoothstep(${(e.r * 0.3).toFixed(1)},${e.r.toFixed(1)},length(vW.xz))`};
          gl_FragColor=vec4(uC*l*f*uA,1.); }`, cu(e.color, e.a)), 0, e.y, e.len ? -e.len / 2 + 200 : 0);
        m.renderOrder = 3; break;
      }
      case 'waves': {
        // Superposed waves, more of them as the flight goes on.
        const g = new THREE.PlaneGeometry(700, 900, q.detail ? 160 : 80, q.detail ? 200 : 100).rotateX(-Math.PI / 2);
        const H = `uniform float uTime,uK; float wv(vec2 p){ float h=0.; for(int i=0;i<8;i++){ float f=float(i); float a=f*2.4; float on=clamp(uK*8.+1.-f,0.,1.); h+=on*sin(dot(p,vec2(cos(a),sin(a)))*(.05+f*.017)+f*3.+uTime*.3)/(1.+f*.25);} return h*7.; }`;
        const m = own(root, g, new THREE.ShaderMaterial({ uniforms: { ...cu(e.color, 1, e.c2), uTime: U.uTime },
          vertexShader: H + `varying vec3 vW; varying float vH; void main(){ vec4 w=modelMatrix*vec4(position,1.); vH=wv(w.xz); w.y+=vH; vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
          fragmentShader: H + `uniform vec3 uC,uC2; varying vec3 vW; varying float vH; void main(){ vec3 n=normalize(cross(dFdx(vW),dFdy(vW))); if(n.y<0.) n=-n;
            float l=max(dot(n,normalize(vec3(.5,.6,.3))),0.); float c=abs(fract(vH*.5)-.5); float ln=1.-smoothstep(.0,.06,c);
            float pulse=pow(.5+.5*sin(vW.z*.03+uTime*4.),12.)*uK; float d=length(vW-cameraPosition);
            vec3 o=mix(uC,uC2,clamp(vH*.05+.5,0.,1.))*(.05+l*.35+ln*.8+pulse*ln*3.); gl_FragColor=vec4(mix(o,vec3(.012,.004,.01),smoothstep(150.,420.,d)),1.); }` }), 0, e.y, 0);
        m.frustumCulled = false; this.hooks.waves = m;
        tick(() => { m.position.x = Math.round(R.cam.position.x / 10) * 10; m.position.z = Math.round(R.cam.position.z / 10) * 10 - 300; });
        break;
      }
      case 'torus': case 'net': {
        const g = at(), L = new Lines(1500), c = col(e.color);
        if (e.k === 'torus') { for (let i = 0; i < 16; i++) L.path(24, t => { const a = i / 16 * TAU, b = t * TAU, rr = e.r + Math.cos(b) * e.r * 0.4; return [Math.cos(a) * rr, Math.sin(b) * e.r * 0.4, Math.sin(a) * rr]; }, c, 0.012, 1.5); for (let j = 0; j < 8; j++) L.circle(0, Math.sin(j / 8 * TAU) * e.r * 0.4, 0, e.r + Math.cos(j / 8 * TAU) * e.r * 0.4, c, 0.01, 1, 48, true); }
        else { const P = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(p => V3(...p)); for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) if (i >> 1 !== j >> 1) L.path(12, t => P[i].clone().lerp(P[j], t).normalize().multiplyScalar(e.r).toArray(), c, 0.03, 2); for (const p of P) flare(g, e.color, 0.6, 1).position.copy(p).multiplyScalar(e.r); }
        g.add(L.done()); tick((dt, t) => { g.rotation.y = t * 0.4; g.rotation.x = Math.sin(t * 0.3) * 0.4; }); break;
      }
      case 'torusfloor': {
        // Standing on the outside of a vast torus whose lines of longitude run straight ahead.
        const g = new THREE.TorusGeometry(e.r * 3, e.r, 64, 128).rotateY(Math.PI / 2).translate(0, -e.r * 4, 0);
        const m = new THREE.Mesh(finish(paint(g, 0x0c2a24), 'gloss'), this.MT.gloss); m.userData.own = true; m.receiveShadow = true; root.add(m);
        own(root, new THREE.TorusGeometry(e.r * 3, e.r + 0.05, 64, 128).rotateY(Math.PI / 2).translate(0, -e.r * 4, 0), glowMat(`void main(){ vec2 p=vUv*vec2(240.,80.); vec2 g=abs(fract(p-.5)-.5)/fwidth(p); float l=1.-min(min(g.x,g.y)*.7,1.);
          float run=pow(.5+.5*sin(vUv.x*60.-uTime*2.+floor(p.y)*1.7),20.); float d=length(vW-cameraPosition); gl_FragColor=vec4(uC*(l*.5+run*l*3.)*(1.-smoothstep(40.,200.,d)),1.); }`, cu(e.color)));
        const far = own(root, new THREE.TorusGeometry(300, 60, 24, 96), glowMat(`void main(){ vec2 p=vUv*vec2(120.,24.); vec2 g=abs(fract(p-.5)-.5); float l=step(.45,max(g.x,g.y)); gl_FragColor=vec4(uC*(l*.12+(1.-facing())*.15),1.); }`, cu(e.color), { side: THREE.FrontSide }), 0, 60, -700);
        far.rotation.x = 1.2; break;
      }
      case 'gorge': {
        // Two walls of rock either side of a falling course.
        const n = q.detail ? 160 : 90, rows = q.detail ? 24 : 14;
        for (const s of [-1, 1]) {
          const P = [], I = [];
          for (let i = 0; i <= n; i++) {
            const d = -200 + i / n * (e.len + 200), c = course(e.path, d);
            for (let j = 0; j <= rows; j++) {
              const h = (j / rows - 0.6) * 500, w = e.w + Math.max(0, h) * 0.25 + (fbm(d * 0.012, h * 0.012, s + 5, 4) - 0.5) * 70 + Math.sin(h * 0.08 + d * 0.01) * 5;
              P.push(c.x + s * w, c.y + h, c.z);
              if (i < n && j < rows) { const a = i * (rows + 1) + j, b = a + rows + 1; if (s > 0) I.push(a, b, a + 1, a + 1, b, b + 1); else I.push(a, a + 1, b, a + 1, b + 1, b); }
            }
          }
          const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
          if (g.attributes.normal.getX(0) * s > 0) flipInside(g);
          const m = new THREE.Mesh(paint(g, e.tint), this.MT.crag); m.userData.own = true; root.add(m);
        }
        break;
      }
      case 'tunnel': {
        const g = courseTube(e.path, e.r, e.len, q.detail ? 28 : 16, q.detail ? 12 : 24, 0.35);
        const n = g.attributes.normal, p = g.attributes.position; // face inward
        const c0 = course(e.path, -200); if ((p.getX(0) - c0.x) * n.getX(0) > 0) flipInside(g);
        const m = new THREE.Mesh(paint(g, e.tint), this.MT.crag); m.userData.own = true; root.add(m); break;
      }
      case 'tube': {
        const m = own(root, courseTube(e.path, e.r, e.len, 32, 40), glowMat(`void main(){ vec2 p=vec2(vUv.x*24.,vUv.y*4.); float d=length(vW-cameraPosition); float f=1.-smoothstep(200.,900.,d);
          float a; if(uK<.5){ vec2 g=abs(fract(p)-.5); a=step(.46,max(g.x,g.y))*.5+pow(.5+.5*sin(vUv.y*6.+uTime*6.),16.)*.6; }
          else { float n=nz(vec2(vUv.x*3.+vUv.y*.3,vUv.y*.5-uTime*.1)); a=smoothstep(.45,.8,n)*.5+pow(.5+.5*sin(vUv.x*75.+n*6.),8.)*.3; }
          gl_FragColor=vec4(uC*a*f*uA,1.); }`, cu(e.color, 0.8, e.color, e.kind)));
        m.frustumCulled = false; this.hooks.tube = m; break;
      }
      case 'universes': {
        const r = rng(8), n = e.n, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const c = course(e.path, i / n * 3200), a = r() * TAU, d = r.range(150, 400); P.set([c.x + Math.cos(a) * d, c.y + Math.sin(a) * d, c.z], i * 3); const k = new THREE.Color().setHSL(r(), 0.7, 0.6); C.set([k.r, k.g, k.b], i * 3);
          const s = own(root, new THREE.SphereGeometry(r.range(20, 60), 20, 12), glowMat('void main(){ float f=1.-facing(); float n=nz3(normalize(vP)*.5+uTime*.02); gl_FragColor=vec4(uC*(pow(f,3.)*1.2+smoothstep(.5,.8,n)*.25),1.); }', cu(k), { side: THREE.FrontSide }), P[i * 3], P[i * 3 + 1], P[i * 3 + 2]); s.renderOrder = 5; }
        break;
      }
      case 'border': {
        own(root, new THREE.PlaneGeometry(e.w, 8), glowMat(`void main(){ vec2 p=vP.xy*.8; vec2 h=vec2(p.x+p.y*.577,p.y*1.155); vec2 g=abs(fract(h)-.5); float l=step(.46,max(g.x,max(g.y,abs(fract(h.x-h.y)-.5))));
          float f=(1.-vUv.y)*(1.-smoothstep(.3,.5,abs(vUv.x-.5))); gl_FragColor=vec4(uC*(l*.5+.08)*f*(.7+.3*sin(uTime*2.+vP.x*.3)),1.); }`, cu(0x60c0ff)), e.x, 3.5, e.z); break;
      }
      case 'binary': {
        const g = at(); const A = makeStar(g, e.r * 0.12, 0x90b8ff), B = makeStar(g, e.r * 0.12, 0xb0c8ff);
        const rip = own(g, flat(e.r * 12), glowMat(`void main(){ vec2 p=(vUv*2.-1.)*6.; float r=length(p), a=atan(p.y,p.x); float w=sin(a*2.-r*7.+uK)*.5+.5; w=pow(w,6.);
          gl_FragColor=vec4(uC*w*.35*(1.-smoothstep(1.,6.,r))*smoothstep(.3,1.,r)*uA,1.); }`, cu(0x6080ff)));
        let ph = 0, age = 0; const boom = flare(g, 0xc0d0ff, 1, 0);
        tick(dt => { age += dt; const k = e.merge ? clamp(age / e.merge, 0, 1) : 0, rr = e.r * (1 - k * 0.95); ph += dt * e.rate * (1 + k * k * 8); rip.material.uniforms.uK.value = ph * 2;
          A.position.set(Math.cos(ph) * rr, 0, Math.sin(ph) * rr); B.position.set(-A.position.x, 0, -A.position.z);
          if (k >= 1) { const u = age - e.merge; A.visible = B.visible = false; boom.scale.setScalar(20 + u * 30); boom.material.uniforms.uA.value = 3 * Math.exp(-u * 0.5) + 0.5; rip.material.uniforms.uA.value = Math.max(0, 1 - u * 0.3); } });
        break;
      }
      case 'web': { const g = at(webLines(Math.round(e.n * Math.max(0.5, q.density)), e.r, e.color, e.seed || 1, e.tree)); tick(dt => { g.rotation.y += dt * 0.03; }); break; }
      case 'constellation': {
        const g = at(), P = [[0, 0], [0.3, 0.25], [0.1, 0.5], [0.45, 0.7], [0.3, 1], [0.6, 1.2], [0.5, 1.5]].map(([a, b]) => [a * e.s, b * e.s - e.s * 0.7, 0]);
        const L = new Lines(20); for (let i = 1; i < P.length; i++) L.seg(...P[i - 1], ...P[i], col(0xff8060), e.s * 0.006, 1); g.add(L.done());
        for (const p of P) flare(g, 0xffc0a0, e.s * 0.12, 1.5).position.set(...p);
        g.lookAt(0, 0, 0); break;
      }
      case 'design': {
        const g = at(), L = new Lines(3000), c = col(0x50b0ff), c2 = col(0xffc060), s = e.s, k = e.dim || 1;
        if (e.kind === 'weave') { const f = (x, z) => [x * s, -s * 1.2 * Math.exp(-(x * x + z * z) * 5), z * s]; for (let i = -8; i <= 8; i++) { L.path(24, t => f(i / 8, t * 2 - 1), c, s * 0.008, k); L.path(24, t => f(t * 2 - 1, i / 8), c, s * 0.008, k); } }
        else if (e.kind === 'twist') { const f = (t, a) => { const y = t * 2 - 1, r = 0.15 + y * y * 0.8, b = a + y * 2.5; return [Math.cos(b) * r * s, y * s, Math.sin(b) * r * s]; }; for (let i = 0; i < 16; i++) L.path(30, t => f(t, i / 16 * TAU), c, s * 0.008, k); for (let j = 0; j <= 12; j++) L.path(24, t => f(j / 12, t * TAU), c, s * 0.006, k * 0.7); }
        else { L.path(60, t => [lerp(-s, s, t), -Math.sin(t * Math.PI) * s, 0], c2, s * 0.015, k * 1.5); for (let i = 0; i < 6; i++) L.path(40, t => [lerp(-s, s, t) + Math.cos(t * 30 + i) * s * 0.06, -Math.sin(t * Math.PI) * s, Math.sin(t * 30 + i) * s * 0.06], c, s * 0.006, k); flare(g, 0x60c0ff, s * 0.6, k).position.x = -s; flare(g, 0xff8060, s * 0.6, k).position.x = s; }
        const m = L.done(); m.material.uniforms.uRun.value = 0.6; g.add(m); tick(dt => { g.rotation.y += dt * 0.3; }); break;
      }
      case 'core': case 'probe': {
        const g = at(), r = e.r || 0.3, c = e.color || 0x80c0ff;
        own(g, new THREE.SphereGeometry(r, 20, 12), new THREE.MeshBasicMaterial({ color: col(c).multiplyScalar(4) })); flare(g, c, r * 6, 0.8);
        const L = new Lines(200); L.circle(0, 0, 0, r * 2.5, col(c), r * 0.06, 2); L.circle(0, 0, 0, r * 3.2, col(c), r * 0.04, 1.5, 64, true); const m = L.done(); g.add(m);
        this.hooks.core = g; tick((dt, t) => { m.rotation.set(t * 0.7, t * 0.5, 0); g.scale.setScalar((g.userData.k ?? 1) * (1 + Math.sin(t * 3) * 0.08)); }); break;
      }
      case 'audience': {
        const r = rng(4), n = Math.round(e.n * Math.max(0.4, q.density)), P = new Float32Array(n * 3), C = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const k = i % 4, a = r() * TAU, d = 21 + k * 4 + r() * 2; P.set([Math.cos(a) * d, 7 + k * 4 + r() * 0.6, Math.sin(a) * d], i * 3); const c = new THREE.Color().setHSL(r(), 0.8, 0.6); C.set([c.r, c.g, c.b], i * 3); }
        points(root, P, 0xffffff, 260, 2, C); break;
      }
      case 'mist': case 'rays': {
        const r = rng(12), n = Math.round(e.n * Math.max(0.4, q.fx));
        if (e.k === 'rays') {
          const L = new Lines(n * 8); for (let i = 0; i < n; i++) { const c = course(e.path, r() * 2800), x = c.x + r.range(-(e.w || 150), e.w || 150), w = r.range(5, 16), k = r.range(0.06, 0.16); for (let j = 0; j < 6; j++) { const t0 = j / 6, t1 = (j + 1) / 6; L.seg(x + 40 * (1 - t0), c.y + 220 - t0 * 340, c.z, x + 40 * (1 - t1), c.y + 220 - t1 * 340, c.z, col(e.color), w, k * Math.sin((j + 0.5) / 6 * Math.PI)); } } const m = L.done(); m.material.uniforms.uSoft.value = 1; root.add(m); break;
        }
        const P = new Float32Array(n * 3); for (let i = 0; i < n; i++) { const c = course(e.path, r() * 3000); P.set([c.x + r.range(-80, 80), c.y + r.range(-50, 50), c.z], i * 3); }
        const pts = points(root, P, e.color, 9000, e.a ?? 0.12); pts.material.vertexShader = pts.material.vertexShader.replace('1.,32.', '1.,400.'); break;
      }
      case 'fleetdust': {
        const r = rng(21), n = Math.round(e.n * Math.max(0.4, q.fx)), P = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const c = course('climb', r.range(0, 3000)); P.set([c.x + r.range(-500, 500), c.y + r.range(-200, 300), c.z], i * 3); }
        const pts = points(root, P, 0xa0c8ff, 900, 2); tick(dt => { pts.position.z -= dt * 30; pts.position.y += dt * 8; }); break;
      }
      case 'carpet': {
        const m = own(root, flat(e.size, e.size, 48), glowMat(`uniform float uS;
          float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
          vec3 pal(float k){ return k<.25?uC:k<.5?vec3(.2,.5,1.):k<.75?vec3(1.,.7,.2):vec3(.9,.3,.8); }
          void main(){ vec2 p=vW.xz/uS; vec2 id=floor(p), f=fract(p)-.5; float d=length(vW-cameraPosition);
            vec2 nb = abs(f.x)>abs(f.y) ? id+vec2(sign(f.x)*.5,0.) : id+vec2(0.,sign(f.y)*.5);
            float k=fract(h(nb)*.6+nz(nb*.02)*1.2); vec3 c=pal(k);
            float edge=min(abs(abs(f.x)-abs(f.y)),.5-max(abs(f.x),abs(f.y))); float ln=smoothstep(0.,.04+fwidth(p.x),edge);
            float grow = uK>.5 ? smoothstep(0.,60.,(vW.z-cameraPosition.z)+420.+(h(floor(p/3.))-nz(p*.01))*200.) : 1.;
            float wave=.6+.4*sin(vW.z*.02+vW.x*.01+uTime);
            float far=1.-smoothstep(uS*40.,uS*120.,d);
            gl_FragColor=vec4(c*(.25+.9*k)*mix(.6,ln,far)*wave*grow*uA*(1.-smoothstep(uS*80.,uS*300.,d)),1.); }`, { ...cu(e.color, e.a ?? 1, e.color, e.grow ? 1 : 0), uS: { value: e.cell || 5 } }), 0, e.y, e.z);
        m.renderOrder = 3; if (e.grow) { m.material.uniforms.uK.value = 0; this.hooks.carpet = m; } break;
      }
      case 'membrane': {
        const g = e.under ? new THREE.SphereGeometry(e.r, 48, 16, 0, TAU, 0, 0.9) : new THREE.CircleGeometry(e.r, 48).rotateX(-Math.PI / 2);
        if (e.under) { g.scale(1, 0.3, 1); g.translate(0, -e.r * 0.3 + 4, 0); }
        own(root, g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...cu(0xffc090, 1, 0x60c0c0, e.torn ? 1 : 0), uTime: U.uTime, tNoise: { value: noiseTexture() } },
          vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv=uv; vW=(modelMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(vW,1.); }',
          fragmentShader: `uniform float uTime,uK; uniform vec3 uC,uC2; uniform sampler2D tNoise; varying vec2 vUv; varying vec3 vW;
            void main(){ vec2 p=vW.xz*.03; float a=texture2D(tNoise,p+uTime*.01).r, b=texture2D(tNoise,p*2.3-uTime*.013).g; float c=pow(1.-abs(a-b)*3.,6.); c=max(c,0.);
              vec3 iri=.5+.5*cos(6.28*(a*2.+vec3(0.,.33,.67)));
              float r=length(vUv-.5)*2.; ${e.under ? 'gl_FragColor=vec4(mix(uC,iri,.4)*(.5+c*1.5),.55);' : `if(r>1.) discard; if(uK>.5 && r<.6+(a-.5)*.8) discard;
              gl_FragColor=vec4(mix(uC2*.3,mix(uC,iri,.5),.3+c*.7),.75*smoothstep(1.,.9,r));`} }` }), e.x, e.y, e.z).renderOrder = 4;
        break;
      }
      case 'swarm': {
        const r = rng(6), n = Math.round(e.n * Math.max(0.4, q.fx)), P = new Float32Array(n * 3), C = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const k = i % 6, a = k * 1.05; P.set([Math.cos(a) * 14 + r.range(-4, 4), 4 + k % 3 + r.range(-1.5, 1.5), Math.sin(a) * 14 + r.range(-4, 4)], i * 3); C.set(k % 2 ? [1, 0.15, 0.1] : [0.15, 0.4, 1], i * 3); }
        const pts = points(root, P, 0xffffff, 90, 3, C); tick((dt, t) => { pts.rotation.y = t * 0.15; pts.position.y = Math.sin(t * 0.7) * 0.6; }); break;
      }
      case 'helix': {
        const L = new Lines(6000), c = col(e.color), c2 = col(0xff7040), n = 1400, f = (d, s) => { const a = d * 0.03 + s * Math.PI; return [Math.cos(a) * 95, Math.sin(a) * 95, -d]; };
        for (let i = 0; i < n; i++) { const d = -200 + i * (e.len + 200) / n, d2 = d + (e.len + 200) / n; L.seg(...f(d, 0), ...f(d2, 0), c, 2.5, 3); L.seg(...f(d, 1), ...f(d2, 1), c2, 2.5, 3); if (i % 6 === 0) L.seg(...f(d, 0), ...f(d, 1), new THREE.Color().setHSL((i % 24) / 60, 0.8, 0.5), 1, 0.5); }
        const m = L.done(); m.material.uniforms.uRun.value = 0.5; root.add(m); break;
      }
      case 'stratum': {
        const c = new THREE.Color().setHSL((e.i * 0.13) % 1, 0.6, 0.6);
        own(root, new THREE.CircleGeometry(e.r, 48).rotateX(-Math.PI / 2), glowMat(`void main(){ vec2 p=vW.xz*.01+uK*3.7; float n=nz(p+uTime*.005); float r=length(vUv-.5)*2.;
          vec2 g=floor(vW.xz*.5); float s=step(.985,fract(sin(dot(g,vec2(12.9,78.2))+uK)*43758.5))*(1.-smoothstep(.1,.4,length(fract(vW.xz*.5)-.5)));
          gl_FragColor=vec4(uC*(smoothstep(.4,.8,n)*.12+s*1.5)*(1.-smoothstep(.3,1.,r)),1.); }`, cu(c, 1, c, e.i)), 0, e.y + 5, 0); break;
      }
      case 'exhibit': {
        const g = at(), L = new Lines(1500), gold = col(0xffc060), blue = col(0x60a0ff);
        const spin = new THREE.Group(); g.add(spin); let f = dt => { spin.rotation.y += dt * 0.5; };
        if (e.kind.startsWith('well')) {
          const five = e.kind === 'well5', c = five ? col(0xff7050) : col(0x60e0a0), h = (x, z) => { const r = Math.max(0.12, Math.hypot(x, z)); return [x * 1.3, -Math.min(1.2, five ? 0.02 / r ** 3 : 0.25 / r) + 0.3, z * 1.3]; };
          for (let i = -7; i <= 7; i++) { L.path(28, t => h(i / 7, t * 2 - 1), c, 0.008, 1.2); L.path(28, t => h(t * 2 - 1, i / 7), c, 0.008, 1.2); }
          makeStar(g, 0.12, five ? 0xff6040 : 0xffd080, 0.5).position.y = -0.6;
        } else if (e.kind === 'stars') { for (let i = 0; i < 7; i++) { const s = makeStar(spin, 0.08 + (i % 3) * 0.05, [0xff6030, 0xffa040, 0xff4020][i % 3], 0.6); s.position.set(Math.cos(i * 2.4) * (0.3 + i * 0.12), Math.sin(i * 1.7) * 0.5, Math.sin(i * 2.4) * (0.3 + i * 0.12)); } }
        else if (e.kind === 'hydron') { makeStar(g, 0.25, 0xff8050, 0.6); for (let i = 0; i < 15; i++) { const y = 1 - (i + 0.5) / 7.5, a = i * 2.4, s = Math.sqrt(1 - y * y), p = [Math.cos(a) * s, y, Math.sin(a) * s]; L.seg(0, 0, 0, ...p, blue, 0.015, 1.5); flare(spin, 0x80c0ff, 0.3, 1.5).position.set(...p); } }
        else { const inv = e.kind === 'dual2'; L.circle(0, 0, 0, 1, inv ? blue : gold, 0.02, 2); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU; L.circle(Math.cos(a) * 0.4, Math.sin(a) * 0.4, 0, 0.25, inv ? gold : blue, 0.012, 1.5, 32); } }
        spin.add(L.done()); tick(f); break;
      }
      case 'beacon': { const g = at(), s = flare(g, 0x80c0ff, 200, 2); let t = 0; tick(dt => { t += dt; s.scale.setScalar(20 + 250 * Math.exp(-t * 0.15)); }); break; }
      case 'fivesky': {
        const r = rng(5), n = 1500, P = new Float32Array(n * 3), C = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const u = r() * 0.9 + 0.05, a = r() * TAU, s = Math.sqrt(1 - u * u); P.set([Math.cos(a) * s * 1500, u * 1500, Math.sin(a) * s * 1500], i * 3); const c = new THREE.Color().setHSL(r() < 0.7 ? r() * 0.1 : 0.7 + r() * 0.2, 0.9, 0.6); C.set([c.r, c.g, c.b], i * 3); }
        const pts = points(root, P, 0xffffff, 30000, 0, C); this.hooks.fivesky = { pts, k: 0 }; tick(dt => { const u = pts.material.uniforms.uA; u.value = damp(u.value, this.hooks.fivesky.k * 3, 1.5, dt); }); break;
      }
      case 'lava': { const m = new THREE.Mesh(paint(flat(e.w, e.d), 0xffffff), this.MT.lava); m.userData.own = true; m.position.set(e.x, e.y, e.z); root.add(m); break; }
      case 'levels': {
        const g = at(), L = new Lines(6000);
        for (let i = 0; i < e.n; i++) { const y = (i - e.n / 2) * e.r * 0.25, c = new THREE.Color().setHSL(0.5 + i * 0.04, 0.7, 0.6); for (let k = -5; k <= 5; k++) { const u = k / 5 * e.r; L.seg(u, y, -e.r, u, y, e.r, c, 0.12, 0.6); L.seg(-e.r, y, u, e.r, y, u, c, 0.12, 0.6); } if (i) L.seg(0, y, 0, 0, y - e.r * 0.25, 0, col(0xffffff), 0.3, 2); flare(g, 0x80e0ff, 6, 1).position.y = y; }
        const m = L.done(); m.material.uniforms.uRun.value = 0.5; g.add(m); tick(dt => { g.rotation.y += dt * 0.05; }); break;
      }
      case 'striders': {
        const g = at(), L = new Lines(400), r = rng(3), P = Array.from({ length: 9 }, () => [r.range(-6, 6), r.range(-4, 6), r.range(-6, 6)]);
        P.forEach((p, i) => { flare(g, 0xffd0a0, 2.5, 1.5).position.set(...p); if (i) L.path(16, t => [lerp(P[i - 1][0], p[0], t), lerp(P[i - 1][1], p[1], t) + Math.sin(t * 3.14) * 2, lerp(P[i - 1][2], p[2], t)], col(0xffb080), 0.05, 1.5); });
        const m = L.done(); m.material.uniforms.uRun.value = 1; g.add(m); tick(dt => { g.rotation.y += dt * 0.1; }); break;
      }
      case 'arena': {
        const m = own(root, new THREE.CircleGeometry(e.r * 1.6, 64).rotateX(-Math.PI / 2), glowMat(`void main(){ vec2 p=vW.xz; float r=length(p); vec2 q=p/8.; vec2 g=abs(fract(q-.5)-.5)/fwidth(q); float l=1.-min(min(g.x,g.y),1.);
          float edge=exp(-abs(r-${e.r.toFixed(1)})*1.5); float ring=exp(-abs(fract(r/16.)-.5)*90.)*.12; gl_FragColor=vec4(uC*((l*.25+ring)*(1.-smoothstep(${(e.r * 0.8).toFixed(1)},${(e.r * 1.5).toFixed(1)},r))+edge*1.5)*uA,1.); }`, cu(0x8090ff, 0.8)), 0, -3, 0);
        this.hooks.arena = m; break;
      }
    }
  }

  update(dt, t) { if (this.root) for (const f of this.tick) f(dt, t); }
}
