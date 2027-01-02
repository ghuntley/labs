// Shared scaffolding for every playable beat.
import { T, FEEL, DIFF } from './tuning.js';
import { rng, hash, clamp } from './util.js';

export const emptyInput = () => ({ x: 0, y: 0, a: false, b: false, c: false, pa: false, pb: false, pc: false, pick: -1, dx: 0, dy: 0, touch: false });

export const lineTime = s => Math.min(T.lineMaxS, T.lineBaseS + s.length * T.linePerCharS);

export class Sim {
  constructor(beat, o = {}) {
    this.beat = beat; this.p = beat.p || {}; this.mode = beat.mode; this.set = beat.set;
    this.pov = this.p.pov || o.pov || 'hiro';
    this.seed = o.seed ?? hash(beat.goal + beat.set);
    this.R = rng(this.seed);
    this.D = DIFF[o.diff] || DIFF.normal;
    this.ease = FEEL.adaptive ? Math.min(T.retryEaseMax, (o.fails || 0) * T.retryEasePerFail) : 0;
    this.quick = !!o.quick; this.god = !!o.god; this.live = !!o.live;
    this.t = 0; this.state = 'play'; this.endT = 0; this.why = '';
    this.hp = 100; this.score = 0; this.events = []; this.stop = 0; this.mercy = 0; this.hurtT = 9;
    this.buf = null; this.bufT = 0; this.stats = {}; this.combo = 0; this.comboT = 0;
    this.lines = (beat.lines || []).map(([page, who, text]) => ({ page, who: who[0] === '~' ? '' : who, title: who[0] === '~' ? who.slice(1) : '', text }));
    this.said = 0; this.sayT = 1.2; this.intel = 0; this.progress = 0;
    this.surge = 0; this.peers = new Map();
  }
  emit(type, d = {}) { d.type = type; this.events.push(d); return d; }
  get over() { return this.state !== 'play'; }
  get done() { return this.over && this.endT >= (this.quick ? 0.2 : this.state === 'won' ? (this.endDelay ?? T.endDelayS) : T.failDelayS); }
  win() { if (this.over) return; this.state = 'won'; this.progress = 1; this.flush(); this.buf = null; this.emit('win'); }
  lose(why) { if (this.over) return; this.state = 'lost'; this.why = why; this.hp = Math.max(0, this.hp); this.buf = null; this.emit('lose', { why }); }

  add(n, label, x, y, z) {
    n = Math.round(n * (this.surge > 0 ? 1.5 : 1)); this.score += n;
    if (label) this.emit('score', { n, label, x, y, z });
  }
  streak(base, label) {
    this.combo = this.comboT > 0 ? this.combo + 1 : 1; this.comboT = 4;
    this.add(base * Math.min(4, 1 + (this.combo - 1) * 0.5), this.combo > 1 ? `${label} ×${this.combo}` : label);
    return this.combo;
  }
  count(k, n = 1) { this.stats[k] = (this.stats[k] || 0) + n; }

  hurt(n, why, from) {
    if (this.over || (FEEL.mercy && this.mercy > 0)) return false;
    n *= this.D.dmg * (1 - this.ease);
    if (FEEL.lastSliver && this.hp < T.lastSliverFrac * 100) n *= T.lastSliverScale;
    if (FEEL.lastSliver && this.hp > 35 && n >= this.hp) n = this.hp - 5;
    if (this.god) n = 0;
    this.hp = Math.max(0, this.hp - n); this.mercy = T.mercyMs / 1000; this.hurtT = 0; this.combo = 0; this.comboT = 0;
    this.count('hits');
    this.emit('hurt', { n, why, from });
    if (this.hp <= 0) this.lose(why);
    return true;
  }
  heal(n) { this.hp = Math.min(100, this.hp + n); }
  freeze(ms) { if (FEEL.hitStop && !this.live) this.stop = Math.max(this.stop, ms / 1000); }
  tele(s) { return s * this.D.tele * (1 + this.ease); }

  // One queued action.
  queue(I) {
    for (const k of ['a', 'b', 'c']) if (I['p' + k]) { this.buf = k; this.bufT = FEEL.buffer ? T.actionBufferMs / 1000 : 0.001; }
  }
  take(k) { if (this.buf === k) { this.buf = null; return true; } return false; }
  clearInput() { this.buf = null; }

  // Story lines paced along the beat's progress.
  pace(dt) {
    if (this.said >= this.lines.length || this.narr) return;
    this.sayT -= dt;
    const due = (this.said + 0.3) / this.lines.length;
    if (this.sayT <= 0 && (this.progress >= due * 0.92 || this.sayT < -6)) this.say();
  }
  say() {
    if (this.narr) { this.said = Math.min(this.lines.length, Math.max(this.said, this.narr.i) + 1); return; }
    const l = this.lines[this.said]; if (!l) return; this.said++;
    if (l.title) this.intel++;
    this.sayT = this.quick ? 0.05 : lineTime(l.text) * (l.title ? 0.8 : 1);
    this.emit('line', { line: l, dur: this.sayT });
  }
  flush() { if (this.narr) { this.intel = this.lines.filter(l => l.title).length; this.said = this.lines.length; return; } while (this.said < this.lines.length) { const l = this.lines[this.said++]; if (l.title) this.intel++; this.emit('line', { line: l, dur: 0, late: true }); } }

  update(dt, I) {
    this.queue(I);
    if (this.stop > 0) { this.stop -= dt; return; }
    if (this.buf) { this.bufT -= dt; }
    this.t += dt; this.mercy -= dt; this.hurtT += dt; this.comboT -= dt; this.surge = Math.max(0, this.surge - dt);
    if (this.over) { this.endT += dt; this.idle?.(dt); return; }
    this.step(dt, I);
    if (this.buf && this.bufT <= 0) this.buf = null;
    if (!this.manualLines) this.pace(dt);
  }
  // HUD description: { meters:[{id,label,v,text}], info, prompt }
  hud() { return { meters: [] }; }
  // Where this player is, for other players.
  pose() { return [0, 0, 0, 0, 0]; }
}
export { clamp };
