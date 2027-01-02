// Looking closely: sorting contacts, tracking a mover, searching a field, and following leads.
import { Mission, meter, clock, IDLE } from './base.js';
import { T } from '../tuning.js';
import { clamp, damp } from '../util.js';

// Contacts drift through. Each shows traits; the rule says which bin it belongs in.
export class Sort extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.list = []; this.n = 0; this.right = 0; this.wrong = 0; this.spawnT = 0.5; this.streak = 0; this.made = 0; this.stats = { Correct: 0, Mistakes: 0, 'Best streak': 0 };
    this.order = Array.from({ length: def.n }, (_, i) => i);
  }
  make() {
    const i = this.made++, last = i === this.def.n - 1 && this.def.final;
    const kind = last ? this.def.final : this.r.pick(this.def.kinds);
    const lane = i % 3;
    this.list.push({ i, kind, x: -1, y: (lane - 1) * 0.5 + this.r.range(-0.12, 0.12), sp: (this.def.sp || 0.11) * (kind.sp || 1) / this.timeK, seed: this.r() });
  }
  get cur() { return this.list[0]; }
  select(i) { const k = this.list.findIndex(c => c.i === i); if (k < 0) return false; this.list.unshift(this.list.splice(k, 1)[0]); this.sfx('click'); }
  command(id, arg) {
    if (id !== 'bin') return false; const c = this.cur; if (!c) return this.deny('Nothing on the scope.');
    this.list.shift(); this.n++;
    if (c.kind.bin === arg) { this.right++; this.streak++; this.count('Correct'); this.stats['Best streak'] = Math.max(this.stats['Best streak'], this.streak); this.good(30 + this.streak * 5); this.sfx('good', 1, this.streak); this.emit('sorted', { c, ok: true }); if (c.kind.note) this.say(c.kind.note, 'good'); }
    else this.miss(c, c.kind.why || 'Wrong call.');
    this.check();
  }
  miss(c, why) { this.wrong++; this.streak = 0; this.count('Mistakes'); this.sfx('bad'); this.say(why, 'bad'); this.emit('sorted', { c, ok: false }); if (c.kind === this.def.final) { this.made--; this.n--; } }
  check() {
    if (this.wrong > Math.round((this.def.misses || 4) * this.assist)) return this.lose(this.def.fail || 'Too many wrong calls.');
    this.setProgress(Math.min(0.999, this.n / this.def.n));
    if (this.n >= this.def.n) this.win(1.1 - this.wrong * 0.2);
  }
  tick(dt) {
    this.spawnT -= dt;
    if (this.spawnT <= 0 && this.made < this.def.n && this.list.length < 4 && !(this.def.final && this.made === this.def.n - 1 && this.list.length)) { this.make(); this.spawnT = this.def.every || 2.6; this.sfx('ping', 0.5); }
    for (const c of [...this.list]) { c.x += c.sp * dt; if (c.x > 1) { this.list.splice(this.list.indexOf(c), 1); this.n++; this.miss(c, 'One slipped past.'); this.check(); if (this.over) return; } }
  }
  onAid() { this.wrong = Math.max(0, this.wrong - 1); }
  hud() {
    const c = this.cur;
    return { goal: this.def.goal, info: c ? { title: c.kind.name, text: c.kind.text } : { title: 'Watching…', text: this.def.tip },
      meters: [meter('Sorted', this.n / this.def.n, `${this.n}/${this.def.n}`, 'gold')], stats: [['Mistakes', `${this.wrong}/${Math.round((this.def.misses || 4) * this.assist)}`], ['Streak', this.streak]],
      actions: this.def.bins.map(([label, sub], i) => ({ id: 'bin', arg: i, label, sub, off: !c })) };
  }
  marks() { return this.list.map((c, k) => ({ id: c.i, x: c.x, y: c.y, z: 0, icon: 'ring', tone: k ? 'dim' : 'gold', on: !k, nopick: !k })); }
  think(dt) { if (this.cur && this.cur.x > -0.8 && this.ready(dt, 1.1)) this.act('bin', this.cur.kind.bin); }
}

// Predict where a mover will next appear from its past fixes.
export class Track extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.fixes = []; this.k = 0; this.cx = 0; this.cy = 0; this.errs = []; this.tries = 0; this.reveal = 0;
    this.controls = { stick: true, a: 'Observe', b: null, aim: true, click: true };
    this.ph = this.r.range(0, 3); this.stats = { Observations: 0 };
    for (let i = 0; i < 3; i++) this.fixes.push(this.truth(this.k++));
  }
  truth(k) {
    // A decelerating inbound path.
    const u = 1 - Math.exp(-k * 0.16), a = this.ph;
    const x = -0.85 + 1.5 * u, y = 0.6 * Math.cos(u * 2.2 + a * 0.2) - 0.1 + 0.25 * Math.sin(a);
    return [x, clamp(y, -0.8, 0.8)];
  }
  get tol() { return 0.13 * Math.sqrt(this.assist); }
  command(id) { if (id === 'look') return this.look(); return false; }
  look() {
    if (this.reveal > 0) return false;
    const [x, y] = this.truth(this.k), e = Math.hypot(x - this.cx, y - this.cy); this.count('Observations'); this.guess = [this.cx, this.cy];
    if (e < this.tol) { this.errs.push(e); this.fixes.push([x, y]); this.k++; this.tries = 0; this.good(60); this.sfx('lock', 1, this.k); this.emit('found', { x, y }); this.reveal = T.scanRevealS; if (this.def.notes?.[this.errs.length - 1]) this.say(this.def.notes[this.errs.length - 1]); }
    else { this.tries++; this.miss = (this.miss || 0) + 1; this.sfx('bad'); this.emit('nofind', { x: this.cx, y: this.cy }); this.hint = [x - this.cx, y - this.cy]; this.say(e < this.tol * 2.5 ? 'Close. A faint return just off the mark.' : 'Empty sky. Follow the trend of the earlier fixes.', 'bad'); if (this.miss > 6 * this.assist) return this.lose('The trail went cold. Each step is a little shorter than the one before.'); }
    const n = this.def.n; this.setProgress(Math.min(0.999, this.errs.length / n));
    if (this.errs.length >= n) { const a = this.errs.reduce((s, v) => s + v, 0) / n; this.win(1.15 - a / this.tol * 0.6 - (this.miss || 0) * 0.1); }
  }
  tick(dt, inp) {
    this.reveal -= dt;
    if (inp.aim) { this.cx = inp.aim.x; this.cy = inp.aim.y; } else { this.cx = clamp(this.cx + inp.x * dt, -1, 1); this.cy = clamp(this.cy + inp.y * dt, -1, 1); }
    if (inp.aP || inp.press) this.look();
  }
  onAid() { this.miss = Math.max(0, (this.miss || 0) - 2); }
  hud() { return { goal: this.def.goal, info: { title: `Fix ${Math.min(this.errs.length + 1, this.def.n)} of ${this.def.n}`, text: this.def.tip }, meters: [meter('Track', this.errs.length / this.def.n, `${this.errs.length}/${this.def.n}`, 'gold')], stats: [['Misses', `${this.miss || 0}/${Math.floor(6 * this.assist)}`]], actions: [{ id: 'look', label: 'Observe here', tone: 'main', key: 'a' }] }; }
  think(dt) { const [x, y] = this.truth(this.k); this.bx = damp(this.bx || 0, x, 5, dt); this.by = damp(this.by || 0, y, 5, dt); return { ...IDLE, aim: { x: this.bx, y: this.by }, aP: Math.hypot(this.bx - x, this.by - y) < 0.02 && this.reveal <= 0 && this.ready(dt, 1) }; }
}

// Hidden things in a field. Sweeping gives a warm/cold reading; a probe confirms.
export class Search extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.cx = 0; this.cy = 0; this.found = 0; this.probes = []; this.sig = 0; this.cd = 0; this.miss = 0; this.lockT = 0;
    this.controls = { stick: true, a: def.a || 'Probe', b: null, aim: true, click: true };
    this.items = def.items.map((it, i) => { let x, y, k = 0; do { x = this.r.range(-0.8, 0.8); y = this.r.range(-0.7, 0.7); } while (k++ < 50 && (this.placed || []).some(p => Math.hypot(p[0] - x, p[1] - y) < 0.45)); (this.placed ||= []).push([x, y]); return { i, x, y, name: it[0], text: it[1], got: false }; });
    this.decoys = Array.from({ length: def.decoys || 3 }, () => ({ x: this.r.range(-0.85, 0.85), y: this.r.range(-0.75, 0.75) }));
    this.stats = { Found: 0, 'False leads': 0 }; this.last = null;
  }
  get tol() { return T.scanTol * Math.sqrt(this.assist); }
  command(id) { if (id === 'probe') return this.probe(); return false; }
  probe() {
    if (this.cd > 0) return false; this.cd = T.scanProbeCdS;
    const it = this.items.find(i => !i.got && Math.hypot(i.x - this.cx, i.y - this.cy) < this.tol);
    if (it) { it.got = true; this.found++; this.last = it; this.count('Found'); this.good(60); this.sfx('found', 1, this.found); this.emit('found', { x: it.x, y: it.y }); if (this.def.bark) this.bark(this.def.bark); }
    else {
      const dc = this.decoys.findIndex(i => Math.hypot(i.x - this.cx, i.y - this.cy) < this.tol);
      if (dc >= 0) { this.decoys.splice(dc, 1); this.say(this.r.pick(this.def.duds || ['Nothing useful.'])); }
      this.miss++; this.count('False leads'); this.probes.push([this.cx, this.cy, this.sig]); if (this.probes.length > 12) this.probes.shift(); this.sfx('bad', 0.6); this.emit('nofind', { x: this.cx, y: this.cy });
      if (this.def.missBark && this.miss % 3 === 0) this.bark(this.def.missBark);
      if (this.limit) this.limit = Math.max(this.t + 0.01, this.limit - T.scanMissCostS);
    }
    this.setProgress(Math.min(0.999, this.found / this.items.length));
    if (this.found >= this.items.length) this.win(1.1 - this.miss * 0.07);
  }
  tick(dt, inp) {
    this.cd -= dt;
    if (inp.aim) { this.cx = damp(this.cx, inp.aim.x, 16, dt); this.cy = damp(this.cy, inp.aim.y, 16, dt); } else { this.cx = clamp(this.cx + inp.x * 1.2 * dt, -1, 1); this.cy = clamp(this.cy + inp.y * 1.2 * dt, -1, 1); }
    let s = 0; for (const i of this.items) if (!i.got) s = Math.max(s, 1 - Math.hypot(i.x - this.cx, i.y - this.cy) / 0.7);
    for (const i of this.decoys) s = Math.max(s, 0.6 - Math.hypot(i.x - this.cx, i.y - this.cy) / 0.5);
    this.sig = damp(this.sig, clamp(s, 0, 1), 12, dt);
    this.beep = (this.beep || 0) - dt; if (this.beep <= 0 && this.sig > 0.15) { this.beep = 0.7 - this.sig * 0.55; this.sfx('beep', 0.5, this.sig * 8); }
    if (inp.aP || inp.press) { if (inp.aim) { this.cx = inp.aim.x; this.cy = inp.aim.y; } this.probe(); }
  }
  hud() { return { goal: this.def.goal, info: this.last ? { title: this.last.name, text: this.last.text } : { title: this.def.title || 'Search', text: this.def.tip },
    meters: [meter('Signal', this.sig, this.sig > 0.78 ? 'Right here' : this.sig > 0.45 ? 'Warm' : this.sig > 0.15 ? 'Faint' : 'Cold', this.sig > 0.78 ? 'good' : 'cool'), meter('Found', this.found / this.items.length, `${this.found}/${this.items.length}`, 'gold')],
    stats: this.limit ? [['Time', clock(this.left)]] : [], actions: [{ id: 'probe', label: this.controls.a, tone: 'main', key: 'a' }] }; }
  think(dt) { const it = this.items.find(i => !i.got); if (!it) return; this.bx = damp(this.bx || 0, it.x, 3, dt); this.by = damp(this.by || 0, it.y, 3, dt); return { ...IDLE, aim: { x: this.bx, y: this.by }, aP: Math.hypot(this.bx - it.x, this.by - it.y) < 0.03 && this.ready(dt, 1.2) }; }
}

// A web of leads. Opening one costs insight and reveals its neighbours; some leads are noise,
// and the key insight needs its supporting leads first.
export class Leads extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.L = def.leads.map(([name, x, y, cost, text, req = [], kind = ''], i) => ({ i, name, x, y, cost, text, req, kind, open: false }));
    this.pts = def.pts + Math.round((this.gain - 1) * 10); this.sel = 0; this.stats = { 'Leads followed': 0 }; this.last = null; this.busy = 0;
    this.key = this.L.find(l => l.kind === 'key');
  }
  seen(l) { return !l.req.length || l.req.some(r => this.L[r].open); }
  can(l) { return !l.open && this.seen(l) && (l.kind !== 'key' || l.req.every(r => this.L[r].open)); }
  select(i) { if (!this.L[i] || !this.seen(this.L[i])) return false; if (this.sel === i && this.can(this.L[i])) return this.command('open'); this.sel = i; this.sfx('click'); }
  command(id, arg) {
    if (id === 'rest') { if (this.rests >= 3) return this.deny('No time left to rest.'); this.rests = (this.rests || 0) + 1; this.pts += 3; this.sfx('page'); this.say('You step back and think. +3 insight.'); return; }
    if (id === 'go') { this.sel = arg; id = 'open'; }
    if (id !== 'open') return false;
    const l = this.L[this.sel];
    if (!this.can(l)) return this.deny(l.open ? 'Already followed.' : 'Follow the supporting leads first.');
    if (l.cost > this.pts) return this.deny('Not enough insight. Step back and think.');
    this.pts -= l.cost; l.open = true; this.last = l; this.count('Leads followed');
    if (l.kind === 'bonus') this.pts += 4;
    this.sfx(l.kind === 'dud' ? 'bad' : 'found', 1, this.stats['Leads followed']); this.emit('lead', { i: l.i, kind: l.kind });
    if (l.kind !== 'dud') this.good(40);
    const need = this.closure(this.key), got = need.filter(i => this.L[i].open).length;
    this.setProgress(Math.min(0.999, got / need.length));
    if (l === this.key) return this.win(0.7 + this.pts * 0.08 - (this.rests || 0) * 0.25);
    const nx = this.L.find(q => this.can(q)); if (nx) this.sel = nx.i;
    if (this.rests >= 3 && !this.L.some(q => this.can(q) && q.cost <= this.pts)) this.lose('Too many dead ends. Follow the leads that bear on the question.');
  }
  closure(l, s = new Set()) { for (const r of l.req) { if (!s.has(r)) { s.add(r); this.closure(this.L[r], s); } } return [...s]; }
  onAid() { this.pts += 2; }
  hud() {
    const l = this.L[this.sel], open = this.L.filter(q => this.can(q));
    return { goal: this.def.goal, info: { title: this.last ? this.last.name : 'Where to begin?', text: this.last ? this.last.text : this.def.tip },
      meters: [meter('Understanding', this.progress, null, 'gold')], stats: [['Insight', this.pts]],
      actions: [...open.map(q => ({ id: 'go', arg: q.i, label: q.name, sub: `${q.cost} insight${q.kind === 'key' ? ' · the answer' : ''}`, off: q.cost > this.pts, tone: q.kind === 'key' ? 'main' : '', on: q.i === l.i })), { id: 'rest', label: 'Step back', sub: `+3 insight · ${3 - (this.rests || 0)} left`, off: this.rests >= 3 }] };
  }
  marks() { return this.L.filter(l => this.seen(l)).map(l => ({ id: l.i, x: l.x, y: l.y, z: 0, icon: l.open ? (l.kind === 'dud' ? 'x' : 'check') : l.kind === 'key' ? 'crown' : 'diamond', tone: l.open ? (l.kind === 'dud' ? 'dim' : 'good') : l.kind === 'key' ? 'gold' : '', on: l.i === this.sel })); }
  think(dt) {
    if (!this.ready(dt, 1)) return;
    const need = new Set([...this.closure(this.key), this.key.i]);
    const l = this.L.find(q => this.can(q) && (need.has(q.i) || q.kind === 'bonus'));
    if (!l) return; if (l.cost > this.pts) this.act('rest'); else this.act('go', l.i);
  }
}
