// What each kind of challenge looks like.
import * as THREE from './three.js';
import { instance } from './kit.js';
import { makeLight, makeShadow, makeGate } from './spells.js';
import { cu, glowMat, own, dispose, flare, makeStar, makePlanet, loadPlanetTex, Lines, rimMat } from './glow.js';
import { space, dream } from '../looks.js';
import { T } from '../tuning.js';
import { PH } from '../net.js';
import { ORBIT, course } from '../engines.js';
import { clamp, lerp, damp, rng, smooth, TAU } from '../util.js';

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const col = c => new THREE.Color(c);
export const SLICE = [0x70c0ff, 0xffa050, 0x90ff90];
const TILE_COLORS = [0x30e0a0, 0x4080ff, 0xffb030, 0xe050c0];
const WHITE = col(0xffffff), RED = col(0xff4030);

// ------------------------------------------------------------------ flight
class FlyView {
  constructor(v, g, G) {
    this.v = v; this.G = G; this.F = g.L.flight || { rock: 'debris', rockS: 0.45, bar: 0xff5030 };
    const F = this.F, root = this.root = new THREE.Group(); v.root.add(root);
    this.c = col(G.cfg.color || '#ffc860');
    this.gates = G.gates.map(q => { const m = makeGate(q.slice >= 0 ? SLICE[q.slice] : this.c, q.r); m.position.set(q.x, q.y, q.z); root.add(m); if (F.oncoming) flare(m, this.c, q.r * 0.8, 1); return m; });
    const md = v.sc.K[F.rock];
    this.barMat = glowMat(`void main(){ float f=facing(); float n=nz(vec2(vUv.y*8.-uTime*1.5,vUv.x*2.)); float ends=smoothstep(0.,.15,vUv.y)*(1.-smoothstep(.85,1.,vUv.y)); gl_FragColor=vec4(mix(uC,vec3(1.),f*f*.3)*(.3+f*1.1)*(.6+n*.8)*ends*uA,1.); }`, cu(F.bar || 0xff5030, 0.9));
    this.barGeo = new THREE.CylinderGeometry(1, 1, 1, 12, 1, true);
    const keep = new THREE.Object3D(); keep.geometry = this.barGeo; keep.material = this.barMat; keep.userData.own = keep.userData.ownMat = true; root.add(keep);
    this.obs = G.obs.map(o => {
      let m;
      if (o.kind === 'rock') {
        m = new THREE.Group(); const b = instance(md, { shadow: false }), size = md.box.getSize(V3()), ctr = md.box.getCenter(V3()), s = o.r * 2.1 / Math.max(size.x, size.y, size.z);
        b.scale.setScalar(s); b.position.copy(ctr).multiplyScalar(-s); m.add(b); m.rotation.set(o.id, o.id * 2, 0);
        own(m, new THREE.SphereGeometry(o.r * 1.25, 20, 12), rimMat(0xff4020, 0.9, 3));
      } else if (o.kind === 'bar') {
        m = new THREE.Group(); const len = o.vert ? G.sy * 2 + 16 : G.sx * 2 + 20;
        for (const [r, k] of [[o.r * 0.45, 1], [o.r * 1.4, 0.25]]) { const b = new THREE.Mesh(this.barGeo, k < 1 ? (this.barHalo ||= this.halo()) : this.barMat); b.scale.set(r, len, r); m.add(b); }
        if (!o.vert) m.rotation.z = Math.PI / 2;
      } else {
        m = own(root, new THREE.PlaneGeometry(G.sx * 2 + 30, G.sy * 2 + 24), glowMat(`void main(){ vec2 p=vP.xy*.16; vec2 h=vec2(p.x+p.y*.577,p.y*1.155); vec2 g=abs(fract(h)-.5);
          float l=smoothstep(.43,.5,max(g.x,max(g.y,abs(fract(h.x-h.y)-.5)))); vec2 e=abs(vUv-.5)*2.; float edge=1.-smoothstep(.45,1.,length(e*vec2(.85,.95)));
          float n=nz(vUv*3.+uTime*.05); gl_FragColor=vec4(uC*(l*.9+.08+n*.25)*edge*uA,1.); }`, cu(SLICE[o.slice])));
      }
      m.position.set(o.x, o.y, o.z); if (!m.parent) root.add(m); return m;
    });
    // a faint thread joining the gates
    this.thread = new Lines(400); root.add(this.thread.mesh);
    if (F.fleet && v.sc.K[F.fleet.m]) {
      const r = rng(4), n = Math.round(F.fleet.n * Math.max(0.4, v.R.q.density));
      this.fleet = Array.from({ length: n }, (_, i) => { const o = instance(v.sc.K[F.fleet.m], { shadow: false }); o.scale.setScalar(F.fleet.s * r.range(0.7, 1.3)); root.add(o); const a = r() * TAU, d = r.range(35, 160) * (F.fleet.m === 'capsule' ? 0.5 : 1); return { o, x: Math.cos(a) * d * 1.4, y: Math.sin(a) * d * 0.7, d: r.range(20, 400), v: r.range(-4, 6), i }; });
    }
    this.hue = 0;
  }
  halo() { const m = this.barMat.clone(); m.uniforms = { ...this.barMat.uniforms, uA: { value: 0.3 } }; const k = new THREE.Object3D(); k.material = m; k.userData.ownMat = true; this.root.add(k); return m; }
  update(g, dt) {
    const G = this.G, v = this.v, t = v.time, next = G.next, p = g.p;
    G.gates.forEach((q, i) => {
      const o = this.gates[i], d = q.d - G.d; o.visible = !q.st && d < 600 && !v.noMarks; if (!o.visible) return;
      const off = q.slice >= 0 && q.slice !== G.slice;
      o.userData.mat.uniforms.uA.value = (q === next ? 1.2 : 0.45) * clamp((d - 4) / 40, 0, 1) * (off ? 0.45 + 0.2 * Math.sin(t * 10) : 1);
      o.scale.setScalar(q === next ? 1 + Math.sin(t * 5) * 0.03 : 1); o.rotation.z = t * 0.3 + i;
    });
    G.obs.forEach((o, i) => {
      const m = this.obs[i], d = o.d - G.d; m.visible = d > -20 && d < 500; if (!m.visible) return;
      if (o.kind === 'rock') m.rotation.y += dt * 0.3;
      if (o.kind === 'wall') m.material.uniforms.uA.value = (o.slice === G.slice ? 1 : 0.08) * clamp(d / 25, 0, 1) * clamp((350 - d) / 200, 0, 1);
    });
    this.thread.clear();
    if (next && !v.noMarks) {
      let a = { x: p.x, y: p.y, z: p.z - 4 };
      for (let i = next.i; i < Math.min(G.gates.length, next.i + 4); i++) { const b = G.gates[i]; this.thread.seg(a.x, a.y, a.z, b.x, b.y, b.z, this.c, 0.12, i === next.i ? 0.35 : 0.5); a = b; }
    }
    this.thread.done();
    if (this.fleet) for (const f of this.fleet) {
      f.d += f.v * dt; if (f.d < -40) f.d += 450; if (f.d > 450) f.d -= 450;
      const c = course(G.name, G.d + f.d), c2 = course(G.name, G.d + f.d + 10); f.o.position.set(c.x + f.x, c.y + f.y, c.z);
      if (this.F.fleet.m === 'capsule') f.o.rotation.set(Math.PI - 1.0, 0, 0); else f.o.rotation.set(Math.atan2(c2.y - c.y, 10), Math.PI, 0, 'YXZ');
    }
    if (dt > 0) {
      if (Math.random() < 0.6) v.fx.emit(p.x + (Math.random() - 0.5) * 60, p.y + (Math.random() - 0.5) * 34, p.z - 90, { color: this.c, i: 1, s0: 0.12, s1: 0.12, life: Math.min(2, 80 / G.speed), a: 0.5 });
      if (G.pushing > 0 || G.pushWarn) for (let i = 0; i < 2; i++) v.fx.emit(p.x - G.pushDir * 30, p.y + (Math.random() - 0.5) * 20, p.z - 10 - Math.random() * 50, { color: this.c, i: 2, s0: 0.5, s1: 0.1, vx: G.pushDir * 60, life: 1, a: G.pushWarn ? 0.4 : 1 });
    }
    if (v.sc.hooks.carpet) v.sc.hooks.carpet.material.uniforms.uK.value = 1;
    if (v.sc.hooks.waves) v.sc.hooks.waves.material.uniforms.uK.value = G.progress;
    if (this.F.shiftSky) { // each stretch is another universe
      const k = Math.floor(G.progress * 8); this.hue = damp(this.hue, k, 2, dt);
      const tint = new THREE.Color().setHSL((this.hue * 0.17 + 0.6) % 1, 0.3, 0.75).multiplyScalar(1.35);
      v.R.post.grade.uGain.value.set(tint.r, tint.g, tint.b);
      if (v.sc.hooks.tube) v.sc.hooks.tube.material.uniforms.uC.value.setHSL((this.hue * 0.17 + 0.7) % 1, 0.8, 0.55);
    }
  }
  event(e) {
    const fx = this.v.fx, c = this.c;
    if (e.type === 'gate') { const q = V3(e.q.x, e.q.y, e.q.z), k = e.q.slice >= 0 ? SLICE[e.q.slice] : c; fx.wave(q, k, e.q.r * 1.3, 0.35, 0.8); fx.burst(q, { color: k, n: e.perfect ? 36 : 20, speed: e.q.r * 2.2, size: 0.3, grav: 0, life: 0.7 }); }
    if (e.type === 'hurt' && e.o) fx.burst(V3(this.v.g.p.x, this.v.g.p.y, this.v.g.p.z - 2), { color: 0xff5030, n: 30, speed: 14, size: 0.3, grav: 0, life: 0.6 });
  }
  dispose() { this.v.R.post.grade.uGain.value.copy(this.v.sc.base.gain); dispose(this.root); }
}

// ------------------------------------------------------------------ boards
// A board stands in front of the camera. Its local x runs right, y up, and it spans about -1..1.
class Board {
  constructor(v, g, G) {
    this.v = v; this.G = G; this.c = col(G.cfg.color || '#ffc860'); this.c2 = this.c.clone().lerp(WHITE, 0.6);
    const L = g.L, p = g.p;
    let b = L.board;
    if (!b) { const d = L.indoor ? 1.5 : 6, s = L.indoor ? 1.2 : 2.6; b = { x: p.x + Math.sin(p.yaw) * d, y: p.y + (L.indoor ? 1.8 : 3), z: p.z + Math.cos(p.yaw) * d, s, ry: p.yaw + Math.PI }; }
    this.b = b; this.s = b.s;
    this.root = new THREE.Group(); this.root.position.set(b.x, b.y, b.z); this.root.rotation.y = b.ry || 0; this.root.scale.setScalar(b.s); v.root.add(this.root);
    if (b.solo) v.sc.home.visible = false;
    this.L = new Lines(5000); this.L.mesh.material.depthTest = false; this.root.add(this.L.mesh);
    // a dark backing keeps the figure legible against bright places
    if (!b.solo) { this.back = own(this.root, new THREE.PlaneGeometry(4.6, 4.2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: `varying vec2 vUv; void main(){ float r=length(vUv-.5)*2.; gl_FragColor=vec4(0.,0.,.02,${(b.dim || 0.8).toFixed(2)}*(1.-smoothstep(.5,1.,r))); }` }), 0, 0, -1.2); this.back.renderOrder = 8; this.back.material.depthTest = false; }
    this.span = [1.3, 1.15];
  }
  world(x, y, z = 0) { return this.root.localToWorld(V3(x, y, z)); }
  camera(aspect, fov) {
    const t = Math.tan(fov * Math.PI / 360), d = Math.max(this.span[1] / t, this.span[0] / (t * aspect)) * this.s;
    const c = this.root.position, a = this.root.rotation.y;
    return { pos: V3(c.x + Math.sin(a) * d, c.y, c.z + Math.cos(a) * d), look: c.clone() };
  }
  // Screen point to board coordinates.
  toLocal(sx, sy) {
    const cam = this.v.R.cam, o = cam.position.clone(), d = V3(sx / this.v.w * 2 - 1, -(sy / this.v.h) * 2 + 1, 0.5).unproject(cam).sub(o).normalize();
    const n = V3(Math.sin(this.root.rotation.y), 0, Math.cos(this.root.rotation.y)), k = this.root.position.clone().sub(o).dot(n) / d.dot(n);
    return this.root.worldToLocal(o.addScaledVector(d, k));
  }
  burst(x, y, c = this.c, n = 24) { const w = this.world(x, y); this.v.fx.burst(w, { color: c, n, speed: this.s * 0.8, size: this.s * 0.02, grav: 0, life: 0.8 }); this.v.fx.wave(w, c, this.s * (n > 10 ? 0.4 : 0.15), 0.5, 0.8); }
  event(e) { if (e.type === 'locked') { this.burst(0, 0, this.c, 40); this.pop = 0.6; } }
  dispose() { if (this.b.solo) this.v.sc.home.visible = true; dispose(this.root); }
}

// Each tuning puzzle draws its own figure. err is how far off the dials are; k is 0..1 solved.
const rot = (x, y, z, a, b) => { const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b); const X = x * ca + z * sa, Z = -x * sa + z * ca; return [X, y * cb - Z * sb, y * sb + Z * cb]; };
const FIG = {
  torus(B, L, ex, ey, t) {
    // a Clifford torus turned through the fourth dimension and projected down
    const w = ex * 1.2, R = 0.62, f = (u, v) => { let a = Math.cos(u), b = Math.sin(u), c = Math.cos(v), d = Math.sin(v); const cw = Math.cos(w), sw = Math.sin(w); [b, d] = [b * cw - d * sw, b * sw + d * cw]; const k = 1.6 / (2.4 - d); return rot(a * k * R, c * k * R, b * k * R, ey * 1.5 + t * 0.2, 0.5); };
    for (let i = 0; i < 14; i++) { L.path(36, s => f(s * TAU, i / 14 * TAU), B.c, 0.008, 1.3); L.path(36, s => f(i / 14 * TAU, s * TAU), B.c2, 0.006, 0.9); }
  },
  sphere(B, L, ex, ey, t) {
    const P = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
    const f = p => { const l = Math.hypot(...p), q = p.map(c => c / l * 0.75); q[0] *= 1 + ex * 0.5; q[1] *= 1 + ey * 0.5; q[0] += q[1] * ex * 0.4; return rot(...q, t * 0.3, 0.4); };
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) { if (i >> 1 === j >> 1) continue; L.path(16, s => f(P[i].map((c, k) => lerp(c, P[j][k], s))), B.c, 0.014, 1.8); }
    for (let i = 1; i < 6; i++) { const y = -1 + i / 3, r = Math.sqrt(1 - y * y); L.path(40, s => f([Math.cos(s * TAU) * r, y, Math.sin(s * TAU) * r]), B.c2, 0.004, 0.5); }
  },
  terago(B, L, ex, ey, t) {
    const k = B.G.k, f = (s, a, b) => { const fr = 3 + k + a * 3, dec = 1.5 + b * 1.5; return [s * 2 - 1, Math.sin(s * s * fr * 6 + s * fr * 3) * 0.6 * Math.exp(-s * dec * 0.6) * (0.3 + s), 0]; };
    L.path(200, s => f(s, 0, 0), WHITE, 0.012, 0.8); L.path(200, s => f(s, ex, ey), B.c, 0.01, 2);
    L.seg(-1, -0.7, 0, 1, -0.7, 0, B.c2, 0.004, 0.5);
  },
  sky(B, L, ex, ey, t) {
    const r = rng(B.G.k + 3), w = B.G.whole, n = 160, sp = 1 + Math.hypot(ex, ey) * 1.5;
    for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * TAU + t * 0.2, s = Math.sqrt(1 - u * u), d = 0.7 * (1 + (r() - 0.3) * (sp - 1) * 1.5); const p = rot(Math.cos(a) * s * d + ex * 0.3 * r(), u * d + ey * 0.3 * r(), Math.sin(a) * s * d, 0, 0.3); L.seg(p[0], p[1], p[2], p[0] * 1.04 + 0.005, p[1] * 1.04, p[2], B.c2, 0.012, 2); }
    L.circle(0, 0, 0, 0.72, B.c, 0.006, 0.4 + w);
  },
  fiber(B, L, ex, ey, t) {
    const f = (s, i, a, b) => { const y = s * 1.8 - 0.9, r = 0.18 + y * y * 0.6, an = i / 8 * TAU + y * (1.5 + b * 2); return rot(Math.cos(an) * r + a * 0.3 * Math.sin(y * 3 + i), y, Math.sin(an) * r, t * 0.3, 0.25); };
    for (let i = 0; i < 8; i++) { L.path(40, s => f(s, i, 0, 0), WHITE, 0.005, 0.35); L.path(40, s => f(s, i, ex, ey), i % 2 ? B.c : B.c2, 0.01, 1.6); }
    for (let j = 0; j <= 8; j++) L.path(32, s => f(j / 8, s * 8, 0, 0), B.c, 0.004, 0.4);
  },
  spectrum(B, L, ex, ey) {
    const r = rng(B.G.k + 11), lines = Array.from({ length: 7 }, () => r.range(-0.7, 0.7));
    for (let i = 0; i < 60; i++) { const x = i / 59 * 2 - 1, c = new THREE.Color().setHSL(0.75 - i / 59 * 0.75, 1, 0.5); L.seg(x, 0.05, 0, x, 0.45, 0, c, 0.02, 0.5); L.seg(x, -0.45, 0, x, -0.05, 0, c, 0.02, 0.5); }
    for (const l of lines) { L.seg(l, 0.02, 0, l, 0.6, 0, WHITE, 0.01, 2); const x = l * (1 + ey * 0.5) + ex * 0.5; L.seg(x, -0.6, 0, x, -0.02, 0, B.c, 0.012, 2.5); }
  },
  phase(B, L, ex, ey, t) {
    for (const h of [1, -1]) {
      const a = h > 0 ? ex * 3 : 0, b = h > 0 ? ey * 2 : 0, c = h > 0 ? B.c : WHITE;
      for (let i = 0; i < 8; i++) L.path(16, s => { const an = i / 8 * TAU, ph = s * 1.5; return rot(Math.cos(an) * Math.sin(ph) * 0.6, h * (Math.cos(ph) * 0.6 + 0.04), Math.sin(an) * Math.sin(ph) * 0.6, a + t * 0.3, 0.35 + b * 0.3); }, c, 0.01, 1.6);
      for (let j = 1; j < 4; j++) L.path(40, s => rot(Math.cos(s * TAU) * Math.sin(j * 0.5) * 0.6, h * (Math.cos(j * 0.5) * 0.6 + 0.04), Math.sin(s * TAU) * Math.sin(j * 0.5) * 0.6, a + t * 0.3, 0.35 + b * 0.3), c, 0.006, 1);
      const m = rot(0.75 * Math.cos(b * 3), h * 0.1, 0.75 * Math.sin(b * 3), a + t * 0.3, 0.35); L.seg(0, h * 0.1, 0, ...m, c, 0.02, 2.5);
    }
  },
  starmap(B, L, ex, ey, t) {
    const r = rng(B.G.k + 5);
    for (let i = 0; i < 260; i++) { const d = r() ** 0.7 * 0.9, a = (i % 2) * Math.PI + d * 5 + r.range(-0.4, 0.4); const p = [Math.cos(a) * d, Math.sin(a) * d]; L.seg(p[0], p[1], 0, p[0] + 0.01, p[1], 0, WHITE, 0.008, 1);
      const b = a + ex * 2 * (1.2 - d), e = d * (1 + ey * 0.4); if (i % 3 === 0) L.seg(Math.cos(b) * e, Math.sin(b) * e, 0, Math.cos(b) * e + 0.015, Math.sin(b) * e, 0, B.c, 0.014, 1 + (Math.sin(t * 6 + i) > 0.5 ? 2 : 0)); }
    for (let i = 0; i < 5; i++) { const d = 0.3 + i * 0.13, a = i * 1.9; L.circle(Math.cos(a) * d, Math.sin(a) * d, 0, 0.06, WHITE, 0.006, 1.5, 20); const b = a + ex * 2 * (1.2 - d), e = d * (1 + ey * 0.4); L.circle(Math.cos(b) * e, Math.sin(b) * e, 0, 0.045, B.c, 0.01, 2.5, 20); }
  },
  fold(B, L, ex, ey, t) {
    const k = 2 + B.G.k, f = (s, a, b) => { const u = s * TAU, r = 0.55 + 0.22 * Math.cos(u * k + a * 3); return rot(Math.cos(u * 2) * r, Math.sin(u * 2) * r, 0.3 * Math.sin(u * k) * (1 + b * 2) + a * 0.2 * Math.sin(u * 5), t * 0.3 + b, 0.5); };
    L.path(240, s => f(s, 0, 0), WHITE, 0.006, 0.5);
    for (let i = 0; i < 4; i++) L.path(240, s => { const p = f(s, ex, ey); p[2] += i * 0.02; return p; }, i % 2 ? B.c : B.c2, 0.012, 1.4);
  },
  sweep(B, L, ex, ey, t) {
    const r = rng(B.G.k + B.G.w * 10), G = B.G;
    for (let i = 0; i < 200; i++) { const x = r.range(-1.2, 1.2), y = r.range(-1, 1), d = Math.hypot(x - G.x, y - G.y), vis = Math.max(G.whole * 0.5 + 0.06, 1 - d * 1.6); if (vis > 0) L.seg(x, y, 0, x + 0.012, y, 0, i % 3 ? B.c : B.c2, 0.014, vis * 3); }
    for (let i = 1; i < 4; i++) L.circle(G.x, G.y, 0, i * 0.18, B.c, 0.005, 0.8 / i, 48);
    for (let i = -4; i <= 4; i++) { L.seg(i / 4, -1, 0, i / 4, 1, 0, B.c2, 0.003, 0.15); L.seg(-1, i / 4, 0, 1, i / 4, 0, B.c2, 0.003, 0.15); }
    if (G.w === G.tw) { const vis = clamp(1 - Math.hypot(ex, ey) * 1.5, 0.08, 1); L.circle(G.tx, G.ty, 0, 0.08 + 0.02 * Math.sin(t * 5), WHITE, 0.012, vis * 3, 32); }
  },
  spin(B, L, ex, ey, t) {
    for (let i = -3; i <= 3; i++) { const y = i * 0.25; L.path(40, s => rot(Math.cos(s * TAU) * 0.8, y, Math.sin(s * TAU) * 0.8, 0, 0.35), B.c, 0.004, i ? 0.35 : 1); }
    const f = (a, b) => rot(Math.cos(a) * Math.cos(b) * 0.7, Math.sin(b) * 0.7, Math.sin(a) * Math.cos(b) * 0.7, 0, 0.35), a0 = t * 0.8;
    L.seg(...f(a0 + Math.PI, 0), ...f(a0, 0), WHITE, 0.01, 1); L.seg(...f(a0 + ex * 3 + Math.PI, -ey * 1.5), ...f(a0 + ex * 3, ey * 1.5), B.c, 0.02, 2.5);
    L.path(48, s => f(s * TAU, 0), WHITE, 0.004, 0.4);
  },
  sculpture(B, L, ex, ey, t) {
    // the moments of a civilisation gathering into one figure with an arm raised
    const S = [[0, -0.2, 0, 0.75], [0, 0.75, 0, 0.95], [0, -0.2, -0.3, -0.9], [0, -0.2, 0.3, -0.9], [0, -0.2, -0.12, -0.95], [0, -0.2, 0.12, -0.95], [0, 0.6, -0.45, 0.3], [0, 0.5, -0.4, 0.05], [0, 0.5, 0.45, 0.2], [0, 0.6, 0.35, 1.15]];
    const r = rng(7), w = B.G.whole, off = Math.hypot(ex, ey);
    S.forEach(([x0, y0, x1, y1], i) => { for (let j = 0; j < 14; j++) { const u = j / 14, jx = r.range(-1, 1), jy = r.range(-1, 1), jz = r.range(-1, 1), loose = (1 - w) * 0.5 + off * 0.5 + (i % 4 > B.G.k ? 0.6 : 0);
      const p = rot(lerp(x0, x1, u) * 0.8 + jx * loose, lerp(y0, y1, u) * 0.8 - 0.1 + jy * loose, jz * loose + (i % 2 ? 0.05 : -0.05), Math.sin(t * 0.4) * 0.6, 0); L.seg(p[0], p[1] - 0.03, p[2], p[0], p[1] + 0.03, p[2], j % 2 ? B.c : B.c2, 0.014, 2); } });
  },
};

class TuneView extends Board {
  constructor(v, g, G) {
    super(v, g, G); this.fig = FIG[G.id] || FIG.torus; this.ex = 0; this.ey = 0;
    this.cur = flare(this.root, this.c, 0.16, 1.5); this.goal = flare(this.root, 0xffffff, 0.2, 0);
    this.dial = new Lines(600); this.dial.mesh.material.depthTest = false; this.root.add(this.dial.mesh);
  }
  update(g, dt) {
    const G = this.G, t = this.v.time, same = G.w === G.tw;
    const tx = G.solved || G.over ? 0 : G.x - G.tx + (same ? 0 : 0.6), ty = G.solved || G.over ? 0 : G.y - G.ty + (same ? 0 : -0.5);
    this.ex = damp(this.ex, tx, 10, dt || 1); this.ey = damp(this.ey, ty, 10, dt || 1);
    this.L.clear(); this.fig(this, this.L, this.ex, this.ey, t); this.L.done();
    this.pop = Math.max(0, (this.pop || 0) - dt * 1.5);
    this.L.mesh.material.uniforms.uA.value = 0.6 + G.res * 0.7 + this.pop;
    const D = this.dial.clear();
    const live = !G.over && !this.v.noMarks, c = G.axes > 2 ? col(SLICE[G.w]) : this.c;
    if (live) {
      const e = 1.05; for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { D.seg(sx * e, sy * e, 0, sx * (e - 0.15), sy * e, 0, c, 0.008, 1); D.seg(sx * e, sy * e, 0, sx * e, sy * (e - 0.15), 0, c, 0.008, 1); }
      D.circle(G.x, G.y, 0.1, 0.05 + (1 - G.res) * 0.12, G.inside ? WHITE : c, 0.01, 2, 40);
      if (G.lock > 0) D.path(40, s => [G.x + Math.sin(s * G.lock * TAU) * 0.11, G.y + Math.cos(s * G.lock * TAU) * 0.11, 0.1], WHITE, 0.018, 3);
      if (G.reveal && !G.solved) D.circle(G.tx, G.ty, 0.1, G.radius, same ? WHITE : col(SLICE[G.tw]), 0.008, 1 + Math.sin(t * 6) * 0.5, 40);
    }
    D.done();
    this.cur.visible = live; this.cur.position.set(G.x, G.y, 0.1); this.cur.material.uniforms.uC.value.copy(c);
    this.goal.position.set(G.tx, G.ty, 0.1); this.goal.material.uniforms.uA.value = live && G.reveal && !G.solved ? 1.2 : 0;
  }
  point(sx, sy) { const p = this.toLocal(sx, sy); return { px: clamp(p.x, -1, 1), py: clamp(p.y, -1, 1) }; }
}

class OrbitView extends Board {
  constructor(v, g, G) {
    super(v, g, G); this.tilt = new THREE.Group(); this.tilt.rotation.x = -0.75; this.tilt.scale.setScalar(0.62); this.root.add(this.tilt); this.tilt.add(this.L.mesh);
    this.span = [1.3, 1.05];
    const five = G.power === 4;
    // the well of gravity beneath the plane
    const W = new Lines(4000), depth = r => -Math.min(1.6, five ? 0.05 / Math.max(r, 0.2) ** 3 : 0.35 / Math.max(r, 0.2));
    for (let i = -10; i <= 10; i++) for (const sw of [0, 1]) W.path(40, s => { const a = i / 10 * 2.4, b = (s * 2 - 1) * 2.4, x = sw ? a : b, y = sw ? b : a; return [x, y, depth(Math.hypot(x, y)) - 0.05]; }, this.c, 0.008, 0.4);
    this.tilt.add(W.done());
    this.core = new THREE.Group(); this.tilt.add(this.core);
    if (this.back) W.mesh.material.uniforms.uA.value = 1.8;
    if (G.mode === 'decay') { this.pair = [makeStar(this.core, 0.09, 0x90b8ff, 0.6), makeStar(this.core, 0.09, 0xb0c8ff, 0.6)]; }
    else if (five && G.mode === 'hold') { const e = { tex: 'world', r: 0.3, c1: 0xff5a10, c2: 0x301010, c3: 0x6a3020, sea: 0.5, lava: 1, atmo: 0xff6020 }; loadPlanetTex(e).then(m => { if (!this.gone) makePlanet(this.core, e, m, v.R.sunDir); }); }
    else makeStar(this.core, 0.16, five ? 0xff6040 : 0xffd080, 0.7);
    this.body = makeLight(this.c, 0.12, 1, false); this.tilt.add(this.body);
    this.band = own(this.tilt, new THREE.RingGeometry(0.3, 2.6, 96, 1), glowMat(`uniform vec2 uB; void main(){ float r=length(vP.xy); float d=abs(r-uB.x); float in_=1.-smoothstep(uB.y-.02,uB.y,d); float e=exp(-abs(d-uB.y)*60.);
      gl_FragColor=vec4(uC*(in_*.2+e*1.2)*uA,1.); }`, { ...cu(this.c), uB: { value: new THREE.Vector2(1, 0.2) } }));
    this.band.visible = G.grip !== undefined;
    if (this.back) { this.back.position.z = -1.8; this.back.scale.setScalar(1.3); }
    this.root.traverse(o => { if (o.material) { o.material.depthTest = false; if (o !== this.back) { o.renderOrder = Math.max(o.renderOrder, 10); o.material.transparent = true; } } });
  }
  at(x, y) { return this.tilt.localToWorld(V3(x, y, 0)); }
  update(g, dt) {
    const G = this.G, t = this.v.time, L = this.L.clear(), b = G.b;
    this.body.position.set(b.x, b.y, 0); this.body.userData.spin.rotation.y = t * 3;
    if (this.pair) { const a = t * (2 + G.progress * 8), r = 0.22 * (1 - G.progress * 0.7); this.pair.forEach((s, i) => s.position.set(Math.cos(a + i * Math.PI) * r, Math.sin(a + i * Math.PI) * r, 0)); }
    for (let i = 2; i < G.trail.length; i += 2) L.seg(G.trail[i - 2], G.trail[i - 1], 0, G.trail[i], G.trail[i + 1], 0, this.c, 0.02, i / G.trail.length * 2);
    L.circle(0, 0, 0, ORBIT.edge, this.c, 0.01, 0.3, 80);
    if (G.grip !== undefined) {
      this.band.material.uniforms.uB.value.set(G.R, G.half); this.band.material.uniforms.uC.value.copy(G.inside ? this.c : RED);
      const r = Math.hypot(b.x, b.y), ux = b.x / r, uy = b.y / r;
      if (Math.abs(G.thrust) > 0.1 && dt > 0) { const w = this.at(b.x, b.y), o = this.at(b.x - ux * G.thrust, b.y - uy * G.thrust).sub(w).multiplyScalar(2); this.v.fx.emit(w.x, w.y, w.z, { color: 0xffc080, i: 3, s0: this.s * 0.03, s1: 0, vx: o.x, vy: o.y, vz: o.z, life: 0.3 }); }
      if (G.warning) { const k = G.dir * 0.4; L.seg(b.x, b.y, 0, b.x + ux * k, b.y + uy * k, 0, RED, 0.04, 2 + Math.sin(t * 20)); }
    } else {
      if (!G.flying && G.wait <= 0) { const P = G.preview(80); for (let i = 2; i < P.length; i += 4) if (i + 3 < P.length) L.seg(P[i], P[i + 1], 0, P[i + 2], P[i + 3], 0, WHITE, 0.025, 1.8); const lb = G.launchBody(); L.seg(lb.x, lb.y, 0, lb.x + lb.vx * 0.5, lb.y + lb.vy * 0.5, 0, this.c2, 0.04, 3); }
      if (G.mark) L.circle(G.mark.x, G.mark.y, 0, G.mark.r, G.reached ? this.c : WHITE, 0.02, 1.5 + Math.sin(t * 5) * 0.5, 40);
    }
    L.done();
  }
  event(e) {
    const fx = this.v.fx, b = this.G.b;
    if (e.type === 'crash') fx.burst(this.at(e.x, e.y), { color: 0xff6040, n: 30, speed: this.s * 0.6, size: this.s * 0.02, grav: 0 });
    if (e.type === 'locked' || e.type === 'pick') { fx.burst(this.at(b.x, b.y), { color: this.c, n: 30, speed: this.s * 0.6, size: this.s * 0.02, grav: 0 }); fx.wave(this.at(0, 0), this.c, this.s, 0.6, 1); }
  }
  dispose() { this.gone = true; super.dispose(); }
}

class BridgeView extends Board {
  constructor(v, g, G) {
    super(v, g, G); this.span = [1.75, 1.15]; this.nodes = []; this.W = null;
    this.tok = makeLight(0xffffff, 0.09, 1, false); this.root.add(this.tok);
    this.geo = new THREE.IcosahedronGeometry(0.06, 2); const k = new THREE.Object3D(); k.geometry = this.geo; k.userData.own = true; this.root.add(k);
    this.portrait = v.w < v.h; if (this.portrait) this.span = [1.15, 1.75];
  }
  // On a tall screen the web runs upward.
  P(n) { return this.portrait ? [n.y * 1.2, n.x * 1.5] : [n.x * 1.5, n.y * 1.2]; }
  build() {
    for (const n of this.nodes) dispose(n.m); this.W = this.G.W;
    this.nodes = this.W.nodes.map(n => { const m = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({ color: 0xffffff })); m.userData.ownMat = true; const [x, y] = this.P(n); m.position.set(x, y, 0); this.root.add(m); return { n, m, x, y }; });
  }
  update(g, dt) {
    const G = this.G, t = this.v.time; if (G.W !== this.W) this.build();
    const L = this.L.clear(), N = this.nodes, here = N[G.at], fade = G.cfg.fade ? 0.35 + G.fade * 0.65 : 1;
    const side = n => (n.w < 0 ? this.c : col(SLICE[n.w]));
    for (const a of N) for (const j of a.n.e) if (j > a.n.i) { const b = N[j], near = a === here || b === here; L.seg(a.x, a.y, 0, b.x, b.y, 0, near ? this.c2 : this.c, near ? 0.012 : 0.007, (near ? 1.3 : 0.35) * fade); }
    for (let i = 1; i < G.path.length; i++) { const a = N[G.path[i - 1]], b = N[G.path[i]]; L.seg(a.x, a.y, 0.01, b.x, b.y, 0.01, WHITE, 0.02, 1.8); }
    for (const a of N) {
      const i = a.n.i, can = G.can(i), other = a.n.w >= 0 && a.n.w !== G.w, mark = G.left.includes(i), c = side(a.n);
      a.m.material.color.copy(c).multiplyScalar((can ? 2.5 : other ? 0.3 : 0.9) * fade); a.m.scale.setScalar(can ? 1.3 : 1);
      if (mark) { L.path(4, s => [a.x + Math.cos(s * TAU + t) * 0.14, a.y + Math.sin(s * TAU + t) * 0.14, 0], col(0xffd060), 0.016, 2.5); }
      else if (G.W.marks.includes(i)) L.circle(a.x, a.y, 0, 0.1, col(0xffd060), 0.008, 0.8, 24);
      if (i === G.W.goal) { L.circle(a.x, a.y, 0, 0.16, WHITE, 0.014, G.left.length ? 0.8 : 3, 40); L.circle(a.x, a.y, 0, 0.21 + Math.sin(t * 4) * 0.02, this.c, 0.01, G.left.length ? 0.5 : 2.5, 40); }
      if (i === G.cur && !G.solved && !this.v.touching) L.circle(a.x, a.y, 0, 0.12, WHITE, 0.01, 1.5 + Math.sin(t * 8) * 0.5, 32);
      if (i === G.hint) L.circle(a.x, a.y, 0, 0.18 + (t % 1) * 0.1, col(0x80ffc0), 0.014, 2.5 * (1 - t % 1), 32);
    }
    L.done();
    const f = N[G.from] || here, k = smooth(1 - G.hop); this.tok.position.set(lerp(f.x, here.x, k), lerp(f.y, here.y, k), 0.05 + Math.sin(k * Math.PI) * 0.2); this.tok.userData.spin.rotation.y = t * 3;
  }
  pick(sx, sy) {
    let best = -1, bd = 48;
    for (const a of this.nodes) { const w = this.world(a.x, a.y), p = this.v.project(w.x, w.y, w.z), d = Math.hypot(p.x - sx, p.y - sy); if (d < bd) { bd = d; best = a.n.i; } }
    return best;
  }
  event(e) { if (e.node !== undefined && this.nodes[e.node]) { const a = this.nodes[e.node]; this.burst(a.x, a.y, e.type === 'pick' ? 0xffd060 : this.c, e.type === 'pick' ? 24 : 8); } else super.event(e); }
}

// One Wang tile: four triangles meeting in the middle.
function tileGeo(t, s) {
  const h = s / 2, C = [[-h, h], [h, h], [h, -h], [-h, -h]], P = [], Cc = [];
  for (let i = 0; i < 4; i++) {
    const a = C[i], b = C[(i + 1) % 4], c = col(TILE_COLORS[t[i]]), k = 0.9, mx = (a[0] + b[0]) / 3, my = (a[1] + b[1]) / 3, q = (x, y) => [mx + (x - mx) * k, my + (y - my) * k, 0];
    P.push(...q(0, 0), ...q(...b), ...q(...a)); Cc.push(c.r * 0.35, c.g * 0.35, c.b * 0.35, c.r, c.g, c.b, c.r, c.g, c.b);
    // pips tell the colours apart without relying on hue
    for (let j = 0; j <= t[i]; j++) { const along = (j - t[i] / 2) * 0.1 * s, dx = (b[0] - a[0]) / s, dy = (b[1] - a[1]) / s, cx = mx * 1.1 + dx * along, cy = my * 1.1 + dy * along, r = 0.035 * s; P.push(cx - r, cy - r, 0.01, cx + r, cy - r, 0.01, cx, cy + r, 0.01); for (let m = 0; m < 3; m++) Cc.push(0.02, 0.02, 0.03); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(Cc, 3)); return g;
}
class TilesView extends Board {
  constructor(v, g, G) { super(v, g, G); this.span = [1.25, 1.25]; this.mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); this.mat.color.setScalar(1.5); this.grid = new THREE.Group(); this.root.add(this.grid); const k = new THREE.Object3D(); k.material = this.mat; k.userData.ownMat = true; this.root.add(k); }
  cell(c) { const s = 2 / this.G.n; return [(c.x + 0.5) * s - 1, 1 - (c.y + 0.5) * s, s]; }
  add(i) { const c = this.G.cells[i], [x, y, s] = this.cell(c), m = new THREE.Mesh(tileGeo(c.t, s), this.mat); m.userData.own = true; m.position.set(x, y, 0); this.grid.add(m); this.tiles[i] = m; return m; }
  update(g, dt) {
    const G = this.G, t = this.v.time;
    if (G.cells !== this.cells) { for (const m of [...this.grid.children]) dispose(m); this.cells = G.cells; this.tiles = []; G.cells.forEach((c, i) => c.on && this.add(i)); }
    G.cells.forEach((c, i) => { if (c.on && !this.tiles[i]) this.add(i); if (c.fresh !== undefined && this.tiles[i]) { const u = clamp((G.t - c.fresh) / 0.3, 0, 1); this.tiles[i].scale.setScalar(1 + (1 - u) * 0.4); this.tiles[i].position.z = (1 - u) * 0.3; } });
    const L = this.L.clear();
    G.cells.forEach((c, i) => {
      if (c.on) return; const [x, y, s] = this.cell(c), h = s * 0.46, cur = i === G.cur, C = [[x - h, y + h], [x + h, y + h], [x + h, y - h], [x - h, y - h]];
      for (let k = 0; k < 4; k++) { const a = C[k], b = C[(k + 1) % 4], need = cur ? G.needs[k] : -1; L.seg(...a, 0, ...b, 0, need >= 0 ? col(TILE_COLORS[need]) : WHITE, cur ? 0.02 : 0.006, cur ? (need >= 0 ? 2.5 : 1) + Math.sin(t * 6) * 0.5 : 0.4); }
    });
    L.done();
  }
  event(e) { if (e.type === 'right') { const [x, y] = this.cell(this.G.cells[e.cell]); this.burst(x, y, this.c, 14); } else super.event(e); }
}

// ------------------------------------------------------------------ the Long Pursuit
const UNIVERSES = [
  { env: space({ neb1: [0.15, 0.25, 0.7], neb2: [0.5, 0.2, 0.5], stars: 2, band: 2, seed: 0.1 }), m: ['asteroid2', 'debris', 'starship'], c: 0x8090ff },
  { env: dream({ neb1: [0.05, 0.4, 0.35], neb2: [0.4, 0.1, 0.35], hor: [0.01, 0.04, 0.05], zen: [0.02, 0.02, 0.06] }), m: ['coral', 'coral2', 'jelly'], c: 0x40e0c0 },
  { env: dream({ neb1: [0.1, 0.2, 0.6], neb2: [0.1, 0.5, 0.4], hor: [0.01, 0.02, 0.08], zen: [0.02, 0.05, 0.12], stars: 0.5 }), m: ['chandelier', 'gems2', 'octa'], c: 0x6090ff },
  { env: space({ neb1: [0.7, 0.25, 0.05], neb2: [0.4, 0.1, 0.2], sun: 0xffc090, seed: 0.5 }), m: ['paser', 'knot', 'origami'], c: 0xffa050 },
  { env: dream({ neb1: [0.6, 0.12, 0.05], neb2: [0.3, 0.05, 0.3], hor: [0.08, 0.02, 0.01], zen: [0.03, 0.01, 0.04], sun: 0xff9060 }), m: ['crust', 'debris', 'octa'], c: 0xff6040 },
  { env: space({ neb1: [0.3, 0.3, 0.5], neb2: [0.5, 0.4, 0.3], stars: 3, band: 3, seed: 0.8 }), m: ['artifact2', 'artifact2', 'octa'], c: 0xffe0a0 },
];
class PursuitView {
  constructor(v, g, G) { this.v = v; this.G = G; this.root = new THREE.Group(); v.root.add(this.root); this.objs = new Map(); this.lv = 0; }
  obj(k, make) { let o = this.objs.get(k); if (!o) { o = make(); this.objs.set(k, o); this.root.add(o); } o.userData.live = true; return o; }
  dress(lv, seed) {
    this.lv = lv; if (this.set) dispose(this.set);
    const U = UNIVERSES[(lv - 1) % UNIVERSES.length], r = rng(seed + 1), set = this.set = new THREE.Group(); this.root.add(set);
    this.v.sc.setLook({ ...U.env, noShadow: true }).catch(() => {});
    this.v.sc.hooks.arena?.material.uniforms.uC.value.set(U.c);
    const n = Math.round(40 * Math.max(0.5, this.v.R.q.density));
    for (let i = 0; i < n; i++) {
      const md = this.v.sc.K[r.pick(U.m)]; if (!md) continue;
      const size = md.box.getSize(V3()), big = Math.max(size.x, size.y, size.z), below = i % 2 === 0, a = r() * TAU, d = below ? r.range(10, 90) : r.range(90, 200);
      const o = instance(md, { shadow: false }), want = below ? r.range(4, 12) : r.range(15, 50); o.scale.setScalar(want / big);
      o.position.set(Math.cos(a) * d, below ? -want - r.range(14, 34) : r.range(-30, 60), Math.sin(a) * d); o.rotation.set(r() * 3, r() * 6, 0); set.add(o);
    }
    this.v.dip = 0.8;
  }
  update(g, dt) {
    const G = this.G, v = this.v, t = v.time, R = G.R;
    if (G.key !== this.key) { this.key = G.key; this.dress(R.lv, R.seed); }
    for (const o of this.objs.values()) o.userData.live = false;
    for (const k of G.marks) {
      const o = this.obj('m' + k.id, () => { const m = makeLight(SLICE[k.slice], 1.3, k.id, true); const md = v.sc.K.marker; if (md) { const s = instance(md, { shadow: false }); s.scale.setScalar(1.1); m.userData.spin.add(s); } return m; });
      const on = k.slice === G.slice; o.position.set(k.x, 1 + Math.sin(t * 2 + k.id) * 0.3, k.z); o.scale.setScalar(smooth(k.t * 2) * (on ? 1 : 0.5)); o.userData.spin.rotation.y = t * 1.5 + k.id;
      v.fx.decal('pm' + k.id, k.x, -3, k.z, on ? 3 : 1.5, 0, SLICE[k.slice], 2);
    }
    if (R.ph === PH.gather || R.ph === PH.gate) for (const h of G.haz) {
      const o = this.obj('h' + h.id + G.key, () => makeShadow(T.runHazardM * 0.8, h.slice < 0 ? 0xff3050 : SLICE[h.slice], h.id * 1.7));
      const on = h.slice < 0 || h.slice === G.slice; o.position.set(h.x, 1, h.z); o.scale.setScalar(damp(o.scale.x, on ? 1 : 0.25, 8, dt || 1)); o.userData.spin.rotation.y = t * 0.8 + h.id;
      if (on) v.fx.decal('ph' + h.id, h.x, -3, h.z, T.runHazardM, 1, 0xff3050, 0);
    }
    if (R.ph === PH.gate) {
      const o = this.obj('gate', () => { const m = new THREE.Group(), md = v.sc.K.gate; if (md) { const s = instance(md, { shadow: false }); s.scale.setScalar(1.4); s.position.y = -5; m.add(s); } const ring = makeGate(0xffd890, 5.6); ring.position.y = 2; m.add(ring); own(m, new THREE.CircleGeometry(5.5, 48), glowMat(`void main(){ vec2 p=vUv*2.-1.; float r=length(p), a=atan(p.y,p.x); float n=nz(vec2(a*.5+r-uTime*.3,r-uTime*.4)); gl_FragColor=vec4(uC*(n*n*1.5+exp(-r*4.))*uA,1.); }`, cu(0xffd890, 1)), 0, 2, 0); return m; });
      o.position.set(G.gate.x, 0, G.gate.z); o.rotation.y = Math.atan2(-G.gate.x, -G.gate.z);
    }
    for (const b of G.crew) {
      const o = this.obj('b' + b.id, () => makeLight(b.color, 0.7, b.id, false)); o.position.set(b.x, 1 + Math.sin(t * 2 + b.id) * 0.2, b.z); o.userData.spin.rotation.y = t * 3;
      if (dt > 0 && Math.random() < dt * 20) v.fx.emit(b.x, 1, b.z, { color: b.color, i: 2, s0: 0.3, s1: 0, life: 0.5 });
    }
    for (const [k, o] of this.objs) if (!o.userData.live) { dispose(o); this.objs.delete(k); }
    if (dt > 0 && g.p.speed > 4) v.fx.emit(g.p.x, 1, g.p.z, { color: SLICE[G.slice], i: 2, s0: G.boosting ? 0.5 : 0.3, s1: 0, life: 0.5, a: 0.6 });
  }
  event(e) {
    const fx = this.v.fx, p = V3(this.G.x, 1, this.G.z);
    if (e.type === 'pick' || e.type === 'ally') { const q = V3(e.k.x, 1, e.k.z); fx.burst(q, { color: SLICE[e.k.slice], n: 24, speed: 10, size: 0.25, grav: 0, life: 0.6 }); fx.wave(q, SLICE[e.k.slice], 6, 0.4); }
    if (e.type === 'held') { fx.wave(V3(this.G.gate.x, 2, this.G.gate.z), 0xffd890, 30, 1); this.v.flash(0.3, 0xffd890); }
    if (e.type === 'through') { this.v.flash(0.6, 0xfff0d0); this.v.ripple = 1; fx.burst(p, { color: 0xffd890, n: 50, speed: 16, size: 0.3, grav: 0, life: 1 }); }
    if (e.type === 'slipped') this.v.hurtV = 0.8;
  }
  dispose() { dispose(this.root); }
}

const VIEWS = { fly: FlyView, tune: TuneView, orbit: OrbitView, bridge: BridgeView, tiles: TilesView, pursuit: PursuitView };
export const makePlay = (v, g, G) => new VIEWS[G.kind](v, g, G);
