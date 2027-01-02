// Turns a layout into a lit three.js scene.
import * as THREE from './three.js';
import { model, instance, Batch, addShell } from './kit.js';
import { material, useMaterial, U, noiseTexture, settings } from './materials.js';
import { terrain, water, grass } from './ground.js';
import { pack } from './assets.js';
import { setRelief, RELIEF } from '../world.js';
import { lookFor } from '../looks.js';
import { rng } from '../util.js';
import { clutterFor } from '../clutter.js';
import { clutterMeshes, decalMeshes, shadeMesh, roomShafts } from './dressing.js';

const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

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
  if (settings.shell) addShell([{ name: it.m, geo: g }], -it.h / 2);
  return g;
}

// Gullies are openings laid on the prairie. Each pixel looks down a slot between two
// walls of banded earth, so the depth holds at any terrain density.
export function chasm(strips) {
  // strips: [{ pts: [[x, y, z, nx, nz, half]], depth }]
  const pos = [], loc = [], ax = [], idx = [];
  for (const s of strips) {
    const o = pos.length / 3; let run = 0;
    s.pts.forEach(([x, y, z, nx, nz, half], i) => {
      if (i) run += Math.hypot(x - s.pts[i - 1][0], z - s.pts[i - 1][2]);
      for (const k of [-1, 1]) { const px = x + nx * half * k, pz = z + nz * half * k; pos.push(px, (s.at ? Math.max(y, s.at(px, pz)) : y) + 0.12, pz); loc.push(run, k * half, half, s.depth || 30); ax.push(nx, nz); }
      if (i) { const p = o + (i - 1) * 2; idx.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
    });
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('loc', new THREE.Float32BufferAttribute(loc, 4)); g.setAttribute('ax', new THREE.Float32BufferAttribute(ax, 2)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
    uniforms: { tN: { value: noiseTexture() }, uAmb: U.uAmb, uSunC: U.uSunC },
    vertexShader: `attribute vec4 loc; attribute vec2 ax; varying vec4 vL; varying vec3 vW; varying vec2 vA;
      void main(){ vL=loc; vW=position; vA=ax; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`,
    fragmentShader: `uniform sampler2D tN; uniform vec3 uAmb,uSunC; varying vec4 vL; varying vec3 vW; varying vec2 vA;
      void main(){
        vec2 n=normalize(vA), t=vec2(-n.y,n.x);
        float half_=vL.z*(.72+.28*texture2D(tN,vec2(vL.x*.05,vL.w)).r)+.25*(texture2D(tN,vec2(vL.x*.4,.3)).b-.5)*min(1.,vL.z);
        if(abs(vL.y)>half_) discard;
        vec3 rd=normalize(vW-cameraPosition);
        float across=dot(rd.xz,n), along=dot(rd.xz,t), down=max(-rd.y,.02);
        float side=across>0.?1.:-1.;
        float dist=(half_-vL.y*side)/max(abs(across),1e-3);
        float depth=dist*down;
        vec2 w=vec2(vL.x+along*dist, depth);
        float flute=texture2D(tN,vec2(w.x*.12,w.y*.015)).r, fine=texture2D(tN,w*vec2(.5,.2)).g, strata=sin(w.y*3.+flute*8.)*.5+.5;
        float k=exp(-depth/(vL.w*.022));
        vec3 light=uAmb*.35+uSunC*.16;
        vec3 c=mix(vec3(.01,.006,.004), mix(vec3(.12,.06,.03),vec3(.3,.18,.1),k*k), k);
        c*=.5+.6*flute+.3*fine+.35*strata;
        c=mix(c,vec3(.2,.14,.08),smoothstep(.12,.0,depth+(fine-.5)*.1));
        gl_FragColor=vec4(c*light*(side>0.?1.:.6),1.);
      }`,
  }));
  m.userData.own = m.userData.ownMat = true; m.frustumCulled = false; m.renderOrder = 1;
  return m;
}

function crevasses(L) {
  const K = L.course, strips = [];
  for (const c of K.crev) for (const [a, b] of [[c.x0, Math.min(c.x1, c.gapX - c.gap)], [Math.max(c.x0, c.gapX + c.gap), c.x1]]) {
    if (b - a < 2) continue;
    const n = Math.ceil((b - a) / 1.5), pts = [];
    for (let i = 0; i <= n; i++) {
      const off = a + (b - a) * i / n, taper = Math.max(0, Math.min(1, Math.min(off - a, b - off) / 5)), d = c.d + off * c.tilt + Math.sin(off * 0.3 + c.d) * 0.4, x = K.cx(d) + off;
      const half = c.half * 1.5 * Math.sqrt(taper) * (0.85 + 0.25 * Math.sin(off * 0.45 + c.d));
      const l = Math.hypot(c.tilt, 1);
      pts.push([x, L.surface ? L.surface(x, -d) : L.height(x, -d), -d, -c.tilt / l, -1 / l, half]);
    }
    strips.push({ pts, depth: 30 + (c.d % 7), at: L.surface });
  }
  return chasm(strips);
}

export class Stage {
  constructor(R, fx) { this.R = R; this.fx = fx; this.root = new THREE.Group(); R.scene.add(this.root); this.tagged = {}; this.hung = []; this.gen = 0; }

  clear() {
    this.gen++;
    for (const o of [...this.root.children]) {
      o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); c.userData.tex?.dispose(); if (c.isInstancedMesh) c.dispose(); });
      this.root.remove(o);
    }
    U.uPit.value.set(0, 0, 0, 0); this.R.post.shafts = null; this.at = null; this.tagged = {}; this.hung = []; this.water = null; this.barrage = 0; this.fx.clear(); this.R.setLights([]); this.L = null; this.lib = null;
  }

  async setLook(mood, extra = {}) {
    const L = this.L, look = this.look = { ...lookFor(mood, L), ...extra };
    await this.R.setEnv(look);
    const amb = U.uAmb.value, lum = Math.min(1.2, 0.25 + (amb.r + amb.g + amb.b) * 0.6 + this.R.sun.intensity * 0.15);
    this.fx.setWeather(look.weather, { light: look.wlight ?? lum, box: L.indoor ? 16 : L.air ? 120 : 36, k: L.indoor ? 0.4 : 1 });
    this.shafts();
    const k = look.lightK ?? 1;
    this.R.setLights(L.lights.map(l => ({ pos: new THREE.Vector3(l.x, l.y, l.z), color: l.color, i: l.i * k * (L.indoor ? 0.6 : 1.5), range: l.range, flicker: l.flicker })));
  }

  // Light hanging in the air of a room: marched volumes, or plain cones on the lightest settings.
  shafts() {
    const L = this.L, room = L.indoor && this.lib?.['r_' + L.id], q = this.R.q;
    this.R.post.shafts = null;
    this.fx.temp = this.fx.temp.filter(t => { if (t.life === Infinity) { this.fx.drop(t); return false; } return true; });
    if (!room || !q.clutter) return;
    const list = roomShafts(L, room, this.look);
    if (q.vol) this.R.post.shafts = list;
    else for (const s of list.slice(0, 4)) this.fx.shaft(s.o, s.o.clone().addScaledVector(s.dir, s.len * 0.8), s.r * 0.8, s.color, 0.12);
  }

  async build(L, mood, extra) {
    this.clear(); const gen = this.gen; this.L = L; this.R.fresh();
    const q = this.R.q, names = [...new Set(L.items.filter(i => !i.prim).map(i => i.m))];
    const [models] = await Promise.all([Promise.all(names.map(n => model(n))), this.setLook(mood, extra)]);
    if (gen !== this.gen) return false;
    const lib = this.lib = Object.fromEntries(names.map((n, i) => [n, models[i]]));
    const jobs = [];
    this.shafts();
    const plan = clutterFor(L, q.clutter);
    const ground = L.ground ? terrain({ ...L.ground, height: L.surface || L.height, marks: plan.theme ? Math.min(1.3, plan.theme.age) : 0, sun: this.R.sun.intensity > 1.2 && !L.void ? this.R.sunDir.clone() : null }) : null;
    if (ground) jobs.push(ground);
    if (L.grass && q.grass) {
      const g = L.ground, span = Math.min(400, g.inner * 2), spanZ = Math.min(1600, (g.innerZ || g.inner) * 2);
      const m = grass({ ...L.grass, density: q.grass, height: L.height, cx: g.cx || 0, cz: g.cz || 0, span, spanZ });
      if (m) this.root.add(m);
    }
    if (L.water) { this.water = water({ ...L.water, R: this.R }); this.root.add(this.water); }
    const batch = new Batch(), r = rng(L.seed);
    for (const it of L.items) {
      if (it.prim) { jobs.push(material(it.m).then(mat => { const m = new THREE.Mesh(prim(it), useMaterial(mat)); m.position.set(it.x, it.y, it.z); m.rotation.y = it.ry; m.receiveShadow = true; m.castShadow = it.w < 100; m.userData.own = true; return m; })); continue; }
      const md = lib[it.m];
      if (it.room || it.tag) { const o = instance(md, { shadow: !it.room }); o.position.set(it.x, it.y, it.z); o.rotation.y = it.ry; o.scale.setScalar(it.s); this.root.add(o); if (it.tag) this.tagged[it.tag] = o; continue; }
      if (it.m === 'lanterns') { const o = instance(md, { shadow: false }); o.position.set(it.x, it.y, it.z); o.rotation.y = it.ry; o.scale.setScalar(it.s); o.userData.mid = md.box.getCenter(new THREE.Vector3()).applyAxisAngle(UP, it.ry).multiplyScalar(it.s).add(o.position); this.root.add(o); this.hung.push(o); continue; }
      const keep = r();
      if (it.many && q.density < 1 && /farOak|farFir|fern|grain|tuft|scrub|bush|shrub|drift|stones|reeds/.test(it.m) && keep > q.density + 0.15) continue;
      M4.compose(P.set(it.x, it.y, it.z), Q.setFromAxisAngle(UP, it.ry), S.setScalar(it.s));
      const tint = it.tint !== undefined ? new THREE.Color(it.tint) : undefined;
      if (it.many) batch.many(md, M4.clone(), tint, it.shadow !== false && it.s < 2.5);
      else batch.add(md, M4.clone(), tint);
    }
    batch.build(this.root, 120);
    if (L.course?.crev.length) this.root.add(crevasses(L));
    for (const e of L.fx) this.fx.emitter(e.kind, e.x, e.y, e.z, e.s, e.color);
    for (const e of L.extras) {
      if (e.k === 'barrage') this.barrage = 1;
      if (e.k === 'disc') {
        const m = new THREE.Mesh(new THREE.CircleGeometry(e.r, 48).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, tN: { value: noiseTexture() } },
          vertexShader: 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
          fragmentShader: 'uniform float uTime; uniform sampler2D tN; varying vec2 vU; void main(){ float r=length(vU); float a=smoothstep(.03,0.,abs(r-.9))+smoothstep(.02,0.,abs(r-.6))*.6+(1.-r)*.25*texture2D(tN,vU*.5+uTime*.02).r; gl_FragColor=vec4(vec3(.7,.8,1.)*a,1.); }' }));
        m.userData.own = m.userData.ownMat = true; this.root.add(m);
      }
    }
    const done = await Promise.all(jobs);
    if (gen !== this.gen) { for (const m of done) m.geometry.dispose(); return false; }
    for (const m of done) this.root.add(m);
    if (ground) this.at = (await ground).userData.at;
    if (plan.theme) {
      const decals = await decalMeshes(L, plan, lib, this.at);
      if (gen !== this.gen) return false;
      this.root.add(decals, clutterMeshes(plan.bits, this.at));
      const shade = shadeMesh(plan.shade, this.at, L.indoor ? 0.35 : 0.4); if (shade) this.root.add(shade);
    }
    // let smoke and fire fill in before the first frame
    this.R.cam.position.set(L.cx, L.height(L.cx, L.cz) + 2, L.cz);
    for (let i = 0; i < 12; i++) this.fx.update(0.15);
    return true;
  }

  update(dt = 0) {
    // strings of lanterns step aside when the camera swings up among them
    for (const o of this.hung) { const c = this.R.cam.position, m = o.userData.mid; o.visible = Math.abs(c.z - m.z) > 5 || c.y < m.y - 2.5 || Math.abs(c.x - m.x) > 7 * o.scale.x + 2; }
    const sp = this.tagged.spin; if (sp) sp.rotateZ(dt * 1.6);
    if (this.water?.userData.follow) { this.water.position.x = this.R.cam.position.x; this.water.position.z = this.R.cam.position.z; }
  }
}
