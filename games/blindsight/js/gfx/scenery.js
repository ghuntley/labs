// Turns a layout into lit geometry, and keeps the moving parts of each place alive.
import * as THREE from './three.js';
import { model, instance, Batch, shape } from './kit.js';
import { material, U, noiseTexture, wantsShape, cuts, gainFor, hasRelief, settings } from './materials.js';
import { terrain, grass } from './ground.js';
import { tex } from './assets.js';
import { rng } from '../util.js';
import { dress, dressingModels } from '../dressing.js';
import { loadDecals, decalMesh } from './decals.js';
import { ALBEDO } from './baked.js';
import { chamferBox } from './shape.js';
import { hasFinish } from './finish.js';

import { needsOf, build, overridden } from './extras.js';
import { hub, reg, setFor, guard } from './core/hub.js';
import { field } from './core/lighting.js';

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
export function primGeometry(it) {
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
    g = new THREE.CylinderGeometry(it.r2, it.r, it.h, it.n, 1, !!it.open, it.arc0 || 0, it.arc || Math.PI * 2);
    const uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal, circ = Math.max(1, Math.round(Math.PI * 2 * it.r / tile));
    for (let i = 0; i < uv.count; i++) { if (Math.abs(n.getY(i)) > 0.9) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); else uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * it.h / tile); }
    if (it.open && !it.out) flipInside(g);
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

export const VERT = 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vUv=uv; vP=position; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }';
export const HEAD = 'uniform float uTime, uPulse; uniform sampler2D tNoise; uniform vec3 uC; uniform float uA; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;\n';
export const cu = (c, a = 1) => ({ uC: { value: new THREE.Color(c) }, uA: { value: a } });
export function glowMat(frag, uniforms, extra = {}) {
  return new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uPulse: U.uPulse, tNoise: { value: noiseTexture() }, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: VERT, fragmentShader: HEAD + frag, ...extra });
}
export const beamMaterial = (color, a) => glowMat(`void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float n=texture2D(tNoise,vec2(vUv.x*2.,vUv.y*.3-uTime*.02)).r;
  float a=pow(f,2.)*smoothstep(0.,.35,vUv.y)*(1.-smoothstep(.8,1.,vUv.y))*(.5+n); gl_FragColor=vec4(uC*a*uA,1.); }`, cu(color, a));


export class Scenery {
  constructor(R, fx) { this.R = R; this.fx = fx; this.root = null; this.tagged = {}; this.tick = []; this.hooks = {}; }

  dispose() {
    if (!this.root) return;
    if (this.set) { const h = this.set; this.set = null; h.root?.removeFromParent(); guard('set.dispose', () => h.dispose?.()); }
    for (const s of reg.systems) if (s.clear) guard('clear', () => s.clear(this));
    field.provider = null;
    this.root.traverse(o => {
      if (o.userData.own) o.geometry.dispose();
      if (o.userData.ownMat) o.material.dispose();
      if (o.userData.tex) o.userData.tex.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    this.R.scene.remove(this.root); this.root = null; this.tagged = {}; this.hooks = {}; this.fx.clear(); this.R.setLights([]);
  }

  async setLook(env, look) {
    this.look = look; this.env = env;
    await this.R.setEnv(env);
    this.base = { pane: U.uPane.value.clone(), fog: this.R.post.grade.uFog.value.clone(), exp: env.exp ?? 1, sun: this.R.sun.intensity, hemi: this.R.hemi.intensity, env: this.R.scene.environmentIntensity };
    for (const l of this.lights || []) l.k = env.lightK ?? 1;
    this.fx.setWeather(env.weather);
  }

  async build(L, env, look, alive = () => true) {
    const R = this.R, q = R.q;
    const names = new Set(), mats = new Set(), texs = new Set();
    // An authored set may stand in for some or all of the generated scenery.
    let H = null; const prov = q.relief || hub.params.has('sets') ? setFor(L) : null;
    if (prov) {
      try { H = await prov.load(L, { hub, R, env, look, fx: this.fx, S: this }); } catch (err) { console.error(`[${prov.owner}] set ${L.id}.${look}`, err?.stack || err); hub.errors = (hub.errors || 0) + 1; }
      if (H && !alive()) { H.dispose?.(); return false; }
    }
    const all = H && (H.replace ?? 'all') === 'all', keep = H?.keep || {};
    const kept = (k, x, dflt) => !H || (typeof keep[k] === 'function' ? keep[k](x) : keep[k] ?? dflt);
    const items = H ? L.items.filter(it => kept('items', it, !all || !!it.tag)) : L.items;
    const extras = H ? [...L.extras.filter(x => kept('extras', x, !all || x.k === 'screen')), ...(H.extras || [])] : L.extras;
    const bare = H && !kept('dressing', L, !all), flat = H && !kept('ground', L, !all);
    if (H?.look) env = { ...env, ...H.look };
    for (const it of items) (it.prim ? mats : names).add(it.m);
    const extra = q.relief && !bare ? dressingModels(L) : []; for (const n of extra) names.add(n);
    for (const e of extras) { const n = needsOf(e, q); for (const t of n.tex || []) texs.add(t); for (const m of n.mat || []) mats.add(m); for (const m of n.model || []) names.add(m); }
    const cutNames = [...mats].filter(n => cuts(n));
    const decalTex = extra.length || (!bare && q.relief && (L.decals.length || L.rooms.some(r => r.dress))) ? loadDecals() : null;
    const [mods, mt, tx, mc] = await Promise.all([Promise.all([...names].map(async n => [n, await model(n)])), Promise.all([...mats].map(async n => [n, await material(n)])), Promise.all([...texs].map(async n => [n, await tex(n, { srgb: !n.includes('cloud'), clampV: !n.endsWith('/cloud.webp') })])), Promise.all(cutNames.map(async n => [n, await material(n, true)]))]);
    const K = Object.fromEntries(mods), MT = Object.fromEntries(mt), TX = Object.fromEntries(tx), MC = Object.fromEntries(mc);
    const ground = L.terrain && !flat ? await terrain({ height: L.height, ...L.terrain }) : null;
    const dtex = await decalTex;
    if (!alive()) { H?.dispose?.(); if (ground) { ground.geometry.dispose(); ground.material.dispose(); } return false; }
    this.dispose();
    const root = new THREE.Group(); this.root = root; this.L = L; this.tick = []; this.tagged = {}; this.hooks = {}; this.state = {};
    this.lights = L.lights.filter(l => kept('lights', l, !all)).map(l => ({ ...l, pos: new THREE.Vector3(l.x, l.y, l.z) }));
    if (H) {
      this.set = H; root.add(H.root); Object.assign(this.tagged, H.tagged); Object.assign(this.hooks, H.hooks);
      for (const l of H.lights || []) if (!l.off) this.lights.push(l);
      if (H.bake?.provider) field.provider = H.bake.provider;
    }
    R.groundC = groundColour(L);
    await this.setLook(env, look);
    const own = (geo, mat, parent = root) => { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent.add(m); return m; };
    if (ground) root.add(ground);
    if (L.grass && q.grass && !flat) { const g = grass({ height: L.height, ...L.grass, density: (L.grass.density || 1) * q.grass }); if (g) root.add(g); }

    const batch = new Batch(), shell = new Batch(), r = rng(L.seed), groups = {};
    const inside = solidsOf(items), probe = new THREE.Vector3();
    const prim = (it, m) => {
      const geo = primGeometry(it);
      if (!wantsShape(it.m) || (!hasRelief(it.m) && settings.tier < 2)) return { name: it.m, geo, mat: MT[it.m] };
      const cut = shape(geo, { lite: !hasRelief(it.m), eps: 1e-3, clip: !!MC[it.m] && !it.open && !it.inside, inside: (q) => {
        probe.set(q[0], q[1], q[2]).applyMatrix4(m);
        return (L.indoor && !L.terrain && probe.y < -0.005 && it.y + (it.h || 0) / 2 > 0.02) || (L.terrain && probe.y < L.height(probe.x, probe.z) - 0.01) || inside(probe.x, probe.y, probe.z, it);
      } });
      return { name: it.m, geo, mat: cut ? MC[it.m] : MT[it.m], cut };
    };
    const counts = {}; for (const it of items) if (it.many) counts[it.m] = (counts[it.m] || 0) + 1;
    for (const it of items) {
      if (it.many && counts[it.m] > 40 && !/fence|arch|tower/.test(it.m) && r() > q.density) continue;
      if (it.q) Q.fromArray(it.q); else { E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); Q.setFromEuler(E); }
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
    } else this.dressed = { props: H?.dressed?.props || 0, decals: H?.dressed?.decals || 0 };
    batch.build(root, L.flight ? 500 : 120);
    // Indoors the key light shines through the shell so that figures and furniture still cast shadows.
    for (const b of shell.build(root, 400)) b.castShadow = false;
    if (L.indoor && !L.circle && !L.float && !all) { const cs = contactShadows(L, K); if (cs) root.add(cs); }
    const shafts = extras.filter(e => e.k === 'shaft').map(e => { const a = new THREE.Vector3(e.x, e.y, e.z), b = new THREE.Vector3(e.tx, e.ty, e.tz); return { a, b, mid: a.clone().lerp(b, 0.5), r: e.r, c: new THREE.Color(e.color), k: e.a }; });
    R.setLights(this.lights, shafts); this.beams = [];
    for (const e of [...L.emitters.filter(x => kept('emitters', x, true)), ...(H?.fx || [])]) this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.color);
    // a lit piece of generated geometry
    const solid = (name, geo, parent = root, limit = 0.2) => {
      if (wantsShape(name) && (hasRelief(name) || settings.tier >= 2)) shape(geo, { lite: !hasRelief(name), eps: 1e-3, clip: false, limit });
      const m = new THREE.Mesh(geo, MT[name]); m.userData.own = true; m.receiveShadow = true; parent.add(m); return m;
    };
    for (const e of extras) this.extra(e, { own, solid, MT, TX, K, root });
    R.scene.add(root);
    if (H?.built) await H.built(this);
    for (const s of reg.systems) if (s.built) { try { await s.built(this, L); } catch (err) { console.error('[built]', err?.stack || err); hub.errors = (hub.errors || 0) + 1; } }
    return true;
  }
  show(tag, on) { if (this.set?.show) guard('set.show', () => this.set.show(tag, on)); if (this.tagged[tag]) this.tagged[tag].visible = on; for (const l of this.lights || []) if (l.tag === tag) l.off = !on; }

  extra(e, ctx) {
    const { own, root, TX } = ctx, q = this.R.q;
    if (overridden(e.k)) return build(this, e, ctx);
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
      case 'planet': {
        const g = new THREE.Group(); g.position.set(e.x, e.y, e.z); root.add(g);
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
        this.tick.push(dt => { m.rotation.y += dt * 0.03; u.uSun.value.copy(this.R.sunDir); });
        break;
      }
      case 'plain': { const m = own(new THREE.CircleGeometry(900, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: e.color, roughness: 1 })); m.position.y = e.y; m.receiveShadow = true; break; }
      default: build(this, e, ctx);
    }
  }

  update(dt, t) {
    if (!this.root) return;
    for (const f of this.tick) f(dt, t);
    if (this.set?.update) guard('set.update', () => this.set.update(dt, t));
    for (const b of this.beams) b.visible = !this.R.q.rays;
  }
}
