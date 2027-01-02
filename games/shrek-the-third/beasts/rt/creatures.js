// Solvers for non-biped bodies. They read the same pose vector the biped clips write and reinterpret it,
// so every clip means something on every body. Creature-specific clips override where it matters.
import * as THREE from '../../vendor/three.module.min.js';
import { C, SIDE } from './pose.js';
import { Limb, V3 } from './skel.js';
import { clamp, lerp, sm, sin, cos, PI, TAU, abs } from './clipkit.js';
import { stepCycle } from './gait.js';
import { commonExtras, driveCommon } from './rigs.js';
import { QCLIPS } from './clips/quad.js';

const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), q3 = new THREE.Quaternion(), e1 = new THREE.Euler(), t1 = V3(), t2 = V3(), t3 = V3(), pole = V3(), X = V3(1, 0, 0);
const LEGS = [['FL', 'frontUpperL', 'frontLowerL', 'frontFootL', 1, 1], ['FR', 'frontUpperR', 'frontLowerR', 'frontFootR', -1, 1], ['BL', 'backUpperL', 'backLowerL', 'backFootL', 1, 0], ['BR', 'backUpperR', 'backLowerR', 'backFootR', -1, 0]];
export class QuadRig {
  constructor(S, info, fig) {
    this.S = S; this.I = info; this.kind = 'quad'; this.fig = fig; this.style = info.style || {};
    const i = n => S.i(n);
    Object.assign(this, { hips: i('hips'), spine: i('spine'), chest: i('chest'), neck: i('neck'), neck2: i('neck2'), head: i('head') });
    this.L = info.legLen; this.A = info.legLen; this.H = info.height; this.len = info.bodyLen; this.wide = 0.3; this.girth = info.girth; this.depth = info.depth; this.midX = -0.3; this.clear = 0.15;
    this.hipRest = S.rest[this.hips].clone(); this.ank = 0.1; this.headR = info.headR; this.faceC = V3(...info.faceC); this.sh = V3(0.2, 1, 0);
    this.legs = LEGS.map(([n, a, b, c, k, front]) => { const ia = i(a), ib = i(b), ic = i(c); if (ia < 0) return null;
      // bend direction from the rest pose
      const mid = S.rest[ib].clone().sub(S.rest[ia]), end = S.rest[ic].clone().sub(S.rest[ia]).normalize(); mid.addScaledVector(end, -mid.dot(end));
      const bend = mid.length() > this.L * 0.02 ? mid.normalize() : V3(0, 0, front ? 1 : -1); if (info.bend) bend.set(...info.bend[front ? 0 : 1]).setX(info.bend[front ? 0 : 1][0] * k);
      return { n, k, front, limb: new Limb(S, a, b, c, bend), bend: bend.clone(), off: V3(), pitch: 0 }; }).filter(Boolean);
    this.leg = Object.fromEntries(this.legs.map(l => [l.n, l]));
    this.ground = {}; this.groundKeys = this.legs.map(l => l.n); for (const l of this.legs) this.ground[l.n] = 0;
    this.wings = ['L', 'R'].map((s, j) => ({ k: j ? -1 : 1, b: [1, 2, 3].map(n => i(`wing${n}${s}`)) })).filter(w => w.b[0] >= 0);
    this.flies = this.wings.length > 0; this.noHands = true; this.lookMax = 1.3;
    this.side = { L: {}, R: {} };
    commonExtras(this, S, info);
    this.g = { w: 0, phase: 0, stride: 1, duty: 0.6, run: 0, dx: 0, dz: 1, lift: 0.2 };
    this.fidgets = info.fidgets || ['_look', '_qshake', '_qgraze', '_look', '_qstamp'];
    this.wingPh = 0; this.flyW = 0;
  }
  // Biped anchors are meaningless here; return something harmless.
  at(s, where, x = 0, y = 0, z = 0) { return [0.2 + x * 0.3, -0.4 + y * 0.3, 0.4 + z * 0.3]; }
  clip(name) { const own = this.I.clips; return (own && QCLIPS[own + ':' + name]) || QCLIPS[(this.I.family || 'quad') + ':' + name] || QCLIPS[name] || null; }
  footRest(k, P, out) { const l = this.leg[k], r = this.S.rest[l.limb.c]; return out.set(r.x, 0, r.z); }
  eyeLocal(out) { return this._eye ? out.copy(this._eye) : out.set(0, this.I.eyeY, this.I.eyeZ); }

  locomote(P, gs, st, c) {
    const L = this.L * (this.scaleW || 1), v = gs.speed / L, sty = this.style, G = gs.G || {};
    const run = G.noRun || G.sneak ? 0 : Math.max(sm(2.2, 4.5, v), G.run ? sm(0.8, 2, v) : 0), gal = sm(5, 8, v);
    let stride = lerp(1.7 * (Math.max(v, 0.3) / 1.8) ** 0.5, 3.6 * (Math.max(v, 1) / 6) ** 0.5, run) * (sty.stride || 1) * (G.stride || 1);
    let cad = v / stride; const maxC = (sty.cadence || 3.6) * clamp(Math.sqrt(0.8 / L), 0.6, 1.8); if (cad > maxC) { cad = maxC; stride = v / cad; }
    let duty = lerp(0.62, 0.36, run); const span = (sty.span || 1.25); if (stride * duty > span) duty = Math.max(0.2, span / stride);
    st.phase = (st.phase + gs.dt * cad) % 1;
    Object.assign(this.g, { phase: st.phase, stride, duty, run, gal, dx: gs.dx, dz: gs.dz, v, sneak: G.sneak || G.crouch ? 1 : 0, panic: G.panic ? 1 : 0 });
    P[C.gaitW] = 1; if (G.panic) { P[C.jaw] = 0.6; c.face = 'fear'; }
    if (this.flies && (this.I.alwaysFly || (this.I.flyRun && v > 3))) { P[C.wing] = 1; P[C.flap] = 1; }
  }
  talk(P, f, k, beat, t, glide) {
    P[C.qHead] += beat * 0.14 * k + ({ grand: -0.12, sad: 0.2, angry: 0.08, wonder: -0.1 }[f] || 0) * k;
    P[C.qNeck] += ({ angry: 0.2, fear: -0.15, grand: -0.15, sad: 0.25, hush: 0.3, warm: 0.1, sly: 0.15, meek: 0.15 }[f] || 0.04) * k + beat * 0.05 * k;
    P[C.qNeckY] += (glide(1) - 0.5) * 0.35 * k * (f === 'fear' ? 1.8 : 1);
    P[C.qTilt] += ((glide(2) - 0.5) * 0.25 + (f === 'warm' || f === 'wonder' || f === 'sly' ? 0.15 : 0)) * k;
    P[C.qZ] += ({ angry: 0.08, fear: -0.1, hush: 0.08 }[f] || 0) * k;
    if (f === 'open' || f === 'grand') { P[C.qY] += beat * 0.05 * k; P[C.tailUp] = 0.6 * k; }
    if (f === 'angry') P[C.qStamp] = beat * k;
    if (f === 'fear' || f === 'sad') P[C.tailUp] = -0.6 * k;
    if ((f === 'open' || f === 'grand' || f === 'sly') && glide(7) > 0.55) { P[C.qPawR] = Math.max(P[C.qPawR], 0.5 * k); }
  }

  solve(P, o = {}) {
    const S = this.S, L = this.L, I = this.I, g = this.g, fig = o.fig, dt = o.dt || 0, t = fig ? fig.t : 0;
    const gw = P[C.gaitW] * (1 - clamp(P[C.air]));
    // ---- interpret biped channels
    const sit = P[C.seatK];
    const raw = P[C.qRaw];
    const fly = this.flies ? clamp(Math.max(P[C.wing], I.alwaysFly ? 1 : 0)) : 0;
    let by = 0, bz = 0, bx = 0, pitch = 0, roll = 0, yaw = P[C.spin] + P[C.gry] * (raw ? 1 : 0.5), rear = P[C.qRear];
    const bip = 1 - clamp(raw), add = Math.max(bip, 0.6); // reinterpretation; additive layers always apply
    {
      const lieK = sm(0.6, 1.3, abs(P[C.grx])) * (abs(P[C.grx]) < 2.2 && P[C.gy] < 0.3 ? 1 : 0) ;
      const free = 1 - lieK;
      by += P[C.hy] * 0.55 * (1 - sit) * add + (Math.max(0, P[C.gy]) * 0.8 * free - (P[C.gy] < 0 && !lieK ? -P[C.gy] * 0.3 : 0)) * bip;
      bz += P[C.hz] * 0.8 * add + P[C.gz] * 0.5 * free * bip; bx += (P[C.hx] + P[C.gx] * 0.5) * 0.6 * bip;
      pitch += (P[C.hrx] * bip + P[C.sx] * add) * 0.35 * (1 - sit);
      if (abs(P[C.grx]) >= 2.2 || (P[C.gy] >= 0.3)) pitch += P[C.grx] * bip; else pitch += P[C.grx] * 0.25 * free * bip;
      roll += P[C.grz] * 0.6 * add + P[C.hrz] * 0.5 * bip; yaw += P[C.hry] * 0.4 * bip;
      this._lie = lieK * bip * (I.noLie ? 0 : 1); this._lieFront = P[C.grx] > 0; this._sit = sit * bip;
    }
    by += P[C.qY]; bz += P[C.qZ]; bx += P[C.qX]; pitch += P[C.qPitch]; roll += P[C.qRoll];
    const lie = Math.max(this._lie, P[C.qLie]), sitK = Math.max(this._sit, P[C.qSit]) * (I.noSit ? 0.3 : 1);
    // sitting: haunches down, chest up
    rear += sitK * (I.sitA ?? 0.55); by -= sitK * (I.sitDrop ?? 0.42);
    // lying: on the belly (loaf) or rolled on the side when knocked out
    const sideLie = lie * (P[C.qLie] > 0 ? 0 : this._lieFront ? 0 : 1);
    by -= lie * (1 - (I.depth / L) * 0.95) * 0.92 ; roll += sideLie * 1.35 * (I.sideLie ?? 1);
    if (sideLie) by -= sideLie * 0.05;
    // gait body motion
    const ph = g.phase * TAU, run = g.run * gw;
    if (gw > 0) { by += (lerp(0.015, 0.07, g.run) * sin(ph * (g.run > 0.5 ? 1 : 2)) - 0.03 - g.run * 0.05 - (g.sneak || 0) * 0.25) * gw; pitch += sin(ph + 1) * 0.09 * run + (g.sneak || 0) * 0.05 * gw; roll += sin(ph) * 0.025 * gw * (this.style.roll || 1); }
    // flight bob
    this.wingPh += dt * (I.flapHz || 3) * (0.6 + 0.6 * Math.max(P[C.flap], fly > 0 ? 0.8 : 0)) * TAU * (P[C.flap] > 0 || fly > 0.3 ? 1 : 0);
    const fl = sin(this.wingPh); if (fly > 0) { by += -cos(this.wingPh) * 0.06 * fly * (I.flyBob ?? 1) + (I.hover || 0) * fly; pitch += (I.flyPitch || 0) * fly; }

    // ---- body transform. pivot between the hips and the chest; rearing pivots on the hind feet.
    const hb = this.hips, piv = t3.set(0, this.hipRest.y, this.hipRest.z + this.len * 0.5 * (1 - clamp(rear * 3)) );
    if (rear < 0) piv.z = this.hipRest.z + this.len * clamp(-rear * 3 + 0.5, 0.5, 1);
    e1.set(pitch - rear, yaw, roll, 'YXZ'); q1.setFromEuler(e1);
    const gq = (this._gq ||= new THREE.Quaternion()).copy(q1), gp = (this._gp ||= V3()).copy(piv), go = (this._go ||= V3()).set(bx * L, by * L, bz * L);
    S.p[hb].copy(this.hipRest).sub(gp).applyQuaternion(gq).add(gp).add(go); S.q[hb].copy(gq); S.fk(hb);
    // spine flex
    const flex = P[C.qArch] + (g.run > 0 ? sin(ph + 0.5) * 0.1 * run : 0) + P[C.cx] * 0.3 * add, bendY = (P[C.sy] + P[C.cy]) * 0.35 * add + P[C.qBend] + (this.lookYaw || 0) * 0.12;
    const breath = (fig?.breath || 0) * 0.01;
    S.rot(this.spine, flex * 0.5 + breath, bendY * 0.5, P[C.sz] * 0.3 * add); S.fk(this.spine); S.rot(this.chest, -flex * 0.5 + (P[C.qChest]), bendY * 0.5, 0); S.fk(this.chest);
    // neck and head; counter the body pitch to keep the head level
    const level = -(pitch - rear) * (abs(pitch) > 1.2 ? 0 : 0.6) * (1 - lie);
    const ly = (this.lookYaw || 0) * 0.88, lp = this.lookPitch || 0;
    const nodG = gw * sin(ph * 2 + 0.5) * lerp(0.06, 0.1, g.run);
    const np = P[C.qNeck] + (P[C.sx] * 0.5 + P[C.nx] * 0.45) * add + lp * 0.5 + level * 0.6 + nodG + (g.sneak || 0) * 0.4 * gw + run * 0.25 - Math.max(0, P[C.shrugL]) * 0.5 * bip;
    const ny = clamp(P[C.qNeckY] + P[C.ny] * 0.9 * add + ly, -1.6, 1.6), hp = P[C.qHead] + P[C.nx] * 0.5 * add + lp * 0.5 + level * 0.4 - run * 0.2 - (g.sneak || 0) * 0.3 * gw, hr = P[C.qTilt] + (P[C.nz] + P[C.sz] * 0.5) * add;
    const n2 = this.neck2 >= 0;
    S.rot(this.neck, np * (n2 ? 0.55 : 1), ny * 0.35, 0); S.fk(this.neck);
    if (n2) { S.rot(this.neck2, np * 0.45, ny * 0.3, hr * 0.3); S.fk(this.neck2); }
    S.rot(this.head, hp, ny * (n2 ? 0.35 : 0.65), hr * 0.7); S.fk(this.head);
    (this._eye ||= V3()); S.point(this.head, this._eyeR ||= V3(0, I.eyeY, I.eyeZ), this._eye);

    // ---- legs
    const air = clamp(Math.max(P[C.qAir], bip * P[C.air] * (1 - this._lie) * (P[C.gy] > 0.05 || abs(P[C.grx]) > 2 ? 1 : 0), fly * (I.flyLegs ?? 1), lie));
    const sc = this._sc ||= {};
    if (o.drop) { S.p[hb].y -= o.drop * 0.6; S.fk(hb); S.fk(this.spine); S.fk(this.chest); S.fk(this.neck); if (n2) S.fk(this.neck2); S.fk(this.head); }
    for (const l of this.legs) {
      const rest = S.rest[l.limb.c], ch = SIDE[l.k > 0 ? 'L' : 'R'], s = l.k > 0 ? 'L' : 'R';
      let ox = 0, oy = 0, oz = 0, fpitch = 0;
      if (gw > 0) {
        // walk: BL, FL, BR, FR ; trot: diagonal pairs ; gallop: rotary
        const i4 = (l.front ? 0 : 2) + (l.k > 0 ? 0 : 1);
        const offW = [0.25, 0.75, 0, 0.5][i4], offT = [0, 0.5, 0.5, 0][i4], offG = (I.hop ? [0.5, 0.55, 0, 0.05] : [0.55, 0.45, 0.1, 0])[i4];
        let off = g.run < 0.5 ? (g.v > 2.6 || I.trot ? offT : offW) : g.gal > 0.5 || I.hop ? offG : offT; if (I.hop && g.v > 1) off = offG;
        stepCycle(g.phase + off, g.duty, sc); const tr = g.stride * g.duty * sc.a;
        oz += tr * g.dz * gw; ox += tr * g.dx * gw; oy += sc.lift * lerp(0.16, 0.38, g.run) * (this.style.lift || 1) * gw * clamp(g.v / 1.5, 0.3, 1);
        fpitch += (sc.sw >= 0 ? sin(sc.sw * PI) * lerp(0.6, 1.3, g.run) : 0) * gw;
      }
      // explicit quadruped channels
      const pre = l.front ? 'qF' : 'qB'; ox += P[C[pre + 'x' + s]] * l.k; oy += P[C[pre + 'y' + s]]; oz += P[C[pre + 'z' + s]];
      if (l.front) { const paw = P[C['qPaw' + s]]; oy += paw * 0.45; oz += paw * 0.3; fpitch += paw * 0.8;
        // biped arm raises become front-leg lifts; biped steps shuffle
        if (bip > 0 && !I.noPaws) { const up = clamp((P[ch.ay] + 0.55) * 1.1) * clamp(1 - gw) * (1 - sitK * 0.5) * (1 - lie), fw = clamp(P[ch.az] - 0.45) ; const amt = Math.max(up, fw * 1.2 * (1 - gw)) * bip * (I.pawK ?? 0.8) * (1 - sitK);
          oy += amt * 0.5; oz += amt * (0.25 + fw * 0.5); ox += clamp(P[ch.ax] - 0.3, -0.3, 0.6) * amt * 0.4 * l.k; fpitch += amt; }
        oz += sitK * -0.05; }
      else { if (bip > 0) { oy += Math.max(0, P[ch.fy]) * 0.6 * bip * (1 - sitK) * (1 - gw); oz += P[ch.fz] * 0.5 * bip * (1 - sitK) * (1 - gw); } oz += sitK * (I.sitZ ?? 0.45); ox += sitK * 0.12 * l.k; }
      if (P[C.qStamp] && l.n === 'FR') oy += P[C.qStamp] * 0.25;
      t1.set(rest.x + ox * L, rest.y + oy * L + (this.ground[l.n] || 0) * (1 - air), rest.z + oz * L);
      // large body turns carry planted feet around
      if (abs(P[C.spin]) > 0.001) { q3.setFromAxisAngle(Y_, P[C.spin]); t1.applyQuaternion(q3); }
      const legAir = Math.max(air, l.front ? sm(0.25, 0.6, rear - sitK * (I.sitA ?? 0.55)) : sm(0.15, 0.4, -rear));
      if (legAir > 0) {
        // tucked / dangling relative to the body
        const tuck = Math.max(fly, lie * (1 - sideLie * 0.7), P[C.qTuck]) ;
        const dangle = sin(t * 9 + (l.k > 0 ? 0 : 2) + (l.front ? 0 : 1)) * 0.12 * (1 - lie) * (1 - fly * 0.7);
        t2.set(rest.x + ox * L, rest.y + (oy + lerp(0.12, l.front ? 0.55 : 0.5, tuck) * (I.tuckK ?? 1)) * L, rest.z + (oz + dangle + (l.front ? lerp(0.1, -0.15, tuck) : lerp(-0.1, fly > 0.5 ? -0.45 : 0.3, tuck)) + sideLie * (l.front ? 0.15 : -0.15)) * L);
        if (fly > 0.5 && l.front) t2.z -= 0.1 * L;
        const par = l.front ? this.chest : this.hips; S.point(par, t2, t2); t1.lerp(t2, legAir); fpitch += legAir * 0.6;
      }
      pole.copy(l.bend).applyQuaternion(gq);
      l.limb.solve(t1, pole, 0.02);
      q2.setFromAxisAngle(X, fpitch * (l.front ? 1 : 0.8)); q3.identity().slerp(gq, Math.max(legAir, 0)); if (legAir < 1 && P[C.spin]) q3.setFromAxisAngle(Y_, P[C.spin]).slerp(gq, legAir);
      S.setW(l.limb.c, q1.multiplyQuaternions(q3, q2));
    }
    // ---- wings
    for (const w of this.wings) {
      const open = clamp(Math.max(P[C.wing], fly)), k = w.k, amp = (I.flapA ?? 0.7) * clamp(0.35 + P[C.flap]) * open, fold = 1 - open, W_ = I.wingFold || [1.15, 0.75, 0.9, -1.9, 2.3];
      const a1 = fl * amp, a2 = sin(this.wingPh - 0.9) * amp * 0.4 - 0.1 * open, a3 = sin(this.wingPh - 1.6) * amp * 0.4 - 0.1 * open;
      // folded: sweep back, roll the membrane down the flank, zig-zag the joints
      e1.set(W_[2] * fold, k * (W_[0] * fold + (I.wingSweep || 0.15) * open), k * (a1 + 0.05 * open + W_[1] * fold), 'YZX'); S.q[w.b[0]].setFromEuler(e1);
      if (w.b[1] >= 0) { e1.set(0, k * W_[3] * fold, k * a2, 'YZX'); S.q[w.b[1]].setFromEuler(e1); }
      if (w.b[2] >= 0) { e1.set(0, k * W_[4] * fold, k * a3, 'YZX'); S.q[w.b[2]].setFromEuler(e1); }
      if (I.wingScale) { const s = lerp(I.wingScale, 1, open); S.scale(w.b[0], s, s, s); }
    }
  }
  post(P, fig, dt, a) { driveCommon(this, this.S, P, fig, dt); if (this.I.extra) for (const fn of this.I.extra) fn(this, this.S, P, fig, dt, a); }
}
const Y_ = V3(0, 1, 0);

export function makeCreatureRig(S, info, fig) {
  if (info.rig === 'bird') return new BirdRig(S, info, fig);
  if (info.rig === 'hopper') return new HopRig(S, info, fig);
  return new QuadRig(S, info, fig);
}
class BirdRig extends QuadRig {}
class HopRig extends QuadRig {}
