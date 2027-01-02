// Turns a layout into lit geometry.
import * as THREE from './three.js';
import { model, instance, Batch, formGeometry } from './kit.js';
import { material, U, noiseTexture, settings } from './materials.js';
import { terrain, water, grass } from './ground.js';
import { rng } from '../util.js';
import { FINISH, RELIEF, SEAMS, shaped } from '../surfaces.js';
import { decals } from './decals.js';
import { ALBEDO } from './baked.js';
import { analyse, chamferBox, FACES, along } from '../relief.js';

const TILE = { cloth: 1, velvet: 1, wood: 1.5, deck: 3, concrete: 6, cliff: 10, rock: 6, bark: 3, facade: 24 };
const toColor = t => (t === undefined ? null : Array.isArray(t) ? new THREE.Color(t[0], t[1], t[2]) : new THREE.Color(t));
const Q = new THREE.Quaternion(), E = new THREE.Euler(), S = new THREE.Vector3(), V = new THREE.Vector3();

// Which edges of a block stand clear of its neighbours and of the ground.
function freeEdges(it, L) {
  const H = [it.w / 2, it.h / 2, it.d / 2], c = Math.cos(it.ry || 0), s = Math.sin(it.ry || 0);
  const others = L.items.filter(o => o !== it && o.prim === 'box' && o.m !== 'glow' && Math.abs(o.x - it.x) < (o.w + o.d + it.w + it.d) / 2 && Math.abs(o.z - it.z) < (o.w + o.d + it.w + it.d) / 2);
  const inside = (x, y, z) => (L.terrain && y < L.height(x, z) + 0.05) || others.some(o => {
    const dx = x - o.x, dz = z - o.z, co = Math.cos(o.ry || 0), so = Math.sin(o.ry || 0);
    return Math.abs(dx * co - dz * so) < o.w / 2 + 0.02 && Math.abs(dx * so + dz * co) < o.d / 2 + 0.02 && Math.abs(y - o.y) < o.h / 2 + 0.02;
  });
  return FACES.map(([n, u, v]) => [[u, 1], [u, -1], [v, 1], [v, -1]].map(([ax, sg]) => {
    if (it.rx || it.rz || L.roomSize) return 0;
    const w = ax === u ? v : u;
    for (const t of [-0.8, 0, 0.8]) {
      const p = [0, 1, 2].map(k => n[k] * (along(n, H) - 0.05) + ax[k] * sg * (along(ax, H) + 0.1) + w[k] * t * along(w, H));
      if (inside(it.x + p[0] * c + p[2] * s, it.y + p[1], it.z - p[0] * s + p[2] * c)) return 0;
    }
    return 1;
  }));
}

function primGeometry(it, L) {
  let g; const tile = it.tile || TILE[it.m] || (FINISH[it.m] ? FINISH[it.m][4] * 2 : 3);
  const least = it.prim === 'box' ? Math.min(it.w, it.h, it.d) : 0;
  if (it.prim === 'box' && settings.form && shaped(it.m) && least > 0.02) {
    const deep = (RELIEF[it.m] || 0) >= 0.02 && settings.relief > 12;
    const B = chamferBox(it.w, it.h, it.d, deep ? 0 : Math.min(0.025, least * 0.15), tile, [it.x * 0.37, it.z * 0.21], deep ? freeEdges(it, L) : FACES.map(() => [0, 0, 0, 0]), SEAMS[it.m]);
    g = formGeometry({ ...B, color: new Float32Array(B.pos.length / 3 * 4) }, null);
    g.setAttribute('aClip', new THREE.BufferAttribute(B.clip, 4)); g.setAttribute('aForm', new THREE.BufferAttribute(B.form, 4));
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
  if (it.prim !== 'box' && settings.form && shaped(it.m)) {
    const a = g.attributes, p = { pos: a.position.array, nrm: a.normal.array, uv: a.uv.array, color: col, idx: g.index.array, want: true };
    const [F] = analyse([p], { ground: false });
    if (L.roomSize || L.ceil) for (let i = 3; i < F.form.length; i += 4) F.form[i] = F.form[i] & 48;
    g = formGeometry(p, F);
  }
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
    for (const m of L.movers) names.add(m.m);
    const D = L.dressing || { props: [], decals: [], age: [1, 0.5] }, share = q.clutter ?? 1;
    const clutter = D.props.filter(p => p.rank <= share);
    for (const p of clutter) names.add(p.m);
    const [mods, mt] = await Promise.all([Promise.all([...names].map(async n => [n, await model(n)])), Promise.all([...mats].map(async n => [n, await material(n)]))]);
    const K = Object.fromEntries(mods), MT = Object.fromEntries(mt);
    if (!alive()) return false;
    this.dispose();
    this.dome = null;
    // what the floor throws back up, and how worn the place is
    const fl = D.floor, alb = fl && ALBEDO[fl.m] ? new THREE.Color(...ALBEDO[fl.m]).multiply(toColor(fl.tint) || new THREE.Color(1, 1, 1)) : new THREE.Color(0.15, 0.15, 0.15);
    R.site = { ground: alb, age: D.age, floorY: L.ground(L.spawn.x, L.spawn.z), hilly: !!L.terrain && !L.walk, indoor: !!L.ceil, grass: !!L.grass };
    await R.setEnv(L.backdrop ? { ...L.env, fogSky: 0, bodySun: [-0.6, 0.35, 0.7], ...L.backdrop, noSky: false } : L.env);
    const root = new THREE.Group(); this.root = root; this.L = L; this.movers = []; this.tick = []; this.offset = 0;
    const own = (geo, mat, parent = root) => { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; parent.add(m); return m; };

    const jobs = [];
    jobs.push(decals(D.decals.filter(d => d.rank <= share), L.height).then(m => { if (m) root.add(m); }));
    if (L.terrain) jobs.push(terrain({ height: L.height, ...L.terrain }).then(t => root.add(t)));
    if (L.water) { const w = water({ ...L.water, R }); root.add(w); if (w.userData.follow) this.tick.push(() => { w.position.x = Math.round(R.cam.position.x / 50) * 50; w.position.z = Math.round(R.cam.position.z / 50) * 50; }); }
    if (L.grass && q.grass) { const g = grass({ height: L.height, ...L.grass, density: (L.grass.density || 1) * q.grass }); if (g) root.add(g); }

    const batch = new Batch(), r = rng(L.seed), pending = [];
    const counts = {}; for (const it of L.items) if (it.many) counts[it.m] = (counts[it.m] || 0) + 1;
    for (const it of L.items) {
      if (it.many && counts[it.m] > 30 && r() > q.density) continue;
      E.set(it.rx || 0, it.ry || 0, it.rz || 0, 'YXZ'); Q.setFromEuler(E);
      const m = new THREE.Matrix4().compose(V.set(it.x, it.y, it.z), Q, S.setScalar(it.s || 1));
      if (it.prim) { const md = { name: 'prim', parts: [{ name: it.m, geo: primGeometry(it, L), mat: MT[it.m] }] }; if (L.roomSize || L.ceil) pending.push([md, m]); else batch.add(md, m); continue; }
      if (it.many) batch.many(K[it.m], m, toColor(it.tint), it.shadow !== false);
      else if (it.shadow === false) batch.many(K[it.m], m, toColor(it.tint), false);
      else batch.add(K[it.m], m, toColor(it.tint));
    }
    for (const p of clutter) {
      E.set(0, p.ry, 0, 'YXZ'); Q.setFromEuler(E);
      const m = new THREE.Matrix4().compose(V.set(p.x, p.y, p.z), Q, S.setScalar(p.s));
      batch.add(K[p.m], m, toColor(p.tint));
    }
    // Indoors the key light shines through the shell so that figures and furniture still cast shadows.
    const shell = new Batch();
    for (const it of pending) shell.add(it[0], it[1]);
    batch.build(root, 120);
    for (const b of shell.build(root, 400)) b.castShadow = false;

    R.setLights(L.lights.map(l => ({ ...l, pos: new THREE.Vector3(l.x, l.y, l.z) })));
    for (const e of L.emitters) this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.color);
    this.fx.setWeather(L.env.weather);

    for (const e of L.extras) this.extra(e, own);
    for (const mv of L.movers) {
      const o = instance(K[mv.m], { shadow: !mv.orbit }); o.scale.setScalar(mv.s || 1); root.add(o);
      if (mv.at) o.position.set(...mv.at);
      if (mv.tilt) o.rotation.z = mv.tilt;
      this.movers.push({ ...mv, o });
    }
    await Promise.all(jobs);
    if (!alive()) { this.dispose(); return false; }
    R.scene.add(root);
    return true;
  }

  extra(e, own) {
    const fx = this.fx;
    switch (e.k) {
      case 'shaft': {
        const a = new THREE.Vector3(e.x, e.y, e.z), b = new THREE.Vector3(e.tx, e.ty, e.tz), len = a.distanceTo(b);
        const m = own(new THREE.CylinderGeometry(e.r * 0.6, e.r * 1.3, len, 16, 1, true), beamMaterial(e.color, e.a * 2.2));
        m.position.copy(a).lerp(b, 0.5); m.quaternion.setFromUnitVectors(THREE.Object3D.DEFAULT_UP, a.clone().sub(b).normalize()); m.renderOrder = 8; break;
      }
      case 'pillar': { const m = own(new THREE.CylinderGeometry(e.r, e.r * 0.7, e.h, 20, 1, true).rotateX(Math.PI), beamMaterial(e.color, 0.16)); m.position.set(e.x, e.y + e.h / 2 - 20, e.z); break; }
      case 'field': { const m = own(new THREE.PlaneGeometry(e.w, e.h), fieldMaterial(e.color, e.a ?? (e.w > 50 ? 0.25 : 0.9))); m.position.set(e.x, e.y, e.z); m.rotation.y = e.ry; break; }
      case 'inlay': {
        const g = new THREE.RingGeometry(e.r - e.w, e.r, 96).rotateX(-Math.PI / 2);
        if (e.m === 'glow') { own(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(e.tint).multiplyScalar(4) })).position.set(e.x, e.y, e.z); break; }
        const c = new THREE.Color(e.tint), p = g.attributes.position, uv = g.attributes.uv, col = [];
        for (let i = 0; i < p.count; i++) { uv.setXY(i, p.getX(i) / 2, p.getZ(i) / 2); col.push(c.r, c.g, c.b, 1); }
        g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
        const m = new THREE.Mesh(g); m.userData.own = true; m.visible = false; m.receiveShadow = true; m.position.set(e.x, e.y, e.z); this.root.add(m);
        material('steel').then(mat => { m.material = mat; m.visible = true; }).catch(() => {});
        break;
      }
      case 'dome': { const m = own(new THREE.SphereGeometry(e.r, 48, 20, 0, Math.PI * 2, 0, Math.PI / 2), domeMaterial(e.color, 0.35)); m.position.set(e.x, e.y, e.z); this.dome = m; break; }
      case 'holo': {
        const m = own(new THREE.CylinderGeometry(0.5, 0.9, 2.2, 24, 1, true), beamMaterial(0x40a0ff, 0.5)); m.position.set(e.x, e.y + 1.1, e.z);
        if (e.globe) { const g = own(new THREE.IcosahedronGeometry(0.7, 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.9, 1.6), wireframe: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false })); g.position.set(e.x, e.y + 1.7, e.z); this.tick.push(dt => { g.rotation.y += dt * 0.4; }); }
        break;
      }
      case 'aqua': { // caustic light moving through deep water
        const m = own(new THREE.PlaneGeometry(e.w, e.h), new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, tNoise: { value: noiseTexture() } },
          vertexShader: 'varying vec2 vUv; void main(){vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
          fragmentShader: `uniform float uTime; uniform sampler2D tNoise; varying vec2 vUv;
            void main(){ vec2 p=vUv*vec2(2.6,1.); float a=texture2D(tNoise,p*.7+vec2(uTime*.02,uTime*.01)).r, b=texture2D(tNoise,p*.9-vec2(uTime*.015,-uTime*.02)).g;
              float c=pow(1.-abs(a-b),6.); float ray=texture2D(tNoise,vec2(p.x*.8+p.y*.3,uTime*.01)).b;
              vec3 col=mix(vec3(.005,.03,.06),vec3(.05,.35,.45),vUv.y)+vec3(.1,.5,.6)*c*.25*vUv.y+vec3(.05,.25,.3)*smoothstep(.5,.8,ray)*vUv.y;
              gl_FragColor=vec4(col*1.6,1.); }` }));
        m.position.set(e.x, e.y, e.z - 16); m.scale.set(3, 3, 1); break;
      }
      case 'barrage': { let t = 1; this.tick.push(dt => { t -= dt; if (t > 0) return; t = 1.5 + Math.random() * 3; const a = Math.random() * 6.28, d = 60 + Math.random() * 120; const p = new THREE.Vector3(Math.cos(a) * d, 0, Math.sin(a) * d); p.y = this.L.height(p.x, p.z) + 2; fx.explode(p, 3); this.onCue?.('distant'); }); break; }
    }
  }

  update(dt, t, focus) {
    if (!this.root) return;
    for (const f of this.tick) f(dt, t);
    for (const m of this.movers) {
      const o = m.o;
      if (m.spin) o.rotation.y += m.spin * dt;
      if (m.orbit) { const [x, y, z, r] = m.orbit, a = t * m.speed + r * 1.7 + y; o.position.set(x + Math.cos(a) * r, y + Math.sin(t * 0.7 + r) * Math.min(1.5, r * 0.1), z + Math.sin(a) * r); o.rotation.set(0, -a, 0.15); }
    }
  }
}
