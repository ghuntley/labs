// Toys and trials: FlapBat, Zing, Stadium, KeepAway, Whap, Collision, Digits, CircleTrace.
import { Sim, inp, walk, steer, dress, act, actStep, nearest, topCam, sideCam, cursor, cursorXY, clickXY } from '../sim.js';
import { G } from '../tuning.js';
import { clamp, damp, smooth, fbm, wrap, dist, yawTo, TAU, fmtTime, lerp } from '../util.js';

const backdrop = (s, kinds, n = 80, z0 = -12, z1 = -80, w = 80) => { for (let i = 0; i < n; i++) s.prop(s.r.pick(kinds), s.r.sym(w), s.r.range(z1, z0), { s: s.r.range(.8, 1.6), ry: s.r() * 6, lod: 1 }); };
const valley = (seed, amp = 40) => (x, z) => (z < -10 ? smooth((-z - 10) / 120) * (fbm(x * .01, z * .01, 4, seed) * amp * 2) : 0);

// ------------------------------------------------------------------ FlapBat
export class FlapBat extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.flapbat; this.song = 'flapbat'; this.goal = this.n(K.bugs, 2);
    this.world = { env: 'dusk', shadow: 30, ground: { h: valley(3), kind: 'grass', size: 500 }, envOver: { az: 270 } };
    backdrop(this, ['deadtree', 'pine', 'oak'], 70, -15, -90); this.prop('tower', 25, -60, { s: 1.5 }); this.prop('tower', -30, -70, { s: 1.2 });
    this.L = 60; this.me = this.add({ m: 'bat', x: -8, y: 8, z: 0, ry: Math.PI / 2 - .5, s: 2.6, vy: 0, spin: 14 });
    this.scroll = 0; this.bugs = [];
    for (let i = 0; i < this.goal; i++) this.bugs.push(this.add({ m: 'bug', u: this.quick ? 14 + i * 6 : 20 + i / this.goal * (this.L - 10) + this.r.sym(1), by: this.quick ? 8 : this.r.range(2, 14), z: 0, s: 4, ph0: this.r() * 3, halo: { c: '#c0ff60', s: 1.6, k: 3 } }));
    this.eaten = 0; this.cam = sideCam(30, 17, [0, 8, 0]); this.ctl = { stick: false, a: 'Flap', clickA: true };
    this.hint = 'Tap to flap, hold to glide. The glowing bugs come round again.'; this.trees = [];
    for (let i = 0; i < 12; i++) this.trees.push(this.add({ m: i % 3 ? 'bush' : 'deadtree', u: i * 5, z: -6 - (i % 3) * 3, s: .8 }));
  }
  step(dt, I) {
    const K = this.K, me = this.me;
    if (I.pa) { me.vy = K.flapMps; this.sfx('flap', .6); me.spin = 30; }
    me.vy -= K.gravity * dt; if (I.a && me.vy < -K.glideMps) me.vy = -K.glideMps; me.vy = Math.max(me.vy, -12);
    me.spin = damp(me.spin, I.a ? 4 : 12, 4, dt); me.y += me.vy * dt;
    if (me.y < 1) { me.y = 1; me.vy = 0; } if (me.y > 15.5) { me.y = 15.5; me.vy = Math.min(0, me.vy); }
    me.rx = -me.vy * .04; this.scroll += K.scrollMps * dt;
    for (const t of this.trees) t.x = ((t.u - this.scroll * .6) % 60 + 60) % 60 - 30;
    for (const b of this.bugs) {
      if (b.dead) continue; b.x = ((b.u - this.scroll) % this.L + this.L) % this.L - 16; b.y = b.by + Math.sin(this.t * 2 + b.ph0) * .4; b.hide = b.x > 30;
      b.halo.a = .4 + .6 * Math.abs(Math.sin((this.t + b.ph0) / 3 * Math.PI));
      if (Math.abs(b.x - me.x) < 1.3 && Math.abs(b.y - me.y) < 1.3) { b.dead = true; this.eaten++; this.award(50, b); this.sfx('pick'); this.fx('burst', b.x, b.y, 0, { c: '#c0ff60', n: 14 }); }
    }
    this.progress = this.eaten / this.goal;
    if (this.eaten >= this.goal) { this.score += Math.max(0, Math.round(1500 - this.t * 10)); this.win(`Every bug eaten in ${fmtTime(this.t)}.`, this.par(this.t, K.par)); }
  }
  hud() { return [['Bugs', (100 * this.eaten / this.goal).toFixed(1) + '%'], ['Time', fmtTime(this.t)]]; }
  bot() {
    const me = this.me; let b = null; for (const q of this.bugs) if (!q.dead && q.x > me.x - .5 && (!b || q.x < b.x)) b = q;
    if (!b) return inp(); const want = b.y - .3; return inp({ pa: me.y < want - .6 && me.vy < 1, a: me.y < want + .4 });
  }
}

// ------------------------------------------------------------------ Zing
export class Zing extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.zing; this.goal = this.n(K.goal, 1); this.left = K.arrows;
    this.world = { env: 'day', shadow: 30, ground: { h: (x, z) => smooth((Math.hypot(x, z) - 40) / 100) * fbm(x * .01, z * .01) * 60, kind: 'grass', size: 500 } };
    dress(this, ['oak', 'oak2', 'pine', 'bush'], 120, 32, 110); dress(this, ['tuft', 'flowers'], 300, 2, 30);
    for (let i = -4; i <= 4; i++) this.prop('hay', i * 5, -24, { ry: i });
    this.box(0, .05, 12, 8, .1, 5, '#8a2a20', { opacity: .5, noShadow: true });
    this.me = this.add({ p: 'warrior', x: 0, z: 12, ry: Math.PI, hold: 'bow', holdAt: 'handL' }); this.world.people = true;
    this.ang = Math.PI; this.arrows = []; this.tg = []; this.hits = 0; this.draw = null; this.charge = 0;
    for (let i = 0; i < 5; i++) this.spawn(i);
    this.cam = topCam(44, 40, 1.05, [0, 0, -3]); this.ctl = { stick: true, a: 'Draw', pointer: true, drag: true };
    this.hint = 'Press and pull back to draw the bow, release to loose. Or aim with the arrows and hold Space.';
  }
  spawn(i) { const y = -4 - (i % 5) * 4.5; this.tg.push(this.add({ m: i % 2 ? 'balloon' : 'target', x: this.quick ? 0 : this.r.sym(16), y: i % 2 ? 2.5 : 0, z: this.quick ? 0 : y, s: i % 2 ? 1 : 1.6, v: this.quick ? 0 : this.r.sign() * this.r.range(1.5, 5), tint: ['#e04040', '#e0b030', '#4080e0', '#50b060', '#c050c0'][i % 5], i })); }
  loose(a, p) {
    if (this.left <= 0) return; this.left--; const v = 20 + p * 30;
    this.arrows.push(this.add({ m: 'arrow', x: this.me.x, y: 1.6, z: this.me.z, ry: a, vx: Math.sin(a) * v, vz: Math.cos(a) * v, s: 2.5 })); this.sfx('zing'); act(this.me, 'shoot', .4);
  }
  step(dt, I) {
    const me = this.me; actStep(me, dt); let p = 0;
    if (I.click && I.has) this.draw = { x: I.gx, z: I.gz };
    if (this.draw) {
      const dx = this.draw.x - I.gx, dz = this.draw.z - I.gz, d = Math.hypot(dx, dz);
      if (d > .8) { this.ang = Math.atan2(dx, dz); p = clamp(d / 8, .2, 1); this.pulled = p; }
      if (!I.down) { if (this.pulled) this.loose(this.ang, this.pulled); else this.loose(yawTo(me, this.draw), .8); this.draw = null; this.pulled = 0; }
    } else {
      this.ang -= I.x * 1.8 * dt;
      if (I.a) { this.charge = Math.min(1, this.charge + dt * 1.2); p = .3 + this.charge * .7; }
      else if (this.charge > 0) { this.loose(this.ang, .3 + this.charge * .7); this.charge = 0; }
    }
    me.ry = this.ang;
    if (p > 0) { const L = 6 + p * 18; this.line([me.x, 1.6, me.z], [me.x + Math.sin(this.ang) * L, 1.6, me.z + Math.cos(this.ang) * L], '#ffe080', .08); }
    else this.line([me.x, 1.6, me.z], [me.x + Math.sin(this.ang) * 4, 1.6, me.z + Math.cos(this.ang) * 4], '#ffffff', .04);
    for (const t of this.tg) { if (t.dead) continue; t.x += t.v * dt; if (Math.abs(t.x) > 19) t.v = -Math.sign(t.x) * Math.abs(t.v); if (t.m === 'balloon') t.y = 2.5 + Math.sin(this.t * 2 + t.i) * .3; }
    for (const a of this.arrows) {
      a.x += a.vx * dt; a.z += a.vz * dt; this.line([a.x, a.y, a.z], [a.x - a.vx * .06, a.y, a.z - a.vz * .06], '#ffffff', .04);
      if (Math.abs(a.x) > 40 || Math.abs(a.z) > 40) a.dead = true;
      for (const t of this.tg) if (!t.dead && !a.dead && dist(a, t) < 1.8) {
        a.dead = t.dead = true; this.hits++; this.award(100 + Math.round(-t.z * 5), t); this.sfx(t.m === 'balloon' ? 'pop' : 'thunk'); this.stop(40);
        this.fx('burst', t.x, 2, t.z, { c: t.tint, n: 24, s: 1.5 }); if (this.hits + this.tg.filter(q => !q.dead).length < this.goal + 2) this.spawn(t.i);
      }
    }
    this.arrows = this.arrows.filter(a => !a.dead); this.tg = this.tg.filter(t => !t.dead); this.progress = this.hits / this.goal;
    if (this.hits >= this.goal) { this.score += this.left * 100; this.win(`${this.hits} on target with ${this.left} arrows left.`, this.left >= 6 ? 3 : this.left >= 3 ? 2 : 1); }
    else if (!this.left && !this.arrows.length) this.lose(`Out of arrows after ${this.hits} hits. Lead the moving targets.`);
  }
  hud() { return [['Hits', `${this.hits}/${this.goal}`], ['Arrows', this.left]]; }
  bot() {
    const me = this.me, t = this.tg[0]; if (!t || this.arrows.length) return inp();
    const tt = dist(t, me) / 40, a = yawTo(me, { x: t.x + t.v * tt, z: t.z }), e = wrap(a - this.ang);
    if (Math.abs(e) > .02 && this.charge < .5) return inp({ x: clamp(-e * 20, -1, 1), a: this.charge > 0 });
    return inp({ a: this.charge < .52 });
  }
}

// ------------------------------------------------------------------ Stadium
export class Stadium extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.stadium; this.goal = this.n(K.fans, 1);
    this.world = { env: 'arena', shadow: 40, people: true, ground: { flat: 'grass', size: 400, mat: { color: 0x70b060 } }, lamps: [{ x: 0, y: 20, z: 5, I: 300, d: 80, c: 0xfff4e0, flicker: false }] };
    this.box(0, .02, 8, 14, .04, 14, 'dirt', { ry: Math.PI / 4, noShadow: true });
    for (let i = -1; i <= 1; i++) this.prop('stand', i * 30, -6, { s: 1 });
    this.box(0, 1, -3.8, 90, 2, .4, '#1e4a30');
    for (const s of [-1, 1]) { this.prop('floodlight', s * 40, -20, { ry: -s * .5 }); this.add({ x: s * 40, y: 26, z: -19, halo: { c: '#fff4e0', s: 14, k: 2 } }); }
    for (let i = 0; i < 260; i++) { const row = this.r.int(0, 7); this.prop('fig', this.r.sym(34), -6.5 - row * 1.05, { y: .6 + row * .55, tint: this.r.pick(['#a33', '#36a', '#cc4', '#ddd', '#484', '#a6c']), amp: 0, lod: 1 }); }
    this.fans = [];
    for (let i = 0; i < this.goal; i++) { const row = 1 + (i * 3) % 6; this.fans.push(this.add({ p: ['civ', 'civ2', 'civ3', 'civ4'][i % 4], x: this.quick ? 0 : -16 + i * 3.5, row, z: -6.3 - row * 1.05, y: .6 + row * .55, s: 1.5, v: this.r.sym(2), over: 'cheer', lo: i > 3 })); }
    this.me = this.add({ p: 'player', x: 1.5, z: 14, ry: Math.PI });
    this.ball = this.add({ m: 'baseball', s: .35, hide: true }); this.got = 0; this.throws = 0;
    this.pickPlane = { axis: 'z', at: -9 }; this.cur = { x: 0, y: 4 };
    this.cam = { mode: 'fixed', pos: [0, 6, 21], at: [0, 3, -8], fov: 52 }; this.ctl = { stick: true, a: 'Throw', pointer: true };
    this.say('Peg the fans', 2.5); this.hint = 'Click a cheering fan to toss them a ball.';
  }
  step(dt, I) {
    const c = cursorXY(this, I, dt, [-24, 24, 0, 10], 16), b = this.ball; actStep(this.me, dt);
    for (const f of this.fans) {
      if (f.hit) { f.ct = Math.min(1.7, f.ct + dt); continue; }
      f.v = clamp(f.v + this.r.sym(4) * dt, -2.5, 2.5); f.x += f.v * dt; if (Math.abs(f.x) > 18) { f.x = clamp(f.x, -18, 18); f.v *= -1; }
      this.tag('★', f.x, f.y + 3.3, f.z, 'deed');
    }
    if ((I.click || I.pa) && b.hide) {
      // aim through the cursor onto the stands
      let tx = c.x, ty = c.y, tz = -9, best = null, bd = 2.2;
      for (const f of this.fans) if (!f.hit) { const kk = 33 / (24 - f.z), sx = f.x * kk, sy = 5 + (f.y + 1.5 - 5) * kk, d = Math.hypot(sx - c.x, sy - c.y); if (d < bd) { bd = d; best = f; } }
      if (best) { tx = best.x + best.v * this.K.flightSec; ty = best.y + 1.5; tz = best.z; }
      Object.assign(b, { hide: false, t: 0, tx, ty, tz, f: best }); this.throws++; act(this.me, 'throw', .6); this.sfx('throw');
    }
    if (!b.hide) {
      b.t += dt / this.K.flightSec; const k = Math.min(1, b.t);
      b.x = lerp(1.5, b.tx, k); b.y = lerp(1.8, b.ty, k) + Math.sin(k * Math.PI) * 1.5; b.z = lerp(14, b.tz, k); b.rx += dt * 20;
      if (k >= 1) {
        b.hide = true; const f = b.f;
        if (f && !f.hit) { f.hit = true; f.over = undefined; f.clip = 'knock'; f.ct = 0; this.got++; this.award(100, f); this.sfx('cheer'); this.fx('burst', f.x, f.y + 2, f.z, { c: '#ffe080', n: 24, s: 1.5 }); this.after(.8, () => { f.clip = undefined; f.ct = undefined; f.over = 'wave'; }); }
        else { this.sfx('thunk', .5); this.fx('dust', b.x, b.y, b.z); }
      }
    }
    this.circle(c.x, c.y, -9, .7, '#ff6040', .06, 16, 'z');
    this.progress = this.got / this.goal;
    if (this.got >= this.goal) { this.score += Math.max(0, Math.round(1000 - this.t * 20 - (this.throws - this.got) * 30)); this.win(`Every fan has a souvenir after ${fmtTime(this.t)}.`, this.par(this.t, this.K.par)); }
  }
  hud() { return [['Fans', `${this.got}/${this.goal}`], ['Throws', this.throws], ['Time', fmtTime(this.t)]]; }
  bot() { const f = this.fans.find(f => !f.hit); if (!f || !this.ball.hide || this.t % .7 > .1) return inp(); const k = 33 / (24 - f.z); return clickXY(f.x * k, 5 + (f.y + 1.5 - 5) * k); }
}

// ------------------------------------------------------------------ KeepAway
export class KeepAway extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.keepaway; this.len = this.n(K.sec, 6);
    this.world = { env: 'golden', shadow: 25, people: true, ground: { flat: 'asphalt', size: 300 }, envOver: { az: 120, el: 25 } };
    this.box(0, .02, 0, 28, .04, 16, 'court', { noShadow: true });
    const L = (x, z, w, d) => this.box(x, .05, z, w, .02, d, '#f0f0f0', { noShadow: true });
    L(0, -7.5, 26, .1); L(0, 7.5, 26, .1); L(-13, 0, .1, 15); L(13, 0, .1, 15); L(0, 0, .1, 15);
    for (let i = -5; i <= 5; i++) this.prop('fence', i * 3, -9.5);
    dress(this, ['oak', 'oak2', 'apartments'], 14, 30, 60, { avoid: (x, z) => z > -10 }); for (let i = 0; i < 20; i++) this.prop(this.r.pick(['oak', 'pine', 'bush']), this.r.sym(40), this.r.range(-40, -14), { ry: i });
    this.pl = [];
    for (let i = 0; i < 6; i++) { const side = i < 3 ? 0 : 1; this.pl.push(this.add({ p: side ? 'player2' : 'player', side, i, x: (side ? 4 : -4) + (i % 3) * 1.5 - 1.5, z: (i % 3 - 1) * 4.5, vy: 0, cd: 0, think: 0 })); }
    this.me = this.pl[0]; this.ball = this.add({ m: 'basketball', s: 1.6, x: 0, y: 3, z: 0, vx: 0, vy: 0, vz: 0 }); this.own = null; this.pts = [0, 0]; this.clock = this.len; this.pass = null;
    this.give(this.me); this.pl.forEach(p => { p.spot = null; });
    this.cam = topCam(28, 17, .85); this.ctl = { stick: true, a: 'Pass', b: 'Jump', pointer: true, both: true }; this.peer = { p: 'player' };
    this.hint = 'Pass (6) or hand off (2) to a teammate. Running into someone is a foul (−1). Jump to intercept.';
  }
  give(p) { this.own = p; this.pass = null; p.hold = 0; if (!p.side) this.me = p; for (const q of this.pl) q.over = q === p ? 'dribble' : undefined; }
  throwTo(p, tx, tz) {
    const b = this.ball, mate = nearest(this.pl, { x: tx, z: tz }, q => q.side === p.side && q !== p);
    if (mate && Math.hypot(mate.x - tx, mate.z - tz) < 5) { tx = mate.x + (mate.vx || 0) * .3; tz = mate.z + (mate.vz || 0) * .3; }
    const d = Math.hypot(tx - p.x, tz - p.z) || 1;
    if (mate && dist(mate, p) < 2.2) { this.pts[p.side] += this.K.handoff; this.scored(p, this.K.handoff, 'Hand-off'); this.give(mate); mate.cd = .5; return; }
    const t = clamp(d / 13, .3, 1.4); Object.assign(b, { x: p.x, y: 1.8 + p.y, z: p.z, vx: (tx - p.x) / t, vz: (tz - p.z) / t, vy: 4.9 * t * 1.6 - .3 });
    this.pass = { from: p, to: mate, t: 0, d }; this.own = null; p.over = undefined; p.cd = .5; act(p, 'throw', .4); this.sfx('throw', .6);
    if (!p.side && mate) this.me = mate;
  }
  scored(p, n, what) { if (!p.side) { this.award(n * 10, p); this.sfx('pick'); } else this.sfx('tick'); this.say(`${what} +${n}`, .8); }
  step(dt, I) {
    const K = this.K, b = this.ball, B = [-12.5, 12.5, -7, 7]; this.clock -= dt;
    for (const p of this.pl) {
      p.cd -= dt; actStep(p, dt); p.hold = (p.hold || 0) + dt;
      let J = { x: 0, y: 0 };
      if (p === this.me) {
        J = I;
        if (I.pb && p.y <= .05) { p.vy = 5; this.sfx('jump', .5); }
        if ((I.pa || I.click) && this.own === p && p.hold > .35) {
          if (I.click && I.has) this.throwTo(p, I.gx, I.gz);
          else { const mates = this.pl.filter(q => q.side === 0 && q !== p); const dir = Math.hypot(I.x, I.y) > .3 ? Math.atan2(I.x, -I.y) : null; const m = dir === null ? mates.sort((a, c) => this.open(c) - this.open(a))[0] : mates.sort((a, c) => Math.abs(wrap(yawTo(p, a) - dir)) - Math.abs(wrap(yawTo(p, c) - dir)))[0]; this.throwTo(p, m.x, m.z); }
        } else if (I.pa) this.sfx('no', .4);
      } else {
        let tgt;
        if (this.own === p) {
          const f = nearest(this.pl, p, q => q.side !== p.side); tgt = dist(f, p) < 5 ? { x: clamp(p.x + (p.x - f.x) - p.x * .3, -11, 11), z: clamp(p.z + (p.z - f.z) - p.z * .3, -6, 6) } : p;
          if (p.hold > .7 && (dist(f, p) < 3.5 || p.hold > 1.6)) { const m = this.pl.filter(q => q.side === p.side && q !== p).sort((a, c) => this.open(c) - this.open(a))[0]; this.throwTo(p, m.x, m.z); }
        } else if (!this.own) {
          const fut = { x: b.x + b.vx * .35, z: b.z + b.vz * .35 }, chaser = nearest(this.pl, fut, q => q.side === p.side);
          tgt = chaser === p || (this.pass && this.pass.to === p) ? fut : p;
        } else if (this.own.side === p.side) {
          if ((p.think -= dt) <= 0 || !p.spot) { p.think = this.r.range(1.2, 2.2); let best = null, bs = -1e9; for (let k = 0; k < 10; k++) { const s = { x: this.r.sym(11), z: this.r.sym(6) }, o = this.pl.find(q => q.side === p.side && q !== p && q !== this.own), v = Math.min(6, this.open(s, p.side)) - Math.abs(dist(s, this.own) - 8) * .8 - Math.max(0, 6 - dist(s, o.spot || o)); if (v > bs) { bs = v; best = s; } } p.spot = best; }
          tgt = p.spot;
        } else {
          const chaser = nearest(this.pl, this.own, q => q.side === p.side), others = this.pl.filter(q => q.side === p.side && q !== chaser), marks = this.pl.filter(q => q.side !== p.side && q !== this.own);
          const mark = marks[others.indexOf(p)]; tgt = chaser === p ? this.own : { x: lerp(mark.x, this.own.x, .25), z: lerp(mark.z, this.own.z, .25) };
        }
        if (!(this.quick && p.side)) J = steer(p, tgt, Math.PI, .6);
        if (!this.own && p.y <= .05 && dist(p, b) < 2 && b.y > 2.3 && this.r() < .1) p.vy = 5;
      }
      walk(p, dt, J, { speed: (p === this.me ? 7.2 : p.side ? 7 : 6.4) * (this.own === p ? .85 : 1), camYaw: Math.PI, bounds: B });
      p.vy -= 14 * dt; p.y = Math.max(.04, p.y + p.vy * dt); if (p.y <= .04) p.vy = Math.max(0, p.vy);
    }
    for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
      const a = this.pl[i], c = this.pl[j], d = dist(a, c) || .01; if (d > (a.side !== c.side && (this.own === a || this.own === c) ? 1.3 : .9)) continue;
      const nx = (c.x - a.x) / d, nz = (c.z - a.z) / d, push = Math.max(0, .9 - d) / 2; a.x -= nx * push; a.z -= nz * push; c.x += nx * push; c.z += nz * push;
      if (a.side !== c.side && this.own && (this.own === a || this.own === c) && this.own.hold > .6) {
        const o = this.own, s = o === a ? c : a, rel = Math.hypot(a.vx - c.vx, a.vz - c.vz);
        if (s === this.me && rel > 6.5 && this.r() < .5) { this.pts[0] = Math.max(0, this.pts[0] - K.foul); this.say('Foul −1', 1); this.sfx('whistle'); o.hold = -.5; const sg = o === a ? 1 : -1; s.x += nx * sg * 1.5; s.z += nz * sg * 1.5; }
        else if (!this.quick && this.r() < (s.side ? .012 + o.hold * .012 : .03)) { this.give(s); this.sfx('steal'); this.say(s.side ? 'Stolen!' : 'Steal!', .8); }
      }
    }
    if (this.own) { const o = this.own; b.x = o.x + Math.sin(o.ry) * .5 - Math.cos(o.ry) * .3; b.z = o.z + Math.cos(o.ry) * .5 + Math.sin(o.ry) * .3; b.y = o.y + .2 + Math.abs(Math.sin(this.t * 9)) * .9; }
    else {
      b.vy -= 9.8 * 1.6 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; if (this.pass) this.pass.t += dt;
      if (b.y < .2) { b.y = .2; b.vy *= -.7; b.vx *= .85; b.vz *= .85; if (Math.abs(b.vy) > 2) this.sfx('bounce', .5); this.pass = null; }
      if (Math.abs(b.x) > 13.5) { b.x = clamp(b.x, -13.5, 13.5); b.vx *= -.8; } if (Math.abs(b.z) > 8) { b.z = clamp(b.z, -8, 8); b.vz *= -.8; }
      for (let p of this.pl) if (p.cd <= 0 && dist(p, b) < (this.pass && this.pass.from.side !== p.side ? (this.pass.t > .15 ? .9 : 0) : 1.2) && b.y < p.y + 3) {
        if (this.pass && this.pass.from.side === p.side && !this.quick) { const f = nearest(this.pl, p, q => q.side !== p.side), fd = dist(f, p); if (this.r() < clamp(.4 - fd * .1, .05, .35) * (p.side ? .8 : 1)) p = f; }
        if (this.pass && this.pass.from.side === p.side && this.pass.from !== p && this.pass.d < 4) { this.pts[p.side] += K.handoff; this.scored(p, K.handoff, 'Hand-off'); if (this.quick) this.clock = Math.min(this.clock, .3); }
        else if (this.pass && this.pass.from.side === p.side && this.pass.from !== p) { this.pts[p.side] += K.pass; this.scored(p, K.pass, 'Pass'); if (this.quick) this.clock = Math.min(this.clock, .3); }
        else if (this.pass && this.pass.from.side !== p.side) { this.say('Intercepted!', .8); this.sfx('steal'); }
        this.give(p); break;
      }
    }
    this.circle(this.me.x, .1, this.me.z, .8, '#60e0ff', .07, 20);
    this.progress = 1 - this.clock / this.len;
    if (this.clock <= 0) {
      if (this.pts[0] === this.pts[1] && !this.ot) { this.ot = true; this.clock = 10; this.say('Overtime!', 1.5); }
      else if (this.pts[0] >= this.pts[1] && (this.pts[0] > this.pts[1] || this.quick)) { this.score = this.pts[0] * 10; this.win(`You win ${this.pts[0]} to ${this.pts[1]}.`, this.pts[0] - this.pts[1] > 40 ? 3 : this.pts[0] - this.pts[1] > 15 ? 2 : 1); }
      else this.lose(`They win ${this.pts[1]} to ${this.pts[0]}. Pass before the defenders close in.`);
    }
  }
  open(p, side = p.side) { const f = nearest(this.pl, p, q => q.side !== side); return f ? dist(f, p) : 9; }
  hud() { return [['Time', fmtTime(Math.max(0, this.clock))], ['You', this.pts[0]], ['Them', this.pts[1]]]; }
  bot() {
    const me = this.me;
    if (this.own === me) { const f = nearest(this.pl, me, q => q.side); return inp({ pa: me.hold > 1.3 || (dist(f, me) < 2.5 && me.hold > .5) }); }
    return inp(steer(me, this.own || this.ball, Math.PI, .3));
  }
}

// ------------------------------------------------------------------ Whap
export class Whap extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.whap; this.len = this.n(K.sec, 2);
    this.world = { env: 'studio', shadow: 20, ground: { flat: 'marble', size: 200, mat: { color: 0x404858, rough: .5 } } };
    this.base = this.add({ m: 'core', tint: '#30d0e0', s: 1.2, halo: { c: '#30d0e0', s: 5, k: 1, y: 1.2 } }); this.setHp(K.hp);
    this.me = this.add({ m: 'orb', x: -5, y: .8, z: 4, s: 1.6, vx: 0, vz: 0, tint: '#60e8ff', halo: { c: '#60e8ff', s: 3, k: 1 } });
    this.balls = [];
    for (let i = 0; i < K.balls; i++) { const a = i < 3 ? 1 : i * 1.7 + 1, d = 14; this.balls.push(this.add({ m: 'orb', x: Math.sin(a) * d + (i === 1 ? 2 : 0), y: .7, z: Math.cos(a) * d * .7 + (i === 2 ? 2 : 0), s: 1.4, vx: 0, vz: 0, tint: '#d050e0' })); }
    this.springs = [[0, 1, 2], [0, 2, 2], [1, 2, 2.83]]; this.cur = { x: -5, z: 4 };
    this.prop('ring', 0, 0, { y: .05, s: 4, sy: .5, tint: '#30a0b0' }); this.prop('ring', 0, 0, { y: .05, s: 9, sy: .4, tint: '#40506a' }); this.prop('disc', 0, 0, { y: 0, s: 16, sz: .75, sy: .3, tint: '#2a3040' });
    this.cam = topCam(32, 22, 1.1); this.ctl = { stick: true, pointer: true }; this.hint = 'Swing the tethered ball into the attackers. Protect your base.'; this.say('Protect your base.', 2.5);
  }
  step(dt, I) {
    const c = cursor(this, I, dt, 16, 11, 22), me = this.me, all = [me, ...this.balls];
    me.vx += (c.x - me.x) * 40 * dt; me.vz += (c.z - me.z) * 40 * dt; me.vx *= Math.exp(-4 * dt); me.vz *= Math.exp(-4 * dt);
    const g = 1.8 + this.t * .04;
    for (const b of this.balls) { const d = Math.hypot(b.x, b.z) || 1; b.vx -= b.x / d * g * dt; b.vz -= b.z / d * g * dt; b.vx *= Math.exp(-.4 * dt); b.vz *= Math.exp(-.4 * dt); }
    for (const [i, j, L] of this.springs) { const a = this.balls[i], b = this.balls[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || 1, f = (d - L) * 30 * dt; a.vx += dx / d * f; a.vz += dz / d * f; b.vx -= dx / d * f; b.vz -= dz / d * f; }
    for (const b of all) { b.x += b.vx * dt; b.z += b.vz * dt; }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const a = all[i], b = all[j], dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz) || .01, R = (a.s + b.s) / 2; if (d > R) continue;
      const nx = dx / d, nz = dz / d, rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
      if (i === 0) { const k = Math.max(13, rel * 1.3); b.vx = nx * k; b.vz = nz * k; b.x = a.x + nx * R; b.z = a.z + nz * R; if (this.t - (b.hitT || -1) > .3) { b.hitT = this.t; this.award(10); this.sfx('whap'); this.fx('spark', b.x, 1, b.z, { c: '#e080ff' }); b.flash = 1; } }
      else { b.x += nx * (R - d) / 2; b.z += nz * (R - d) / 2; a.x -= nx * (R - d) / 2; a.z -= nz * (R - d) / 2; if (rel > 0) { a.vx -= nx * rel; a.vz -= nz * rel; b.vx += nx * rel; b.vz += nz * rel; } }
    }
    let on = false;
    for (const b of this.balls) { const d = Math.hypot(b.x, b.z) || .01; if (d < 1.9) { on = true; b.x *= 1.9 / d; b.z *= 1.9 / d; b.vx *= .5; b.vz *= .5; this.hp -= 3.5 * dt * (this.assist ? .5 : 1); } if (d > 30) { b.vx -= b.x * dt; b.vz -= b.z * dt; } }
    this.tone = on ? 990 : 0; if (on) { this.base.flash = .5; if (this.r() < .1) this.fx('hurt', 0, 0, 0, { v: .05 }); }
    this.line([me.x, .8, me.z], [c.x, .8, c.z], '#ffe040', .05); this.circle(c.x, .8, c.z, .4, '#ffe040', .05, 12);
    for (const [i, j] of this.springs) this.line([this.balls[i].x, .7, this.balls[i].z], [this.balls[j].x, .7, this.balls[j].z], '#ffe040', .05);
    this.progress = this.t / this.len;
    if (this.hp <= 0) { this.hp = 0; this.tone = 0; this.fx('boom', 0, 1, 0, { s: 2 }); this.lose('The base was overrun. Knock attackers away before they settle.'); }
    else if (this.t >= this.len) { this.tone = 0; this.score += Math.round(this.hp) * 10; this.win(`Base held with ${Math.round(this.hp)}% left.`, this.hp > 80 ? 3 : this.hp > 50 ? 2 : 1); }
  }
  hud() { return [['Hold', fmtTime(Math.max(0, this.len - this.t))]]; }
  bot() { const b = nearest(this.balls, { x: 0, z: 0 }), d = Math.hypot(b.x, b.z) || 1, md = Math.hypot(this.me.x, this.me.z); const k = md > d + .5 && dist(this.me, b) > 2 ? -1 : 3; return inp({ has: true, moved: true, gx: b.x + b.x / d * k, gz: b.z + b.z / d * k }); }
}

// ------------------------------------------------------------------ Collision
export class Collision extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.collision; this.goal = this.n(K.goal, 2); this.len = K.sec;
    this.world = { env: 'studio', shadow: 20, ground: { flat: 'wood', size: 200, mat: { color: 0x806050 } } };
    this.box(0, .1, 0, 28, .2, 18, '#1d5a3a', { rough: .9, noShadow: true });
    for (const [x, z, w, d] of [[0, -9.4, 29.6, .8], [0, 9.4, 29.6, .8], [-14.4, 0, .8, 18], [14.4, 0, .8, 18]]) this.box(x, .5, z, w, 1, d, 'wood');
    this.pockets = [[-13.5, -8.5], [0, -8.8], [13.5, -8.5], [-13.5, 8.5], [0, 8.8], [13.5, 8.5]];
    for (const [x, z] of this.pockets) this.prop('disc', x, z, { y: .2, s: 1.1, sy: .2, tint: '#050505' });
    this.balls = []; const cols = ['#e8c020', '#2050c0', '#c02020', '#602080', '#e07020', '#208040', '#802020', '#e0e0e0'];
    for (let i = 0; i < K.balls; i++) this.balls.push(this.add({ m: 'orb', x: -12 + (i % 16) * 1.6, y: .7, z: -6 + (i >> 4) * 4 + this.r.sym(.5), vx: this.r.sym(2), vz: this.r.sym(2), tint: cols[i % 8] }));
    this.me = this.add({ m: 'orb', x: 0, y: 1.1, z: 0, s: 1.8, vx: 0, vz: 0, tint: '#ffffff', halo: { c: '#ffffff', s: 3, k: .5 } }); this.got = 0; this.cur = { x: 0, z: 0 };
    this.cam = topCam(30, 20, 1.1); this.ctl = { stick: true, a: 'Blast', pointer: true }; this.hint = 'Sixty-four colliding balls. Sweep them into the pockets.';
  }
  step(dt, I) {
    const c = cursor(this, I, dt, 13, 8, 20), me = this.me;
    me.vx = (c.x - me.x) * 10; me.vz = (c.z - me.z) * 10; me.x += me.vx * dt; me.z += me.vz * dt;
    if (I.pa || I.click) { for (const b of this.balls) { const d = dist(b, me); if (d < 4 && d > 0) { b.vx += (b.x - me.x) / d * 8; b.vz += (b.z - me.z) / d * 8; } } this.fx('ring', me.x, 1, me.z, { s: 3 }); this.sfx('whap'); }
    const B = this.balls; let hits = 0;
    for (const b of B) {
      b.x += b.vx * dt; b.z += b.vz * dt; b.vx *= 1 - .7 * dt; b.vz *= 1 - .7 * dt;
      for (const [x, z] of this.pockets) if (Math.hypot(b.x - x, b.z - z) < 1.0) { b.dead = true; this.got++; this.award(25); this.sfx('pick', .6); this.fx('burst', x, 1, z, { c: b.tint, n: 8 }); break; }
      if (Math.abs(b.x) > 13.5) { b.x = clamp(b.x, -13.5, 13.5); b.vx *= -1; } if (Math.abs(b.z) > 8.5) { b.z = clamp(b.z, -8.5, 8.5); b.vz *= -1; }
      const dx = b.x - me.x, dz = b.z - me.z, d = Math.hypot(dx, dz) || .01; if (d < 1.4) { const nx = dx / d, nz = dz / d, k = clamp(Math.hypot(me.vx, me.vz), 5, 14); b.x = me.x + nx * 1.4; b.z = me.z + nz * 1.4; b.vx = nx * k; b.vz = nz * k; hits++; }
    }
    for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
      const a = B[i], b = B[j], dx = b.x - a.x, dz = b.z - a.z, d2 = dx * dx + dz * dz; if (d2 >= 1 || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, nz = dz / d, o = (1 - d) / 2; a.x -= nx * o; a.z -= nz * o; b.x += nx * o; b.z += nz * o;
      const rel = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz; if (rel > 0) { a.vx -= rel * nx; a.vz -= rel * nz; b.vx += rel * nx; b.vz += rel * nz; if (rel > 3) hits++; }
    }
    if (hits && this.t - (this.ct || 0) > .06) { this.ct = this.t; this.sfx('clack', .5); }
    this.balls = B.filter(b => !b.dead); this.progress = this.got / this.goal;
    if (this.got >= this.goal) { this.score += Math.round((this.len - this.t) * 20); this.win(`${this.got} balls pocketed.`, this.par(this.t, 45)); }
    else if (this.t > this.len) this.lose(`${this.got} of ${this.goal} pocketed. Drive balls along the cushions.`);
  }
  hud() { return [['Pocketed', `${this.got}/${this.goal}`], ['Time', fmtTime(Math.max(0, this.len - this.t))]]; }
  bot() {
    if (!this.tb || this.tb.dead || this.t > this.tt) { this.tb = nearest(this.balls, this.me); this.tt = this.t + 1.5; this.ph = 0; }
    const b = this.tb; if (!b) return inp();
    const p = this.pockets.reduce((a, q) => (Math.hypot(q[0] - b.x, q[1] - b.z) < Math.hypot(a[0] - b.x, a[1] - b.z) ? q : a)), d = Math.hypot(p[0] - b.x, p[1] - b.z) || 1, ux = (p[0] - b.x) / d, uz = (p[1] - b.z) / d;
    const behind = { x: clamp(b.x - ux * 2.5, -13, 13), z: clamp(b.z - uz * 2.5, -8, 8) };
    if (!this.ph && dist(this.me, behind) < .8) this.ph = 1;
    const g = this.ph ? { x: b.x + ux * 2, z: b.z + uz * 2 } : behind; return inp({ has: true, moved: true, gx: g.x, gz: g.z });
  }
}

// ------------------------------------------------------------------ Digits
export const RESISTOR = [['Black', '#202020'], ['Brown', '#8a4a1a'], ['Red', '#d02020'], ['Orange', '#f08020'], ['Yellow', '#f0d020'], ['Green', '#20a040'], ['Blue', '#2050e0'], ['Violet', '#9030c0'], ['Gray', '#909090'], ['White', '#f8f8f8']];
export class Digits extends Sim {
  constructor(o) {
    super(o); this.goal = this.n(G.digits.goal, 1); this.song = '';
    this.world = { env: 'studio', shadow: 14, ground: { flat: 'marble', size: 200, mat: { color: 0x30343c } } };
    this.keys = RESISTOR.map(([n, c], i) => this.add({ m: 'pkey', x: (i - 4.5) * 1.5, z: 3, sx: 1.4, sy: 2, sz: .8, tint: c, label: String(i), labelY: 1.4, labelK: 'key', i }));
    this.seq = []; this.lives = 2; this.cam = topCam(17, 10, .9, [0, 0, 1]); this.ctl = { stick: false, pointer: true, digits: true }; this.pickPlane = { at: .5 };
    this.hint = 'Watch the digits, coloured by the resistor code, then play them back.'; this.best = 0;
    if (!this.quick) this.seq.push(this.r.int(0, 9), this.r.int(0, 9));
    this.round();
  }
  round() {
    this.seq.push(this.r.int(0, 9)); this.mode = 'show'; this.k = 0; this.idx = 0; this.shown = []; this.wait = .8;
    for (const e of this.ents) if (e.band) e.dead = true;
    this.setUI({ kind: 'pad', title: `Pattern · length ${this.seq.length}`, items: RESISTOR.map(([n, c], i) => ({ id: String(i), label: String(i), sub: n, color: c, off: true })) });
  }
  light(i) { const k = this.keys[i]; k.flash = 1; k.lit = .35; this.fx('note', 0, 0, 0, { ona: 51 + [0, 2, 4, 5, 7, 9, 11, 12, 14, 16][i], d: .3 }); this.fx('burst', k.x, 1, k.z, { c: RESISTOR[i][1] === '#202020' ? '#808080' : RESISTOR[i][1], n: 10 }); }
  band(i, n, z) { this.add({ m: 'cube', band: 1, x: (n - (this.seq.length - 1) / 2) * 1.3, y: 0, z, s: 1, sy: 1 + i * .15, tint: RESISTOR[i][1], label: String(i), labelY: 1.6 + i * .15, labelK: 'key' }); }
  step(dt, I) {
    for (const k of this.keys) { k.lit = Math.max(0, (k.lit || 0) - dt); k.y = k.lit > 0 ? -.25 : 0; k.halo = k.lit > 0 ? { c: k.i ? RESISTOR[k.i][1] : '#808080', s: 3, y: 1 } : null; }
    const per = Math.max(.35, G.digits.showSec - this.seq.length * .02);
    if (this.mode === 'show') {
      if ((this.wait -= dt) <= 0) {
        if (this.k < this.seq.length) { this.light(this.seq[this.k]); this.band(this.seq[this.k], this.k, -1.5); this.k++; this.wait = per; }
        else { for (const e of this.ents) if (e.band) e.dead = true; this.mode = 'guess'; this.setUI({ ...this.ui, title: `Your turn · length ${this.seq.length}`, items: this.ui.items.map(i => ({ ...i, off: false })) }); }
      }
      return;
    }
    if (this.mode !== 'guess') return;
    let d = /^[0-9]$/.test(I.cmd) ? +I.cmd : /^[0-9]$/.test(I.key) ? +I.key : -1;
    if (d < 0 && I.click) { const k = this.keys.find(k => Math.abs(k.x - I.gx) < .75 && Math.abs(k.z - I.gz) < 2); if (k) d = k.i; }
    if (d < 0) return;
    this.light(d);
    if (d === this.seq[this.idx]) {
      this.band(d, this.idx, -1.5); this.idx++;
      if (this.idx === this.seq.length) {
        this.best = this.seq.length; this.award(this.best * 20); this.progress = this.best / this.goal; this.mode = 'wait';
        if (this.best >= this.goal && !this.passed) { this.passed = true; }
        if (this.best >= this.goal + (this.quick ? 0 : 3) || (this.o.bot && this.passed)) return this.end();
        if (this.best === this.goal) this.fx('bank', 0, 0, 0);
        this.say(this.best === this.goal ? 'Seal earned! Keep going for more stars.' : 'Correct', 1.2); this.sfx('confirm'); this.after(1, () => this.round());
      }
    } else {
      this.sfx('no'); this.mode = 'wait'; this.lives--;
      if (this.passed) return this.end();
      if (this.lives <= 0) return this.lose(`The next digit was ${this.seq[this.idx]} (${RESISTOR[this.seq[this.idx]][0]}). You reached ${this.best}.`);
      this.say(`It was ${this.seq[this.idx]}. Watch again.`, 1.5); this.seq.pop(); this.after(1.4, () => this.round());
    }
  }
  end() { this.win(`You remembered ${this.best} ${this.best === 1 ? 'digit' : 'digits'}.`, this.best >= this.goal + 3 ? 3 : this.best >= this.goal + 1 ? 2 : 1); }
  hud() { return [['Length', this.seq.length], ['Goal', this.goal], ['Best', this.best]]; }
  bot() { this.o.bot = true; return this.mode === 'guess' && (this.bt = (this.bt || 0) + 1) % 12 === 0 ? inp({ cmd: String(this.seq[this.idx]) }) : inp(); }
}

// ------------------------------------------------------------------ CircleTrace
export class CircleTrace extends Sim {
  constructor(o) {
    super(o); const K = this.K = G.circletrace; this.song = 'circletrace'; this.R = K.radiusM;
    this.world = { env: 'indoor', shadow: 10, ground: { flat: 'planks', size: 100 }, lamps: [{ x: 3, y: 6, z: 2, I: 60, d: 25 }], minLamps: 1 };
    this.box(0, .05, 0, 13, .1, 11, '#e8dcc0', { rough: .9, noShadow: true });
    this.prop('ring', 0, 0, { y: .12, s: this.R, sy: .3, tint: '#403830', glow: .1 });
    this.pen = this.add({ m: 'gloworb', y: .3, s: .3, tint: '#ff3020', halo: { c: '#ff4020', s: 1 } });
    this.trail = []; this.tries = 0; this.cam = topCam(14, 12, 1.35); this.ctl = { stick: true, a: 'Draw', pointer: true, drag: true }; this.cur = { x: this.R, z: 0 };
    this.say('Giotto drew a freehand circle to get a job.', 3.5); this.hint = 'Hold and trace the whole circle in one stroke. Score is time × error; lower is better.';
  }
  step(dt, I) {
    const c = cursor(this, I, dt, 6.5, 5.5, 6), down = I.down || I.a; this.pen.x = c.x; this.pen.z = c.z;
    if (down && !this.on) { this.on = true; this.trail = [{ x: c.x, z: c.z }]; this.err = 0; this.lenT = 1e-3; this.el = 0; this.cover = new Set(); }
    if (this.on) {
      const l = this.trail[this.trail.length - 1], d = dist(l, c); this.el += dt;
      if (d > .05) { const n = Math.ceil(d / .1); for (let i = 1; i <= n; i++) { const x = lerp(l.x, c.x, i / n), z = lerp(l.z, c.z, i / n); this.err += Math.abs(Math.hypot(x, z) - this.R) * d / n; this.cover.add(Math.floor((Math.atan2(z, x) + Math.PI) / TAU * 36) % 36); } this.lenT += d; this.trail.push({ x: c.x, z: c.z }); }
      // in the original's pixels (radius 100)
      this.avg = this.err / this.lenT * 25; this.val = this.avg * this.el;
      if (!down) {
        this.on = false; this.tries++;
        if (this.lenT > .95 * TAU * this.R && this.cover.size > 32) {
          if (this.avg < 12 || this.assist) { this.score = Math.max(10, Math.round(3000 / (1 + this.val / 5))); this.sfx('chime'); this.win(`Traced with ${this.avg.toFixed(2)} px error in ${this.el.toFixed(2)} s. Score ${this.val.toFixed(1)}.`, this.val < 8 ? 3 : this.val < 20 ? 2 : 1); }
          else { this.say('Too wobbly. Try again, closer to the line.'); this.sfx('no'); }
        } else { this.say('Go all the way around in one stroke.'); this.sfx('no'); }
      }
    }
    for (let i = Math.max(1, this.trail.length - 400); i < this.trail.length; i++) this.line([this.trail[i - 1].x, .2, this.trail[i - 1].z], [this.trail[i].x, .2, this.trail[i].z], '#ff3020', .06);
    this.progress = this.on ? this.cover.size / 36 : this.progress;
  }
  hud() { return [['Error', (this.avg || 0).toFixed(2)], ['Time', (this.el || 0).toFixed(2)], ['Score', (this.val || 0).toFixed(2)]]; }
  bot() { const T0 = this.quick ? .5 : 2.5, a = this.t / T0 * TAU; if (this.t > T0 * 1.02) return inp({ has: true, gx: this.cur.x, gz: this.cur.z }); const r = this.R + Math.sin(a * 3) * .08; return inp({ has: true, moved: true, down: true, gx: Math.cos(a) * r, gz: Math.sin(a) * r }); }
}
