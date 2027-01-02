// Turns a layout into lit geometry, and keeps the moving parts of each place alive.
import * as THREE from './three.js';
import { model, instance, Batch } from './kit.js';
import { material, U, noiseTexture, hasRelief } from './materials.js';
import { box, cylinder, withEdges } from './shapes.js';
import { decalMaterial, decalMesh } from './decals.js';
import { terrain, water, grass } from './ground.js';
import { water as lake } from './water.js';
import { tex } from './assets.js';
import { rng, lerp } from '../util.js';

const CL = { a: new THREE.Color(), b: new THREE.Color(), f: new THREE.Color() };
function cloudLight(R) {
  const { L, o } = R.env, f = R.post.grade.uFog.value;
  CL.a.copy(L.sun).multiplyScalar(Math.min(1.5, L.power * 0.45) * (o.cloudK ?? 1));
  CL.b.copy(L.zen).lerp(L.hor, 0.5).multiplyScalar(o.cloudAmb ?? 0.9);
  CL.f.setRGB(f.x, f.y, f.z);
  return CL;
}

export const toColor = t => (t === undefined ? null : Array.isArray(t) ? new THREE.Color(t[0], t[1], t[2]) : new THREE.Color(t));
const Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

export function paint(g, tint, ao) {
  const c = toColor(tint) || new THREE.Color(1, 1, 1), p = g.attributes.position, n = p.count, col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b, ao ? ao(p.getX(i), p.getY(i), p.getZ(i)) : 1], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return g;
}
export function flipInside(g) {
  const idx = g.index.array, n = g.attributes.normal;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  g.clearGroups();
}
// Builders an area supplies in place of these.
export const OVERRIDE = { extras: new Set(), ground: {} };

export function primGeometry(it) {
  let g; const tile = it.tile || 3;
  if (it.prim === 'box') {
    const tall = it.h > 1.5 && !it.rx && !it.rz, thin = Math.min(it.w, it.h, it.d);
    // Deep relief keeps sharp edges for the shader to break; everything else is chamfered.
    const bevel = it.bevel ?? (it.flat || it.m === 'glow' || hasRelief(it.m) || thin < 0.03 || thin > 6 ? 0 : Math.min(0.025, thin * 0.15));
    g = box(it.w, it.h, it.d, { tile, off: [it.x, it.y, it.z], bevel, rows: tall ? 4 : 1, inside: !!it.open, edges: !it.open && !it.flat });
    return paint(g, it.tint, tall ? (x, y) => { const u = (y + it.h / 2) / it.h; return 0.62 + 0.38 * Math.min(1, u * 4) - (u > 0.99 ? 0.25 : 0); } : null);
  }
  if (it.prim === 'cyl') {
    if (!it.open && !it.arc && it.r2 > 0.01) return paint(cylinder(it.r, it.r2, it.h, { n: it.n, tile, bevel: Math.min(0.03, it.r * 0.08) }), it.tint);
    g = new THREE.CylinderGeometry(it.r2, it.r, it.h, it.n, 1, !!it.open, 0, it.arc || Math.PI * 2);
    const uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal, circ = Math.max(1, Math.round(Math.PI * 2 * it.r / tile));
    for (let i = 0; i < uv.count; i++) { if (Math.abs(n.getY(i)) > 0.9) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); else uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * it.h / tile); }
    if (it.open) flipInside(g);
    return paint(withEdges(g, it.open ? 'none' : 'curved'), it.tint);
  }
  g = new THREE.SphereGeometry(it.r, 32, 16, 0, Math.PI * 2, 0, it.half ? Math.PI / 2 : Math.PI);
  g.scale(it.sx, it.sy, it.sz);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(it.r * 1.5)), uv.getY(i) * Math.max(1, it.r * 0.5));
  if (it.inside) flipInside(g);
  return paint(withEdges(g, it.inside ? 'none' : 'curved'), it.tint);
}

// Soft occlusion where furniture and walls meet the floor.
function contactShadows(L, K) {
  const P = [], Q = [], S = [], I = [];
  const add = (x, z, hw, hd, ry, soft, k, y = 0) => {
    const c = Math.cos(ry), s = Math.sin(ry), o = P.length / 3;
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const lx = i * (hw + soft), lz = j * (hd + soft);
      P.push(x + lx * c + lz * s, y + 0.02, z - lx * s + lz * c); Q.push(lx, lz); S.push(hw, hd, soft, k);
    }
    I.push(o, o + 2, o + 1, o, o + 3, o + 2);
  };
  for (const it of L.items) {
    if (it.tag || (it.many && !it.clutter) || it.rx || it.rz) continue;
    if (it.prim) { if (it.prim === 'box' && it.h > 0.3 && Math.abs(it.y - it.h / 2) < 0.05 && it.m !== 'glow') add(it.x, it.z, it.w / 2, it.d / 2, it.ry, Math.min(0.7, 0.2 + it.h * 0.3), 0.4); continue; }
    const b = K[it.m].box, s = it.s || 1; if (it.y > 0.1 || b.max.y < 0.15 || b.min.y > 0.1) continue;
    const hw = (b.max.x - b.min.x) / 2 * s, hd = (b.max.z - b.min.z) / 2 * s, cx = (b.max.x + b.min.x) / 2 * s, cz = (b.max.z + b.min.z) / 2 * s;
    if (hw < 0.12 && hd < 0.12) continue;
    const c = Math.cos(it.ry), sn = Math.sin(it.ry), h = b.max.y * s;
    add(it.x + cx * c + cz * sn, it.z - cx * sn + cz * c, hw * 0.85, hd * 0.85, it.ry, Math.min(0.6, 0.2 + h * 0.25), 0.5);
  }
  if (!I.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('q', new THREE.Float32BufferAttribute(Q, 2)); g.setAttribute('s', new THREE.Float32BufferAttribute(S, 4)); g.setIndex(I);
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

const TEX = { planet: e => [`tex/${e.tex}.webp`, ...(e.clouds ? ['tex/earthclouds.webp'] : [])], clouds: () => ['tex/puffs.webp'], cloudsea: () => ['tex/cloud.webp'] };

export class Scenery {
  constructor(R, fx) { this.R = R; this.fx = fx; this.root = null; this.tagged = {}; this.tick = []; this.hooks = {}; }

  dispose() {
    if (!this.root) return;
    this.root.traverse(o => {
      if (o.userData.own) o.geometry.dispose();
      if (o.userData.ownMat) o.material.dispose();
      if (o.userData.tex) o.userData.tex.dispose();
      if (o.isInstancedMesh) o.dispose();
      o.userData.free?.();
    });
    this.R.scene.remove(this.root); this.root = null; this.tagged = {}; this.hooks = {}; this.when = []; this.fx.clear(); this.R.setLights([]);
  }

  async setLook(env, look) {
    this.look = look; this.env = env;
    await this.R.setEnv(env);
    this.base = { pane: U.uPane.value.clone(), fog: this.R.post.grade.uFog.value.clone(), exp: env.exp ?? 1, sun: this.R.sun.intensity, hemi: this.R.hemi.intensity, env: this.R.scene.environmentIntensity };
    for (const l of this.lights || []) l.k = env.lightK ?? 1;
    this.fx.setWeather(env.weather);
    for (const o of this.when || []) o.o.visible = !o.when || o.when === look;
    const w = this.hooks.water?.material.uniforms;
    if (w?.uSunC && w.uHor && w.uZen) { const { L } = this.R.env; w.uSunC.value.copy(L.sun).multiplyScalar(this.R.sun.intensity); w.uHor.value.set(this.L.water.sky ?? env.fog ?? L.hor); w.uZen.value.copy(L.zen).multiplyScalar(1.2); }
  }

  async build(L, env, look, alive = () => true) {
    const R = this.R, q = R.q;
    const names = new Set(), mats = new Set(), texs = new Set();
    for (const it of L.items) (it.prim ? mats : names).add(it.m);
    for (const e of L.extras) { for (const t of TEX[e.k]?.(e) || []) texs.add(t); if (typeof e.m === 'string') names.add(e.m); if (e.mat) mats.add(e.mat); }
    const own = this.own = (geo, mat, parent = this.root) => { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent.add(m); return m; };
    const [mods, mt, tx] = await Promise.all([Promise.all([...names].map(async n => [n, await model(n)])), Promise.all([...mats].map(async n => [n, await material(n)])), Promise.all([...texs].map(async n => [n, await tex(n, { srgb: !n.includes('cloud') && !n.includes('puffs'), repeat: !n.includes('puffs'), clampV: !n.endsWith('/cloud.webp') })]))]);
    const K = Object.fromEntries(mods), MT = Object.fromEntries(mt), TX = Object.fromEntries(tx);
    const dm = L.decals.length ? await decalMaterial() : null;
    const G = OVERRIDE.ground;
    const ground = L.terrain ? await (G.terrain || terrain)({ height: L.height, ...L.terrain }, L, R) : null;
    if (!alive()) { if (ground) ground.traverse(o => { o.geometry?.dispose(); o.material?.dispose(); }); return false; }
    this.dispose();
    const root = new THREE.Group(); this.root = root; this.L = L; this.tick = []; this.tagged = {}; this.hooks = {}; this.when = []; this.K = K;
    this.lights = L.lights.map(l => ({ ...l, pos: new THREE.Vector3(l.x, l.y, l.z) }));
    await this.setLook(env, look);
    this.MT = MT; this.TX = TX;
    if (ground) { root.add(ground); this.hooks.ground = ground; }
    if (L.water) { this.hooks.water = (G.water || (q.field && R.floatOK ? lake : water))({ ...L.water, R }, L, this); if (this.hooks.water) root.add(this.hooks.water); }
    if (L.grass && q.grass) { const g = (G.grass || grass)({ height: L.height, ...L.grass, density: (L.grass.density || 1) * q.grass }, L, this); if (g) { root.add(g); this.hooks.grass = g; } }

    const batch = new Batch(), shell = new Batch(), r = rng(L.seed), groups = {};
    const counts = {}; for (const it of L.items) if (it.many) counts[it.m] = (counts[it.m] || 0) + 1;
    for (const it of L.items) {
      if (it.hide || (it.min && (q.density < it.min)) || (it.max && q.density >= it.max)) continue;
      if (it.clutter ? r() > q.density * 1.1 : it.many && counts[it.m] > 40 && !it.keep && r() > q.density) continue;
      E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); Q.setFromEuler(E);
      if (it.tag) {
        const g = groups[it.tag] ||= (() => { const o = new THREE.Group(); root.add(o); this.tagged[it.tag] = o; return o; })();
        let o;
        if (it.prim) { o = new THREE.Mesh(primGeometry(it), MT[it.m]); o.userData.own = true; o.receiveShadow = true; o.castShadow = !L.indoor; }
        else if (it.tint) { o = new THREE.Group(); const b = new Batch(); b.add(K[it.m], new THREE.Matrix4(), toColor(it.tint)); b.build(o); }
        else o = instance(K[it.m]);
        o.position.set(it.x, it.y, it.z); o.quaternion.copy(Q); if (it.sv) o.scale.set(...it.sv); else o.scale.setScalar(it.s || 1); g.add(o);
        if (it.tag.startsWith('sway')) this.tick.push((dt, t) => { o.rotation.set(Math.sin(t * 0.9 + it.x) * 0.04, (it.ry || 0) + Math.sin(t * 0.4 + it.z) * 0.3, Math.cos(t * 0.7 + it.z) * 0.04); });
        continue;
      }
      const m = new THREE.Matrix4().compose(V.set(it.x, it.y, it.z), Q, it.sv ? S.set(...it.sv) : S.setScalar(it.s || 1));
      if (it.prim) { (L.indoor && !it.cast || it.cast === false ? shell : batch).add({ name: 'prim', parts: [{ name: it.m, geo: primGeometry(it), mat: MT[it.m] }] }, m); continue; }
      if (it.many || it.shadow === false) batch.many(K[it.m], m, toColor(it.tint), it.shadow !== false, counts[it.m] > 150 ? (L.flight ? 450 : 160) : 0);
      else if (it.cast === false) shell.add(K[it.m], m, toColor(it.tint));
      else batch.add(K[it.m], m, toColor(it.tint));
    }
    batch.build(root, L.flight ? 500 : 120);
    // Indoors the key light shines through the shell so that figures and furniture still cast shadows.
    for (const b of shell.build(root, 400)) b.castShadow = false;
    if (L.indoor && !L.float && L.contact !== false) { const cs = contactShadows(L, K); if (cs) root.add(cs); }
    if (dm) {
      const list = q.density < 0.5 ? L.decals.filter((d, i) => i % 2 === 0 || d.a > 0.8) : L.decals;
      for (const [part, h] of [[list.filter(d => !d.ground), null], [list.filter(d => d.ground), L.height]]) { const m = part.length && decalMesh(part, dm, h); if (m) root.add(m); }
    }
    this.emitters = L.emitters.map(e => Object.assign(this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.color), { tag: e.tag }));
    for (const t of new Set([...L.lights, ...L.emitters].map(l => l.tag))) if (t) this.show(t, false);
    this.relamp();
    for (const e of L.extras) this.extra(e, own, MT, TX, root);
    for (const o of this.when) o.o.visible = !o.when || o.when === look;
    R.scene.add(root);
    return true;
  }
  relamp() { this.R.setLights(this.lights.filter(l => !l.off)); }
  show(tag, on) {
    if (this.tagged[tag]) this.tagged[tag].visible = on;
    for (const l of this.lights || []) if (l.tag === tag) l.off = !on;
    for (const e of this.emitters || []) if (e.tag === tag) e.off = !on;
    if (this.lights) this.relamp();
  }
  // Tagged extras wait for their cue.
  tag(e, o) { if (e.tag) { (this.tagged[e.tag] ||= (() => { const g = new THREE.Group(); this.root.add(g); return g; })()).add(o); } else this.root.add(o); return o; }

  extra(e, own, MT, TX, root) {
    const R = this.R, q = R.q;
    if (OVERRIDE.extras.has(e.k)) { (this.hooks.later ||= []).push(e); return; }
    switch (e.k) {
      case 'shaft': {
        const a = new THREE.Vector3(e.x, e.y, e.z), b = new THREE.Vector3(e.tx, e.ty, e.tz);
        const m = own(new THREE.CylinderGeometry(e.r * 0.6, e.r * 1.3, a.distanceTo(b), 16, 1, true), beamMaterial(e.color, e.a * 2.2));
        m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(UP, a.clone().sub(b).normalize()); m.renderOrder = 8; break;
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
          list.push([x, e.y + r() * (e.rise ?? 60) + s * 0.25, z, s, Math.floor(r() * 4), r()]);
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
        m.frustumCulled = false; m.renderOrder = 6; this.hooks.clouds = m;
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
        m.position.y = e.y; m.frustumCulled = false; this.hooks.cloudsea = m;
        this.tick.push(() => { const C = cloudLight(R); u.uA.value.copy(C.a); u.uB.value.copy(C.b); u.uF.value.copy(C.f); m.position.x = R.cam.position.x; m.position.z = R.cam.position.z; });
        break;
      }
      case 'holo': { // a turning hologram over a table
        const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); root.add(g);
        const core = own(new THREE.IcosahedronGeometry(e.r * 0.45, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color(e.color).multiplyScalar(1.2), wireframe: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), g);
        const shell = own(new THREE.SphereGeometry(e.r, 32, 16), glowMat(`void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); vec2 q=abs(fract(vUv*vec2(24.,12.))-.5);
          float l=smoothstep(.44,.5,max(q.x,q.y)); float sw=exp(-abs(fract(vUv.y-uTime*.2)-.5)*20.); gl_FragColor=vec4(uC*(l*.35+pow(f,3.)*.6+sw*.4)*uA,1.); }`, cu(e.color, 0.4)), g);
        const cone = own(new THREE.CylinderGeometry(e.r, e.r * 0.7, e.r * 1.6, 24, 1, true), beamMaterial(e.color, 0.25), g); cone.position.y = -e.r * 0.7; cone.rotation.x = Math.PI;
        const r = rng(e.x * 10 + 3), pts = []; for (let i = 0; i < 40; i++) { const v = new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize().multiplyScalar(e.r * r.range(0.5, 0.95)); pts.push(v.x, v.y, v.z); }
        const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
        const stars = new THREE.Points(pg, new THREE.PointsMaterial({ color: new THREE.Color(e.color2 || 0xffa040).multiplyScalar(3), size: e.r * 0.06, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
        stars.userData.own = stars.userData.ownMat = true; g.add(stars);
        this.hooks.holo = g;
        this.tick.push((dt, t) => { core.rotation.y = t * 0.5; core.rotation.x = t * 0.3; shell.rotation.y = -t * 0.15; stars.rotation.y = t * 0.25; });
        break;
      }
      case 'spin': { // a model turning slowly in place
        const o = instance(this.K[e.m], { shadow: false }); o.position.set(e.x, e.y, e.z); o.scale.setScalar(e.s || 1); o.rotation.set(e.rx || 0, e.ry || 0, e.rz || 0, 'YXZ');
        const g = new THREE.Group(); g.position.copy(o.position); o.position.set(0, 0, 0); g.rotation.set(e.rx || 0, 0, e.rz || 0); o.rotation.set(0, e.ry || 0, 0); g.add(o); root.add(g);
        this.when.push({ o: g, when: e.when });
        this.tick.push(dt => { o.rotation.y += dt * (e.rate ?? 0.05); });
        break;
      }
      case 'drift': { // traffic crossing in the distance
        if (!e.n) break;
        const r = rng(17 + e.y), n = Math.ceil(e.n * Math.min(1, q.density + 0.2)), list = [], md = this.K[e.m], M = new THREE.Matrix4(), q4 = new THREE.Quaternion().setFromAxisAngle(UP, (e.v || 10) < 0 ? -Math.PI / 2 : Math.PI / 2);
        for (let i = 0; i < n; i++) list.push(e.even ? { x: -e.span + i * 2 * e.span / n, y: e.y, z: e.z, v: e.v, s: 1 } : { x: r.range(-e.span, e.span), y: e.y + r.range(-e.rise, e.rise), z: e.z + r.range(-e.depth, e.depth), v: (e.v || 10) * r.range(0.8, 1.2), s: (e.s || 1) * (e.rise ? r.range(0.8, 1.2) : 1) });
        const ims = md.parts.map(p => { const im = new THREE.InstancedMesh(p.geo, p.mat, n); im.frustumCulled = false; if (e.tints) list.forEach((_, i) => im.setColorAt(i, new THREE.Color(e.tints[i % e.tints.length]))); root.add(im); return im; });
        const place = t => { list.forEach((s, i) => { const x = ((((s.x + t * s.v + e.span) % (2 * e.span)) + 2 * e.span) % (2 * e.span)) - e.span; M.compose(V.set(x, s.y, s.z), q4, S.setScalar(s.s)); for (const im of ims) im.setMatrixAt(i, M); }); for (const im of ims) im.instanceMatrix.needsUpdate = true; };
        place(0); this.tick.push((dt, t) => place(t));
        break;
      }
      case 'planet': {
        const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); this.tag(e, g); if (e.tag) this.show(e.tag, false); (this.hooks.planets ||= []).push(g); g.userData.at = g.position.clone();
        const u = { tMap: { value: TX[`tex/${e.tex}.webp`] }, tC: { value: TX['tex/earthclouds.webp'] || TX[`tex/${e.tex}.webp`] }, uSun: { value: new THREE.Vector3() }, uTime: U.uTime, uK: { value: e.clouds ? 1 : 0 }, uG: { value: e.gain ?? 1 }, uH: { value: new THREE.Color(e.halo ?? (e.clouds ? 0x4080ff : 0xff8040)) } };
        const m = own(new THREE.SphereGeometry(e.r, 64, 32), new THREE.ShaderMaterial({ uniforms: u,
          vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
          fragmentShader: `uniform sampler2D tMap,tC; uniform vec3 uSun; uniform float uTime,uK,uG; uniform vec3 uH; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
            void main(){ vec3 n=normalize(vN); float d=dot(n,uSun); vec3 a=texture2D(tMap,vUv).rgb; float c=texture2D(tC,vUv+vec2(uTime*.004,0.)).r*uK;
              float sea=step(a.r*1.2,a.b)*uK; vec3 col=mix(a*1.3,vec3(.8),c*.75); float lit=smoothstep(-.1,.6,d);
              vec3 o=col*lit*1.4+vec3(1.,.9,.8)*pow(max(dot(reflect(-uSun,n),vV),0.),40.)*sea*(1.-c)*.8;
              float f=pow(1.-clamp(dot(n,vV),0.,1.),2.5); o+=uH*f*(.1+lit)*(uK>.5?1.1:.5); o+=col*.03;
              gl_FragColor=vec4(o*uG,1.); }` }), g);
        m.rotation.set(e.tex === 'jupiter' ? 0.1 : 0.3, 2.5, e.tex === 'jupiter' ? 0.12 : 0.2);
        const halo = own(new THREE.SphereGeometry(e.r * 1.06, 64, 32), glowMat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*pow(smoothstep(0.,.36,f),2.5)*uA,1.); }', cu(e.halo ?? (e.clouds ? 0x4080ff : 0xff8040), e.clouds ? 1.3 : 0.7), { side: THREE.BackSide }), g);
        halo.renderOrder = 4;
        // Planets are lit from the side, whatever the key light, so that a crescent and a lit face both show.
        const toCam = new THREE.Vector3(-e.x, -e.y, -e.z).normalize(), side = new THREE.Vector3().crossVectors(toCam, UP).normalize().multiplyScalar(e.side ?? 1);
        const lit = toCam.clone().multiplyScalar(e.face ?? 0.55).addScaledVector(side, 0.85).addScaledVector(UP, 0.45).normalize();
        u.uSun.value.copy(lit);
        this.tick.push(dt => { m.rotation.y += dt * 0.01; if (this.L.space) g.position.copy(g.userData.at).addScaledVector(R.cam.position, 0.9); });
        break;
      }
      case 'pane': {
        const m = own(new THREE.PlaneGeometry(e.w, e.h), glowMat(`void main(){ vec2 p=vUv-.5; float edge=smoothstep(.47,.5,max(abs(p.x),abs(p.y))); float f=1.-abs(dot(normalize(vN),normalize(vV)));
          float st=(1.-smoothstep(0.,.1,abs(fract(vUv.x*.8+vUv.y*.5)-.5)))*.04; float sm=texture2D(tNoise,vUv*vec2(3.,1.)).r; gl_FragColor=vec4(uC*(.015+edge*.2+f*.15+st+sm*.02)*uA,1.); }`, cu(0x90c0ff, 0.8)));
        m.position.set(e.x, e.y, e.z); m.rotation.y = e.ry; break;
      }
      default: (this.hooks.later ||= []).push(e);
    }
  }

  update(dt, t) {
    if (!this.root) return;
    for (const f of this.tick) f(dt, t);
  }
}
