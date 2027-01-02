// Full-time Business: a working week of thefts, Tommy's crumpled tenner, and the morning it all stopped.
import { chapter, scene } from '../../core/script.js';
import { Play, P, routeTo } from '../../play/base.js';
import { T } from '../../core/tuning.js';
import { Sneak, Carry, Search } from '../../play/sneak.js';
import lines from './lines/relapse.js';
import { M, PI, ask, over, cuts, cover, camAt, end, cast, clamp, lerp, damp, dist2, dur, quiet, narrate, forms, face, single, group, singles, traffic } from './kit.js';
import { telly, pictures, vignette } from '../leith/fx.js';
import { shot, shoulder, together } from '../leith/look.js';
import { DEN, DEN_COLD, DAYKEY, REDKEY, REDRIM, COLDKEY, den } from '../leith/den.js';
import { dimmer, juggle, fist, chips, street, STREET, hazards, glassLight, festival, ledger, underDoor, inHand, passport } from './spree.js';

const ROOM = { ...DEN, place: "Swanney's, Leith" };
const SOFA = { seatY: 0.47 };
const MAT = { dy: 0.13 };

// ---------------------------------------------------------------- games
// Shoplifting with an accomplice whose whole job is to be noticed.
class Lift extends Sneak {
  static id = 'sneak';
  start() {
    this.o = { ...this.o, lures: 0 }; super.start();
    this.pal = this.cast(this.o.pal, null, { keep: true }); this.left_ = M.liftLures; this.cool = 0; this.busyT = 0; this.said = 0;
    this.controls.alt = 'Spud!'; this.help = 'Keep out of sight. Call on Spud to draw the guard away.';
    this.own({ remove: () => { this.pal.form = null; this.o.jug.on = false; } });
    if (this.o.lines) narrate(this, this.o.lines);
  }
  distract() {
    const g = this.g, w = this.guards[0], pal = this.pal;
    if (this.left_ <= 0 || this.cool > 0) { g.sfx('deny', 0.4); return; }
    this.left_--; this.cool = M.liftLureSec + M.liftCoolSec; this.busyT = M.liftLureSec;
    // somewhere well away from the player
    const spot = this.o.spots.map(s => g.pos(s)).sort((a, b) => dist2(b, this.me) - dist2(a, this.me))[0];
    const i = [2, 0, 1][this.said++ % 3];
    pal.form = null; this.o.jug.on = false;
    if (dist2(pal, spot) > 6) pal.place(g.w.free({ x: spot.x, z: spot.z + 2.5, y: 0, ry: 0 }));
    pal.walk(spot, { speed: 3.2, face: w.p });
    const to = g.w.free({ x: spot.x + (spot.x > w.p.x ? -0.2 : 0.2), z: spot.z + (w.p.z > spot.z ? 1.4 : -1.4), y: 0, ry: 0 });
    w.lure = M.liftLureSec; w.go(to); w.k = 0; this.luring = true;
    g.over(`distract.${i}`, { now: true }); g.sfx('whistle', 0.4);
    this.act_ = i;
    if (!this.left_) this.controls.alt = '';
  }
  tick(dt, inp) {
    const g = this.g, w = this.guards[0], pal = this.pal;
    this.cool -= dt;
    if (this.pressed2()) this.distract();
    else if (this.t > M.liftVolunteerSec && !this.said) this.distract();
    if (this.luring) {
      this.busyT -= dt; w.k = 0;
      if (!pal.walker) { pal.face(w.p); pal.form = this.act_ === 2 ? 'juggle' : 'rant'; pal.formK = 0.5 + Math.sin(this.t * 5) * 0.5; this.o.jug.on = this.act_ === 2; }
      if (!w.path) { w.p.b.face(pal.x, pal.z, dt, 6); w.base = w.p.ry; w.wait = Math.max(w.wait, 0.2); }
      if (this.busyT <= 0) { this.luring = false; w.lure = 0; w.wait = 0.5; pal.form = null; this.o.jug.on = false; }
    }
    if (this.left_ > 0 || this.luring) g.meter('spud', this.luring ? 'Spud has him' : `Spud's diversions: ${this.left_}`, this.luring ? this.busyT / M.liftLureSec : clamp(1 - this.cool / M.liftCoolSec, 0, 1), { kind: 'good' });
    else g.meter('spud', null);
    super.tick(dt, inp);
  }
  auto() {
    const w = this.guards[0];
    if (this.left_ > 0 && this.cool <= 0 && (w.k > 0.15 || this.t > 6 && this.said === 0)) return { alt: true };
    return super.auto();
  }
}

// Going through the drawers at home. When a voice calls through, keep still.
class Snoop extends Search {
  static id = 'search';
  start() {
    super.start(); this.help = 'Search quietly. Keep still when they call through.';
    this.controls.run = false; this.noise = 0; this.next = M.snoopFirstSec; this.phase = ''; this.pt = 0; this.calls = this.g.lines(this.o.calls); this.ci = 0; this.peak = 0;
  }
  say(ref) { return this.g.over(ref); }
  tick(dt, inp) {
    const g = this.g;
    if (!this.phase) { if ((this.next -= dt) <= 0 && this.got < this.need) { this.phase = 'warn'; this.pt = M.snoopWarnSec; g.sfx('creak', 0.8); const rest = [...(g.voice && g.voice.t < g.voice.dur * 0.5 ? [g.voice.line] : []), ...g.voiceQ.map(q => q.line)]; g.over([this.calls[this.ci++ % this.calls.length], ...rest], { now: true }); } }
    else if ((this.pt -= dt) <= 0) {
      if (this.phase === 'warn') { this.phase = 'listen'; this.pt = M.snoopListenSec; }
      else { this.phase = ''; this.next = M.snoopCallEverySec * this.r(0.8, 1.2); }
    }
    // keeping still means taking your hands out of the drawer
    if (this.phase === 'listen' && this.cur && !inp.held && this.pt < M.snoopListenSec - 0.6) { this.cur.k = 0; this.cur = null; this.me.once = null; g.meter('work', null); }
    const loud = this.me.b.speed > 0.4 || !!this.cur;
    if (this.phase === 'listen' && loud) this.noise += dt * this.harder(M.snoopNoisePerSec) * (inp.run ? 1.6 : 1);
    else this.noise -= dt * M.snoopCalmPerSec * (this.phase ? 0 : 1);
    this.noise = clamp(this.noise, 0, 1); this.peak = Math.max(this.peak, this.noise);
    const k = M.snoopMps / T.indoorRunMps;
    super.tick(dt, { ...inp, mx: (inp.mx || 0) * k, mz: (inp.mz || 0) * k }); this.me.gait = 'sneak';
    if (this.outro >= 0) return;
    g.meter('ear', this.phase === 'listen' ? 'They are listening. Keep still!' : this.phase ? 'Someone is calling...' : 'Noise', this.phase ? Math.max(this.noise, 0.08) : this.noise, { kind: this.phase === 'listen' ? 'bad' : 'warn' });
    if (this.phase === 'listen') this.prompt = '';
    if (this.noise >= 1) { g.sfx('door'); this.fail('Dad came through to look'); }
  }
  auto() { return this.phase ? {} : super.auto(); }
}

// Two men and one television, past the residents and out through the fire door.
class Haul extends Carry {
  static id = 'carry';
  start() {
    super.start(); this.R = routeTo(this.g, this.to); this.done = new Set(); this.help = 'Carry it out together. Keep it level with the two buttons.';
    // One camera for each room, cutting between them at the doorway so that neither passes through its frame.
    // In the day room it looks east across the pair. In the corridor it hangs high and off to one side,
    // and the pair crab along half sideways, so the television and Spud both show past Renton.
    const f = { x: this.me.x, z: this.me.z }; this.hall = false; this.crab = 0; this.heading = this.me.ry;
    this.g.cam({ mode: 'fn', yaw: 1.25, fn: dt => {
      const me = this.me, [x0, z0, , z1] = this.g.w.b;
      f.x = damp(f.x, me.x + Math.sin(me.ry) * 0.6, 5, dt); f.z = damp(f.z, me.z + Math.cos(me.ry) * 0.6, 5, dt);
      const hall = this.hall ? me.x > 3.6 : me.x > 4.3;
      if (hall !== this.hall) { this.hall = hall; this.g.camN++; }
      this.g.camState.yaw = hall ? PI / 2 : 1.25;
      if (hall) {
        const x = Math.max(3.35, f.x - M.haulCamBackM), z = clamp(f.z + M.haulCamSideM, 0.95, 3.15);
        return { pos: [x, M.haulCamUpM, z], at: [f.x + 0.5, 0.7, lerp(f.z, 2, 0.3)], fov: 64 };
      }
      // nearing the doors it drops and swings in behind, to watch them through
      const near = clamp((f.x - 0.5) / 2.5, 0, 1);
      const x = clamp(f.x - 2.6, x0 + 0.3, 1.2), z = lerp(clamp(f.z + 1.3, z0 + 0.4, z1 - 0.4), 2.5, near);
      return { pos: [x, lerp(2.7, 1.9, near), z], at: [f.x + 0.5, lerp(0.8, 1.0, near), lerp(f.z, 2, near * 0.5)], fov: 58 };
    } });
  }
  hold() { super.hold(); const b = this.me.b, f = M.haulGapM / 2; Object.assign(this.load, { x: b.x + b.fx * f, z: b.z + b.fz * f, ry: b.ry - PI / 2 }); }
  tick(dt, inp) {
    const g = this.g, was = this.drops, b = this.me.b;
    if (this.crab) b.ry = this.heading;
    super.tick(dt, inp);
    this.heading = b.ry;
    if (this.down <= 0) {
      const want = b.x > 4.0 && b.x < 10.8 ? M.haulCrabRad : 0;
      this.crab = damp(this.crab, want, 2.5, dt); if (!want && this.crab < 0.01) this.crab = 0;
      b.ry = this.heading + this.crab; this.hold();
    }
    if (this.helper && this.down <= 0) { const h = this.helper.b; h.x = b.x + b.fx * M.haulGapM; h.z = b.z + b.fz * M.haulGapM; h.ry = b.ry + PI; }
    if (this.drops > was) g.over(this.o.dropLines[(this.drops - 1) % this.o.dropLines.length], { now: true });
    (this.o.beats || []).forEach((b, i) => {
      if (this.done.has(i) || dist2(this.me, b.at) > (b.r || 1.8)) return;
      this.done.add(i); if (b.say) g.over(b.say); b.fn?.(this);
    });
    for (const id of this.o.watchers || []) g.who(id).look(this.me);
  }
}

// Spud's turn in the kitchen: the good stuff is always in the third place he looks.
class Kitchen extends Search {
  static id = 'search';
  start() {
    this.o = { ...this.o, need: 1, spots: this.o.spots.map(s => ({ ...s, has: false })) };
    super.start(); this.luck = false; this.list.forEach(i => { i.has = false; }); this.need = 1; this.g.count(0, 1, 'found');
    this.help = 'Turn the kitchen over.';
    // a camera that keeps inside the kitchen walls
    const [x0, z0, x1, z1] = this.o.room, f = { x: this.me.x, z: this.me.z };
    this.g.cam({ mode: 'fn', yaw: PI, fn: dt => {
      f.x = damp(f.x, this.me.x, 4, dt); f.z = damp(f.z, this.me.z, 4, dt);
      const x = clamp(f.x * 0.8 + (f.x > 0 ? -0.6 : 0.6), x0 + 0.3, x1 - 0.3);
      return { pos: [x, 2.45, z1 - 0.25], at: [lerp(f.x, x, 0.2), 0.8, Math.min(f.z - 0.5, z1 - 1.4)], fov: 66 };
    } });
  }
  say(ref) { return this.g.over(ref); }
  work(...a) {
    const it = super.work(...a); if (!it) return it;
    const n = this.tried, last = n >= this.o.after;
    it.has = last; Object.assign(it, last ? this.o.prize : this.o.duds[n % this.o.duds.length]);
    return it;
  }
}

// Break open something frozen solid. Every miss loosens it: the band widens and the marker slows,
// and after a few misses the next blow lands wherever it falls.
class Crack extends Play {
  static id = 'crack';
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: false, act: 'Smash' }; this.help = 'Bring the bar down as the marker crosses the band.';
    this.n = 0; this.miss = 0; this.slip = 0; this.ph = 0; this.v = 0; this.cool = 0; this.k = 0; this.q = 0; this.roll();
    me.form = 'smash'; me.formK = 0; this.own({ remove: () => { me.form = null; me.formK = 0; } });
    g.cam(o.cam); g.count(0, M.crackN, 'cracks');
  }
  get zone() { return this.slip >= M.crackGiveWay ? 1 : Math.min(M.crackZoneMax, this.easier(M.crackZone) + this.slip * M.crackMissWiden + this.miss * 0.01); }
  get period() { return this.easier(M.crackPeriodSec) * (1 + this.slip * M.crackMissSlow); }
  band() { const z = this.zone; this.lo = clamp(this.mid - z / 2, 0, 1 - z); this.hi = this.lo + z; }
  roll() { this.slip = Math.min(this.slip, 1); this.mid = this.r(0.5, 0.8); this.band(); this.ph = 0; this.v = 0; }
  tick(dt, inp) {
    const g = this.g, o = this.o, me = this.me;
    this.k = damp(this.k, 0, 7, dt); me.formK = this.k;
    if (o.obj) { o.obj.rz = Math.sin(this.t * 50) * 0.08 * this.k; }
    if (this.cool > 0) this.cool -= dt;
    else {
      this.ph += dt / this.period; const u = this.ph % 1; this.v = u < 0.5 ? u * 2 : 2 - u * 2;
      if (this.pressed() && this.t > 0.3) {
        this.cool = M.crackCoolSec; this.k = 1; me.formK = 1;
        const grace = M.crackGraceSec * 2 / this.period;
        if (this.v >= this.lo - grace && this.v <= this.hi + grace) {
          const c = (this.lo + this.hi) / 2; this.q += Math.abs(this.v - c) < (this.hi - this.lo) / 4 ? 1 : 0.75; this.n++;
          g.sfx('thud', 1, 0.8 + this.n * 0.1); g.sfx('crunch', 0.9, 1.2); g.hitstop(this.n === M.crackN ? P.heavyStopMs : P.lightStopMs); g.shake(0.25 + this.n * 0.06);
          o.chips?.hit(...o.at, 10 + this.n * 2); g.burst('steam', o.at, 2, 0.25); g.count(this.n, M.crackN, 'cracks');
          if (this.n >= M.crackN) { this.finish(clamp(this.q / M.crackN - this.miss * 0.08, 0.4, 1), {}, 0.25); }
          else this.roll();
        } else {
          this.miss++; this.slip++; this.band(); g.sfx('clack', 0.8, 0.7); g.shake(0.1); o.chips?.hit(...o.at, 3, 0.6);
          g.toast(this.slip >= M.crackGiveWay ? "It's about to go. Hit it anywhere" : this.slip > 1 ? "It's loosening. Go again" : 'Glanced off', 'bad');
        }
      }
    }
    g.show({ k: 'timing', v: this.v, lo: this.lo, hi: this.hi, label: 'Smash it open' });
  }
  auto() { return { act: this.cool <= 0 && Math.abs(this.v - (this.lo + this.hi) / 2) < 0.05 }; }
}

// Work a stereo out of its slot, rocking it to whichever side gives, before the street wakes up.
class Rock extends Play {
  static id = 'rock';
  start() {
    const g = this.g, o = this.o; this.mine();
    this.controls = { move: 'x', moveLabel: 'Rock it loose' }; this.help = 'Push toward the side that gives. Switch when it catches.';
    this.n = 0; this.side = this.rand() < 0.5 ? -1 : 1; this.v = 0; this.tilt = 0; this.out = 0; this.left = this.sec = this.easier(M.rockAlarmSec); this.wrong = 0;
    this.obj = this.prop('n_stereo', o.at, { s: 1 }); this.base = { ...this.obj }; this.hands = this.prop('n_hands', o.at);
    const [x, y, z] = o.at;
    this.view(() => ({ pos: [x - 0.1 + this.tilt * 0.01, y + 0.2, z + 0.72 - this.out * 0.06], at: [x, y - 0.02, z + 0.08], fov: 46, roll: this.tilt * 0.02 }));
    this.lamp = this.light([x - 0.35, y + 0.45, z + 0.6], '#ffc090', 0.8, 3); this.light([x + 0.5, y + 0.5, z + 0.3], '#8090ff', 0.6, 3);
    if (o.lines) narrate(this, o.lines);
  }
  tick(dt, inp) {
    const g = this.g, sx = Math.abs(inp.x || 0) > 0.4 ? Math.sign(inp.x) : 0;
    this.left -= dt;
    if (sx === this.side) {
      this.v += dt / this.harder(M.rockSec, 0.6); this.wrong = 0;
      if (Math.floor(this.v * 5) !== this.tk) { this.tk = Math.floor(this.v * 5); g.sfx('creak', 0.25, 1.4 + this.v * 0.5); }
      if (this.v >= 1) {
        this.n++; this.v = 0; this.side = -this.side; g.sfx('click', 1, 0.8 + this.n * 0.08); g.sfx('rattle', 0.5); g.shake(0.12);
        g.burst('spark', { x: this.base.x + this.side * -0.09, y: this.base.y + 0.03, z: this.base.z + 0.08 }, 5, 0.5);
        if (this.n === 4 && this.o.mid) g.over(this.o.mid, { now: true });
        if (this.n >= M.rockN) { g.sfx('rip'); g.sfx('clack'); g.burst('spark', this.obj, 16, 0.8); this.finish(clamp(0.4 + this.left / this.sec, 0.4, 1), {}, 0.5); }
      }
    } else if (sx) {
      this.wrong += dt; this.v = Math.max(0, this.v - dt * M.rockSlip); this.left -= dt * 0.5;
      if (this.wrong > 0.05 && !this.told) { this.told = true; g.sfx('clack', 0.6, 0.6); }
    }
    if (sx === this.side || !sx) this.told = false;
    this.tilt = damp(this.tilt, sx === this.side ? sx * (0.4 + this.v * 0.6) : sx * 0.15, 14, dt);
    this.out = damp(this.out, (this.n + this.v) / M.rockN, 10, dt);
    const b = this.base, o = this.obj; o.z = b.z - 0.06 + this.out * 0.2 + (this.outro >= 0 ? 0.1 : 0); o.ry = this.tilt * 0.22; o.rz = this.tilt * 0.08 + (sx && sx !== this.side ? Math.sin(this.t * 60) * 0.02 : 0); o.x = b.x + this.tilt * 0.008;
    Object.assign(this.hands, { x: o.x, y: o.y, z: Math.max(o.z, b.z - 0.01), ry: o.ry, rz: o.rz });
    this.lamp.i = (this.t % 0.8) < 0.4 ? 1.1 : 0.7;
    g.show({ k: 'timing', v: 0.5 + this.tilt * 0.45, lo: this.side < 0 ? 0 : 0.7, hi: this.side < 0 ? 0.3 : 1, label: this.side < 0 ? '← Rock it left' : 'Rock it right →' });
    g.meter('out', 'Coming loose', this.out, { kind: 'good' });
    g.meter('alarm', 'The street is waking', 1 - this.left / this.sec, { kind: this.left < 5 ? 'bad' : 'warn' });
    if (this.left <= 0 && this.outro < 0) this.fail('A light came on upstairs');
  }
  auto() { return { x: this.side }; }
}

// ---------------------------------------------------------------- staging
// A hard cut straight into the next arrangement.
const jump = (g, fn) => { fn(); g.camN++; };
// Several shots spread across one long line.
function* montage(g, ref, shots, o = {}) {
  const L = g.lines(ref), total = dur(g, ref), each = total / shots.length;
  const run = g.fork(function* () { for (const s of shots) { const c = typeof s === 'function' ? s() : s; if (c) g.cam(c); yield each; } });
  yield g.say(L, { cam: false, on: o.on });
  run.cancel(); if (!o.keep) g.autoCam();
}
const sleepers = () => ({ nod: ['man2', 'f4', 'recline', { extra: true, eyes: true }], nod2: ['woman3', 'f3', 'recline', { extra: true, eyes: true }] });

// The five along one bench, as on the first day of the Festival.
const ROW = ['spud', 'tommy', 'begbie', 'renton', 'sickboy'], BX = -0.4, BZ = -2.25;
const seat = i => [BX - 1.3 + i * 0.65, BZ, 0];

export default chapter({ id: 'relapse', lines, games: { lift: Lift, snoop: Snoop, haul: Haul, kitchen: Kitchen, crack: Crack, rock: Rock }, scenes: [
  scene({ id: 'back', title: 'Twelve hours later', ...ROOM, music: null, me: ['renton', [1.5, 3.4, PI]],
    cast: { swanney: ['swanney', [-1.6, -2.4, 0.6], 'arms'], sickboy: ['sickboy', [0.8, 3.7, PI], 'idle'], spud: ['spud', [2.1, 3.8, PI], 'nervous'], allison: ['allison', 'sofa', 'slump', { eyes: true, ...SOFA }], ...sleepers() },
    *run(g) {
      forms(g); const air = den(g); const me = g.me, [swan, sick, spud] = cast(g, 'swanney', 'sickboy', 'spud');
      g.sfx('door'); me.walk([0.9, 1.6], { speed: 1.1 }); sick.walk([0.1, 2.0], { speed: 1.0 }); spud.walk([1.7, 2.5], { speed: 1.0 });
      yield over(g, 'open.0', camAt([0.2, 0.6, -1.0], [1.1, 1.25, 3.0], 46, { to: [0.3, 0.7, -0.6], dur: 6, dof: 0.4, focus: me, rig: { on: [me, sick, spud], ...DAYKEY } }));
      g.music('drift'); g.intensity = 0.3;
      swan.face(me, true); swan.pose('idle');
      yield over(g, 'open.1', shot(g, swan, { a: 0.45, d: 1.9, h: -0.25, size: 1.15, eye: 0.4, push: 0.12, rig: REDKEY }), { on: { 0: () => { swan.form = 'wide'; g.after(2.2, () => { swan.form = null; }); } } });
      swan.form = null;
      sick.walk([-0.9, -1.5], { speed: 1.3, face: swan }); spud.walk([0.2, 0.6], { speed: 1.2, face: swan });
      g.over('business.0');
      yield g.use(swan, 'Pay Swanney', { goal: "Go and see Swanney", quiet: true, r: 1.9, act: 'reach', sfx: 'cash', cam: { dist: 2.8, pitch: 0.25, shoulder: 0.6, yaw: -0.5 } });
      yield quiet(g, 3);
      jump(g, () => { me.place([-1.5, -1.1, 0], 'idle'); sick.place([-0.6, -1.7, 0], 'idle'); spud.place([-0.3, -0.6, 0], 'nervous'); face(sick, swan); me.face(swan, true); spud.face(swan, true); sick.hold('cash'); sick.form = 'offer'; sick.formK = 0.6; });
      yield over(g, 'open.2', shoulder(g, swan, sick, { side: 1, size: 0.85, back: 0.7, rig: REDRIM }), { keep: true });
      sick.form = null; sick.hold(null); swan.hold('cash'); g.sfx('cash');
      g.fade(1, 0); g.music(null); yield 0.8;
      // afterwards
      jump(g, () => { swan.hold(null); swan.place('host', 'arms'); me.place([0.2, 1.3, 0], 'lie'); sick.place([-1.0, 0.9, 0.5], 'recline'); spud.place([1.7, 1.5, 0.6], 'sprawl'); me.eyes = sick.eyes = spud.eyes = true; });
      g.grade({ haze: 0.4, drain: 0.25 }, 0); g.music('spree'); g.intensity = 0.4;
      air.day = 1.15;
      const top = { on: [me, sick, spud], ...DAYKEY, lift: 0.8, spill: 0.4 };
      g.cam(camAt([0.2, 1.3, 0.9], [0.2, 0.1, 0.65], 55, { to: [0.6, 3.1, 1.6], atTo: [0.4, 0, 0.6], dur: 8, dof: 0, rig: top }));
      yield g.fade(0, 1.0);
      yield montage(g, 'business.1', [null, camAt([0.3, 0.6, 3.3], [0.2, 0.35, 0.6], 46, { to: [0.9, 0.6, 3.0], dur: 4, dof: 0.5, focus: me, rig: { on: [me, sick, spud], ...DAYKEY } }), () => { me.eyes = false; return single(g, me, { a: 0.1, d: 0.3, h: 1.0, size: 0.7, drop: 0.12, push: 0.15, hide: [spud, sick], rig: DAYKEY }); }], { keep: true });
    } }),

  scene({ id: 'shop', title: 'Acquisitions', place: 'Caledonian Stores, morning', set: 'shop', look: 'overcast', inside: 'day', ins: { bake: [1, 1, 1.02], bakeI: 1.2, lampI: 1.1, lamp: [1, 0.97, 0.9], amb: 0.25 }, amb: 'room', music: 'spree', card: false,
    lookMod: { sat: 1.15, con: 1.08 },
    me: ['renton', [0.2, 5.6, PI]], cast: { spud: ['spud', [-0.7, 5.9, PI], 'idle'], guard: ['guard', [-1.5, -5.8, 0], 'arms'], clerk: ['woman2', 'clerk', 'work', { extra: true }],
      s1: ['oldwoman', 'a8', 'look', { extra: true }], s2: ['man3', 'a2', 'look', { extra: true }] },
    *run(g) {
      forms(g); const me = g.me, [spud, guard] = cast(g, 'spud', 'guard'), jug = { on: false }; juggle(g, 'spud', jug);
      g.card('Acquisitions', 'Mornings');
      me.walk([1.0, 4.4], { speed: 1.2 }); spud.walk([0.2, 4.7], { speed: 1.2 });
      yield over(g, 'shop.0', group(g, [me, spud], { from: [1.7, 1.1, 1.9], min: 2.3, pad: 0.6, drop: 0.16, k: 5, push: 0.05, dof: 0.3 }));
      jump(g, () => { me.place([1.5, 3.6, 0], 'idle'); spud.place([1.5, 4.7, 0], 'idle'); face(me, spud); });
      const cv = singles(g, { renton: -0.55, spud: 0.55 });
      yield cover(g, 'shop.1-3', cv, { on: { 2: () => spud.act('yes') } });
      g.music('sneaky');
      spud.walk([-1.5, 3.4], { speed: 1.6 });
      const I = (i, at, p, prop, label, x = {}) => ({ at, propAt: p, prop, label, over: `shopItems.${i}`, r: 1.5, h: p[1] + 0.25, propOpts: { s: 1.6 }, ...x });
      yield g.play('lift', { goal: 'Fill your coat without being seen', pal: 'spud', jug, unit: 'lifted', verb: 'Lift', exit: [0.3, 5.6], exitGoal: 'Walk out. Slowly.',
        cam: { mode: 'follow', dist: 2.8, height: 1.5, pitch: 0.28, shoulder: 0.2, fov: 66 },
        items: [I(2, [4.2, -1.0], [4.95, 1.24, -1.0, 0], 'n_cheese', 'Lift the good cheese'), I(1, [4.4, 1.8], [5.2, 1.105, 1.8, -PI / 2], 'n_razors', 'Pocket the razor blades', { propOpts: { s: 1.8, rx: 1.2 } }),
          I(0, [4.2, -4.2], [4.95, 1.24, -4.2, 0.3], 'n_salmon', 'Take the smoked salmon'), I(3, [-1.7, -3.0], [-2.56, 1.114, -3.0, PI / 2], 'n_birds', 'Take the book on birds')],
        spots: [[-4.4, 5.6], [-1.5, 3.6], [-4.5, -6.2], [1.5, -6.2], [-1.5, -1]],
        guards: [{ id: 'guard', route: [[-1.5, -6.0], [4.2, -6.0], [4.2, -2.0], [4.2, -6.0], [1.5, -6.0], [1.5, 3.4], [-1.5, 3.4]], sight: 5.5, speed: 1.1 }],
        barks: { huh: 'guardNear.0', caught: 'guardNear.1' }, why: 'The store detective wants a look in your coat',
        onTake: (it, n, G) => { g.sfx('coin', 0.4, 1 + n * 0.1); if (n === 1 && !G.said) g.hint('Send Spud to make a scene'); } });
      yield quiet(g, 2.5);
      jump(g, () => { me.place([0.6, 3.6, 0], 'idle'); spud.place([-0.3, 3.3, 0], 'idle'); guard.place([-1.5, 0, 0], 'arms'); });
      me.gait = spud.gait = 'swagger'; me.walk([0.5, 6.5], { direct: true, speed: 1.2 }); spud.walk([-0.4, 6.3], { direct: true, speed: 1.2 });
      g.cam(camAt([0.5, 1.15, 6.9], [0.1, 1.25, 4.6], 46, { dof: 0.4 })); yield 0.9;
      yield g.freeze('TURNOVER', 'Overheads: nil.', { say: 'shopOut' });
    } }),

  scene({ id: 'home', title: 'Family visits', place: "Mum and Dad's, afternoon", set: 'home', look: 'overcast', inside: 'warm', amb: 'room', music: null, card: false, ins: { bakeI: 1.0, lampI: 1.0 },
    me: ['renton', [1.3, 0.1, PI / 2]], cast: { mum: ['mum', 'sofa3', 'sit', { fixed: true }], dad: ['dad', 'sofa1', 'sit', { fixed: true, hold: 'newspaper' }] },
    *run(g) {
      forms(g); const me = g.me, [mum, dad] = cast(g, 'mum', 'dad');
      g.card('Family visits', 'Afternoons');
      telly(g, { x: -2.34, y: 0.77, z: -2.42, w: 0.47, h: 0.4 }, pictures.quiz, { gain: 1.1 });
      yield cuts(g, 'home1', [camAt([4.3, 1.3, -0.6], [1.2, 1.2, 0.1], 50, { to: [4.0, 1.3, -0.4], dur: 4, dof: 0.3 }), group(g, [mum, dad], { from: [-1.6, 1.5, -2.75], pad: 0.5 }), () => { me.face([0, 0], true); return single(g, me, { a: 0.5, d: 1.3 }); }]);
      me.face(PI / 2, true); g.music('sneaky'); g.intensity = 0.3;
      const S = (at, label, ref, text, x = {}) => ({ at, label, over: ref, text, has: true, r: 0.95, sfx: 'pickup', ...x });
      const eye = { x: me.x, z: me.z };
      yield g.play('snoop', { goal: "See what Mum and Dad have put by", verb: 'Search', unit: 'taken', sec: 90, time: M.snoopSearchSec, soft: true, quiet: true, weight: 0.6, calls: ['home2', 'homeCall'],
        cam: { mode: 'fn', yaw: -PI / 2, fn: dt => { eye.x = damp(eye.x, me.x, 3, dt); eye.z = damp(eye.z, me.z, 3, dt); return { pos: [4.6, 2.45, clamp(eye.z * 0.4, -0.8, 0.8)], at: [lerp(2.4, eye.x, 0.5), 0.6, eye.z * 0.8], fov: 70 }; } },
        spots: [S([4.05, 1.5], "Mum's jewellery box", 'h1', 'One gold chain', { h: 1.25 }), S([1.9, -2.2], "Dad's sock drawer", 'h2', 'A tenner', { h: 0.85, start: 'drawer', act: 'pick' }),
          S([1.6, 1.9], 'The wardrobe', 'h3', 'Nothing but shoe polish', { has: false, h: 1.4, start: 'creak', sfx: 'creak' }), S([3.1, 2.0], 'The dressing table', 'h4', 'The Christmas envelope', { h: 1.05, start: 'drawer' })] });
      me.gait = 'walk'; yield quiet(g, 7);
      g.music(null);
      yield g.cut(() => { me.place([-0.1, 0.3, 0], 'idle'); mum.fixed = dad.fixed = false; mum.place([-0.4, -1.0, 0], 'idle'); dad.hold(null); dad.place([-1.3, -0.1, 0], 'arms'); face(me, mum); dad.face(me, true); });
      const cv = { ...singles(g, { mum: 0.45, renton: -0.5, dad: 0.3 }), '*': group(g, [me, mum, dad], { from: [0.2, 1.6, 2.4] }) };
      yield cover(g, 'home3', cv, { keep: true });
      yield ask(g, 'Stay for a cup?', 'home', 'AB', { cover: cv, hold: cv.mum[0], keep: true, on: [{ 1: () => mum.pose('sad') }, { 1: () => dad.act('no') }] });
      me.walk('door', { speed: 1.5 }); g.after(1, () => g.sfx('door'));
      g.cam(single(g, mum, { a: 0.2, size: 0.8, push: 0.1 })); yield 1.6;
    } }),

  scene({ id: 'dumped', title: 'Lizzy has gone', ...ROOM, music: 'drift', card: false, me: ['renton', [0.3, 1.2, 0], 'lie'],
    cast: { sickboy: ['sickboy', [-0.6, -1.6, 0.3], 'talk'], allison: ['allison', 'sofa', 'slump', { eyes: true, ...SOFA }], spud: ['spud', 'f0', 'sleep', MAT], tommy: ['tommy', 'door', 'sad', { hidden: true }] },
    *run(g) {
      forms(g); den(g); const me = g.me, [sick, tom] = cast(g, 'sickboy', 'tommy'); g.intensity = 0.3;
      const low = camAt([1.2, 0.35, 2.0], [-0.9, 1.0, -0.6], 48, { dof: 0.5, focus: sick, rig: { on: sick, ...REDRIM } });
      const lect = () => shot(g, sick, { a: 0.35, d: 2.6, h: -0.6, size: 1.9, eye: 0.55, dof: 0.4, rig: REDRIM });
      sick.form = 'rant'; const wave = g.every(() => { sick.formK = 0.4 + 0.4 * Math.sin(g.time * 2.3); });
      yield cuts(g, 'bondgirl', [lect(), shot(g, sick, { a: 0.6, d: 1.7, h: -0.35, size: 0.9, rig: REDRIM }), camAt([0.95, 0.75, 1.1], [0.3, 0.2, 0.55], 40, { dof: 0.7, focus: me, rig: { on: me, ...DAYKEY } }), () => { sick.walk([-1.4, -0.8], { speed: 0.8, face: me }); return low; }], { keep: true });
      wave.remove(); sick.form = null;
      // Tommy lets himself in
      g.music(null); g.sfx('door'); tom.show(); tom.place([1.5, 3.6, PI], 'sad'); tom.gait = 'walkSlow'; tom.walk([1.2, 1.6], { speed: 0.9 });
      g.cam(camAt([-0.6, 0.5, 0.2], [1.4, 1.2, 3.0], 45, { dof: 0.4, focus: tom, rig: { on: tom, ...DAYKEY } })); yield 2.0;
      yield g.cut(() => { sick.place('f4', 'recline'); sick.eyes = true; me.place([-0.4, 0.9, 1.0], 'recline'); tom.place([0.9, 1.0, 0], 'sitGround'); tom.face([-0.4, 1.7], true); tom.look(me); me.look(tom); });
      g.music('numb'); g.intensity = 0.2;
      const two = together(g, [me, tom], { a: 0.1, d: 3.0, h: 0.05, pad: 0.5, eye: 0.25, rig: DAYKEY });
      const cv = { tommy: [shot(g, tom, { a: 0.3, d: 1.8, size: 0.7, rig: DAYKEY }), shot(g, tom, { a: 0.2, d: 1.8, size: 0.52, push: 0.08, rig: DAYKEY })], renton: [shot(g, me, { a: -0.2, d: 1.7, size: 0.75, rig: DAYKEY })], '*': two };
      yield cover(g, 'tom1', cv, { keep: true, at: { 0: two } });
      yield ask(g, 'What do you say to Tommy?', 'tom', 'AB', { cover: cv, hold: cv.tommy[0], keep: true, flags: ['confessed'] });
      yield cover(g, 'tom2', cv, { keep: true, at: { 1: { ...two } }, on: { 0: () => tom.react('sigh'), 1: () => { me.look(null); me.eyes = true; } } });
      yield end(g, 0.5);
    } }),

  scene({ id: 'carehome', title: 'Forty quid', place: 'Seaview House care home', set: 'carehome', look: 'overcast', inside: 'day', amb: 'room', music: null, card: false,
    ins: { bake: [0.9, 1.0, 1.02], bakeI: 1.3, lampI: 0.5, sun: 0.8 }, lookMod: { sat: 0.95, con: 1.06 },
    me: ['renton', [1.2, -1.0, -5.0, 0], 'idle', { free: true }], cast: { spud: ['spud', [2.2, -0.05, -5.1, -0.5], 'nervous', { free: true }],
      oldwoman: ['oldwoman', 'c1', 'sit', { fixed: true }], oldman: ['oldman', 'c4', 'sit', { fixed: true }] },
    *run(g) {
      forms(g); const me = g.me, [spud, nan, granda] = cast(g, 'spud', 'oldwoman', 'oldman');
      const T = g.pos('set'), fx = Math.sin(T.ry), fz = Math.cos(T.ry);
      const tv = g.prop('bigtv', T), scr = { on: true };
      telly(g, { x: T.x + fx * 0.262 - fz * 0.06, y: T.y + 0.26, z: T.z + fz * 0.262 + fx * 0.06, ry: T.ry, w: 0.45, h: 0.35 }, pictures.race, { st: scr });
      const glow = g.light([T.x + fx, 1.2, T.z + fz], '#a0c0ff', 0.4, 4);
      me.b.y = -0.05; spud.b.y = -0.05;
      // from behind the residents, two heads at the window
      yield over(g, 'care.0', camAt([-3.3, 1.35, 2.9], [-1.5, 1.2, -4], 50, { to: [-2.6, 1.35, 2.4], atTo: [0.5, 1.3, -4], dur: 5, dof: 0.2 }));
      jump(g, () => { me.place([0.3, -0.05, -5.2, 0], 'idle'); spud.place([1.5, -0.05, -5.3, 0], 'nervous'); face(me, spud); });
      const out = { spud: single(g, spud, { from: [0.2, 1.6, -5.8], size: 0.9 }), renton: single(g, me, { from: [1.6, 1.6, -5.8], size: 0.9 }) };
      yield cover(g, 'care.1-2', out);
      // in over the sill
      g.cam(camAt([-0.8, 1.3, -1.6], [1.2, 1.1, -4], 50)); g.sfx('creak');
      for (const [p, x] of [[me, 0.85], [spud, 1.55]]) {
        p.place([x, -0.05, -4.6, 0], 'idle'); p.act('vault', 0.9); g.sfx('vault', 0.6);
        yield g.tween(0.8, u => { p.b.z = lerp(-4.6, -3.2, u); p.b.y = Math.sin(u * PI) * 0.6; }, 'linear');
        p.b.free = false; p.place([x, -3.2, -1.2], 'idle'); g.sfx('land', 0.5);
      }
      g.music('comic'); g.intensity = 0.3;
      g.over('old1'); nan.look(me); spud.walk([-1.3, -0.6], { speed: 1.8, face: 'tv' });
      yield g.use('tv', 'Unplug the television', { goal: 'Cross to the television', quiet: true, gait: 'sneak', speed: 1.6, r: 1.4, h: 1.3, act: 'reach', sfx: 'switch' });
      scr.on = false; glow.remove(); g.sfx('static', 0.3);
      jump(g, () => { me.place('lift', 'idle'); spud.place(g.near(me, 1.2), 'idle'); });
      yield over(g, 'old2', single(g, granda, { a: 0.3, d: 1.6, size: 0.9 }), { on: { 0: () => granda.act('no') }, keep: true });
      tv.hidden = true; me.pose('carry'); spud.pose('carry'); me.overlay = spud.overlay = 'hands';
      const held = g.prop('bigtv', { x: (me.x + spud.x) / 2, y: 0.85, z: (me.z + spud.z) / 2, ry: me.ry - PI / 2 }, { s: 1.15 });
      nan.look(me); granda.look(me); me.look(nan); spud.look(nan);
      const cv = { oldwoman: single(g, nan, { from: [-4.3, 1.3, -1.0], size: 0.85 }), oldman: single(g, granda, { a: -0.2, d: 1.5, size: 0.85 }),
        renton: group(g, [me, spud], { from: [-4.6, 1.5, -0.2], pad: 0.5, drop: 0.25 }), spud: single(g, spud, { from: [-4.5, 1.5, -0.4], size: 1.1 }) };
      yield cover(g, 'old3', cv, { keep: true });
      const i = yield ask(g, 'Where is the television going?', 'care', 'AB', { cover: cv, hold: cv.oldwoman, keep: true });
      if (i === 0) nan.act('wave', 1.2); else granda.act('no');
      held.remove(); me.look(null); spud.look(null); g.intensity = 0.7;
      yield g.play('haul', { goal: 'Carry the television out to the fire door', prop: 'bigtv', s: 1.15, h: 0.85, helper: 'spud', to: 'end', speed: M.haulMps, drops: M.haulDrops, label: 'Keep the telly level', quiet: true, weight: 0.8,
        watchers: ['oldwoman', 'oldman'], dropLines: ['carryBarks.1', 'carryBarks.0'],
        beats: [{ at: g.pos([-3.4, -0.6]), r: 1.5, say: 'carryBarks.0' }, { at: g.pos([-1.2, 1.4]), r: 2, say: 'carryBarks.3', fn: () => nan.act('wave', 1.4) }, { at: g.pos('gap'), r: 1.8, say: 'carryBarks.2' },
          { at: g.pos([7.5, 2]), r: 2, fn: () => { g.sfx('flush', 0.5); g.intensity = 1; } }] });
      yield quiet(g, 2);
      g.music(null); g.sfx('door');
      // what is left behind
      jump(g, () => { me.hide(); spud.hide(); nan.look(null); granda.look(null); nan.pose('sit'); granda.pose('sit'); });
      g.grade({ drain: 0.5 }, 2);
      yield montage(g, 'careOut', [camAt([T.x + fx * 2.2, 1.2, T.z + fz * 2.2], [T.x, 0.7, T.z], 40, { push: 0.15, dof: 0.4 }), single(g, nan, { from: [-3.9, 1.3, -1.6], size: 1.6, push: 0.12, dof: 0.3 })], { keep: true });
      yield end(g, 0.6);
    } }),

  scene({ id: 'ask', title: 'A crumpled tenner', place: 'The back room', set: 'stained', look: 'overcast', inside: 'night', amb: 'flat', music: null, card: false,
    ins: { lamp: [1.0, 0.72, 0.4], lampI: 1.0, exp: 1.2, amb: 0.08 }, lookMod: { sat: 1.05, con: 1.12 }, grade: { grain: 0.25, haze: 0.15 },
    me: ['renton', 'renton', 'recline'], cast: { tommy: ['tommy', 'tommy', 'sit'] }, need: ['n_tenner'],
    *run(g) {
      forms(g); const me = g.me, tom = g.who('tommy');
      glassLight(g, [{ x: 0.0, z: -0.4, w: 0.9, d: 1.6, c: [0.1, 0.16, 0.01] }, { x: 1.0, z: -0.4, w: 0.9, d: 1.6, c: [0.18, 0.11, 0.01] }]);
      g.light([-0.6, 1.8, -1.9], '#ffb060', 0.5, 4);
      const dim = { k: 1 }; dimmer(g, dim);
      const wide = camAt([-2.2, 1.15, -0.9], [0.4, 0.95, -1.5], 50, { dof: 0.2 });
      const note = { off: true }, taken = { off: true };
      inHand(g, 'tommy', 'n_tenner', note, { along: 0.15, rx: 1.1, rz: 0.2, s: 1.0 });
      inHand(g, 'renton', 'n_tenner', taken, { bone: ['handL', 'handR'], along: 0.1, off: [0, 0.03, 0.03], rx: 0.8, s: 1.2 });
      const cv = { tommy: [single(g, tom, { a: 0.15, d: 1.3, size: 0.75, dof: 0.7 }), single(g, tom, { a: -0.2, d: 1.2, size: 0.6, dof: 0.8, push: 0.1 })],
        renton: [single(g, me, { a: -0.45, d: 1.5, h: 0.15, size: 1.0, dof: 0.6 }), single(g, me, { a: 0.5, d: 1.4, h: 0.1, size: 0.8, dof: 0.7 })], '*': wide };
      tom.form = 'hunch';
      g.cam(wide); yield 1.2;
      yield cover(g, 'ask1', cv, { keep: true, on: { 1: () => { tom.form = null; }, 3: () => { me.form = 'away'; me.formK = 1; } } });
      g.music('dread'); g.intensity = 0.2;
      yield cover(g, 'ask2', cv, { keep: true, at: { 0: cv.tommy[1] }, on: { 1: () => { note.off = false; tom.form = 'offer'; tom.formK = 0.7; } } });
      note.off = false; tom.form = 'offer'; tom.formK = 0.7;
      // Nothing here is scored. Every answer ends in the same place.
      yield ask(g, 'Tommy is holding out a tenner.', 'ask', 'ABC', { cover: { ...cv, vo: cv.renton[1] }, hold: cv.tommy[0], keep: true, text: [null, null, 'Say nothing.'] });
      const insert = (st, p, a, d, h) => { const c = { x: st.at.x, y: st.at.y, z: st.at.z }, ang = p.ry + a, pos = [0, 0, 0], at = [0, 0, 0];
        const lay = k => { c.x = lerp(c.x, st.at.x, k); c.y = lerp(c.y, st.at.y, k); c.z = lerp(c.z, st.at.z, k); pos[0] = c.x + Math.sin(ang) * d; pos[1] = c.y + h; pos[2] = c.z + Math.cos(ang) * d; at[0] = c.x; at[1] = c.y; at[2] = c.z; };
        lay(1); let n = 0; g.every(dt => lay(n++ < 3 ? 1 : 1 - Math.exp(-3 * dt)));
        return { mode: 'shot', pos, at, to: pos, atTo: at, fov: 32, dof: 0.9 }; };
      yield cuts(g, 'ask3', [() => { tom.formK = 1; return insert(note, tom, 0.55, 0.5, 0.12); },
        () => { note.off = true; tom.form = null; me.form = 'weigh'; taken.off = false; g.sfx('paper', 0.5); return single(g, me, { a: 0.3, d: 1.5, h: 0.3, size: 1.0, drop: 0.22, push: 0.15 }); }], { keep: true });
      g.music(null); yield g.fade(1, 0.8); g.amb('drone'); yield 1.2;
      jump(g, () => { taken.off = true; me.form = null; me.hide(); tom.place('lying', 'sprawl'); tom.eyes = true; dim.k = 0.7; dim.sat = 0.6; });
      g.cam(camAt([0.5, 2.8, -1.5], [0.5, 0.3, -2.08], 55, { to: [0.4, 2.4, -1.6], dur: 5, dof: 0 }));
      yield g.fade(0, 1.5); yield 2.5; yield end(g, 1.2);
    } }),

  scene({ id: 'burgle', title: 'Jewellery steak', place: "Somebody else's flat", set: 'burgled', look: 'overcast', inside: 'dim', amb: 'flat', music: null, card: false,
    ins: { bakeI: 0.9, lampI: 1.1, lamp: [1.0, 0.8, 0.55] }, lookMod: { sat: 0.95, con: 1.1 }, grade: { grain: 0.2 }, need: ['n_crowbar', 'n_peas'],
    me: ['spud', 'close2', 'idle', { hidden: true }], cast: { begbie: ['begbie', 'close', 'idle', { hidden: true }], sickboy: ['sickboy', 'close3', 'idle', { hidden: true }] },
    *run(g) {
      forms(g); const me = g.me, [beg, sick] = cast(g, 'begbie', 'sickboy');
      const door = g.prop('n_door', 'hinge'), bar = { off: false }, bar2 = { off: true };
      fist(g, 'begbie', 'n_crowbar', bar); fist(g, me.id, 'n_crowbar', bar2, { tilt: 0.5 });
      const clock = g.prop('n_clock', 'clock'), joint = g.prop('n_joint', 'joint');
      // the door comes in
      g.cam(camAt([0.2, 1.0, 1.6], [1.6, 1.1, 4.5], 50, { dof: 0.2 })); yield 0.8;
      g.sfx('thud'); g.shake(0.2); g.tween(0.2, u => { door.ry = Math.sin(u * PI) * 0.05; }); yield 0.7;
      for (const p of [me, beg, sick]) p.show();
      g.sfx('smash', 0.7, 0.6); g.sfx('slam'); g.shake(0.6); g.burst('debris', [2.0, 1.0, 4.5], 16); g.burst('dust', [1.6, 1.0, 4.3], 8);
      beg.act('kick', 0.6); g.tween(0.35, u => { door.ry = u * 1.75; }, 'out');
      g.music('heist'); g.intensity = 0.6; yield 0.9;
      beg.form = 'tote'; beg.gait = 'swagger'; beg.walk([[1.6, 4.2], [1.3, 2.6]], { speed: 1.3 }); sick.walk([[1.6, 4.4], [2.2, 3.3]], { speed: 1.3 }); me.walk([[1.6, 4.4], [0.7, 3.4]], { speed: 1.3 });
      yield 2.2;
      jump(g, () => { beg.place([1.2, 2.2, 0], 'idle'); me.place([0.5, 3.2, 0], 'nervous'); sick.place([1.9, 3.0, 0], 'arms'); face(beg, me); sick.face(me, true); });
      const cv = { ...singles(g, { begbie: 0.45, spud: -0.5, sickboy: -0.4 }), '*': group(g, [beg, me, sick], { from: [-1.2, 1.6, 1.4] }) };
      yield cover(g, 'burgle', cv, { at: { 0: single(g, beg, { a: -0.4, d: 1.9, size: 1.4, drop: 0.22 }) }, on: { 0: () => { beg.form = 'brandish'; }, 1: () => { beg.form = 'tote'; }, 2: () => sick.act('shrug') } });
      beg.form = null; bar.off = true;
      beg.walk('mantel', { speed: 1.4, anim: 'work' }); sick.walk('bureau', { speed: 1.4, anim: 'work' });
      // Spud trudges through to the kitchen
      jump(g, () => { me.place([0.6, 0.6, PI], 'idle'); me.walk([[0.9, -0.8], [1.3, -1.8]], { speed: 2.2 }); });
      g.cam(camAt([-1.6, 1.9, -3.4], [0.6, 1.2, -1.4], 55, { dof: 0.2 })); yield g.until(() => !me.walker, 2);
      me.place([1.3, -1.8, -2.4], 'idle');
      let clocked = false; const aside = g.fork(function* () { yield 4; yield quiet(g, 6); clocked = true; clock.remove(); sick.hold('n_clock'); g.over('b4'); yield 5; sick.hold(null); });
      const racket = g.fork(function* () { for (;;) { yield 2.5 + g.rand() * 2; g.sfx(['drawer', 'rattle', 'thud', 'clink'][Math.floor(g.rand() * 4)], 0.3); } });
      const K = (at, label, x = {}) => ({ at, label, r: 1.2, h: 1.2, ...x });
      yield g.play('kitchen', { goal: 'Do the kitchen, Spud', verb: 'Rummage', sec: 60, time: M.rummageSec, soft: true, after: 2, weight: 0.6,
        room: [-3.5, -4.5, 3.5, -1.26],
        spots: [K('fridge', 'The freezer', { h: 1.5 }), K('cutlery', 'The cutlery drawer', { start: 'drawer' }), K('larder', 'The larder'), K('dresser', 'The biscuit tin'), K('sink', 'Under the sink', { act: 'pick', h: 0.7 })],
        duds: [{ over: 'b1', text: 'Peas', sfx: 'rattle', fn: it => { for (let i = 0; i < 3; i++) { const p = g.prop('n_peas', me, { dy: 1.1 }); g.glide(p, { x: me.x + (g.rand() - 0.5) * 1.6, y: 0.01, z: me.z + (g.rand() - 0.5) * 1.6, ry: g.rand() * 6 }, 0.5 + i * 0.1, { arc: 0.5 }); } } },
          { text: 'Teabags. Hundreds of teabags.', sfx: 'rattle' }],
        prize: { over: 'b2', text: 'A very suspicious joint of beef', sfx: 'thud', fn: () => { joint.remove(); } } });
      joint.remove(); aside.cancel(); racket.cancel(); clock.remove();
      g.cam(single(g, me, { from: [clamp(me.x + (me.x > 0 ? -1.6 : 1.6), -3, 2.6), 1.7, -1.6], size: 1.3 }));
      if (!clocked) g.over('b4');
      yield quiet(g, 9);
      // open it
      const B = g.pos('board');
      jump(g, () => { me.place('chop', 'idle'); sick.place('chop2', 'arms'); sick.hold(null); sick.face(B, true); beg.place([-0.9, -3.3, 0], 'arms'); beg.face(B, true); bar.off = true; bar2.off = false; });
      const J = g.prop('n_joint', B, { s: 1.3, ry: PI + 0.3 }), ice = {};
      chips(g, ice, { floor: 0.762, box: [B.x - 0.65, B.z - 0.45, B.x + 0.65, B.z + 0.35] });
      g.light([B.x + 0.3, 2.0, B.z - 0.4], '#fff0e0', 0.35, 3);
      yield g.play('crack', { goal: 'Crack open the frozen joint', obj: J, chips: ice, at: [B.x, B.y + 0.18, B.z], cam: camAt([B.x - 0.9, 1.6, B.z - 0.9], [B.x, 1.1, B.z + 0.35], 55, { dof: 0.2 }), weight: 0.5 });
      J.remove(); g.prop('n_split', B, { s: 1.25, ry: PI }); g.sfx('crunch', 0.9, 0.7); g.sfx('clink', 0.6); g.burst('glint', [B.x, B.y + 0.1, B.z], 16, 0.6); ice.hit(B.x, B.y + 0.15, B.z, 24, 1.1);
      g.slowmo(0.3, 0.8); g.cam(camAt([B.x + 0.2, B.y + 0.6, B.z - 0.6], [B.x, B.y + 0.05, B.z], 42, { push: 0.2, dof: 0.6 })); yield 1.6;
      bar2.off = true; me.pose('cheer'); sick.pose('idle');
      yield cuts(g, 'b3', [single(g, me, { a: 0.35, d: 1.8, h: -0.1, size: 1.5 }), single(g, sick, { a: 0.4, d: 1.3 })], { on: { 1: () => { me.pose('proud'); sick.act('shrug'); } } });
    } }),

  scene({ id: 'car', title: 'Automotive', place: 'Leith Walk, evening', set: 'leith', look: 'dusk', amb: 'night', music: 'spree', card: false, lookMod: { sat: 1.0, con: 1.1, exp: 1.3 }, grade: { grain: 0.2 },
    me: ['renton', [6.6, 29, PI]], cast: { spud: ['spud', [7.4, 30, PI], 'idle', { hidden: true }], owner: ['man2', [8.2, 34, PI], 'angry', { hidden: true, extra: true }] }, extra: ['man', 'woman', 'man3', 'woman2'],
    *run(g) {
      forms(g); const me = g.me, [spud, owner] = cast(g, 'spud', 'owner');
      g.card('Automotive', 'Evenings'); g.intensity = 0.5;
      const car = g.prop('hatch2', [3.8, 25, PI], { solid: [0.84, 2.0, 1.4] }), alarm = hazards(g, car);
      const hole = g.prop('n_smash', [4.52, 1.1, 24.95, PI / 2], { rx: -0.36, hidden: true, s: 0.8 });
      traffic(g, { x: -1.8, z0: -110, z1: 110, dir: 1, n: 2, models: ['cab', 'saloon2'], speed: 10 });
      g.light([6.5, 3.5, 25], '#ffb070', 1.2, 10);
      me.walk([5.6, 27.2], { speed: 1.2, face: -2.4 });
      yield over(g, 'car.0', camAt([1.6, 0.8, 21.5], [5, 1.1, 26], 45, { to: [1.8, 0.9, 22.2], dur: 4 }));
      yield g.use([5.0, 25], 'Put the window in', { goal: 'Break into the car', quiet: true, r: 1.6, h: 1.3 });
      jump(g, () => me.place([5.15, 25, -PI / 2], 'idle'));
      g.cam(camAt([6.8, 1.5, 22.8], [4.6, 1.1, 25], 45)); me.act('punch', 0.5); yield 0.15;
      hole.hidden = false; g.sfx('smash'); g.burst('glass', [4.6, 1.1, 25], 30); g.shake(0.3); g.hitstop(60); alarm.on = true; g.music('tense'); g.intensity = 0.9;
      yield 0.9;
      // inside, at the dashboard
      const D = [0, -30, 25];
      const dash = g.prop('n_dash', [...D, 0]);
      me.place([5.0, 25, -PI / 2], 'idle'); me.form = 'leanIn'; me.formK = 1;
      yield g.play('rock', { goal: 'Work the stereo out of the dashboard', at: [D[0], D[1] + 0.752, D[2] - 0.02, 0], lines: 'car.1', mid: 'carAlarm', soft: true, weight: 0.6 });
      dash.remove(); me.form = null; me.hold('n_stereo');
      jump(g, () => me.place([5.6, 24.6, 2.6], 'idle'));
      yield over(g, 'carDone', single(g, me, { a: 0.5, d: 1.8, size: 1.3, push: 0.1 }), { on: { 0: () => { me.form = 'inspect'; } } });
      me.form = null; me.hold(null);
      // away down the Walk
      owner.show(); owner.place([8.0, 36, PI], 'angry'); spud.show(); spud.place([7.2, 22, PI], 'idle'); me.place([6.8, 24, PI], 'idle');
      g.music('chase'); g.sfx('slam');
      g.over('cat1');
      yield g.play('chase', { goal: 'Leg it down the Walk', route: [[6.8, 24], [7, -10], [7, -62]], chasers: ['owner'], buddy: 'spud', lead: 12, loot: false, traffic: false, crowd: 6, width: 1.6, pace: 0.9, soft: true, weight: 0.6,
        beats: [{ at: 0.45, fn: () => { alarm.on = false; g.over('cat3'); } }] });
      alarm.on = false;
      if (!g.heard.some(l => l.id === 'cat3.0')) g.over('cat3');
      owner.hide();
      jump(g, () => { me.place([-6.8, -8, -PI / 2], 'lean'); spud.place([-7.0, -11, -PI / 2], 'lean'); });
      g.music(null);
      g.cam(camAt([-3.5, 1.4, -5], [-7.5, 1.3, -10], 45, { to: [-4, 1.5, -6], dur: 6 }));
      me.walk('close', { speed: 1.2 }); spud.walk([-8.5, -10.4], { speed: 1.0 });
      yield quiet(g, 8); yield 0.5;
    } }),

  scene({ id: 'takings', title: 'Takings', ...ROOM, music: 'numb', card: false, grade: { haze: 0.12, grain: 0.25, drain: 0.25 },
    me: ['renton', [-1.0, -1.6, 0], 'idle'], cast: { swanney: ['swanney', [-2.0, -3.0, 0.5], 'arms'], sickboy: ['sickboy', [0.9, 0.6, -2.2], 'talk'], tommy: ['tommy', 'f2', 'sprawl', { ...MAT, eyes: true }], spud: ['spud', 'f0', 'recline', { eyes: true }] },
    *run(g) {
      forms(g); const air = den(g, { red: 1.2 }); const me = g.me, [swan, sick, tom] = cast(g, 'swanney', 'sickboy', 'tommy'); g.intensity = 0.3;
      // a week's takings heaped in the corner
      for (const [k, x, y, z, r, s] of [['bigtv', -2.2, 0, 3.6, 2.5, 1], ['bigtv', -2.25, 0.52, 3.65, 2.8, 0.75], ['n_carton', -1.6, 0, 3.95, 3.0, 1], ['n_boombox', -1.6, 0.34, 3.95, 2.9, 0.8], ['n_carton', -2.75, 0, 3.1, 2.0, 1.1],
        ['n_kettle', -2.75, 0.37, 3.1, 2.2, 1], ['n_crate', -1.75, 0, 3.3, 2.6, 1], ['videos', -1.8, 0.25, 3.42, 2.6, 0.5], ['n_books', -2.3, 0, 3.05, 2.7, 0.8], ['n_alarm', -2.0, 0, 2.95, 2.5, 1.2], ['n_meter', -1.45, 0, 3.55, 2.8, 1], ['n_tin', -1.6, 0.25, 3.25, 2.6, 1], ['n_raffle', -1.85, 0.25, 3.2, 2.2, 1.3], ['n_binbag', -3.1, 0, 2.6, 1, 0.9]]) g.prop(k, [x, y, z, r], { s });
      const book = { n: 0 }, rows = [['Televisions', '£40'], ['Video recorders', '£25'], ['Wedding rings', '£15'], ['Gas meters', '£8'], ['Collection tins', '£6'], ['School raffle', '£30'], ['Guide dog fund', '£22']];
      ledger(g, { x: -0.05, y: 1.48, z: 4.28, ry: PI, w: 1.9, h: 1.75, gain: 0.12, hand: 'n_tally' }, rows, book);
      g.light([-0.6, 2.6, 1.8], '#ffe0c0', 0.7, 5, { to: [-1.0, 1.0, 4.0], angle: 0.7, soft: 0.8 });
      face(me, swan);
      // Sick Boy holds forth one more time
      sick.place([1.2, -0.5, -1.6], 'talk'); me.place([-0.6, 1.6, 1.9], 'sitGround'); swan.place('host', 'arms');
      yield cuts(g, 'persona', [camAt([-1.9, 0.95, -0.9], [3.8, 1.25, -1.3], 44, { to: [-1.6, 0.95, -0.9], dur: 6, dof: 0.2, focus: sick, rig: { on: sick, ...DAYKEY, side: -1 } }), shot(g, sick, { a: -0.5, d: 1.7, h: -0.2, size: 0.7, rig: DAYKEY }),
        () => { sick.place([0.75, 1.35, 1.0], 'sprawl'); sick.eyes = true; return camAt([0.8, 2.8, 1.9], [0.7, 0.1, 1.4], 52, { to: [0.7, 2.3, 1.8], dur: 7, dof: 0, rig: { on: sick, ...DAYKEY, spill: 0.4 } }); }], { keep: true });
      // the inventory
      jump(g, () => { me.hide(); air.day = 1.3; });
      const [cat] = g.lines('cat2'), total = g.durOf(cat), parts = cat.text.split('. ');
      g.fork(function* () { for (let i = 0; i < rows.length; i++) { book.n = i + 1; g.sfx('stamp', 0.5, 0.9 + i * 0.04); const n = (parts[i] || '').length + 2; yield total * n / cat.text.length; } });
      yield montage(g, 'cat2', [camAt([0.2, 1.5, 1.5], [0.0, 1.47, 4.2], 40, { to: [-0.2, 1.47, 1.8], atTo: [-0.1, 1.45, 4.2], dur: 5, dof: 0.1, rig: false }), camAt([-0.9, 0.9, 2.0], [-2.1, 0.4, 3.5], 46, { to: [-1.3, 0.85, 2.0], dur: 4, dof: 0.5, rig: false })], { keep: true });
      book.n = rows.length;
      jump(g, () => { air.day = 1; me.show(); swan.place([-2.3, -3.2, 0.55], 'idle'); me.place([-1.5, -2.5, 0], 'idle'); face(me, swan); me.hold('cash'); me.form = 'offer'; me.formK = 0.8; });
      yield montage(g, 'cat4', [together(g, [swan, me], { from: [-1.2, 1.45, -1.2], pad: 0.4, min: 1.3, eye: 0.4, rig: REDKEY }), () => { me.hold(null); me.form = null; swan.hold('cash'); g.sfx('cash', 0.6); return shot(g, swan, { a: -0.4, d: 1.5, size: 0.65, push: 0.12, rig: REDKEY }); },
        () => { air.lamp = 0.3; return camAt([-0.9, 1.9, 1.6], [-2.5, 0.3, 0.8], 48, { push: 0.12, rig: { on: tom, ...DAYKEY } }); }], { keep: true });
      yield end(g, 0.5);
    } }),

  scene({ id: 'festival', title: 'The first day of the Festival', place: 'The Volley, August', set: 'volley', look: 'day', inside: 'dim', amb: 'pub', music: null,
    ins: { bake: [0.85, 0.9, 1.0], lamp: [1.0, 0.75, 0.5], lampI: 1.1, bakeI: 1.2 }, lookMod: { sat: 0.85, con: 1.1 }, grade: { grain: 0.2, haze: 0.2 },
    me: ['renton', seat(3), 'sit', { fixed: true }], cast: { spud: ['spud', seat(0), 'sit', { fixed: true }], tommy: ['tommy', seat(1), 'sit', { fixed: true }], begbie: ['begbie', seat(2), 'sit', { fixed: true }], sickboy: ['sickboy', seat(4), 'sit', { fixed: true }],
      tourist: ['tourist', 'door', 'idle', { hidden: true, hold: 'n_camera' }], keeper: ['man', 'keeper', 'work', { extra: true }], p1: ['oldman', 'bench2', 'sit', { extra: true }], p2: ['woman2', 'o3', 'sit', { extra: true }] },
    *run(g) {
      forms(g); const me = g.me, [spud, tom, beg, sick, tour] = cast(g, 'spud', 'tommy', 'begbie', 'sickboy', 'tourist'), five = ROW.map(id => g.who(id));
      g.prop('n_bench', [BX, BZ - 0.05, 0]); g.prop('n_longtable', [BX, BZ + 0.72, 0]);
      festival(g, [[[-5, 2.9, -1.0], [5, 2.9, -1.0], 0.35], [[-5, 2.9, 3.5], [5, 2.9, 0.5], 0.4], [[-5, 2.9, 0.5], [5, 2.9, 3.5], 0.4]],
        [{ x: -5.17, y: 1.7, z: -2.8, ry: PI / 2 }, { x: -5.17, y: 1.6, z: 0.25, ry: PI / 2 }, { x: 5.17, y: 1.6, z: -0.4, ry: -PI / 2 }, { x: 2.4, y: 1.7, z: 5.97, ry: PI }, { x: 4.6, y: 1.7, z: 5.97, ry: PI }]);
      const row = camAt([BX, 1.3, BZ + 3.6], [BX, 1.12, BZ], 31, { dof: 0.3 });
      const one = (p, s = 0.25, size = 0.8) => single(g, p, { a: s, d: 2.0, size, clear: 0.3 });
      yield over(g, 'fest', { ...row, pos: [BX, 1.35, BZ + 4.6], fov: 36, fovTo: 31, to: row.pos, dur: 7 }, { keep: true, on: { 0: () => { sick.pose('sit'); sick.hold('pint'); } } });
      sick.hold(null); sick.pose('sit');
      // a visitor
      tour.show(); tour.place([1.4, 3.4, PI], 'idle'); g.sfx('door'); tour.walk([[1.0, 1.8], [0.6, 0.0]], { speed: 1.6, face: beg });
      g.cam({ mode: 'shot', pos: [BX - 0.3, 1.75, BZ - 0.8], at: tour, fov: 40, dof: 0.3 });
      five.forEach((p, i) => g.after(0.6 + i * 0.25, () => p.look(tour)));
      yield g.until(() => !tour.walker, 3.5);
      jump(g, () => { tour.place([0.5, -0.3, 0], 'idle'); tour.face(beg, true); });
      const cv = { tourist: [single(g, tour, { a: 0.35, d: 1.8, size: 1.0 }), single(g, tour, { a: -0.3, d: 1.6, size: 0.8 })], begbie: [one(beg, 0.3), one(beg, 0.15, 0.62)], tommy: one(tom, 0.35), renton: one(me, -0.3), spud: one(spud, 0.4), vo: row };
      yield cover(g, 'tour1', cv, { keep: true, on: { 1: () => { beg.form = 'point'; }, 2: () => { beg.form = null; tour.act('wave'); } } });
      beg.form = null;
      tour.walk([[-2.6, -0.2], [-4.0, -1.6], [-4.8, -2.0]], { speed: 1.9 });
      g.cam(camAt([1.5, 1.6, 1.5], [-3.5, 1.2, -1.6], 45)); yield g.until(() => !tour.walker, 3.6);
      tour.hide(); g.sfx('door', 0.7); five.forEach(p => p.look(null));
      g.music('tense'); g.intensity = 0.3;
      jump(g, () => { beg.place([BX, BZ + 0.15, 0], 'idle'); tom.look(beg); me.look(beg); });
      const cv2 = { ...cv, renton: single(g, me, { a: -0.35, d: 1.8, h: 0.15, size: 0.8, hide: [beg] }), spud: single(g, spud, { a: 0.5, d: 1.8, size: 0.8, hide: [beg] }), begbie: [single(g, beg, { a: 0.3, d: 1.8, h: -0.15, size: 0.95 }), single(g, beg, { a: -0.25, d: 1.6, h: -0.1, size: 0.7, push: 0.12 })], tommy: single(g, tom, { a: 0.4, d: 1.6, h: 0.2, size: 0.8, hide: [beg] }) };
      yield cover(g, 'tour2', cv2, { keep: true, on: { 2: () => beg.look(tom) } });
      beg.look(me);
      yield ask(g, 'Begbie is on his feet.', 'tour', 'AB', { cover: { ...cv2, vo: cv.renton }, hold: cv2.begbie[0], keep: true, limit: 7, fallback: 1, text: [null, 'Say nothing.'] });
      beg.look(null); tom.look(null); me.look(null);
      yield over(g, 'tour3.0', cv.spud, { keep: true });
      // they follow. What happens next stays behind the door.
      g.music(null);
      const file = [beg, sick, me, spud, tom];
      jump(g, () => file.forEach((p, i) => { p.fixed = false; p.place([-4.5 + i * 0.55, -1.95 + i * 0.1 + (i % 2) * 0.25, -1.8], 'idle'); }));
      file.forEach((p, i) => g.fork(function* () { yield i * 0.15; yield p.walk([[-4.4, -1.95], [-5.0, -2.0]], { speed: 1.3 }); p.hide(); if (i === 0) g.sfx('door', 0.6); }));
      yield over(g, 'tour3.1', camAt([-0.4, 1.9, 0.3], [-4.8, 1.2, -1.9], 42, { to: [-2.6, 1.55, -1.5], atTo: [-5.2, 1.4, -2.0], dur: 6, dof: 0.3 }), { keep: true });
      five.forEach(p => p.hide()); g.sfx('slam', 0.8);
      g.cam(camAt([-3.0, 1.5, -1.9], [-5.2, 1.5, -2.0], 40)); yield 1.0;
      g.sfx('thud', 0.5, 0.7); yield 0.7; g.sfx('thud', 0.4, 0.6); yield g.fade(1, 0.6); yield 0.6;
    } }),

  scene({ id: 'taxi', title: 'Ohio', place: 'The back of a cab', set: 'taxi', look: 'overcast', inside: 'day', ins: { bakeI: 1.3, lampI: 0.3, sun: 0.3 }, amb: 'coach', music: null, card: false, grade: { drain: 0.25, grain: 0.2 },
    need: STREET, me: ['renton', 'r3', 'sit', { fixed: true }], cast: { tommy: ['tommy', 'r2', 'sit', { fixed: true, mood: 'guilty' }], begbie: ['begbie', 'r1', 'sit', { fixed: true }], sickboy: ['sickboy', 'j1', 'sit', { fixed: true }],
      spud: ['spud', 'j2', 'sit', { fixed: true }], cabbie: ['man', 'driver', 'drive', { extra: true }] },
    *run(g) {
      forms(g); const me = g.me, [tom, beg, sick, spud] = cast(g, 'tommy', 'begbie', 'sickboy', 'spud');
      street(g, { speed: 7 });
      g.every(() => { const b = Math.sin(g.time * 11) * 0.003; for (const p of [me, tom, beg, sick, spud]) p.dy = b; });
      const coat = g.prop('n_anorak', [-0.46, 0.6, 0.4, 2.6], { s: 0.7, rx: 0.12 }); g.prop('n_specs', [-0.44, 0.67, 0.36, 2.9], { s: 1.2 });
      sick.form = 'peruse';
      const back = camAt([0, 1.3, -0.78], [0, 1.0, 0.7], 68, { dof: 0.1 });
      const all5 = [me, tom, beg, sick, spud];
      const F = (p, x, z, size = 0.78) => single(g, p, { from: [x, 1.3, z], size, drop: 0.07, push: 0.04, dof: 0.25, clear: 0.4, hide: all5.filter(o => o !== p && (o.z > 0) !== (p.z > 0)) });
      const cv = { sickboy: F(sick, 0.15, 0.4), spud: F(spud, -0.15, 0.4), begbie: F(beg, -0.15, -0.35), tommy: F(tom, 0.15, -0.4), renton: F(me, 0.15, -0.35) };
      g.sfx('slam', 0.7); g.sfx('engine', 0.5);
      const pp = g.prop('n_passport', [-0.4, 0.95, -0.12, 0], { s: 1.3, rx: 0.6, hidden: true }); passport(g, pp);
      const onCoat = camAt([-0.2, 1.25, -0.05], [coat.x, coat.y + 0.05, coat.z], 45, { dof: 0.7, push: 0.15 });
      yield cover(g, 'taxi1', cv, { keep: true, at: { 0: () => { pp.hidden = false; return camAt([-0.38, 1.2, 0.08], [-0.4, 0.96, -0.12], 42, { dof: 0.8, push: 0.1 }); } },
        on: { 1: () => { pp.hidden = true; sick.hold('passport2'); }, 2: () => { sick.form = null; sick.hold(null); g.after(1.6, () => { if (g.talk?.line.id === 'taxi1.2') g.cam(onCoat); }); } } });
      pp.remove(); sick.form = null; sick.hold(null);
      yield cover(g, 'taxi2', cv, { keep: true, at: { 0: F(tom, 0.35, -0.3, 0.7) }, on: { 0: () => tom.look(me), 1: () => me.look([2, 1.2, 0.6]) } });
      tom.look(null); me.look(null);
      yield cover(g, 'split', cv, { keep: true, on: { 0: () => { beg.hold('cash'); beg.form = 'offer'; beg.formK = 0.8; }, 1: () => { beg.hold(null); beg.form = null; me.hold('cash'); g.sfx('cash', 0.5); } } });
      beg.hold(null); beg.form = null;
      g.music('numb'); g.intensity = 0.2;
      yield montage(g, 'last', [{ ...back, to: [0, 1.28, -0.6], dur: 4 }, { ...onCoat }, F(me, 0.05, -0.2, 0.68)], { keep: true });
      yield end(g, 1.5);
    } }),

  // Dawn. Nothing is played and nothing is scored. The door stays shut.
  scene({ id: 'dawn', title: 'Dawn', ...ROOM, ...DEN_COLD, grade: { drain: 0.3, grain: 0.25, haze: 0.1 },
    music: null, amb: 'drone', card: false, solemn: true, me: ['renton', [0.3, 1.0, 0.4], 'lie', { eyes: true }],
    cast: { sickboy: ['sickboy', [-1.0, -0.6, 1.0], 'recline', { eyes: true }], spud: ['spud', 'f0', 'lieSide', { ...MAT, eyes: true }], tommy: ['tommy', 'f1', 'recline', { eyes: true }], allison: ['allison', 'back', 'mourn', { hidden: true }] },
    *run(g) {
      forms(g); const me = g.me, [sick, spud, tom, ali] = cast(g, 'sickboy', 'spud', 'tommy', 'allison');
      const air = den(g, { cold: true, day: 1.2 });
      const DOOR = [-3.8, 1.2, -2.5], under = { k: 0.5 }; underDoor(g, { x: -3.88, z: -2.5, w: 0.92, ry: PI / 2 }, under);
      const vig = { k: 0.35 }; vignette(g, vig);
      // grey daylight over the floor while we look down on it
      const above = on => { air.day = on ? 1.35 : 1; };
      const top = on => ({ on, ...COLDKEY, lift: 0.8, spill: 0.5, key: 1.2 });
      const one = (who, o) => shot(g, who, { handheld: 0.06, rig: COLDKEY, ...o, size: (o.size || 0.9) * 0.85 });
      above(true);
      const door = (d = 3, o = {}) => camAt([-3.8 + d, 1.3, -2.5 + d * 0.35], DOOR, 40, { dof: 0.3, rig: false, ...o });
      g.fade(1, 0); g.cam(camAt([0.6, 2.9, 1.6], [0.1, 0.1, 0.4], 50, { to: [0.5, 2.3, 1.3], dur: 10, dof: 0, rig: top([me, sick]) }));
      yield 1.0; yield g.fade(0, 2.5);
      yield cuts(g, 'd1', [null, door(3.6, { to: [-1.0, 1.3, -1.5], dur: 9 })], { keep: true, gap: 1.0, on: { 1: () => above(false) } });
      above(false); g.ungrade(0.5); g.grade({ drain: 0.35 }, 1);
      yield cuts(g, 'd2', [camAt([-2.2, 0.3, -1.8], [-3.8, 0.3, -2.5], 40, { push: 0.1, rig: false }), () => { sick.eyes = false; sick.place([-1.2, -0.9, -2.3], 'kneelUp'); sick.face('back', true); return one(sick, { a: 0.5, size: 0.9 }); }], { keep: true });
      jump(g, () => { for (const p of [me, spud, tom]) { p.eyes = false; p.dy = 0; } sick.place([-2.7, -2.3, 0], 'idle'); sick.face(DOOR, true); spud.place([-1.7, -1.6, 0], 'nervous'); spud.face(DOOR, true); me.place([0.2, 0.6, 0], 'sitGround'); me.face(DOOR, true); tom.place([1.6, 0.2, 0], 'sitGround'); tom.face(DOOR, true); });
      yield cuts(g, 'd3', [one(spud, { a: 0.6, size: 1.0 }), () => { sick.walk([-3.3, -2.5], { speed: 0.8, direct: true }); return camAt([1.4, 1.0, 1.6], [-3.4, 1.2, -2.4], 40, { push: 0.15, dof: 0.3, focus: sick, rig: { on: [sick, spud], ...COLDKEY } }); }], { keep: true });
      // Sick Boy looks in. We stay on this side.
      g.sfx('creak', 0.6, 0.8); sick.hide(); g.cam(door(2.2)); yield 1.6;
      yield cuts(g, 'd4', [door(1.8, { push: 0.1 }), () => { tom.place([1.2, 0.0, 0], 'nervous'); tom.face(me, true); me.place([0.0, 0.3, 0], 'idle'); me.face(DOOR, true); return one(tom, { a: 0.4, size: 0.9 }); }], { keep: true });
      g.sfx('door', 0.4, 0.8);
      jump(g, () => { sick.show(); sick.place([-2.9, -1.9, 1.2], 'sitGround'); sick.form = 'weep'; spud.place([-2.2, -2.9, 0], 'mourn'); spud.face(DOOR, true); me.place([-0.8, -0.6, 0], 'idle'); me.face(DOOR, true); tom.place([0.4, -0.2, 0], 'sad'); tom.face(DOOR, true); });
      g.music('grief'); g.intensity = 0.2;
      yield cuts(g, 'd5', [camAt([1.8, 1.7, 1.8], [-2.8, 0.9, -2.2], 45, { to: [1.2, 1.6, 1.3], dur: 8, dof: 0.1, rig: { on: [me, sick, spud], ...COLDKEY } }), one(me, { a: 0.35, size: 0.8, push: 0.1 })], { keep: true, gap: 0.8 });
      yield cuts(g, 'd6', [door(2.0), one(spud, { a: 0.7, size: 0.85 })], { keep: true, on: { 1: () => { spud.form = 'weep'; } } });
      jump(g, () => { sick.form = null; sick.place([-1.9, -1.5, 0], 'sad'); face(sick, me); });
      yield cuts(g, 'd7', [one(me, { a: -0.3, size: 0.75, push: 0.12 }), one(sick, { a: 0.35, size: 0.75 })], { keep: true, gap: 0.8 });
      g.cam(one(me, { a: -0.15, size: 0.65, push: 0.05 })); yield 2.2;
      yield g.say('d8', { cam: false });
      g.music(null);
      // Allison comes out to him
      g.sfx('creak', 0.5, 0.8);
      jump(g, () => { ali.show(); ali.place([-2.6, -2.4, 0], 'sad'); ali.mood('grief'); me.place([-1.5, -1.7, 0], 'idle'); face(ali, me); sick.place([-2.6, -0.9, 2.0], 'sitGround'); sick.form = 'weep'; spud.place([-0.9, -3.0, 0], 'mourn'); spud.face(ali, true); });
      yield cuts(g, 'd9', [one(ali, { a: 0.4, size: 0.85 }), one(me, { a: -0.4, size: 0.75, push: 0.1 })], { keep: true, gap: 0.8 });
      yield g.fade(1, 1.0);
      jump(g, () => { me.place([0.7, 1.3, 0.3], 'lie'); me.eyes = true; ali.place([-0.2, 1.3, 0.2], 'lieSide'); ali.eyes = true; ali.mood(''); spud.form = null; spud.place('f4', 'sitGround'); spud.form = 'hunch'; tom.place('sofa', 'sit'); tom.seatY = SOFA.seatY; tom.form = 'hunch'; above(true); });
      g.cam(camAt([0.25, 3.1, 2.2], [0.25, 0, 1.2], 58, { to: [0.25, 2.8, 2.0], dur: 9, dof: 0, rig: top([me, ali]) }));
      yield 0.8; yield g.fade(0, 1.5);
      yield g.say('d10', { cam: false, gap: 0.8 });
      g.music('grief');
      sick.form = null; sick.form = 'hunch'; sick.mood('grief'); sick.look([-1.5, 0.2, -0.2]);
      above(false);
      yield over(g, 'd11', one(sick, { a: 0.3, h: 0.1, size: 1.3, push: 0.3, dur: 9, dof: 0.6 }), { keep: true });
      yield 2.0; g.tween(3, u => { under.k = 0.5 * (1 - u); });
      yield end(g, 3); yield 1.0;
    } }),
] });
