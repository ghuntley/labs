// The Great Outdoors: Tommy takes three hungover men to Rannoch Moor and asks whether it makes them proud.
import { chapter, scene } from '../../core/script.js';
import { Play, Route } from '../../play/base.js';
import { BUILT } from '../../cast/roster.js';
import lines from './lines/outdoors.js';
import { M, PI, ask, over, cuts, cover, camAt, camOn, ride, end, cast, quiet, forms, lerp, damp, clamp, wrap, dist2 } from './kit.js';
import { onBone } from '../leith/fx.js';
import { moor, PEAK } from './moor.js';

const MOOR = { set: 'moor', look: 'day', amb: 'moor', sun: [32, 120], lookMod: { fog: 0.0016, fogH: 0.012, sunI: 3.0, sat: 0.95, con: 1.1, exp: 0.95 }, grade: { grain: 0.15 }, place: 'Rannoch Moor' };
const RAIL = -3.4, TOP = 1.2, BX = 6, BZ = -84, DECK = 0.42;

// A shot from `pos` toward a far point, focused nearby so that shadows and grass stay with the camera.
function vista(pos, to, fov = 45, o = {}, near = 12) {
  const aim = (p, q) => { const d = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]) || 1; return [p[0] + (q[0] - p[0]) / d * near, p[1] + (q[1] - p[1]) / d * near, p[2] + (q[2] - p[2]) / d * near]; };
  const c = camAt(pos, aim(pos, to), fov, { dof: 0, ...o });
  if (o.to) c.atTo = aim(o.to, o.far || to);
  return c;
}
const G = (g, x, h, z) => [x, g.w.height(x, z) + h, z];

// Two diesel units running west along the line.
function train(g, x) {
  const a = g.prop('train', [x, 0.3, RAIL, -PI / 2]), b = g.prop('train', [x + 21, 0.3, RAIL, PI / 2]);
  const T = { x, v: 0, acc: 0, stop: null, set(x_) { T.x = x_; a.x = x_ - 10.5; b.x = x_ + 10.5; }, remove() { h.remove(); a.remove(); b.remove(); } };
  T.set(x);
  const h = g.every(dt => {
    if (T.stop !== null) { const d = T.x - T.stop; T.v = Math.max(0, Math.min(T.v, Math.sqrt(2 * 1.6 * Math.max(0, d)))); if (d < 0.02) { T.v = 0; T.stop = null; } }
    else T.v += T.acc * dt;
    T.set(T.x - T.v * dt);
  });
  return T;
}

// Blackface ewes grazing. They lift their heads at anyone who comes near.
function flock(g, spots) {
  const L = spots.map(([x, z, ry], i) => ({ b: g.prop('n_sheep', [x, z, ry], { dy: -0.03 }), h: g.prop('n_sheephead', [x, z, ry]), i, up: 0, yaw: 0, stare: null }));
  const pose = s => { const { b, h } = s; h.x = b.x + Math.sin(b.ry) * 0.4; h.z = b.z + Math.cos(b.ry) * 0.4; h.y = b.y + 0.62 - (1 - s.up) * 0.12; h.ry = b.ry + s.yaw; h.rx = lerp(1.15 + Math.sin(g.time * 5 + s.i) * 0.08, -0.05, s.up); };
  L.forEach(pose);
  g.every(dt => {
    for (const s of L) {
      const who = s.stare || (dist2(g.me, s.b) < 9 ? g.me : null);
      s.up = damp(s.up, who ? 1 : Math.max(0, Math.sin(g.time * 0.3 + s.i * 2) * 3 - 2), 3, dt);
      s.yaw = damp(s.yaw, who ? clamp(wrap(Math.atan2(who.x - s.b.x, who.z - s.b.z) - s.b.ry), -1.2, 1.2) : 0, 3, dt);
      pose(s);
    }
  });
  return L;
}
const FLOCK = [[-9, -27, -1.9], [-8, -24.5, -2.4], [-11, -22, 2.6], [-30, -30, 1], [-33, -27, 2], [-2, -52, -1.5], [0, -55, -2], [-20, -52, 1], [18, -98, 2.5], [-8, -108, 1]];

// Serious walkers. Stand-ins get a rucksack of their own.
function kitOut(g, ids) {
  ids.forEach((id, i) => { const p = g.who(id); if (!BUILT.has(p.model)) onBone(g, id, 'upperChest', [{ prop: i % 2 ? 'n_pack2' : 'n_pack', off: [0, -0.12, -0.13] }]); });
}
const HIKERS = (at, o = {}) => ({ man: ['hiker', at, 'idle', { voice: 'man', gait: 'walkFast', ...o }], woman: ['hiker2', at, 'idle', { voice: 'woman', gait: 'walkFast', ...o }], hiker3: ['man3', at, 'idle', { extra: true, gait: 'walkFast', ...o }] });
const HK = ['man', 'woman', 'hiker3'];

// ---------------------------------------------------------------- herding
const NATURE = {
  spud: { will: 0.9, pace: 1.0, sulk: ['sitGround', 'crouch'], moans: ['straggle.0', 'straggle.0'], reply: 'rally.0', call: 'herdBarks.1', off: 1.2 },
  sickboy: { will: 1.1, pace: 0.95, bog: 1.6, sulk: ['arms', 'angry'], moans: ['straggle.1', 'straggle.4'], reply: 'rally.1', call: 'herdBarks.2', off: -1.3, drift: 1 },
  renton: { will: 0.95, pace: 0.92, sulk: ['lie', 'recline'], moans: ['straggle.2', 'straggle.5'], reply: 'rally.2', call: 'herdBarks.3', off: 0.2 },
};

const NAME = { spud: 'Spud', sickboy: 'Sick Boy', renton: 'Renton' };

// Lead three reluctant walkers to the bridge. Each has his own store of will, which drains faster the further
// ahead Tommy gets and faster still in the bog. A shout costs breath: spent early it tops them up, spent late it gets them back on their feet.
class Herd extends Play {
  static id = 'trail';
  start() {
    const g = this.g, o = this.o, me = this.mine();
    this.controls = { move: true, act: 'C\'mon!', run: true }; this.help = 'Stay close to keep them going. Shout when someone flags, before they sit down.';
    this.R = new Route(g.path('walk')); this.to = this.spot(o.to); this.endS = this.R.project(this.to).s;
    this.marks_ = (o.stops || []).map(s => ({ ...s, s: this.R.project(g.pos(s.at)).s }));
    this.pack = o.group.map((id, i) => { const p = this.cast(id, null), N = NATURE[id]; p.gait = 'walk'; return { p, i, N, will: [0.3, 1.0, 0.85][i] + this.r(0, 0.05), sat: false, keen: 0, n: 0, flag: false, wander: 0 }; });
    this.breath = 1; this.patience = 1; this.sits = 0; this.cheers = 0; this.cool = 0; this.ci = 0; this.wave = 0;
    this.own({ remove: () => { me.form = null; } });
    this.bog = g.pos('bog');
    this.follow({ dist: 9, pitch: 0.3, shoulder: 0, yaw: this.R.dir(this.R.project(me).s + 4).ry });
  }
  moan(f, ref) { if (ref === f.N.moans[1]) f.moaned = true; this.say(ref); }
  inBog(p) { return Math.hypot((p.x - this.bog.x) / 7, (p.z - this.bog.z) / 5) < 1; }
  get reachM() { return this.easier(M.herdCallM); }
  shout() {
    const g = this.g, me = this.me;
    if (this.breath < M.herdBreath * 0.8) { g.sfx('breath', 0.6); g.toast('Out of breath', 'bad'); this.cool = 0.6; return; }
    this.breath = Math.max(0, this.breath - M.herdBreath); this.cool = 0.5; this.wave = 0.7; me.form = 'beckon'; g.sfx('whistle', 0.35, this.r(0.95, 1.1));
    let said = null, any = false;
    for (const f of this.pack) {
      if (dist2(f.p, me) > this.reachM) continue;
      any = true; f.keen = M.herdKeenSec; f.wander = 0;
      if (f.sat) { f.sat = false; f.will = 0.8; f.flag = false; f.p.pose('idle'); g.sfx('good', 0.5); this.rn = (this.rn || 0) + 1; said = this.rn % 2 ? [f.N.call, f.N.reply] : f.N.reply; }
      else { if (f.flag) { this.cheers++; g.sfx('good', 0.4, 1 + this.cheers * 0.05); g.toast(`${NAME[f.p.id]} keeps going`, 'good'); } f.will = Math.min(1.1, f.will + M.herdCheer); f.flag = false; }
    }
    if (!any) g.toast('Too far away to hear you');
    if (said) { if (Array.isArray(said)) { g.over(said[0], { now: true }); g.over(said[1]); } else this.say(said); } else if (!g.voice) this.say(this.ci++ % 2 ? 'herdBarks.0' : 'herdBarks.4');
  }
  tick(dt, inp) {
    const g = this.g, me = this.me, w = g.w;
    const mud = this.inBog(me);
    me.b.move(w, inp.mx || 0, inp.mz || 0, M.herdMps * (inp.run ? M.herdRunMul : 1) * (mud ? M.herdBogMul : 1), dt);
    if (mud && me.b.speed > 1 && (this.sq = (this.sq || 0) - dt) <= 0) { this.sq = 0.45; g.sfx('stepwet', 0.5, this.r(0.8, 1.1)); g.burst('earth', { x: me.x, y: me.y + 0.1, z: me.z }, 3); }
    this.breath = Math.min(1, this.breath + dt * this.easier(M.herdBreathPerSec)); this.cool -= dt;
    if (this.wave > 0 && (this.wave -= dt) <= 0) me.form = null;
    if (this.cool <= 0 && this.pressed()) this.shout();

    const myS = this.R.project(me).s, dir = this.R.dir(myS);
    let sat = 0, here = 0, near = null;
    for (const f of this.pack) {
      const b = f.p.b, d = dist2(b, me), wet = this.inBog(b);
      if (f.sat) { sat++; if (d < this.reachM) near = f; continue; }
      f.keen -= dt;
      const moving = d > 1.8 + f.i * 0.6;
      const k = (d > M.herdFarM ? M.herdFarMul : d < M.herdNearM ? M.herdNearMul : 1) * (wet ? M.herdBogDrain * (f.N.bog || 1) : 1) * (moving ? 1 : 0.3);
      f.will -= dt / this.easier(M.herdWillSec * f.N.will) * k;
      if (!f.flag && f.will < M.herdFlagAt) { f.flag = true; g.sfx('groan', 0.3, 0.9 + f.i * 0.1); if (f.n > 0 && !f.moaned && !g.voice) this.moan(f, f.N.moans[1]); }
      if (f.flag && d < this.reachM && !near) near = f;
      if (f.will <= 0) {
        if (this.pack.filter(q => q.sat).length < M.herdMaxSat) {
          f.sat = true; f.flag = false; this.sits++; b.stop(); f.p.pose(f.N.sulk[f.n % 2]); g.sfx(f.i === 2 ? 'thud' : 'groan', 0.4);
          this.moan(f, f.N.moans[f.n++ % 2]); sat++; continue;
        }
        f.will = 0.05;
      }
      // Sick Boy picks his own fastidious way round the wet bits
      if (f.N.drift && f.keen <= 0 && f.will < 0.6) f.wander = Math.min(1, f.wander + dt * 0.5); else f.wander = Math.max(0, f.wander - dt);
      const back = 0.6 + f.i * 0.8, off = f.N.off * 1.6 + f.wander * -3;
      const tx = me.x - dir.fx * back - dir.fz * off, tz = me.z - dir.fz * back + dir.fx * off;
      if (moving || f.wander > 0.2 && Math.hypot(tx - b.x, tz - b.z) > 1.5) {
        const sp = M.herdFollowMps * f.N.pace * (f.keen > 0 ? M.herdKeenMul : 1) * (f.flag ? 0.7 : 1) * (d > 4.5 ? 1.25 : 1) * (wet ? M.herdBogMul : 1);
        f.p.gait = f.keen > 0 ? 'walkFast' : f.flag ? 'stagger' : 'walk';
        b.toward(w, { x: tx, z: tz }, sp, dt, { ghost: true, near: 0.4 });
        if (w.depth(b.x, b.z) > 0.1 && this.r() < dt * 3) { g.burst('splash', { x: b.x, y: b.y + 0.2, z: b.z }, 4, 0.6); if (this.r() < 0.3) g.sfx('splash', 0.25); }
      } else { b.move(w, 0, 0, 2, dt, true); b.face(me.x, me.z, dt, 3); }
      if (dist2(b, this.to) < M.herdArriveM) here++;
    }
    for (const s of this.marks_) if (!s.done && myS >= s.s) { s.done = true; if (this.call(s.fn || s.say)) return; }

    this.patience -= dt / this.easier(M.herdPatienceSec) * (0.7 + sat * M.herdSatDrain);
    this.prompt = near ? (near.sat ? 'Get him up' : 'Encourage') : '';
    g.mark([{ p: this.to }, ...this.pack.filter(f => f.sat || f.flag).map(f => ({ p: f.p.b, small: true, h: f.sat ? 1.5 : 2.2 }))]);
    g.meter('p', "Tommy's patience", this.patience, { kind: this.patience < 0.3 ? 'bad' : 'good' });
    g.meter('b', 'Breath', this.breath, { kind: this.breath < M.herdBreath ? 'warn' : 'good' });
    const low = this.pack.filter(f => !f.sat).sort((a, b) => a.will - b.will)[0];
    g.meter('w', sat ? `${sat} sitting down` : low && low.flag ? `${NAME[low.p.id]} is flagging` : 'Morale', sat ? 0 : low ? low.will : 0, { kind: sat || low?.flag ? 'warn' : 'good' });
    g.intensity = 0.35 + sat * 0.2;
    if (dist2(me, this.to) < 4.5) {
      if (here === this.pack.length) { for (const f of this.pack) f.p.b.stop(); me.form = null; return this.finish(clamp(0.45 + this.patience * 0.5 + this.cheers * 0.04 - this.sits * 0.03, 0.4, 1), { sits: this.sits }, 0.4); }
      if (!this.told) { this.told = true; g.toast('Wait for the others'); }
    } else this.told = false;
    if (this.patience <= 0) this.fail('Even Tommy gave up');
  }
  auto() {
    const sat = this.pack.filter(f => f.sat).sort((a, b) => dist2(a.p, this.me) - dist2(b.p, this.me))[0];
    if (sat) return dist2(sat.p, this.me) < M.herdCallM * 0.8 ? { act: this.breath > M.herdBreath && this.cool <= 0 } : this.walk(sat.p.b);
    const far = Math.max(...this.pack.map(f => dist2(f.p, this.me)));
    const flag = this.pack.find(f => f.flag && dist2(f.p, this.me) < M.herdCallM * 0.8);
    const act = !!flag && this.breath > 0.6 && this.cool <= 0 && this.sits > 3;
    if (dist2(this.me, this.to) < 3 || far > 7) return { act };
    const s = this.R.project(this.me).s;
    return { ...this.walk(s > this.endS - 6 ? this.to : this.R.at(s + 5), false), act };
  }
}

// ---------------------------------------------------------------- the tirade
// Build the rant a line at a time. Pick each line before the moment passes, then hammer home its stresses as he says it.
class Rant extends Play {
  static id = 'rant';
  start() {
    const g = this.g, me = this.mine();
    this.controls = { move: false, act: 'Hammer it home' }; this.help = 'Pick your line quickly, then hit each beat as Renton lands it.';
    this.i = -1; this.fury = 0.25; this.kick = 0; this.hits = 0; this.all = 0; this.streak = 0; this.list = []; this.state = 'pick';
    this.own({ remove: () => { me.form = null; me.formK = 0; g.hush(); } });
    me.form = 'rant'; this.cam = this.o.rounds[0].cam;
    this.view(() => { const c = this.cam, u = this.kick * 0.08; return { pos: c.pos, at: c.at, fov: c.fov * (1 - u), roll: (c.roll || 0) + this.kick * 0.012 * (this.hits % 2 ? 1 : -1) }; });
    this.hud(); this.next();
  }
  hud() { this.g.meter('f', 'Contempt', this.fury, { kind: 'warn' }); this.g.count(clamp(this.i, 0, this.o.rounds.length), this.o.rounds.length, 'points made'); }
  next() {
    const g = this.g, o = this.o; this.i++; g.show(null); this.hud();
    if (this.i >= o.rounds.length) { return this.finish(clamp(this.fury, 0.3, 1), { fury: this.fury }, 0.3); }
    const r = o.rounds[this.i]; this.state = 'pick'; this.cam = r.hold || r.cam;
    this.call(function* (G) {
      const t0 = g.time, limit = M.rantPickSec;
      const k = yield g.choose(r.q || o.q, r.opts.map(ref => ({ text: g.lines(ref)[0].text })), { limit, best: G.i % 2, fallback: 0, cam: false });
      const quick = clamp(1 - (g.time - t0) / (limit * 0.6), 0, 1);
      G.fury = clamp(G.fury + quick * M.rantQuick, 0, 1); G.deliver(r, r.opts[k]);
    });
  }
  deliver(r, ref) {
    const g = this.g, d = g.durOf(g.lines(ref)[0]);
    this.state = 'say'; this.cam = r.cam; g.camN++; this.line = g.over(ref, { now: true }); this.until = this.t + d + 0.5; this.cutAt = r.cut ? this.t + d * 0.55 : 0; this.r_ = r;
    const n = clamp(Math.floor((d - 0.8) / M.rantBeatGapSec), 2, 5), gap = Math.max(0.7, (d - 1.2) / n);
    this.list = Array.from({ length: n }, (_, j) => ({ t: this.t + 1.0 + j * gap + (j % 2 ? 0.12 : 0), lane: 0, hit: 0 })); this.all += n;
    r.on?.(this); this.hud();
  }
  tick(dt, inp) {
    const g = this.g, me = this.me; this.kick = damp(this.kick, 0, 7, dt); me.formK = Math.max(this.kick, 0.15 + this.fury * 0.2);
    if (this.state !== 'say') return;
    const win = this.easier(M.rantWindowSec);
    if (inp.act) {
      const b = this.list.find(b => !b.hit && Math.abs(b.t - this.t) < win);
      if (b) {
        const pf = Math.abs(b.t - this.t) < M.rantPerfectSec; b.hit = 1; this.hits++; this.streak++; this.kick = 1;
        this.fury = clamp(this.fury + M.rantGain * (pf ? 1.2 : 0.8), 0, 1); g.sfx('thud', 0.35, 0.9 + Math.min(this.streak, 10) * 0.04); g.shake(pf ? 0.18 : 0.1); this.o.onJab?.(this, pf);
      } else if (this.list.some(b => !b.hit)) { this.streak = 0; this.fury = clamp(this.fury - M.rantLoss * 0.4, 0, 1); }
      this.hud();
    }
    for (const b of this.list) if (!b.hit && this.t - b.t > win) { b.hit = -1; this.streak = 0; this.fury = clamp(this.fury - this.harder(M.rantLoss), 0, 1); this.hud(); }
    g.show({ k: 'beats', list: this.list, lanes: 1, now: this.t, lead: M.rantLeadSec, label: 'Hammer it home' });
    g.intensity = 0.3 + this.fury * 0.7; this.o.onFury?.(this.fury, this);
    if (this.cutAt && this.t > this.cutAt) { this.cutAt = 0; this.cam = this.r_.cut; g.camN++; }
    if (this.t > this.until && this.list.every(b => b.hit)) { this.state = 'pick'; this.next(); }
  }
  auto() { return { act: this.state === 'say' && this.list.some(b => !b.hit && Math.abs(b.t - this.t) < 0.04) }; }
}

export default chapter({ id: 'outdoors', lines, games: { herd: Herd, rant: Rant }, scenes: [
  scene({ id: 'platform', title: 'Now what?', ...MOOR, place: 'Corrour station', music: 'wistful', amb: 'train', me: ['tommy', 't3', 'proud', { hidden: true }],
    cast: { spud: ['spud', 't0', 'idle', { hold: 'carrier', hidden: true }], sickboy: ['sickboy', 't1', 'arms', { hidden: true }], renton: ['renton', 't2', 'idle', { hidden: true }], ...HIKERS([14, 0.8, -PI / 2], { hidden: true }) },
    need: ['train'],
    *run(g) {
      forms(g); moor(g, { gloom: 0.1 }); g.intensity = 0.3;
      const me = g.me, [spud, sb, ren] = cast(g, 'spud', 'sickboy', 'renton'), four = [spud, sb, ren, me];
      const T = train(g, 105); T.v = M.trainMps;
      const chase = (dx, y, dz, ax, ay, fov, o = {}) => () => { if (o.at !== undefined) T.set(o.at); let t = 0; g.cam({ mode: 'fn', fn: dt => { t += dt; const j = (o.jolt || 0) * Math.sin(t * 23) * 0.02; return { pos: [T.x + dx + (o.drift || 0) * t, y + j, RAIL + dz], at: [T.x + ax, ay + j, RAIL + (o.az || 0)], fov }; } }); };
      yield cuts(g, ['open', 'ride1'], [
        () => { T.set(105); g.cam(vista([30, 26, 40], [90, 0, -20], 42, { to: [22, 20, 34], far: [50, 0, -20], dur: 7, ease: 'linear' }, 40)); },
        chase(-30, 6, -30, 0, 2, 38, { at: 110, drift: 2 }),
        chase(-6, 2.6, -5.5, -2, 2.4, 40, { at: 115, drift: -1.2, jolt: 1 }),
        () => { T.set(118); g.sfx('trainpass', 0.6); g.cam({ mode: 'fn', fn: () => ({ pos: [58, 1.3, -10], at: [Math.max(T.x - 12, 62), 2, RAIL], fov: 40, k: 4 }) }); },
        chase(14, 10, 18, -10, 1.5, 40, { at: 105 }),
        chase(-27, 1.0, -3.4, -14, 1.8, 45, { at: 118, jolt: 3 }),
      ], { keep: true });

      // the train draws off and leaves them standing
      g.music(null); g.amb('moor');
      four.forEach(p => p.show()); T.set(2); T.v = 0;
      const front = camAt([0, 0.9, -13], [0, 2.3, 0], 30, { dof: 0.1 });
      g.cam(front); g.sfx('traindoor'); yield 0.8; g.sfx('horn', 0.5, 0.8); T.acc = 1.5; g.sfx('trainpass', 0.7);
      yield g.until(() => T.x < -22, M.trainPullSec + 4);
      yield over(g, 'arrive', front, { keep: true });
      T.v = 12;

      const behind = vista([0, TOP + 1.8, 3.6], [-30, 16, -200], 42, { to: [0, TOP + 1.8, 3.0], dur: 8 });
      const one = (p, a = 0.35, d = 1.7, fov = 34) => camOn(g, p, { a, d, fov, h: 0.0, ly: -0.05 });
      const cv = { sickboy: [one(sb, -0.2, 2.2, 22), one(sb, -0.1, 2.0, 19)], tommy: [one(me, 0.55, 2.0, 30), one(me, 0.4, 1.8, 26)], spud: [one(spud, -0.55, 2.0, 30), one(spud, -0.4, 1.8, 26)], renton: one(ren, 0.25, 2.2, 26) };
      const mid = camAt([0.3, TOP + 1.3, -6.5], [0, TOP + 1.35, -0.6], 38, { dof: 0.3 });
      yield cover(g, 'now', cv, { keep: true, at: { 0: front, 3: mid, 5: behind }, on: { 5: () => { me.form = 'point'; } } });
      me.form = null; T.remove();
      yield cover(g, 'now2', cv, { keep: true, at: { 1: () => vista([1.5, TOP + 2.2, 4], [-60, 10, -200], 50, { to: [3, TOP + 4, 9], dur: 7 }) } });

      // serious walkers
      const H = cast(g, ...HK); kitOut(g, HK);
      const HS = [[3.8, -0.2], [4.5, 0.9], [5.6, 0.1]], BS = [[-0.6, 1.3], [0.6, -0.9], [-0.4, 0.1], [1.8, 0.3]];
      H.forEach((p, i) => { p.place([HS[i][0] + 6.5, HS[i][1], -PI / 2]); p.show(); p.walk(HS[i], { speed: 2.0, face: me }); });
      four.forEach((p, i) => p.place([...BS[i], PI / 2], i === 1 ? 'arms' : 'idle'));
      g.cam(camAt([-5, TOP + 0.7, 1.6], [6, TOP + 1.3, 0.2], 40)); yield 3.2;
      H.forEach((p, i) => { p.place([...HS[i], -PI / 2]); });
      const hv = { man: camOn(g, H[0], { a: -0.6, d: 1.8, fov: 34 }), woman: camOn(g, H[1], { a: 0.7, d: 1.8, fov: 34 }), tommy: camOn(g, me, { a: 0.6, d: 1.8, fov: 34 }), sickboy: camOn(g, sb, { a: 0.7, d: 1.8, fov: 34 }), '*': camAt([2.6, TOP + 1.5, -6.5], [2.5, TOP + 1.2, 0], 42) };
      yield cover(g, 'hikers.0-1', hv, { keep: true, at: { 0: hv['*'] }, on: { 0: () => H[0].act('wave', 1) } });
      yield ask(g, 'Explain your friends.', 'hiker', 'AB', { cover: hv, hold: hv.man, keep: true });
      yield cover(g, 'hikers.2-3', hv, { keep: true });
      H.forEach((p, i) => p.walk([[-18, 1.4 + (i % 2) * 0.5], [-27, 0.5], [-27 + i * 0.5, -20]], { speed: 2.1 }));
      g.cam(camAt([6, TOP + 1.0, 1.8], [-10, TOP + 1.3, 0], 40, { dof: 0.1 })); four.forEach(p => p.face(-PI / 2));
      yield 2.5;

      yield g.cut(() => {
        H.forEach(p => p.hide());
        me.place([-12, 0.4, PI / 2], 'idle'); spud.place([-9.0, 1.4, -PI / 2 - 0.3], 'idle'); sb.place([-8.8, 0.3, -PI / 2], 'arms'); ren.place([-9.8, -0.8, -PI / 2 + 0.4], 'idle');
      });
      const cv2 = { tommy: camOn(g, me, { a: 0.6, d: 1.8, fov: 34 }), renton: camOn(g, ren, { a: -0.6, d: 1.8, fov: 34 }), '*': camAt([-10.5, TOP + 1.5, -6.5], [-10.6, TOP + 1.2, 0.4], 40) };
      yield cover(g, 'herd', cv2, { at: { 0: cv2['*'] } });

      // down the ramp, the train dwindling ahead
      const T2 = train(g, -70); T2.v = 7;
      g.music('comic'); g.intensity = 0.3;
      four.forEach((p, i) => { p.gait = i === 3 ? 'walk' : 'walkSlow'; p.walk([[-27, (i % 2) * 0.8], [-27 + (i % 2), -12]], { speed: i === 3 ? 1.7 : 1.3 }); });
      g.cam({ mode: 'fn', fn: () => ({ pos: [me.x + 9, Math.max(0.8, me.y + 0.7), 1.0], at: [me.x - 10, 2.6, -1.5], fov: 40 }) });
      yield 5; yield end(g, 0.6);
    } }),

  scene({ id: 'walk', title: 'Half a mile', ...MOOR, music: 'comic', me: ['tommy', [-27, -9.5, PI]],
    cast: { spud: ['spud', [-26.2, -7.5, PI], 'idle', { hold: 'carrier' }], sickboy: ['sickboy', [-27.8, -7, PI]], renton: ['renton', [-27, -6, PI]], ...HIKERS([-8, -50, PI]) },
    need: ['n_sheep', 'n_sheephead'],
    *run(g) {
      forms(g); moor(g, { gloom: 0.15, gust: 0.5 }); const me = g.me, [spud, sb, ren] = cast(g, 'spud', 'sickboy', 'renton');
      const sheep = flock(g, FLOCK);
      const H = cast(g, ...HK); kitOut(g, HK);
      const path = g.path('walk').filter(p => p.z < -55).map(p => [p.x, p.z]);
      H.forEach((p, i) => { p.place([path[0][0] + i * 0.6, path[0][1] + i * 1.2, PI]); g.fork(function* () { yield p.walk(path.map(([x, z]) => [x + (i - 1) * 0.7, z]), { speed: 1.9 }); p.hide(); }); });
      g.cam(vista(G(g, -24, 2.0, -1), [-60, 14, -150], 50)); yield 1.5;
      const gather = at => { [[1.6, -1.2], [-1.7, -0.6], [-2.8, -1.8]].forEach(([l, f], i) => [spud, sb, ren][i].place(g.near(at, f, l, 0), 'idle')); };
      yield g.play('herd', { goal: 'Herd the boys to the wee bridge', group: ['spud', 'sickboy', 'renton'], to: 'halt',
        stops: [
          { at: 'sign', fn: () => { g.over('sign'); } },
          { at: 'vista', fn: function* (Gm) {
            const c = g.pos('vista'); me.place(c, 'idle'); me.face([PEAK[0], PEAK[1]], true); gather({ ...c, ry: me.ry });
            for (const f of Gm.pack) { f.sat = false; f.flag = false; f.will = [0.75, 0.8, 0.5][f.i]; }
            me.form = 'behold'; g.sfx('whoosh', 0.3, 0.5); g.meters = {}; g.mark([]);
            const back = g.near(me, -6, 0.3, 0), p0 = G(g, back.x, 1.9, back.z), p1 = G(g, back.x, 3.4, back.z);
            yield cuts(g, ['vista', 'vistaR'], [vista(p0, [PEAK[0], 90, PEAK[1]], 50, { to: p1, dur: 6 }), () => { me.form = null; sb.pose('arms'); return camOn(g, sb, { a: -0.5, d: 1.8, fov: 34 }); }], { keep: true });
            me.form = null; sb.pose('idle');
          } },
          { at: [-14, -31], fn: () => { sheep[0].stare = spud; g.after(6, () => { sheep[0].stare = null; }); g.over('straggle.3'); } },
          { at: [-7, -39.5], fn: () => { g.over('stream'); } },
          { at: [-10, -54], fn: Gm => { g.toast('Bog. It wears them down faster', 'bad'); for (const f of Gm.pack) if (!f.sat) f.will = Math.min(f.will, [0.5, 0.4, 0.6][f.i]); } },
        ] });
      yield quiet(g, 3);
      yield end(g, 0.4);
    } }),

  scene({ id: 'rant', title: 'Proud?', ...MOOR, music: null, amb: 'wind', me: ['renton', 'seat', 'sit', { dy: -0.42, hold: 'bottle2' }],
    cast: { spud: ['spud', 'b0', 'idle', { hold: 'can' }], sickboy: ['sickboy', 'b1', 'arms'], tommy: ['tommy', [BX - 0.5, BZ - 13, 0], 'angry'] },
    props: { bag: ['carrier', [BX - 0.8, DECK, BZ + 3.7, 0.4]] },
    *run(g) {
      forms(g); const sky = moor(g, { gloom: 0.2, gust: 0.4 });
      const me = g.me, [spud, sb, tom] = cast(g, 'spud', 'sickboy', 'tommy');
      me.fixed = true;
      // the two set-ups of the scene: the group on the bridge, and Tommy alone against the mountain
      const group = camAt([BX - 6.0, DECK + 1.4, BZ + 8.0], [BX - 0.5, DECK + 0.9, BZ + 2.6], 36, { dof: 0.15 });
      const alone = () => vista([BX + 1.5, 1.6, BZ - 1], [tom.x - 1.5, tom.y + 2.6, tom.z], 32, {}, 12);
      const tomC = () => camOn(g, tom, { a: 0.4, d: 2.4, fov: 36, h: -0.1 });
      const cv = { tommy: [alone, tomC], spud: [camOn(g, spud, { a: 0.3, d: 2.0, fov: 34 }), group], sickboy: [camOn(g, sb, { a: 0.45, d: 2.0, fov: 34 }), group] };
      yield cover(g, 'halt', cv, { keep: true, at: { 1: group, 2: tomC }, on: { 2: () => { tom.form = 'wide'; } } });
      tom.form = null;
      tom.walk([BX - 0.8, BZ - 6], { speed: 1.6, face: [BX, BZ + 2] });
      yield cover(g, 'halt2', { ...cv, tommy: [alone, alone] }, { keep: true, at: { 0: group, 2: cv.sickboy[0] } });
      tom.place([BX - 0.8, BZ - 6, 0], 'idle'); tom.face([BX - 1, BZ + 2], true);
      yield cuts(g, 'proud', [() => { tom.form = 'behold'; return vista([tom.x + 1.5, tom.y + 1.2, tom.z + 4.5], [tom.x - 1.5, tom.y + 2.4, tom.z - 4], 48, {}, 6); }, () => { tom.form = null; return camOn(g, tom, { a: 0.35, d: 1.6, fov: 34, push: 0.2 }); }], { keep: true });

      // Renton's profile against the moor, as in the film
      const prof = (d = 1.5, fov = 32, a = 1.95) => camOn(g, me, { a, d, fov, h: -0.05, ly: -0.12, dof: 0.5 });
      g.cam(prof(1.9, 34)); g.amb('quiet');
      yield over(g, 'rantIntro', { ...prof(1.9, 34), push: 0.15 }, { keep: true });
      g.amb('wind');
      yield over(g, 'rant1', prof(1.5, 32), { keep: true });

      // he gets to his feet for the rest
      yield g.cut(() => {
        me.dy = 0; me.fixed = false; me.place([BX - 4.5, BZ + 7.5, 0], 'idle'); tom.place([BX - 7.5, BZ + 6.5, 0], 'idle'); me.face(tom, true); tom.face(me, true);
        spud.place([BX - 1.0, DECK, BZ + 2.6, 0], 'idle'); sb.place([BX - 0.6, DECK, BZ + 3.6, 0], 'arms'); spud.face(me, true); sb.face(me, true);
      }, 0.2);
      g.music('tense'); g.intensity = 0.3;
      // framed high, clear of the gauge along the bottom
      const side = (d, fov, a = 1.35, o = {}) => camOn(g, me, { a, d, fov, h: -0.1, ly: -0.3, ...o });
      const react = camAt(G(g, BX - 10.5, 1.7, BZ + 12), G(g, BX - 4, 1.0, BZ + 6), 42);
      const tface = camOn(g, tom, { a: -0.6, d: 1.9, fov: 36, ly: -0.3 });
      const pairC = camOn(g, spud, { a: 0.3, d: 3.2, fov: 40, ly: -0.5 });
      const wide = vista(G(g, BX - 16, 2.5, BZ + 20), [BX - 4, 2, BZ + 4], 40, {}, 16);
      const Q = ['Go on.', 'And another thing.', 'As for the neighbours...', 'Now really let him have it.', 'Finish the thought.'];
      const cams = [[side(1.9, 34), null], [side(1.8, 34, 1.1), pairC], [side(1.7, 34, 0.8), tface], [side(1.7, 40, 0.6, { h: -0.45, roll: 0.05 }), wide], [side(1.6, 34, 1.3), react]];
      const r = yield g.play('rant', { goal: 'Tell Tommy what you really think', soft: true, weight: 0.8,
        rounds: Q.map((q, i) => ({ q, opts: [`rantA${i + 1}`, `rantB${i + 1}`], cam: cams[i][0], cut: cams[i][1], hold: i % 2 ? tface : react })),
        onFury: f => { sky.gloom = 0.2 + f * 0.7; }, onJab: (Gm, pf) => { sky.gust = 1; if (pf) g.burst('leaves', { x: me.x - 1, y: me.y + 0.5, z: me.z }, 3); } });
      sky.gust = 0.6; sky.gloom = Math.max(sky.gloom, 0.6); g.music(null);
      me.hold('bottle2');
      yield over(g, 'rantEnd', { ...side(1.6, 32, 1.4, { ly: -0.1, h: 0 }), push: 0.15 }, { keep: true });
      if (r.fury > 0.8) g.toast('Not a word minced', 'good');
      me.pose('drink'); g.sfx('gulp', 0.6);
      g.cam(wide); yield 2.2; me.pose('idle');
      tom.pose('sad');
      yield cuts(g, 'silence', [camOn(g, spud, { a: -0.4, d: 1.9, fov: 34 }), camOn(g, sb, { a: 0.5, d: 1.9, fov: 34 }), camOn(g, tom, { a: -0.5, d: 1.6, fov: 34 })], { keep: true });
      yield end(g, 0.5);
    } }),

  scene({ id: 'vote', title: 'A democratic decision', ...MOOR, music: null, amb: 'moor', me: ['renton', [BX, BZ - 3, 0]],
    cast: { spud: ['spud', [BX + 0.8, BZ - 4, 0], 'idle', { hold: 'carrier' }], sickboy: ['sickboy', [BX - 0.8, BZ - 3.6, 0]], tommy: ['tommy', [BX, BZ - 6, 0], 'sad'] },
    *run(g) {
      forms(g); moor(g, { gloom: 0.55, gust: 0.3 }); const me = g.me, [spud, sb, tom] = cast(g, 'spud', 'sickboy', 'tommy'), four = [me, spud, sb, tom];
      four.forEach(p => { p.gait = 'walkSlow'; });
      const go = (z, sp = 0.9) => four.forEach((p, i) => p.walk([[p.x, z - (i === 3 ? 3 : i * 0.4)]], { speed: sp }));
      const low = camAt([BX + 0.3, DECK + 0.3, BZ - 3.9], [BX, DECK + 1.3, BZ + 6], 50, { dof: 0.3 });
      four.forEach((p, i) => p.place([BX + [-0.5, 0.7, -1.0, 0.2][i], DECK, BZ + 0.5 + [0, 0.8, 1.4, -1.2][i], 0]));
      go(BZ + 14);
      yield over(g, 'back', low, { keep: true });

      // the walk back, with Sick Boy thinking aloud
      const path = g.path('walk').filter(p => p.z > -48 && p.z < -12).reverse();
      const R = new Route(path);
      const put = (p, s, off) => { const q = R.at(s, off); p.place([q.x, q.z, q.ry], 'idle'); };
      put(me, 3, 0); put(sb, 4, 1.2); put(spud, 3.5, -1.3); put(tom, 0.5, 2.2);
      const offs = [[sb, 1.2, 0.8], [spud, -1.3, 0.4], [tom, 2.2, -2.5]];
      let lead = 3;
      const escort = g.every(dt => {
        const s = R.project(me).s; lead = Math.max(lead, s);
        for (const [p, off, ahead] of offs) { const q = R.at(Math.min(R.len, lead + ahead + 1), off), d = dist2(p, q); if (d > 0.6) p.b.toward(g.w, q, clamp(d * 1.5, 1, 3.2), dt, { ghost: true }); else p.b.move(g.w, 0, 0, 2, dt, true); }
      });
      const talk = g.over('back2');
      const stop = R.at(R.project(g.pos('vista')).s);
      yield g.goto({ x: stop.x, z: stop.z }, 'Trudge back to the station', { r: 2.5, speed: 1.5, gait: 'walkSlow', cam: { dist: 5, pitch: 0.15 } });
      yield talk; escort.remove(); four.forEach(p => p.halt());

      // the committee convenes
      const c = stop, ring = (a, r = 1.1) => [c.x + Math.sin(a) * r, c.z + Math.cos(a) * r, a + PI];
      const A0 = 0.3; // the camera stands south of them, with the hills behind
      yield g.cut(() => { me.place(ring(A0 + 1.5), 'idle'); sb.place(ring(A0 + 2.7), 'idle'); spud.place(ring(A0 - 1.5), 'nervous'); spud.hold(null); tom.place(ring(A0 - 2.75, 2.4), 'sad'); });
      const all = camAt(G(g, c.x + Math.sin(A0) * 5.5, 1.8, c.z + Math.cos(A0) * 5.5), G(g, c.x, 1.3, c.z), 40);
      const vc = (p, a, d = 2.0) => camOn(g, p, { a, d, fov: 36, ly: -0.05 });
      const cv = { renton: vc(me, 0.6), sickboy: vc(sb, 0.15), spud: vc(spud, -0.35), tommy: vc(tom, -0.3, 1.8) };
      const i = yield ask(g, 'Put it to the vote.', 'vote', 'AB', { cover: cv, hold: all, keep: true });
      if (i === 1) sb.form = 'vote';
      yield cuts(g, 'vote', [cv.spud, cv.sickboy, cv.renton], { keep: true, on: { 0: () => { spud.form = 'vote'; }, 1: () => { sb.form = 'vote'; sb.formK = 1; }, 2: () => { me.form = 'vote'; } } });
      g.cam(all); yield 1.5;
      for (const p of four) p.form = null;
      g.music('numb'); g.intensity = 0.2;
      yield cover(g, 'tommyNo', cv, { keep: true, at: { 2: { ...cv.tommy, push: 0.2 } } });

      // away down the boards
      yield g.cut(() => { four.forEach((p, i) => p.place([BX + [-0.6, 0.6, 0, 0.3][i], [0, 0.5, 1.5, -4][i] + BZ + 3, 0], 'idle')); });
      four.forEach((p, i) => p.walk([[p.x - 1, BZ + 9], [-2 + i * 0.5, BZ + 13 + i * 0.4], [-10, BZ + 17]], { speed: i === 3 ? 0.9 : 1.2 }));
      yield over(g, 'verdict', camAt([BX, DECK + 0.3, BZ - 3.5], [BX - 0.5, DECK + 1.0, BZ + 8], 48, { dof: 0.2 }), { keep: true });
      yield end(g, 1.2);
    } }),
] });
