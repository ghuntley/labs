// One lane in play: the bowler, the ball, the pins and the machine that resets them.
// The view (view.js) draws `state`; nothing here touches the renderer.
import { LANE, SPOTS, SPEC, ALLPINS, laneX } from './lane.js';
import { Sim, Recording } from './physics.js';
import { Search, wanted } from './plan.js';
import { BT } from './tuning.js';
import { BOWL } from '../core/moves.js';
import { SFX } from '../core/cues.js';

const cl = (v, a, b) => (v < a ? a : v > b ? b : v);
const ease = u => u * u * (3 - 2 * u);
const ONE = SFX.includes('pin') ? 'pin' : 'pins';
export const BALLS = { dude: '#27406e', walter: '#3d4a2a', donny: '#d8642a', quintana: '#d6337a', smokey: '#5d8a6a', liam: '#7a1f2b', marty: '#c9a227' };
const HOUSE = ['#1f6f8b', '#8e2c48', '#c77d1a', '#3f7d3a', '#5b3a8c', '#222831', '#b23a2a', '#2c8c7c'];
export const ballFor = (who, i = 0) => BALLS[who?.role] || BALLS[who?.model] || BALLS[who?.id] || HOUSE[Math.abs(i * 3 + (who?.id?.length || 0)) % HOUSE.length];

let serial = 0;

export class LaneRun {
  // o: { lane, origin, scale, who, ball, style, quiet (volume 0..1), bg }
  constructor(g, o = {}) {
    this.g = g; this.o = o; this.k = o.scale || 1;
    const lane = o.lane || 0;
    this.O = o.origin ? g.pos(o.origin) : { x: laneX(lane), y: 0, z: 0, ry: Math.PI };
    this.fx = Math.sin(this.O.ry); this.fz = Math.cos(this.O.ry);
    this.who = o.who || null; this.vol = o.vol ?? 1; this.style = o.style || 'steady';
    const S = (g.state.lanes ||= {});
    this.key = o.origin ? `bowl@${++serial}` : `bowl${lane}`;
    if (S[this.key]?.run) S[this.key].run.dispose();
    this.st = S[this.key] = {
      run: this, O: this.O, lane: o.origin ? null : lane, k: this.k, who: this.who?.id, bg: !!o.bg, bare: !!o.bare, call: '',
      ball: { x: 0, y: SPEC.ballR, d: 0, q: [0, 0, 0, 1], on: false, held: false, color: o.ball || ballFor(this.who, lane), phase: 0 },
      pins: SPOTS.map(([x, d], i) => ({ n: i + 1, x, y: SPEC.pinCg, d, q: [0, 0, 0, 1], on: true, down: 0 })),
      sweep: { y: 1, d: 0, on: false }, deck: { y: 1 }, guide: null, ret: 0, phase: 'idle', foul: 0, sheet: null, flash: 0,
    };
    this.tmp = new Float64Array(7); this.rack = ALLPINS.slice();
  }
  // lane space to world
  W(x, d, y = 0) { const k = this.k, O = this.O; x *= k; d *= k; return { x: O.x + this.fx * d - this.fz * x, y: O.y + y * k, z: O.z + this.fz * d + this.fx * x, ry: O.ry }; }
  P(x, d, y = 0) { const p = this.W(x, d, y); return [p.x, p.y, p.z]; }
  // Where the bowler stands to release at lane x. The bowler keeps human size on a giant lane.
  stance(x, foul = false) {
    const k = this.k, end = (foul ? BT.foulOverM : BT.releaseAheadM) - 0.25;
    const d0 = end - BOWL.approachM; this.stanceD = d0 / k;
    if (k === 1) return this.W(x + BOWL.release[0], d0);
    return this.W(x, d0 / k);
  }
  sfx(n, v = 1, r = 1) { if (this.vol > 0) this.g.sfx(n, v * this.vol, r); }

  setRack(pins) {
    this.rack = pins.slice();
    for (const p of this.st.pins) { const [x, d] = SPOTS[p.n - 1]; Object.assign(p, { x, y: SPEC.pinCg, d, on: pins.includes(p.n), down: 0 }); p.q[0] = p.q[1] = p.q[2] = 0; p.q[3] = 1; }
  }
  // Takes up the stance with the ball in hand.
  ready(x, snap = true) {
    const w = this.who, b = this.st.ball; this.st.phase = 'ready'; this.relX = x;
    b.held = !!w; b.on = true; b.x = x; b.d = 0.3; b.y = SPEC.ballR;
    if (!w) return;
    const p = this.stance(x, this.o.foul);
    w.ride = null; w.v.style = this.style;
    if (snap) w.place(p, 'bowlReady'); else { w.b.x = p.x; w.b.z = p.z; w.b.y = p.y; w.b.ry = p.ry; }
    if (w.held) { this.hadHeld = w.held; w.hold(null); }
    b.x = x; b.d = (this.k === 1 ? -BOWL.approachM + BOWL.hand[2] + BT.releaseAheadM - 0.25 : 0); b.y = BOWL.hand[1] / this.k;
  }
  shift(x) { this.ready(x, false); }

  // Begins computing a throw. `force` may script the outcome.
  prepare(L, force, r = this.g.rand) {
    const w = wanted(force, this.rack);
    this.job = w ? new Search(w, this.rack, { r, near: this.o.bg || this.cpu ? null : L, style: this.style }) : new Recording(new Sim({ launch: L, pins: this.rack }));
    this.out = null; this.L = L;
    return this.job;
  }
  work(n = BT.simStepsPerTick) {
    if (this.out || !this.job) return this.out;
    if (this.job.exact) this.out = this.job.work(n);
    else if (this.job instanceof Search) this.out = this.job.work(n > 1e8 ? 1e9 : 1);
    else if (this.job.work(n)) this.out = this.job.res;
    return this.out;
  }

  // Starts the approach.
  deliver({ rate = BT.approachRate, foul = false } = {}) {
    const w = this.who;
    if (w) this.shift(this.out ? this.out.launch.x : this.L.x);
    this.rate = rate; this.t = 0; this.st.phase = 'approach'; this.st.guide = null; this.released = false; this.foul = foul;
    this.relAt = BOWL.releaseSec;
    if (w) {
      w.rate = rate; w.act('bowl', BOWL.sec / rate + 0.05); w.v.bowlT = 0; this.start = { x: w.x, y: w.y, z: w.z, ry: w.ry };
      this.walking = true;
    } else this.t = this.relAt;
  }

  // Per tick through approach and travel. Returns true once the pins have settled.
  tick(dt, speed = 1) {
    const st = this.st, w = this.who;
    this.work();
    if (st.phase === 'approach') {
      this.t += dt * this.rate;
      if (w) { w.v.bowlT = this.t; w.rate = this.rate; if (w.once) w.once.t = Math.max(w.once.t, 0.05); }
      if (this.t >= this.relAt) this.release();
      return false;
    }
    if (this.walking) this.follow(dt);
    if (st.phase !== 'roll' && st.phase !== 'replay') return st.phase === 'settled';
    const prev = this.pt; this.pt = Math.min(this.endT, this.pt + dt * speed);
    this.pose(this.pt);
    if (st.phase === 'roll') this.sounds(prev, this.pt);
    if (this.pt >= this.endT) { if (st.phase === 'roll') { st.phase = 'settled'; this.loop(0); } return true; }
    return false;
  }
  follow(dt) {
    const w = this.who; this.t += dt * this.rate; w.v.bowlT = this.t;
    if (w.once) w.once.t = Math.max(w.once.t, 0.05);
    if (this.t >= BOWL.sec) this.land();
  }
  // The clip carried the body down the approach; put the person where it ended.
  land() {
    const w = this.who; if (!this.walking || !w) return; this.walking = false;
    const s = this.start; w.once = null; w.rate = 1; w.v.bowlT = -1;
    w.place({ x: s.x + Math.sin(s.ry) * BOWL.approachM, y: s.y, z: s.z + Math.cos(s.ry) * BOWL.approachM, ry: s.ry }, 'idle');
  }
  release() {
    const out = this.work(1e9), st = this.st;
    this.released = true; st.phase = 'roll'; st.ball.held = false; st.ball.on = true; this.pt = 0; this.ev = 0; this.clack = 0;
    const last = Math.max(out.hitT, ...out.fell);
    this.lastFall = out.hitT < 0 ? out.dur : last;
    const cut = this.o.quick ? BT.settleCutQuickSec : BT.settleCutSec;
    // stop soon after the last pin drops, unless something is still worth watching
    this.endT = out.hitT < 0 ? out.dur : Math.min(out.dur, Math.max(out.hitT + 1.0, Math.min(last + 0.7, out.hitT + Math.max(cut, last - out.hitT + 0.45))));
    this.sfx('bowlrelease', 0.8, 0.9 + out.launch.v * 0.015);
    if (this.foul) { st.foul = 1; this.sfx('buzzer', 0.7); }
    this.pose(0);
  }
  pose(t) {
    const out = this.out, R = out.rec, T = this.tmp, b = this.st.ball;
    R.at(0, t, T); b.x = T[0]; b.y = T[1]; b.d = T[2]; b.q[0] = T[3]; b.q[1] = T[4]; b.q[2] = T[5]; b.q[3] = T[6];
    b.on = T[2] < SPEC.deck + 0.5; b.phase = R.phase[Math.min(R.len - 1, Math.floor(t * R.fps))];
    for (let i = 0; i < out.rack.length; i++) {
      const p = this.st.pins[out.rack[i] - 1]; R.at(i + 1, t, T);
      p.x = T[0]; p.y = T[1]; p.d = T[2]; p.q[0] = T[3]; p.q[1] = T[4]; p.q[2] = T[5]; p.q[3] = T[6];
      p.down = out.fell[i] >= 0 && t >= out.fell[i] ? 1 : 0;
    }
  }
  loop(v, r = 1) { if (!this.o.bg) this.g.loop('roll', v, r); }
  sounds(a, b) {
    const out = this.out, E = out.events;
    if (out.hitT < 0 || b < out.hitT) { const u = cl(this.st.ball.d / LANE.length, 0, 1); this.loop(this.st.ball.d < SPEC.deck ? (0.75 - u * 0.35) * this.vol : 0, (this.st.ball.phase === 3 ? 1.25 : 0.8) + out.launch.v * 0.03); }
    while (this.ev < E.length && E[this.ev].t <= b) {
      const e = E[this.ev++];
      if (e.k === 'gutter') this.sfx('gutter', 0.8);
      else if (e.k === 'impact') {
        this.loop(0); const n = out.count;
        // how many go in the first rush
        const rush = out.fell.filter(f => f >= 0 && f - e.t < 0.6).length || Math.min(n, 1);
        if (rush >= 7) this.sfx('strike', 0.75 + rush * 0.025);
        else if (rush >= 3) this.sfx('pins', 0.55 + rush * 0.07);
        else this.sfx(ONE, ONE === 'pin' ? 0.9 : 0.45, ONE === 'pin' ? 1 : 1.1);
        this.onImpact?.(out);
      } else if ((e.k === 'pin' || e.k === 'floor' || e.k === 'wall') && e.t - out.hitT > 0.45 && e.t - this.clack > 0.12 && e.v > 1.3) {
        this.clack = e.t; this.sfx(ONE, cl(e.v / 6, 0.15, 0.5) * (ONE === 'pin' ? 1.4 : 0.6), 0.95 + (e.n % 4) * 0.05);
      }
    }
  }
  replay() { this.st.phase = 'replay'; this.pt = Math.max(0, this.out.hitT - BT.replayFromSec); this.endT = Math.min(this.out.dur, this.out.hitT + BT.replayToSec); this.pose(this.pt); }
  endReplay() { this.st.phase = 'settled'; this.pose(this.out.dur); }

  // The machine clears the dead wood and sets `next` (or nothing new).
  *sweep(next, sec = BT.sweepSec) {
    const st = this.st, g = this.g, sw = st.sweep, dk = st.deck;
    st.phase = 'sweep'; sw.on = true; this.sfx('sweep', 0.6);
    const standing = st.pins.filter(p => p.on && !p.down), dead = st.pins.filter(p => p.on && p.down);
    const fresh = next.length === 10 || next.some(n => !standing.find(p => p.n === n));
    const lift = fresh ? [] : standing, clear = fresh ? [...dead, ...standing] : dead;
    const from = LANE.length - 0.55, to = SPEC.deck + 0.1;
    const run = function* (dur, f) { let t = 0; while (t < dur) { t += g.dt; f(ease(Math.min(1, t / dur))); yield; } f(1); };
    sw.d = from;
    yield run(sec * 0.22, u => { sw.y = 1 - u; dk.y = 1 - u; });
    yield run(sec * 0.16, u => { dk.y = u * 0.6; lift.forEach(p => { p.y = SPEC.pinCg + u * 0.45; }); });
    yield run(sec * 0.3, u => {
      sw.d = from + (to - from) * u;
      for (const p of clear) if (p.d < sw.d + 0.08) { p.d = sw.d + 0.08; if (p.d > SPEC.deck) p.y = Math.max(-0.3, p.y - g.dt * 2); if (!p.down) { p.q[0] = 0.38 * u; p.q[3] = Math.sqrt(1 - p.q[0] * p.q[0]); } }
    });
    for (const p of clear) p.on = false;
    if (fresh) { this.setRack(next); for (const p of st.pins) p.y = SPEC.pinCg + 0.6; dk.y = 0.8; }
    else { this.rack = next.slice(); for (const p of lift) { const [x, d] = SPOTS[p.n - 1]; Object.assign(p, { x, d, on: next.includes(p.n), q: [0, 0, 0, 1] }); } }
    const y0 = dk.y;
    yield run(sec * 0.18, u => { sw.d = to + (from - to) * u; dk.y = y0 * (1 - u); for (const p of st.pins) if (p.on) p.y = SPEC.pinCg + (fresh ? 0.6 : 0.45) * (1 - u); });
    yield run(sec * 0.14, u => { sw.y = u; dk.y = u; });
    sw.on = false; st.foul = 0; st.phase = 'idle'; st.ret = 1;
    this.sfx('ballreturn', 0.5);
  }
  dispose() {
    if (this.walking) this.land();
    this.loop(0);
    if (this.who) { this.who.rate = 1; delete this.who.v.bowlT; delete this.who.v.style; if (this.hadHeld) this.who.hold(this.hadHeld); }
    const S = this.g.state.lanes; if (S && S[this.key] === this.st) delete S[this.key];
  }
}
