// Tuning and staging shared by the chapters of `mates`.
import { Play } from '../../play/base.js';
import { clamp, damp, lerp, PI } from '../leith/kit.js';
export * from '../leith/kit.js';
export { forms } from '../leith/forms.js';

// Feel and pacing for the bespoke moments of this act.
export const M = {
  // the falling glass
  glassFallSec: 2.6, glassArcM: 0.9, glassSpin: 9,
  // staring down a hard man
  stareSec: 5, stareDriftPerSec: 1.1, starePushPerSec: 3.2, stareZone: 0.38, stareGraceSec: 6,
  // holding Begbie back
  holdSec: 6, holdGainPerSec: 0.32, holdSlipPerSec: 0.16, holdSurgeEverySec: 1.8, holdSurgeSec: 0.7, holdSurgeMul: 2.6, holdWarnSec: 0.5, holdRangeM: 1.2,
  // making yourself heard over the music
  heardN: 3, heardFillPerSec: 0.75, heardZone: 0.24, heardMisses: 4, heardCoolSec: 0.6,
  // the morning after
  huntNagSec: 7, wrangleMaxSec: 16,
  // herding three hungover men across a moor
  herdMps: 3.0, herdRunMul: 1.45, herdFollowMps: 2.4, herdKeenMul: 1.35, herdKeenSec: 3.5, herdWillSec: 10, herdNearM: 5, herdFarM: 11, herdFarMul: 1.8, herdNearMul: 0.6,
  herdFlagAt: 0.35, herdCallM: 8, herdBreath: 0.34, herdBreathPerSec: 0.16, herdCheer: 0.4, herdBogMul: 0.6, herdBogDrain: 2, herdPatienceSec: 80, herdSatDrain: 1.5, herdArriveM: 9, herdMaxSat: 2,
  // building a tirade
  rantPickSec: 9, rantWindowSec: 0.22, rantPerfectSec: 0.09, rantLeadSec: 1.5, rantBeatGapSec: 1.15, rantGain: 0.04, rantLoss: 0.05, rantQuick: 0.04,
  // the train
  trainMps: 11, trainPullSec: 5,
  // pointing out the sights from the carriage window
  sightPassSec: 3.2, sightZone: 0.24, sightHoldSec: 1.2, sightGapSec: 0.4,
  // mustering Tommy's enthusiasm
  rallyFillPerSec: 0.8, rallyZone: 0.3, rallyWaitSec: 6,
  // the camera over the stragglers
  herdCamM: 9, herdCamMaxM: 16, herdCamUp: 0.6, herdCamBias: 0.55, herdCamFov: 52,
  // shoplifting while Spud makes a scene
  liftLures: 3, liftLureSec: 7, liftCoolSec: 4, liftVolunteerSec: 14,
  // going through Mum and Dad's drawers
  snoopFirstSec: 3.5, snoopCallEverySec: 7, snoopWarnSec: 1.1, snoopListenSec: 2.4, snoopNoisePerSec: 0.55, snoopCalmPerSec: 0.25, snoopSearchSec: 2.6, snoopMps: 1.4,
  // the care home television
  haulMps: 1.25, haulDrops: 4, haulGapM: 1.25, haulCrabRad: 1.0, haulCamBackM: 1.9, haulCamUpM: 2.8, haulCamSideM: 1.3,
  // opening a frozen joint
  rummageSec: 1.8, crackN: 5, crackPeriodSec: 2.2, crackZone: 0.26, crackCoolSec: 0.45, crackGraceSec: 0.05,
  crackMissWiden: 0.08, crackMissSlow: 0.15, crackZoneMax: 0.7, crackGiveWay: 4,
  // working a stereo out of a dashboard
  rockN: 8, rockSec: 0.75, rockAlarmSec: 20, rockSlip: 0.5,
  // brawling in the background
  scuffleEverySec: 0.9,
};

export const FOLK = ['man', 'woman', 'man2', 'woman2', 'man3', 'woman3', 'oldman', 'oldwoman'];
export const DRINKERS = ['man', 'man2', 'woman', 'man3', 'woman3', 'punter', 'woman2', 'hardman'];

// A shot from a camera at a fixed place, looking at someone's head.
export const look = (g, who, pos, fov = 40, o = {}) => { const p = g.who(who); return { mode: 'shot', pos, at: [p.x, p.y + p.dy + (o.y ?? 1.5), p.z], fov, ...o }; };

// Hold a wandering gaze on someone's eyes.
export class Stare extends Play {
  static id = 'stare';
  start() {
    const g = this.g, o = this.o; this.mine();
    this.controls = { move: 'x', moveLabel: 'Hold his gaze' }; this.help = o.hint || 'Steer left and right to hold his gaze.';
    this.v = 0.15; this.vel = 0; this.fill = 0; this.out = 0; this.sec = o.sec || M.stareSec; this.zone = this.easier(M.stareZone); this.beat = 0;
    const c = o.eye; this.view(() => ({ pos: c.pos, at: [c.at[0] + this.v * 0.25, c.at[1], c.at[2] + this.v * (c.sway ?? 0.25)], fov: lerp(c.fov, c.fov * 0.6, this.fill), roll: this.v * 0.06 }));
    g.intensity = 0.8;
  }
  tick(dt, inp) {
    const g = this.g, t = this.t;
    this.vel += (Math.sin(t * 1.7) + Math.sin(t * 3.1 + 1) * 0.7 + this.v * 0.8) * this.harder(M.stareDriftPerSec) * dt * 1.4 + (inp.x || 0) * M.starePushPerSec * dt;
    this.vel *= Math.exp(-1.8 * dt); this.v = clamp(this.v + this.vel * dt, -1, 1);
    const ok = Math.abs(this.v) < this.zone;
    if (ok) this.fill = Math.min(1, this.fill + dt / this.sec); else this.out += dt;
    if ((this.beat -= dt) <= 0) { this.beat = lerp(0.9, 0.45, this.fill); g.sfx('heartbeat', 0.7); }
    g.show({ k: 'balance', v: this.v, zone: this.zone, label: ok ? 'Holding' : 'Look at him!', left: '', right: '' });
    g.meter('s', this.o.meter || 'Menace', this.fill, { kind: 'warn' });
    g.grade({ hurt: ok ? 0.15 + this.fill * 0.3 : 0 }, 5);
    this.o.onFill?.(this.fill, this);
    if (this.fill >= 1) { g.sfx('sting', 0.7); this.finish(clamp(1 - this.out / this.sec, 0.4, 1), {}, 0.3); }
    else if (this.out > this.easier(M.stareGraceSec)) this.lose(this.o.why || 'You blinked first');
  }
  auto() { return { x: clamp(-(this.v * 4 + this.vel * 2), -1, 1) }; }
}

// Hold someone back while they lunge. Hold to restrain; surges are warned and pull harder.
export class Restrain extends Play {
  static id = 'restrain';
  start() {
    const g = this.g, o = this.o, me = this.mine(), who = this.who = this.cast(o.who, null, { keep: true });
    this.controls = { move: false, act: o.verb || 'Hold back' }; this.help = 'Hold on. Brace when he lunges.';
    this.v = 0.45; this.k = 0.45; this.sec = o.sec || M.holdSec; this.next = 1.2; this.surge = 0; this.warn = 0; this.a = o.from; this.b = o.to;
    this.own({ remove: () => { me.form = who.form = null; me.formK = who.formK = 0; } });
    me.form = 'haul'; who.form = 'lunge';
    if (o.cam) g.cam(o.cam);
    this.place();
  }
  place() {
    const { a, b } = this, u = 1 - this.k, x = lerp(a[0], b[0], u), z = lerp(a[1], b[1], u), ry = Math.atan2(b[0] - a[0], b[1] - a[1]), j = this.surge > 0 ? Math.sin(this.t * 30) * 0.03 : 0;
    const w = this.who.b, m = this.me.b; w.x = x + j; w.z = z; w.ry = ry; m.x = x - Math.sin(ry) * 0.42 + j; m.z = z - Math.cos(ry) * 0.42; m.ry = ry;
    this.me.formK = this.k; this.who.formK = this.surge > 0 ? 1 : 0.3;
  }
  tick(dt, inp) {
    const g = this.g;
    if (this.surge > 0) { this.surge -= dt; if (this.surge <= 0) this.next = M.holdSurgeEverySec * this.r(0.7, 1.2); }
    else if (this.warn > 0) { this.warn -= dt; if (this.warn <= 0) { this.surge = M.holdSurgeSec; g.sfx('shove'); g.shake(0.3); this.bark(this.o.barks); } }
    else if ((this.next -= dt) <= 0) { this.warn = M.holdWarnSec; g.sfx('tick', 1, 0.6); }
    const pull = this.harder(M.holdSlipPerSec) * (this.surge > 0 ? M.holdSurgeMul : 1);
    this.v = clamp(this.v + ((inp.held ? this.easier(M.holdGainPerSec) : 0) - pull) * dt * (6 / this.sec), 0, 1);
    this.k = damp(this.k, this.v, 8, dt); this.place();
    this.prompt = inp.held ? '' : 'Hold on';
    g.show({ k: 'power', v: this.v, lo: 0.97, hi: 1, label: this.warn > 0 ? 'Brace!' : this.surge > 0 ? 'He lunges!' : 'Hold him back' });
    if (this.v >= 1) { g.sfx('good'); this.finish(clamp(1.3 - this.t / (this.sec * 3), 0.4, 1), {}, 0.3); }
    else if (this.v <= 0) this.lose(this.o.why || 'He got loose');
  }
  auto() { return { held: true }; }
}

// Make yourself heard over loud music: hold to draw breath, let go inside the band. The band shifts with the music.
export class Heard extends Play {
  static id = 'heard';
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: false, act: o.verb || 'Shout' }; this.help = o.hint || 'Hold to draw breath. Let go in the band: loud enough, not too loud.';
    this.n = o.n || M.heardN; this.got = 0; this.miss = 0; this.v = 0; this.cool = 0; this.q = 0; this.charging = false;
    this.own({ remove: () => { me.form = null; } });
    if (o.cam) g.cam(o.cam); else g.frame(me, 'mid');
    this.roll(); g.count(0, this.n, 'heard');
  }
  roll() { this.mid = this.r(0.5, 0.75); this.v = 0; this.charging = false; }
  get zone() { const w = this.easier(M.heardZone) / 2, c = this.mid + Math.sin(this.t * 1.6) * 0.06; return [c - w, c + w]; }
  tick(dt, inp) {
    const g = this.g, me = this.me, [lo, hi] = this.zone;
    if (this.cool > 0) { this.cool -= dt; if (this.cool <= 0) me.form = null; }
    else if (inp.held) { this.charging = true; this.v = Math.min(1, this.v + dt * this.harder(M.heardFillPerSec, 0.6)); }
    if (this.charging && (!inp.held || this.v >= 1)) {
      this.charging = false; this.cool = M.heardCoolSec; me.form = 'shout';
      if (this.v >= lo && this.v <= hi) {
        this.got++; this.q += 1 - Math.abs(this.v - (lo + hi) / 2) / (hi - lo); g.sfx('good', 0.8, 1 + this.got * 0.08); g.count(this.got, this.n, 'heard'); g.toast('Heard!', 'good');
        this.o.onHeard?.(this.got, this);
        if (this.got >= this.n) this.finish(clamp(this.q / this.n - this.miss * 0.1, 0.4, 1), {}, 0.5);
      } else {
        this.miss++; g.sfx('bad', 0.7); const loud = this.v > hi; if (loud) g.shake(0.25);
        g.toast(loud ? 'Too loud. Half the room turned round.' : 'Too quiet. Nobody caught a word.', 'bad'); this.o.onFluff?.(loud, this);
        if (this.miss > M.heardMisses + Math.round(this.ease * 6)) this.lose(this.o.why || 'Nobody heard a word');
      }
      this.roll();
    }
    this.prompt = this.charging || this.cool > 0 ? '' : 'Hold';
    g.show({ k: 'power', v: this.v, lo, hi, label: 'Volume' });
  }
  auto() { const [lo, hi] = this.zone; return { held: this.cool <= 0 && this.v < (lo + hi) / 2 }; }
}

// Pairs of extras throwing punches at each other in the background.
export function scuffle(g, spots, models = DRINKERS) {
  const pairs = [];
  spots.forEach(([x, z], i) => {
    if (i >= Math.max(2, Math.round(spots.length * (g.crowdK ?? 1)))) return;
    const a = g.rand() * PI, dx = Math.sin(a) * 0.55, dz = Math.cos(a) * 0.55;
    const p = g.add(`sc${g.n++}`, models[i % models.length], [x - dx, z - dz, a], { anim: 'guard', extra: true });
    const q = g.add(`sc${g.n++}`, models[(i + 3) % models.length], [x + dx, z + dz, a + PI], { anim: 'guard', extra: true });
    pairs.push({ p, q, t: g.rand() * M.scuffleEverySec, i });
  });
  const moves = ['punch', 'punch2', 'shove', 'swing', 'kick'];
  const h = g.every(dt => {
    for (const s of pairs) if ((s.t -= dt) <= 0) {
      s.t = M.scuffleEverySec * (0.6 + g.rand() * 0.8); [s.p, s.q] = [s.q, s.p];
      s.p.act(moves[Math.floor(g.rand() * moves.length)], 0.55); const q = s.q; g.after(0.15, () => q.act(g.rand() < 0.3 ? 'stumble' : 'hit', 0.5));
    }
  });
  return { pairs, remove() { h.remove(); for (const s of pairs) { s.p.remove(); s.q.remove(); } } };
}
