// Runs a chapter: stages scenes, steps through the script and owns the player's body.
import { T } from './tuning.js';
import { World, clamp, damp, wrap, dist2, dampAngle } from './world.js';
import { Body, Walker, Timing, Hold, Effort, Balance, Debate, Stealth, Follow, Surf, Hide, Aim, Drive, Route, easeFor } from './sim.js';
import { LAYOUT } from './layout.js';
import { spokenChoice, pageLine } from './script.js';

const ACTS = { timing: Timing, hold: Hold, effort: Effort, balance: Balance };
const SEATED = /^(sit|sitTable|sitThink|sitTalk|slump|lie|lieSide|recline|sitGround|pray|kneel|kneelUp|kneelReach|kneelHold|drive|fall)$/;
export function parseLine(l) {
  const m = /^([a-z_0-9]+)(?:!([a-z]+))?(?:\(([^)]+)\))?(?:!([a-z]+))?:\s*(.*)$/.exec(l);
  if (!m) return { who: '', text: l };
  const [, w, m1, as, m2, text] = m, mood = m1 || m2, who = w === 'n' ? '' : w;
  return { who, text, ...(mood ? { mood } : {}), ...(as ? { as } : {}) };
}
// A debate answer may open with "!mood " to direct the delivery.
export function answerLine(t) { const m = /^!([a-z]+) (.*)$/.exec(t); return m ? { who: 'me', mood: m[1], text: m[2] } : { who: 'me', text: t }; }
export function replyLines(who, t) {
  if (!t) return [];
  return t.split('\n').map(l => { l = l.trim(); const p = parseLine(l); if (p.who || /^n[!:]/.test(l)) return p; return l[0] === '!' ? parseLine(who.replace(/![a-z]+/, '') + l.replace(/^!([a-z]+) /, '!$1: ')) : parseLine(who + ': ' + l); });
}
export const lineTime = t => clamp(1.4 + t.length / 16, 2.2, 12);

export class Director {
  constructor(chapters, hooks = {}) {
    this.chapters = chapters; this.h = hooks; this.mode = 'idle'; this.score = 0; this.flags = {}; this.lore = new Set(); this.fails = 0; this.time = 0; this.assist = false;
    this.camYaw = 0; this.auto = false;
  }
  // Seconds a line lasts: its recording when there is one.
  dur(l) { return this.h.dur?.(l, this.sc) || lineTime(l.text); }
  emit(e, d) { this.h.on?.(e, d); }

  start(ci, si = 0, mark = null) { this.ci = ci; this.ch = this.chapters[ci]; this.chScore = 0; this.enter(si, mark); }

  enter(si, mark = null) {
    this.si = si; const sc = this.sc = this.ch.scenes[si];
    this.w = new World(LAYOUT[sc.set]); this.w.wading = !!sc.wade;
    this.mode = 'load'; this.step = null; this.ch_ = null; this.idx = -1; this.dlg = null; this.overQ = []; this.overCur = null; this.goal = ''; this.items = []; this.fails = 0;
    this.props = {}; this.tags = new Set(sc.show || []); this.fxOn = {}; this.sneak = false; this.cam = null; this.pending = null; this.cpStep = null; this.sceneT = 0; this.limit = 0; this.torch = !!sc.torch; this.look = sc.look; this.music = sc.music; this.fadeTo = 0; this.tail = null;
    const me = sc.me || ['theo', 'start'];
    const [model, at, anim] = typeof me === 'string' ? ['theo', me] : me;
    this.me = this.actor('me', model, at, anim); this.me.isMe = true; this.me.hidden = !!sc.noBody;
    this.cast = { me: this.me };
    for (const id in sc.cast) { const c = sc.cast[id]; const a = this.cast[id] = this.actor(id, c.model, c.at, c.anim); Object.assign(a, { hold: c.hold, follow: c.follow, hidden: !!c.hidden, name: c.name, mood: c.mood, wander: c.wander, scale: c.scale, dy: c.dy || 0, loop: c.loop, eyes: c.eyes, light: c.light, orbit: c.orbit }); }
    this.fires = {}; for (const f of sc.fires || []) this.setFire(f);
    for (const id in sc.props || {}) this.addProp(id, sc.props[id]);
    this.me.hold = sc.hold; this.gait = sc.gait || 'walk'; this.noRun = !!sc.noRun;
    this.camYaw = this.me.b.ry; this.picks = {}; this.resumed = false;
    if (mark) {
      const hooks = this.h;
      try { this.replay(mark); } catch (e) { console.warn(e); this.h = hooks; this.replaying = false; this.flags = {}; return this.enter(si); }
    }
    if (this.h.load) this.h.load(sc, () => this.begin(sc)); else this.begin(sc);
  }
  begin(sc) {
    if (sc !== this.sc) return; this.mode = 'play'; this.emit('scene', sc);
    if (!this.resumed) return this.next();
    const d = this.dlg; this.emit('step', this.step);
    if (d?.kind === 'say') this.line(); else if (d?.cur) { d.dur = this.dur(d.cur); this.emit('page', d.cur); }
  }
  // ------------------------------------------------------------ resuming
  // Where the player is inside this scene, as plain data.
  bookmark() {
    if (!this.step || (this.mode !== 'play' && this.mode !== 'fail')) return null;
    const st = this.step, c = this.ch_, b = this.me.b, r2 = v => Math.round(v * 100) / 100;
    const m = { step: this.tail ? this.idx + 1 : this.idx, k: this.tail ? '' : st.k, score: this.chScore + (this.tail ? T.scoreStep + (this.tail.bonus || 0) : 0), lore: [...this.lore].slice(-200), flags: Object.keys(this.flags).slice(0, 50), picks: { ...this.picks } };
    if (this.tail || this.mode === 'fail') return this.ahead(m);
    if (st.k === 'say' && this.dlg?.i) m.line = this.dlg.i;
    if (st.k === 'debate' && c) {
      const i = c.i + (c.phase === 'reply' ? 1 : 0);
      if (c.composure <= 0) return m;
      if (i >= c.rounds.length) return this.ahead({ ...m, step: this.idx + 1, k: '', score: m.score + T.scoreStep + c.score });
      if (i) Object.assign(m, { round: i, comp: c.composure, pts: c.score, good: c.good });
    }
    if (st.k === 'explore' || st.k === 'stealth') {
      // an item still being spoken about is heard again
      const open = this.dlg?.o?.item, done = this.items.filter(i => i.done && i !== open);
      if (done.length) m.items = done.map(i => i.i);
      if (done.length) { m.score -= done.reduce((s, i) => s + (i.opt ? T.scoreLore : 20), 0); m.lore = m.lore.filter(l => !l.startsWith(`${this.ci}.${this.si}.${this.idx}.`)); }
      if (open) { m.score -= open.opt ? T.scoreLore : 20; m.lore = m.lore.filter(l => l !== `${this.ci}.${this.si}.${this.idx}.${open.i}`); }
    }
    if ((st.k === 'explore' || st.k === 'go') && !this.me.seated) m.pos = [r2(b.x), r2(b.y), r2(b.z), r2(b.ry)];
    if (st.k === 'drive' && c && c.prog > 0.05) Object.assign(m, { s: r2(c.s), health: Math.round(c.car.health), fuel: c.fuel === null ? undefined : r2(c.fuel), heard: this.lineI - this.overQ.length - (this.overCur ? 1 : 0) });
    if (st.k === 'follow' && c && c.s > 5) m.s = r2(c.s);
    return m;
  }

  // A mark past the scene's last real step stays on that step.
  ahead(m) { if (m.step > this.idx && !this.sc.steps.slice(m.step).some(s => s.k !== 'do' && s.k !== 'over')) { m.step = this.idx; m.k = this.step.k; m.score = this.chScore; } return m; }

  // Brings every walker, turn and glide to rest at once.
  settle() {
    let n = 0;
    for (const id in this.cast) {
      const a = this.cast[id];
      if (a.walker) { const p = a.walker.pts[a.walker.pts.length - 1]; if (p) a.b.place({ x: p.x, z: p.z, y: this.w.height(p.x, p.z, a.b.y + 1), ry: a.endRy || 0 }); a.walker = null; if (a.endAnim) { a.anim = a.endAnim; a.seated = SEATED.test(a.endAnim); a.endAnim = null; } }
      if (a.faceTo !== undefined) { a.b.ry = a.faceTo; a.faceTo = undefined; }
      if (a.follow && !a.isMe && !a.hidden) { n++; const b = this.me.b, s = n % 2 ? 1 : -1, d = 1 + n * 0.6; a.b.place(this.w.free({ x: b.x - Math.sin(b.ry) * d + Math.cos(b.ry) * s, y: b.y, z: b.z - Math.cos(b.ry) * d - Math.sin(b.ry) * s, ry: b.ry })); a.seated = false; a.anim = 'idle'; }
    }
    for (const id in this.props) { const p = this.props[id], g = p.glide; if (g) Object.assign(p, { x: g.x1, y: g.y1, z: g.z1, glide: null }); }
  }

  // Plays the earlier steps of the scene through in silence, leaving the staging as it was.
  replay(m) {
    const hooks = this.h, steps = this.sc.steps; this.h = {}; this.replaying = true;
    const num = (v, lo, hi, d = lo) => Number.isFinite(v) ? clamp(v, lo, hi) : d;
    let to = Math.floor(num(m.step, 0, steps.length - 1));
    if (m.k && steps[to]?.k !== m.k) to = 0; // the script has changed since
    this.picks = m.picks && typeof m.picks === 'object' ? { ...m.picks } : {};
    for (const f of Array.isArray(m.flags) ? m.flags : []) if (typeof f === 'string') this.flags[f] = true;
    this.mode = 'play'; this.next();
    for (let n = 0; n < 2000 && this.mode === 'play' && this.step && (this.idx < to || this.step.k === 'do'); n++) {
      const st = this.step;
      if (st.k === 'do') { this.settle(); if (this.pending) { this.pending = null; this.next(); } continue; }
      if (st.k === 'choose') { if (this.dlg?.kind === 'choose') this.pick(st.opts[this.picks[this.idx]] ? this.picks[this.idx] : 0); else this.skipTalk(); continue; }
      if (this.items.length) {
        let last = null;
        for (const it of this.items) if (!it.opt && this.got < this.need) { this.use(it, true); last = it; if (!this.items.length) break; }
        if (!this.items.length || this.step !== st) { if (last) this.me.b.place(this.w.free({ ...last.p, ry: this.me.b.ry })); continue; }
      }
      if ((st.k === 'surf' || st.k === 'hide' || st.k === 'stealth') && this.target) this.me.b.place(this.w.free({ ...this.target, ry: this.me.b.ry }));
      if (st.k === 'drive') { const p = this.ch_.route.at(this.ch_.to); this.me.b.place({ ...p, y: this.w.height(p.x, p.z) }); }
      this.pass();
    }
    if (this.mode !== 'play' || !this.step) throw new Error('Nothing left to resume in this scene');
    this.replaying = false; this.settle(); this.overQ = []; this.overCur = null;
    const st = this.step, c = this.ch_, same = this.idx === to && m.k === st?.k;
    this.chScore = this.score = Math.round(num(m.score, 0, 20000));
    this.lore = new Set(Array.isArray(m.lore) ? m.lore.filter(l => typeof l === 'string') : []);
    if (same) {
      if (st.k === 'say' && this.dlg && m.line > 0) { this.dlg.i = Math.floor(num(m.line, 0, this.dlg.lines.length - 1)); this.line(); }
      if (st.k === 'debate' && m.round > 0) { c.i = Math.floor(num(m.round, 0, c.rounds.length - 1)); c.composure = num(m.comp, 1, T.composure, T.composure); c.score = num(m.pts, 0, 5000); c.good = num(m.good, 0, c.i); this.askRound(); }
      if (Array.isArray(m.items)) for (const i of m.items) { const it = this.items[i]; if (it && (it.opt || this.got < this.need - 1 || this.target)) this.use(it, true); }
      if (Array.isArray(m.pos) && m.pos.length === 4 && m.pos.every(Number.isFinite) && (st.k === 'explore' || st.k === 'go')) {
        const [x, y, z, ry] = m.pos, B = this.w.b;
        if (x > B[0] && x < B[2] && z > B[1] && z < B[3]) { this.me.b.place(this.w.free({ x, y: this.w.height(x, z, y + 0.5), z, ry })); this.settle(); }
      }
      if (st.k === 'drive' && m.s > c.from) {
        const p = c.route.at(num(m.s, c.from, c.to - 30)); c.s = num(m.s, c.from, c.to - 30); c.hint = p.i;
        Object.assign(c.car, { x: p.x, z: p.z, ry: p.ry, y: this.w.height(p.x, p.z), health: num(m.health, 30, 100, 100) });
        if (c.fuel !== null) c.fuel = num(m.fuel, 1 - c.prog, 1, 1);
        for (const h of c.hazards) if (h.s < c.s + 10) h.hit = true;
        this.lineI = Math.floor(num(m.heard, 0, (st.lines || []).length)); this.syncCar();
      }
      if (st.k === 'follow' && m.s > 0) {
        c.s = num(m.s, 0, Math.max(0, c.route.len - 3)); c.pos = c.route.at(c.s);
        const a = this.who(st.who), q = c.route.at(Math.max(0, c.s - (st.escort ? 2.5 : (c.min + c.max) / 2.4)));
        a.b.place({ ...c.pos, y: this.w.height(c.pos.x, c.pos.z) }); this.me.b.place(this.w.free({ ...q, y: this.w.height(q.x, q.z) }));
        this.overQ = this.overQ.slice(Math.floor(this.overQ.length * c.s / (c.route.len || 1)));
      }
    }
    this.checkpoint(); this.camYaw = this.me.b.ry; this.resumed = true;
    this.h = hooks; this.mode = 'load';
  }



  actor(id, model, at, anim) {
    let p = this.w.anchor(at); const seated = anim && SEATED.test(anim);
    if (model === 'duck' || model === 'goose') { const deep = this.w.depth(p.x, p.z); if (deep > 0.15) p = { ...p, y: p.y + deep - 0.12 }; } // afloat
    else if (!seated) p = this.w.free(p, 0.25);
    return { id, model, b: new Body(p), anim: anim || 'idle', seated, home: p };
  }
  addProp(id, [model, at, o = {}]) {
    const p = this.w.anchor(at); const pr = this.props[id] = { ...o, id, model, x: p.x + (o.x || 0), y: p.y + (o.y || 0), z: p.z + (o.z || 0), ry: p.ry + (o.ry || 0) };
    if (o.solid) pr.col = this.w.addBox(pr.x, pr.z, o.solid[0], o.solid[1], pr.ry, o.solid[2] || 1.5);
    this.emit('prop', pr); return pr;
  }
  setFire([id, at, s = 1]) {
    if (at === undefined) { delete this.fires[id]; this.emit('fire', [id, null]); return; }
    const p = this.w.anchor(at); this.fires[id] = { x: p.x, y: p.y, z: p.z, s }; this.emit('fire', [id, this.fires[id]]);
  }
  who(id) { if (!id) return null; if (id === 'me' || (!this.cast[id] && (id === this.me.model || id.split('_')[0] === this.me.model.split('_')[0] || (id === 'theo' && /^(theo|boy)/.test(this.me.model))))) return this.me; return this.cast[id] || null; }
  pos(at) { if (typeof at === 'string' && at[0] === '$') return this.who(at.slice(1)).b; return this.w.anchor(at); }

  // ------------------------------------------------------------ script flow
  next() {
    this.ch_ = null; this.goal = ''; this.items = []; this.limit = 0; this.focusItem = null; this.dlg = null; this.stuckT = 0; this.autoPath = null; this.tail = null;
    this.idx++;
    const st = this.sc.steps[this.idx];
    if (!st) return this.endScene();
    if (st.if && !this.flags[st.if]) return this.next();
    if (st.unless && this.flags[st.unless]) return this.next();
    this.run(st);
  }
  run(st) {
    if (this.cpStep !== st) { this.cpStep = st; this.checkpoint(); }
    this.step = st; this.stT = 0; this.goal = st.goal || ''; this.autoPath = null; this.stuckT = 0;
    const ease = easeFor(this.fails) + (this.assist ? 0.4 : 0), o = { ...st, ease, seed: this.ci * 100 + this.idx };
    if (st.k !== 'do' && st.k !== 'over' && !this.me.seated && this.me.anim !== 'idle' && st.k !== 'say' && st.k !== 'act' && st.k !== 'aim') this.me.anim = 'idle';
    switch (st.k) {
      case 'say': this.talk(st.lines, () => this.next(), st); break;
      case 'over': this.overQ.push(...st.lines); return this.next();
      case 'card': case 'doc': this.dlg = { kind: st.k, ...st, t: 0 }; this.dlg.cur = pageLine(st); this.dlg.dur = this.dur(this.dlg.cur); this.emit('page', this.dlg.cur); break;
      case 'choose': this.dlg = { kind: 'choose', q: st.q, opts: st.opts, t: 0 }; break;
      case 'do': this.exec(st); break;
      case 'go': this.target = this.pos(st.at); this.limit = st.limit ? st.limit * (1 + ease) : 0; if (st.lines) this.overQ.push(...st.lines); break;
      case 'explore': this.items = st.items.map((it, i) => this.mkItem(it, i)); this.need = st.need || this.items.filter(i => !i.opt).length; this.got = 0; this.limit = st.limit ? st.limit * (1 + ease) : 0; if (st.lines) this.overQ.push(...st.lines); break;
      case 'act':
        if (st.at) { const p = this.w.anchor(st.at); this.me.b.place(p); }
        if (st.anim) { this.me.anim = st.anim; this.me.seated = SEATED.test(st.anim); }
        this.ch_ = new ACTS[st.kind](o); if (st.lines) this.overQ.push(...st.lines); break;
      case 'debate': this.ch_ = new Debate(o); this.goal = st.title; this.askRound(); break;
      case 'drive': this.ch_ = new Drive({ path: LAYOUT[this.sc.set].p[st.path || 'road'], ...o }, this.w); this.me.hidden = true; this.lineI = 0; this.syncCar(); break;
      case 'stealth': {
        const guards = st.guards.map(g => ({ ...g, path: (typeof g.path === 'string' ? LAYOUT[this.sc.set].p[g.path] : g.path).map(p => { if (Array.isArray(p)) return p; const a = this.w.anchor(p); return [a.x, a.z]; }) }));
        this.ch_ = new Stealth({ ...o, guards }); this.items = st.items.map((it, i) => this.mkItem(it, i)); this.need = st.need || this.items.length; this.got = 0;
        this.target = st.at ? this.pos(st.at) : null; this.ch_.guards.forEach((g, i) => { const a = this.cast['guard' + i] = this.actor('guard' + i, g.model || 'ssp', [g.x, g.z]); a.guard = g; a.hold = g.hold; });
        if (st.lines) this.overQ.push(...st.lines); break;
      }
      case 'follow': {
        const a = this.who(st.who); let path = typeof st.path === 'string' ? LAYOUT[this.sc.set].p[st.path] : st.path.map(p => { const q = this.w.anchor(p); return [q.x, q.z]; });
        path = [[a.b.x, a.b.z], ...path]; this.ch_ = new Follow({ ...o, path }); a.anim = 'idle'; a.seated = false; a.follow = false; if (st.lines) this.overQ.push(...st.lines); break;
      }
      case 'surf': this.ch_ = new Surf(o); this.target = this.pos(st.at); this.w.wading = true; this.limit = st.limit ? st.limit * (1 + ease) : 0; break;
      case 'hide': this.ch_ = new Hide(o); this.target = this.pos(st.at); this.covers = st.covers.map(c => this.pos(c)); if (st.lines) this.overQ.push(...st.lines); break;
      case 'aim': {
        if (st.at) this.me.b.place(this.w.anchor(st.at));
        const b = this.me.b, eye = b.y + (this.me.model.includes('boy') ? 1.2 : 1.55);
        const ts = st.targets.map(t => { const p = this.pos(t), raw = this.w.L.a[t]; const y = (raw && raw[1] > p.y + 0.5 ? raw[1] : p.y) + (st.dy ?? (typeof t === 'string' && t[0] === '$' ? 1.3 : 0)); const dx = p.x - b.x, dz = p.z - b.z; return { x: p.x, y, z: p.z, a: Math.atan2(dx, dz), pitch: Math.atan2(y - eye, Math.hypot(dx, dz)), d: Math.hypot(dx, dz), r: st.r }; });
        const base = Math.atan2(ts.reduce((s, t) => s + Math.sin(t.a), 0), ts.reduce((s, t) => s + Math.cos(t.a), 0));
        ts.forEach(t => { t.yaw = wrap(t.a - base); });
        this.ch_ = new Aim({ ...o, targets: ts }); this.ch_.base = base; this.ch_.eye = eye; this.ch_.pitch = st.pitch0 ?? 0; b.ry = base; this.me.anim = 'aim'; break;
      }
    }
    this.emit('step', st);
  }
  mkItem(it, i) {
    const p = this.pos(it.at); const m = { ...it, i, p, done: false };
    if (it.prop) this.addProp('it' + i, [it.prop, it.on || it.at, { y: it.py || 0, ry: it.pry || 0, s: it.ps }]);
    return m;
  }
  done(bonus = 0) {
    // Let lines spoken over the action finish before the story moves on.
    if (this.h.dur && (this.overCur || this.overQ.length) && !this.tail && ['drive', 'follow', 'go', 'explore', 'stealth', 'hide'].includes(this.step?.k)) {
      this.tail = { bonus }; this.goal = ''; this.items = []; this.limit = 0; this.focusItem = null; this.autoPath = null; this.emit('tail', this.step); return;
    }
    this.tail = null;
    this.addScore(T.scoreStep + bonus); this.fails = 0; this.cleanup(); this.emit('done', this.step); this.next(); }
  addScore(n) { n = Math.round(n); this.score += n; this.chScore += n; }
  cleanup() {
    const st = this.step; if (!st) return;
    for (const id in this.cast) if (this.cast[id].guard) { delete this.cast[id]; this.emit('uncast', id); }
    for (const id in this.props) if (/^it\d/.test(id)) this.dropProp(id);
    if (st.k === 'act' || st.k === 'aim') { if (!st.keep) { this.me.anim = 'idle'; this.me.seated = false; this.me.b.place(this.w.free(this.me.b, 0.3)); } }
    if (st.k === 'surf') this.w.wading = !!this.sc.wade;
    if (st.k === 'drive') this.me.hidden = !!this.sc.noBody;
    this.sneak = false; this.ch_ = null;
  }
  dropProp(id) { const p = this.props[id]; if (!p) return; if (p.col) this.w.remove(p.col); delete this.props[id]; this.emit('unprop', id); }
  fail(why) {
    this.fails++; this.mode = 'fail'; this.failWhy = why; this.failT = 0; this.emit('fail', why);
  }
  retry() {
    if (this.mode !== 'fail') return;
    const st = this.step; this.cleanup(); this.mode = 'play'; this.overQ = []; this.overCur = null; this.tail = null;
    if (this.cp) for (const id in this.cp) if (this.cast[id]) { this.cast[id].b.place(this.cp[id]); this.cast[id].anim = this.cp[id].anim; this.cast[id].seated = this.cp[id].seated; }
    this.camYaw = this.me.b.ry; this.emit('retry'); this.run(st);
  }
  skip() { if (this.mode !== 'fail') return; this.mode = 'play'; this.fails = 0; this.cleanup(); this.emit('retry'); this.next(); }
  // Pass over whatever is happening now.
  pass() {
    if (this.mode === 'fail') return this.skip();
    if (this.mode !== 'play' || !this.step) return;
    this.overQ = []; this.overCur = null; this.pending = null; this.dlg = null;
    for (const id in this.cast) { const a = this.cast[id]; if (a.walker) { const p = a.walker.pts[a.walker.pts.length - 1]; if (p) a.b.place({ x: p.x, z: p.z, y: this.w.height(p.x, p.z, a.b.y + 1), ry: a.endRy || 0 }); a.walker = null; if (a.endAnim) { a.anim = a.endAnim; a.seated = SEATED.test(a.endAnim); a.endAnim = null; } } }
    if (this.step.k === 'go' && this.target) {
      const t = this.target, b = this.me.b, gap = dist2(b, t);
      if (typeof this.step.at === 'string' && this.step.at[0] === '$' && gap > 0.1) { const k = Math.min(gap, 1.4) / gap, x = t.x + (b.x - t.x) * k, z = t.z + (b.z - t.z) * k; b.place(this.w.free({ x, z, y: this.w.height(x, z, t.y + 0.5), ry: Math.atan2(t.x - x, t.z - z) })); }
      else b.place(this.w.free({ ...t, ry: t.ry || 0 }));
    }
    if (this.step.k === 'follow') { const a = this.who(this.step.who), p = this.ch_.route.at(this.ch_.route.len); a.b.place({ ...p, y: this.w.height(p.x, p.z) }); this.me.b.place(this.w.free({ x: p.x + 1, z: p.z + 1, y: a.b.y, ry: p.ry })); }
    this.cleanup(); this.emit('pass'); this.next();
  }
  checkpoint() { this.cp = {}; for (const id in this.cast) { const a = this.cast[id]; this.cp[id] = { x: a.b.x, y: a.b.y, z: a.b.z, ry: a.b.ry, anim: a.anim, seated: a.seated }; } }

  endScene() {
    this.step = null;
    if (this.replaying) { this.mode = 'end'; return; }
    if (this.si + 1 < this.ch.scenes.length) { this.emit('leave'); this.enter(this.si + 1); }
    else { this.addScore(T.scoreChapter); this.mode = 'end'; this.emit('end', { ci: this.ci, score: this.chScore }); }
  }

  // ------------------------------------------------------------ dialogue
  talk(lines, then, o = {}) { if (!lines.length) return then(); this.dlg = { kind: 'say', lines, i: 0, t: 0, then, o }; this.line(); }
  line() { const d = this.dlg; d.cur = d.lines[d.i]; d.t = 0; d.dur = this.dur(d.cur); const a = this.who(d.cur.who); d.speaker = a; if (a) this.lastSpeaker = a; if (a && d.cur.mood) a.mood = d.cur.mood === 'calm' ? null : d.cur.mood; this.emit('line', d.cur); }
  advance() {
    const d = this.dlg; if (!d || this.mode !== 'play') return false;
    if (d.t * 1000 < T.dialogueMinMs) return false;
    if (d.kind === 'say') { d.i++; if (d.i < d.lines.length) this.line(); else { this.dlg = null; d.then(); } return true; }
    if (d.kind === 'card' || d.kind === 'doc') { this.dlg = null; this.emit('close'); this.next(); return true; }
    return false;
  }
  skipTalk() { const d = this.dlg; if (d?.kind === 'say') { this.dlg = null; d.then(); } }
  pick(i) {
    const d = this.dlg; if (!d || this.mode !== 'play') return;
    if (d.kind === 'choose') { const o = d.opts[i]; if (!o) return; this.picks[this.idx] = i; if (o.flag) this.flags[o.flag] = true; this.dlg = null; this.emit('pick', i); const said = this.h.dur && spokenChoice(o); this.talk(said ? [said, ...o.lines] : o.lines, () => this.next()); }
    else if (d.kind === 'debate') { const r = this.ch_.choose(i); if (r) this.answered(r); }
  }
  askRound() { const r = this.ch_.round; this.talk([parseLine(r.who + ': ' + r.q)], () => { this.dlg = { kind: 'debate', q: r.q, who: r.who, opts: r.o.map(o => ({ text: answerLine(o[0]).text })), t: 0 }; this.emit('ask'); }); }
  answered(r) {
    const c = this.ch_, who = c.round.who; this.dlg = null; this.emit('answer', r);
    const ls = []; if (!r.timeout) ls.push(answerLine(r.o[0]));
    ls.push(...replyLines(who, r.o[2]));
    this.talk(ls, () => { c.next(); if (c.state === 'win') this.done(c.score); else if (c.state === 'lose') this.fail(c.why); else this.askRound(); });
  }

  // ------------------------------------------------------------ staging
  exec(st) {
    let waitFor = null;
    const each = (o, f) => { for (const k in o || {}) f(this.who(k), o[k], k); };
    each(st.place, (a, at) => { a.walker = null; a.faces = null; a.b.place(this.w.anchor(at)); if (a.isMe) this.camYaw = a.b.ry; });
    each(st.anim, (a, an) => { a.anim = an; a.seated = SEATED.test(an); a.walker = null; });
    each(st.face, (a, at) => { const p = this.pos(at); a.faceTo = Math.atan2(p.x - a.b.x, p.z - a.b.z); const o = typeof at === 'string' && at[0] === '$' ? this.who(at.slice(1)) : null; a.faces = o && !o.isMe ? o : null; });
    each(st.hold, (a, h) => { a.hold = h || null; this.emit('hold', a); });
    each(st.mood, (a, m) => { a.mood = m; });
    each(st.eyes, (a, e) => { a.eyes = e; });
    each(st.orbit, (a, o) => { a.orbit = o; a.oa = o ? o[5] || 0 : 0; });
    each(st.model, (a, m) => { a.model = m; this.emit('recast', a); });
    for (const id of st.show || []) { const a = this.who(id); if (a) a.hidden = false; else { this.tags.add(id); this.emit('tag', [id, true]); } }
    for (const id of st.hide || []) { const a = this.who(id); if (a) a.hidden = true; else { this.tags.delete(id); this.emit('tag', [id, false]); } }
    for (const id in st.cast || {}) { const [model, at, anim, o] = st.cast[id]; const a = this.cast[id] = Object.assign(this.actor(id, model, at, anim), o); this.emit('recast', a); }
    for (const id of st.drop || []) this.dropProp(id);
    for (const id in st.props || {}) { this.dropProp(id); this.addProp(id, st.props[id]); }
    for (const id of st.follow || []) this.who(id).follow = true;
    for (const id of st.stay || []) this.who(id).follow = false;
    const moves = st.moves || (st.move ? [st.move] : []);
    for (const [id, to, sp] of moves) {
      const a = this.who(id); const list = (Array.isArray(to) && typeof to[0] === 'string' ? to : [to]).map(t => this.pos(t));
      a.anim = 'idle'; a.seated = false; a.follow = false; a.faces = null;
      let pts = []; let from = a.b; for (const p of list) { pts.push(...(st.direct ? [{ x: p.x, z: p.z }] : this.w.path(from, p))); from = p; }
      a.walker = new Walker(a.b, pts, sp || st.speed || 1.5, true); a.endRy = list[list.length - 1].ry; a.endAnim = st.then;
      if (!st.async) waitFor = a;
    }
    if (st.cam !== undefined) { this.cam = st.cam; this.emit('cam', st.cam); }
    if (st.look) this.look = st.look;
    if (st.music) this.music = st.music;
    if (st.fade !== undefined) { this.fadeTo = st.fade; this.slowFade = !!st.slowfade; }
    if (st.torch !== undefined) this.torch = st.torch;
    if (st.flag) this.flags[st.flag] = true;
    if (st.gait) this.gait = st.gait;
    if (st.fire) this.setFire(st.fire);
    for (const k of ['sfx', 'music', 'shake', 'flash', 'burst', 'slow', 'fade', 'look', 'toast', 'glide']) if (st[k] !== undefined) this.emit(k, st[k]);
    if (st.glide) { const [id, to, sec, gdy = 0] = st.glide; const p = this.props[id], q = this.pos(to); if (p) p.glide = { x0: p.x, y0: p.y, z0: p.z, x1: q.x, y1: q.y + gdy, z1: q.z, t: 0, sec }; }
    if (st.wait || waitFor) { this.pending = { t: st.wait || 0, a: waitFor, max: 20 }; return; }
    this.next();
  }

  // ------------------------------------------------------------ per-step update
  get free() { return this.mode === 'play' && !this.dlg && !this.tail && this.step && ['go', 'explore', 'stealth', 'follow', 'surf', 'hide'].includes(this.step.k); }

  update(dt, inp = {}) {
    this.time += dt;
    if (this.mode === 'fail') { this.failT += dt; return; }
    if (this.mode !== 'play') return;
    this.sceneT += dt; this.stT += dt;
    const st = this.step; if (!st) return;
    this.updateCast(dt); this.updateOver(dt);
    for (const id in this.props) { const p = this.props[id], g = p.glide; if (g) { g.t = Math.min(1, g.t + dt / g.sec); p.x = g.x0 + (g.x1 - g.x0) * g.t; p.y = g.y0 + (g.y1 - g.y0) * g.t; p.z = g.z0 + (g.z1 - g.z0) * g.t; if (g.t >= 1) p.glide = null; } }
    if (this.pending) {
      const p = this.pending; p.t -= dt; p.max -= dt;
      if ((p.a ? !p.a.walker || p.max <= 0 : p.t <= 0)) { this.pending = null; this.next(); }
      return;
    }
    if (this.dlg) {
      this.dlg.t += dt; this.me.b.move(this.w, 0, 0, 1, dt, true);
      const d = this.dlg;
      if (d.kind === 'debate') { if (!this.assist) this.ch_.update(dt); if (this.ch_.phase === 'reply') this.answered(this.ch_.last); }
      else if (inp.press) this.advance();
      else if (d.kind === 'say' && d.o.quick && d.t > Math.min(d.dur, 1.2)) this.advance();
      else if (this.auto && (d.kind === 'say' || d.kind === 'card') && d.t > d.dur + (d.kind === 'card' ? T.cardGapSec : T.lineGapSec) && !(d.t < d.dur + 4 && this.h.busy?.(d.cur))) this.advance();
      return;
    }
    if (this.tail) {
      if (st.k === 'drive') { const c = this.ch_; c.car.update(this.w, c.car.v > 0.5 ? -0.6 : 0, 0, dt); this.syncCar(); } else this.me.b.move(this.w, 0, 0, 1, dt, true);
      if (inp.press && this.overCur) this.overCur.t = 0;
      if (!this.overCur && !this.overQ.length) this.done(this.tail.bonus);
      return;
    }
    if (this.limit) { this.limit -= dt; if (this.limit <= 0) { this.limit = 0; return this.fail(st.why || 'Time ran out.'); } }
    const c = this.ch_;
    switch (st.k) {
      case 'act': c.update(dt, { ...inp, assist: this.assist || inp.assist }); break;
      case 'aim': c.update(dt, inp); this.me.b.ry = c.base + c.yaw; break;
      case 'drive': {
        c.update(dt, this.w, inp); this.syncCar();
        const L = st.lines || []; while (this.lineI < L.length && c.prog >= (L[this.lineI].at ?? (this.lineI + 0.15) / L.length * 0.85)) this.overQ.push(L[this.lineI++]);
        if (c.state === 'win') while (this.lineI < L.length) this.overQ.push(L[this.lineI++]);
        break;
      }
      default: this.walk(dt, inp);
    }
    if (this.step !== st || this.mode !== 'play') return;
    if (c && this.ch_ === c) {
      for (const e of c.events.splice(0)) this.emit('ch', e);
      if (c.state === 'win') { if (!this.h.dur && (st.k === 'drive' || st.k === 'follow')) { this.overQ = []; } this.done(c.score); }
      else if (c.state === 'lose') this.fail(c.why);
    }
  }
  syncCar() { const c = this.ch_.car, b = this.me.b; b.x = c.x; b.y = c.y; b.z = c.z; b.ry = c.ry; b.speed = Math.abs(c.v); }

  walk(dt, inp) {
    const st = this.step, b = this.me.b, c = this.ch_, w = this.w;
    if (this.me.seated) { this.me.seated = false; this.me.anim = 'idle'; b.place(w.free(b, 0.3)); }
    if (inp.sneakToggle) { this.sneak = !this.sneak; this.emit('sneak', this.sneak); }
    let mx = inp.mx || 0, mz = inp.mz || 0;
    if (inp.mx === undefined) { const s = Math.sin(this.camYaw), co = Math.cos(this.camYaw), x = inp.x || 0, y = inp.y || 0; mx = s * y - co * x; mz = co * y + s * x; }
    const depth = w.depth(b.x, b.z);
    let max = w.indoor ? T.indoorWalkMps : T.walkMps;
    if (inp.run && !this.noRun && !this.sneak) max = w.indoor ? T.runMps * 0.7 : T.runMps;
    if (this.sneak) max = T.sneakMps;
    if (st.speed) max = inp.run ? Math.max(st.speed, max) : st.speed;
    if (depth > 0.4) max = Math.min(max, T.wadeMps);
    if (st.k === 'surf') { const push = c.update(dt, inp, Math.hypot(mx, mz) > 0.1); if (c.braced) max *= 0.3; if (push) { const [px, pz] = st.push || [0, 1]; b.x += px * push * dt; b.z += pz * push * dt; w.collide(b); } }
    b.move(w, mx, mz, max, dt);
    this.stuckT += dt; if (this.stuckT > T.hintAfterSec) { this.stuckT = 0; this.emit('hint'); }
    const reach = w.indoor ? T.reachM : T.reachOutdoorM;

    if (st.k === 'go' || st.k === 'surf' || st.k === 'hide') {
      if (st.k === 'hide') { const cov = this.covers.some(p => dist2(p, b) < (st.r || T.hideRadiusM)); c.update(dt, cov); if (c.state !== 'play') return; }
      if (typeof st.at === 'string' && st.at[0] === '$') this.target = this.pos(st.at);
      if (dist2(b, this.target) < (st.near || reach * 0.8)) { if (c) { c.score += 100; c.win(); } else this.done(); }
      return;
    }
    if (st.k === 'follow') { c.update(dt, b); const a = this.who(st.who); a.b.x = c.pos.x; a.b.z = c.pos.z; a.b.ry = dampAngle(a.b.ry, c.pos.ry, 8, dt); a.b.y = w.height(a.b.x, a.b.z, a.b.y); a.b.speed = c.moving ? c.speed : 0; if (c.state !== 'play') a.b.speed = 0; return; }
    if (st.k === 'stealth') {
      if (inp.alt) { const d = 8; c.distract(b.x + Math.sin(this.camYaw) * d, b.z + Math.cos(this.camYaw) * d); }
      c.update(dt, w, b, this.sneak);
      c.guards.forEach((g, i) => { const a = this.cast['guard' + i]; a.b.x = g.x; a.b.z = g.z; a.b.ry = g.ry; a.b.speed = g.speed; a.b.y = w.height(g.x, g.z, a.b.y); });
      if (c.state !== 'play') return;
      if (this.got >= this.need && this.target && dist2(b, this.target) < reach) { this.done(150); return; }
    }
    // interactables
    let best = null, bs = 1e9;
    for (const it of this.items) {
      if (it.done || (it.after !== undefined && !this.items[it.after].done)) continue;
      if (st.order && this.items.find(i => !i.done && !i.opt) !== it && !it.opt) continue;
      if (typeof it.at === 'string' && it.at[0] === '$') it.p = this.pos(it.at);
      const d = dist2(b, it.p), r = it.r || reach; if (d > r) continue;
      const facing = d < 0.3 ? 1 : ((it.p.x - b.x) * Math.sin(b.ry) + (it.p.z - b.z) * Math.cos(b.ry)) / d;
      const s = d - facing * 0.8 - (it.opt ? -0.3 : 0); if (s < bs) { bs = s; best = it; }
    }
    this.focusItem = best;
    if (best && (inp.press || (best.auto))) this.use(best);
    else if (inp.press && !best) this.emit('nothing');
  }
  use(it, remote = false) {
    if (it.done) return; const st = this.step;
    it.done = true; this.stuckT = 0; this.focusItem = null; this.autoPath = null;
    if (it.opt) { this.lore.add(`${this.ci}.${this.si}.${this.idx}.${it.i}`); this.addScore(T.scoreLore); } else { this.got++; this.addScore(20); }
    if (st.take || st.k === 'stealth' || it.take) { this.dropProp('it' + it.i); if (it.tag) { this.tags.delete(it.tag); this.emit('tag', [it.tag, false]); } }
    if (it.show) { this.tags.add(it.show); this.emit('tag', [it.show, true]); }
    if (it.flag) this.flags[it.flag] = true;
    if (!remote) { this.me.b.ry = Math.atan2(it.p.x - this.me.b.x, it.p.z - this.me.b.z); }
    this.emit('use', { it, remote, got: this.got, need: this.need });
    const fin = () => { if (this.step === st && !this.tail && this.got >= this.need && !(st.k === 'stealth' && this.target)) { if (this.dlg) { const then = this.dlg.then; this.dlg.then = () => { then(); fin(); }; } else this.done(); } };
    if (remote || !it.lines.length) return fin();
    if (it.over || st.k === 'stealth') { this.overQ.push(...it.lines); return fin(); }
    this.talk(it.lines, fin, { item: it });
  }

  updateOver(dt) {
    if (this.dlg) return;
    if (this.overCur) { const o = this.overCur; o.t -= dt; if (o.t > 0 && o.t < T.lineGapSec && (o.held || 0) < 3 && this.h.busy?.(o)) { o.held = (o.held || 0) + dt; o.t = T.lineGapSec; } if (this.overCur.t <= 0) { this.overCur = null; this.emit('over', null); } }
    if (!this.overCur && this.overQ.length) { const l = this.overQ.shift(), dur = this.dur(l); this.overCur = { ...l, dur, t: dur + (this.h.dur ? T.lineGapSec : 0) }; this.emit('over', this.overCur); }
  }

  updateCast(dt) {
    let fi = 0;
    for (const id in this.cast) {
      const a = this.cast[id]; if (a.guard || (this.step?.k === 'follow' && this.who(this.step.who) === a)) continue;
      if (a.walker) { if (a.walker.update(this.w, dt)) { a.walker = null; a.faceTo = a.endRy; if (a.endAnim) { a.anim = a.endAnim; a.seated = SEATED.test(a.endAnim); a.endAnim = null; } } continue; }
      if (a.isMe) { if (a.faceTo !== undefined && !this.free) { a.b.ry = dampAngle(a.b.ry, a.faceTo, 6, dt); if (Math.abs(wrap(a.faceTo - a.b.ry)) < 0.02) a.faceTo = undefined; } else a.faceTo = undefined; continue; }
      if (a.follow && !a.hidden) {
        fi++; const m = this.me.b, d = dist2(a.b, m), want = this.w.indoor ? 1.6 + fi * 0.7 : 1.9 + Math.floor((fi - 1) / 2) * 1.4;
        if (d > 40) a.b.place(this.w.free({ x: m.x - Math.sin(m.ry) * 2, y: m.y, z: m.z - Math.cos(m.ry) * 2, ry: m.ry }));
        if (d > want + (a.chasing ? 0 : 0.8)) {
          a.chasing = true; a.seated = false; a.anim = 'idle'; a.repath = (a.repath || 0) - dt;
          if (a.repath <= 0 || !a.fp?.length) { a.fp = this.w.path(a.b, m); a.repath = 0.8; }
          while (a.fp.length > 1 && dist2(a.b, a.fp[0]) < 0.4) a.fp.shift();
          let p = a.fp[0];
          if (a.fp.length === 1 && !this.w.indoor) { // out of doors they walk at the shoulder, clear of the camera
            const s = fi % 2 ? 1 : -1, back = 0.6 + Math.floor((fi - 1) / 2) * 1.6, x = m.x + Math.cos(m.ry) * s * 1.5 - Math.sin(m.ry) * back, z = m.z - Math.sin(m.ry) * s * 1.5 - Math.cos(m.ry) * back;
            if (!this.w.blocked(x, z) && this.w.depth(x, z) < 0.5) p = { x, z };
          }
          a.b.move(this.w, p.x - a.b.x, p.z - a.b.z, clamp(d * 0.9 + m.speed * 0.4, 1.3, T.runMps + 0.4), dt, true);
        } else { a.chasing = false; a.fp = null; a.b.move(this.w, 0, 0, 2, dt, true); if (this.dlg) a.b.face(m.x, m.z, dt, 4); }
        continue;
      }
      if (a.orbit) {
        const [cx, cz, rx, rz, sp, a0 = 0] = a.orbit; a.oa = (a.oa ?? a0) + sp * dt;
        a.b.x = cx + Math.cos(a.oa) * rx; a.b.z = cz + Math.sin(a.oa) * rz; a.b.y = this.w.height(a.b.x, a.b.z);
        a.b.ry = Math.atan2(-Math.sin(a.oa) * rx, Math.cos(a.oa) * rz); a.b.speed = 0; continue;
      }
      if (a.loop) {
        if (!a.route) { a.route = new Route(typeof a.loop === 'string' ? LAYOUT[this.sc.set].p[a.loop] : a.loop.map(p => { const q = this.w.anchor(p); return [q.x, q.z]; })); a.rs = 0; a.rd = 1; }
        a.rs += a.rd * 1.2 * dt; if (a.rs > a.route.len || a.rs < 0) { a.rd *= -1; a.rs = clamp(a.rs, 0, a.route.len); }
        const p = a.route.at(a.rs); Object.assign(a.b, { x: p.x, z: p.z, y: this.w.height(p.x, p.z, a.b.y), ry: p.ry + (a.rd < 0 ? Math.PI : 0), speed: 1.2 }); continue;
      }
      if (a.faceTo !== undefined) { a.b.ry = dampAngle(a.b.ry, a.faceTo, 6, dt); if (Math.abs(wrap(a.faceTo - a.b.ry)) < 0.02) a.faceTo = undefined; }
      else if (this.dlg?.kind === 'say' && !a.seated && !a.faces && dist2(a.b, this.me.b) < 5 && (this.dlg.speaker === a) && !/deer|duck|goose|dog|sheep/.test(a.model)) a.b.face(this.me.b.x, this.me.b.z, dt, 4);
      a.b.speed = 0;
    }
  }

  // Where the objective marker should point.
  markers() {
    const st = this.step; if (!st || this.mode !== 'play') return [];
    if (st.k === 'go' || st.k === 'surf') return [this.target];
    if (st.k === 'hide') return this.ch_.phase === 'calm' ? [this.target] : [this.covers.reduce((a, b) => dist2(a, this.me.b) < dist2(b, this.me.b) ? a : b)];
    if (st.k === 'follow') return [this.ch_.pos];
    if (st.k === 'drive') return [this.ch_.route.at(Math.min(this.ch_.to, this.ch_.s + 40))];
    if (st.k === 'explore' || st.k === 'stealth') {
      if (st.k === 'stealth' && this.got >= this.need && this.target) return [this.target];
      let l = this.items.filter(i => !i.done && !i.opt && (i.after === undefined || this.items[i.after].done)); if (st.order) l = l.slice(0, 1); return l.map(i => i.p);
    }
    return [];
  }
}

// Plays the game by itself, for tests and attract mode.
export function autopilot(d, dt, { pace = 0.3 } = {}) {
  const inp = {};
  if (d.mode === 'fail') { if (d.failT > 0.5) d.fails > 2 ? d.skip() : d.retry(); return inp; }
  if (d.mode !== 'play' || !d.step) return inp;
  if (d.dlg) {
    if (d.dlg.t < Math.max(pace, T.dialogueMinMs / 1000)) return inp;
    if (d.dlg.kind === 'choose') d.pick(0); else if (d.dlg.kind === 'debate') d.pick(d.ch_.best()); else d.advance();
    return inp;
  }
  const st = d.step, c = d.ch_, b = d.me.b;
  if (st.k === 'act' || st.k === 'aim' || st.k === 'drive') return c.auto(dt);
  if (d.tail) { if (pace < 1 && d.overCur && d.overCur.dur - d.overCur.t > pace) inp.press = true; return inp; }
  if (!d.free) return inp;
  let tgt = null, stop = 0;
  if (st.k === 'follow') { tgt = c.pos; stop = c.o.escort ? 3 : (c.min + c.max) / 2.4; }
  else if (st.k === 'explore' || st.k === 'stealth') {
    if (d.focusItem && (!d.focusItem.opt || d.autoLore) && !(st.k === 'stealth' && d.got >= d.need)) { inp.press = true; return inp; }
    let ms = d.markers(); if (d.autoLore && st.k === 'explore') ms = d.items.filter(i => !i.done && (i.after === undefined || d.items[i.after].done)).map(i => i.p).concat(ms);
    tgt = ms.sort((p, q) => dist2(p, b) - dist2(q, b))[0];
    if (st.k === 'stealth') c.grace = 1; // the pilot is invisible to guards; their senses are tested on their own
  } else tgt = d.markers()[0];
  if (st.k === 'surf') inp.held = c.warn || c.wave > 0;
  if (!tgt) return inp;
  if (dist2(b, tgt) <= stop) return inp;
  if (!d.autoPath || d.autoT < d.time - 1.5 || dist2(d.autoTgt, tgt) > 2) { d.autoPath = d.w.path(b, tgt); d.autoT = d.time; d.autoTgt = { x: tgt.x, z: tgt.z }; }
  while (d.autoPath.length > 1 && dist2(b, d.autoPath[0]) < 0.35) d.autoPath.shift();
  const p = d.autoPath[0] || tgt; inp.mx = p.x - b.x; inp.mz = p.z - b.z; const l = Math.hypot(inp.mx, inp.mz) || 1; inp.mx /= l; inp.mz /= l;
  inp.run = !d.w.indoor && dist2(b, tgt) > 8;
  if (st.k === 'follow') inp.run = dist2(b, tgt) > stop + 4;
  return inp;
}
