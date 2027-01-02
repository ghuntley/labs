// Turns a layout into lit geometry, and keeps the moving parts of each place alive.
import * as THREE from './three.js';
import { instance, Batch, shape } from './kit.js';
import { surfaces, props } from '../bridge/sources.js';
import { U, noiseTexture, wantsShape, cuts, gainFor, hasRelief, settings } from './materials.js';
import { terrain, water, grass } from './ground.js';
import { tex } from './assets.js';
import { rng, fbm, damp, lerp } from '../util.js';
import { dress, dressingModels } from '../dressing.js';
import { loadDecals, decalMesh } from './decals.js';
import { ALBEDO } from './baked.js';
import { chamferBox } from './shape.js';
import { hasFinish } from './finish.js';

const CL = { a: new THREE.Color(), b: new THREE.Color(), f: new THREE.Color() };
function cloudLight(R) {
  const { L, o } = R.env, f = R.post.grade.uFog.value;
  CL.a.copy(L.sun).multiplyScalar(Math.min(1.5, L.power * 0.45) * (o.cloudK ?? 1));
  CL.b.copy(L.zen).lerp(L.hor, 0.5).multiplyScalar(o.cloudAmb ?? 0.9);
  CL.f.setRGB(f.x, f.y, f.z);
  return CL;
}

const toColor = t => (t === undefined ? null : Array.isArray(t) ? new THREE.Color(t[0], t[1], t[2]) : new THREE.Color(t));
const Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

function paint(g, tint, ao) {
  const c = toColor(tint) || new THREE.Color(1, 1, 1), p = g.attributes.position, n = p.count, col = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b, ao ? ao(p.getX(i), p.getY(i), p.getZ(i)) : 1], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return g;
}
function flipInside(g) {
  const idx = g.index.array, n = g.attributes.normal;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  g.clearGroups();
}
function primGeometry(it) {
  let g; const tile = it.tile || 3;
  if (it.prim === 'box') {
    const tall = it.h > 1.5 && !it.rx && !it.rz;
    const [lo, mid] = [it.w, it.h, it.d].sort((a, b) => a - b);
    if (settings.tier > 1 && !it.wall && lo >= 0.03 && mid >= 0.08 && hasFinish(it.m) && !cuts(it.m)) { // beams, posts and mouldings get softened edges
      const c = chamferBox(it.w, it.h, it.d, Math.min(0.02, lo * 0.1), tall ? 4 : 1);
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(c.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(c.nrm, 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(c.pos.length / 3 * 2), 2)); g.setIndex(c.idx);
    } else g = new THREE.BoxGeometry(it.w, it.h, it.d, 1, tall ? 4 : 1, 1);
    const uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < uv.count; i++) {
      const x = p.getX(i) + it.x, y = p.getY(i) + it.y, z = p.getZ(i) + it.z;
      if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z / tile, y / tile); else if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, x / tile, z / tile); else uv.setXY(i, x / tile, y / tile);
    }
    return paint(g, it.tint, tall ? (x, y) => { const u = (y + it.h / 2) / it.h; return 0.62 + 0.38 * Math.min(1, u * 4) - (u > 0.99 ? 0.25 : 0); } : null);
  }
  if (it.prim === 'cyl') {
    g = new THREE.CylinderGeometry(it.r2, it.r, it.h, it.n, 1, !!it.open, 0, it.arc || Math.PI * 2);
    const uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal, circ = Math.max(1, Math.round(Math.PI * 2 * it.r / tile));
    for (let i = 0; i < uv.count; i++) { if (Math.abs(n.getY(i)) > 0.9) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); else uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * it.h / tile); }
    if (it.open) flipInside(g);
    return paint(g, it.tint);
  }
  g = new THREE.SphereGeometry(it.r, 32, 16, 0, Math.PI * 2, 0, it.half ? Math.PI / 2 : Math.PI);
  g.scale(it.sx, it.sy, it.sz);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(it.r * 1.5)), uv.getY(i) * Math.max(1, it.r * 0.5));
  if (it.inside) flipInside(g);
  return paint(g, it.tint);
}

// Is a point inside one of the plain solids of a layout?
function solidsOf(items) {
  const list = [];
  for (const it of items) {
    if (!it.prim || it.tag || it.prim === 'ball' || it.open || it.m === 'glow') continue;
    const inv = new THREE.Matrix4().compose(new THREE.Vector3(it.x, it.y, it.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ')), new THREE.Vector3(1, 1, 1)).invert();
    const r = it.prim === 'box' ? Math.hypot(it.w, it.h, it.d) / 2 : Math.hypot(Math.max(it.r, it.r2), it.h / 2);
    list.push({ it, inv, r });
  }
  const p = new THREE.Vector3();
  return (x, y, z, self) => {
    for (const { it, inv, r } of list) {
      if (it === self || Math.abs(x - it.x) > r || Math.abs(y - it.y) > r || Math.abs(z - it.z) > r) continue;
      p.set(x, y, z).applyMatrix4(inv);
      if (Math.abs(p.y) >= it.h / 2) continue;
      if (it.prim === 'box' ? Math.abs(p.x) < it.w / 2 && Math.abs(p.z) < it.d / 2 : Math.hypot(p.x, p.z) < Math.min(it.r, it.r2)) return true;
    }
    return false;
  };
}

// The average colour of the floor, which tints the light it throws back up.
function groundColour(L) {
  const of = (m, tint) => { const a = ALBEDO[m]; return a ? new THREE.Color(...a).multiplyScalar(gainFor(m)).multiply(toColor(tint) || new THREE.Color(1, 1, 1)) : null; };
  let c = null;
  if (L.terrain) c = of(L.terrain.a || 'grass', L.terrain.tintA);
  else { const f = L.items.find(i => i.prim && i.y < 0 && i.y + i.h / 2 > -0.05); if (f) c = of(f.m, f.tint); }
  if (!c) return null;
  const l = Math.max(0.02, c.r * 0.3 + c.g * 0.6 + c.b * 0.1);
  return c.multiplyScalar(Math.min(0.45, Math.max(0.2, l)) / l);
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
    if (it.tag || it.many || it.rx || it.rz) continue;
    if (it.prim) { if (it.prim === 'box' && it.h > 1.5 && it.y - it.h / 2 < 0.05 && Math.min(it.w, it.d) < 1) add(it.x, it.z, it.w / 2, it.d / 2, it.ry, 0.7, 0.4); continue; }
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
    });
    this.R.scene.remove(this.root); this.root = null; this.tagged = {}; this.hooks = {}; this.when = []; this.flock = null; this.fx.clear(); this.R.setLights([]);
  }

  async setLook(env, look) {
    this.look = look; this.env = env;
    await this.R.setEnv(env);
    this.R.sky.u.uDarkD.value.w = env.burst || 0;
    this.base = { pane: U.uPane.value.clone(), fog: this.R.post.grade.uFog.value.clone(), exp: env.exp ?? 1, sun: this.R.sun.intensity, hemi: this.R.hemi.intensity, env: this.R.scene.environmentIntensity };
    for (const l of this.lights || []) l.k = l.vision ? 1 : env.lightK ?? 1;
    this.fx.setWeather(env.weather);
    for (const o of this.when || []) o.o.visible = o.when === look;
  }

  async build(L, env, look, alive = () => true) {
    const R = this.R, q = R.q;
    const names = new Set(), mats = new Set(), texs = new Set();
    for (const it of L.items) (it.prim ? mats : names).add(it.m);
    const extra = q.relief ? dressingModels(L) : []; for (const n of extra) names.add(n);
    for (const e of L.extras) { for (const t of TEX[e.k]?.(e) || []) texs.add(t); if (e.k === 'cavern') mats.add(e.mat || 'rock'); }
    const cutNames = [...mats].filter(n => cuts(n));
    const decalTex = extra.length || (q.relief && L.rooms.some(r => r.dress)) ? loadDecals() : null;
    const [mods, mt, tx, mc] = await Promise.all([Promise.all([...names].map(async n => [n, await props(n)])), Promise.all([...mats].map(async n => [n, await surfaces(n)])), Promise.all([...texs].map(async n => [n, await tex(n, { srgb: !n.includes('cloud') && !n.includes('puffs'), repeat: !n.includes('puffs'), clampV: !n.endsWith('/cloud.webp') })])), Promise.all(cutNames.map(async n => [n, await surfaces(n, { cut: true })]))]);
    const K = Object.fromEntries(mods), MT = Object.fromEntries(mt), TX = Object.fromEntries(tx), MC = Object.fromEntries(mc);
    const ground = L.terrain ? await terrain({ height: L.height, ...L.terrain }) : null;
    const dtex = await decalTex;
    if (!alive()) { if (ground) { ground.geometry.dispose(); ground.material.dispose(); } return false; }
    this.dispose();
    const root = new THREE.Group(); this.root = root; this.L = L; this.tick = []; this.tagged = {}; this.hooks = {}; this.when = []; this.flock = null;
    this.lights = L.lights.map(l => ({ ...l, pos: new THREE.Vector3(l.x, l.y, l.z) }));
    R.groundC = groundColour(L);
    await this.setLook(env, look);
    const own = (geo, mat, parent = root) => { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent.add(m); return m; };
    if (ground) root.add(ground);
    if (L.water) root.add(water({ ...L.water, R }));
    if (L.grass && q.grass) { const g = grass({ height: L.height, ...L.grass, density: (L.grass.density || 1) * q.grass }); if (g) root.add(g); }

    const batch = new Batch(), shell = new Batch(), r = rng(L.seed), groups = {};
    const inside = solidsOf(L.items), probe = new THREE.Vector3();
    const prim = (it, m) => {
      const geo = primGeometry(it);
      if (!wantsShape(it.m) || (!hasRelief(it.m) && settings.tier < 2)) return { name: it.m, geo, mat: MT[it.m] };
      const cut = shape(geo, { lite: !hasRelief(it.m), eps: 1e-3, clip: !!MC[it.m] && !it.open && !it.inside, inside: (q) => {
        probe.set(q[0], q[1], q[2]).applyMatrix4(m);
        return (L.indoor && !L.terrain && probe.y < -0.005 && it.y + (it.h || 0) / 2 > 0.02) || (L.terrain && probe.y < L.height(probe.x, probe.z) - 0.01) || inside(probe.x, probe.y, probe.z, it);
      } });
      return { name: it.m, geo, mat: cut ? MC[it.m] : MT[it.m], cut };
    };
    const counts = {}; for (const it of L.items) if (it.many) counts[it.m] = (counts[it.m] || 0) + 1;
    for (const it of L.items) {
      if (it.many && counts[it.m] > 40 && !/house|wall|fence|apart|office|mainframe|arch/.test(it.m) && r() > q.density) continue;
      E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); Q.setFromEuler(E);
      if (it.tag) {
        const g = groups[it.tag] ||= (() => { const o = new THREE.Group(); root.add(o); this.tagged[it.tag] = o; return o; })();
        let o;
        if (it.prim) { const p = prim(it, new THREE.Matrix4().compose(V.set(it.x, it.y, it.z), Q, S.setScalar(1))); o = new THREE.Mesh(p.geo, p.mat); o.userData.own = true; o.receiveShadow = true; } else o = instance(K[it.m]);
        o.position.set(it.x, it.y, it.z); o.quaternion.copy(Q); o.scale.setScalar(it.s || 1); g.add(o);
        if (it.tag.startsWith('sway')) this.tick.push((dt, t) => { o.rotation.set(Math.sin(t * 0.9 + it.x) * 0.04, (it.ry || 0) + Math.sin(t * 0.4 + it.z) * 0.3, Math.cos(t * 0.7 + it.z) * 0.04); });
        continue;
      }
      const m = new THREE.Matrix4().compose(V.set(it.x, it.y, it.z), Q, S.setScalar(it.s || 1));
      if (it.prim) { (L.indoor ? shell : batch).add({ name: 'prim', parts: [prim(it, m)] }, m); continue; }
      if (it.many || it.shadow === false) batch.many(K[it.m], m, toColor(it.tint), it.shadow !== false, counts[it.m] > 150 ? (L.flight ? 450 : 160) : 0);
      else batch.add(K[it.m], m, toColor(it.tint));
    }
    if (dtex) {
      const D = dress(L, n => K[n] && { lo: K[n].box.min.toArray(), hi: K[n].box.max.toArray() }, Math.min(1, q.density));
      for (const p of D.props) {
        const m = new THREE.Matrix4().compose(V.set(p.x, p.y, p.z), Q.setFromAxisAngle(UP, p.ry), S.setScalar(p.s));
        if (L.indoor && D.props.length < 40) batch.add(K[p.m], m); else batch.many(K[p.m], m, null, K[p.m].box.max.y > 0.5 && q.relief > 1, 60);
      }
      const dm = decalMesh(D.decals, dtex, L.height); if (dm) root.add(dm);
      this.dressed = { props: D.props.length, decals: D.decals.length };
    } else this.dressed = { props: 0, decals: 0 };
    batch.build(root, L.flight ? 500 : 120);
    // Indoors the key light shines through the shell so that figures and furniture still cast shadows.
    for (const b of shell.build(root, 400)) b.castShadow = false;
    if (L.indoor && !L.circle) { const cs = contactShadows(L, K); if (cs) root.add(cs); }
    const shafts = L.extras.filter(e => e.k === 'shaft').map(e => { const a = new THREE.Vector3(e.x, e.y, e.z), b = new THREE.Vector3(e.tx, e.ty, e.tz); return { a, b, mid: a.clone().lerp(b, 0.5), r: e.r, c: new THREE.Color(e.color), k: e.a }; });
    R.setLights(this.lights, shafts); this.beams = [];
    for (const e of L.emitters) this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.color);
    for (const e of L.extras) this.extra(e, own, MT, TX, root);
    for (const o of this.when) o.o.visible = o.when === look;
    R.scene.add(root);
    return true;
  }
  show(tag, on) { if (this.tagged[tag]) this.tagged[tag].visible = on; }

  extra(e, own, MT, TX, root) {
    const R = this.R, fx = this.fx, q = R.q;
    switch (e.k) {
      case 'shaft': {
        const a = new THREE.Vector3(e.x, e.y, e.z), b = new THREE.Vector3(e.tx, e.ty, e.tz);
        const m = own(new THREE.CylinderGeometry(e.r * 0.6, e.r * 1.3, a.distanceTo(b), 16, 1, true), beamMaterial(e.color, e.a * 2.2));
        m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(UP, a.clone().sub(b).normalize()); m.renderOrder = 8;
        this.beams.push(m); m.visible = !q.rays; break; // otherwise the air itself carries the light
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
      case 'flock': this.flock = e; break;
      case 'paper': {
        const m = own(new THREE.PlaneGeometry(80, 50), new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime },
          vertexShader: 'varying vec2 vP; void main(){ vP=position.xy; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: `uniform float uTime; varying vec2 vP; float h(float n){return fract(sin(n*91.3)*4375.5);}
            void main(){ vec2 p=vP; vec3 c=mix(vec3(1.,.75,.35),vec3(.9,.35,.3),clamp(p.y/12.,0.,1.));
              float s=length(p-vec2(6.,6.)); c=mix(c,vec3(1.3,1.1,.5),step(s,2.2)); c=mix(c,vec3(1.,.9,.5),step(.5,fract(atan(p.y-6.,p.x-6.)*3.+uTime*.2))*step(s,3.6)*step(2.6,s)*.6);
              for(int i=0;i<3;i++){ float f=float(i); float x=p.x*.25+f*3.7+uTime*.03*(f+1.); float id=floor(x); float t=abs(fract(x)-.5)*2.; float hh=(1.-t)*(3.+h(id+f*9.)*4.)-f*1.2;
                vec3 mc=i==0?vec3(.55,.3,.6):i==1?vec3(.25,.4,.7):vec3(.2,.6,.45); c=mix(c,mc,step(p.y,hh)); }
              c=mix(c,vec3(.15,.35,.25),step(p.y,0.)); vec2 g=abs(fract(p)-.5); c*=.93+.07*step(.03,min(g.x,g.y));
              gl_FragColor=vec4(c,1.); }` }));
        m.position.z = -6; break;
      }
      case 'cavern': {
        const mat = MT[e.mat || 'rock'], g = new THREE.SphereGeometry(e.r, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.56), p = g.attributes.position, uv = g.attributes.uv;
        for (let i = 0; i < p.count; i++) {
          const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + (fbm(x * 0.25 + y * 0.2, z * 0.25, 7, 3) - 0.5) * (e.closed ? 0.18 : 0.4);
          p.setXYZ(i, x * k, y * (e.h / e.r) * k - 0.6, z * k); uv.setXY(i, uv.getX(i) * 10, uv.getY(i) * 3);
        }
        g.computeVertexNormals();
        if (!e.closed) { // open a mouth toward +z
          const idx = g.index.array, keep = [];
          for (let i = 0; i < idx.length; i += 3) { const a = idx[i]; if (p.getZ(a) > e.r * 0.6 && Math.abs(p.getX(a)) < 4 && p.getY(a) < 4.5) continue; keep.push(idx[i], idx[i + 1], idx[i + 2]); }
          g.setIndex(keep);
        }
        flipInside(g); paint(g, e.tint ?? 0x9098b0, (x, y) => 0.55 + 0.45 * Math.min(1, Math.max(0, y / 3)));
        const form = geo => { if (hasRelief(e.mat || 'rock')) shape(geo, { eps: 1e-3, clip: false, limit: 0.25 }); return geo; };
        form(g);
        const m = new THREE.Mesh(g, mat); m.userData.own = true; m.position.set(e.x, 0, e.z); m.receiveShadow = true; root.add(m);
        if (e.tunnel) {
          const len = Math.abs(e.tunnel[1] - e.tunnel[0]), t = new THREE.CylinderGeometry(4.6, 4.6, len, 20, 6, true, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), tp = t.attributes.position;
          for (let i = 0; i < tp.count; i++) { const k = 1 + (fbm(tp.getX(i) * 0.4, tp.getZ(i) * 0.4 + tp.getY(i) * 0.3, 3, 2) - 0.5) * 0.3; tp.setXYZ(i, tp.getX(i) * k, tp.getY(i) * k - 0.3, tp.getZ(i)); const tu = t.attributes.uv; tu.setXY(i, tu.getX(i) * 2, tu.getY(i) * len / 7); }
          t.computeVertexNormals(); flipInside(t); paint(t, e.tint ?? 0x8088a0, () => 0.7); form(t);
          const tm = new THREE.Mesh(t, mat); tm.userData.own = true; tm.position.set(0, 0, (e.tunnel[0] + e.tunnel[1]) / 2); root.add(tm);
          // a hillside behind the mouth hides the cavern from outside
          const hill = new THREE.SphereGeometry(40, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2); hill.scale(1.6, 0.55, 1); paint(hill, e.tint ?? 0x8088a0); form(hill);
          const hm = new THREE.Mesh(hill, mat); hm.userData.own = true; hm.position.set(0, -1, e.z - 22); root.add(hm);
          this.tick.push(() => { hm.visible = R.cam.position.z > e.tunnel[0] + 2; });
        }
        break;
      }
      case 'orb': {
        const m = own(new THREE.SphereGeometry(0.3, 32, 20), new THREE.ShaderMaterial({ uniforms: { ...cu(0x80a0ff, 1), uTime: U.uTime, tNoise: { value: noiseTexture() } }, vertexShader: VERT,
          fragmentShader: HEAD + `void main(){ float f=max(1.-abs(dot(normalize(vN),normalize(vV))),0.); float a=texture2D(tNoise,vUv*2.+vec2(uTime*.05,0.)).r, b=texture2D(tNoise,vUv*3.-vec2(uTime*.07,uTime*.03)).g;
            vec3 c=mix(vec3(.05,.05,.2),uC,smoothstep(.4,.8,a*b*2.2))*1.6+vec3(.6,.7,1.)*pow(f,3.)*1.5+pow(max(dot(normalize(vN),normalize(vec3(-.4,.6,.7))),0.),60.)*4.; gl_FragColor=vec4(c*uA,1.); }` }));
        m.position.set(e.x, e.y, e.z); this.hooks.orb = m;
        this.tick.push(dt => { if (Math.random() < dt * 8) fx.emit(e.x + (Math.random() - 0.5) * 0.5, e.y, e.z + (Math.random() - 0.5) * 0.5, { color: 0xa0c0ff, i: 3, s0: 0.03, s1: 0, vy: 0.4, life: 1.2 }); });
        break;
      }
      case 'planet': {
        const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); root.add(g); this.when.push({ o: g, when: e.when });
        const u = { tMap: { value: TX[`tex/${e.tex}.webp`] }, tC: { value: TX['tex/earthclouds.webp'] || TX[`tex/${e.tex}.webp`] }, uSun: { value: new THREE.Vector3() }, uTime: U.uTime, uK: { value: e.clouds ? 1 : 0 } };
        const m = own(new THREE.SphereGeometry(e.r, 64, 32), new THREE.ShaderMaterial({ uniforms: u,
          vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
          fragmentShader: `uniform sampler2D tMap,tC; uniform vec3 uSun; uniform float uTime,uK; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
            void main(){ vec3 n=normalize(vN); float d=dot(n,uSun); vec3 a=texture2D(tMap,vUv).rgb; float c=texture2D(tC,vUv+vec2(uTime*.004,0.)).r*uK;
              float sea=step(a.r*1.2,a.b)*uK; vec3 col=mix(a*1.3,vec3(1.),c*.85); float lit=smoothstep(-.1,.6,d);
              vec3 o=col*lit*1.8+vec3(1.,.9,.8)*pow(max(dot(reflect(-uSun,n),vV),0.),40.)*sea*(1.-c)*.8;
              float f=pow(1.-clamp(dot(n,vV),0.,1.),2.5); o+=mix(vec3(.8,.4,.2),vec3(.25,.5,1.),uK)*f*(.2+lit)*1.2; o+=col*.02;
              gl_FragColor=vec4(o,1.); }` }), g);
        m.rotation.set(0.3, 2.5, 0.2);
        const halo = own(new THREE.SphereGeometry(e.r * 1.08, 48, 24), glowMat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*pow(f,2.2)*uA,1.); }', cu(e.clouds ? 0x4080ff : 0xff8040, 2.2), { side: THREE.BackSide }), g);
        halo.renderOrder = 4;
        if (e.shroud) { // the Black Thing wrapped around Earth
          const s = own(new THREE.SphereGeometry(e.r * 1.3, 48, 24), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: U.uTime, tNoise: { value: noiseTexture() }, uA: { value: 1.1 } }, vertexShader: VERT,
            fragmentShader: `uniform float uTime,uA; uniform sampler2D tNoise; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
              void main(){ float a=texture2D(tNoise,vUv*vec2(2.,1.)+vec2(uTime*.012,0.)).r, b=texture2D(tNoise,vUv*vec2(5.,2.5)-vec2(uTime*.02,uTime*.01)).g;
                float f=abs(dot(normalize(vN),normalize(vV))); float k=smoothstep(.3,.65,a*.7+b*.4);
                gl_FragColor=vec4(vec3(.01,.005,.02)+vec3(.08,.03,.12)*b*.5, clamp((.4+k*.55)*uA,0.,.93)*smoothstep(0.,.6,f+(a-.5)*.4)); }` }), g);
          s.renderOrder = 5; this.hooks.shroud = s;
        }
        this.tick.push(dt => { m.rotation.y += dt * 0.03; u.uSun.value.copy(R.sunDir); });
        break;
      }
      case 'disc': {
        const m = own(new THREE.CircleGeometry(e.r, 64).rotateX(-Math.PI / 2), glowMat(`void main(){ vec2 p=vUv*2.-1.; float r=length(p); float a=atan(p.y,p.x);
          float rings=(1.-smoothstep(0.,.02,abs(r-.98)))+(1.-smoothstep(0.,.01,abs(fract(r*4.)-.5)-.48))*.3; float sp=step(.97,fract(a*3.82))*smoothstep(.2,1.,r)*.15;
          gl_FragColor=vec4(uC*(rings*.5+sp*.5+(1.-r)*.03)*uA,1.); }`, cu(e.color, 0.5)));
        m.visible = false; this.hooks.disc = m; break;
      }
      case 'aura': {
        const m = own(new THREE.CylinderGeometry(e.r * 0.9, e.r, 26, 48, 1, true), glowMat(`void main(){ float n=texture2D(tNoise,vec2(vUv.x*8.,vUv.y*.8-uTime*.25)).r, n2=texture2D(tNoise,vec2(vUv.x*17.,vUv.y*1.5-uTime*.4)).g;
          float fl=(1.-smoothstep(.1,.9,vUv.y+(n-.5)*1.1+(n2-.5)*.4)); float f=abs(dot(normalize(vN),normalize(vV)));
          gl_FragColor=vec4(uC*fl*(.5+n2)*smoothstep(0.,.7,f)*smoothstep(0.,.1,vUv.y)*(.6+.8*uPulse)*uA,1.); }`, cu(e.color, 1.0)));
        m.position.set(e.x, e.y + 13, e.z); break;
      }
      case 'orbglow': {
        const m = own(new THREE.SphereGeometry(e.r, 24, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(e.color) })); m.position.set(e.x, e.y, e.z);
        const h = own(new THREE.SphereGeometry(e.r * 2.4, 24, 16), glowMat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*pow(f,3.)*uA,1.); }', cu(e.color, 1))); h.position.copy(m.position);
        const c = new THREE.Color(e.color);
        this.tick.push(() => { const p = U.uPulse.value; m.material.color.copy(c).multiplyScalar(2 + p * 6); h.material.uniforms.uA.value = 0.5 + p * 1.5; h.scale.setScalar(1 + p * 0.3); });
        break;
      }
      case 'pane': {
        const m = own(new THREE.PlaneGeometry(e.w, e.h), glowMat(`void main(){ vec2 p=vUv-.5; float edge=smoothstep(.44,.5,max(abs(p.x),abs(p.y))); float f=1.-abs(dot(normalize(vN),normalize(vV)));
          float st=(1.-smoothstep(0.,.1,abs(fract(vUv.x*.8+vUv.y*.5+uTime*.02)-.5)))*.05; gl_FragColor=vec4(uC*(.03+edge*.5+f*.25+st)*uA,1.); }`, cu(0x90c0ff, 0.8)));
        m.position.set(e.x, e.y, e.z); m.rotation.y = e.ry; break;
      }
      case 'column': {
        const m = own(new THREE.CylinderGeometry(e.r, e.r, e.h, 40, 1, true), glowMat(`void main(){ float f=max(1.-abs(dot(normalize(vN),normalize(vV))),0.); float n=texture2D(tNoise,vec2(vUv.x*3.,vUv.y-uTime*.1)).r;
          float ends=(1.-smoothstep(0.,.15,min(vUv.y,1.-vUv.y))); gl_FragColor=vec4(uC*(pow(f,2.)*.9+.05+n*.12+ends*.5)*uA,1.); }`, cu(0x80b8ff, 1)));
        m.position.set(e.x, 0.3 + e.h / 2, e.z); this.hooks.column = m; break;
      }
      case 'lift': {
        const m = own(new THREE.BoxGeometry(4.6, 3.4, 5.6), glowMat(`void main(){ float b=step(.8,fract(vP.y*1.5+uTime*4.)); float s=step(.9,fract(vP.z*2.)); gl_FragColor=vec4(uC*(b*.5+s*.2+.05)*uA,1.); }`, cu(0x80c0ff, 0)));
        m.position.set(e.x, 1.7, e.z); this.hooks.lift = m;
        this.tick.push(dt => { m.material.uniforms.uA.value = Math.max(0, m.material.uniforms.uA.value - dt * 0.5); m.visible = m.material.uniforms.uA.value > 0; });
        break;
      }
      case 'shell': {
        const m = own(new THREE.SphereGeometry(e.r, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { ...cu(e.color, 1), uTime: U.uTime, uPulse: U.uPulse, tNoise: { value: noiseTexture() } }, vertexShader: VERT,
          fragmentShader: HEAD + `void main(){ float v=vUv.y; float ribs=smoothstep(.0,.08,abs(fract(vUv.x*24.)-.5)-.4); float n=texture2D(tNoise,vec2(vUv.x*6.,v*2.-uTime*.03)).r;
            float vein=(1.-smoothstep(0.,.04,abs(n-.5)))+(1.-smoothstep(0.,.03,abs(texture2D(tNoise,vec2(vUv.x*12.,v*4.)).g-.5)))*.5;
            float wq=(fract(uTime*.8)-v)*6.; float wave=exp(-wq*wq); vec3 base=vec3(.03,.02,.04)*(.6+n)+vec3(.03,.025,.04)*ribs;
            gl_FragColor=vec4(base+uC*(vein*(.08+uPulse*.5)+wave*.08+smoothstep(.8,1.,v)*.3)*uA,1.); }` }));
        m.position.y = e.y; m.scale.y = 0.75; this.hooks.shell = m; break;
      }
      case 'inlay': { // rings of light set into the floor around IT
        const m = own(new THREE.CircleGeometry(e.r, 96).rotateX(-Math.PI / 2), glowMat(`void main(){ vec2 p=(vUv*2.-1.)*${e.r.toFixed(1)}; float r=length(p), an=atan(p.y,p.x)/6.2832;
          float ring=0.; for(int i=0;i<4;i++){ float R=5.5+float(i)*3.; ring+=1.-smoothstep(.02,.07,abs(r-R)); ring+=(1.-smoothstep(.01,.04,abs(r-R-.3)))*.5; }
          float band=floor((r-5.5)/3.); float sp=abs(fract(an*(16.+band*8.)+band*.5)-.5)*r*6.2832/(16.+band*8.);
          float spoke=(1.-smoothstep(.02,.06,sp))*step(5.5,r)*step(r,14.5)*.6;
          float wq=(fract(uTime*.6)*16.-r)*.5; float wave=exp(-wq*wq);
          gl_FragColor=vec4(uC*(ring+spoke)*(.1+.25*uPulse+.6*wave)*uA,1.); }`, cu(e.color, 0.4)));
        m.position.set(e.x, 0.02, e.z); m.renderOrder = 3; this.hooks.inlay = m; break;
      }
      case 'doorway': {
        const m = own(new THREE.PlaneGeometry(3.4, 4), glowMat('void main(){ vec2 p=vec2((vUv.x-.5)*2.,vUv.y); float r=length(vec2(p.x,max(p.y-.45,0.)*1.8)); gl_FragColor=vec4(uC*(1.-smoothstep(.3,1.,r))*(.6+.4*(1.-vUv.y))*uA,1.); }', cu(0xc8d0ff, 0.5)));
        m.position.set(e.x, 2, e.z); m.rotation.y = e.ry; break;
      }
      case 'song': {
        const m = own(new THREE.SphereGeometry(5.5, 48, 24), glowMat(`void main(){ vec2 p=vUv*vec2(4.,2.); float a=texture2D(tNoise,p*.5+vec2(uTime*.03,uTime*.02)).r, b=texture2D(tNoise,p+vec2(-uTime*.05,uTime*.04)).g;
          vec3 c=.5+.5*cos(6.283*(a*1.5+uTime*.05+vec3(0.,.33,.67))); float band=pow(max(sin((vUv.y*8.+a*4.-uTime*.8))*.5+.5,0.),4.);
          gl_FragColor=vec4(c*(band*.5+smoothstep(.5,.8,b)*.4)*uA,1.); }`, cu(0xffffff, 0), { side: THREE.BackSide }));
        this.hooks.song = { m, k: 0 };
        this.tick.push(dt => { const u = m.material.uniforms.uA; u.value = damp(u.value, this.hooks.song.k, 1.5, dt); m.visible = u.value > 0.01; m.rotation.y += dt * 0.1; });
        break;
      }
      case 'plain': { const m = own(new THREE.CircleGeometry(600, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: e.color, roughness: 1 })); m.position.y = e.y; m.receiveShadow = true; break; }
    }
  }

  update(dt, t) {
    if (!this.root) return;
    for (const f of this.tick) f(dt, t);
    for (const b of this.beams) b.visible = !this.R.q.rays;
    // inside the cave the outdoor mist gives way to firelight
    if (this.L.caveAt !== undefined) {
      const R = this.R, k = THREE.MathUtils.smoothstep(-R.cam.position.z, -this.L.caveAt - 6, -this.L.caveAt + 4), G = R.post.grade, b = this.base.fog;
      G.uFog.value.set(b.x * (1 - k * 0.95), b.y * (1 - k * 0.96), b.z * (1 - k * 0.97), b.w * (1 - k * 0.6));
      R.sun.intensity = this.base.sun * (1 - k * 0.75); R.hemi.intensity = this.base.hemi * (1 - k * 0.3); R.scene.environmentIntensity = this.base.env * (1 - k * 0.5);
    }
  }
}
