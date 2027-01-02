// Turns a layout into lit geometry, and keeps the moving parts of each place alive.
import * as THREE from './three.js';
import { model, instance, Batch } from './kit.js';
import { material, U, noiseTexture } from './materials.js';
import { terrain, water, grass } from './ground.js';
import { tex } from './assets.js';
import { primGeometry, toColor, tube } from './shapes.js';
import { decalMesh, splitDecals, scatterClutter, clutterMats, greebles } from './dress.js';
import { rng, damp, lerp, clamp, smooth } from '../util.js';

const CL = { a: new THREE.Color(), b: new THREE.Color(), f: new THREE.Color() };
function cloudLight(R) {
  const { L, o } = R.env, f = R.post.grade.uFog.value;
  CL.a.copy(L.sun).multiplyScalar(Math.min(1.5, L.power * 0.45) * (o.cloudK ?? 1));
  CL.b.copy(L.zen).lerp(L.hor, 0.5).multiplyScalar(o.cloudAmb ?? 0.9);
  CL.f.setRGB(f.x, f.y, f.z);
  return CL;
}

const Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// Soft occlusion where furniture and walls meet the floor.
function contactShadows(L, K) {
  const P = [], Qs = [], Sx = [], I = [];
  const add = (x, z, hw, hd, ry, soft, k, y = 0) => {
    const c = Math.cos(ry), s = Math.sin(ry), o = P.length / 3;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const lx = i * (hw + soft), lz = j * (hd + soft);
      P.push(x + lx * c + lz * s, y + 0.02, z - lx * s + lz * c); Qs.push(lx, lz); Sx.push(hw, hd, soft, k);
    }
    I.push(o, o + 2, o + 1, o, o + 3, o + 2);
  };
  for (const it of L.items) {
    if (it.tag || it.when || it.many || it.rx || it.rz) continue;
    if (it.prim) { if (it.prim === 'box' && it.h > 0.4 && Math.abs(it.y - it.h / 2) < 0.05 && Math.min(it.w, it.d) < 3) add(it.x, it.z, it.w / 2, it.d / 2, it.ry, it.h > 1.5 ? 0.7 : 0.35, 0.4); continue; }
    const b = K[it.m].box, s = it.s || 1; if (Math.abs(it.y) > 0.1 || b.max.y < 0.15 || b.min.y > 0.1) continue;
    const hw = (b.max.x - b.min.x) / 2 * s, hd = (b.max.z - b.min.z) / 2 * s, cx = (b.max.x + b.min.x) / 2 * s, cz = (b.max.z + b.min.z) / 2 * s;
    if (hw < 0.12 && hd < 0.12) continue;
    const c = Math.cos(it.ry), sn = Math.sin(it.ry), h = b.max.y * s;
    add(it.x + cx * c + cz * sn, it.z - cx * sn + cz * c, hw * 0.85, hd * 0.85, it.ry, Math.min(0.6, 0.2 + h * 0.25), 0.5);
  }
  if (!I.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(Qs, 2)); g.setAttribute('s', new THREE.Float32BufferAttribute(Sx, 4)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
    vertexShader: 'attribute vec2 q; attribute vec4 s; varying vec2 vQ; varying vec4 vS; void main(){ vQ=q; vS=s; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec2 vQ; varying vec4 vS; void main(){ float d=length(max(abs(vQ)-vS.xy,0.))/vS.z; float a=1.-smoothstep(0.,1.,d); gl_FragColor=vec4(0.,0.,0.,a*a*vS.w); }' }));
  m.userData.own = m.userData.ownMat = true; m.renderOrder = 2;
  return m;
}

const VERT = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vUv=uv; vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }';
const HEAD = 'uniform float uTime, uPulse; uniform sampler2D tNoise; uniform vec3 uC; uniform float uA; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;\n';
export const cu = (c, a = 1) => ({ uC: { value: new THREE.Color(c) }, uA: { value: a } });
export function glowMat(frag, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uPulse: U.uPulse, tNoise: { value: noiseTexture() }, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: HEAD + frag, ...extra });
}
export const beamMaterial = (color, a) => glowMat(`void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float n=texture2D(tNoise,vec2(vUv.x*2.,vUv.y*.3-uTime*.02)).r;
  float a=pow(f,2.)*smoothstep(0.,.35,vUv.y)*(1.-smoothstep(.8,1.,vUv.y))*(.5+n); gl_FragColor=vec4(uC*a*uA,1.); }`, cu(color, a));
export const haloMaterial = (color, a = 1) => glowMat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*pow(f,3.)*uA,1.); }', cu(color, a), { side: THREE.FrontSide });

// Lettering drawn once onto a canvas.
function lettering(text, { w = 1024, h = 512, color = '#7dff8a', bg = '#04140a', font = 'bold', size, glow = true, lines } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  const L = lines || text.split('\n'), face = s => `${font} ${Math.round(s)}px "Trebuchet MS", "Arial Rounded MT Bold", Arial, sans-serif`;
  g.font = face(100); const widest = Math.max(...L.map(l => g.measureText(l).width)) / 100;
  const fs = size || Math.min(h / (L.length * 1.25), w * 0.88 / widest);
  g.font = face(fs); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = color; if (glow) { g.shadowColor = color; g.shadowBlur = fs * 0.18; }
  L.forEach((l, i) => g.fillText(l, w / 2, h / 2 + (i - (L.length - 1) / 2) * fs * 1.1, w * 0.92));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

const TEX = { planet: e => [`tex/${e.tex}.webp`, ...(e.clouds ? ['tex/earthclouds.webp'] : [])], clouds: () => ['tex/puffs.webp'], cloudsea: () => ['tex/cloud.webp'] };
const shows = (when, look) => (Array.isArray(when) ? when.includes(look) : when === look);

export class Scenery {
  constructor(R, fx) { this.R = R; this.fx = fx; this.root = null; this.tagged = {}; this.tick = []; this.hooks = {}; this.talk = 0; this.progress = 0; }

  dispose() {
    if (!this.root) return;
    this.root.traverse(o => {
      if (o.userData.own) o.geometry.dispose();
      if (o.userData.ownMat) o.material.dispose();
      if (o.userData.tex) o.userData.tex.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    this.R.scene.remove(this.root); this.root = null; this.tagged = {}; this.hooks = {}; this.when = []; this.fx.clear(); this.R.setLights([]);
  }

  async setLook(env, look) {
    this.look = look; this.env = env;
    await this.R.setEnv(env);
    this.base = { pane: U.uPane.value.clone(), fog: this.R.post.grade.uFog.value.clone(), exp: env.exp ?? 1, sun: this.R.sun.intensity, hemi: this.R.hemi.intensity, env: this.R.scene.environmentIntensity };
    for (const l of this.lights || []) l.k = l.vision ? 1 : l.when && !shows(l.when, look) ? 0 : env.lightK ?? 1;
    this.fx.setWeather(env.weather);
    for (const o of this.when || []) o.o.visible = shows(o.when, look);
  }

  async build(L, env, look, alive = () => true) {
    const R = this.R, q = R.q;
    const names = new Set(), mats = new Set(), texs = new Set();
    for (const it of L.items) (it.prim ? mats : names).add(it.m);
    for (const c of L.clutter) for (const m of clutterMats(c.style)) mats.add(m);
    for (const g of L.greebles) mats.add(g.mat || 'paint');
    for (const e of L.extras) { for (const t of TEX[e.k]?.(e) || []) texs.add(t); if (e.mat) mats.add(e.mat); if (e.style) for (const m of clutterMats(e.style)) mats.add(m); for (const m of [].concat(e.m || [])) names.add(m); }
    const [mods, mt, tx] = await Promise.all([Promise.all([...names].map(async n => [n, await model(n)])), Promise.all([...mats].map(async n => [n, await material(n)])), Promise.all([...texs].map(async n => [n, await tex(n, { srgb: !n.includes('cloud') && !n.includes('puffs'), repeat: !n.includes('puffs'), clampV: !n.endsWith('/cloud.webp') })]))]);
    const K = Object.fromEntries(mods), MT = Object.fromEntries(mt), TX = Object.fromEntries(tx);
    const ground = L.terrain ? await terrain({ height: L.height, ...L.terrain }) : null;
    const gild = L.extras.find(e => e.k === 'gild');
    const gilt = gild ? await terrain({ height: (x, z) => L.height(x, z) + 0.03, ...L.terrain, a: gild.a, b: gild.a, rock: gild.a, far: 'aerialrock', tintA: gild.tint, tintB: gild.tint, tintR: gild.tint, metal: 0.6, gloss: 0.7, forest: 0 }) : null;
    if (!alive()) { if (ground) { ground.geometry.dispose(); ground.material.dispose(); } return false; }
    this.dispose();
    const root = new THREE.Group(); this.root = root; this.L = L; this.tick = []; this.tagged = {}; this.hooks = {}; this.when = []; this.talk = 0; this.progress = 0; this.fresh = true; this.beasts = []; this.outside = null;
    this.lights = L.lights.map(l => ({ ...l, pos: new THREE.Vector3(l.x, l.y, l.z) }));
    await this.setLook(env, look);
    const own = (geo, mat, parent = root) => { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent.add(m); return m; };
    if (ground) root.add(ground);
    if (gilt) { root.add(gilt); this.when.push({ o: gilt, when: gild.when }); }
    if (L.water) { const w = water({ ...L.water, R }); root.add(w); if (w.userData.follow) this.tick.push(() => { w.position.x = Math.round(R.cam.position.x / 50) * 50; w.position.z = Math.round(R.cam.position.z / 50) * 50; }); }
    if (L.grass && q.grass) { const g = grass({ height: L.height, ...L.grass, density: (L.grass.density || 1) * q.grass }); if (g) { root.add(g); if (L.grass.when) this.when.push({ o: g, when: L.grass.when }); } }

    const batch = new Batch(), shell = new Batch(), solid = new Batch(), r = rng(L.seed), groups = {};
    const group = key => groups[key] ||= (() => { const o = new THREE.Group(); root.add(o); return o; })();
    this.group = tag => { if (!this.tagged[tag]) { this.tagged[tag] = group('t:' + tag); this.tagged[tag].visible = !!L.tags?.[tag]; } return this.tagged[tag]; };
    const whenB = {};
    const counts = {}; for (const it of L.items) if (it.many) counts[it.m] = (counts[it.m] || 0) + 1;
    const fine = !!q.detail;
    for (const it of L.items) {
      if (it.many && !it.keep && counts[it.m] > 40 && r() > q.density) continue;
      E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); Q.setFromEuler(E);
      if (it.tag) {
        let o;
        if (it.prim) { o = new THREE.Mesh(primGeometry(it, fine), MT[it.m]); o.userData.own = true; o.receiveShadow = true; } else o = instance(K[it.m]);
        o.position.set(it.x, it.y, it.z); o.quaternion.copy(Q); o.scale.setScalar(it.s || 1); this.group(it.tag).add(o);
        continue;
      }
      const m = new THREE.Matrix4().compose(V.set(it.x, it.y, it.z), Q, S.setScalar(it.s || 1));
      let B = batch;
      if (it.when) { const k = String(it.when); if (!whenB[k]) { whenB[k] = { b: new Batch(), g: group('w:' + k) }; this.when.push({ o: whenB[k].g, when: it.when }); } B = whenB[k].b; }
      if (it.prim) { (it.when ? B : it.cast ? solid : L.indoor ? shell : batch).add({ name: 'prim', parts: [{ name: it.m, geo: primGeometry(it, fine), mat: MT[it.m] }] }, m); continue; }
      if (it.many || it.shadow === false) B.many(K[it.m], m, toColor(it.tint), it.shadow !== false, counts[it.m] > 150 ? (L.flight ? 450 : 160) : 0);
      else B.add(K[it.m], m, toColor(it.tint));
    }
    const dress = new Batch();
    for (const c of L.clutter) scatterClutter(L, c, q.dress, dress, MT);
    for (const g of L.greebles) greebles(L, g, q.dress, dress, MT);
    for (const b of dress.build(root, 200)) b.castShadow = q.dress >= 1 && b.castShadow;
    batch.build(root, L.flight ? 500 : 120); solid.build(root, 200);
    for (const k in whenB) whenB[k].b.build(whenB[k].g, 200);
    // Indoors the key light shines through the shell so that figures and furniture still cast shadows.
    for (const b of shell.build(root, 400)) b.castShadow = false;
    if (L.indoor) { const cs = contactShadows(L, K); if (cs) root.add(cs); }
    const decals = L.decals.filter((d, i) => d.keep || (i * 0.618) % 1 < Math.max(0.5, q.dress));
    for (const part of splitDecals(decals)) { const d = decalMesh(part, L.terrain ? L.height : null); if (d) root.add(d); }
    R.setLights(this.lights);
    for (const e of L.emitters) this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.color);
    for (const e of L.extras) {
      const parent = e.tag ? this.group(e.tag) : e.when ? group('x' + this.when.length) : root;
      if (e.when && !e.tag) this.when.push({ o: parent, when: e.when });
      this.extra(e, (geo, mat, p = parent) => own(geo, mat, p), MT, TX, parent, K);
    }
    for (const o of this.when) o.o.visible = shows(o.when, look);
    R.scene.add(root);
    return true;
  }
  show(tag, on, now) {
    const g = this.tagged[tag]; if (g) g.visible = on;
    const h = this.hooks[tag]; if (h?.tag) { h.on = on; if (now || this.fresh) h.k = on ? 1 : 0; }
  }
  // A value that eases toward whether a tag is on.
  hook(tag, rate = 1.5) { const h = this.hooks[tag] = { on: !!this.L.tags?.[tag], k: this.L.tags?.[tag] ? 1 : 0, tag: true }; this.tick.push(dt => { h.k = clamp(h.k + (h.on ? 1 : -1) * dt * rate, 0, 1); }); return h; }

  extra(e, own, MT, TX, root, K) {
    const R = this.R, fx = this.fx, q = R.q;
    const prop = (name, s = 1, x = e.x, y = e.y, z = e.z, parent = root) => { const o = instance(K[name], { shadow: e.shadow !== false }); o.position.set(x, y, z); o.scale.setScalar(s); o.rotation.y = e.ry || 0; parent.add(o); return o; };
    const halo = (color, r, a, x, y, z, parent) => { const m = own(new THREE.SphereGeometry(r, 20, 14), haloMaterial(color, a), parent); m.position.set(x, y, z); m.renderOrder = 8; return m; };
    switch (e.k) {
      case 'shaft': {
        const a = new THREE.Vector3(e.x, e.y, e.z), b = new THREE.Vector3(e.tx, e.ty, e.tz);
        const m = own(new THREE.CylinderGeometry(e.r * 0.6, e.r * 1.3, a.distanceTo(b), 16, 1, true), beamMaterial(e.color, e.a * 2.2));
        m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(UP, a.clone().sub(b).normalize()); m.renderOrder = 8; break;
      }
      case 'dust': {
        const r = rng(3), n = Math.round(e.n * Math.max(0.4, q.fx)), P = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) P.set([r.range(-e.r, e.r), r.range(-e.r, e.r) * (e.len ? 0.7 : 1), e.len ? r.range(-e.len, 100) : r.range(-e.r, e.r)], i * 3);
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
        const pts = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { ...cu(e.color, 1.5), uTime: U.uTime, uS: { value: e.len ? 900 : 160 } },
          vertexShader: 'uniform float uTime,uS; varying float vA; void main(){ vec4 mv=modelViewMatrix*vec4(position,1.); float s=fract(sin(dot(position,vec3(12.9,78.2,37.7)))*43758.5); vA=.4+.6*sin(uTime*(1.+s*2.)+s*40.)*.5+.3; vA*=smoothstep(0.,3.,-mv.z); gl_PointSize=clamp(uS*(.4+s)/max(-mv.z,1.),1.,24.); gl_Position=projectionMatrix*mv; }',
          fragmentShader: 'uniform vec3 uC; uniform float uA; varying float vA; void main(){ float d=length(gl_PointCoord-.5)*2.; gl_FragColor=vec4(uC*uA*vA*pow(max(1.-d,0.),2.),1.); }' }));
        pts.userData.own = pts.userData.ownMat = true; pts.frustumCulled = false; root.add(pts);
        if (!e.len) this.tick.push(dt => { pts.rotation.y += dt * 0.05; });
        break;
      }
      case 'clouds': {
        // Cumulus rendered in Blender, relit here from the sun and sky.
        const r = rng(5), n = Math.round(e.n * Math.max(0.5, q.fx)), g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
        const list = [];
        for (let i = 0; i < n; i++) {
          let x, z;
          if (e.ring) { const a = r() * 6.283, d = lerp(e.ring[0], e.ring[1], r() ** 0.8); x = Math.sin(a) * d; z = Math.cos(a) * d; }
          else { x = r.range(-e.spread, e.spread); z = r.range(Math.min(e.z0, e.z1), Math.max(e.z0, e.z1)); }
          const s = r.range(e.s0 || 90, e.s1 || 220) * (e.ring ? 0.6 + Math.hypot(x, z) / e.ring[1] : 1);
          let y = e.y + r() * (e.rise ?? 60) + s * 0.25;
          if (e.around) { const c = e.around(-z), a = r() * 6.283, d = e.around0 + r() * e.spread; x = c.x + Math.cos(a) * (d + s * 1.6); y = c.y + Math.sin(a) * (d + s); }
          list.push([x, y, z, s, Math.floor(r() * 4), r()]);
        }
        const d = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), k = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2);
        g.setAttribute('c', d); g.setAttribute('k', k); g.instanceCount = n;
        const u = { tP: { value: TX['tex/puffs.webp'] }, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uF: { value: new THREE.Color() }, uSun: { value: R.sunDir }, uTime: U.uTime, uO: { value: e.a ?? 0.95 } };
        const m = own(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u,
          vertexShader: `attribute vec4 c; attribute vec2 k; uniform vec3 uSun; uniform float uTime; varying vec2 vUv; varying vec3 vL; varying float vF;
            void main(){ vec3 w=c.xyz+vec3(sin(uTime*.01+k.y*6.)*20.,0.,0.); vec4 mv=viewMatrix*vec4(w,1.);
              vec3 sv=mat3(viewMatrix)*uSun; float fl=sv.x<0.?-1.:1.;
              vec2 q=position.xy*.5+.5; q.x=fl<0.?1.-q.x:q.x; vUv=(q*.98+.01+vec2(mod(k.x,2.),floor(k.x/2.)))*.5;
              float side=abs(sv.x); vL=vec3(clamp(sv.y*1.6+.25,0.,1.), clamp(side*1.2+.2,0.,1.), smoothstep(.2,1.,-sv.z));
              float dist=-mv.z; vF=smoothstep(c.w*.5,c.w*2.,dist); mv.xy+=position.xy*c.w*vec2(1.5,1.); gl_Position=projectionMatrix*mv; }`,
          fragmentShader: `uniform sampler2D tP; uniform vec3 uA,uB,uF; uniform float uO; varying vec2 vUv; varying vec3 vL; varying float vF;
            void main(){ vec4 t=texture2D(tP,vUv); if(t.a<.01) discard; vec3 l=t.rgb*t.rgb;
              vec3 c=uB*(.35+.9*l.b)+uA*(l.r*vL.x+l.g*vL.y*.8)+uA*vL.z*(1.-t.a)*1.5;
              gl_FragColor=vec4(mix(c,uF,.3),smoothstep(0.,1.,t.a)*uO*vF); }` }));
        m.frustumCulled = false; m.renderOrder = 6;
        const last = new THREE.Vector3(1e9, 0, 0);
        this.tick.push(() => {
          const C = cloudLight(R); u.uA.value.copy(C.a); u.uB.value.copy(C.b); u.uF.value.copy(C.f);
          const cp = R.cam.position; if (cp.distanceToSquared(last) < 900) return; last.copy(cp);
          for (const c of list) c[6] = (c[0] - cp.x) ** 2 + (c[1] - cp.y) ** 2 + (c[2] - cp.z) ** 2;
          list.sort((a, b) => b[6] - a[6]);
          list.forEach((c, i) => { d.setXYZW(i, c[0], c[1], c[2], c[3]); k.setXY(i, c[4], c[5]); }); d.needsUpdate = k.needsUpdate = true;
        });
        break;
      }
      case 'cloudsea': {
        // A heaving deck of cloud, displaced in the vertex shader and shaded by its own relief.
        const u = { tN: { value: TX['tex/cloud.webp'] }, uTime: U.uTime, uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uF: { value: new THREE.Color() }, uSun: { value: R.sunDir } };
        const g = new THREE.PlaneGeometry(2, 2, 160, 160).rotateX(-Math.PI / 2), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const f = v => Math.sign(v) * Math.abs(v) ** 2.4 * 4500; p.setX(i, f(p.getX(i))); p.setZ(i, f(p.getZ(i))); }
        const H = `uniform sampler2D tN; uniform float uTime;
          float hgt(vec2 p){ vec2 w=vec2(uTime*.0012,uTime*.0005); return textureLod(tN,p*.00045+w,0.).r*.6+textureLod(tN,p*.0016-w*1.5,1.).g*.28+textureLod(tN,p*.004+w*2.,1.).r*.12; }`;
        const m = own(g, new THREE.ShaderMaterial({ uniforms: u,
          vertexShader: H + `varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); float d=length(w.xz); w.y+=(hgt(w.xz)-.45)*45.*(1.-smoothstep(1200.,3000.,d)); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`,
          fragmentShader: H + `uniform vec3 uA,uB,uF,uSun; varying vec3 vW;
            void main(){ vec2 p=vW.xz; float d=length(p-cameraPosition.xz); float e=14.+d*.03;
              float c=hgt(p)+texture2D(tN,p*.02).g*.06; float cx=hgt(p+vec2(e,0.)), cz=hgt(p+vec2(0.,e)); float c0=hgt(p);
              vec3 n=normalize(vec3((c0-cx)*60./e,1.,(c0-cz)*60./e));
              vec2 sd=normalize(uSun.xz+1e-4); float sh=clamp(.7+(c0-hgt(p+sd*50.))*3.+(c0-hgt(p+sd*140.))*2.,.2,1.);
              float l=clamp(dot(n,normalize(uSun+vec3(0.,.35,0.))),0.,1.)*(.35+.65*sh);
              vec3 col=uB*(.7+.6*smoothstep(.25,.7,c))+uA*l*.85;
              vec3 v=normalize(vW-cameraPosition); col+=uA*pow(max(dot(v,uSun),0.),6.)*.4;
              gl_FragColor=vec4(mix(col,uF,smoothstep(300.,3200.,d)*.9),1.); }` }));
        m.position.y = e.y; m.frustumCulled = false;
        this.tick.push(() => { const C = cloudLight(R); u.uA.value.copy(C.a); u.uB.value.copy(C.b); u.uF.value.copy(C.f); });
        break;
      }
      case 'planet': {
        const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); root.add(g);
        const air = new THREE.Color(e.air ?? (e.clouds ? 0x4080ff : 0xff8040));
        const u = { tMap: { value: TX[`tex/${e.tex}.webp`] }, tC: { value: TX['tex/earthclouds.webp'] || TX[`tex/${e.tex}.webp`] }, uSun: { value: new THREE.Vector3() }, uTime: U.uTime, uK: { value: e.clouds ? 1 : 0 },
          uTint: { value: toColor(e.tint ?? 0xffffff) }, uAir: { value: air }, uBuild: { value: e.build || 0 }, uGain: { value: e.gain ?? 1.8 }, tNoise: { value: noiseTexture() } };
        const m = own(new THREE.SphereGeometry(e.r, 64, 32), new THREE.ShaderMaterial({ uniforms: u,
          vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
          fragmentShader: `uniform sampler2D tMap,tC,tNoise; uniform vec3 uSun,uTint,uAir; uniform float uTime,uK,uBuild,uGain; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
            void main(){ vec3 n=normalize(vN); float d=dot(n,uSun); vec3 a=texture2D(tMap,vUv).rgb*uTint; float c=texture2D(tC,vUv+vec2(uTime*.004,0.)).r*uK;
              float sea=step(a.r*1.2,a.b)*uK; vec3 col=mix(a*1.3,vec3(1.),c*.85); float lit=smoothstep(-.1,.6,d);
              vec3 o=col*lit*uGain+vec3(1.,.9,.8)*pow(max(dot(reflect(-uSun,n),vV),0.),40.)*sea*(1.-c)*.8;
              if(uBuild>0.){ // a world still under construction: bare lattice where the crust has yet to go on
                float k=texture2D(tNoise,vUv*vec2(1.,.5)+.2).r; float bare=smoothstep(uBuild,uBuild+.03,k);
                vec2 gr=abs(fract(vUv*vec2(48.,24.))-.5); float lat=smoothstep(.44,.48,max(gr.x,gr.y));
                vec2 cell=floor(vUv*vec2(160.,80.)); float sp=step(.93,fract(sin(dot(cell,vec2(12.9,78.2))+floor(uTime*3.))*43758.5));
                o=mix(o, vec3(.02,.025,.03)*(.3+lit)+vec3(1.,.6,.25)*(lat*.5+sp*1.5), bare)+vec3(1.,.7,.3)*exp(-abs(k-uBuild)*60.)*1.5; }
              float f=pow(1.-clamp(dot(n,vV),0.,1.),2.5); o+=uAir*f*(.2+lit)*1.2; o+=col*.02;
              gl_FragColor=vec4(o,1.); }` }), g);
        m.rotation.set(0.3, e.spin ?? 2.5, 0.2);
        const h = own(new THREE.SphereGeometry(e.r * 1.08, 48, 24), glowMat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*pow(f,2.2)*uA,1.); }', cu(air, 2.2), { side: THREE.BackSide }), g);
        h.renderOrder = 4;
        if (e.ring) {
          const rg = own(new THREE.RingGeometry(e.r * 1.35, e.r * 2.2, 96, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...cu(e.ring, 1), tNoise: { value: noiseTexture() }, uR: { value: e.r } }, vertexShader: VERT,
            fragmentShader: 'uniform vec3 uC; uniform float uR; uniform sampler2D tNoise; varying vec3 vP; void main(){ float r=(length(vP.xy)/uR-1.35)/.85; float b=texture2D(tNoise,vec2(r*.7,.3)).r; gl_FragColor=vec4(uC*(.5+b),smoothstep(0.,.1,r)*(1.-smoothstep(.8,1.,r))*smoothstep(.3,.6,b)*.8); }' }), g);
          rg.rotation.set(-1.25, 0.2, 0); rg.renderOrder = 5;
        }
        const fixed = e.sun && new THREE.Vector3(...e.sun).normalize();
        this.tick.push(dt => { m.rotation.y += dt * (e.rate ?? 0.03); u.uSun.value.copy(fixed || R.sunDir); });
        break;
      }
      case 'sun': { // a star hanging in the scene
        const m = own(new THREE.SphereGeometry(e.r, 32, 20), new THREE.ShaderMaterial({ uniforms: { ...cu(e.color, e.a ?? 4), uTime: U.uTime, tNoise: { value: noiseTexture() } }, vertexShader: VERT,
          fragmentShader: 'uniform vec3 uC; uniform float uA,uTime; uniform sampler2D tNoise; varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float n=texture2D(tNoise,vUv*4.+uTime*.01).r; gl_FragColor=vec4(mix(uC,vec3(1.),f*f*.5)*uA*(.5+.5*f)*(.8+.4*n),1.); }' }));
        m.position.set(e.x, e.y, e.z); const h = halo(e.color, e.r * 3.2, (e.a ?? 4) * 0.35, e.x, e.y, e.z);
        if (e.rise) this.tick.push(() => { m.position.y = h.position.y = e.y + e.rise * smooth(this.progress); });
        
        break;
      }
      case 'glow': { const m = halo(e.color, e.r, e.a ?? 1, e.x, e.y, e.z); if (e.pulse) this.tick.push((dt, t) => { m.material.uniforms.uA.value = (e.a ?? 1) * (0.7 + 0.3 * Math.sin(t * e.pulse + e.x)); }); // a glow that fills a room swells gently with speech; small ones flicker with each syllable
        if (e.talk) { let v = 0; const big = e.r > 2; this.tick.push(dt => { v = damp(v, this.talk, big ? 5 : 25, dt); m.material.uniforms.uA.value = (e.a ?? 1) * (0.6 + v * (big ? 1 : 1.6)); }); } break; }
      case 'sign': { // lettering on a screen or board
        const t = lettering(e.text, { w: 1024, h: Math.round(1024 * e.h / e.w), color: e.color, bg: e.bg === undefined ? '#04140a' : e.bg, glow: !e.flat, size: e.size, font: e.font });
        const mat = e.flat ? new THREE.MeshStandardMaterial({ map: t, roughness: 0.7, transparent: e.bg === null }) : new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1, 1, 1).multiplyScalar(e.k2 ?? 1.8), transparent: e.bg === null, depthWrite: e.bg !== null });
        const m = own(new THREE.PlaneGeometry(e.w, e.h), mat); m.userData.tex = t; m.position.set(e.x, e.y, e.z); m.rotation.set(e.rx || 0, e.ry || 0, 0, 'YXZ');
        if (e.parent) this.hooks[e.parent]?.o.add(m);
        break;
      }
      case 'float': { // a model hanging in the air, turning slowly
        const o = prop(e.m, e.s || 1); o.rotation.set(e.rx || 0, e.ry || 0, e.rz || 0, 'YXZ');
        if (e.id) this.hooks[e.id] = { o };
        const ph = e.x * 0.37 + e.z * 0.11, bob = e.bob ?? 0.2;
        this.tick.push((dt, t) => {
          o.position.y = e.y + Math.sin(t * 0.8 + ph) * bob;
          if (e.drift) { o.position.x = e.x + ((t * e.drift[0]) % (e.wrap || 1e9)); o.position.z = e.z + t * e.drift[1]; }
          o.rotation.y = (e.ry || 0) + (e.turn ? t * e.turn : Math.sin(t * 0.4 + ph) * (e.sway ?? 0.3));
          o.rotation.z = (e.rz || 0) + Math.sin(t * 0.6 + ph) * (e.roll ?? 0.04);
        });
        break;
      }
      case 'swarm': { // many copies of a model drifting together
        const r = rng(e.seed || 9), md = K[e.m], n = Math.round(e.n * Math.max(0.4, Math.min(1, q.density))), list = [];
        for (let i = 0; i < n; i++) {
          const p = e.at ? e.at(i, r) : [e.x + r.range(-e.sx, e.sx), e.y + r.range(-e.sy, e.sy), e.z + r.range(-e.sz, e.sz)];
          list.push({ p, s: (e.s || 1) * r.range(0.8, 1.25), ry: e.ry ?? r() * 6.28, ph: r() * 6.28, sp: r.range(0.5, 1.5) });
        }
        const ims = md.parts.map(pt => { const im = new THREE.InstancedMesh(pt.geo, pt.mat, n); im.frustumCulled = false; root.add(im); return im; });
        const M = new THREE.Matrix4();
        const place = t => {
          list.forEach((l, i) => {
            const w = e.wrap || 0; let z = l.p[2] + (e.vz || 0) * l.sp * t; if (w) z = e.z + ((((z - e.z + e.sz) % (2 * e.sz)) + 2 * e.sz) % (2 * e.sz)) - e.sz;
            E.set(e.tumble ? t * 0.5 * l.sp + l.ph : Math.sin(t + l.ph) * 0.1, l.ry + (e.tumble ? t * 0.3 : 0), e.tumble ? l.ph : 0, 'YXZ'); Q.setFromEuler(E);
            M.compose(V.set(l.p[0] + Math.sin(t * 0.5 + l.ph) * (e.bob ?? 1), l.p[1] + Math.sin(t * 0.7 + l.ph) * (e.bob ?? 1), z), Q, S.setScalar(l.s));
            for (const im of ims) im.setMatrixAt(i, M);
          });
          for (const im of ims) im.instanceMatrix.needsUpdate = true;
        };
        place(0); this.tick.push((dt, t) => { if (root.visible) place(t); });
        break;
      }
      case 'dome': { // the great dome splits and folds away
        const h = this.hook(e.hook, 0.45), halves = [0, Math.PI].map(a => { const o = prop(e.m, e.s || 1); o.rotation.y = a + (e.ry || 0); return o; });
        this.tick.push(() => {
          const k = smooth(1 - h.k);
          halves.forEach((o, i) => { const a = (e.ry || 0) + i * Math.PI, d = k * 16 * (e.s || 1); o.position.set(e.x + Math.cos(a) * d, e.y - k * k * 18 * (e.s || 1), e.z - Math.sin(a) * d); o.visible = h.k > 0.01; });
        });
        break;
      }
      case 'descend': { // ships settling into the sky
        const h = this.hook(e.hook, 0.3);
        const ships = e.list.map(([x, y, z, s, ry]) => { const o = prop(e.m, s, x, y, z); o.rotation.y = ry; o.traverse(c => { c.castShadow = false; }); return o; });
        this.tick.push((dt, t) => ships.forEach((o, i) => { const [x, y, z] = e.list[i], k = 1 - (1 - clamp(h.k * 1.4 - i * 0.05, 0, 1)) ** 3; o.visible = h.k > 0; o.position.set(x, y + (1 - k) * 500 + Math.sin(t * 0.5 + i) * 2, z - (1 - k) * 300); }));
        break;
      }
      case 'approach': { // missiles closing on the window
        const h = this.hook(e.hook, 0.08);
        const ms = e.list.map(([x, y, z]) => { const o = prop(e.m, e.s || 1, x, y, z); halo(0xff8030, 2.5, 2, 0, 0, -3.5, o); return o; });
        this.tick.push((dt, t) => ms.forEach((o, i) => { const [x, y, z] = e.list[i]; o.visible = h.on; o.position.set(x * (1 - h.k * 0.5) + Math.sin(t * 2 + i) * 0.5, y * (1 - h.k * 0.4), lerp(z, e.to, h.k)); }));
        break;
      }
      case 'tube': { // a tunnel swept along a path
        const g = tube(e.pts, e.r, { n: e.n || 28, mat: e.mat, tint: e.tint, tile: e.tile || 6, squash: e.squash, bump: e.bump, arc: e.arc, from: e.from, inside: e.inside !== false, ao: e.ao });
        const m = new THREE.Mesh(g, MT[e.mat]); m.userData.own = true; m.receiveShadow = !e.lit; root.add(m);
        if (e.lights) { // bands of light racing down the tunnel
          const lg = tube(e.pts, e.r * 0.985, { n: 24, mat: 'glow', tile: 1, squash: e.squash });
          const lm = own(lg, glowMat(`uniform float uGap,uLen; void main(){ float z=vUv.y; float band=1.-smoothstep(0.,.04,abs(fract(z/uGap)-.5)); float run=exp(-abs(fract(z/uGap*.1+uTime*.4)-.5)*14.);
            float lanes=(1.-smoothstep(.0,.012,abs(fract(vUv.x/uLen*8.)-.5)))*.5; float d=length(vP-cameraPosition); float f=1.-smoothstep(150.,900.,d);
            gl_FragColor=vec4(uC*(band*1.2+lanes*(.3+run*2.))*f*uA,1.); }`, { ...cu(e.lights, e.a ?? 1), uGap: { value: e.gap || 24 }, uLen: { value: Math.max(1, Math.round(e.r * 6.283)) } }));
          lm.renderOrder = 5;
        }
        break;
      }
      case 'hyper': { // the churning walls of hyperspace
        const g = tube(e.pts, e.r, { n: 40, mat: 'glow', tile: 1 });
        const len = Math.max(1, Math.round(e.r * 6.283));
        own(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...cu(e.color, e.a ?? 1), uC2: { value: new THREE.Color(e.color2) }, uTime: U.uTime, tNoise: { value: noiseTexture() }, uLen: { value: len } }, vertexShader: VERT,
          fragmentShader: `uniform vec3 uC,uC2; uniform float uA,uTime,uLen; uniform sampler2D tNoise; varying vec2 vUv; varying vec3 vP;
            void main(){ vec2 p=vec2(vUv.x/uLen, vUv.y*.002); float tw=p.x+p.y*.6+uTime*.05;
              float a=texture2D(tNoise,vec2(tw*3.,p.y*1.5+uTime*.3)).r, b=texture2D(tNoise,vec2(tw*7.-uTime*.1,p.y*4.+uTime*.6)).g;
              float lane=floor(p.x*90.); float streak=smoothstep(.6,.85,texture2D(tNoise,vec2(lane*.137,p.y*.8+uTime*.5)).b)*(1.-abs(fract(p.x*90.)-.5)*2.);
              vec3 hue=.5+.5*cos(6.283*(a*1.2+p.y*.3+uTime*.05+vec3(0.,.33,.67)));
              vec3 c=mix(uC,uC2,smoothstep(.35,.65,b))*(.1+smoothstep(.4,.8,a)*.9)+hue*streak*.6;
              float d=length(vP-cameraPosition); c=mix(c,uC2*.8+vec3(.3),smoothstep(200.,900.,d));
              gl_FragColor=vec4(c*uA,1.); }` }));
        break;
      }
      case 'holo': { // a turning star chart above a table
        const r = rng(21), n = 500, P = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { const d = Math.sqrt(r()) * e.r, a = (i % 3) * 2.09 + d / e.r * 4 + r.range(-0.4, 0.4); P.set([Math.cos(a) * d, r.range(-1, 1) * 0.12 * e.r * (1 - d / e.r), Math.sin(a) * d], i * 3); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
        const pts = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(e.color).multiplyScalar(3), size: 0.025 * e.r, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
        pts.userData.own = pts.userData.ownMat = true; pts.position.set(e.x, e.y, e.z); pts.rotation.x = 0.35; root.add(pts);
        const cone = own(new THREE.CylinderGeometry(e.r, e.r * 0.6, 0.8 * e.r, 24, 1, true), glowMat('void main(){ gl_FragColor=vec4(uC*(1.-vUv.y)*.12*uA,1.); }', cu(e.color, 1)));
        cone.position.set(e.x, e.y - 0.4 * e.r, e.z);
        const core = halo(e.color, e.r * 0.5, 0.8, e.x, e.y, e.z);
        let v = 0; this.tick.push(dt => { pts.rotation.y += dt * 0.25; v = damp(v, this.talk, 15, dt); core.material.uniforms.uA.value = 0.6 + v * 2; });
        break;
      }
      case 'face': { // the screen of a thinking machine
        const h = e.hook ? this.hook(e.hook, 1.2) : { k: 1 };
        const u = { ...cu(e.color, 1), uTime: U.uTime, tNoise: { value: noiseTexture() }, uT: { value: 0 }, uAsp: { value: e.w / e.h } };
        const m = own(new THREE.PlaneGeometry(e.w, e.h), new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT,
          fragmentShader: `uniform vec3 uC; uniform float uA,uTime,uT,uAsp; uniform sampler2D tNoise; varying vec2 vUv;
            void main(){ vec2 p=(vUv-.5)*vec2(uAsp,1.); float r=length(p);
              float wave=0.; for(int i=0;i<3;i++){ float f=float(i); float y=sin(p.x*(9.+f*5.)+uTime*(3.+f*2.))*(.02+uT*.16)*exp(-p.x*p.x*6.); wave+=exp(-abs(p.y-y)*90.); }
              float rings=exp(-abs(r-.3)*80.)+exp(-abs(r-(.36+uT*.05))*120.)*.6;
              vec2 g=abs(fract(vUv*vec2(16.,10.))-.5); float grid=smoothstep(.47,.5,max(g.x,g.y))*.08;
              float scan=.85+.15*sin(vUv.y*300.);
              gl_FragColor=vec4(vec3(.004,.006,.01)+uC*(wave*1.6+rings+grid+exp(-r*5.)*(.15+uT*.6))*scan*uA,1.); }` }));
        m.position.set(e.x, e.y, e.z); m.rotation.y = e.ry || 0;
        const off = e.off && this.hook(e.off, 3);
        this.tick.push(dt => { u.uA.value = h.k; u.uT.value = damp(u.uT.value, this.talk, 12, dt); m.visible = !(off && off.k > 0.5); });
        break;
      }
      case 'lattice': { // scaffolding around a world being built
        const m = own(new THREE.IcosahedronGeometry(e.r, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(e.color).multiplyScalar(e.a ?? 1.5), wireframe: true, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
        m.position.set(e.x, e.y, e.z);
        for (let i = 0; i < 3; i++) { const t = own(new THREE.TorusGeometry(e.r * (1.15 + i * 0.12), e.r * 0.008, 6, 96), new THREE.MeshBasicMaterial({ color: new THREE.Color(e.color).multiplyScalar(2) })); t.position.copy(m.position); t.rotation.set(1.2 + i * 0.5, i, 0); this.tick.push(dt => { t.rotation.z += dt * (0.05 + i * 0.03); }); }
        this.tick.push(dt => { m.rotation.y += dt * 0.02; });
        break;
      }
      case 'portal': {
        const m = own(new THREE.CircleGeometry(e.r, 64), glowMat(`void main(){ vec2 p=vUv*2.-1.; float r=length(p), a=atan(p.y,p.x);
          float n=texture2D(tNoise,vec2(a*.32+r*.5-uTime*.2,r*.4-uTime*.3)).r; float rim=exp(-abs(r-.9)*18.);
          gl_FragColor=vec4(uC*(rim*3.+(1.-r)*.6+smoothstep(.4,.8,n)*(1.-r)*1.5)*uA,1.); }`, cu(e.color, 1.2)));
        m.position.set(e.x, e.y, e.z); m.rotation.y = e.ry || 0; break;
      }
      case 'battle': { // distant exchanges of fire
        let t0 = 0; const a = new THREE.Vector3(), b = new THREE.Vector3();
        this.tick.push(dt => {
          t0 -= dt; if (t0 > 0 || (e.cease && this.cease)) return; t0 = (e.every || 0.15) / Math.max(0.4, q.fx);
          const c = R.cam.position, s = Math.random() < 0.5 ? -1 : 1;
          a.set(c.x + s * (e.near + Math.random() * e.far), c.y + (Math.random() - 0.5) * e.far, c.z - 150 - Math.random() * 500);
          b.set(a.x - s * (100 + Math.random() * 300), a.y + (Math.random() - 0.5) * 150, a.z + (Math.random() - 0.5) * 200);
          fx.beam(a, b, s > 0 ? e.c1 : e.c2, 0.8, 0.25, 4);
          if (Math.random() < 0.25) fx.glowAt(b, 0xff9040, 30, 0.6, 4);
        });
        break;
      }
      case 'streamers': { // ribbons and confetti over a crowd
        const r = rng(4), n = Math.round(e.n * Math.max(0.4, q.fx)), g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
        const A = new Float32Array(n * 4), C = new Float32Array(n * 3), col = new THREE.Color();
        for (let i = 0; i < n; i++) { A.set([r.range(-e.sx, e.sx), r.range(e.y0, e.y1), r.range(e.z0, e.z1), r()], i * 4); col.set(r.pick(e.colors)); C.set([col.r, col.g, col.b], i * 3); }
        g.setAttribute('a', new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute('c', new THREE.InstancedBufferAttribute(C, 3)); g.instanceCount = n;
        const m = own(g, new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uS: { value: e.s || 0.3 }, uB: { value: new THREE.Vector2(e.y0, e.y1 - e.y0) } },
          vertexShader: `attribute vec4 a; attribute vec3 c; uniform float uTime,uS; uniform vec2 uB; varying vec3 vC;
            void main(){ float t=uTime*(1.+a.w*2.)+a.w*50.; vec3 p=a.xyz; p.y=uB.x+mod(a.y-uB.x-uTime*(1.+a.w),uB.y); p.x+=sin(t*.4)*1.5;
              float long_=step(.8,a.w); vec2 q=position.xy*vec2(uS,uS*mix(1.4,9.,long_)); float an=t; q=mat2(cos(an),sin(an),-sin(an),cos(an))*q;
              vec4 mv=viewMatrix*vec4(p,1.); q*=smoothstep(6.,20.,-mv.z); mv.xy+=q*vec2(.4+.6*abs(sin(t*1.3)),1.); vC=c*(.6+.5*abs(sin(t*1.3))); gl_Position=projectionMatrix*mv; }`,
          fragmentShader: 'varying vec3 vC; void main(){ gl_FragColor=vec4(vC,1.); }' }));
        m.frustumCulled = false; break;
      }
      case 'fountain': this.tick.push(dt => { for (let i = 0; i < 40 * dt * q.fx + Math.random(); i++) { const a = Math.random() * 6.28; fx.emit(e.x, e.y, e.z, { color: 0xa0d8ff, i: 0.8, a: 0.6, s0: 0.03, s1: 0.02, vx: Math.cos(a) * 0.9, vz: Math.sin(a) * 0.9, vy: 1.8, grav: 7, life: 0.75 }); } }); break;
      case 'steam': this.tick.push(dt => { if (Math.random() < dt * 5 * q.fx * (e.rate || 1)) fx.emit(e.x, e.y, e.z, { soft: true, k: 1, color: e.color ?? 0xc8c8c8, a: e.a ?? 0.18, s0: 0.1 * (e.s || 1), s1: 0.7 * (e.s || 1), vy: 0.6 * (e.s || 1), vx: e.vx || 0.05, vz: e.vz || 0, life: 2, fin: 4, spin: 0.4 }); }); break;
      case 'sparks': this.tick.push(dt => { if (Math.random() < dt * (e.rate || 0.8)) fx.burst(V.set(e.x, e.y, e.z), { color: e.color ?? 0xffb060, n: 10, speed: 3, size: 0.03, life: 0.6 }); }); break;
      case 'beacon': { const m = halo(e.color, e.r || 0.6, 2, e.x, e.y, e.z); this.tick.push((dt, t) => { m.material.uniforms.uA.value = Math.max(0, Math.sin(t * (e.rate || 5))) * 3; }); break; }
      case 'beast': this.beasts.push(e); break;
      case 'outside': this.outside = e; break;
      case 'mess': { const b = new Batch(); scatterClutter(this.L, e, q.dress, b, MT); b.build(root, 200); break; }
      case 'plain': { const m = own(new THREE.CircleGeometry(e.r || 600, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: e.color, roughness: 1 })); m.position.set(e.x || 0, e.y, e.z || 0); m.receiveShadow = true; break; }
    }
  }

  update(dt, t) {
    if (!this.root) return;
    this.fresh = false;
    for (const f of this.tick) f(dt, t);
  }
}
