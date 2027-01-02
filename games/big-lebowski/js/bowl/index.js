// Bowling inside a scene. The interface below is fixed.
//
//   const r = yield g.bowl({
//     who: 'me',            // who rolls
//     lane: 0,              // lane index in the alley (see lane.js), or origin: {x, y, z, ry} for a lane elsewhere
//     frames: 2,            // frames to play, or
//     rolls: 1,             // single balls at a fresh rack
//     pins: [7, 10],        // leave only these pins standing
//     cpu: 0.8,             // someone else rolls, with this skill 0..1; the player watches
//     force: 'strike' | 'gutter' | n | [leave...],  // a scripted outcome (per roll with a function (i) => ...)
//     ball: '#c04080',      // ball colour
//     goal, target,         // target pinfall for a bonus
//     onRoll(g, { pins, strike, spare, gutter, left, i }),
//     cam: false,           // keep the scene's own camera
//     quick: true,          // shorter presentation
//     back: false,          // leave the bowler at the line afterwards (default: back where they stood)
//     style: 'showboat',    // a flourish in the delivery ('showboat' for Quintana, 'steady', 'sloppy')
//     foul: true,           // the bowler's toe crosses the line
//     slow: true,           // slow-motion delivery
//     scale: 10,            // giant lane (with origin), for dreams
//     bg: true,             // runs in the background without taking control (use with g.spawn and cpu)
//   });
//   r = { rolls: [n...], pins, strikes, spares, gutters, score }
//
// Extras: `teach: 'easy' | 'power' | 'hook'` narrows the controls for a lesson; `replay: true|false` forces or forbids the
// replay; `shots` maps phases to camera angles ({ ready, approach, roll, deck }); `name` labels the score sheet;
// `sheet: false` hides it; `prior: [n...]` continues an earlier score; `stay: true` leaves the lane set up afterwards;
// `bare: true` (with origin) skips the lane surface the view would otherwise draw.
// For staging: a shot may be a function (see camera.js); `pace` scales the speed of the delivery; `dance: false` skips the
// showboat's dance; `least: n` keeps a player's first ball from scoring under n; `onPhase(g, phase, run)`; `coach: true` keeps the controls on screen while aiming.
import { ALLPINS, LANE } from './lane.js';
import { turn, quickTotal, leaveName } from './score.js';
import { LaneRun } from './runner.js';
import { Control } from './control.js';
import { cpuThrow, wanted, STYLES } from './plan.js';
import { rig } from './camera.js';
import { sheetPanel, controlTrack } from './hud.js';
import { BT } from './tuning.js';
import { BOWL } from '../core/moves.js';

export const ALL = ALLPINS;
const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
const isGen = x => x && typeof x.next === 'function';

// Keeps score across the rolls of one call.
export class Card {
  constructor(o = {}) {
    this.single = o.rolls || (o.frames ? 0 : 1); this.count = this.single ? 0 : cl(Math.round(o.frames), 1, 10);
    this.fresh = (o.pins && o.pins.length ? o.pins : ALL).filter(p => p >= 1 && p <= 10).slice().sort((a, b) => a - b);
    this.prior = this.single ? [] : (o.prior || []).slice();
    this.rack = (o.rack && o.rack.length ? o.rack : this.fresh).slice();
    this.res = { rolls: [], pins: 0, strikes: 0, spares: 0, gutters: 0, score: 0 };
    this.streak = 0;
  }
  get all() { return this.prior.length ? this.prior.concat(this.res.rolls) : this.res.rolls; }
  get more() { return this.single ? this.res.rolls.length < this.single : !turn(this.all, this.count).done; }
  get frame() { return this.single ? 0 : Math.min(this.count - 1, turn(this.all, this.count).frame); }
  add(left, info = {}) {
    const i = this.res.rolls.length, n = this.rack.length - left.length, full = this.rack.length === 10;
    const r = { pins: n, strike: full && n === 10, spare: !full && !left.length && !this.single, gutter: n === 0, left: left.slice(), i, channel: !!info.gutter, ...info.extra };
    const R = this.res; R.rolls.push(n); R.pins += n;
    if (r.strike) { R.strikes++; this.streak++; } else this.streak = 0;
    if (r.spare) R.spares++; if (r.gutter) R.gutters++;
    if (this.single) { this.rack = this.fresh.slice(); R.score = R.pins; }
    else {
      const t = turn(this.all, this.count);
      this.rack = t.done ? left.slice() : t.standing === 10 || !left.length ? this.fresh.slice() : left.slice();
      R.score = quickTotal(this.all, this.count);
    }
    return r;
  }
}

// An outcome without simulating, for skipped scenes.
function guess(card, f, q, r) {
  const w = wanted(f, card.rack), rack = card.rack;
  if (w?.left) return w.left.slice();
  const n = w ? w.count : cl(Math.round(rack.length * q + (r() - 0.3) * 2), 0, rack.length);
  return rack.slice().sort((a, b) => b - a).slice(0, rack.length - n).sort((a, b) => a - b);
}

export const HELP = {
  full: { keys: 'A / D aim · W / S or Q move your feet · Space to set, then time power and hook', touch: 'Swipe up to roll. Curve the swipe for hook, swipe faster for power. Drag sideways to move.', pad: 'Stick to aim · X to move your feet · A to set, then time power and hook' },
  easy: { keys: 'Press Space when the needle is in the middle', touch: 'Tap Roll when the needle is in the middle', pad: 'Press A when the needle is in the middle' },
  power: { keys: 'A / D aim · Space to set, then Space again for power', touch: 'Swipe up the lane to roll. Faster swipes roll harder.', pad: 'Stick to aim · A to set, then A again for power' },
  hook: { keys: 'A / D aim · Space to set, then time the hook', touch: 'Swipe up in a curve to hook the ball into the pocket', pad: 'Stick to aim · A to set, then time the hook' },
};

export function callout(r, streak, before) {
  if (r.foul) return 'Foul!';
  if (r.strike) return streak >= 4 ? `${streak} in a row!` : streak === 3 ? 'Turkey!' : streak === 2 ? 'Double!' : 'Strike!';
  if (r.spare) return 'Spare!';
  if (!r.left.length) return before === 1 ? 'Got it' : 'Cleaned up';
  if (r.gutter && (r.channel || before === 10)) return 'Gutter ball';
  if (!r.pins) return 'Missed';
  const nm = before === 10 ? leaveName(r.left) : '';
  return nm ? `${r.pins} · ${nm}` : `${r.pins} down`;
}

// Drives a generator one tick at a time; yields are seconds or nothing.
export class Co {
  constructor(gen) { this.s = [gen]; this.w = 0; this.done = false; this.v = undefined; }
  step(dt) {
    if (this.done) return this.out;
    if (this.w > 0) { this.w -= dt; if (this.w > 1e-9) return; }
    for (let n = 0; n < 1000; n++) {
      const top = this.s[this.s.length - 1], r = top.next(this.v); this.v = undefined;
      if (r.done) { this.s.pop(); if (!this.s.length) { this.done = true; this.out = r.value; return r.value; } this.v = r.value; continue; }
      if (isGen(r.value)) { this.s.push(r.value); continue; }
      if (typeof r.value === 'number' && r.value > 0) this.w = r.value;
      return;
    }
  }
}

// Plays one delivery on `run`. Shared by story rolls, background bowlers and League Night.
// c: { cpu, skill, force, quick, slow, foul, cam, ctl (Control options), launch, job, onStart, onLaunch, idle, abort, buttons }
export function* delivery(g, run, c) {
  const cam = c.cam?.rig, shots = c.shots || {}, quick = !!c.quick, st = run.st, who = run.who;
  const shot = (k, d, x) => { if (cam) cam.set(shots[k] || d, x); c.onPhase?.(g, k, run); };
  run.cpu = !!c.cpu; run.o.foul = !!c.foul; run.o.quick = quick; run.t = 0;
  let L = c.launch, ctl = null;
  if (c.cpu || L) {
    L ||= cpuThrow(run.rack, c.skill ?? 0.75, g.rand, run.style);
    if (c.job) { run.job = c.job; run.out = null; run.L = L; } else run.prepare(L, c.force);
    if (c.force !== undefined && c.force !== null && !run.o.bg) run.work(1e9);
    run.ready((run.out || { launch: L }).launch.x);
    shot('ready', c.slow ? 'hero' : 'watch');
    if (run.style === 'showboat' && who && !quick && !run.o.bg) {
      if (c.slow) shot('face', 'face');
      who.act('lick', BT.flourishSec); yield BT.flourishSec * (c.slow ? 1.3 : 0.8);
    } else { let t = 0; const wait = c.wait ?? (quick ? BT.cpuSetQuickSec : BT.cpuSetSec); while (t < wait) { t += g.dt; run.work(); yield; } }
    if (c.gate) while (!c.gate(g, run)) { run.work(); yield; }
  } else {
    ctl = c.ctl = new Control(run.rack, { ...c.ctl, onPhase: p => { g.sfx(p === 'aim' ? 'tick' : 'ui', 0.6); g.rumble(0.15, 20); }, onLock: (k, e) => { g.sfx(e < 0.1 ? 'good' : 'click', 0.6, k === 'hook' ? 1.2 : 1); g.rumble(0.25, 30); }, onRefuse: () => { g.sfx('deny', 0.3); refused = true; } });
    c.live = ctl; run.ready(ctl.I.from); shot('ready', 'aim');
    const track = controlTrack(ctl); let seen = null, touch = g.state.bowlTouch ?? !!g.inp.thumb, refused = false;
    run.ctl = ctl;
    const guide = { pts: null, len: c.guide ?? 1, target: 0, at: ctl.I.at };
    st.guide = guide;
    if (c.coach) g.hud.hint = c.coach;
    while (!L) {
      yield; const inp = g.inp;
      // `thumb` covers touch and gamepads alike; the view tells them apart, and a stick can only be a pad here
      if (g.state.touchUI !== undefined) touch = g.state.touchUI;
      else if (inp.ppress) touch = !!inp.thumb; else if (inp.x || inp.y || inp.alt || (inp.press && !inp.thumb)) touch = false;
      if (inp.thumb !== undefined) g.state.bowlTouch = touch;
      L = ctl.step(g.dt, inp, g.aspect);
      if (run.relX !== ctl.I.from) { const x = run.relX + (ctl.I.from - run.relX) * Math.min(1, g.dt * 18); run.shift(Math.abs(x - ctl.I.from) < 0.001 ? ctl.I.from : x); }
      const path = ctl.preview(); if (path !== seen) { seen = path; guide.pts = path.pts; guide.target = ctl.I.target; guide.v = (guide.v || 0) + 1; guide.gutter = path.gutter; }
      guide.hot = ctl.phase !== 'aim' ? 1 : 0; guide.pull = ctl.stroke && !ctl.stroke.sliding ? 1 : 0;
      g.hud.track = touch && !ctl.easy && ctl.phase === 'aim' ? null : track.sync();
      // a tap that threw nothing offers the meters instead
      g.hud.buttons = ctl.easy ? EASY_BTN : ctl.phase === 'aim' ? (c.buttons || (refused ? SET_BTN : NO_BTN)) : SET_BTN;
      if (c.idle) c.idle(ctl);
      if (c.abort?.()) { st.guide = null; g.hud.track = null; c.live = run.ctl = null; return null; }
    }
    if (c.coach) g.hud.hint = '';
    c.live = run.ctl = null; g.hud.track = null; g.hud.buttons = NO_BTN; st.guide = null;
    c.prev = ctl.I;
    run.prepare(L, c.force);
    if (c.least && run.rack.length === 10 && (c.force === undefined || c.force === null)) {
      const o2 = run.work(1e9);
      if (o2.count < c.least) { run.prepare(L, Math.min(10, c.least + Math.floor(g.rand() * 3))); run.work(1e9); }
    }
  }
  if (!run.o.bg) g.sfx('whoosh', 0.25, 0.8);
  const rate = (c.slow ? BT.approachRateSlow : quick ? BT.approachRateQuick : run.o.bg ? BT.approachRateBg : BT.approachRate) * (c.pace || 1);
  // a scripted outcome may move the release point; learn it before stepping off when we can
  if (c.force !== undefined && c.force !== null) { let n = 0; while (!run.work() && n++ < 20) yield; run.work(1e9); }
  run.deliver({ rate, foul: c.foul });
  c.onStart?.(run);
  shot('approach', c.slow ? 'hero' : 'approach');
  let foulShot = false;
  while (st.phase === 'approach') {
    if (c.slow && run.t > 0.75 && !foulShot) { foulShot = true; shot('feet', 'feet'); }
    if (c.foul && run.t > 1.05 && !foulShot) { foulShot = true; shot('foul', 'foul'); }
    run.tick(g.dt); yield;
  }
  const out = run.out; c.onLaunch?.(out, run);
  const big = out.count === 10 && run.rack.length === 10;
  const travel = (c.slow ? BT.travelRateSlow : quick ? BT.travelRateQuick : run.o.bg ? 1.1 : BT.travelRate) * (c.travel || 1);
  let hold = c.foul ? 0.9 : 0; const cutAt = c.slow ? 0.9 : 0.12; let decked = false; const drama = (big && !quick && !run.o.bg && c.drama !== false) || (c.slow && out.hitT >= 0);
  run.onImpact = o2 => {
    if (run.o.bg) return;
    c.onPhase?.(g, 'impact', run);
    g.shake(big ? BT.shakeStrike : BT.shakePerPin * o2.count + 0.05); g.rumble(0.3 + o2.count * 0.06, BT.rumbleMs);
    if (big && !quick) g.freeze(BT.hitStopMs);
    st.flash = big ? 1 : 0.4;
  };
  for (;;) {
    let sp = travel;
    if (out.hitT >= 0) {
      const rel = run.pt - out.hitT;
      if (rel > -0.5) sp = Math.min(sp, 1.15);
      if (drama && rel > -0.12 && rel < BT.impactSlowSec * (c.slow ? 1.2 : 0.6)) sp = c.slow ? 0.25 : BT.impactSlowRate + 0.15;
      if (rel > 1.2 && quick) sp = 1.6;
      if (!decked && rel > (quick ? -0.9 : -0.55) && hold <= 0) { decked = true; shot('deck', 'deck'); }
    } else if (!decked && st.ball.d > LANE.length - 7 && hold <= 0) { decked = true; shot('deck', 'deck'); }
    if (hold > 0) { hold -= g.dt; sp = 0.5; }
    else if (!decked && run.pt > cutAt && (c.slow || shots.roll || st.ball.d > 2.6) && cam && cam.shot !== (shots.roll || (c.slow ? 'low' : 'follow'))) shot('roll', c.slow ? 'low' : 'follow');
    if (c.slow && !decked && run.pt > 1.3 && cam?.shot === 'low' && !shots.roll) cam.set('follow');
    if (!run.o.bg && !c.cpu && (g.inp.press || g.inp.ppress) && run.pt > 0.4) c.hurry = true;
    if (c.hurry && (out.hitT < 0 || run.pt > out.hitT + 0.5)) sp *= 2.5;
    const done = run.tick(g.dt, sp);
    if (done) break;
    yield;
  }
  c.hurry = false;
  return out;
}
const EASY_BTN = { act: 'Roll' }, NO_BTN = {}, SET_BTN = { act: 'Set' };

export function react(run, r) {
  const w = run.who; if (!w) return;
  run.land();
  if (r.strike) { if (run.style === 'showboat') w.act('spin', 1.2); else w.act(r.i % 2 ? 'cheerOnce' : 'fist', 1.1); w.feel('joy'); }
  else if (r.spare) { w.act('fist', 0.9); w.feel('proud'); }
  else if (r.pins === 0 || (r.left.length > 3 && r.pins < 6)) { w.act(run.style === 'showboat' ? 'facepalm' : 'shrug', 1.1); w.feel(run.style === 'showboat' || run.style === 'power' ? 'irritated' : 'weary'); }
  else w.feel('calm');
}

export function* bowl(g, o = {}) {
  const who = o.who === null || o.who === false ? null : g.who(o.who || 'me') || g.me;
  const cpu = (o.cpu !== undefined && o.cpu !== false && o.cpu !== null) || !!o.bg || !who;
  const skill = typeof o.cpu === 'number' ? o.cpu : 0.75;
  const card = new Card(o), res = card.res;
  const forced = i => (typeof o.force === 'function' ? o.force(i) : o.force);
  const was = who && { x: who.x, y: who.y, z: who.z, ry: who.ry }, anim = who?.anim, mood = who?.mood;
  const style = o.style || (who?.role === 'quintana' ? 'showboat' : 'steady');

  if (g.ff && !o.bg) {
    while (card.more) card.add(guess(card, forced(res.rolls.length), cpu ? skill : 0.8, g.rand));
    if (who && o.back === false) {
      const tmp = new LaneRun(g, { lane: o.lane, origin: o.origin, scale: o.scale, who: null }), p = tmp.stance(0, !!o.foul); tmp.dispose();
      who.ride = null; who.place({ x: p.x + Math.sin(p.ry) * BOWL.approachM, y: p.y, z: p.z + Math.cos(p.ry) * BOWL.approachM, ry: p.ry }, 'idle');
    }
    return res;
  }

  const quick = !!o.quick || !!g.quick;
  let run, cam = null, c = {}; const cam0 = g.cam;
  const showSheet = !o.bg && !card.single && o.sheet !== false && (card.count > 1 || o.sheet);
  const name = o.name || (who ? (who.isMe && !cpu ? 'You' : who.name) : 'Lane');
  const refresh = () => {
    if (o.bg) return;
    if (showSheet) g.hud.panel = sheetPanel([{ name, rolls: card.all, total: res.score, me: !cpu, color: run.st.ball.color }], card.count);
    run.st.sheet = { name, rolls: card.all.slice(), count: card.count || 1, total: res.score };
    if (!card.single && card.count > 1) g.hud.count = `Frame ${card.frame + 1} of ${card.count}${o.target ? ` · ${res.pins}/${o.target} pins` : ''}`;
    else if (o.target) g.hud.count = `${res.pins}/${o.target} pins`;
  };

  function* main() {
    run.setRack(card.rack); refresh();
    let prev = null, replays = 0;
    while (card.more) {
      const i = res.rolls.length, before = card.rack.length;
      const easy = g.assist || o.teach === 'easy';
      c = { cpu, skill, force: forced(i), quick, slow: !!o.slow, foul: typeof o.foul === 'function' ? o.foul(i) : !!o.foul, cam, shots: o.shots, wait: o.wait, gate: o.gate, pace: o.pace, travel: o.travel, least: i === 0 ? o.least : 0, onPhase: o.onPhase, coach: o.coach ? HELP[easy ? 'easy' : o.teach] || HELP.full : null,
        ctl: { easy, prev, win: g.window, only: o.teach === 'power' || o.teach === 'hook' ? o.teach : null, hook: o.hook, help: o.teach ? 0.5 : 0.15, magnet: o.teach ? 0.8 : 0.6 } };
      if (who && i > 0) who.feel(mood);
      run.st.call = '';
      const out = yield delivery(g, run, c);
      prev = c.prev || prev;
      const r = card.add(out.left, { gutter: out.gutter, extra: { foul: !!c.foul, entry: out.entry, launch: out.launch } });
      refresh(); run.st.call = r.strike ? 'Strike!' : r.spare ? 'Spare!' : '';
      if (!o.bg) {
        const label = callout(r, card.streak, before);
        if (!cpu) g.judge(r.strike || r.spare || (!r.left.length && before < 10) ? 2 : r.pins >= Math.min(6, Math.ceil(before * 0.6)) ? 1 : 0, label);
        else if (o.calls) g.toast(label);
        if (r.strike && !quick) g.sfx('cheer', cpu ? 0.25 : 0.45);
      }
      react(run, r);
      const cb = o.onRoll?.(g, r); if (isGen(cb)) g.spawn(cb);
      const again = out.hitT >= 0 && (o.replay === true || (o.replay !== false && r.strike && !quick && !o.bg && !replays && (o.slow || (!cpu && (card.streak >= 2 || g.rand() < 0.35)))));
      if (again && cam) {
        yield 0.5; replays++;
        cam.rig.n = (g.state.replays = (g.state.replays || 0) + 1);
        run.replay(); cam.rig.set('replay', { side: 1 });
        g.hud.count = 'Replay';
        let t = 0; while (!run.tick(g.dt, BT.replayRate)) { t += g.dt; if (t > 0.4 && (g.inp.press || g.inp.ppress)) break; yield; }
        run.endReplay(); g.hud.count = ''; refresh(); cam.rig.set(o.shots?.deck || 'deck');
      }
      if (run.style === 'showboat' && r.strike && who && !o.bg && !quick && o.dance !== false) {
        run.land(); cam?.rig.set('react'); who.face(who.ry + Math.PI); who.pose('strut'); yield o.slow ? 3.2 : 1.6; who.pose('idle');
      } else {
        let t = 0; const hold = o.hold ?? (quick ? BT.settleHoldQuickSec : o.bg ? 0.8 : BT.settleHoldSec + (r.strike ? 0.4 : 0));
        while (t < hold) { t += g.dt; run.tick(g.dt); if (!cpu && t > 0.25 && (g.inp.press || g.inp.ppress)) break; yield; }
      }
      run.land();
      if (card.more) {
        if (o.bg || !quick) yield run.sweep(card.rack, o.bg ? 2.2 : BT.sweepSec * 0.85);
        else { run.setRack(card.rack); run.sfx('ballreturn', 0.4); }
      }
    }
    return res;
  }

  const open = () => { run = new LaneRun(g, { lane: o.lane, origin: o.origin, scale: o.scale, who, ball: o.ball, style: STYLES[style] ? style : 'steady', bg: !!o.bg, bare: !!o.bare, vol: o.vol ?? (o.bg ? BT.bgVolume : 1), quick }); };
  const close = () => {
    if (!run) return;
    if (o.stay && !o.bg) { run.land(); run.st.guide = null; run.st.ball.held = false; run.st.ball.on = false; g.loop('roll', 0); if (who) { who.rate = 1; if (run.hadHeld) who.hold(run.hadHeld); } run.who = null; }
    else run.dispose();
    if (who) { who.feel(mood); if (o.back !== false) { who.once = null; who.place(was, anim); } }
  };

  if (o.bg) {
    if (g.ff) yield () => !g.ff;
    // never share a lane with the scene's own bowling
    const key = `bowl${o.lane || 0}`;
    while (!o.origin && g.state.lanes?.[key] && !g.state.lanes[key].bg) yield 1;
    open(); const co = new Co(main());
    while (!co.done) {
      if (g.state.lanes[run.key] !== run.st) { if (who) { who.once = null; who.rate = 1; who.place(was, anim); } return res; }
      co.step(g.dt); yield;
    }
    close(); return res;
  }

  const def = {
    kind: 'bowl', o, mode: cpu ? 'none' : 'drag', buttons: cpu ? {} : (g.assist || o.teach === 'easy' ? EASY_BTN : NO_BTN),
    goal: o.goal || (cpu ? '' : card.single ? (card.fresh.length < 10 ? 'Pick up the spare' : 'Roll') : card.count > 1 ? `Bowl ${card.count} frames` : 'Bowl a frame'),
    help: cpu ? { keys: '' } : HELP[g.assist || o.teach === 'easy' ? 'easy' : o.teach] || HELP.full,
    points: cpu ? 0 : undefined,
    start() { open(); if (o.cam !== false) { cam = typeof o.cam === 'function' || (o.cam && typeof o.cam === 'object') ? null : rig(run, g); if (cam) { g.camera(cam); } else if (o.cam) g.camera(o.cam); } this.co = new Co(main()); this.co.step(0); },
    update(dt) { const r = this.co.step(dt); return this.co.done ? r : undefined; },
    auto: () => (c.live ? c.live.auto(quick ? 0.2 : 0.6) : {}),
    skip: () => res,
    end() { close(); if (o.cam !== false) g.camera(cam0); },
  };
  yield g.play(def);
  if (o.target && res.pins >= o.target) { g.award(100); if (!cpu) g.toast(`Target met: ${res.pins} pins`); }
  return res;
}
