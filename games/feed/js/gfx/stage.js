// Turns a layout into a lit three.js scene.
import * as THREE from './three.js';
import { model, instance, Batch, carve } from './kit.js';
import { material, useMaterial, U, noiseTexture } from './materials.js';
import { terrain, water, grass } from './ground.js';
import { pack } from './assets.js';
import { signs, card } from './ads.js';
import { dressing, contactBlobs, windowShafts } from './dressing.js';
import { clutterModels, themeOf } from '../clutter.js';
import { footShade } from './actors.js';
import { setRelief, RELIEF } from '../world.js';
import { lookFor } from '../looks.js';
import { rng } from '../util.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
const MADE = new Set(['orb', 'head', 'brain']);

export async function loadRelief() { if (!RELIEF.n) { try { setRelief(await pack('relief.bin')); } catch (e) { console.warn(e); } } }

function prim(it) {
  const g = new THREE.BoxGeometry(it.w, it.h, it.d), uv = g.attributes.uv, n = g.attributes.normal;
  for (let i = 0; i < uv.count; i++) {
    const [a, b] = Math.abs(n.getX(i)) > 0.5 ? [it.d, it.h] : Math.abs(n.getY(i)) > 0.5 ? [it.w, it.d] : [it.w, it.h];
    uv.setXY(i, uv.getX(i) * a / it.tile, uv.getY(i) * b / it.tile);
  }
  const c = new THREE.Color(it.tint ?? 0xffffff), col = new Float32Array(uv.count * 4);
  for (let i = 0; i < uv.count; i++) col.set([c.r, c.g, c.b, 1], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(col, 4));
  return g;
}
const own = (geo, mat) => { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; return m; };
const VERT = 'varying vec2 vU; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vU=uv; vec4 w=modelMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }';
const FHEAD = 'uniform float uTime; uniform sampler2D tN; uniform vec3 uC; varying vec2 vU; varying vec3 vN; varying vec3 vV; varying vec3 vW;\n';
// A glowing, see-through skin: bubbles, orbs, holograms.
export function shell(color, k = 1, body = '') {
  return new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, tN: { value: noiseTexture() }, uC: { value: new THREE.Color(color).multiplyScalar(k) } }, vertexShader: VERT,
    fragmentShader: FHEAD + `void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),2.5); float n=texture2D(tN,vU*2.+uTime*.03).r;
      vec3 film=.5+.5*cos(6.283*(f+n+vec3(0.,.33,.67))); vec3 c=uC*(f*1.2+.04)*(.6+.8*n)+film*f*.25; ${body} gl_FragColor=vec4(c,1.); }` });
}

function made(kind) {
  const g = new THREE.Group();
  if (kind === 'orb') { g.add(own(new THREE.SphereGeometry(1, 20, 14), shell(0x60c0ff, 1.5, 'c+=uC*.25*smoothstep(.1,-.6,vN.y);'))); }
  else if (kind === 'head') {
    const m = own(new THREE.SphereGeometry(0.8, 20, 16), shell(0xffd8a0, 1.6, 'c+=uC*.3*step(.8,fract(vU.y*14.));')); m.scale.set(0.85, 1.1, 1); g.add(m);
    const nose = own(new THREE.ConeGeometry(0.12, 0.3, 8).rotateX(Math.PI / 2), m.material); nose.userData.ownMat = false; nose.position.set(0, -0.05, 0.85); g.add(nose);
  } else if (kind === 'brain') {
    for (const s of [-1, 1]) { const m = own(new THREE.SphereGeometry(0.6, 32, 20), shell(0xff60c0, 2.5, 'float w=sin(texture2D(tN,vU*1.5).r*40.); c+=uC*smoothstep(.6,1.,w)*(.6+.4*sin(uTime*2.+vU.x*10.));')); m.scale.set(0.7, 0.6, 1.1); m.position.x = s * 0.4; g.add(m); }
  }
  return g;
}

export class Stage {
  constructor(R, fx) { this.R = R; this.fx = fx; this.root = new THREE.Group(); R.scene.add(this.root); this.tagged = {}; this.gen = 0; this.movers = []; this.t = 0; }

  clear() {
    this.gen++;
    for (const o of [...this.root.children]) {
      o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); c.userData.tex?.dispose(); if (c.isInstancedMesh) c.dispose(); });
      this.root.remove(o);
    }
    U.uPit.value.set(0, 0, 0, 0); this.tagged = {}; this.windows = null; this.beams = []; this.water = null; this.outer = null; this.movers = []; this.fx.clear(); this.R.setLights([]); this.L = null; this.lift = 0;
  }

  async setLook(mood, extra = {}) {
    const L = this.L, look = this.look = { ...lookFor(L.lookAs || mood, L), ...extra };
    const age = themeOf(L)?.age; if (age) look.age = (look.noSky ? 0.5 : 1) * age;
    await this.R.setEnv(look);
    const amb = U.uAmb.value, lum = Math.min(1.2, 0.25 + (amb.r + amb.g + amb.b) * 0.6 + this.R.sun.intensity * 0.15);
    const inside = L.indoor && !L.room?.open;
    this.fx.setWeather(look.weather, { light: look.wlight ?? lum, box: inside ? 16 : L.course ? 60 : 36, k: inside ? 0.4 : 1 });
    const k = look.lightK ?? 1;
    footShade(L.void || L.course || L.fixed || L.id === 'whaler' ? 0 : this.R.sun.castShadow ? 0.3 : 0.5);
    this.shafts(look);
    this.R.setLights(L.lights.map(l => ({ pos: new THREE.Vector3(l.x, l.y, l.z), color: l.color, i: l.i * k * (L.indoor ? 0.6 : 1.5), range: l.range, flicker: l.flicker })));
  }

  async build(L, mood, extra) {
    this.clear(); const gen = this.gen; this.L = L; this.t = 0; this.slid = 0;
    const q = this.R.q, names = [...new Set([...L.items.filter(i => !i.prim).map(i => i.m), ...L.movers.map(m => m.m).filter(m => !MADE.has(m)), ...(L.course ? ['dropRing'] : []), ...clutterModels(L)])];
    const [models] = await Promise.all([Promise.all(names.map(n => model(n))), this.setLook(mood, extra)]);
    if (gen !== this.gen) return false;
    const lib = Object.fromEntries(names.map((n, i) => [n, models[i]]));
    // the world outside a moving car slides past as one
    const outer = this.outer = new THREE.Group(); this.root.add(outer);
    const host = it => (it.out ? outer : this.root), land = L.indoor ? outer : this.root;
    const jobs = [];
    if (L.ground) jobs.push(terrain({ ...L.ground, height: L.surface || L.height, sun: this.R.sun.intensity > 1.2 && !L.void ? this.R.sunDir.clone() : null }).then(m => [m, land]));
    if (L.grass && q.grass) {
      const g = L.ground, span = Math.min(400, g.inner * 2), spanZ = Math.min(1600, (g.innerZ || g.inner) * 2);
      const m = grass({ ...L.grass, density: q.grass, height: L.height, cx: g.cx || 0, cz: g.cz || 0, span, spanZ });
      if (m) this.root.add(m);
    }
    if (L.water) { this.water = water({ ...L.water, R: this.R }); this.waterY = L.water.y || 0; this.root.add(this.water); }
    const batch = new Batch(), obatch = new Batch(), r = rng(L.seed);
    for (const it of L.items) {
      if (it.prim) { jobs.push(material(it.m).then(mat => { const m = new THREE.Mesh(mat.userData.depth ? carve(prim(it), mat.userData.depth) : prim(it), useMaterial(mat)); m.position.set(it.x, it.y, it.z); m.rotation.y = it.ry; m.receiveShadow = true; m.castShadow = it.w < 100; m.userData.own = true; return [m, host(it)]; })); continue; }
      const md = lib[it.m];
      if (it.room || it.tag) { const o = instance(md, { shadow: !it.room }); o.position.set(it.x, it.y, it.z); o.rotation.y = it.ry; o.scale.setScalar(it.s); this.root.add(o); if (it.tag) this.tagged[it.tag] = o; continue; }
      if (it.fill && q.density < 0.8) continue;
      const keep = r();
      if (it.many && q.density < 1 && /Tree|Pine|pine|oak|maple|tuft|scrub|bush|flowers|stones|podFar|ranch/.test(it.m) && keep > q.density + 0.15) continue;
      M4.compose(P.set(it.x, it.y, it.z), Q.setFromAxisAngle(UP, it.ry), S.setScalar(it.s));
      const tint = it.tint !== undefined ? new THREE.Color(it.tint) : undefined, b = it.out ? obatch : batch;
      if (it.many) b.many(md, M4.clone(), tint, it.shadow !== false && it.s < 2.5);
      else b.add(md, M4.clone(), tint);
    }
    const dressed = await dressing(L, lib, q.clutter);
    if (gen !== this.gen) { dressed?.mesh?.geometry.dispose(); return false; }
    const blobs = [];
    if (dressed) {
      for (const it of dressed.items) {
        const md = lib[it.m]; M4.compose(P.set(it.x, it.y, it.z), Q.setFromAxisAngle(UP, it.ry), S.setScalar(it.s)); batch.add(md, M4.clone());
        const w = (md.box.max.x - md.box.min.x) * it.s, d = (md.box.max.z - md.box.min.z) * it.s;
        if (md.box.max.y > 0.2) blobs.push({ x: it.x, y: it.y, z: it.z, ry: it.ry, w: w * 1.8 + 0.2, d: d * 1.8 + 0.2 });
      }
      if (dressed.mesh) this.root.add(dressed.mesh);
    }
    if (!L.indoor && !L.course && L.ground) for (const it of L.items) {
      const md = !it.prim && !it.out && it.shadow !== false && lib[it.m]; if (!md) continue;
      const y = L.floorAt(it.x, it.z), w = (md.box.max.x - md.box.min.x) * it.s, d = (md.box.max.z - md.box.min.z) * it.s, h = (md.box.max.y - md.box.min.y) * it.s;
      if (it.y - y > 1.6 || it.y < y - 1 || w > 14 || d > 14 || h < 0.3 || /^(oak|maple|pine|bare|palm|tuft|scrub|flowers|bush|bunting)/.test(it.m)) continue;
      blobs.push({ x: it.x, y, z: it.z, ry: it.ry, w: w * 1.35 + 0.4, d: d * 1.35 + 0.4 });
    }
    if (blobs.length && (!q.ao || !this.R.sun.castShadow)) this.root.add(contactBlobs(blobs));
    this.windows = L.indoor && !L.room.open ? windowShafts(lib['r_' + L.id]) : [];
    this.shafts(this.look);
    batch.build(this.root, 120); obatch.build(outer, 200);
    for (const out of [false, true]) { const list = L.signs.filter(s => !!s.out === out); if (list.length) (out ? outer : this.root).add(signs(list)); }
    for (const e of L.fx) this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.color);
    L.movers.forEach((m, i) => {
      if (m.k === 'lane' && q.density < 0.5 && i % 2) return;
      const o = MADE.has(m.m) ? made(m.m) : instance(lib[m.m], { shadow: false });
      o.position.set(m.x, m.y, m.z); o.rotation.order = 'YXZ'; o.rotation.y = m.ry || 0; o.scale.setScalar(m.s);
      (m.out ? outer : this.root).add(o); if (m.tag) this.tagged[m.tag] = o;
      this.movers.push({ ...m, o, ph: i * 1.7 });
    });
    const bubbles = [];
    for (const e of L.extras) {
      if (e.k === 'shaft') this.fx.shaft(new THREE.Vector3(...e.a), new THREE.Vector3(...e.b), e.r, e.c, e.o);
      else if (e.k === 'disc') {
        const m = own(new THREE.CircleGeometry(e.r, 64).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, tN: { value: noiseTexture() }, uC: { value: new THREE.Color(e.c) } },
          vertexShader: VERT, fragmentShader: FHEAD + 'void main(){ vec2 p=vU*2.-1.; float r=length(p); float n=texture2D(tN,p*1.5+uTime*.01).r; float a=(1.-r)*(.15+.5*n)+smoothstep(.02,0.,abs(fract(r*8.-uTime*.1)-.5)-.46)*.25*(1.-r); gl_FragColor=vec4(uC*a,1.); }' }));
        this.root.add(m);
      } else if (e.k === 'bubble') bubbles.push(e);
      else if (e.k === 'tube') { const o = instance(lib.dropRing, { shadow: false }); o.position.set(e.x, e.y, e.z); o.rotation.x = Math.PI / 2 + e.pitch; this.root.add(o); }
      else if (e.k === 'wrappers') for (let i = 0; i < 24; i++) { const o = card(i); o.scale.setScalar(0.5); this.root.add(o); this.movers.push({ k: 'wrap', o, x: 0, y: r.range(-6, 8), z: -20, r: r.range(12, 30), ph: i * 2.3 }); }
    }
    if (bubbles.length) {
      const geo = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI / 2);
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, tN: { value: noiseTexture() }, uC: { value: new THREE.Color(0.5, 0.75, 1) } },
        vertexShader: 'varying vec2 vU; varying vec3 vN; varying vec3 vV; varying vec3 vW; void main(){ vU=uv; vec4 w=modelMatrix*instanceMatrix*vec4(position,1.); vW=w.xyz; vN=normalize(mat3(instanceMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
        fragmentShader: FHEAD + 'void main(){ float f=pow(1.-abs(dot(normalize(vN),normalize(vV))),3.); vec2 g=abs(fract(vU*vec2(24.,8.))-.5); float l=smoothstep(.46,.5,max(g.x,g.y)); gl_FragColor=vec4(uC*(f*.5+l*.05),1.); }' });
      const im = new THREE.InstancedMesh(geo, mat, bubbles.length);
      bubbles.forEach((b, i) => im.setMatrixAt(i, M4.compose(P.set(b.x, b.y, b.z), Q.identity(), S.set(b.r, b.r * 0.85, b.r))));
      im.userData.own = im.userData.ownMat = true; im.frustumCulled = false; this.root.add(im);
    }
    if (L.clouds) this.root.add(this.clouds(L.clouds));
    const done = await Promise.all(jobs);
    if (gen !== this.gen) { for (const [m] of done) m.geometry.dispose(); return false; }
    for (const [m, h] of done) h.add(m);
    // let smoke fill in before the first frame
    this.R.cam.position.set(L.cx, L.height(L.cx, L.cz) + 2, L.cz);
    if (L.fx.some(e => e.kind === 'stack')) for (let i = 0; i < 12; i++) this.fx.update(1, true);
    for (let i = 0; i < 12; i++) this.fx.update(0.15);
    return true;
  }

  shafts(look) {
    for (const s of this.beams || []) s.visible = false;
    this.beams = [];
    if (!this.windows?.length || look.night || !this.R.q.bloom) return;
    const c = new THREE.Color(look.pane ?? 0xffffff);
    for (const w of this.windows.slice(0, this.R.q.detail ? 4 : 2)) this.beams.push(this.fx.shaft(w.a, w.b, w.r, c, look.key === 'evening' ? 0.07 : 0.045));
  }

  // A deck of cloud to climb through.
  clouds(c) {
    const g = new THREE.Group();
    for (let i = 0; i < (c.thin ? 1 : 3); i++) {
      const m = own(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide,
        uniforms: { uTime: U.uTime, tN: { value: noiseTexture() }, uC: { value: new THREE.Vector3(i * 0.37, c.thin ? 0.55 : 0.3, 0) }, uSun: { value: c.thin ? new THREE.Color(1.3, 0.8, 0.55) : new THREE.Color(1.5, 1.5, 1.55) } },
        vertexShader: VERT, fragmentShader: FHEAD + `uniform vec3 uSun; void main(){ vec2 p=vW.xz*.0009+uC.x+uTime*.002;
          float n=texture2D(tN,p).r*.6+texture2D(tN,p*3.1).g*.28+texture2D(tN,p*9.).b*.12;
          float a=smoothstep(uC.y,uC.y+.3,n); float d=length(vW.xz-cameraPosition.xz);
          float above=step(vW.y,cameraPosition.y);
          vec3 col=mix(vec3(.16,.17,.2)*(.6+n), uSun*(.55+.7*n), above);
          a*=smoothstep(4500.,1500.,d)*smoothstep(5.,40.,abs(vW.y-cameraPosition.y));
          gl_FragColor=vec4(col,a*.9); }` }));
      m.position.set(0, c.y + (i - 1) * 12, -c.len / 2); m.renderOrder = 4; g.add(m);
    }
    return g;
  }

  update(dt = 0) {
    const L = this.L; if (!L) return;
    this.t += dt; const t = this.t;
    if (L.scroll) { this.slid = (this.slid + L.scroll * dt) % (L.loop || 400); this.outer.position.z = this.slid; }
    this.outer.position.y = this.lift;
    if (this.water) { if (this.water.userData.follow) { this.water.position.x = this.R.cam.position.x; this.water.position.z = this.R.cam.position.z; } this.water.position.y = this.waterY + this.lift; }
    if (L.blush) { const k = Math.min(1, t / 40); U.uLeafTint.value.setRGB(1 + k * 1.5, 1 - k * 0.6, 1 - k * 0.8); }
    for (const m of this.movers) {
      const o = m.o, p = o.position;
      switch (m.k) {
        case 'lane': { const span = m.span * 2; p.x = (m.cx || 0) + ((((m.x + m.vx * t + m.span) % span) + span) % span) - m.span; break; }
        case 'spin': o.rotation.y = t * m.rate + m.ph; p.y = m.y + Math.sin(t * 0.8 + m.ph) * 0.05 * Math.max(1, m.s * 0.5); break;
        case 'bob': p.y = m.y + Math.sin(t * 1.3 + m.ph) * 0.12; p.x = m.x + (m.m === 'orb' ? Math.sin(t * 0.2 + m.ph) * 1.5 : 0); o.rotation.y = t * 0.5; break;
        case 'circle': { const a = t * m.rate + m.ph; p.set(m.x + Math.cos(a) * m.r, m.y + Math.sin(t + m.ph) * 0.6, m.z + Math.sin(a) * m.r); o.rotation.y = -a; o.rotation.z = m.m === 'gull' ? -0.3 : 0; if (m.m === 'gull') o.scale.y = m.s * (0.4 + Math.sin(t * 7 + m.ph)); break; }
        case 'wrap': { const a = t * 0.15 + m.ph; p.set(Math.cos(a) * m.r, m.y + Math.sin(t * 0.5 + m.ph) * 2, Math.sin(a) * m.r); o.rotation.set(t + m.ph, t * 0.7, m.ph); break; }
        case 'drift': p.z = m.z - t * m.rate; p.y = m.y + Math.sin(t * 0.3 + m.ph) * 1.5; break;
        case 'fall': { const u = (t * m.rate + m.ph) % 1; p.y = m.y + 20 - u * 50; o.rotation.set(t * 0.3 + m.ph, t * 0.2, 0); break; }
        case 'glide': { const len = m.z1 - m.z0; p.z = m.z0 + ((m.z - m.z0 + t * m.rate) % len); p.y = Math.sin(t * 2 + m.ph) * 0.04; break; }
        case 'roll': { const len = m.x1 - m.x0, u = (t * m.rate) % (len * 2); p.x = m.x0 + (u < len ? u : len * 2 - u); o.rotation.z = Math.sin(t * 0.8) * 0.25; break; }
        case 'volley': { const u = (t * 0.5) % 2, s = u < 1 ? u : 2 - u; p.set(m.x - 4 + 8 * s, 1.5 + Math.sin(s * Math.PI) * 3, m.z); break; }
        case 'whale': { const u = Math.sin(t * 0.35 + m.ph); p.y = m.y + u * 1.2; o.rotation.x = -Math.cos(t * 0.35 + m.ph) * 0.12; if (u > 0.9 && Math.random() < dt * 20) this.fx.puff(P.set(p.x + Math.sin(m.ry) * 5, p.y + 2.5, p.z + Math.cos(m.ry) * 5), { n: 1, color: 0xc0c8d0, size: 1.5, up: 8, life: 1.5 }); break; }
      }
    }
    const boat = this.tagged.boat; if (boat) { boat.rotation.z = Math.sin(t * 1.3) * 0.03; boat.position.y = Math.sin(t * 1.7) * 0.04; }
  }
}
