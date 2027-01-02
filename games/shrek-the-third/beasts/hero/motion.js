// Helper bones driven after animation: joint correctives, spring chains for hair, cloth, ears
// and tails, jiggle for bellies, skirt collision with legs, flutter for wings.
import * as THREE from '../../vendor/three.module.min.js';
import { TUNE } from './tuning.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3(), _e = new THREE.Euler();
const I = new THREE.Quaternion(), _q2b = new THREE.Quaternion();

// Long skirts: every panel is draped from both legs at once, so a stride tents the cloth between
// the legs instead of tearing it in two, and sitting lays it over the lap.
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _X = new THREE.Vector3(1, 0, 0), _Z = new THREE.Vector3(0, 0, 1), _r = new THREE.Quaternion(), _r2 = new THREE.Quaternion();
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const pitchOf = v => Math.atan2(v.z, -v.y);
// soft ceiling: linear up to `a`, easing toward `b`
const ease = (x, a, b) => (x <= a ? x : a + (b - a) * (1 - Math.exp((a - x) / (b - a))));

function makeGown(chains, B) {
  const legs = ['l', 'r'].map(s => ({ s, th: B['thigh_' + s], sh: B['shin_' + s], ft: B['foot_' + s] }));
  if (legs.some(l => !l.th || !l.sh || !l.ft)) return null;
  const cs = chains.filter(c => c.h.s === 'skirt' && c.links.length > 1 && c.follow.length && c.root.parent === legs[0].th.parent);
  if (!cs.length) return null;
  for (const l of legs) { l.d0 = l.sh.position.clone().normalize(); l.d1 = l.ft.position.clone().normalize(); l.len = l.sh.position.length(); l.len1 = l.ft.position.length(); l.p0 = pitchOf(l.d0); l.q0 = pitchOf(l.d1); l.out = 0; }
  let cz = 0; for (const c of cs) cz += c.root.position.z / cs.length;
  for (const c of cs) {
    const p = c.root.position, a = Math.atan2(p.x, p.z - cz);
    c.sx = Math.sin(a); c.fw = Math.cos(a); c.drape = c.links.map(() => new THREE.Quaternion());
    // the link that starts nearest the knee carries the bend
    let y = p.y, best = 1e9; c.knee = 1;
    c.links.forEach((l, i) => { if (i) { y += l.bone.position.y; const d = Math.abs(y - (legs[0].th.position.y - legs[0].len)); if (d < best) { best = d; c.knee = i; } } });
  }
  return { cs, legs, seat: 0 };
}
function drapeGown(G) {
  const [L, R] = G.legs, T = TUNE.gown;
  for (const l of G.legs) {
    _v.copy(l.d0).applyQuaternion(l.th.quaternion); _r.multiplyQuaternions(l.th.quaternion, l.sh.quaternion); _w.copy(l.d1).applyQuaternion(_r);
    l.p = pitchOf(_v) - l.p0; l.q = pitchOf(_w) - l.q0; l.roll = Math.asin(Math.max(-1, Math.min(1, _v.x))) - Math.asin(l.d0.x);
    l.roll1 = Math.asin(Math.max(-1, Math.min(1, _w.x))) - Math.asin(l.d1.x);
    // reach of knee and ankle, as angles seen from the hip
    const kz = _v.z * l.len, ky = _v.y * l.len; l.reach = Math.atan2(kz + _w.z * l.len1, -(ky + _w.y * l.len1));
  }
  const lead = L.p >= R.p ? L : R, trail = lead === L ? R : L, side = lead === L ? 1 : -1;
  const wide = Math.max(Math.abs(L.roll), Math.abs(R.roll));
  const seat = G.seat = sstep(T.seatFrom, T.seatTo, trail.p) * (1 - sstep(0.5, 1.0, lead.p - trail.p)) * (1 - sstep(0.6, 0.9, wide));
  // beyond a running stride the cloth stops following and the leg kicks out from under it
  for (const l of G.legs) l.out = Math.max(sstep(T.kickFrom, T.kickTo, l.p) * sstep(0.85, 1.1, l.reach), sstep(0.55, 0.85, Math.abs(l.roll))) * (1 - seat);
  const fwd = ease(Math.max(0, lead.p), T.strideSoft, T.strideMax), bwd = -ease(Math.max(0, -trail.p), 0.5, 0.8);
  const reachF = ease(Math.max(lead.reach, trail.reach, 0), 0.6, 0.9), reachB = -ease(Math.max(-lead.reach, -trail.reach, 0), 0.5, 0.8);
  for (const c of G.cs) {
    const { sx, fw } = c, near = sx * side;
    // striding: the front tents over the leading knee, the back over the trailing leg
    const wf = sstep(-0.7, 0.45, fw), wl = mix(T.farSide, 1, sstep(-0.9, 0.4, near));
    const front = fwd * wl * T.stride, back = bwd * mix(T.farSide, 1, sstep(-0.8, 0.5, -near)) * T.strideBack;
    let up = mix(back, front, wf);
    // below the knee the cloth falls, but stays clear of the feet
    const lowF = reachF * wl, lowB = reachB * mix(T.farSide, 1, sstep(-0.8, 0.5, -near));
    let low = mix(Math.min(up * 0.5, lowB * T.strideBack * 0.6), Math.max(up * T.fall, lowF * 0.8), wf);
    // sitting: over the lap and down from the knees
    const k = sstep(-1, 1, sx), sp = mix(R.p, L.p, k), sq = mix(R.q, L.q, k), ws = mix(T.seatBack, 1, sstep(-1, -0.1, fw));
    up = mix(up, sp * ws + T.seatLift * sstep(-0.3, 0.8, fw), seat); low = mix(low, mix(sq, sp, 0.1) * ws, seat);
    // knees apart spread the cloth sideways
    const leg = sx > 0 ? L : R, out = sx > 0 ? 1 : -1, spread = Math.abs(sx) * mix(0.8, T.seatSpread, seat);
    const roll = ease(Math.max(0, leg.roll * out), 0.4, 0.6) * out * spread, roll1 = mix(roll, leg.roll1 * spread, seat);
    c.drape[0].setFromAxisAngle(_X, -up).multiply(_r.setFromAxisAngle(_Z, roll));
    _r.copy(c.drape[0]).invert();
    for (let i = 1; i < c.drape.length; i++) {
      if (i === c.knee) c.drape[i].setFromAxisAngle(_X, -low).multiply(_r2.setFromAxisAngle(_Z, roll1)).premultiply(_r);
      else c.drape[i].identity();
    }
  }
}

// Legs hidden under a long skirt are skinned to stand-in bones. Their knees draw in toward the line
// from hip to ankle so they stay inside the cloth, and come back out for kicks.
export function tuckBones(def) {
  if (!def.tuck) return null;
  const has = new Set(def.bones.map(b => b[0])), out = [];
  for (const s of ['l', 'r']) {
    if (!['thigh_', 'shin_', 'foot_'].every(n => has.has(n + s))) return null;
    for (const n of ['thigh_', 'shin_']) { out.push(n + s); for (const h in def.helpers || {}) if (def.helpers[h].k === 'half' && def.helpers[h].src === n + s && has.has(h)) out.push(h); }
  }
  return out;
}
const _J = new THREE.Vector3(), _K = new THREE.Vector3(), _A = new THREE.Vector3(), _K2 = new THREE.Vector3(), _J2 = new THREE.Vector3(), _u0 = new THREE.Vector3(), _u1 = new THREE.Vector3();
const _M = new THREE.Matrix4(), _N = new THREE.Matrix4(), _S = new THREE.Matrix4(), _tq = new THREE.Quaternion(), _hq = new THREE.Quaternion(), _sq = new THREE.Quaternion();
// M maps rest offsets around `o0` onto a segment at `o1`: rotate by q after scaling `ax` along d0 and `rad` across it.
function segMatrix(M, o0, o1, q, d0, ax, rad) {
  const k = ax - rad, x = d0.x, y = d0.y, z = d0.z;
  _S.set(rad + k * x * x, k * x * y, k * x * z, 0, k * x * y, rad + k * y * y, k * y * z, 0, k * x * z, k * y * z, rad + k * z * z, 0, 0, 0, 0, 1);
  M.makeRotationFromQuaternion(q).multiply(_S).setPosition(o1);
  return M.multiply(_N.makeTranslation(-o0.x, -o0.y, -o0.z));
}
function makeTuck(G, B, helpers, names) {
  const rest = b => { const v = new THREE.Vector3(); for (let c = b; c && c.isBone; c = c.parent) v.add(c.position); return v; };
  const hips = G.legs[0].th.parent, h0 = rest(hips), list = [];
  for (const n of names) {
    const src = B[n], bone = new THREE.Bone(); bone.name = 'tuck_' + n; bone.matrixAutoUpdate = false;
    const w = rest(src); hips.add(bone);
    const key = helpers[n]?.src || n, leg = G.legs[key.endsWith('_l') ? 0 : 1];
    const it = { bone, src, leg, upper: key.startsWith('thigh'), half: helpers[n] ? (helpers[n].f ?? 0.5) : 0, r0: w.clone().sub(h0), w };
    bone.matrix.makeTranslation(it.r0.x, it.r0.y, it.r0.z); list.push(it);
  }
  for (const l of G.legs) { l.j0 = l.th.position.clone(); l.k0 = l.j0.clone().add(l.sh.position); l.a0 = l.k0.clone().add(l.ft.position); l.tuck = list.filter(i => i.leg === l); }
  return list;
}
function place(it, M) { it.bone.matrix.multiplyMatrices(M, _N.makeTranslation(it.r0.x, it.r0.y, it.r0.z)); it.bone.matrixWorldNeedsUpdate = true; }
function tuckLegs(G) {
  const T = TUNE.gown;
  for (const l of G.legs) {
    const t = 1 - l.out;
    _J.copy(l.th.position); _hq.copy(l.th.quaternion); _sq.multiplyQuaternions(_hq, l.sh.quaternion);
    _K.copy(l.sh.position).applyQuaternion(_hq).add(_J); _A.copy(l.ft.position).applyQuaternion(_sq).add(_K);
    // draw the knee in toward the chord and the top of the leg down toward the ankle
    _K2.lerpVectors(_J, _A, T.tuckKnee).lerp(_K, 1 - t * T.tuck);
    _J2.lerpVectors(_J, _K2, t * T.tuckTop);
    const slim = mix(1, T.tuckSlim, t);
    for (const it of l.tuck) {
      if (it.upper) {
        _u0.subVectors(l.k0, l.j0); const n0 = _u0.length(); _u0.divideScalar(n0); _u1.subVectors(_K2, _J2); const n1 = Math.max(1e-4, _u1.length()); _u1.normalize();
        _tq.setFromUnitVectors(_v.copy(_u0).applyQuaternion(_hq), _u1).multiply(_hq);
        if (it.half) { _tq.slerp(I, 1 - it.half); segMatrix(_M, it.r0, _J2, _tq, _u0, 1, slim); }
        else segMatrix(_M, it.r0, _J2, _tq, _u0, n1 / n0, slim);
      } else {
        _u0.subVectors(l.a0, l.k0); const n0 = _u0.length(); _u0.divideScalar(n0); _u1.subVectors(_A, _K2); const n1 = Math.max(1e-4, _u1.length()); _u1.normalize();
        _tq.setFromUnitVectors(_v.copy(_u0).applyQuaternion(_sq), _u1).multiply(_sq);
        if (it.half) { _r.multiplyQuaternions(_hq, _r2.slerpQuaternions(I, l.sh.quaternion, it.half)); _tq.slerpQuaternions(_r, _tq, t); segMatrix(_M, it.r0, _K2, _tq, _u0, 1, slim); }
        else segMatrix(_M, it.r0, _K2, _tq, _u0, n1 / n0, 1);
      }
      place(it, _M);
    }
  }
}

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
    this.gown = makeGown(this.chains, B);
    this.tuck = this.gown && o.tuck ? makeTuck(this.gown, B, helpers, o.tuck) : null;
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
    if (this.gown) { drapeGown(this.gown); if (this.tuck) tuckLegs(this.gown); }
    if (!live) { for (const c of this.chains) if (c.drape) { c.links.forEach((l, i) => l.bone.quaternion.copy(c.drape[i])); } else if (c.follow.length) { const f = c.follow[0]; c.links[0].bone.quaternion.slerpQuaternions(I, f.bone.quaternion, Math.min(1, f.w)); for (const l of c.links) if (l.own?.length) l.bone.quaternion.copy(l.own[0].bone.quaternion); } return; }
    root.updateMatrixWorld(true);
    const wp = _s.setFromMatrixPosition(root.matrixWorld), sc = root.matrixWorld.getMaxScaleOnAxis() || 1;
    const jump = wp.distanceTo(this.last); this.last.copy(wp);
    if (jump > TUNE.teleportM * Math.max(1, this.scale * sc * 0.6)) this.init = false;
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
      if (c.drape) _q2.copy(c.drape[0]);
      else if (c.follow.length) { let x = 0, y = 0, z = 0, ww = 1; for (const f of c.follow) { const q = f.bone.quaternion, s = q.w < 0 ? -f.w : f.w; x += q.x * s; y += q.y * s; z += q.z * s; ww += (Math.abs(q.w) - 1) * f.w; } _q2.set(x, y, z, ww).normalize(); }
      const pose = c.pose; // optional additive euler target [x,y,z]
      for (let i = 0; i < c.links.length; i++) {
        const l = c.links[i], b = l.bone, par = b.parent;
        b.quaternion.copy(i === 0 ? _q2 : I);
        if (c.drape) { if (i) b.quaternion.copy(c.drape[i]); }
        else if (l.own) { let x = 0, y = 0, z = 0, ww = 1; for (const f of l.own) { const q = f.bone.quaternion, s = q.w < 0 ? -f.w : f.w; x += q.x * s; y += q.y * s; z += q.z * s; ww += (Math.abs(q.w) - 1) * f.w; } b.quaternion.set(x, y, z, ww).normalize(); }
        if (pose) { _e.set(pose[0] * (i ? 0.6 : 1), pose[1] * (i ? 0.6 : 1), pose[2] * (i ? 0.6 : 1)); b.quaternion.multiply(_q.setFromEuler(_e)); }
        if (c.h.sway) { const s = c.h.sway * Math.sin(this.t * (c.h.hz || 1.5) * 6.283 - i * 0.7 + c.phase * (c.h.sync ? 0 : 1)); _q.setFromAxisAngle(_a.fromArray(c.h.axis || [0, 1, 0]), s); b.quaternion.multiply(_q); }
        b.updateMatrix(); b.matrixWorld.multiplyMatrices(par.matrixWorld, b.matrix);
        const head = _a.setFromMatrixPosition(b.matrixWorld), goal = l.goal.copy(l.tip).applyMatrix4(b.matrixWorld), len = l.len * sc;
        if (len < 1e-6) continue;
        const gdir = _b.subVectors(goal, head).normalize();
        if (c.h.plumb) {
          // hangs straight down whatever the limb does, leaning a little the way it was authored
          gdir.multiplyScalar(c.h.plumb).add(_c.set(0, -1, 0)).normalize(); goal.copy(head).addScaledVector(gdir, len);
        } else if (G > 0 && !c.drape) {
          // gravity restores the authored hang: rotate the goal by the tilt of the chain's parent away from upright
          _c.set(0, 1, 0).applyQuaternion(c.pq); _q.setFromUnitVectors(_c, _d.set(0, 1, 0)); _q2b.identity().slerp(_q, Math.min(1, G * (i ? 0.5 : 1)));
          gdir.applyQuaternion(_q2b); goal.copy(head).addScaledVector(gdir, len);
        }
        if (!this.init) { l.p.copy(goal); l.prev.copy(goal); l.v.set(0, 0, 0); }
        {
          const gv = this._gv.subVectors(goal, l.prev).multiplyScalar(dt > 1e-5 ? 1 / dt : 0); l.prev.copy(goal);
          if (gv.length() > TUNE.maxSpeed * 2) gv.setLength(TUNE.maxSpeed * 2);
          const kk = k * Math.max(0.4, 1 - i * 0.12), cc = damp * Math.sqrt(kk / k);
          for (let s = 0; s < steps; s++) {
            _c.subVectors(l.v, gv).multiplyScalar(-cc).addScaledVector(_d.subVectors(goal, l.p), kk);
            if (drag) { _c.addScaledVector(this.wind, gust * drag * (k * 0.02 + 2) * len * 4 * (0.7 + 0.3 * Math.sin(this.t * 9 + c.phase + i))); _c.addScaledVector(gv, -drag * kk * 0.12); }
            l.v.addScaledVector(_c, h);
            const sp = l.v.length(), mx = TUNE.maxSpeed * 2.5; if (sp > mx) l.v.multiplyScalar(mx / sp);
            l.p.addScaledVector(l.v, h);
            this.limit(l, head, gdir, len, c.drape ? TUNE.gownSwingRad : maxA);
          }
          if (c.col && !c.drape) for (const co of this.colliders) {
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
