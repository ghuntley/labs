// Helper bones driven after animation: joint correctives, spring chains for hair, cloth, ears
// and tails, jiggle for bellies, skirt collision with legs, flutter for wings.
import * as THREE from '../../vendor/three.module.min.js';
import { TUNE } from './tuning.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const I = new THREE.Quaternion(), _q2b = new THREE.Quaternion();

function closest(p, a, b, out) { _d.subVectors(b, a); const l = _d.lengthSq(); const t = l > 1e-10 ? Math.max(0, Math.min(1, _c.subVectors(p, a).dot(_d) / l)) : 0; return out.copy(a).addScaledVector(_d, t); }

export class Motion {
  // helpers: { name: { k: kind, ... } }
  constructor(fig, helpers, o = {}) {
    this.fig = fig; this.items = []; this.chains = []; this.acc = 0; this.t = (o.seed || 0) * 1.7; this.init = false; this.last = new THREE.Vector3(); this.scale = o.height || 1.8;
    this.colliders = (o.colliders || []).map(c => ({ a: fig.bones[c[0]], b: fig.bones[c[1]], r: c[2], pa: new THREE.Vector3(), pb: new THREE.Vector3(), off: c[3] ? new THREE.Vector3(...c[3]) : null })).filter(c => c.a && c.b);
    const B = fig.all || fig.bones, inChain = new Set();
    this.wind = new THREE.Vector3(); this.amount = 1;
    this._q3 = new THREE.Vector3(); this._p = new THREE.Vector3(); this._sc = new THREE.Vector3(); this._inv = new THREE.Quaternion(); this._l = new THREE.Vector3(); this._ax = new THREE.Vector3(); this._np = new THREE.Vector3(); this._gv = new THREE.Vector3();
    for (const n in helpers) {
      const h = helpers[n], bone = B[n]; if (!bone) continue;
      const k = h.k || 'spring';
      if (k === 'half' || k === 'twist' || k === 'copy') { const src = B[h.src]; if (src) this.items.push({ k, bone, src, f: h.f ?? 0.5, axis: new THREE.Vector3(...(h.axis || [1, 0, 0])), h }); }
      else if (k === 'jiggle') this.items.push({ k, bone, h, p: new THREE.Vector3(), g: new THREE.Vector3(), v: new THREE.Vector3(), rest: bone.position.clone(), sp: h.sp || TUNE.springs[h.s || 'belly'], amt: h.amt ?? 0.03, breath: h.breath || 0 });
      else if (k === 'wing') this.items.push({ k, bone, h, side: h.side || 1 });
      else if (k === 'hat') this.hat = { bone, h, rest: bone.position.clone(), on: B[h.on || 'upperchest'], at: new THREE.Vector3(...(h.at || [0, 0, 0.1])), q: new THREE.Quaternion().setFromEuler(new THREE.Euler(...(h.rot || [1.4, 0, 0]))) };
      else if (k === 'lid' || k === 'none') {}
      else if (k === 'spring' && !inChain.has(n)) {
        // walk down the chain
        const links = []; let cur = bone, name = n;
        while (cur) {
          inChain.add(name); const hh = helpers[name];
          const child = cur.children.find(c => c.isBone && helpers[c.name] && (helpers[c.name].k || 'spring') === 'spring');
          const tip = child ? child.position.clone() : new THREE.Vector3(...(hh.tip || [0, -0.1, 0]));
          links.push({ bone: cur, tip, own: links.length && hh.track ? hh.track.map(f => ({ bone: B[f[0]], w: f[1] })).filter(f => f.bone) : null, len: tip.length(), dir: tip.clone().normalize(), p: new THREE.Vector3(), v: new THREE.Vector3(), goal: new THREE.Vector3(), prev: new THREE.Vector3() });
          cur = child; name = child?.name;
        }
        const sp = h.sp || TUNE.springs[h.s || 'hair'] || TUNE.springs.hair;
        this.chains.push({ links, sp, h, root: bone, phase: this.chains.length * 1.3, stiff: h.stiff ?? 1, follow: (h.follow || []).map(f => ({ bone: B[f[0]], w: f[1] })).filter(f => f.bone), col: h.col !== 0, rad: h.rad || 0.02 });
      }
    }
    // parents first
    const depth = b => { let d = 0; while (b.parent) { d++; b = b.parent; } return d; };
    this.chains.sort((a, b) => depth(a.root) - depth(b.root));
    this.flutter = 0; this.hatOff = 0;
  }
  reset() { this.init = false; for (const it of this.items) if (it.v) { it.v.set(0, 0, 0); it.p.set(0, 0, 0); it.bone.position.copy(it.rest); it.seen = false; } for (const c of this.chains) for (const l of c.links) { l.bone.quaternion.identity(); l.v.set(0, 0, 0); } }

  correct() {
    for (const it of this.items) {
      if (it.k === 'half' || it.k === 'copy') it.bone.quaternion.slerpQuaternions(I, it.src.quaternion, it.f);
      else if (it.k === 'twist') { const q = it.src.quaternion, ax = it.axis, d = q.x * ax.x + q.y * ax.y + q.z * ax.z; _q.set(ax.x * d, ax.y * d, ax.z * d, q.w).normalize(); it.bone.quaternion.slerpQuaternions(I, _q, it.f); }
    }
  }

  update(dt, ctx = {}, live = true) {
    this.correct();
    const root = this.fig.root; this.t += dt;
    for (const it of this.items) if (it.k === 'wing') this.wing(it, dt, ctx);
    if (this.hat) this.doff(this.hat);
    if (!this.chains.length && !this.items.some(i => i.k === 'jiggle')) return;
    if (!live) { for (const c of this.chains) if (c.follow.length) { const f = c.follow[0]; c.links[0].bone.quaternion.slerpQuaternions(I, f.bone.quaternion, Math.min(1, f.w)); for (const l of c.links) if (l.own?.length) l.bone.quaternion.copy(l.own[0].bone.quaternion); } return; }
    root.updateMatrixWorld(true);
    const wp = _s.setFromMatrixPosition(root.matrixWorld), sc = root.matrixWorld.getMaxScaleOnAxis() || 1;
    const jump = wp.distanceTo(this.last); this.last.copy(wp);
    const big = Math.max(1, this.scale * sc * 0.6), vmax = TUNE.maxSpeed * big;
    if (jump > TUNE.teleportM * big) this.init = false;
    if (dt > 0.2) this.init = false;
    for (const c of this.colliders) { c.pa.setFromMatrixPosition(c.a.matrixWorld); c.pb.setFromMatrixPosition(c.b.matrixWorld); }
    // wind
    const w = ctx.wind; let ws = TUNE.windMps * 0.3;
    if (typeof w === 'number') { ws = w * 4; this.wind.set(1, 0, 0.3); } else if (Array.isArray(w)) { this.wind.fromArray(w); ws = this.wind.length(); } else if (w && w.isVector3) { this.wind.copy(w); ws = w.length(); } else if (w && typeof w === 'object') { this.wind.fromArray(w.dir || [1, 0, 0.3]); ws = (w.strength ?? w.speed ?? 0.5) * (w.speed ? 1 : 4); } else this.wind.set(0.8, 0, 0.4);
    if (ws > 0) this.wind.normalize();
    const gust = ws * (0.6 + 0.4 * Math.sin(this.t * 1.3) + 0.25 * Math.sin(this.t * 3.7));
    const steps = this.init ? Math.min(TUNE.simMaxSteps, Math.max(1, Math.ceil(dt / TUNE.simStepSec - 0.01))) : 0, h = steps ? Math.min(dt, 0.1) / steps : 0;

    for (const it of this.items) if (it.k === 'jiggle') this.jiggle(it, steps, h, sc);

    for (const c of this.chains) {
      const [K, Z, G, drag, maxA] = c.sp, k = K * c.stiff, damp = 2 * Z * Math.sqrt(k);
      // kinematic goal offsets (legs pushing skirts, idle sway, expression)
      const L0 = c.links[0].bone; _q2.identity(); (c.pq ||= new THREE.Quaternion()); L0.parent.matrixWorld.decompose(this._p, c.pq, this._sc);
      if (c.follow.length) { let x = 0, y = 0, z = 0, ww = 1; for (const f of c.follow) { const q = f.bone.quaternion, s = q.w < 0 ? -f.w : f.w; x += q.x * s; y += q.y * s; z += q.z * s; ww += (Math.abs(q.w) - 1) * f.w; } _q2.set(x, y, z, ww).normalize(); }
      const pose = c.pose; // optional additive euler target [x,y,z]
      for (let i = 0; i < c.links.length; i++) {
        const l = c.links[i], b = l.bone, par = b.parent;
        b.quaternion.copy(i === 0 ? _q2 : I);
        if (l.own) { let x = 0, y = 0, z = 0, ww = 1; for (const f of l.own) { const q = f.bone.quaternion, s = q.w < 0 ? -f.w : f.w; x += q.x * s; y += q.y * s; z += q.z * s; ww += (Math.abs(q.w) - 1) * f.w; } b.quaternion.set(x, y, z, ww).normalize(); }
        if (pose) { _e.set(pose[0] * (i ? 0.6 : 1), pose[1] * (i ? 0.6 : 1), pose[2] * (i ? 0.6 : 1)); b.quaternion.multiply(_q.setFromEuler(_e)); }
        if (c.h.sway) { const s = c.h.sway * Math.sin(this.t * (c.h.hz || 1.5) * 6.283 - i * 0.7 + c.phase * (c.h.sync ? 0 : 1)); _q.setFromAxisAngle(_a.fromArray(c.h.axis || [0, 1, 0]), s); b.quaternion.multiply(_q); }
        b.updateMatrix(); b.matrixWorld.multiplyMatrices(par.matrixWorld, b.matrix);
        const head = _a.setFromMatrixPosition(b.matrixWorld), goal = l.goal.copy(l.tip).applyMatrix4(b.matrixWorld), len = l.len * sc;
        if (len < 1e-6) continue;
        const gdir = _b.subVectors(goal, head).normalize();
        if (G > 0) {
          // gravity restores the authored hang: rotate the goal by the tilt of the chain's parent away from upright
          _c.set(0, 1, 0).applyQuaternion(c.pq); _q.setFromUnitVectors(_c, _d.set(0, 1, 0)); _q2b.identity().slerp(_q, Math.min(1, G * (i ? 0.5 : 1)));
          gdir.applyQuaternion(_q2b); goal.copy(head).addScaledVector(gdir, len);
        }
        if (!this.init) { l.p.copy(goal); l.prev.copy(goal); l.v.set(0, 0, 0); }
        {
          const gv = this._gv.subVectors(goal, l.prev).multiplyScalar(dt > 1e-5 ? 1 / dt : 0); l.prev.copy(goal);
          if (gv.length() > vmax * 2) gv.setLength(vmax * 2);
          const kk = k * Math.max(0.4, 1 - i * 0.12), cc = damp * Math.sqrt(kk / k);
          for (let s = 0; s < steps; s++) {
            _c.subVectors(l.v, gv).multiplyScalar(-cc).addScaledVector(_d.subVectors(goal, l.p), kk);
            if (drag) { _c.addScaledVector(this.wind, gust * drag * (k * 0.02 + 2) * len * 4 * (0.7 + 0.3 * Math.sin(this.t * 9 + c.phase + i))); _c.addScaledVector(gv, -drag * kk * 0.12); }
            l.v.addScaledVector(_c, h);
            const sp = l.v.length(), mx = vmax * 2.5; if (sp > mx) l.v.multiplyScalar(mx / sp);
            l.p.addScaledVector(l.v, h);
            this.limit(l, head, gdir, len, maxA);
          }
          if (c.col) for (const co of this.colliders) {
            const r = (co.r + c.rad) * sc, q = closest(l.p, co.pa, co.pb, this._q3);
            const dd = l.p.distanceTo(q); if (dd < r && dd > 1e-5) { l.p.sub(q).multiplyScalar(r / dd).add(q); this.limit(l, head, gdir, len, Math.min(3, maxA * 1.5)); }
          }
          if (!Number.isFinite(l.p.x + l.p.y + l.p.z)) { l.p.copy(goal); l.v.set(0, 0, 0); }
          // rotate the bone so its tip reaches p
          b.matrixWorld.decompose(this._p, _q, this._sc);
          const inv = this._inv.copy(_q).invert();
          _c.subVectors(l.p, head).normalize().applyQuaternion(inv);
          if (this.amount < 1) _c.lerp(l.dir, 1 - this.amount).normalize();
          _q.setFromUnitVectors(l.dir, _c); b.quaternion.multiply(_q);
          b.updateMatrix(); b.matrixWorld.multiplyMatrices(par.matrixWorld, b.matrix);
        }
      }
      const lastL = c.links[c.links.length - 1].bone; for (const ch of lastL.children) ch.updateMatrixWorld(true);
    }
    this.init = true;
  }
  limit(l, head, gdir, len, maxA) {
    const d = this._l.subVectors(l.p, head); if (d.lengthSq() < 1e-12) d.copy(gdir); d.normalize();
    const c = d.dot(gdir);
    if (c < Math.cos(maxA)) { const ax = this._ax.crossVectors(gdir, d); if (ax.lengthSq() < 1e-10) ax.set(1, 0, 0); ax.normalize(); d.copy(gdir).applyAxisAngle(ax, maxA); }
    const np = this._np.copy(head).addScaledVector(d, len);
    // remove radial velocity
    const gv = this._gv, vr = (l.v.x - gv.x) * d.x + (l.v.y - gv.y) * d.y + (l.v.z - gv.z) * d.z; l.v.addScaledVector(d, -vr);
    l.p.copy(np);
  }
  jiggle(it, steps, h, sc) {
    const b = it.bone, [K, Z] = it.sp, par = b.parent;
    const goal = _a.copy(it.rest).applyMatrix4(par.matrixWorld);
    if (!this.init || !it.seen) { it.p.copy(goal); it.g.copy(goal); it.v.set(0, 0, 0); it.seen = true; }
    const c = 2 * Z * Math.sqrt(K), T = steps * h, gv = this._gv.subVectors(goal, it.g).multiplyScalar(T > 1e-5 ? 1 / T : 0); if (T > 0) it.g.copy(goal);
    for (let s = 0; s < steps; s++) { _c.subVectors(it.v, gv).multiplyScalar(-c).addScaledVector(_d.subVectors(goal, it.p), K); it.v.addScaledVector(_c, h); it.p.addScaledVector(it.v, h); }
    _b.subVectors(it.p, goal); const mx = it.amt * sc, l = _b.length(); if (l > mx) { _b.multiplyScalar(mx / l); it.p.copy(goal).add(_b); }
    if (!Number.isFinite(_b.x)) { _b.set(0, 0, 0); it.p.copy(goal); it.v.set(0, 0, 0); }
    _m.copy(par.matrixWorld).invert(); _c.copy(goal).addScaledVector(_b, this.amount).applyMatrix4(_m); b.position.copy(_c);
    if (it.breath) { const s = Math.sin(this.t * TUNE.breathHz * 6.283) * it.breath * TUNE.breathAmt; b.scale.set(1 + s, 1 + s * 0.3, 1 + s * 1.4); }
    b.updateMatrixWorld(true);
  }
  // A hat that leaves the head and is held against the chest.
  doff(H) {
    const b = H.bone, u = this.hatOff;
    if (u < 0.002 || !H.on) { b.position.copy(H.rest); b.quaternion.identity(); return; }
    const s = u * u * (3 - 2 * u); this.fig.root.updateMatrixWorld(true);
    H.on.matrixWorld.decompose(this._p, _q, this._sc); _a.copy(H.at).applyMatrix4(H.on.matrixWorld); _q.multiply(H.q);
    b.parent.matrixWorld.decompose(this._p, _q2, this._sc); _q2.invert();
    _a.applyMatrix4(_m.copy(b.parent.matrixWorld).invert()); _q.premultiply(_q2);
    b.position.lerpVectors(H.rest, _a, s); b.position.z += Math.sin(s * Math.PI) * (H.h.arc || 0.08); b.quaternion.slerpQuaternions(I, _q, s);
    b.updateMatrixWorld(true);
  }
  wing(it, dt, ctx) {
    const f = this.flutter, hz = TUNE.wingIdleHz + (TUNE.wingHz - TUNE.wingIdleHz) * f, amp = TUNE.wingAmpRad * (0.25 + 0.75 * f) * (it.h.amp || 1);
    it.ph = (it.ph || 0) + dt * hz * 6.283; const s = Math.sin(it.ph + (it.h.ph || 0));
    const fold = it.h.fold || 0;
    _e.set(0, it.side * (s * amp + 0.25 + fold), it.side * s * amp * 0.35); it.bone.quaternion.setFromEuler(_e);
  }
}
