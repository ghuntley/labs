// What every mission shares: clock, outcome, cues, scoring and help from other crews.
import { T, DIFFICULTY } from '../tuning.js';
import { rng, clamp, hashStr } from '../util.js';

export const IDLE = Object.freeze({ x: 0, y: 0, a: false, b: false, aP: false, bP: false, aim: null, down: false, press: false, touch: false });

export class Mission {
  constructor(id, def, o = {}) {
    this.id = id; this.def = def; this.kind = def.kind;
    this.r = rng(o.seed ?? hashStr(id));
    const d = DIFFICULTY[o.difficulty] || DIFFICULTY.normal, ease = Math.min(T.retryEaseMax, (o.tries || 0) * T.retryEase);
    this.hurt = d.hurt * (1 - ease); this.timeK = d.time * (1 + ease); this.gain = d.gain * (1 + ease * 0.6); this.assist = d.assist * (1 + ease);
    this.god = !!o.god;
    this.t = 0; this.state = 'play'; this.why = ''; this.progress = 0; this.bonus = 0; this.quality = 1;
    this.events = []; this.cued = new Set(); this.aidT = 0; this.limit = def.time ? def.time * this.timeK : 0;
    this.botT = 0; this.sel = null; this.idle = 0; this.stats = {};
  }
  get over() { return this.state !== 'play'; }
  get left() { return this.limit ? Math.max(0, this.limit - this.t) : 0; }
  get boost() { return this.gain * (this.aidT > 0 ? 1.35 : 1); }

  emit(type, data = {}) { if (this.events.length < 200) this.events.push({ type, ...data }); }
  say(text, tone = '') { this.emit('note', { text, tone }); }
  bark(g) { this.emit('bark', { g }); }
  sfx(n, v = 1, r = 1) { this.emit('sfx', { n, v, r }); }
  deny(text) { this.emit('deny', { text }); return false; }
  cue(name) { if (!this.cued.has(name)) { this.cued.add(name); this.emit('cue', { name }); } }
  count(k, n = 1) { this.stats[k] = (this.stats[k] || 0) + n; }
  good(n = 50, text) { this.bonus += n; this.emit('deed', { n, text }); }

  setProgress(p) {
    this.progress = clamp(p, 0, 1);
    if (this.progress >= 0.5) this.cue('half');
    if (this.progress >= 0.8) this.cue('late');
  }
  win(q = this.quality) {
    if (this.over) return;
    this.quality = clamp(q, 0, 1); this.setProgress(1); this.state = 'won';
    this.stars = this.quality >= 0.8 ? 3 : this.quality >= 0.45 ? 2 : 1;
    const par = this.def.par || 90, fast = clamp(1.5 - this.t / par, 0, 1);
    this.score = Math.round(T.scoreBase + T.scoreStar * this.stars + T.scoreTimeMax * fast + Math.min(1500, this.bonus));
    this.emit('won', { stars: this.stars, score: this.score });
  }
  lose(why) {
    if (this.over) return;
    if (this.god) { this.win(0.5); return; }
    this.state = 'lost'; this.why = why; this.emit('lost', { why });
  }
  timeout() { this.lose(this.def.late || 'Time ran out.'); }

  step(dt, inp = IDLE) {
    if (this.over) return;
    if (!this.t) this.cue('start');
    this.t += dt; this.idle += dt; this.aidT = Math.max(0, this.aidT - dt);
    if (inp.a || inp.b || inp.down || Math.abs(inp.x) + Math.abs(inp.y) > 0.1) this.idle = 0;
    this.tick(dt, inp);
    if (!this.over && this.limit && this.t >= this.limit) this.timeout();
  }
  tick() {}
  // Discrete commands from the panel and selections in the world.
  act(id, arg) { if (this.over) return false; this.idle = 0; return this.command(id, arg) !== false; }
  command() { return false; }
  pick(id) { if (this.over) return false; this.idle = 0; return this.select(id) !== false; }
  select(id) { this.sel = id; }
  // Help from another crew.
  aid(k = 1) { if (this.over) return; this.aidT = T.aidS * k; if (this.limit) this.limit += 5 * k; this.onAid(k); this.emit('aid'); }
  onAid() {}

  // Autopilot for tests, demonstrations and the trailer.
  drive(dt) { return this.over ? IDLE : (this.think(dt) || IDLE); }
  think() {}
  ready(dt, every = 0.8) { this.botT -= dt; if (this.botT > 0) return false; this.botT = every; return true; }

  // { goal, meters: [{label, v, text, tone, mark}], stats: [[label, value]], actions: [{id, label, sub, off, tone, key, arg}], info, hint }
  hud() { return { goal: this.def.goal, meters: [], stats: [], actions: [] }; }
  // Selectable things in the world: [{id, x, y, z, r, tone, icon, bar, on}]
  marks() { return []; }
  // Where this player is, for other crews in the same mission.
  pose() { return { x: 0, y: 0, z: 0, yaw: 0 }; }
  summary() { return Object.entries(this.stats); }
}

export const meter = (label, v, text, tone = '', mark) => ({ label, v: clamp(v, 0, 1), text: text ?? `${Math.round(clamp(v, 0, 1) * 100)}%`, tone, mark });
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const num = n => Math.round(n).toLocaleString('en-US');
