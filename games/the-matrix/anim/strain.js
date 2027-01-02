// A body being torn apart from inside. While an actor holds the `cracks` body effect it is drawn
// into a held pose: arms flung wide, chest forward, head a little back, trembling. Mixed into Animator.
import { clamp, smooth, damp, noise, qeuler, qmul, qnlerp } from './math.js';
import { CH, CHEST, UCHEST, NECK, HEAD } from './skeleton.js';
import { TUNE as T } from './tuning.js';
import { isLow } from './context.js';

const _q = new Float64Array(4);
// Convulsions give way gradually as the cracks spread.
const THROES = /^(spasm|electrocute|struggle)/;
// Clips borrowed to stand in for this pose.
const STANDIN = /^(burst_out|power_up|startle|recoil)$/;

export const strain = {
  // How far into the pose this actor should be.
  strainGoal(a, act) {
    const v = a.fx ? +a.fx.cracks || 0 : 0;
    if (!(v > 0) || !T.strain || this.moving || a.mode === 'fly' || a.ragdoll || isLow(this.posture) || this.full) return 0;
    const c = this.actClip;
    if (!c || !act) return 1;
    const own = a.f && act.seq === a.f.seq;
    if (THROES.test(c.name)) {
      if (c.m.kind) return 0;
      // combat tears through a body in about a second; a struggle the player drives takes longer
      const from = own ? T.strainFromFast : T.strainFrom, to = own ? T.strainFullFast : T.strainFull;
      return smooth((v - from) / (to - from));
    }
    if (STANDIN.test(c.name) || this.actMode !== 'full') return 1;
    return 0;
  },

  // Lay the pose over the evaluated one. Returns true when it has taken over.
  strainOver(dt, a, act, P) {
    if (!(a.fx?.cracks > 0) && !(this.strainW > 0)) { this.strainOn = false; return false; }
    const c = this.clip('torn'); if (!c) return false;
    const goal = this.strainGoal(a, act);
    let w = this.strainW || 0;
    if (this.fresh) w = goal;
    else w += clamp(goal - w, -dt / T.strainOutSec, dt / T.strainInSec);
    if (w > 0 && !(this.strainW > 0)) this.strainT = 0;
    this.strainW = w; this.strainT = (this.strainT || 0) + dt;
    if (w <= 0) { this.strainOn = false; return false; }
    const S = c.sample(this.strainT, this.tmp3), k = smooth(w);
    // the arms are thrown open ahead of the body
    if (k >= 1) P.copy(S);
    else {
      P.blend(S, k);
      const lead = smooth(w * 1.5);
      if (lead > k) { const x = (lead - k) / (1 - k); for (let b = 6; b < 14; b++) qnlerp(P.q, b * 4, P.q, b * 4, S.q, b * 4, x); }
    }
    this.strainOn = k > 0.5;
    this.strainClip = c; if (this.strainOn) this.auto = null;
    return this.strainOn;
  },

  // Tremor through the held body.
  tremble(dt, a, P) {
    const w = smooth(this.strainW || 0); if (w <= 0.01 || this.lod > 1) return;
    const sk = this.sk, t = this.strainT, v = clamp(+a.fx?.cracks || 0, 0, 1);
    this.strainK = damp(this.strainK ?? v, 0.6 + 0.4 * v, 4, dt);
    const A = T.tremorRad * w * this.strainK, f = T.tremorHz;
    // two rates beat against each other, over a slower heave
    const n = (s, r = 1) => noise(t * f * r, s + this.seed) * 0.7 + noise(t * f * r * 1.73, s + 40 + this.seed) * 0.5;
    const heave = noise(t * 1.7, 9 + this.seed);
    const add = (b, x, y, z) => { qeuler(_q, 0, x, y, z); qmul(P.q, b * 4, P.q, b * 4, _q, 0); };
    add(CHEST, A * 0.35 * n(1) - A * 0.6 * heave, A * 0.3 * n(2), A * 0.25 * n(3));
    add(UCHEST, A * 0.4 * n(4), A * 0.35 * n(5), A * 0.3 * n(6));
    add(NECK, A * 0.5 * n(7), A * 0.4 * n(8), A * 0.3 * n(9));
    add(HEAD, A * 0.7 * n(10), A * 0.8 * n(11, 0.8), A * 0.5 * n(12));
    for (let i = 0; i < 2; i++) {
      const L = sk.limbs[i], s = 20 + i * 8;
      add(L.u - 1, 0, A * 0.6 * n(s), A * 0.8 * n(s + 1));
      add(L.u, A * n(s + 2), A * 1.1 * n(s + 3, 0.9), A * 1.3 * n(s + 4));
      add(L.l, 0, A * 0.8 * (1 + n(s + 5, 1.2)) * -L.s, 0);
      add(L.e, A * 2 * n(s + 6, 1.3), 0, A * 2.5 * n(s + 7, 1.1));
      for (let j = 1; j < 5; j++) { const o = (i ? CH.handR : CH.handL) + j; P.c[o] = clamp(P.c[o] + 0.12 * w * n(s + j + 30, 0.7), 0, 1); }
    }
    P.c[CH.mouth] = clamp(P.c[CH.mouth] + 0.15 * w * n(60, 0.6), 0, 1);
    sk.fk(P, CHEST, 14);
  },
};
