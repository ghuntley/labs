// Turns a layout into lit geometry.
import * as THREE from './three.js';
import { model, instance, Batch, attach } from './kit.js';
import { material, U, noiseTexture, measured, carved, tierKey } from './materials.js';
import { chamferBox } from '../relief.js';
import { terrain, terrainSurface, water, grass } from './ground.js';
import { buildDressing } from './dressing.js';
import { dress, floorOf } from '../clutter.js';
import { ALBEDO } from './baked.js';
import { rng } from '../util.js';

const TILE = { cloth: 1, wood: 1.5, deck: 2.5, planks: 2.5, brick: 2.2, concrete: 6, cliff: 10, rock: 6, bark: 3 };
const toColor = t => (t === undefined ? null : Array.isArray(t) ? new THREE.Color(t[0], t[1], t[2]) : new THREE.Color(t));
// Average colour of a surface, as it is drawn.
function albedo(m, tint) {
  const a = ALBEDO[m], c = toColor(tint) || new THREE.Color(1, 1, 1);
  if (!a) return c.multiplyScalar(m === 'gloss' || m === 'steel' ? 0.5 : 0.4);
  const k = Math.min(2.2, Math.max(0.8, Math.sqrt(0.22 / (a[0] * 0.3 + a[1] * 0.6 + a[2] * 0.1))));
  return c.multiply(new THREE.Color(a[0] * k, a[1] * k, a[2] * k));
}
const Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();

function primGeometry(it) {
  let g; const tile = it.tile || TILE[it.m] || 3;
  if (it.prim === 'box' && measured(it.m)) {
    // micro-bevelled edges; deeply carved stone keeps square edges for its traced silhouette
    const thin = Math.min(it.w, it.h, it.d), r = carved(it.m) ? 0 : Math.min(0.04, Math.max(0.004, thin * 0.08));
    const b = chamferBox(it.w, it.h, it.d, r, tile, [it.x * 0.37, it.z * 0.21]);
    g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(b.nrm, 3)); g.setAttribute('uv', new THREE.BufferAttribute(b.uv, 2));
    g.setIndex(new THREE.BufferAttribute(b.idx, 1)); attach(g, b);
  } else if (it.prim === 'box') {
    g = new THREE.BoxGeometry(it.w, it.h, it.d);
    const uv = g.attributes.uv, dims = [[it.d, it.h], [it.d, it.h], [it.w, it.d], [it.w, it.d], [it.w, it.h], [it.w, it.h]];
    for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * dims[f][0] / tile + it.x * 0.37, uv.getY(k) * dims[f][1] / tile + it.z * 0.21); }
  } else if (it.prim === 'cyl') {
    g = new THREE.CylinderGeometry(it.r2, it.r, it.h, it.n, 1, !!it.open, 0, it.arc || Math.PI * 2);
    const uv = g.attributes.uv, p = g.attributes.position, n = g.attributes.normal, circ = Math.max(1, Math.round(Math.PI * 2 * it.r / tile));
    for (let i = 0; i < uv.count; i++) {
      if (Math.abs(n.getY(i)) > 0.9) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile); else uv.setXY(i, uv.getX(i) * circ, uv.getY(i) * it.h / tile);
    }
    if (it.open) flipInside(g);
  } else {
    g = new THREE.SphereGeometry(it.r, 32, 16, 0, Math.PI * 2, 0, it.half ? Math.PI / 2 : Math.PI);
    g.scale(it.sx, it.sy, it.sz);
    const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.max(1, Math.round(it.r * 1.5)), uv.getY(i) * Math.max(1, it.r * 0.7));
    if (it.inside) flipInside(g);
  }
  const c = toColor(it.tint) || new THREE.Color(1, 1, 1), n = g.attributes.position.count, col = new Float32Array(n * 4), p = g.attributes.position;
  for (let i = 0; i < n; i++) {
    // ground contact darkening on tall blocks
    const ao = it.prim !== 'ball' && it.h > 1.5 && !it.rx && !it.rz && it.y - it.h / 2 < 0.5 && p.getY(i) < 0 ? 0.6 : 1;
    col.set([c.r, c.g, c.b, ao], i * 4);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  if (measured(it.m) && !g.attributes.aEdge) attach(g);
  return g;
}
function flipInside(g) {
  const idx = g.index.array, n = g.attributes.normal;
  for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 2]; idx[i + 2] = t; }
  for (let i = 0; i < n.count; i++) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
  g.clearGroups();
}

const add = (frag, uniforms, vert) => new THREE.ShaderMaterial({
  uniforms: { uTime: U.uTime, tNoise: { value: noiseTexture() }, ...uniforms }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  vertexShader: vert || 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.); vN=normalize(normalMatrix*normal); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }',
  fragmentShader: 'uniform float uTime; uniform sampler2D tNoise; uniform vec3 uC; uniform float uA; varying vec2 vUv; varying vec3 vN; varying vec3 vV;\n' + frag,
});
const cu = (c, a = 1) => ({ uC: { value: new THREE.Color(c) }, uA: { value: a } });

export function fieldMaterial(color, a = 1) {
  return add(`void main(){ vec2 p=vUv-.5; float n=texture2D(tNoise,vUv*vec2(1.,1.4)+vec2(0.,-uTime*.15)).r; float n2=texture2D(tNoise,vUv*2.3+vec2(uTime*.07,uTime*.1)).g;
    float edge=smoothstep(.3,.5,max(abs(p.x),abs(p.y))); float rip=sin(length(p)*40.-uTime*3.+n*6.)*.5+.5;
    gl_FragColor=vec4(uC*(.25+n*.7+edge*1.5+rip*.25*n2)*uA,1.); }`, cu(color, a));
}
export function beamMaterial(color, a) {
  return add(`void main(){ float f=abs(dot(normalize(vN),normalize(vV))); float n=texture2D(tNoise,vec2(vUv.x*2.,vUv.y*.3-uTime*.02)).r;
    float a=pow(f,2.)*smoothstep(0.,.35,vUv.y)*smoothstep(1.,.8,vUv.y)*(.5+n); gl_FragColor=vec4(uC*a*uA,1.); }`, cu(color, a));
}
export function domeMaterial(color, a = 1) {
  return add(`void main(){ float f=1.-abs(dot(normalize(vN),normalize(vV))); vec2 g=vUv*vec2(40.,12.); vec2 h=abs(fract(g+vec2(floor(g.y)*.5,0.))-.5);
    float hex=smoothstep(.42,.5,max(h.x,h.y)); float n=texture2D(tNoise,vUv*3.+uTime*.05).r;
    gl_FragColor=vec4(uC*(pow(f,3.)*1.2+hex*.25*(.3+n)+.03)*uA,1.); }`, cu(color, a));
}

export class Scenery {
  constructor(R, fx) { this.R = R; this.fx = fx; this.root = null; }

  dispose() {
    if (!this.root) return;
    this.root.traverse(o => {
      if (o.userData.own) o.geometry.dispose();
      if (o.userData.ownMat) o.material.dispose();
      if (o.userData.tex) o.userData.tex.dispose();
      if (o.isInstancedMesh) o.dispose();
    });
    this.R.scene.remove(this.root); this.root = null; this.fx.clear(); this.R.setLights([]);
  }

  async build(L, alive = () => true) {
    const R = this.R, q = R.q;
    const names = new Set(), mats = new Set();
    for (const it of L.items) (it.prim ? mats : names).add(it.m);
    for (const m of L.movers) if (m.m !== 'ember') names.add(m.m);
    for (const m of L.banks?.models || []) names.add(m);
    if (L.extras.some(e => e.k === 'sail')) mats.add('sail');
    const D = q.dress ? dress(L, q.dress) : null;
    if (D) { for (const it of D.kit) names.add(it.m); for (const it of D.trim) mats.add(it.m); }
    const [mods, mt] = await Promise.all([Promise.all([...names].map(async n => [n, await model(n)])), Promise.all([...mats].map(async n => [n, await material(n)]))]);
    const K = Object.fromEntries(mods), MT = Object.fromEntries(mt);
    if (!alive()) return false;
    this.dispose();
    this.dome = null;
    const F = D?.floor || (L.flight ? null : floorOf(L)), indoors = !!(L.roomSize || (L.ceil && L.circle));
    let groundC = null;
    if (F?.m) { groundC = albedo(F.m, F.tint); if (F.land && L.terrain.b) groundC.lerp(albedo(L.terrain.b, L.terrain.tintB), 0.35); }
    else if (L.flight && L.terrain) groundC = albedo(L.terrain.a || 'grass', L.terrain.tintA);
    R.setPlace({ ground: groundC, y: F ? F.y : L.flight ? (L.flight.alt || 0) - 40 : 0, age: D?.age ?? 0.8, indoors, aloft: !!L.flight, follow: !!F?.land });
    await R.setEnv(L.backdrop ? { ...L.env, ...L.backdrop, noSky: false, fogSky: 0 } : L.env);
    const root = new THREE.Group(); this.root = root; this.L = L; this.movers = []; this.tick = []; this.offset = 0;
    const own = (geo, mat, parent = root) => { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent.add(m); return m; };

    const jobs = [];
    if (L.terrain) jobs.push(terrain({ height: L.height, ...L.terrain }).then(t => root.add(t)));
    if (L.water) { const w = water({ ...L.water, R }); root.add(w); if (w.userData.follow) this.tick.push(() => { w.position.x = Math.round(R.cam.position.x / 50) * 50; w.position.z = Math.round(R.cam.position.z / 50) * 50; }); }
    if (L.grass && q.grass) { const g = grass({ height: L.height, ...L.grass, density: (L.grass.density || 1) * q.grass }); if (g) root.add(g); }

    const batch = new Batch(), r = rng(L.seed), pending = [];
    const counts = {}; for (const it of L.items) if (it.many) counts[it.m] = (counts[it.m] || 0) + 1;
    for (const it of L.items) {
      if (it.many && counts[it.m] > 30 && r() > q.density) continue;
      E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); Q.setFromEuler(E);
      const m = new THREE.Matrix4().compose(V.set(it.x, it.y, it.z), Q, S.setScalar(it.s || 1));
      if (it.prim) { const md = { name: 'prim', parts: [{ name: it.m, geo: primGeometry(it), mat: MT[it.m] }] }; if (L.roomSize || L.ceil || L.flight) pending.push([md, m]); else batch.add(md, m); continue; }
      if (it.many) batch.many(K[it.m], m, toColor(it.tint), it.shadow !== false);
      else if (it.shadow === false) batch.many(K[it.m], m, toColor(it.tint), false);
      else batch.add(K[it.m], m, toColor(it.tint));
    }
    this.culled = []; this.dressed = { decals: D?.decals.length || 0, props: (D?.props.length || 0) + (D?.kit.length || 0), trim: D?.trim.length || 0, tier: tierKey() };
    if (D?.floor?.m) {
      const surf = F.land ? terrainSurface({ height: L.height, ...L.terrain }) : (x, z) => L.ground(x, z);
      // loose stones take after the ground they lie on
      const earth = F.land ? albedo(L.terrain.rock || 'rock', L.terrain.tintR).lerp(groundC, 0.6) : groundC.clone();
      const rock = albedo('rock'); earth.setRGB(earth.r / rock.r, earth.g / rock.g, earth.b / rock.b).multiplyScalar(1.15);
      const mx = Math.max(earth.r, earth.g, earth.b, 1e-3); if (mx > 2.5) earth.multiplyScalar(2.5 / mx);
      earth.lerp(new THREE.Color(1, 1, 1), 0.25);
      for (const p of D.props) if (F.land && Math.abs(p.y - L.ground(p.x, p.z)) < 0.01) p.y = surf(p.x, p.z);
      for (const it of D.kit) { E.set(0, it.ry, 0); batch.many(K[it.m], new THREE.Matrix4().compose(V.set(it.x, surf(it.x, it.z) + it.y - L.ground(it.x, it.z), it.z), Q.setFromEuler(E), S.setScalar(it.s)), null, true); }
      for (const it of D.trim) {
        const md = { name: 'prim', parts: [{ name: it.m, geo: primGeometry(it), mat: MT[it.m] }] };
        const m = new THREE.Matrix4().compose(V.set(it.x, it.y, it.z), Q.setFromEuler(E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ')), S.setScalar(1));
        if (indoors || it.far) pending.push([md, m]); else batch.add(md, m);
      }
      jobs.push(buildDressing(D, surf, { earth, shadows: !!q.detail, strength: q.ao ? 0.35 : 0.5 }).then(list => { for (const m of list) { root.add(m); if (m.userData.cull) this.culled.push(m); } }));
    }
    // Indoors the key light shines through the shell so that figures and furniture still cast shadows.
    const shell = new Batch();
    for (const it of pending) shell.add(it[0], it[1]);
    batch.build(root, L.flight ? 400 : 120);
    for (const b of shell.build(root, 400)) b.castShadow = false;

    R.setLights(L.lights.map(l => ({ ...l, pos: new THREE.Vector3(l.x, l.y, l.z) })));
    for (const e of L.emitters) this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.color);
    this.fx.setWeather(L.env.weather);

    for (const e of L.extras) if (!(D && e.k === 'scorch')) this.extra(e, own, MT, root);
    for (const mv of L.movers) {
      if (mv.m === 'ember') { this.tick.push((dt, t) => { const [x, y, z] = mv.at; if (Math.random() < 0.5) this.fx.emit(x + t * 4, y - t * 1.5, z, { color: 0xff6020, i: 8, s0: 14, s1: 2, life: 1.5, vx: -10, vy: 6 }); }); continue; }
      const o = instance(K[mv.m], { shadow: !mv.orbit }); o.scale.setScalar(mv.s || 1); root.add(o);
      if (mv.at) o.position.set(...mv.at);
      if (mv.tilt) o.rotation.z = mv.tilt;
      this.movers.push({ ...mv, o });
    }
    if (L.banks) {
      const b = new Batch(), span = 500;
      for (let i = 0; i < 160 * q.density; i++) {
        const s = i % 2 ? 1 : -1, x = s * (L.banks.x + r() * (L.banks.spread || 120)), z = r() * span, mname = r.pick(L.banks.models);
        const y = L.height(x, 0); if (L.water && y < L.water.y - 0.5) continue;
        b.many(K[mname], new THREE.Matrix4().compose(V.set(x, (L.grass ? L.height(0, 0) : y) - 0.2, z), Q.setFromAxisAngle(THREE.Object3D.DEFAULT_UP, r() * 6), S.setScalar(mname === 'reeds' || mname === 'bush' ? 2.5 : 1 + r())), null, false);
      }
      const g1 = new THREE.Group(), g2 = new THREE.Group(); root.add(g1, g2);
      for (const im of b.build(g1)) { const c = im.clone(); g2.add(c); }
      this.tick.push(dt => { this.offset = (this.offset + dt * L.scroll) % span; g2.position.z = this.offset - 150; g1.position.z = this.offset - 150 - span; });
    }
    await Promise.all(jobs);
    if (!alive()) { this.dispose(); return false; }
    R.scene.add(root);
    return true;
  }

  extra(e, own, MT, root) {
    const fx = this.fx;
    switch (e.k) {
      case 'shaft': {
        const a = new THREE.Vector3(e.x, e.y, e.z), b = new THREE.Vector3(e.tx, e.ty, e.tz), len = a.distanceTo(b);
        const m = own(new THREE.CylinderGeometry(e.r * 0.6, e.r * 1.3, len, 16, 1, true), beamMaterial(e.color, e.a * 2.2));
        m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, a.clone().sub(b).normalize()); m.renderOrder = 8; break;
      }
      case 'pillar': { const m = own(new THREE.CylinderGeometry(e.r, e.r * 0.7, e.h, 20, 1, true).rotateX(Math.PI), beamMaterial(e.color, 0.16)); m.position.set(e.x, e.y + e.h / 2 - 20, e.z); break; }
      case 'field': { const m = own(new THREE.PlaneGeometry(e.w, e.h), fieldMaterial(e.color, e.w > 50 ? 0.25 : 0.9)); m.position.set(e.x, e.y, e.z); m.rotation.y = e.ry; break; }
      case 'dome': { const m = own(new THREE.SphereGeometry(e.r, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), domeMaterial(e.color, 0.6)); m.position.set(e.x, e.y, e.z); this.dome = m; break; }
      case 'holo': {
        const m = own(new THREE.CylinderGeometry(0.5, 0.9, 2.2, 24, 1, true), beamMaterial(0x40a0ff, 0.5)); m.position.set(e.x, e.y + 1.1, e.z);
        if (e.globe) { const g = own(new THREE.IcosahedronGeometry(0.7, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.9, 1.6), wireframe: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); g.position.set(e.x, e.y + 1.7, e.z); this.tick.push(dt => { g.rotation.y += dt * 0.4; }); }
        break;
      }
      case 'eyes': for (const s of [-1, 1]) {
        const m = own(new THREE.SphereGeometry(e.s, 24, 12), new THREE.MeshStandardMaterial({ color: 0x000000, emissive: new THREE.Color(1, 0.0625, 0.015), emissiveIntensity: 4, roughness: 0.2 })); m.scale.set(1.6, 0.6, 0.5); m.position.set(e.x + s * e.s * 2.6, e.y, e.z); m.rotation.z = -s * 0.25;
        this.tick.push(() => { if (Math.random() < 0.3) fx.emit(m.position.x, m.position.y, m.position.z + e.s, { color: 0xff2010, i: 1, s0: e.s * 3, s1: e.s * 3.5, life: 0.4, a: 0.4 }); });
      } break;
      case 'rope': { const a = new THREE.Vector3(...e.a), b = new THREE.Vector3(...e.b), mid = a.clone().lerp(b, 0.5); mid.y -= a.distanceTo(b) * 0.04; own(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 8, 0.03, 4), new THREE.MeshStandardMaterial({ color: 0x2a2018, roughness: 1 })); break; }
      case 'sail': {
        const g = new THREE.PlaneGeometry(e.w, e.h, 8, 6), p = g.attributes.position, uv = g.attributes.uv, col = [];
        const c = new THREE.Color(e.color ?? 0xf0e8d8);
        for (let i = 0; i < p.count; i++) {
          const u = uv.getX(i), v = uv.getY(i); let x = p.getX(i);
          if (e.tri) x = u * e.w * (1 - v * 0.95);
          p.setXYZ(i, x, p.getY(i) + e.h / 2, Math.sin(u * Math.PI) * Math.sin(v * Math.PI * 0.85 + 0.2) * e.w * 0.13);
          uv.setXY(i, u * e.w / 2, v * e.h / 2); col.push(c.r, c.g, c.b, 1);
        }
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.computeVertexNormals();
        const m = new THREE.Mesh(g, MT.sail); m.userData.own = true; m.position.set(e.x, e.y, e.z); m.rotation.y = (e.ry || 0) + Math.PI; m.castShadow = true; root.add(m); break;
      }
      case 'falls': { const m = own(new THREE.PlaneGeometry(e.w, e.h), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, tNoise: { value: noiseTexture() } },
        vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
        fragmentShader: 'uniform float uTime; uniform sampler2D tNoise; varying vec2 vUv; void main(){ float n=texture2D(tNoise,vec2(vUv.x*1.5,vUv.y*.6+uTime*.25)).r; float e=smoothstep(0.,.25,vUv.x)*smoothstep(1.,.75,vUv.x); gl_FragColor=vec4(vec3(.8,.85,.9)*(.6+n*.6), e*(.35+n*.6)*smoothstep(0.,.3,vUv.y)); }' }));
        m.position.set(e.x - 12, e.y - e.h / 2, e.z); m.rotation.y = -Math.PI / 2; break; }
      case 'scorch': { const m = own(new THREE.CircleGeometry(e.r, 24).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tNoise: { value: noiseTexture() } }, vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'uniform sampler2D tNoise; varying vec2 vUv; void main(){ float r=length(vUv-.5)*2.; float n=texture2D(tNoise,vUv).r; gl_FragColor=vec4(0.,0.,0.,smoothstep(1.,.2,r+n*.4)*.85); }' })); m.position.set(e.x, this.L.ground(e.x, e.z) + 0.3, e.z); break; }
      case 'grid': { const m = own(new THREE.PlaneGeometry(3000, e.len + 3000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: { ...cu(e.color), uTime: U.uTime },
        vertexShader: 'varying vec3 vW; void main(){ vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: 'uniform vec3 uC; uniform float uTime; varying vec3 vW; void main(){ vec2 g=abs(fract(vW.xz/20.)-.5)/fwidth(vW.xz/20.); float l=1.-min(min(g.x,g.y),1.); float pulse=step(.97,fract(sin(floor(vW.x/20.)*91.7)*437.5+uTime*.2+floor(vW.z/20.)*.05)); float f=exp(-length(vW.xz-cameraPosition.xz)*.002); gl_FragColor=vec4(uC*(l*.8+pulse*.25)*f+vec3(.005,.005,.015),1.); }' }));
        m.position.set(0, e.y, -e.len / 2); break; }
      case 'clouds': {
        const r = rng(5), n = Math.round(e.n * 3 * Math.max(0.4, this.R.q.fx)), g = new THREE.InstancedBufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
        const d = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const z = 200 - r() * (e.len + 1200); d.set([r.range(-900, 900), e.y - z * 0.1 + r() * 40, z, r.range(80, 200)], i * 4); }
        g.setAttribute('c', new THREE.InstancedBufferAttribute(d, 4)); g.instanceCount = n;
        const L = this.R.env.L;
        const m = own(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { tNoise: { value: noiseTexture() }, uA: { value: L.sun.clone().multiplyScalar(0.9) }, uB: { value: L.hor.clone().multiplyScalar(0.6) } },
          vertexShader: 'attribute vec4 c; varying vec2 vUv; varying float vS; varying float vF; void main(){ vUv=position.xy; vS=c.x*.01; vec4 mv=viewMatrix*vec4(c.xyz,1.); vF=smoothstep(20.,120.,-mv.z); mv.xy+=position.xy*c.w*vec2(1.6,.6); gl_Position=projectionMatrix*mv; }',
          fragmentShader: 'uniform sampler2D tNoise; uniform vec3 uA,uB; varying vec2 vUv; varying float vS; varying float vF; void main(){ float n=texture2D(tNoise,vUv*.3+vS).r*.7+texture2D(tNoise,vUv*.9+vS).g*.3; float a=smoothstep(1.,.1,length(vUv)+(n-.5)*.9); gl_FragColor=vec4(mix(uB,uA,clamp(vUv.y*.6+.5+n*.3,0.,1.)),a*.75*vF); }' }));
        m.frustumCulled = false; break;
      }
      case 'arrows': { let t = 2; this.tick.push(dt => { t -= dt; if (t > 0) return; t = 5 + Math.random() * 4; for (let i = 0; i < 40 * this.R.q.fx; i++) fx.emit(-50 + Math.random() * 100, 2, 25 + Math.random() * 10, { soft: true, color: 0x151210, a: 0.9, vx: (Math.random() - 0.5) * 4, vy: 22 + Math.random() * 6, vz: -26 - Math.random() * 8, grav: 14, life: 3.4, s0: 0.09, s1: 0.09 }); this.onCue?.('volley'); }); break; }
      case 'barrage': { let t = 1; this.tick.push(dt => { t -= dt; if (t > 0) return; t = 1.5 + Math.random() * 3; const a = Math.random() * 6.28, d = 60 + Math.random() * 120; const p = new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d); p.y = this.L.height(p.x, p.z) + 2; fx.explode(p, 3); this.onCue?.('distant'); }); break; }
    }
  }

  update(dt, t, focus) {
    if (!this.root) return;
    for (const f of this.tick) f(dt, t);
    const cam = this.R.cam.position;
    for (const m of this.culled) { const s = m.geometry.boundingSphere; m.visible = s.center.distanceTo(cam) - s.radius < m.userData.cull; }
    for (const m of this.movers) {
      const o = m.o;
      if (m.spin) o.rotation.y += m.spin * dt;
      if (m.orbit) { const [x, y, z, r] = m.orbit, a = t * m.speed + r; o.position.set(x + Math.cos(a) * r, y + Math.sin(t * 0.7 + r) * 1.5, z + Math.sin(a) * r); o.rotation.set(0, -a, 0.25); }
      if (m.bob) { o.position.y = m.at[1] + Math.sin(t * 1.3 * m.bob) * 0.25; o.rotation.set(Math.sin(t + m.bob) * 0.05, Math.PI, Math.sin(t * 0.8 * m.bob) * 0.12); }
      if (m.escort && focus) { const [x, y, z] = m.escort, ph = t * 0.6 + m.ph; o.position.set(focus.x + x + Math.sin(ph) * 5, focus.y + y + Math.sin(ph * 1.7) * 2.5, focus.z + z + Math.cos(ph * 0.7) * 8); o.rotation.set(Math.cos(ph * 1.7) * 0.3, Math.PI - Math.cos(ph) * 0.35, Math.cos(ph) * 0.3); }
    }
  }
}
