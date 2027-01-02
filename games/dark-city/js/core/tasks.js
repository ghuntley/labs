// What the player is asked to do. Each task: start(), update(dt, input) -> done,
// skip() applies its outcome, bot(input) plays it, marks() lists what to point at.
import { F } from './feel.js';
import { clamp, lerp, damp, wrap, yawTo, dist2 } from './util.js';
import { syncThing } from './kit.js';
import { handle } from './tuner.js';

const list = c => (c == null ? [] : Array.isArray(c) ? c : [c]);

class Task {
  constructor(g, b) { this.g = g; this.b = b; this.t = 0; this.free = true; this.bonus = 0; this.sub = null; }
  get me() { return this.g.me; }
  // Runs commands inside the task, holding control while they play.
  play(cmds, free = false) {
    if (!cmds || !list(cmds).length) return;
    const r = this.g.seq(cmds);
    if (free) { if (!r(0)) this.g.side.push(r); return; }
    if (!r(0)) { this.sub = r; this.g.locked = true; }
  }
  busy(dt) {
    if (!this.sub) return false;
    if (this.sub(dt)) { this.sub = null; this.g.locked = false; if (!this.b.keepCam && !this.keep) this.g.cam.shot = null; this.g.cam.talk = null; return false; }
    return true;
  }
  end() { this.g.locked = false; this.g.sneaking = false; this.g.skipTalk = false; }
  skip() {}
  marks() { return []; }
  prompt() { return null; }
  meter() { return null; }
  bot() {}
  near(p, r) { const me = this.me; return dist2(me.p, p) <= r && Math.abs(p[1] - me.p[1]) < (this.b.dy || 2.6); }
  get reach() { return this.b.r || (this.g.kit.interior ? F.reachM : F.reachOutM); }
}

// ---- autopilot helpers
export function steer(g, inp, to, st, run = true) {
  const me = g.me;
  st.rt = (st.rt || 0) - 1 / 60;
  if (!st.path || st.rt <= 0 || dist2(st.to, to) > 1.5) { st.path = g.world.path(me.p, to); st.i = 0; st.rt = 1.5; st.to = to.slice(); }
  while (st.i < st.path.length - 1 && dist2(me.p, st.path[st.i]) < 0.4) st.i++;
  const w = st.path[st.i] || to;
  aimBot(g, inp, w);
  inp.my = 1; inp.run = run;
  // unstick
  st.chk = (st.chk || 0) + 1 / 60;
  if (st.chk > 1) { if (st.last && dist2(st.last, me.p) < 0.3) { st.stuck = (st.stuck || 0) + 1; inp.jumpP = inp.jump = true; st.rt = 0; if (st.stuck > 3) { me.place(w); g.settle(me); st.stuck = 0; g.stats.warps = (g.stats.warps || 0) + 1; (g.warps ||= []).push(`${g.chapter.id}/${g.scene.id}#${g.bi}`); } } else st.stuck = 0; st.last = me.p.slice(); st.chk = 0; }
  if (g.canJump) { const f = g.world.floor(me.p[0] + Math.sin(g.cam.yaw) * 0.8, me.p[2] + Math.cos(g.cam.yaw) * 0.8, me.p[1], 1.5); if (f < me.p[1] - 1 || f > me.p[1] + 0.5) { inp.jumpP = me.ground; inp.jump = true; } if (!me.ground) inp.jump = true; }
}
export function aimBot(g, inp, p) { const d = wrap(yawTo(g.me.p, p) - g.cam.yaw); inp.lx = -clamp(d, -0.3, 0.3); }
const press = (inp, k = 'use') => { inp[k] = true; inp[k + 'P'] = true; };

// ---------------------------------------------------------------- story
class Cut extends Task {
  start() { this.free = !!this.b.free; this.r = this.g.seq(this.b.cmds); this.done = this.r(0); }
  update(dt, inp) {
    if (this.done) return true;
    if (inp.skip) { this.g.skipTalk = true; }
    const d = this.r(dt);
    if (inp.skip && !d) { // hurry through the rest
      this.g.fast = true; let n = 0; try { while (!this.r(1e3) && n++ < 500); } finally { this.g.fast = false; }
      this.g.stopVoice(); this.g.side = []; this.g.tweens.forEach(t => t(1e9)); this.g.tweens = [];
      for (const a of this.g.actors.values()) if (a.route) { const e = a.route.pts[a.route.pts.length - 1]; const r = a.route; a.place(e, r.yaw); if (r.pose !== undefined) a.pose = r.pose; this.g.settle(a); }
      if (this.g.city) for (const b of this.g.city.list) if (b.anim) { Object.assign(b, b.anim.goal); const f = b.anim.done; b.anim = null; f?.(b); }
      this.g.vision = null; this.g.beamFx = null; this.g.emit('resync'); return this.finishCut();
    }
    return d && this.finishCut();
  }
  finishCut() { this.g.skipTalk = false; return true; }
  end() { this.g.skipTalk = false; this.g.cam.talk = null; if (!this.b.keepCam) { if (this.g.cam.shot && this.me) { this.g.cam.yaw = this.me.yaw; } this.g.cam.shot = null; } if (this.g.line && !this.g.line.over) this.g.stopVoice(); }
  bot(inp) { if (this.g.botSkip) inp.skip = true; else inp.next = true; }
}
class Do extends Task {
  start() { this.g.runSide(this.b.cmds); }
  update() { return true; }
}
class Choose extends Task {
  start() { this.free = false; this.opts = this.b.opts.filter(o => !o.when || this.g.test(o.when)); this.g.choice = { q: this.b.q || '', opts: this.opts.map(o => o.text) }; this.picked = -1; if (this.b.cam) this.g.exec({ cam: this.b.cam }); }
  take(i) { const o = this.opts[i]; if (o.flag) this.g.flags[o.flag] = true; if (this.b.flag) this.g.flags[this.b.flag] = o.v ?? i; return o; }
  update(dt, inp) {
    this.t += dt;
    if (this.picked < 0) {
      if (inp.pick >= 0 && inp.pick < this.opts.length && this.t > 0.25) {
        this.picked = inp.pick; inp.pick = -1; this.g.choice = null; this.g.sfx('uiOk');
        const o = this.take(this.picked); this.r = this.g.seq(o.cmds); this.fin = this.r(0);
      }
      return false;
    }
    if (inp.skip) this.g.skipTalk = true;
    return this.fin || this.r(dt);
  }
  end() { super.end(); this.g.choice = null; this.g.skipTalk = false; this.g.cam.talk = null; this.g.cam.shot = null; }
  skip() { this.opts = this.b.opts.filter(o => !o.when || this.g.test(o.when)); let i = 0; if (this.b.flag && this.g.flags[this.b.flag] !== undefined) i = Math.max(0, this.opts.findIndex((o, n) => (o.v ?? n) === this.g.flags[this.b.flag])); else { const j = this.opts.findIndex(o => o.flag && this.g.flags[o.flag]); if (j >= 0) i = j; } this.g.runNow(this.take(i).cmds); }
  bot(inp) { if (this.picked < 0) inp.pick = (this.g.botPick || 0) % this.opts.length; else inp.next = true; }
}

// ---------------------------------------------------------------- going and finding
class Go extends Task {
  start() { this.run = this.b.run; this.pace = this.b.pace; this.st = {}; this.left = this.b.limit ? this.b.limit * (1 + this.g.ease) : 0; this.route = list(this.b.via).concat([this.b.at]); this.i = 0; if (this.b.handles) this.handles = this.b.handles.map(h => handle(this.g, h)); }
  get target() { return this.route[this.i]; }
  update(dt, inp) {
    if (this.busy(dt)) return false;
    this.t += dt;
    const p = this.g.pos(this.target), r = this.b.r || (this.g.kit.interior ? 1.3 : 2.5);
    if (this.b.limit) { this.left -= dt; if (this.left <= 0) { this.g.fail(this.b.lost || 'Too late.'); return false; } }
    // fell somewhere this route can't be finished from
    if (this.b.floor !== undefined && this.me.ground && this.me.p[1] < this.b.floor) { const m = this.g.where(this.b.back); this.me.place(m.p, m.yaw); this.g.settle(this.me); this.g.emit('blink'); this.i = 0; }
    if (this.b.on && this.me.under === this.g.city.get(this.b.on) && this.me.ground) return true;
    if (!this.b.on && this.near(p, r) && (!this.b.use || inp.useP)) {
      this.play(this.b.each?.[this.i], true);
      if (this.i < this.route.length - 1) { this.i++; this.g.sfx('uiMove'); return false; }
      return true;
    }
    return false;
  }
  prompt() { return this.b.use && this.near(this.g.pos(this.target), this.b.r || this.reach) ? { key: 'use', text: this.b.use } : null; }
  marks() { return [{ p: this.g.aim(this.target), kind: 'go' }]; }
  meter() { return this.b.limit ? { label: 'Time', v: this.left / (this.b.limit * (1 + this.g.ease)), text: `${Math.ceil(this.left)}s` } : null; }
  skip() { const r = this.b.on ? this.g.pos(this.b.on) : this.g.pos(this.b.at); if (this.me && !this.me.ride) { const m = this.g.where(this.b.at || this.b.on); this.me.place(r, m.raw ? this.me.yaw : m.yaw); this.g.settle(this.me); } for (const e of Object.values(this.b.each || {})) this.g.runNow(e); }
  bot(inp) { const p = this.g.pos(this.target); if (this.b.use && this.near(p, (this.b.r || this.reach) * 0.8)) press(inp); else steer(this.g, inp, p, this.st); }
}

// Labels that promise a hand on the thing, and acts that put one there.
const HANDLES = /^(open|take|pick|get|grab|try|knock|answer|search|unlock|lock|rattle|pull|push|press|turn|lift|feel|touch|ring|switch|shake|wake|tear|pry|collect|fetch|use)\b/i;
const HANDS = /^(reach|pickUp|knock|openDoor|push|pull|tear|pry|shove|give|inject)$/;
// What an item's own commands do with the player before anyone speaks.
function staging(cmds, me, o = { moves: false, acts: null, poses: false }) {
  for (const c of list(cmds)) {
    if (c == null || typeof c === 'number') continue;
    if (typeof c === 'function') { o.moves = true; return o; }
    if (typeof c === 'string' || c.say) return o;
    if (Array.isArray(c)) { staging(c, me, o); continue; }
    const mine = v => Array.isArray(v) && (v[0] === 'me' || v[0] === me.id);
    if (mine(c.place) || mine(c.move) || mine(c.ride) || mine(c.glide)) { o.moves = true; return o; }
    if (mine(c.act) && !o.acts) o.acts = c.act[1];
    if (mine(c.pose) || mine(c.upper)) o.poses = true;
    for (const k of ['all', 'seq', 'side', 'then']) if (c[k] && typeof c[k] === 'object') staging(c[k], me, o);
  }
  return o;
}

// items: [{ at, label, cmds, opt, need, take, auto, focus, act, approach }]
class Find extends Task {
  init() { this.items = this.b.items.map((it, i) => ({ ...it, i, done: false })); this.need = this.b.need || this.items.filter(i => !i.opt).length; }
  start() { this.init(); this.st = {}; this.cur = null; }
  open(it) { return !it.done && (!it.after || [].concat(it.after).every(a => this.items.find(x => x.at === a || x.id === a)?.done)) && (!this.b.ordered || this.items.findIndex(x => !x.done && !x.opt) >= it.i || it.opt) && (!it.when || this.g.test(it.when)); }
  get count() { return this.items.filter(i => i.done && !i.opt).length; }
  spot(it) { return it.stand ? this.g.pos(it.stand) : this.g.pos(it.at); }
  update(dt, inp) {
    if (this.busy(dt)) return false;
    this.t += dt;
    if (this.count >= this.need) return true;
    this.cur = null; let bd = 1e9;
    for (const it of this.items) {
      if (!this.open(it)) continue;
      const p = this.spot(it), d = dist2(p, this.me.p), r = it.r || this.reach;
      it.seen = !it.hidden || it.seen || (this.g.tuner.focus > 0.3 && d < 12);
      if (d < r && Math.abs(p[1] - this.me.p[1]) < 3 && it.seen) {
        const s = d + Math.abs(wrap(yawTo(this.me.p, p) - this.g.cam.yaw)) * 0.5;
        if (s < bd) { bd = s; this.cur = it; }
      }
    }
    if (this.cur && (inp.useP || this.cur.auto || (this.cur.focus && this.g.tuner.focus > 0.8))) this.take(this.cur);
    return false;
  }
  // Where to stand so that a hand reaches the item, or null to stay.
  approach(it, p) {
    const g = this.g, me = this.me, W = g.world;
    if (it.approach === false || it.auto || it.free || me.ride || me.fixed || me.fly || me.pose || !me.ground) return null;
    const to = it.stand ? g.pos(it.stand) : p, d = dist2(me.p, to), stop = it.stand ? 0 : F.handNearM;
    if (d - stop < 0.3 || d > F.approachMaxM + stop) return null;
    const ux = (to[0] - me.p[0]) / d, uz = (to[2] - me.p[2]) / d; let y = me.p[1], s = 0;
    for (let n = 0.1; n <= d - stop + 1e-6; n += 0.1) {
      const x = me.p[0] + ux * n, z = me.p[2] + uz * n, f = W.floor(x, z, y, 0.3);
      if (Math.abs(f - y) > 0.3 || W.blocked(x, f, z, 0.26)) break;
      y = f; s = n;
    }
    return s >= 0.3 ? [me.p[0] + ux * s, y, me.p[2] + uz * s] : null;
  }
  take(it) {
    const g = this.g, me = this.me; it.done = true; this.cur = null;
    const p = g.pos(it.at); if (dist2(p, me.p) > 0.3) me.faceTo = yawTo(me.p, p);
    const a = g.actors.get(it.at); if (a && !a.pose && !a.asleep && !it.still) a.faceTo = yawTo(a.p, me.p);
    g.sfx(it.sfx || (it.take ? 'found' : 'uiOk'), p, 0.7);
    const S = staging(it.cmds, me), handles = !!it.take || HANDLES.test(it.label || '');
    const act = () => {
      let name = it.act;
      // unasked, a hand goes out only to what is handled and within reach; looking needs no gesture
      if (name === undefined) name = a || S.moves || S.acts || S.poses || !handles || (!it.take && dist2(p, me.p) > F.handReachM) ? null : it.take ? 'pickUp' : 'reach';
      if (name && !a) g.emit('act', { a: me, name, at: g.things[it.at] || Array.isArray(it.at) ? g.aim(it.at) : undefined, thing: g.things[it.at] ? it.at : undefined });
      if (it.take && g.things[it.at]) { g.things[it.at].show = false; syncThing(g.things[it.at]); }
    };
    if (it.opt) this.bonus += F.scorePerfect;
    const wants = it.approach || (!S.moves && !S.poses && (HANDS.test(S.acts || it.act || '') || (it.act === undefined && !S.acts && !a && handles)));
    // no walk up when the next beat at once sets the player elsewhere
    const next = g.scene.beats[g.bi + 1], cutAway = !it.opt && this.count >= this.need && next && staging(next.pre || (next.k === 'cut' || next.k === 'do' ? next.cmds : null), me).moves;
    const to = wants && !cutAway && !g.fast ? this.approach(it, p) : null;
    if (!to) { act(); this.play(it.cmds, it.free); return; }
    const step = () => {
      const done = g.moveTo(me, to, { direct: true, speed: F.approachMps, yaw: yawTo(to, p) }); let t = 0;
      return dt => { if (done() || (t += dt) > F.approachMaxSec) { me.route = null; me.speed = 0; me.faceTo = yawTo(me.p, p); return true; } return false; };
    };
    this.stepping = true;
    this.play([step, () => { this.stepping = false; act(); }, ...list(it.cmds)]);
  }
  end() { if (this.stepping && this.me) { this.me.route = null; this.me.speed = 0; } super.end(); }
  prompt() { return this.cur && !this.sub && !this.cur.auto ? { key: this.cur.focus ? 'tune' : 'use', text: this.cur.label || 'Look' } : null; }
  marks() { return this.sub ? [] : this.items.filter(i => this.open(i) && (!i.hidden || i.seen)).map(i => ({ p: this.g.aim(i.at), kind: i.opt ? 'opt' : 'find', label: i.label })); }
  meter() { return this.need > 1 ? { label: this.b.unit || 'Found', v: this.count / this.need, text: `${this.count} / ${this.need}` } : null; }
  skip() { this.init(); let n = 0; for (const it of this.items) { if (it.opt || n >= this.need) continue; n++; it.done = true; if (it.take && this.g.things[it.at]) { this.g.things[it.at].show = false; syncThing(this.g.things[it.at]); } this.g.runNow(it.cmds); const p = this.spot(it); if (this.me && !this.g.actors.get(it.at)) { this.last = p; } } }
  bot(inp) {
    if (this.sub) { inp.next = true; if (this.g.botSkip) { this.g.skipTalk = true; } return; }
    this.g.skipTalk = false;
    const all = this.g.botThorough, want = i => this.open(i) && (!i.opt || all);
    const c = this.items.filter(want).sort((a, b) => (all ? !!b.opt - !!a.opt : 0) || dist2(this.spot(a), this.me.p) - dist2(this.spot(b), this.me.p))[0];
    if (this.cur && (!this.cur.opt || all) && !(all && c?.opt && !this.cur.opt)) { if (this.cur.focus) inp.tune = true; else press(inp); return; }
    if (!c) return;
    const p = this.spot(c);
    if (c.hidden && !c.seen && dist2(p, this.me.p) < 8) { inp.tune = true; return; }
    steer(this.g, inp, p, this.st);
  }
}

// ---------------------------------------------------------------- tuning by holding
// Hold Tune on a target to fill it. kind: charge (default), resist (fills while
// pressure pushes back), mash, pull.
class Tune extends Task {
  start() {
    const b = this.b; this.v = b.from || 0; this.st = {}; this.time = (b.time || F.chargeSec) * (1 - this.g.ease * 0.5);
    this.self = !b.at;
    this.moves = !!b.stay; this.keepPose = !!b.stay;
    if (b.cam) this.g.exec({ cam: b.cam });
    this.th = b.drive ? this.g.thing(b.drive) : (b.at && this.g.things[b.at] && b.link !== false && this.g.things[b.at].link ? this.g.things[b.at] : null);
    this.v0 = this.th ? this.th.v : 0;
    this.left = b.limit ? b.limit * (1 + this.g.ease) : 0; this.started = false;
  }
  get range() { return this.b.r || (this.g.city?.get(this.b.at) && !this.g.things[this.b.at] ? F.tuneRangeOutM : this.g.kit.interior ? 5 : F.tuneRangeM); }
  inRange() { return this.self || this.b.stay || dist2(this.g.pos(this.b.at), this.me.p) <= this.range; }
  tune(dt, inp, down) {
    const b = this.b, g = this.g, T = g.tuner;
    if (this.sub || this.complete) return true;
    if (!this.inRange()) { T.busy = false; return false; }
    const at = this.self ? null : g.aim(b.at);
    const rate = (1 + T.extra * 0.5) / this.time;
    let on = down;
    if (b.kind === 'mash' && !g.o.assist && !g.o.toggle) {
      // Blows land while the button is held, or with each press for those who prefer to tap. Nothing is lost between unhurried presses.
      const gain = b.gain || 1; this.since = (this.since ?? 9) + dt;
      if (inp.tuneP || inp.useP || (down && this.since >= F.mashHoldGapSec)) { this.v += F.mashPerPress * (1 + g.ease) * gain; this.kick = 1; this.since = 0; g.shake(0.08); }
      on = down || (this.kick || 0) > 0.05; this.kick = damp(this.kick || 0, 0, 5, dt);
      if (this.since > F.mashGraceSec) this.v -= F.mashDecayPerSec * gain * dt * (1 - g.ease);
    }
    else if (b.kind === 'pulse' && !g.o.assist) {
      // pressure comes in waves; hold through the calm, release in the surge
      this.ph = (this.t % (b.period || 2.6)) / (b.period || 2.6); this.surge = this.ph > 0.68;
      if (down && !this.surge) this.v += rate * dt; else if (down && this.surge) { this.v -= rate * 1.2 * dt; g.shake(0.02); } else this.v -= 0.04 * dt;
    } else if (down) this.v += rate * dt * (b.kind === 'resist' ? 0.8 + 0.5 * Math.sin(this.t * 2.3) : 1);
    else this.v -= (b.decay ?? (b.kind === 'resist' ? 0.25 : F.chargeDecayPerSec * 0.5)) * dt;
    this.v = clamp(this.v, 0, 1);
    if (on && !this.started) { this.started = true; g.sfx(b.sound || (g.gift === 'tune' ? 'tuneStart' : 'click'), at); if (b.begin) this.play(b.begin, true); }
    T.busy = on && !b.walk; T.charge = this.v;
    if (on) { T.exert(dt, at, 0.4 + 0.6 * this.v, b.pose || (b.kind === 'resist' ? 'tuneStrain' : 'tune')); if (b.stay && this.me && b.pose) { this.me.pose = b.pose; this.me.overlay = null; } if (g.gift === 'tune') g.cam.shake = Math.max(g.cam.shake, 0.1 * this.v); }
    this.apply(this.v);
    if (b.steps) { const n = Math.floor(this.v * (b.steps.length + 1)); while ((this.n || 0) < n) { this.play(b.steps[this.n || 0], true); this.n = (this.n || 0) + 1; } }
    if (this.v >= 1) this.complete = true;
    return true;
  }
  apply(v) {
    const b = this.b;
    if (this.th) { this.th.v = lerp(this.v0, b.to ?? 1, v); syncThing(this.th); }
    if (b.city) for (const [id, to] of Object.entries(b.city)) { const B = this.g.city.get(id); this.c0 ||= {}; this.c0[id] ||= B.snapshot(); for (const k in to) { if (k === 'style2') B.style2 = to[k]; else B[k] = lerp(this.c0[id][k], to[k], v); } B.held = this.g.tuner.busy ? 1 : 0; }
    if (b.vista) { this.w0 ||= { ...this.g.vista }; for (const k in b.vista) this.g.vista[k] = lerp(this.w0[k] ?? 0, b.vista[k], v); }
    b.each?.(this.g, v);
  }
  update(dt, inp) {
    if (this.busy(dt)) return false;
    this.t += dt;
    if (!this.me) this.tune(dt, inp, inp.tune || inp.use);
    if (this.complete) {
      const g = this.g, at = this.self ? this.me?.head() : g.aim(this.b.at);
      g.tuner.release(); g.stats.tuned++;
      if (g.gift === 'tune') { g.sfx(this.b.done || 'tuneRelease', at); if (at) g.emit('fx', { name: this.b.burst || 'pulse', pos: at, scale: this.b.scale || 1 }); g.shake(0.25); if (this.me && !this.b.stay) g.emit('act', { a: this.me, name: this.b.act || 'tuneBurst' }); }
      else g.sfx(this.b.done || 'found', at);
      if (this.b.city) for (const id in this.b.city) g.city.get(id).held = 0;
      return true;
    }
    if (this.b.limit) { this.left -= dt; if (this.left <= 0) this.g.fail(this.b.lost || 'Your hold slipped.'); }
    return false;
  }
  end() { super.end(); if (this.b.cam) this.g.cam.shot = null; if (this.b.stay && this.me && this.b.pose && !this.b.keepPose) this.me.pose = null; }
  prompt() { return !this.complete && this.inRange() ? { key: 'tune', text: this.b.label || (this.g.gift === 'tune' ? 'Tune' : 'Focus'), hold: true } : null; }
  marks() { return this.self || this.complete ? [] : [{ p: this.g.aim(this.b.at), kind: 'tune' }]; }
  meter() { return { label: this.surge ? 'Let go!' : this.b.unit || (this.g.gift === 'tune' ? 'Will' : 'Focus'), v: this.v, warn: this.surge, text: this.b.limit ? `${Math.ceil(this.left)}s` : '' }; }
  skip() { const b = this.b; this.th = b.drive ? this.g.thing(b.drive) : (b.at && this.g.things[b.at]?.link ? this.g.things[b.at] : null); this.v0 = this.th ? this.th.v : 0; if (b.begin) this.g.runNow(b.begin); this.apply(1); for (const s of b.steps || []) this.g.runNow(s); }
  bot(inp) { if (!this.inRange() || (!this.self && !this.b.stay && dist2(this.g.pos(this.b.at), this.me.p) > this.range * 0.8 && !this.started)) return steer(this.g, inp, this.g.pos(this.b.stand || this.b.at), this.st); if (this.b.kind === 'mash') { if (this.t >= (this.k || 0)) { this.k = this.t + 0.15; press(inp, 'tune'); } return; } inp.tune = !this.surge; inp.tuneP = true; }
}

// A point on the face of a building turned toward the player, and its outward normal.
function face(g, b, y) {
  const me = g.me?.p || [b.x, 0, b.z + 50]; let [lx, lz] = b.local(me[0], me[2]);
  const hw = b.w / 2, hd = b.d / 2; let n;
  if (Math.abs(lx) / hw > Math.abs(lz) / hd) { n = [Math.sign(lx) || 1, 0]; lx = n[0] * (hw + 0.3); lz = clamp(lz, -hd * 0.7, hd * 0.7); }
  else { n = [0, Math.sign(lz) || 1]; lz = n[1] * (hd + 0.3); lx = clamp(lx, -hw * 0.7, hw * 0.7); }
  const [x, z] = b.world(lx, lz), [nx, nz] = b.world(n[0], n[1]);
  return { pos: [x, clamp(y ?? me[1] + 1, b.y + 0.5, Math.max(b.y + 0.5, b.top - 0.5)), z], normal: [nx - b.x, 0, nz - b.z] };
}
function shed(g, h, name, k = 1) {
  if (!h.b) return;
  const b = h.b, f = face(g, b, name === 'crumble' || name === 'grit' ? b.top - 1 : undefined), s = clamp(h.size / 4, 1, 4) * k;
  g.emit('fx', { name, pos: f.pos, scale: s, o: { normal: f.normal } });
}

// Reshape buildings or objects until each sits at its goal.
// targets: [{ b | th, key, to, tol, guided, ride, secs, snag, drag }]
// A lone building has weight: it takes its time, catches partway, and yields at once to a heave.
class Shape extends Task {
  start() {
    this.handles = this.b.targets.map(s => handle(this.g, s)); const many = this.handles.length > 1;
    for (const h of this.handles) {
      h.from = h.get(); h.span = Math.abs(h.spec.to - h.from); h.snag = 0; h.boost = 0; h.shedT = 0;
      if (h.b) {
        h.b.keep = true; h.b.tunable = true;
        if (h.span > h.tol) {
          const secs = h.spec.secs || clamp((many ? F.shapeManySec : F.shapeMinSec) + (h.span / h.rate - 1.5) * 0.6, many ? F.shapeManySec : F.shapeMinSec, F.shapeMaxSec);
          h.rate = h.span / secs;
          h.snags = h.spec.snag ?? (!many && !h.spec.guided && !this.g.o.assist);
        }
      }
    }
    this.st = {}; this.moves = !!this.b.stay; if (this.b.cam) this.g.exec({ cam: this.b.cam });
  }
  get heaving() { return this.g.tuner.held?.snag > 0; }
  loosen(h, clean) {
    const g = this.g, at = h.aim(); h.snag = 0;
    g.sfx('brickHit', at); g.sfx(clean ? 'tunePush' : 'grind', at); g.shake(clean ? 0.4 : 0.25); shed(g, h, 'impact', 1); shed(g, h, 'crumble', 0.8);
    if (clean) { h.boost = F.heaveBoostSec; this.bonus += F.scorePerfect; g.hitStop(); g.emit('act', { a: this.me, name: 'tuneBurst' }); g.emit('fx', { name: 'shockwave', pos: at, scale: 3 }); g.note('Torn free', 1.2); }
  }
  update(dt, inp) {
    if (this.busy(dt)) return false;
    this.t += dt; const T = this.g.tuner, g = this.g;
    for (const h of this.handles) {
      if (h.done) continue;
      if (h.b && T.target !== h && T.held !== h) h.b.glow = 0.45;
      const held = T.held === h, way = Math.sign(h.spec.to - h.from);
      if (h.b && h.span > 0) {
        h.boost = Math.max(0, h.boost - dt);
        if (held) {
          const on = T.dir * way > 0.1;
          if (h.snags && (h.get() - h.from) * way > h.span * F.snagAt) { h.snags = false; h.snag = 1; g.sfx('groan', h.aim()); g.sfx('thud', h.aim()); g.shake(0.3); shed(g, h, 'grit'); }
          if (h.snag > 0) {
            g.cam.shake = Math.max(g.cam.shake, 0.22);
            if (inp?.useP) this.loosen(h, true);
            else if (on) { h.snag -= dt * (1 + g.ease + T.extra) / F.snagSec; if (h.snag <= 0) this.loosen(h, false); }
          }
          if ((h.shedT -= dt) <= 0 && Math.abs(T.vel) > h.rate * 0.4) { h.shedT = 0.9; shed(g, h, (h.shedN = (h.shedN || 0) + 1) % 2 ? 'riseDust' : 'grit', 0.7); }
        } else if (h.spec.drag && !g.o.assist && !h.ok) {
          const back = (h.get() - h.from) * way; if (back > 0) h.put(h.get() - way * Math.min(back, h.span * F.dragPerSec * h.spec.drag * dt));
        }
      }
      const err = Math.abs(h.get() - h.spec.to);
      h.ok = err <= h.tol;
      h.okT = h.ok ? (h.okT || 0) + dt : 0;
      if (h.ok && (h.okT > 0.35 || T.held !== h)) {
        h.done = true; if (T.held === h) T.drop();
        const v0 = h.get(); this.g.tweens.push(this.g.tween(0.4, u => h.put(lerp(v0, h.spec.to, u))));
        if (h.b) { h.b.glow = 0; h.snag = 0; g.sfx('settle', h.aim()); g.sfx('thud', h.aim(), 0.8); g.shake(0.3); shed(g, h, 'riseDust'); }
        this.g.stats.tuned++; this.g.sfx('tuneLift', h.aim()); this.g.sfx('found', null, 0.6); this.g.emit('fx', { name: 'pulse', pos: h.aim(), scale: h.b ? 5 : 1 });
        this.play(h.spec.then, true);
      }
    }
    return this.handles.every(h => h.done);
  }
  end() { super.end(); for (const h of this.handles || []) if (h.b) { h.b.glow = 0; h.b.held = 0; } if (this.b.cam) this.g.cam.shot = null; }
  prompt() {
    const T = this.g.tuner;
    if (T.held?.snag > 0) return { key: 'tune', hold: true, text: 'It has caught. Keep pushing', alt: 'Heave' };
    if (T.held) { const h = T.held, up = h.spec.to > h.get(); return { key: 'tune', hold: true, text: h.spec.guided || this.g.o.assist ? 'Keep holding' : h.spec.words ? h.spec.words[up ? 0 : 1] : up ? 'Push forward to raise' : 'Pull back to lower', dir: up ? 1 : -1 }; }
    return T.target ? { key: 'tune', hold: true, text: T.target.spec.label || this.b.label || 'Take hold' } : null;
  }
  marks() { return this.handles.filter(h => !h.done).map(h => ({ p: h.b ? [h.b.x, h.b.top + 1, h.b.z] : h.aim(), kind: 'tune', h })); }
  meter() { const h = this.g.tuner.held || this.handles.find(x => !x.done); if (!h) return null; const span = Math.abs(h.spec.to - h.from) || 1; return { warn: h.snag > 0, label: h.snag > 0 ? 'Caught fast' : this.handles.length > 1 ? `Shaped ${this.handles.filter(x => x.done).length} / ${this.handles.length}` : 'Shape', v: clamp(1 - Math.abs(h.get() - h.spec.to) / span, 0, 1) }; }
  skip() { for (const s of this.b.targets) { const h = handle(this.g, s); h.put(s.to); if (s.ride && h.b && this.me) { if (!h.b.contains(this.me.p[0], this.me.p[2])) this.me.place([h.b.x, h.b.top, h.b.z]); this.me.p[1] = h.b.top; this.g.settle(this.me); } if (s.also) for (const [k, f] of Object.entries(s.also)) h.b[k] = f(s.to, h.b); this.g.runNow(s.then); } }
  bot(inp) {
    const h = this.handles.find(x => !x.done); if (!h) return;
    const T = this.g.tuner;
    if (T.held) { inp.tune = true; if (T.held.snag > 0 && T.held.snag < 0.6) inp.useP = true; inp.my = Math.sign(T.held.spec.to - T.held.get()) * (T.held.spec.flip ? -1 : 1); return; }
    const p = h.aim(), R = h.spec.range || (h.b ? F.tuneRangeOutM : F.tuneRangeM);
    if (!this.moves && dist2(p, this.me.p) - h.size * 0.7 > R * 0.8) return steer(this.g, inp, h.spec.stand ? this.g.pos(h.spec.stand) : p, this.st);
    aimBot(this.g, inp, p);
    if (T.target) press(inp, 'tune'); else if (!this.moves) { this.w = (this.w || 0) + 1; if (this.w > 60) { h.spec = { ...h.spec, any: true, range: 1e4, ride: true }; } } else h.spec = { ...h.spec, any: true, range: 1e4, ride: true };
  }
}

// The machines drive parts of the city toward a new shape. Hold each one back
// until its drive is spent. fronts: [{ b | th, key, to, time, delay }]
class Oppose extends Task {
  start() {
    this.fronts = this.b.fronts.map((s, i) => { const h = handle(this.g, { range: 200, cone: 0.5, ...s }); h.from = h.get(); h.u = 0; h.life = 1; h.age = 0; h.surge = 0; h.surges = s.surge ?? (this.b.surge ?? !this.g.o.assist); h.delay = s.delay ?? i * (this.b.gap ?? 5); h.off = true; if (h.b) h.b.keep = true; return h; });
    this.handles = this.fronts; this.lost = 0; this.saved = 0; this.allow = this.b.allow ?? 1; this.st = {}; this.moves = !!this.b.stay;
    this.g.intensity = 0.8;
  }
  tune(dt, inp, down) {
    const T = this.g.tuner, h = T.held || T.target;
    if (down && h && !h.done && T.will > 1) {
      if (T.held !== h) T.grab(h);
      T.spend(F.opposeWillPerSec * dt);
      const k = (1 + this.g.ease) * (1 + T.extra * 0.5), g = this.g;
      const hold = (h.spec.hold || this.b.hold || 2.6) * F.opposeHoldMul;
      if (h.surges && h.life < F.surgeAt) { h.surges = false; h.surge = F.surgeSec * (1 - g.ease * 0.5); g.sfx('tuneCharge', h.aim()); g.sfx('groan', h.aim()); g.shake(0.3); shed(g, h, 'crumble', 0.8); }
      if (h.surge > 0) {
        // the machines bear down; a counter breaks the surge, patience outlasts it
        h.surge -= dt; h.life -= dt * k * F.surgeMul / hold; h.u = Math.min(0.9, h.u + dt * 0.06);
        if (inp.useP) { h.surge = 0; h.life -= 0.2; h.u = Math.max(0, h.u - 0.1); this.bonus += F.scorePerfect; g.sfx('tunePush', h.aim()); g.sfx('impact', h.aim(), 0.7); g.hitStop(); g.shake(0.35); g.emit('act', { a: this.me, name: 'tuneBurst' }); g.emit('fx', { name: 'shockwave', pos: h.aim(), scale: h.b ? 3 : 1 }); g.note('Thrown back', 1.2); }
      } else {
        h.life -= dt * k / hold;
        h.u = Math.max(0, h.u - dt * 0.12 * k);
      }
      T.exert(dt, h.aim(), 1, 'tuneStrain'); if (T.beam) { T.beam.kind = 'clash'; T.beam.clash = h.surge > 0 ? 0.25 : 0.4 + 0.5 * (1 - h.life); }
      this.g.cam.shake = Math.max(this.g.cam.shake, h.surge > 0 ? 0.3 : 0.18);
      if (h.life <= 0) { h.done = true; this.saved++; T.drop(); T.will = Math.min(F.willMax, T.will + 30); this.g.stats.tuned++; this.g.sfx('clash', h.aim()); this.g.emit('fx', { name: 'shockwave', pos: h.aim(), scale: h.b ? 4 : 1 }); this.g.shake(0.4); this.g.hitStop(); const u0 = h.u; this.g.tweens.push(this.g.tween(1.2, u => h.put(lerp(h.from, h.spec.to, u0 * (1 - u))))); this.play(h.spec.then || (this.saved === 1 ? this.b.first : null), true); this.bonus += F.scorePerfect; }
    } else if (T.held) T.drop();
    return true;
  }
  update(dt) {
    this.t += dt;
    for (const h of this.fronts) {
      if (h.done) continue;
      if (this.t < h.delay) continue;
      if (h.off) { h.off = false; this.g.sfx('groan', h.aim()); this.play(h.spec.begin, true); if (h.spec.style2 && h.b) h.b.style2 = h.spec.style2; }
      const time = (h.spec.time || this.b.time || 16) * (1 + this.g.ease);
      if (h.age === 0) shed(this.g, h, 'riseDust');
      h.age += dt;
      if (this.g.tuner.held !== h) {
        h.u += dt / time; h.surge = Math.max(0, h.surge - dt);
        // seized buildings lurch at first, so that the threat can be seen; the whole span is unchanged
        if (h.age < F.opposeLurchSec && time > 8) h.u += dt * F.opposeLurch / F.opposeLurchSec;
        else if (time > 8) h.u -= dt / time * F.opposeLurch;
      }
      h.put(lerp(h.from, h.spec.to, clamp(h.u, 0, 1)));
      if (h.b) { h.b.glow = this.g.tuner.target === h ? 1 : 0.5; h.b.strain = Math.max(h.b.strain, 0.3); }
      if (h.u >= 1) { h.done = true; h.lostIt = true; this.lost++; if (h.b) h.b.glow = 0; this.g.sfx('crash', h.aim()); this.g.shake(0.4); this.play(h.spec.lost, true); if (this.lost > this.allow) { this.g.fail(this.b.lost || 'The machines had their way.'); return false; } }
    }
    return this.fronts.every(h => h.done);
  }
  end() { super.end(); for (const h of this.fronts || []) if (h.b) { h.b.glow = 0; h.b.held = 0; } this.g.intensity = 0.3; }
  get heaving() { return this.g.tuner.held?.surge > 0; }
  prompt() { const T = this.g.tuner; return T.held ? (T.held.surge > 0 ? { key: 'tune', hold: true, text: 'They push back. Hold on', alt: 'Counter' } : { key: 'tune', hold: true, text: 'Hold it back' }) : T.target ? { key: 'tune', hold: true, text: T.will < 5 ? 'Gather your will' : 'Resist the machines' } : null; }
  marks() { return this.fronts.filter(h => !h.done && !h.off).map(h => ({ p: h.b ? [h.b.x, h.b.top + 2, h.b.z] : h.aim(), kind: 'danger', v: h.u })); }
  meter() { const h = this.g.tuner.held; return h ? { label: h.surge > 0 ? 'They surge' : 'Their grip', v: h.life, warn: true } : { label: 'Held', v: this.saved / this.fronts.length, text: `${this.saved} / ${this.fronts.length}` }; }
  skip() { for (const s of this.b.fronts) this.g.runNow(s.then); this.g.runNow(this.b.first); }
  bot(inp) { const h = this.g.tuner.held || this.fronts.filter(f => !f.done && !f.off).sort((a, b) => b.u - a.u)[0]; if (!h) return; aimBot(this.g, inp, h.aim()); if (this.g.tuner.target === h || this.g.tuner.held) press(inp, 'tune'); if (h.surge > 0 && h.surge < F.surgeSec * 0.6) inp.useP = true; }
}

export const TASKS = { cut: Cut, do: Do, choose: Choose, go: Go, find: Find, tune: Tune, shape: Shape, oppose: Oppose };
export { Task, press, list };
