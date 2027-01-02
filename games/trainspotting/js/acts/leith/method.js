// The Sick Boy method: supplies, Mikey Forrester, a desperate run and the sea beneath the worst toilet in Scotland.
import { chapter, scene } from '../../core/script.js';
import { Play } from '../../play/base.js';
import { Dash } from '../../play/run.js';
import { Swim } from '../../play/aim.js';
import { forms } from './forms.js';
import lines from './lines/method.js';
import { N, PI, ask, over, cuts, cover, camAt, camOn, ots, fr, ride, end, cast, clamp, lerp, damp, traffic, passers, roam, narrate, tip, untip, quiet, face } from './kit.js';
import { sea, whirl, tunnel, telly, crt, pictures, onBone } from './fx.js';

const SQUAT = { set: 'squat', look: 'overcast', inside: 'dim', amb: 'flat', ins: { bake: [0.8, 0.95, 1.1] } };
export const STOCK = ['soup', 'mush', 'tub', 'bottles', 'mags', 'tape', 'bed', 'bucket1', 'bucket2', 'bucket3', 'tv'];
const LOO = { set: 'toilet', look: 'overcast', inside: 'squalid', amb: 'flat', ins: { lamp: [0.75, 0.95, 0.75], bake: [0.7, 0.85, 0.75] }, grade: { grain: 0.3, haze: 0.15 } };
const STREET = { set: 'leith', look: 'overcast', amb: 'street', lookMod: { sat: 1.0, con: 1.1 } };
const FOLK = ['man', 'woman', 'man2', 'woman2', 'oldman', 'woman3', 'oldwoman', 'man3'];
const BOWL = [0, 0.33, -2.2];

// Lay out the week's supplies one press at a time, each landing with a thump under its own line.
class Lay extends Play {
  static id = 'lay';
  start() {
    const g = this.g; this.mine(); this.controls = { move: false, act: this.o.verb || 'Put down' }; this.help = 'Press to set out each thing.';
    this.list = this.o.items; this.i = 0; this.cool = 0.3; this.drops = []; this.said = null;
    this.own({ remove: () => { if (!this.result) { g.hush(); for (const it of this.list) g.tag(it.tag, false); } } });
    this.aim(this.list[0]); g.count(0, this.list.length, this.o.unit || '');
  }
  aim(it) { if (it.cam) this.g.cam(it.cam); if (it.at) this.me.place(it.at, it.anim || 'idle'); }
  tick(dt) {
    const g = this.g; this.cool -= dt;
    const ready = this.cool <= 0 && (!this.said || this.said.done || this.cool < -N.layHoldSec);
    this.prompt = ready ? (this.list[this.i]?.label || '') : '';
    if (this.i >= this.list.length) { if (this.said.done || this.cool < -N.layHoldSec * 2) this.finish(1, {}, 0.2); return; }
    if (ready && this.pressed()) {
      const it = this.list[this.i++]; this.aim(it);
      g.tag(it.tag, true); this.drops.push({ tag: it.tag, t: 0, it });
      this.me.act(it.act || 'reach', 0.6); this.said = g.over(it.say, { now: true }); this.cool = N.layGapSec;
      g.count(this.i, this.list.length, this.o.unit || '');
    }
  }
  update(dt, inp) {
    for (const d of this.drops) { const was = d.t; d.t += dt; if (was < N.layDropSec && d.t >= N.layDropSec) { this.g.sfx(d.it.sfx || 'thud', 0.7, 1 + (this.i % 5) * 0.07); this.g.shake(d.it.shake || 0.12); if (d.it.puff) this.g.burst('dust', d.it.puff, 14, 1); } }
    super.update(dt, inp);
  }
  auto() { return { act: !!this.prompt && (!this.said || this.said.done) }; }
  draw(kit) {
    return { update: () => { for (const d of this.drops) { const u = clamp(d.t / N.layDropSec, 0, 1), b = d.t - N.layDropSec; const y = u < 1 ? N.layDropM * (1 - u * u) : Math.max(0, Math.sin(b * 18) * 0.02 * Math.exp(-b * 10)); for (const o of kit.tagged(d.tag)) o.position.y = y; } },
      dispose: () => { for (const d of this.drops) for (const o of kit.tagged(d.tag)) o.position.y = 0; } };
  }
}

// k 0..1: from kneeling over the bowl to head and shoulders inside it. The head leads.
function dive(me, k, extra = 0) {
  const tilt = lerp(1.2, 2.75, k) + extra * 0.35, hy = lerp(0.78, 0.42, k * k) - extra * 2.2, hz = lerp(-2.0, -2.2, Math.min(1, k * 1.6)), L = 0.62;
  me.form = 'plunge'; me.formK = k;
  tip(me, Math.sin(extra * 40) * 0.02 * (extra > 0), hy - Math.cos(tilt) * L, hz + Math.sin(tilt) * L, PI, tilt);
}

// Reach further and further into the bowl while it tugs back.
class Reach extends Play {
  static id = 'reach';
  start() {
    const g = this.g, me = this.mine(); this.controls = { move: false, act: 'Reach deeper' }; this.help = 'Keep pressing to reach deeper.';
    this.v = 0; this.k = 0; this.lurch = N.reachLurchEverySec; this.bi = 0; this.st = this.o.st; this.jolt = 0;
    me.place([0, -1.5, PI], 'idle'); me.form = 'plunge';
    this.own({ remove: () => { if (!this.result) me.form = null; } });
    this.view(() => { const s = this.jolt * 0.03; return this.half ? { pos: [-0.6 + s, 1.6, -0.3], at: [0, 0.7, -2.0], fov: 60 } : { pos: [0.85 + s, 1.5, -0.75], at: [0, 0.55, -1.95], fov: 62 }; });
    this.pose(0);
  }
  pose(dt) {
    this.k = dt ? damp(this.k, this.v, 8, dt) : this.v; dive(this.me, this.k); this.me.roll = Math.sin(this.t * 20) * 0.05 * this.jolt;
  }
  tick(dt) {
    const g = this.g; this.jolt = damp(this.jolt, 0, 6, dt);
    if (this.pressed()) { this.v += this.easier(N.reachGain); this.jolt = Math.max(this.jolt, 0.4); if ((this.n++ % 3) === 0) { g.sfx('squelch', 0.6, this.r(0.8, 1.2)); g.burst('splash', { x: 0, y: 0.45, z: -2.15 }, 6, 0.4); } }
    this.v -= dt * this.harder(N.reachSlipPerSec) * (this.v > 0 ? 1 : 0);
    if ((this.lurch -= dt) <= 0) { this.lurch = N.reachLurchEverySec * this.r(0.8, 1.3); this.v += 0.06; this.jolt = 1; g.sfx('gulp', 0.9, 0.6); g.shake(0.35); }
    if (this.bi < 3 && this.v > this.bi * 0.33 + 0.03) g.over(`reachBarks.${this.bi++}`, { now: true });
    this.v = clamp(this.v, 0, 1); const half = this.v >= 0.5; if (half !== !!this.half) { this.half = half; g.camN++; }
    this.pose(dt); if (this.st) this.st.k = 0.3 + this.k * 0.7;
    g.grade({ warp: this.k * 0.5 }, 4); g.meter('d', 'Depth', this.v, { kind: 'warn' }); this.prompt = this.v < 0.15 ? 'Reach in' : '';
    if (this.v >= 1) this.finish(clamp(1.3 - this.t / (N.reachSec * 2), 0.5, 1), {}, 0.05);
  }
  auto() { return { act: Math.floor(this.t * 6) !== Math.floor((this.t - 1 / 30) * 6) }; }
}

// The dash, with narration riding over it. Cramps come round often enough to matter, and the clock is tighter.
class Run extends Dash {
  static id = 'dash';
  // Passers-by are always strangers: nobody already in the scene is borrowed for the crowd.
  cast(who, at, o = {}) { return super.cast(who, at, o.extra ? { ...o, fresh: true } : o); }
  start() {
    super.start(); if (this.o.lines) narrate(this, this.o.lines);
    if (!this.o.sec) this.sec = this.left = this.easier(Math.ceil(this.len / this.speed * N.dashSlack + N.dashPadSec), 0.6);
  }
  tick(dt, inp) {
    const was = this.crampT; super.tick(dt, inp);
    if (this.crampT > was) this.crampT = this.easier(N.dashCrampEverySec) * this.r(0.8, 1.2);
  }
}

// A slower, dreamier swim so the deep can be taken in.
class Drift extends Swim {
  static id = 'swim';
  start() { super.start(); this.airMax /= N.swimPace; this.me.rate = 0.75; }
  tick(dt, inp) { const a = { ...this.pos }; super.tick(dt, inp); for (const k of ['x', 'y', 'z']) this.pos[k] = lerp(a[k], this.pos[k], N.swimPace); this.place(dt); }
}

const tableCam = (x, z = -1.05) => camAt([x + 0.2, 1.12, -0.2], [x, 0.98, z], 44, { dof: 0.5 });

export default chapter({ id: 'method', lines, games: { lay: Lay, reach: Reach, run: Run, drift: Drift }, scenes: [
  scene({ id: 'stock', title: 'The Sick Boy method', place: "Renton's room", ...SQUAT, music: 'comic', tags: ['bags'], me: ['renton', 'start'],
    *run(g) {
      const me = g.me;
      yield cuts(g, 'open', [camAt([1.9, 2.4, 2.4], [-0.8, 0.6, -1.6], 62, { to: [1.5, 2.0, 2.0], dur: 5, dof: 0.1 }), camAt([-1.8, 0.5, 1.6], [1.0, 1.2, 1.6], 55, { to: [-1.5, 0.6, 1.4], dur: 5 })]);
      yield over(g, 'enter', camOn(g, me, { a: 0.5, d: 1.5, fov: 38 }));
      yield g.use('bags', 'Unpack the shopping', { goal: 'Unpack the shopping', sfx: 'paper', h: 0.8 });
      g.tag('bags', false);
      const behind = [0.9, -1.95, 0];
      const T = (tag, label, say, x, o = {}) => ({ tag, label, say, at: behind, cam: tableCam(x), ...o });
      yield g.play('lay', { goal: 'Lay out your supplies', unit: 'laid out', weight: 0.5, items: [
        T('soup', 'Tomato soup', 'soup', 0.4, { sfx: 'clink' }), T('mush', 'Mushroom soup', 'mush', 0.95, { sfx: 'clink' }), T('tub', 'Ice cream', 'ice', 0.68),
        T('bottles', 'Something to drink', 'water', 1.35, { sfx: 'clink' }), T('mags', 'Magazines', 'mags', 1.35, { cam: camAt([1.7, 1.35, -0.75], [1.4, 0.8, -1.38], 40), sfx: 'paper' }),
        T('tape', 'Soothing music', 'music', 0.7, { cam: camAt([0.75, 1.45, -0.85], [0.75, 0.85, -1.4], 40), sfx: 'click' }),
      ] });
      me.place([0.9, -0.4, PI]);
      const B = (i, x, z) => ({ tag: `bucket${i}`, label: `Bucket ${['one', 'two', 'three'][i - 1]}`, say: `bucket${i}`, at: [-0.68, -1.3, 0], act: 'pick', sfx: 'knock', cam: camAt([x * 0.5 - 0.34, 0.5, 0.6], [-0.68, 0.3, -0.65], 50) });
      yield roam(g, 'Furnish the cell', [
        { at: [-1.3, -1.2], label: 'Drop the mattress', h: 0.7, run: function* () { yield g.play('lay', { goal: 'Somewhere to sleep', verb: 'Drop it', weight: 0.2, items: [{ tag: 'bed', label: 'One mattress', say: 'bed', at: [-1.0, -2.2, -1.9], act: 'shove', shake: 0.4, puff: { x: -1.9, y: 0.1, z: -1.5 }, cam: camAt([-0.6, 1.5, 0.4], [-1.9, 0.2, -1.5], 55) }] }); } },
        { at: 'buckets', label: 'Set out the buckets', h: 0.7, run: function* () { yield g.play('lay', { goal: 'Three buckets', weight: 0.2, items: [B(1, -1.05), B(2, -0.68), B(3, -0.31)] }); } },
        { at: [-0.4, -1.9], label: 'Set up the telly', h: 0.9, run: function* () {
          yield g.play('lay', { goal: 'Entertainment', weight: 0.2, items: [{ tag: 'tv', label: 'One portable television', say: 'tv', at: [0.0, -1.7, -2.8], cam: camAt([-1.25, 0.7, -1.95], [-0.3, 0.62, -2.35], 45) }] });
          telly(g, crt(-0.3, 0.45, -2.35, -1.2, 0.4), pictures.quiz);
          g.light([-0.8, 0.8, -2.1], '#8090ff', 0.6, 3); g.sfx('static', 0.6); g.sfx('switch');
          yield over(g, 'telly', camAt([-0.95, 0.65, -2.1], [-0.3, 0.62, -2.35], 40));
        } },
      ], { unit: 'done' });
      yield g.use('mirror', 'Look in the mirror', { goal: 'Take a look at yourself', h: 1.7 });
      me.place('mirror', 'idle');
      yield cuts(g, 'mirror', [camAt([1.0, 1.75, 1.35], [2.6, 1.6, 0.9], 45), camAt([2.52, 1.62, 0.95], [1.85, 1.6, 0.9], 50, { to: [2.5, 1.62, 0.92], fovTo: 42, dur: 3 })]);
      yield g.use('door', 'Board up the door', { goal: 'Seal yourself in', h: 1.5 });
      me.place([1.2, 2.05, 0], 'idle');
      const doorCam = camAt([0.0, 1.5, 0.9], [1.2, 1.3, 2.8], 55);
      g.over('boards');
      yield g.play('timing', { goal: 'Nail the planks across the door', verb: 'Hammer', label: 'Hit the nail', n: 4, sfx: 'knock', act: 'swing', cam: doorCam, misses: 6, weight: 0.5, burst: 'dust', at: { x: 1.2, y: 1.3, z: 2.7 },
        onHit: i => { g.tag(`plank${i - 1}`); g.shake(0.2); }, onMiss: i => g.over(`hammer.${(i - 1) % 2}`, { now: true }) });
      for (let i = 0; i < 4; i++) g.tag(`plank${i}`);
      yield quiet(g, 6);
      me.place([0.2, 0.6, PI], 'proud');
      yield over(g, 'stocked', camAt([1.8, 2.5, 2.3], [-0.6, 0.4, -1.4], 62, { to: [1.4, 2.2, 1.9], dur: 5, dof: 0.1 }));
      g.music(null);
      yield cuts(g, 'almost', [camOn(g, me, { a: 0.3, d: 1.4, fov: 38 }), camOn(g, me, { a: 0.1, d: 1.1, fov: 34, push: 0.2 }), camAt([0.2, 1.5, 0.6], [1.2, 1.3, 2.8], 55)],
        { on: { 1: () => me.pose('nervous'), 2: () => { me.place([1.2, 2.05, 0], 'idle'); me.act('shove', 0.8); g.sfx('creak'); g.after(1.2, () => { for (let i = 0; i < 4; i++) g.after(i * 0.35, () => { g.tag(`plank${i}`, false); g.sfx('rip'); g.sfx('thud', 0.5); }); }); } } });
      yield 0.4;
    } }),

  scene({ id: 'call', title: 'The bottom of the barrel', place: 'Leith Walk', ...STREET, music: null, me: ['renton', [7, 47, PI]], cast: { oldwoman: ['oldwoman', [6.6, 44, PI], 'arms', { hidden: true }] }, extra: FOLK, need: ['n_receiver'],
    *run(g) {
      const me = g.me, ow = g.who('oldwoman'); forms(g);
      traffic(g, { x: 1.6, z0: -110, z1: 110, dir: -1, n: 4 }); traffic(g, { x: -1.6, z0: -110, z1: 110, dir: 1, n: 4, models: ['cab', 'hatch3', 'saloon2', 'whitevan'] });
      passers(g, 8, [-8, 10, -6, 70]);
      g.shot([3.5, 1.2, 33], [8, 1.6, 42], { fov: 45, to: [4.2, 1.3, 34.5], dur: 4, dof: 0.2 }); me.walk([7, 43]); yield 2.2;
      yield g.use('phone', 'Phone Swanney', { goal: 'Find a phone', sfx: 'coin', quiet: true });
      yield g.cut(() => me.place([8.25, 40, -PI / 2 - 0.7], 'idle'), 0.2);
      me.form = 'phone'; const rcv = onBone(g, 'me', 'head', [{ prop: 'n_receiver', off: [-0.1, 0.05, 0.04], rx: -1.1, rz: -PI / 2 }]);
      const inBox = camAt([7.0, 1.72, 39.6], [8.25, 1.7, 40], 40), side = camAt([8.2, 1.75, 38.7], [8.25, 1.72, 40], 42);
      g.cam(inBox); g.sfx('dial'); yield 1.0; g.sfx('ring', 0.5); yield 1.2;
      yield cuts(g, 'ring', [inBox, side], { on: { 1: () => { g.sfx('hangup'); g.shake(0.3); } } });
      const i = yield g.choose('No answer', ['Try Swanney again', 'Phone Mikey Forrester'], { cam: false, best: 0 });
      if (i === 0) { g.sfx('dial'); yield 0.8; yield over(g, 'ringAgain', inBox, { keep: true }); g.sfx('hangup'); }
      ow.place([6.6, 38.9, 0], 'arms').show(); ow.face(me, true);
      yield over(g, 'passerby', camAt([7.6, 1.65, 40.6], [6.6, 1.6, 38.9], 40), { keep: true });
      g.cam(side); g.sfx('coin'); g.sfx('dial');
      yield cuts(g, 'phoneMikey', [camAt([5.5, 1.0, 37], [8.2, 1.5, 40], 40, { to: [6, 1.1, 37.6], dur: 4 }), side, inBox, camAt([-2, 1.5, 38], [-10, 5, 52], 50, { to: [-3, 1.6, 40], dur: 5, dof: 0 })], { on: { 1: () => g.sfx('phone', 0.5) } });
      g.sfx('hangup'); rcv.remove(); me.form = null; me.place('phone', 'idle'); me.face('mikey', true);
      yield g.goto([-8.3, 50], "Go up to Mikey's", { r: 2 });
      g.sfx('buzzer'); yield 0.6;
    } }),

  scene({ id: 'mikey', title: "Mikey Forrester's", place: 'Cables Wynd House', set: 'mikey', look: 'overcast', inside: 'dim', music: 'tense', amb: 'flat', ins: { lamp: [1.0, 0.85, 0.5] },
    me: ['renton', 'start'], cast: { mikey: ['mikey', 'host', 'arms'] }, need: ['n_twist'],
    *run(g) {
      const me = g.me, mk = g.who('mikey'); g.intensity = 0.3;
      g.cam(camOn(g, mk, { a: 0.5, d: 1.6, h: -0.3, fov: 42 })); mk.mood('smug'); yield 0.3;
      yield g.freeze('MIKEY FORRESTER', 'Bottom of the barrel.', { say: 'mikeyIntro' });
      yield g.goto('guest', 'See what Mikey has', { r: 1.2 });
      yield g.cut(() => { me.place('guest', 'idle'); mk.place('host', 'idle'); }, 0.2);
      const two = camAt([0, 1.3, 1.9], [0, 1.15, -1.2], 48, { dof: 0.2 });
      const cv = { mikey: [camOn(g, mk, { a: 0.55, d: 1.3, fov: 36 }), camOn(g, mk, { a: 0.4, d: 1.05, h: -0.15, fov: 34 })], renton: [camOn(g, me, { a: -0.55, d: 1.3, fov: 36 }), camOn(g, me, { a: -0.4, d: 1.05, fov: 34 })] };
      yield over(g, 'mikeyRoom', camAt([1.8, 1.7, -0.8], [-1.5, 0.8, 2.2], 60, { to: [1.6, 1.6, -0.6], atTo: [1.5, 1.0, 2.5], dur: 5, dof: 0.1 }), { keep: true });
      yield cover(g, 'mikey', cv, { at: { 0: two }, keep: true });
      // two paper twists on an upturned palm
      mk.overlay = 'offer';
      const hand = g.near(mk, 0.42, -0.14);
      const tw = onBone(g, 'mikey', 'handR', [{ prop: 'n_twist', off: [0.012, 0.03, -0.01], ry: 0.4, s: 0.8 }, { prop: 'n_twist', off: [-0.008, 0.03, 0.025], ry: 1.9, s: 0.8 }], { along: 0.08 });
      yield cover(g, 'twists', cv, { at: { 0: camAt([hand.x - 0.1, 1.55, hand.z + 0.4], [hand.x, 1.2, hand.z], 35, { dof: 0.8 }) }, keep: true });
      yield ask(g, 'Haggle?', 'mik', 'ABC', { cover: cv, hold: cv.mikey[0], keep: true });
      yield cover(g, 'takeIt', cv, { keep: true });
      tw.remove(); mk.overlay = null; g.sfx('cash', 0.6);
      // later, from behind: Mikey back on his mattress
      yield g.cut(() => { mk.place([0.4, -2.25, -0.3], 'recline'); mk.dy = 0.12; me.place([-1.4, 0.6, 0.2], 'idle'); g.music(null); }, 0.5);
      yield cuts(g, 'better', [camAt([-0.2, 0.8, 0.4], [0.3, 0.95, -2.4], 50), camOn(g, me, { a: 0.3, d: 1.3, fov: 36 })]);
      me.walk('door'); yield 1.0;
    } }),

  scene({ id: 'cramp', title: 'With interest', place: 'Leith Walk', ...STREET, music: null, me: ['renton', [-8.2, 50, PI / 2]], extra: FOLK,
    *run(g) {
      const me = g.me; forms(g);
      me.walk([-7.2, 30], { speed: 1.3, direct: true });
      // the long lens on the painted flats
      g.cam({ mode: 'fn', fn: () => ({ pos: [6, 2.2, me.z - 2], at: [-8, 3.2, me.z - 2], fov: 42 }) });
      yield g.say('cramp.0', { cam: false });
      ride(g, me, { a: 0.5, d: 2.4, h: 1.5, ly: 1.5, fov: 42 });
      yield g.say('cramp.1', { cam: false });
      me.halt(); me.pose('nervous'); me.form = 'cramp'; g.sfx('gulp', 1, 0.5); g.sfx('sting', 0.6); g.shake(0.4); g.grade({ warp: 0.5 }, 8);
      yield over(g, 'cramp.2', camOn(g, me, { a: 0.6, d: 1.9, h: -0.5, ly: -0.45, fov: 45 }));
      g.ungrade(3); me.pose('idle'); me.form = null; g.music('comic'); g.intensity = 0.8;
      yield g.play('run', { goal: 'Get to the Volley. Any toilet will do', to: 'pub', via: [[-7, 0], [6.5, -1.5]], stumble: true, stumbleText: 'Cramp!', meter: 'Pressure', crowd: 10, speed: 5.6, why: 'Too late. Far too late.', lines: 'crampBarks.0', barks: { cramp: 'crampBarks.1-3', bump: 'streetFolk' } });
      me.place([7.8, 10, PI / 2], 'idle'); me.act('knock', 0.8); g.sfx('knock'); g.sfx('rattle');
      yield over(g, 'closed', camAt([5.2, 1.5, 12.2], [8.2, 1.6, 10], 48));
    } }),

  scene({ id: 'dream', title: 'Paradise', place: 'In an ideal world', set: 'palace', look: 'golden', inside: 'warm', music: 'wistful', amb: 'quiet', card: false, grade: { haze: 0.6 }, ins: { exp: 1.3 },
    me: ['renton', 'start', 'idle', { hidden: true }], cast: { flunky: ['oldman', 'flunky', 'proud', { extra: true }], q0: ['man', 'q0', 'sit', { extra: true }], q1: ['woman', 'q1', 'sit', { extra: true }], q2: ['man3', 'q2', 'sit', { extra: true }], q3: ['woman2', 'q3', 'sit', { extra: true }] },
    props: { tray: ['tray', [1.35, 1.05, -1.95, 0], { s: 0.8 }], c0: ['g_chair', 'q0'], c1: ['g_chair', 'q1'], c2: ['g_chair', 'q2'], c3: ['g_chair', 'q3'] },
    *run(g) {
      g.who('flunky').overlay = 'offer';
      g.flash(0.8);
      yield cuts(g, 'dream', [camAt([0, 1.2, 5.5], [0, 1.8, -4.5], 60, { to: [0, 1.6, 1.5], dur: 4, dof: 0.1 }), camAt([2.2, 1.6, 1.6], [4.2, 1.1, 0], 45, { to: [1.2, 1.5, -1.6], atTo: [0, 1.5, -4.6], dur: 7 }), camAt([1.5, 1.5, 2.6], [-2.4, 1.1, -0.4], 50, { atTo: [1.6, 1.4, -2.4], to: [0.6, 1.5, 0.2], dur: 6 })]);
      g.flash(0.8);
    } }),

  scene({ id: 'dash', title: 'Salvation at four to one', place: 'Leith Walk', ...STREET, music: 'comic', card: false, me: ['renton', [7.4, 11, 0]], cast: { man: ['hardman', [8.4, 58, -PI / 2], 'arms', { voice: 'man', fixed: true }] }, extra: FOLK,
    *run(g) {
      const me = g.me, b = g.who('man');
      const works = (x, z, ry) => { g.prop('g_barrier', [x, z, ry], { solid: [1.1, 0.25, 1] }); g.prop('cone', [x - 1.3 * Math.cos(ry), z + 1.3 * Math.sin(ry) + 0.6]); g.prop('cone', [x + 1.3 * Math.cos(ry), z - 1.3 * Math.sin(ry) - 0.6]); };
      works(7.9, 27, 0); works(6.2, 46, 0);
      yield g.play('run', { goal: 'Try the snooker club', to: 'snooker', stumble: true, stumbleText: 'Cramp!', meter: 'Pressure', crowd: 14, speed: N.dashMps, why: 'Too late. Far too late.', lines: 'dreamEnd', barks: { cramp: 'crampBarks', bump: 'streetFolk' } });
      me.place([7.0, 58, PI / 2], 'nervous'); b.place([8.4, 58, -PI / 2], 'arms');
      yield cover(g, 'closed2', { man: [camOn(g, b, { a: 0.5, d: 1.5, h: -0.3, fov: 40 }), camOn(g, b, { a: 0.4, d: 1.1, fov: 34 })], renton: camOn(g, me, { a: -0.6, d: 1.3, fov: 38 }) });
      yield over(g, 'bookies', camAt([2.5, 1.8, -24], [9, 2.6, -40], 34, { fovTo: 18, to: [2.8, 1.8, -25], dur: 2.5, dof: 0 }));
      // the pavement ahead is dug up, so it is over the road and back again
      for (const x of [6.1, 8.0]) g.prop('g_barrier', [x, 20, 0], { solid: [1.1, 0.25, 1] });
      g.prop('g_bins', [7, 18.5, 0], { solid: [1.25, 0.35, 1] });
      works(-7.9, 2, 0); works(-6.1, -16, 0);
      me.face(PI, true);
      yield g.play('run', { goal: 'Make it to the bookies', to: 'bookies', via: [[-6.8, 26], [-6.8, -24]], onLeg: i => { if (i === 2) g.toast('Back over the road!'); }, stumble: true, stumbleText: 'Cramp!', meter: 'Pressure', crowd: 20, speed: N.dashLongMps, why: 'Too late. Far too late.', lines: 'crampBarks.1', barks: { cramp: 'crampBarks', bump: 'streetFolk' } });
      g.sfx('door');
    } }),

  scene({ id: 'bookies', title: 'Customers only', place: 'The bookies', set: 'bookies', look: 'overcast', inside: 'dim', music: 'tense', amb: 'crowd', ins: { lampI: 1.2 },
    me: ['renton', 'start'], cast: { man2: ['man2', [3.25, -1, -PI / 2], 'arms', { fixed: true }], oldman: ['oldman', 'p0', 'cheer'], man: ['man', 'seat3', 'sit'], a: ['man3', 'seat1', 'sit', { extra: true }], b: ['woman2', 'form', 'idle', { extra: true }], c: ['punter', 'p2', 'arms', { extra: true }] },
    *run(g) {
      const me = g.me, [cash, old, punter] = cast(g, 'man2', 'oldman', 'man');
      for (const i of [1, 2, 3]) telly(g, crt(-1.3 + i * 0.85, 2.34, -4.7, 0, 0.62, 0.12), (c, W, H, t) => pictures.race(c, W, H, t + i * 3));
      me.walk([0.3, 2.8], { speed: 3 });
      yield cuts(g, 'inside', [camAt([0.4, 2.1, -3.0], [0.4, 2.55, -4.6], 50), camOn(g, old, { a: 0.5, d: 1.8, fov: 42 }), camOn(g, punter, { a: -0.6, d: 1.5, fov: 40 })], { on: { 1: () => { old.pose('arms'); } } });
      yield g.use('counter', 'Ask for the toilet', { goal: 'Ask where the toilet is' });
      me.place([1.95, -1, PI / 2], 'nervous');
      const cv = { man2: [camAt([1.5, 1.7, -0.4], [3.25, 1.6, -1], 38), camAt([2.0, 1.65, -1.3], [3.25, 1.62, -1], 36)], renton: camAt([3.6, 1.7, -0.5], [1.95, 1.6, -1], 38) };
      yield cover(g, 'askLoo', cv, { keep: true });
      const i = yield ask(g, 'Customers only', 'bet', 'ABC', { cover: cv, hold: cv.man2[0], limit: N.choiceSec, on: { 0: { 0: () => g.sfx('coin') } } });
      if (i === 0) g.sfx('stamp');
      old.face(me);
      yield g.play('run', { goal: 'Back left. Go!', to: 'loo', via: [[-2.4, -0.5]], crowd: false, sec: 14, lines: 'punter', speed: 3.6, weight: 0.4, why: 'So close.' });
      g.sfx('slam');
    } }),

  scene({ id: 'worst', title: 'The worst toilet in Scotland', place: 'Back left', ...LOO, music: null, tags: ['chain'], me: ['renton', 'start'], need: ['n_chain', 'n_twist'],
    *run(g) {
      const me = g.me; forms(g);
      g.sfx('drip'); g.music('dread'); g.intensity = 0.2;
      yield cuts(g, 'worst', [camAt([0.9, 1.6, 2.3], [-0.2, 0.9, -2.2], 62, { to: [0.5, 1.4, 1.2], dur: 5, dof: 0.1 }), camOn(g, me, { a: 0.4, d: 1.2, fov: 36 })]);
      g.over('worst2');
      yield roam(g, 'Into the cubicle', [
        { at: 'cubicle', label: 'Enter the cubicle', r: 1.2 },
        { at: 'will', label: 'Read the door', opt: true, run: function* () { me.hide(); yield over(g, 'graffiti', camAt([-0.6, 1.6, 0.4], [-1.05, 1.55, -0.3], 50)); me.show(); } },
        { at: 'sink', label: 'Inspect the sink', opt: true, run: function* () { me.hide(); yield over(g, 'sink', camAt([-1.2, 1.5, 1.5], [-2.0, 0.85, 1.2], 50)); me.show(); } },
      ].map(it => it.run ? it : { ...it, run: function* () {} }), { quiet: true });
      // some things are left to the historians
      yield g.fade(1, 0.4); g.music(null); g.sfx('creak');
      yield g.over('relief');
      me.place('seat', 'sit'); g.cam(camAt([0, 1.25, -0.6], [0, 1.15, -2.2], 45));
      yield g.fade(0, 0.6);
      yield g.play('hold', { goal: 'Pull the chain', verb: 'Pull', label: 'Pull harder', sec: 1.2, weight: 0, seated: true, cam: camAt([-0.6, 1.3, -0.9], [0.15, 1.45, -2.3], 60), sfx: 'chain', onFill: (v, G) => { if (!G.said) { G.said = 1; g.over('chain.0', { now: true }); } if (v > 0.5 && !G.c) { G.c = 1; g.sfx('chain'); } } });
      yield quiet(g, 3);
      g.tag('chain', false); g.sfx('rip'); g.sfx('clink');
      const ch = g.prop('n_chain', [0.34, 2.05, -2.46, 0]); yield g.glide(ch, { x: 0.5, y: 0.68, z: -1.9 }, 0.4, { ease: 'in' }); ch.rx = PI / 2; ch.y = 0.02; ch.x = 0.6; ch.z = -1.3; g.sfx('clink', 0.6, 0.8);
      yield over(g, 'chain.1', camAt([0, 1.25, -0.9], [0, 1.2, -2.2], 38));
      yield g.cut(() => me.place([0, -1.35, PI], 'nervous'));
      const st = { k: 0 }; whirl(g, BOWL, 0.15, st);
      const glints = [-0.04, 0.05].map((x, i) => g.prop('n_twist', [x, 0.325, -2.2 + i * 0.05, i * 2], { s: 1.1 }));
      const down = camAt([0, 1.25, -2.05], [0, 0.3, -2.2], 40, { dof: 0.3 });
      yield cuts(g, 'lost', [camAt([0.5, 1.5, -2.5], [0, 1.6, -1.35], 45), camAt([0.3, 1.55, -2.3], [0, 1.62, -1.35], 36), () => { me.hide(); g.cam(down); }]);
      me.show();
      yield ask(g, 'Both of them. Gone.', 'lost', 'AB', { cover: { '*': camAt([-0.5, 1.5, -2.5], [0, 1.6, -1.35], 42) } });
      g.music('tense');
      yield cuts(g, 'reach', [camAt([0, 0.5, -2.25], [0, 1.6, -1.35], 60, { dof: 0.2 }), camAt([0.6, 1.2, -2.3], [0, 1.2, -1.5], 50)], { on: { 1: () => me.pose('lean') } });
      glints.forEach(p => p.remove());
      yield g.play('reach', { goal: 'Get them back', st, weight: 0 });
      // swallowed whole
      dive(me, 1); st.k = 1;
      g.over('swallowed', { now: true }); g.sfx('flush'); g.sfx('whoosh', 1, 0.5); g.music(null);
      g.cam(camAt([0.5, 1.2, -0.2], [0, 0.85, -2.1], 55, { dof: 0.1 }));
      const T = { k: 0 }; tunnel(g, T);
      yield g.tween(N.plungeSec, u => { dive(me, 1, u); me.roll = Math.sin(u * 25) * 0.15; if (g.rand() < 0.15) g.burst('splash', { x: 0, y: 0.5, z: -2.2 }, 4, 0.5); T.k = clamp((u - 0.75) / 0.25, 0, 1); }, 'in');
      g.sfx('splash'); g.shake(0.6); me.hide(); yield 0.9;
    } }),

  scene({ id: 'deep', title: 'Far below the bookies', place: '', set: 'deep', look: 'night', lookMod: { sun: [80, 30], sunCol: [0.35, 0.75, 1.0], sunI: 1.8, env: 1.0, exp: 1.25, fog: 0.03, fogCol: [0.01, 0.16, 0.27], fogH: 0.0001, sat: 1.1, con: 1.1, tint: [0.8, 1.0, 1.15], lamps: 1 },
    music: 'drift', amb: 'underwater', grade: { underwater: 1 }, card: false, me: ['renton', 'start', 'swim', { free: true }], need: ['g_pearl'],
    *run(g) {
      const me = g.me, T = { k: 1 }; sea(g); tunnel(g, T);
      g.tween(1.2, u => { T.k = 1 - u; });
      // falling away from the light, seen from below
      const P = { y: 27 }; me.pose('swim'); me.rate = 0.8;
      const fall = g.every(dt => { P.y -= dt * 1.6; tip(me, 0, P.y, 0, 0.6, 2.7); if (g.rand() < 0.15) g.burst('bubbles', { x: 0, y: P.y + 0.5, z: 0 }, 4); });
      g.burst('bubbles', { x: 0, y: 28, z: 0 }, 40, 2); g.sfx('bubbles');
      g.cam({ mode: 'fn', fn: () => ({ pos: [1.6, P.y - 3.2, 2], at: [0, P.y + 1, 0], fov: 65 }) });
      yield 2.5;
      g.cam({ mode: 'fn', fn: () => ({ pos: [2.6, P.y + 0.3, -2], at: [0, P.y, 0], fov: 55 }) });
      yield g.say('deep', { cam: false });
      fall.remove();
      const p1 = g.pos('pearl1'), p2 = g.pos('pearl2');
      const seen = new Set(); const spot = (k, at, r, ref) => { if (!seen.has(k) && Math.hypot(me.x - at.x, me.z - at.z) < r && me.y < 12 && !g.voice) { seen.add(k); g.over(ref); } };
      const watch = g.every(() => { spot('t', g.pos('trolley'), 9, 'deepBarks.1'); spot('s', g.pos('slips'), 9, 'deepBarks.2'); });
      g.lines('deepBarks');
      g.over(['deepBarks.3', 'deepBarks.0']);
      yield g.play('drift', { goal: 'Find the two lights on the seabed', weight: 0, from: [0, P.y, 0, PI], surface: 30, dress: false, unit: 'found', exit: [0, 28, 0, 0], exitGoal: 'Swim back up to the light', currents: [{ at: [1, 6, -16, 0], r: 12, push: [1.2, 0.3, 0.6] }],
        targets: [{ at: p1 }, { at: p2 }], onGet: (t, n) => { g.over(n === 1 ? 'pearl1' : ['pearl2', 'surface'], { now: true }); } });
      watch.remove(); g.flash(1); g.sfx('splash');
    } }),

  scene({ id: 'ready', title: 'Now I\'m ready', place: 'Back left', ...LOO, music: null, card: false, me: ['renton', [0, -1.5, 0], 'kneelUp'], need: ['g_pearl'],
    *run(g) {
      const me = g.me; forms(g);
      // a hand, then the rest of him
      g.cam(camAt([0.6, 1.1, -0.5], [0, 0.75, -2.1], 55)); me.form = 'emerge'; me.pose('idle');
      tip(me, 0, -0.9, -2.2, 0, 0); g.sfx('bubbles');
      yield g.tween(0.8, u => tip(me, 0, lerp(-0.9, -0.4, u), -2.2, 0, 0), 'out'); yield 0.5;
      g.sfx('splash'); g.sfx('gasp'); g.burst('splash', { x: 0, y: 0.6, z: -2.2 }, 30, 1); g.shake(0.4);
      yield g.tween(0.8, u => { me.formK = u; tip(me, 0, lerp(-0.4, 0.35, u), -2.2, 0, lerp(0, 0.4, u)); }, 'out');
      yield g.tween(0.7, u => tip(me, 0, lerp(0.35, 0.5, u) + Math.sin(u * PI) * 0.4, lerp(-2.2, -1.4, u), 0, lerp(0.4, 1.3, u)));
      me.form = null; untip(me, [0, -1.4, 0.2], 'kneelUp'); g.sfx('thud');
      const drip = g.every(() => { if (g.rand() < 0.06) g.burst('splash', { x: me.x + (g.rand() - 0.5) * 0.4, y: 0.9, z: me.z }, 1, 0.2); });
      const pearls = onBone(g, 'me', ['handL', 'handR'], [{ prop: 'g_pearl', off: [0.03, 0.06, 0.08], s: 0.16 }, { prop: 'g_pearl', off: [-0.03, 0.06, 0.09], s: 0.16 }]); me.overlay = 'hands';
      const gl = g.light([0, 0.8, -0.6], '#ffe8c0', 0.12, 1.5);
      yield cuts(g, 'out', [camAt([0.5, 1.35, -0.2], [0, 1.0, -1.4], 50), camAt([0.2, 1.5, -1.0], [1.2, 1.3, 2.7], 45), camAt([0.3, 1.25, -0.5], [0, 1.2, -1.4], 38)], { on: { 1: () => g.sfx('knock') } });
      drip.remove(); pearls.remove(); gl.remove(); me.overlay = null;
      yield g.cut(() => me.place([0.2, 0.4, 0.3], 'idle'));
      g.music('swagger');
      yield cuts(g, 'ready', [camAt([1.0, 0.6, 2.2], [0.2, 1.4, 0.4], 50, { to: [0.8, 0.8, 1.8], dur: 5 }), camOn(g, me, { a: 0.15, d: 1.1, h: -0.1, fov: 36 })], { keep: true });
      yield g.freeze('READY', 'More or less.', { sec: 1.8 });
      yield end(g, 0.5);
    } }),
] });
