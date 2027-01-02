// The pieces as they stand and move on the board.
import * as THREE from './three.js';
import { KINDS } from '../../core/data.js';
import { T } from '../tuning.js';
import { mesh, skin, info, shapeFor } from './models.js';
import { ringMesh } from './fx.js';

const SIZE = { troop: 0.85, fodder: 1.0, seed: 1.05, lancer: 1.05, leviathan: 1.15, premise: 1.0, prowler: 1.15 };
export const faceAngle = f => Math.atan2(Math.cos((f * Math.PI) / 3), -Math.sin((f * Math.PI) / 3)); // model +z toward hex direction f
const ease = t => t * t * (3 - 2 * t), outBack = t => 1 + 2.2 * (t - 1) ** 3 + 1.2 * (t - 1) ** 2;
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const angDamp = (a, b, k, dt) => a + (Math.atan2(Math.sin(b - a), Math.cos(b - a))) * (1 - Math.exp(-k * dt));

// Morale arc and status pips, drawn flat around each base so nothing floats as text.
function gauge() {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
    uniforms: { uC: { value: new THREE.Color() }, uV: { value: 1 }, uLag: { value: 1 }, uN: { value: 6 }, uA: { value: 1 }, uWeak: { value: 0 }, uReady: { value: 0 } },
    vertexShader: 'varying vec2 vU; void main(){ vU=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `uniform vec3 uC; uniform float uV,uLag,uN,uA,uWeak,uReady; varying vec2 vU;
      void main(){ vec2 p=vec2(vU.x,-vU.y); float d=length(p); float an=atan(p.x,p.y); // 0 = forward (+z)
        float t=fract(an/6.2832+1.);
        vec4 o=vec4(0.);
        // contact shadow
        o=vec4(0.,0.,0.,(1.-smoothstep(.35,.8,d))*.45+(1.-smoothstep(.3,.55,d))*.3);
        float band=smoothstep(.70,.72,d)*(1.-smoothstep(.84,.86,d));
        float seg=fract(t*uN); float gap=smoothstep(.0,.08,seg)*(1.-smoothstep(.92,1.,seg));
        float on=step(t,uV), lag=step(t,uLag);
        vec3 c=mix(vec3(.04),mix(vec3(1.,.9,.8)*1.5,uC*1.6,on),max(on,lag));
        o=mix(o,vec4(c,.95),band*gap);
        // weak flank marker
        float w=abs(mod(an-uWeak+3.14159,6.2832)-3.14159);
        float chev=step(w,.6)*smoothstep(.88,.9,d)*(1.-smoothstep(.97,1.,d))*step(fract(d*14.),.6);
        if(uReady>1.5) o=mix(o,vec4(1.,.5,.3,.9),chev);
        gl_FragColor=vec4(o.rgb,o.a*uA); }` });
  const g = new THREE.Mesh(GQ ||= new THREE.PlaneGeometry(1.9, 1.9).rotateX(-Math.PI / 2), m); g.renderOrder = 2; return g;
}
let GQ;

export class Pieces {
  constructor(board, fx, q) {
    this.board = board; this.fx = fx; this.q = q; this.root = new THREE.Group(); this.map = new Map(); this.traps = new Map(); this.dying = [];
    this.sel = 0; this.time = 0; this.speed = 1; this.anims = [];
    this.selRing = ringMesh(0xfff0c0, 0.1); this.selRing.visible = false; this.root.add(this.selRing);
  }
  get lo() { return this.q.detail ? '' : '_lo'; }
  color(o) { return this.board.colors[o] || new THREE.Color(1, 1, 1); }

  make(p) {
    const k = KINDS[p.k], g = new THREE.Group(), body = new THREE.Group();
    const mat = skin(k.id + this.lo, { tint: this.color(p.o), breathe: k.bio ? T.idleBreath : 0, fade: true, coat: true });
    const m = mesh(k.id + this.lo, { mat }); m.castShadow = true;
    const sc = T.pieceScale * (SIZE[k.id] || 1); m.scale.setScalar(sc);
    body.add(m); g.add(body);
    const gg = gauge(); gg.position.y = 0.03; g.add(gg);
    const v = { id: p.id, k: p.k, o: p.o, c: p.c, g, body, m, u: mat.userData.u, gauge: gg, h: info(k.id).h * sc, lift: 0, sq: 0, flash: 0, lag: 1, val: 1, yaw: faceAngle(p.f), busy: 0, off: new THREE.Vector3(), ph: Math.random() * 6, alpha: 1 };
    this.board.pos(p.c, g.position); body.rotation.y = v.yaw;
    this.root.add(g); this.map.set(p.id, v); this.dress(v, p); v.lag = v.val;
    return v;
  }
  dress(v, p) {
    const k = KINDS[p.k], col = this.color(p.o), G = v.gauge.material.uniforms;
    if (v.k !== p.k) { v.m.geometry = shapeFor(k.id + this.lo, v.m.material); const sc = T.pieceScale * (SIZE[k.id] || 1); v.m.scale.setScalar(sc); v.h = info(k.id).h * sc; v.k = p.k; }
    v.o = p.o; v.u.uTint.value.copy(col); G.uC.value.copy(col);
    v.val = Math.max(0, p.m / k.mor); G.uV.value = v.val; G.uN.value = k.mor;
    v.yaw = faceAngle(p.f); v.p = p;
    // the exposed rear quarter, relative to facing (see engine.flank)
    G.uWeak.value = p.h ? -1.75 : 1.75;
    v.spent = !!(p.a || p.st) && this.showSpent === p.o;
  }
  drop(v) { this.root.remove(v.g); v.m.material.dispose(); v.gauge.material.dispose(); this.map.delete(v.id); }
  clear() { for (const v of [...this.map.values()]) this.drop(v); for (const d of this.dying) this.drop(d); this.dying = []; for (const t of this.traps.values()) { this.root.remove(t); t.material.dispose(); } this.traps.clear(); for (const a of this.anims) a.res(); this.anims = []; }

  /** Bring every piece in line with state s. */
  sync(s, { viewer = -1, snap = false } = {}) {
    this.showSpent = s.over ? -1 : s.cur; this.viewer = viewer;
    const seen = new Set();
    for (const p of s.pcs) {
      seen.add(p.id); let v = this.map.get(p.id);
      if (!v) { v = this.make(p); if (!snap) this.spawn(v); }
      this.dress(v, p);
      if (v.c !== p.c || snap) { v.c = p.c; if (!v.busy) this.board.pos(p.c, v.g.position); }
      else if (!v.busy) v.g.position.y = this.board.Y(p.c);
      const hidden = KINDS[p.k].ghost && s.ter[p.c] === 1 && !p.exp;
      v.alpha = hidden ? 0.55 : 1;
    }
    for (const v of [...this.map.values()]) if (!seen.has(v.id)) this.drop(v);
    const tk = new Set();
    for (const t of s.traps) {
      const key = t.o + ':' + t.c; tk.add(key);
      if (!this.traps.has(key)) { const m = mesh('trap' + this.lo, { tint: this.color(t.o), shadow: false }); this.board.pos(t.c, m.position); m.scale.setScalar(1.3); this.root.add(m); this.traps.set(key, m); }
    }
    for (const [key, m] of this.traps) if (!tk.has(key)) { this.root.remove(m); m.material.dispose(); this.traps.delete(key); }
  }

  anim(dur, f) { return new Promise(res => { if (this.speed <= 0 || dur <= 0) { f(1); res(); return; } this.anims.push({ t: 0, dur: dur * this.speed, f, res }); f(0); }); }
  wait(s) { return this.anim(s, () => {}); }

  spawn(v) { v.grow = 0; this.fx.rise(v.g.position, this.color(v.o), { n: 14 }); this.fx.ring(v.g.position, this.color(v.o), 0.2, 1.4, 0.5); }

  /** Makes sure a piece that was unseen is there to be animated. */
  ensure(p) { if (p && !this.map.has(p.id)) this.make(p); return p && this.map.get(p.id); }
  flush() { const run = this.anims; this.anims = []; for (const a of run) { a.f(1); a.res(); } }
  async move(id, path) {
    const v = this.map.get(id); if (!v || !path.length) return;
    const pts = [v.g.position.clone(), ...path.map(c => this.board.pos(c))];
    const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
    const dur = Math.min(T.moveMaxS, Math.max(T.moveMinS, path.length * T.hopS + 0.15)), fly = KINDS[v.k].fly;
    const top = Math.max(...pts.map(p => p.y));
    v.busy++; v.c = path[path.length - 1];
    const tan = new THREE.Vector3();
    await this.anim(dur, u => {
      const e = ease(u); curve.getPoint(e, v.g.position); curve.getTangent(Math.min(0.999, e), tan);
      const arc = Math.sin(Math.PI * u);
      v.g.position.y += (top - v.g.position.y) * arc * 0.8 + arc * (T.liftM + (fly ? 0.8 : 0));
      if (u < 0.95 && Math.hypot(tan.x, tan.z) > 0.1) v.yaw = Math.atan2(tan.x, tan.z);
      v.lean = arc * T.leanRad;
    });
    v.lean = 0; v.busy--; this.board.pos(v.c, v.g.position); v.sq = 1;
    if (this.speed > 0.3) this.fx.puff(v.g.position, 0x9a9088, { n: 5, size: 0.5, a: 0.22, life: 0.7 });
  }
  /** Lunge at a target; `impact` runs at the moment of contact. */
  async strike(id, tid, impact, windup = T.windupS) {
    const a = this.map.get(id), d = this.map.get(tid);
    if (!a || !d) { impact?.(); return; }
    const dir = new THREE.Vector3().subVectors(d.g.position, a.g.position); dir.y = 0; const L = dir.length() || 1; dir.divideScalar(L);
    a.yaw = Math.atan2(dir.x, dir.z); a.busy++;
    await this.anim(windup, u => { a.off.copy(dir).multiplyScalar(-0.3 * ease(u)); a.lean = -0.25 * u; a.off.y = 0.15 * u; });
    await this.anim(T.lungeS, u => { a.off.copy(dir).multiplyScalar(-0.3 + (L * 0.62 + 0.3) * u * u); a.lean = -0.25 + 0.6 * u; a.off.y = 0.15; });
    d.flash = 1; d.kick = dir.clone(); d.kickT = 1;
    await impact?.();
    this.anim(T.recoverS, u => { const e = 1 - ease(u); a.off.copy(dir).multiplyScalar(L * 0.62 * e); a.off.y = Math.sin(Math.PI * u) * 0.2; a.lean = 0.35 * e; }).then(() => { a.busy--; a.off.set(0, 0, 0); a.lean = 0; });
  }
  hurt(id, left) { const v = this.map.get(id); if (!v) return; v.flash = 1; if (left !== undefined) { v.val = Math.max(0, left); v.gauge.material.uniforms.uV.value = v.val; } }
  kill(id) {
    const v = this.map.get(id); if (!v) return;
    this.map.delete(id); v.die = 0; this.dying.push(v);
    const col = this.color(v.o), p = v.g.position.clone(); p.y += v.h * 0.5;
    this.fx.shatter(v.g.position, col, 18, 5); this.fx.spark(p, col, { n: 30, speed: 6, life: 0.7 }); this.fx.glow(p, col, 3.5, 0.35); this.fx.ring(v.g.position, col, 0.3, 2.6, 0.6); this.fx.puff(v.g.position, 0x504840, { n: 8, size: 0.9 });
  }
  async push(id, c) {
    const v = this.map.get(id); if (!v) return;
    const a = v.g.position.clone(), b = this.board.pos(c), y0 = v.body.rotation.y; v.busy++; v.c = c;
    await this.anim(0.45, u => { v.g.position.lerpVectors(a, b, ease(u)); v.g.position.y += Math.sin(Math.PI * u) * 0.9; v.body.rotation.y = y0 + ease(u) * Math.PI * 2; });
    v.busy--; v.sq = 1;
  }

  /** The piece under a ray, with a generous radius. `miss` is how far off its axis the ray passed, 0 dead centre. */
  pick(ray, k = 1) {
    let best = null, bs = 1e9; const c = new THREE.Vector3(), d = new THREE.Vector3();
    for (const v of this.map.values()) {
      const along = d.subVectors(v.g.position, ray.origin).dot(ray.direction); if (along < 0) continue;
      const r = T.pickRadiusM * k * (1 + along * 0.008); let m = 1e9;
      for (let i = 0; i < 4; i++) { c.copy(v.g.position); c.y += v.h * (0.15 + i * 0.22); m = Math.min(m, ray.distanceToPoint(c)); }
      if (m > r) continue;
      // the piece most squarely under the pointer wins; nearer ones break close calls
      const miss = m / r, s = miss + along * 0.012;
      if (s < bs) { bs = s; best = v; v.miss = miss; }
    }
    return best;
  }

  update(dt) {
    this.time += dt;
    const run = this.anims; this.anims = [];
    for (const a of run) { a.t += dt; const u = Math.min(1, a.t / a.dur); a.f(u); if (u >= 1) a.res(); else this.anims.push(a); }
    for (const v of this.map.values()) {
      const sel = v.id === this.sel;
      v.lift = damp(v.lift, sel ? T.selectLiftM + Math.sin(this.time * 4) * 0.03 : 0, T.selectEasePerS, dt);
      v.sq = Math.max(0, v.sq - dt / T.squashS); v.flash = Math.max(0, v.flash - dt / (T.flashMs / 1000) * 0.5);
      let grow = 1; if (v.grow !== undefined) { v.grow = Math.min(1, v.grow + dt / T.spawnS); grow = Math.max(0.01, outBack(v.grow)); if (v.grow >= 1) delete v.grow; }
      const sq = Math.sin(v.sq * Math.PI) * T.landSquash * v.sq * 1.5;
      const fly = KINDS[v.k].fly ? Math.sin(this.time * 1.8 + v.ph) * 0.06 : 0;
      v.body.position.set(v.off.x, v.off.y + v.lift + fly, v.off.z);
      if (v.kickT > 0) { v.kickT = Math.max(0, v.kickT - dt * 3.5); v.body.position.addScaledVector(v.kick, Math.sin(v.kickT * Math.PI) * T.recoilM + v.kickT * 0.1); }
      v.body.scale.set(grow * (1 + sq * 0.6), grow * (1 - sq), grow * (1 + sq * 0.6));
      v.body.rotation.order = 'YXZ'; v.body.rotation.y = angDamp(v.body.rotation.y, v.yaw, 14, dt); v.body.rotation.x = damp(v.body.rotation.x, v.lean || 0, 20, dt);
      const shaken = v.val <= 0.5; v.body.rotation.z = shaken ? Math.sin(this.time * 9 + v.ph) * 0.025 + 0.06 : 0;
      const fl = v.flash * (this.flashK ?? 1); v.u.uFlash.value.setRGB(fl * 1.6, fl * 1.3, fl * 1.1);
      v.u.uDim.value = damp(v.u.uDim.value, v.spent ? 0.62 : 1, 8, dt); v.u.uEmit.value = (v.spent ? 0.35 : 1) * (sel ? 1.8 : 1) * (0.9 + 0.1 * Math.sin(this.time * 2 + v.ph));
      v.u.uFade.value = damp(v.u.uFade.value, v.alpha, 6, dt);
      v.lag = v.lag > v.val ? Math.max(v.val, v.lag - dt * 0.8) : v.val;
      const G = v.gauge.material.uniforms; G.uLag.value = v.lag; G.uReady.value = this.inspect === v.id || ((this.sel || this.expose) && this.marks?.has(v.id)) ? 2 : 0;
      v.gauge.rotation.y = v.body.rotation.y; v.gauge.visible = !v.busy;
      if (sel) { this.selRing.position.copy(v.g.position); this.selRing.position.y += 0.06; this.selRing.scale.setScalar(1.05 + Math.sin(this.time * 5) * 0.05); }
    }
    this.selRing.visible = this.map.has(this.sel);
    this.dying = this.dying.filter(v => {
      v.die += dt / T.dieS; const u = Math.min(1, v.die);
      v.u.uFade.value = 1 - u; v.u.uFlash.value.setScalar((1 - u) * 1.5 * (this.flashK ?? 1)); v.body.scale.setScalar(1 - u * 0.5); v.body.position.y = -u * 0.4; v.body.rotation.z = u * 0.8; v.gauge.visible = false;
      if (u >= 1) { this.root.remove(v.g); v.m.material.dispose(); v.gauge.material.dispose(); return false; } return true;
    });
    for (const t of this.traps.values()) t.material.userData.u.uEmit.value = 0.8 + 0.4 * Math.sin(this.time * 3);
  }
}
