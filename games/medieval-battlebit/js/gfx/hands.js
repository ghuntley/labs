// First-person arms and weapons, posed in camera space (-z is forward).
import { M, mTRS, mChild, mMul, mSpan, tp } from './mesh.js';
import { vmArm } from './models.js';
import { TEAM_LIN } from './pose.js';
import { clamp, lerp, damp } from '../../core/util.js';

const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
const easeIO = t => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
const sm = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const mixv = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
const nrm = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// Melee key: grip position, blade direction, and the direction the edge (model -z) faces.
const K = (p, d, e) => [...p, ...d, ...e];
function basis(o, k, s) {
  const y = nrm([k[3], k[4], k[5]]); const e = [k[6], k[7], k[8]];
  const x = nrm(cross(e, y)); // so that model -z faces e
  const z = cross(x, y);
  o[0] = x[0] * s; o[1] = y[0] * s; o[2] = z[0] * s; o[3] = k[0];
  o[4] = x[1] * s; o[5] = y[1] * s; o[6] = z[1] * s; o[7] = k[1];
  o[8] = x[2] * s; o[9] = y[2] * s; o[10] = z[2] * s; o[11] = k[2];
  return o;
}
const ONE = {
  s: 0.62,
  idle: K([0.3, -0.27, -0.62], [-0.28, 0.72, -0.62], [-0.5, -0.5, -0.6]),
  run: K([0.3, -0.32, -0.6], [-0.6, 0.45, -0.65], [-0.3, -0.8, -0.3]),
  guard: K([0.24, -0.16, -0.6], [-0.95, 0.3, -0.1], [0, 1, -0.3]),
  hold: K([0.36, -0.3, -0.55], [-0.1, 0.35, -0.95], [0, -1, 0]),
  cut: [
    [K([0.4, -0.1, -0.62], [0.45, 0.85, -0.1], [-0.8, -0.3, -0.5]), K([0.15, -0.2, -0.75], [-0.45, 0.45, -0.75], [-0.8, -0.6, 0.2]), K([-0.22, -0.32, -0.68], [-0.85, -0.05, -0.5], [0.3, -0.6, 0.7])],
    [K([-0.22, -0.12, -0.65], [-0.6, 0.75, -0.2], [0.8, -0.2, -0.5]), K([0.05, -0.2, -0.75], [0.4, 0.4, -0.8], [0.9, -0.4, 0.3]), K([0.42, -0.3, -0.66], [0.85, 0.0, -0.5], [-0.2, -0.6, 0.7])],
    [K([0.16, 0.06, -0.55], [0.05, 0.8, 0.6], [0, 0.6, -0.8]), K([0.1, -0.12, -0.72], [0, 0.45, -0.9], [0, -0.9, -0.45]), K([0.06, -0.36, -0.68], [-0.05, -0.35, -0.95], [0, -0.95, 0.35])],
  ],
};
const HEAVY = {
  s: 0.6, fore: 0.28,
  idle: K([0.3, -0.37, -0.68], [-0.3, 0.8, -0.5], [-0.6, -0.5, -0.6]),
  run: K([0.26, -0.38, -0.62], [-0.7, 0.55, -0.45], [-0.4, -0.8, -0.3]),
  guard: K([0.3, -0.2, -0.62], [-0.95, 0.3, -0.1], [0, 1, -0.3]),
  cut: [
    [K([0.45, -0.12, -0.6], [0.6, 0.75, 0.25], [-0.8, 0, -0.6]), K([0.15, -0.25, -0.72], [-0.45, 0.3, -0.85], [-0.85, -0.4, 0.3]), K([-0.22, -0.38, -0.66], [-0.9, -0.1, -0.4], [0.3, -0.5, 0.8])],
    [K([-0.25, -0.14, -0.62], [-0.7, 0.7, 0.1], [0.8, 0, -0.6]), K([0.08, -0.25, -0.72], [0.4, 0.3, -0.85], [0.9, -0.3, 0.3]), K([0.45, -0.36, -0.64], [0.9, -0.1, -0.4], [-0.2, -0.5, 0.8])],
    [K([0.15, -0.05, -0.6], [0, 0.85, 0.5], [0, 0.5, -0.85]), K([0.1, -0.2, -0.72], [0, 0.5, -0.85], [0, -0.85, -0.5]), K([0.08, -0.42, -0.7], [0, -0.2, -1], [0, -1, 0.2])],
  ],
};
const POLE = {
  s: 0.5, fore: 0.5,
  idle: K([0.32, -0.36, -0.55], [-0.2, 0.5, -0.84], [-0.9, 0.2, -0.2]),
  run: K([0.3, -0.38, -0.5], [-0.45, 0.35, -0.82], [-0.3, 0.9, 0.3]),
  guard: K([0.4, -0.25, -0.62], [-0.95, 0.3, -0.1], [0, 1, 0]),
  cut: [
    [K([0.34, -0.3, -0.25], [-0.12, 0.12, -1], [0, 1, 0]), K([0.22, -0.26, -0.6], [-0.14, 0.14, -1], [0, 1, 0]), K([0.14, -0.22, -0.95], [-0.14, 0.14, -1], [0, 1, 0])],
    [K([0.5, -0.3, -0.5], [0.5, 0.15, -0.85], [-0.85, 0, -0.5]), K([0.25, -0.3, -0.6], [-0.2, 0.12, -1], [-1, 0, 0.2]), K([-0.05, -0.32, -0.6], [-0.85, 0.05, -0.5], [-0.5, 0, 0.85])],
    [K([0.2, -0.2, -0.45], [-0.1, 0.9, -0.4], [0, 0.4, -0.9]), K([0.15, -0.28, -0.55], [-0.1, 0.4, -0.9], [0, -0.9, -0.4]), K([0.12, -0.4, -0.62], [-0.1, -0.1, -1], [0, -1, 0.1])],
  ],
};
const along = (A, Mid, B, t) => t < 0.5 ? mixv(A, Mid, t * 2) : mixv(Mid, B, t * 2 - 1);

const GUN = {
  crossbow: { hip: [0.22, -0.2, -0.58], ads: [0, -0.125, -0.52], fore: -0.3, s: 0.66 },
  repeater: { hip: [0.23, -0.22, -0.55], ads: [0.1, -0.2, -0.52], fore: -0.36, s: 0.64 },
  bombard: { hip: [0.23, -0.23, -0.56], ads: [0.12, -0.2, -0.52], fore: -0.3, s: 0.66 },
};

export class ViewModel {
  constructor(R, models) {
    this.R = R; this.models = models; this.b = {};
    for (const k of ['cam', 'base', 'w', 't', 'u', 'l', 'l2']) this[k] = M();
    this.reset();
  }
  reset() { Object.assign(this, { sway: [0, 0], bob: 0, bobK: 0, kick: 0, kv: 0, guardK: 0, runK: 0, lower: 0, land: 0, drawK: 0 }); }
  batch(k) { return this.b[k] ||= this.R.batch(k.startsWith('vm') ? vmArm(+k[2], k[3] === 'r' ? 1 : -1) : this.models[k], 2, { vm: true, cast: false }); }
  put(k, local, f = 0) { const c = this.col; this.batch(k).put(mMul(this.w, this.base, local), c[0], c[1], c[2], f); }
  // A forearm running from the hand back to an off-screen elbow.
  arm(side, h, elbow) {
    const s = side === 'r' ? 1 : -1, el = elbow || [s * 0.5, -0.62, -0.12];
    const z = nrm([el[0] - h[0], el[1] - h[1], el[2] - h[2]]), x = nrm(cross([0, 1, 0], z)), y = cross(z, x), k = 0.7, t = this.t;
    t[0] = x[0] * k; t[1] = y[0] * k; t[2] = z[0] * k * 1.3; t[3] = h[0]; t[4] = x[1] * k; t[5] = y[1] * k; t[6] = z[1] * k * 1.3; t[7] = h[1]; t[8] = x[2] * k; t[9] = y[2] * k; t[10] = z[2] * k * 1.3; t[11] = h[2];
    this.put(`vm${this.cls}${side}`, t);
  }
  line(a, b, w, c) { mSpan(this.t, a[0], a[1], a[2], b[0], b[1], b[2], w); mChild(this.t, this.t, 0, 0.5, 0); this.batch('cube').put(mMul(this.u, this.base, this.t), c[0], c[1], c[2], 0); }

  update(dt, p, look) {
    if (dt <= 0) return;
    this.sway[0] += (clamp(look[0] * 1.5, -0.05, 0.05) - this.sway[0]) * damp(10, dt);
    this.sway[1] += (clamp(look[1] * 1.5, -0.05, 0.05) - this.sway[1]) * damp(10, dt);
    const sp = Math.hypot(p.vx, p.vz), k = p.grounded ? clamp(sp / 7, 0, 1.2) : 0;
    this.bobK += (k - this.bobK) * damp(8, dt); this.bob += dt * (4 + sp * 1.1);
    if (p.recoil > 0) { this.kv += p.recoil * 9; this.kick += p.recoil * 0.5; p.recoil = 0; }
    const n = Math.ceil(dt / 0.008);
    for (let i = 0; i < n; i++) { this.kv += (-this.kick * 260 - this.kv * 24) * dt / n; this.kick = clamp(this.kick + this.kv * dt / n, -0.5, 1.5); }
    this.guardK += ((p.guard || p.chargeT > 0 ? 1 : 0) - this.guardK) * damp(22, dt);
    this.runK += ((p.sprinting && !p.swing ? 1 : 0) - this.runK) * damp(9, dt);
    this.lower += ((p.chan ? 1 : 0) - this.lower) * damp(14, dt);
    this.drawK += ((p.drawing ? 1 : 0) - this.drawK) * damp(p.drawing ? 18 : 8, dt);
    this.land *= Math.exp(-10 * dt);
  }

  draw(p, cam, team, motion = 1) {
    const W = p.W, C = p.C, L = this.l; this.cls = p.cls; this.col = TEAM_LIN[team];
    mTRS(this.cam, cam.x, cam.y, cam.z, cam.yaw, cam.pitch, cam.roll || 0);
    const ads = sm(p.ads), free = (1 - ads * 0.85) * motion;
    const at = (x, y, z) => tp(L, x, y, z, [0, 0, 0]);

    if (p.chan) {
      const o = Math.sin(p.chan.t * 16) * 0.035, y = -0.24 - (1 - this.lower) * 0.3;
      mChild(this.base, this.cam, 0, 0, 0);
      this.arm('r', [0.09 + o, y, -0.55]); this.arm('l', [-0.09 - o, y - 0.02, -0.57]);
      if (p.chan.kind === 'bandage') this.batch('cube').put(mMul(this.u, this.base, mTRS(L, o, y + 0.05, -0.56, 0, p.chan.t * 9, 0, 0.1, 0.06, 0.06)), 0.9, 0.88, 0.8, 0);
      return;
    }
    if (p.tossT > 0.1 || p.castT > 0.1) {
      const k = ease(p.tossT > 0.1 ? 1 - (p.tossT - 0.1) / 0.3 : 1 - (p.castT - 0.1) / 0.35);
      mChild(this.base, this.cam, 0, 0, 0);
      this.arm('l', mixv([-0.4, -0.12, -0.4], [-0.12, -0.2 - k * k * 0.25, -0.8], k));
    }
    const bx = Math.sin(this.bob) * 0.012 * this.bobK * free, by = -Math.abs(Math.cos(this.bob)) * 0.014 * this.bobK * free + Math.sin(p.time * 1.6) * 0.003 * free;
    const busy = Math.max(p.tossT > 0 ? Math.sin(clamp(p.tossT / 0.4, 0, 1) * Math.PI) : 0, p.castT > 0 ? Math.sin(clamp(p.castT / 0.45, 0, 1) * Math.PI) : 0);
    const raise = Math.max(clamp(p.swapT / 0.22, 0, 1), busy * 0.8);
    // narrow screens pull the hands inward
    const narrow = clamp(this.R.cw / this.R.ch / 1.6, 0.55, 1);
    const pull = (1 - narrow) * (1 - ads);
    mChild(this.base, this.cam, bx - this.sway[0] * 0.5 * free - (W.kind === 'melee' || W.id === 'longbow' ? 0 : pull * 0.1), by - this.sway[1] * 0.4 * free - raise * 0.3 - this.land * 0.05, 0, this.sway[0] * free, -raise * 0.5, -bx * 1.5);

    if (W.kind === 'melee') {
      const S = W.id === 'hammer' ? HEAVY : W.id === 'halberd' ? POLE : ONE, knight = W.id === 'sword';
      let q = mixv(mixv(S.idle, S.run, this.runK), knight ? S.hold : S.guard, this.guardK);
      const s = p.swing;
      if (s) {
        const [A, Mid, B] = S.cut[s.n % 3], wind = Math.max(0.05, W.windS) , act = W.heavy ? 0.14 : 0.11, hold = 0.07, t = s.t - wind;
        if (t < 0) q = mixv(q, A, 0.35 + 0.65 * ease(s.t / wind));
        else if (t < act + hold) q = along(A, Mid, B, ease(t / act) * 0.6 + clamp(t / act, 0, 1) * 0.4);
        else q = mixv(B, q, easeIO((t - act - hold) / Math.max(0.08, W.recS - act - hold)));
      }
      const sc = W.id === 'seax' ? 0.85 : W.id === 'mace' ? 0.72 : S.s;
      basis(L, q, sc);
      // swords carry their edge on model x; roll the flat toward the eye a little
      this.put('w_' + W.id, W.id === 'sword' ? mChild(this.l2, L, 0, 0, 0, 1.0, 0, 0) : W.id === 'seax' ? mChild(this.l2, L, 0, 0, 0, 0.6, 0, 0) : L);
      this.arm('r', at(0, -0.02, 0));
      if (S.fore && busy <= 0) this.arm('l', at(0, S.fore, 0), [-0.25, -0.7, -0.3]);
      if (knight && busy <= 0) {
        const g = this.guardK, ch = p.chargeT > 0 ? 1 : 0, dip = s ? 0.05 : 0;
        const h = mixv([-0.42, -0.34 - dip - this.runK * 0.03, -0.7], [-0.17 + ch * 0.12, -0.25 + ch * 0.05, -0.66 - ch * 0.1], g);
        // turn the face partly toward the eye so the heraldry reads
        mTRS(L, h[0], h[1], h[2], lerp(-1.9, -2.6, g), lerp(0.15, 0.05, g), lerp(-0.15, 0, g), team ? 0.56 : 0.55);
        this.put(team ? 'w_shield2' : 'w_shield', L);
      }
      return;
    }

    const kick = this.kick, ammo = p.ammo[p.slot];
    if (W.id === 'longbow') {
      const d = ease(p.draw), up = Math.max(ads, this.drawK), rel = p.sinceShot < 0.35 ? Math.sin(p.sinceShot / 0.35 * Math.PI) : 0;
      const shake = p.draw >= 1 ? Math.sin(p.time * 40) * 0.0012 * motion : 0;
      mTRS(L, lerp(-0.22, -0.075, up) + shake, lerp(-0.2, -0.1, up) - this.runK * 0.06, lerp(-0.72, -0.8, up) - rel * 0.04, lerp(-0.2, 0.02, up), rel * 0.12 - this.runK * 0.3, lerp(-0.8, -0.32, up), 0.62);
      this.put('w_longbow', L);
      this.arm('l', at(0, -0.02, 0), [-0.5, -0.62, -0.4]);
      const pull = 0.17 + d * 0.36, top = at(0, 0.76, 0.16), bot = at(0, -0.76, 0.16), nock = at(0, 0.02, pull);
      this.line(top, nock, 0.004, [0.85, 0.82, 0.72]); this.line(bot, nock, 0.004, [0.85, 0.82, 0.72]);
      if (p.reloadT <= 0 && ammo.mag > 0) {
        this.put('v_arrow', mChild(this.l2, L, 0.045, 0.09, pull - 0.6, 0, 0, 0, 1, 1, 1.2));
        if (up > 0.3 && d < 0.75) this.arm('r', [nock[0] + 0.03, nock[1] - 0.06 - (1 - up) * 0.3 - d * 0.15, nock[2] + 0.05], [0.5, -0.6, 0]);
      }
      return;
    }
    if (W.id === 'axes') {
      const k = Math.min(1, p.sinceShot / 0.45);
      if (k < 0.5) { this.arm('r', mixv([0.3, -0.02, -0.45], [0.05, -0.5, -0.75], ease(k / 0.4))); return; }
      const dn = 1 - sm((k - 0.5) / 0.5);
      if (ammo.mag > 0) { basis(L, K([0.28, -0.28 - dn * 0.3 + ads * 0.1, -0.62], [-0.25, 0.9, -0.3 + ads * 0.6], [-0.8, 0, -0.6]), 0.85); this.put('w_axes', L); this.arm('r', at(0, 0, 0)); }
      return;
    }
    const G = GUN[W.id]; if (!G) return;
    const pos = mixv(G.hip, G.ads, ads);
    let rx = 0.02 + kick * 0.1, ry = lerp(0.1, W.id === 'crossbow' ? 0 : 0.06, ads), rz = lerp(0.05, 0, ads);
    pos[2] += kick * 0.06;
    ry += this.runK * 0.55; rx -= this.runK * 0.2; rz += this.runK * 0.25; pos[0] -= this.runK * 0.05; pos[1] -= this.runK * 0.04;
    let fore = [0, -0.07, G.fore];
    if (p.reloadT > 0) {
      const u = clamp(1 - p.reloadT / p.reloadDur, 0, 1), hold = sm(u / 0.2) * sm((1 - u) / 0.22);
      if (W.id === 'crossbow') { rx -= hold * 0.55; rz += hold * 0.35; pos[0] -= hold * 0.08; pos[1] += hold * 0.03; fore = [0, lerp(-0.07, 0.1, hold), lerp(G.fore, lerp(-0.5, -0.18, sm((u - 0.25) / 0.45)), hold)]; }
      else if (W.id === 'repeater') { rz -= hold * 0.6; rx += hold * 0.25; pos[1] -= hold * 0.03; pos[0] -= hold * 0.06; fore = [0, lerp(-0.07, 0.3 + Math.abs(Math.sin(u * 9)) * 0.08, hold), -0.3]; }
      else { rx += hold * 0.4; ry += hold * 0.5; pos[1] -= hold * 0.1; pos[0] += hold * 0.04; fore = [0, lerp(-0.07, 0.06, hold), lerp(G.fore, -0.76 + Math.sin(u * 16) * 0.06, hold)]; }
    }
    mTRS(L, pos[0], pos[1], pos[2], ry, rx, rz, G.s);
    this.put('w_' + W.id, L);
    if (W.id === 'crossbow' && ammo.mag > 0) this.put('v_bolt', mChild(this.l2, L, 0, 0.075, -0.45, 0, 0, 0, 1));
    this.arm('r', at(0.01, -0.09, 0.1), [0.5, -0.6, 0]);
    if (busy <= 0) this.arm('l', at(fore[0] - 0.02, fore[1], fore[2]), [-0.2, -0.68, -0.35]);
  }
}
