// Draws a command simulation: instanced fleets, tracers, the Doctor Device and the overhead camera.
import * as THREE from './three.js';
import { instance } from './kit.js';
import { Streaks, Glows } from './streaks.js';
import { glowMat, cu } from './scenery.js';
import { makeLight } from './spells.js';
import { PlanetBurst } from './burst.js';
import { U, noiseTexture } from './materials.js';
import { FIELD } from '../fleet.js';
import { T } from '../tuning.js';
import { clamp, damp, lerp, turn, smooth } from '../util.js';

export const FLEET_MODELS = ['fighter', 'drone', 'starship', 'hiveship', 'asteroid', 'asteroid2', 'mine'];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const rnd = (a = 1) => (Math.random() * 2 - 1) * a;
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = V(), S = V(), C = new THREE.Color(), W = new THREE.Color(1, 1, 1);
const DOC = 0xc8f0ff;

class Swarm {
  constructor(parent, md, max, shadow) {
    this.max = max; this.n = 0; this.gain = 1.6;
    this.parts = md.parts.map(p => {
      const glow = p.name === 'glow';
      const mat = glow ? new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3) }) : p.mat;
      const im = new THREE.InstancedMesh(p.geo, mat, max); im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); im.frustumCulled = false; im.count = 0;
      im.setColorAt(0, W); im.castShadow = shadow && !glow; im.userData.glow = glow; if (glow) im.userData.ownMat = true;
      parent.add(im); return im;
    });
  }
  add(x, y, z, yaw, roll, s, color, flash) {
    if (this.n >= this.max) return;
    E.set(0, yaw, roll); Q.setFromEuler(E); M4.compose(P.set(x, y, z), Q, S.setScalar(s));
    for (const im of this.parts) {
      im.setMatrixAt(this.n, M4);
      if (im.userData.glow) im.setColorAt(this.n, C.set(color).multiplyScalar(flash ? 2 : 1));
      else im.setColorAt(this.n, C.set(color).lerp(W, 0.4).multiplyScalar((flash ? 2.5 : 1) * this.gain));
    }
    this.n++;
  }
  done() { for (const im of this.parts) { im.count = this.n; im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true; } this.n = 0; }
}

export class FleetView {
  constructor(view, G) {
    this.v = view; this.G = G; this.fx = view.fx; this.R = view.R;
    this.root = new THREE.Group(); view.root.add(this.root);
    this.beams = new Streaks(this.root, 700); this.glows = new Glows(this.root, 900);
    this.t = 0; this.objs = new Map(); this.look = V(); this.a = V(); this.b = V(); this.lances = 0; this.booms = 0;
    const K = view.K, lite = this.lite = this.R.q.density < 0.7, arcade = G.name === 'arcade';
    this.foe = arcade ? 0xff40c0 : G.name === 'archive' ? 0xffa040 : 0x60ff50;
    this.mineC = arcade ? 0x40e0ff : 0x70b0ff;
    this.own = new Swarm(this.root, K.fighter, 160, !lite && G.mode !== 'final');
    this.foes = new Swarm(this.root, K.drone, 420, false); this.foes.gain = 2.6;
    this.scale = G.mode === 'pilot' ? 1.7 : G.mode === 'find' ? 1.5 : G.M.hp ? 1.7 : G.mode === 'final' ? 1.0 : 1.4;
    for (const [i, q] of G.rocks.entries()) { const o = instance(K[i % 2 ? 'asteroid2' : 'asteroid']); o.position.set(q.x, 0, q.z); o.scale.set(q.r * 0.95, q.r * 0.9, q.r * 1.15); o.rotation.set(q.seed, q.seed * 2, 0); this.root.add(o); }
    // carriers stand off behind the line
    if (G.mode === 'command' && !G.M.hp) G.squads.forEach((q, i) => { const o = instance(K.starship, { shadow: false }); o.scale.setScalar(0.9); o.position.set(q.x * 1.6, -30, FIELD.z + 10 + (i % 2) * 10); o.rotation.y = Math.PI; this.root.add(o); });
    if (G.mode === 'command') { const o = instance(K.hiveship, { shadow: false }); o.scale.setScalar(1.6); o.position.set(10, -22, -FIELD.z - 40); o.rotation.y = 0.4; this.root.add(o); }
    if (G.planet) this.makePlanet(G.planet);
    if (G.mode === 'pilot') this.trail = new Map();
    this.update(0);
  }
  own_(geo, mat) { const m = new THREE.Mesh(geo, mat); m.userData.own = m.userData.ownMat = true; this.root.add(m); return m; }

  makePlanet(p) {
    const map = this.v.K.homeworld, clouds = this.v.K.earthclouds;
    this.pu = { tMap: { value: map }, tC: { value: clouds }, tN: { value: noiseTexture() }, uSun: { value: this.R.sunDir }, uTime: U.uTime, uB: { value: 0 }, uHit: { value: V(0, 0.3, 0.95).normalize() } };
    const g = this.planet = new THREE.Group(); g.position.set(p.x, 0, p.z); this.root.add(g);
    const m = this.own_(new THREE.SphereGeometry(p.r, 64, 40), new THREE.ShaderMaterial({ uniforms: this.pu,
      vertexShader: 'varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP; void main(){ vUv=uv; vP=position; vec4 w=modelMatrix*vec4(position,1.); vN=normalize(mat3(modelMatrix)*normal); vV=normalize(cameraPosition-w.xyz); gl_Position=projectionMatrix*viewMatrix*w; }',
      fragmentShader: `uniform sampler2D tMap,tC,tN; uniform vec3 uSun; uniform float uTime,uB; uniform vec3 uHit; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vP;
        void main(){ vec3 n=normalize(vN); float d=dot(n,uSun); vec3 a=texture2D(tMap,vUv).rgb; float c=texture2D(tC,vUv+vec2(uTime*.004,0.)).r;
          vec3 col=mix(a*1.4,vec3(1.),c*.7); float lit=smoothstep(-.15,.7,d); float f=pow(1.-clamp(dot(n,vV),0.,1.),2.5);
          vec3 o=col*(lit*1.7+.06)+vec3(.3,.8,.6)*f*(.3+lit)*1.3;
          if(uB>0.){ // fractures race out from the point of impact
            vec3 pd=normalize(vP); vec2 w=vec2(pd.x+pd.y*.7,pd.z-pd.y*.6);
            float k=texture2D(tN,w*.9).r, k2=texture2D(tN,w*2.3+.3).g; float front=acos(clamp(dot(pd,uHit),-1.,1.))/3.1416+(k-.5)*.3;
            float e=uB*1.3-front; float wd=.012+.05*clamp(e,0.,1.);
            float vein=max(1.-smoothstep(0.,wd,abs(k-.5)),(1.-smoothstep(0.,wd*.8,abs(k2-.5)))*.8);
            float on=smoothstep(0.,.15,e);
            o*=1.-.6*on;
            o+=mix(vec3(1.,.35,.06),vec3(1.,.8,.55),smoothstep(.2,.9,e))*vein*on*6.;
            o+=vec3(1.,.4,.1)*(1.-smoothstep(0.,wd*4.,abs(k-.5)))*on*.8;
            o+=vec3(.6,.85,1.)*exp(-abs(e)*14.)*.9+vec3(1.,.6,.3)*smoothstep(.7,1.3,e)*1.2; }
          gl_FragColor=vec4(o,1.); }` }));
    g.add(m); m.rotation.y = 0; this.world = m;
    const halo = this.own_(new THREE.SphereGeometry(p.r * 1.1, 48, 24), glowMat('void main(){ float f=abs(dot(normalize(vN),normalize(vV))); gl_FragColor=vec4(uC*pow(f,2.2)*uA,1.); }', cu(0x60c090, 2.2), { side: THREE.BackSide }));
    g.add(halo); this.halo = halo;
    this.burst = new PlanetBurst(this.root, p, { map, clouds, sun: this.R.sunDir, q: this.R.q, hit: this.pu.uHit });
  }

  colorOf(s) { return s.side ? this.foe : s.q ? s.q.L.color : this.mineC; }
  handle(e) {
    const G = this.G, fx = this.fx, v = this.v, k = this.scale;
    switch (e.type) {
      case 'lance': {
        if (this.lances++ > (this.lite ? 6 : 16)) break;
        this.beams.flash(e.a, e.b, 0.16 * k, this.colorOf(e.a), 4, 0.22, 0.45); break;
      }
      case 'boom': {
        const s = e.s, p = this.a.set(s.x, s.y, s.z), c = e.how === 'chain' ? DOC : e.how === 'still' ? 0x806040 : s.side ? this.foe : 0xff9040;
        if (e.how === 'still') { fx.glowAt(p, c, 3, 0.8, 1); break; }
        if (this.booms++ > (this.lite ? 5 : 12)) break;
        if (G.burst !== undefined) { fx.glowAt(p, c, 2, 0.35, 1.8); fx.burst(p, { color: c, n: 6, speed: 8, grav: 0, life: 0.8, size: 0.25, up: 0 }); break; }
        const big = G.mode === 'pilot' ? 1.8 : 1;
        fx.glowAt(p, c, 4 * big, 0.3, 4); fx.burst(p, { color: c, n: 10 * big, speed: 10 * big, grav: 0, life: 0.6, size: 0.25 * big });
        if (G.mode === 'pilot' || e.how === 'chain' || Math.random() < 0.3) fx.wave(p, c, 5 * big, 0.4, 1.5);
        if (G.mode === 'pilot') { v.shake(0.15); this.R.flashLight(p, c, 80, 30, 0.3); }
        break;
      }
      case 'hop': this.beams.flash(e.a, e.b, 0.35, DOC, 6, 0.5); break;
      case 'field': { const p = this.a.set(e.x, 0, e.z); fx.wave(p, DOC, 10 + e.n * 0.3, 0.8, 1.6); fx.glowAt(p, DOC, 10, 0.4, 1.8); this.R.flashLight(p, DOC, 300, 60, 0.8); v.shake(Math.min(0.6, 0.2 + e.n * 0.02)); v.flash(Math.min(0.5, 0.1 + e.n * 0.01), DOC); if (e.n >= 20) v.slow = 0.8; break; }
      case 'planetburst': v.flash(0.35, DOC); v.shake(0.5); this.a.copy(this.pu.uHit.value).multiplyScalar(G.planet.r).add(this.planet.position); fx.burst(this.a, { color: DOC, n: 60, speed: 30, grav: 0, life: 1.2, size: 0.5, up: 0 }); this.R.flashLight(this.a, DOC, 800, 120, 1); break;
      case 'order': fx.wave(this.a.set(e.x, 0, e.z), e.attack ? 0xff6040 : 0x80d0ff, 6, 0.5, 2); (this.pings ||= []).push({ x: e.x, z: e.z, t: 0, c: e.attack ? 0xff6040 : 0x80d0ff }); break;
      case 'ability': for (const q of G.squads) if (q.ships.length && (q.focus > 0 || q.scatter > 0)) fx.wave(this.a.set(q.x, 0, q.z), e.a === 'focus' ? 0xffa040 : q.L.color, 10, 0.6, 1.2); break;
      case 'blast': fx.explode(this.a.set(e.m.x, 0, e.m.z), 1.2, 0xff6030); v.shake(0.4); break;
      case 'captured': fx.wave(this.a.set(e.b.x, 0, e.b.z), 0x60ffb0, 16, 0.8, 2); fx.burst(this.a, { color: 0x60ffb0, n: 40, speed: 14, grav: 0, life: 1, size: 0.3 }); break;
      case 'found': fx.wave(this.a.set(e.s.x, 0, e.s.z), 0xffd070, 30, 1, 2.5); v.flash(0.3, 0xffd070); break;
      case 'hurt': v.hurtV = 0.9; v.shake(0.5); if (G.me) fx.burst(this.a.set(G.me.x, 0, G.me.z), { color: 0xff6040, n: 20, speed: 12, grav: 0, life: 0.5, size: 0.3 }); break;
      case 'pick': fx.wave(this.a.set(e.k.x, 0, e.k.z), 0xffd070, 8, 0.5, 2); break;
      case 'trap': fx.wave(this.a.set(G.me.x, 0, G.me.z), this.mineC, T.trapR * 1.5, 0.4, 2); break;
      case 'wiped': v.shake(0.3); v.hurtV = 0.5; break;
      case 'collapse': v.hurtV = 0.6; break;
      case 'dash': fx.wave(this.a.set(G.me.x, 0, G.me.z), this.mineC, 6, 0.4, 2); break;
      case 'stage': if (G.mode === 'final') v.shake(0.15); break;
    }
  }

  obj(k, make) { let o = this.objs.get(k); if (!o) { o = make(); o.userData.k = k; this.root.add(o); this.objs.set(k, o); } o.userData.live = true; return o; }

  update(dt) {
    const G = this.G, fx = this.fx, t = this.t += dt, marks = !this.v.noMarks, k = this.scale;
    this.lances = 0; this.booms = 0;
    const preview = G.arming && marks ? new Set(G.chainFrom(G.cursor.x, G.cursor.z)) : null;
    for (const s of G.ships) {
      const sp = Math.hypot(s.vx, s.vz);
      const want = s.me ? G.heading : sp > 0.8 ? Math.atan2(s.vx, s.vz) : s.tgt && !s.tgt.dead ? Math.atan2(s.tgt.x - s.x, s.tgt.z - s.z) : s.yaw ?? (s.side ? 0 : Math.PI);
      const prev = s.yaw ?? want; s.yaw = dt ? turn(prev, want, 6, dt) : want;
      s.bank = damp(s.bank || 0, clamp((s.yaw - prev) / Math.max(dt, 1e-3) * -0.25, -0.8, 0.8), 5, dt);
      const hot = preview?.has(s), c = hot ? 0xffffff : s.flash > 0 && G.mode === 'find' ? 0xff3020 : this.colorOf(s);
      if (s.me && G.mercy > 0 && Math.floor(t * 8) % 2 && this.v.opts.flash > 0.3) continue;
      const sz = k * (s.core ? 2.4 : 1) * (hot ? 1.3 : 1);
      (s.side ? this.foes : this.own).add(s.x, s.y, s.z, s.yaw, s.bank, sz, c, s.flash > 0 && this.v.opts.flash > 0.2);
      this.glows.add(s.x - Math.sin(s.yaw) * sz, s.y, s.z - Math.cos(s.yaw) * sz, sz * (hot ? 2.6 : s.wind ? 2.4 : 1.5), c, hot ? 2 : s.wind ? 2.5 : 1.1);
      if (this.trail) { // tunnels of light in the arcade
        let tr = this.trail.get(s.id); if (!tr) this.trail.set(s.id, tr = { pts: [], c, s });
        tr.live = true; const l = tr.pts[tr.pts.length - 1];
        if (!l || Math.hypot(l[0] - s.x, l[1] - s.z) > 1.5) { tr.pts.push([s.x, s.z]); if (tr.pts.length > (G.M.chase ? 22 : 8)) tr.pts.shift(); }
      }
    }
    this.own.done(); this.foes.done();
    if (this.trail) for (const [id, tr] of this.trail) {
      if (!tr.live) { this.trail.delete(id); continue; } tr.live = false;
      const n = tr.pts.length; for (let i = 1; i < n; i++) this.beams.add(tr.pts[i - 1][0], 0, tr.pts[i - 1][1], tr.pts[i][0], 0, tr.pts[i][1], 0.35, tr.c, 2.5, i / n);
      if (n) this.beams.add(tr.pts[n - 1][0], 0, tr.pts[n - 1][1], tr.s.x, 0, tr.s.z, 0.35, tr.c, 2.5);
    }
    for (const b of G.bolts) this.beams.add(b.x - b.vx * 0.06, 0, b.z - b.vz * 0.06, b.x, 0, b.z, b.side ? 0.5 : 0.3, b.side ? 0xff5040 : this.mineC, 5);
    for (const b of G.bolts) if (b.side) this.glows.add(b.x, 0, b.z, 1.6, 0xff5040, 2);
    for (const o of this.objs.values()) o.userData.live = false;

    if (marks) {
      for (const q of G.squads) {
        if (!q.ships.length) continue;
        const on = G.sel === q.i || (G.sel < 0 && G.mineQ(q)), r = Math.max(4, Math.sqrt(q.ships.length) * 1.9 + 1.5);
        const d = fx.decal('q' + q.i, q.x, -1, q.z, r, q.focus > 0 ? 1 : 0, q.down ? 0xff3030 : q.L.color, G.sel === q.i ? 0 : 2);
        d.material.uniforms.uA.value = q.down ? 0.6 + Math.sin(t * 8) * 0.4 : G.mode === 'final' ? 0.25 : on ? 0.7 : 0.3;
        if (G.mode !== 'final' && Math.hypot(q.gx - q.x, q.gz - q.z) > 4 && on) {
          const tx = q.target ? q.target.x : q.gx, tz = q.target ? q.target.z : q.gz;
          this.beams.add(q.x, -1, q.z, tx, -1, tz, 0.12, q.target ? 0xff7050 : q.L.color, 1.2, 0.6, 0.8);
        }
      }
      for (const g of G.groups) if (g.kind !== 'shell' && g.ships.length) { const d = fx.decal('g' + g.id, g.x, -1, g.z, Math.max(4, Math.sqrt(g.ships.length) * 1.6 * (g.spread || 1)), 0, this.foe, 4); d.material.uniforms.uA.value = 0.35; }
      for (const b of G.beacons) { const d = fx.decal('b' + b.i, b.x, -1, b.z, b.r, b.k, b.done ? 0x60ffb0 : b.contested ? 0xff6040 : 0xffd070, 0); d.material.uniforms.uA.value = b.done ? 0.4 : 1.2; if (!b.done) this.glows.add(b.x, 3, b.z, 2.5, 0xffd070, 1.5, 2); }
      if (G.mode === 'final' && G.stage === 0) fx.decal('fin', 0, -1, 14, 6, 0, 0xffd070, 0);
      if (G.mode === 'final' && G.stage === 4) fx.decal('fin', G.planet.x, 0, G.planet.z, G.planet.r + 4 + Math.sin(t * 6), 0, DOC, 0);
      if ((G.keyed || G.arming) && G.mode !== 'pilot') fx.decal('cur', G.cursor.x, -0.5, G.cursor.z, G.arming ? 5 : 2.5, G.arming ? 1 : 0, G.arming ? DOC : 0xffffff, 0);
      if (G.me) this.glows.add(G.me.x, 0, G.me.z, 3.2, this.mineC, 0.8, 1);
    }
    for (const p of this.pings || []) { p.t += dt; if (marks) fx.decal('p' + p.x, p.x, -0.5, p.z, 3 * (1 - p.t), 1, p.c, 2); }
    if (this.pings?.length) this.pings = this.pings.filter(p => p.t < 1);
    for (const m of G.mines) if (m.seen) {
      const o = this.obj('m' + m.id, () => instance(this.v.K.mine, { shadow: false })); o.position.set(m.x, 0, m.z); o.rotation.y = t + m.id; o.scale.setScalar(1.3);
      fx.decal('m' + m.id, m.x, -1, m.z, T.mineR, m.t >= 0 ? 1 - m.t / 1.2 : 0, 0xff4020, 0);
    }
    for (const tr of G.traps) { fx.decal('t' + tr.id, tr.x, -0.5, tr.z, T.trapR * smooth(tr.t * 4), 1, this.mineC, 0); this.glows.add(tr.x, 0, tr.z, T.trapR, this.mineC, 0.5); }
    for (const c of G.cells || []) { const o = this.obj('c' + c.id, () => makeLight(0xffd070, 1.6, c.id, false)); o.position.set(c.x, 0, c.z); o.userData.spin.rotation.y = t * 2; }
    for (const s of G.shots) {
      let tx = s.x, tz = s.z;
      if (s.planet) { // aim at the near face of the world
        const h = this.pu.uHit.value.set(s.x0 - s.x, 0, s.z0 - s.z).normalize(); h.y = 0.45; h.normalize();
        tx += h.x * G.planet.r; tz += h.z * G.planet.r;
      }
      const u = s.t * s.t, x = lerp(s.x0, tx, u), z = lerp(s.z0, tz, u), y = Math.sin(s.t * Math.PI) * 6 + (s.planet ? u * this.pu.uHit.value.y * G.planet.r : 0);
      this.glows.add(x, y, z, 4, DOC, 4); this.beams.add(lerp(s.x0, tx, Math.max(0, u - 0.25)), y * 0.8, lerp(s.z0, tz, Math.max(0, u - 0.25)), x, y, z, 0.5, DOC, 5);
    }
    for (const [key, o] of this.objs) if (!o.userData.live) { o.traverse(c => { if (c.userData.own) c.geometry.dispose(); if (c.userData.ownMat) c.material.dispose(); }); this.root.remove(o); this.objs.delete(key); }

    if (this.planet) {
      const b = G.burst;
      if (b !== undefined) {
        const t = b - T.planetCrackS, P = G.planet;
        this.pu.uB.value = Math.max(0.001, b / T.planetCrackS); this.world.visible = t <= 0;
        this.halo.visible = b < 0.8; this.halo.material.uniforms.uA.value = 2.2 * Math.max(0, 1 - b / 0.8);
        this.planet.position.set(P.x + (t < 0 ? rnd(0.15) * this.v.opts.shake : 0), 0, P.z);
        if (t > 0 && !this.broke) {
          this.broke = true;
          if (t < 0.5) {
            this.v.flash(0.6, DOC); this.v.shake(1); this.v.slow = 1.2; this.a.set(P.x, 0, P.z);
            fx.burst(this.a, { color: 0xff8030, n: 120, speed: 70, grav: 0, life: 3, size: 0.4, up: 0 }); this.R.flashLight(this.a, 0xffc090, 2000, 150, 3);
          }
        }
        if (t < 0) { const h = this.a.copy(this.pu.uHit.value).multiplyScalar(P.r * 1.05); this.glows.add(P.x + h.x, h.y, P.z + h.z, 4 + b * 5, DOC, 1.2); }
        this.burst.update(b, this.R.cam.position, this.beams);
      }
    }
    this.beams.update(dt); this.glows.update();
  }

  // Frame the whole field; on a tall screen look along its length.
  camera(dt, portrait) {
    const G = this.G, v = this.v, asp = v.w / v.h, fov = portrait ? 60 : 45, tv = Math.tan(fov * Math.PI / 360), th = tv * asp;
    let cx = 0, cz = 0, hx = FIELD.x, hz = FIELD.z, tilt = 1.0;
    if (G.mode === 'pilot') { cx = G.me.x * 0.6; cz = G.me.z * 0.6; hx = 40; hz = 28; tilt = 0.95; }
    else if (G.mode === 'find') { hx = 52; hz = 34; }
    else if (G.mode === 'final') {
      const A = G.alive; let z = 0; for (const q of A) z += q.z; z = A.length ? z / A.length : 0;
      cz = G.stage >= 5 ? G.planet.z + 6 : lerp(z, G.planet.z, 0.5); hx = G.stage >= 5 ? 40 : 48; hz = 34; tilt = G.stage >= 3 ? 0.7 : 0.85;
    } else { // lean a little toward the fighting
      const A = G.alive; let x = 0, z = 0; for (const q of A) { x += q.x; z += q.z; } if (A.length) { cx = x / A.length * 0.15; cz = z / A.length * 0.15; } hx = 58; hz = 40;
    }
    const across = portrait ? hz : hx, deep = (portrait ? hx : hz) * Math.sin(tilt);
    const low = !portrait && v.h <= 520 && G.mode !== 'pilot'; // a short screen keeps the near edge clear of the command bar
    if (low) cz += 5;
    const dist = Math.max(across / th, deep / tv) * (portrait ? 1.08 : low ? 1.22 : 1.12) * clamp(v.zoom, 0.7, 1.3);
    if (v.snap || !this.camSet) { this.look.set(cx, 0, cz); this.tilt = tilt; this.camSet = true; }
    this.look.x = damp(this.look.x, cx, 2.5, dt); this.look.z = damp(this.look.z, cz, 2.5, dt); this.tilt = damp(this.tilt, tilt, 1.5, dt);
    const back = Math.cos(this.tilt) * dist, up = Math.sin(this.tilt) * dist;
    const pos = portrait ? V(this.look.x - back, up, this.look.z) : V(this.look.x, up, this.look.z + back);
    return { pos, look: this.look.clone(), fov };
  }
  // Screen directions to field directions.
  steer(mx, mz) { return this.v.w < this.v.h ? [mz, -mx] : [mx, mz]; }

  dispose() {
    this.beams.dispose(); this.glows.dispose();
    this.root.traverse(o => { if (o.isInstancedMesh) o.dispose(); if (o.userData.own) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); });
    this.root.removeFromParent();
  }
}
