// Engineering: fit parts to meet several requirements at once, balance counter-rotating
// plates, and route conduits through a hull.
import { Mission, meter, clock, IDLE } from './base.js';
import { clamp, wrap } from '../util.js';

// Choose one part per slot so that every gauge lands inside its range.
export class Outfit extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.k = 0; this.hist = []; this.moves = 0; this.stats = { 'Designs approved': 0, Changes: 0 }; this.load();
  }
  load() {
    this.bp = this.def.plans[this.k]; this.pickd = this.bp.slots.map(() => 0); this.sel = 0; this.hist = [];
    this.sol = this.solve();
  }
  totals(p = this.pickd) { const t = {}; for (const g in this.bp.need) t[g] = 0; this.bp.slots.forEach((s, i) => { for (const g in s[1][p[i]][1]) t[g] = (t[g] || 0) + s[1][p[i]][1][g]; }); return t; }
  range(g) { const [lo, hi] = this.bp.need[g], e = this.assist > 1.2 ? 1 : 0; return [lo === null ? -Infinity : lo - e, hi === null ? Infinity : hi + e]; }
  ok(g, v) { const [lo, hi] = this.range(g); return v >= lo && v <= hi; }
  met(p) { const t = this.totals(p); return Object.keys(this.bp.need).filter(g => this.ok(g, t[g])).length; }
  solve() {
    const S = this.bp.slots, n = Object.keys(this.bp.need).length; let best = null, bc = 1e9;
    const rec = (i, p) => { if (i === S.length) { if (this.met(p) === n) { const c = p.reduce((a, b) => a + (b ? 1 : 0), 0); if (c < bc) { bc = c; best = [...p]; } } return; } for (let j = 0; j < S[i][1].length; j++) { p[i] = j; rec(i + 1, p); } };
    rec(0, []); return best;
  }
  select(i) { this.sel = i; this.sfx('click'); }
  command(id, arg) {
    if (id === 'fit') { if (this.pickd[this.sel] === arg) return false; this.hist.push([...this.pickd]); this.pickd[this.sel] = arg; this.moves++; this.count('Changes'); this.sfx('clunk'); this.emit('fit', { i: this.sel }); return; }
    if (id === 'undo') { if (!this.hist.length) return this.deny('Nothing to undo.'); this.pickd = this.hist.pop(); this.sfx('click'); return; }
    if (id === 'test') {
      const n = Object.keys(this.bp.need).length;
      if (this.met() < n) { const t = this.totals(), g = Object.keys(this.bp.need).find(g => !this.ok(g, t[g])); this.fails = (this.fails || 0) + 1; return this.deny(`${g} is ${t[g] < this.range(g)[0] ? 'too low' : 'too high'}.`); }
      this.count('Designs approved'); this.good(150); this.sfx('fanfare'); this.emit('approved', { k: this.k }); if (this.bp.done) this.say(this.bp.done, 'good');
      this.par = (this.par || 0) + this.sol.filter(Boolean).length; this.k++;
      this.setProgress(Math.min(0.999, this.k / this.def.plans.length));
      if (this.k >= this.def.plans.length) { this.k--; return this.win(1.2 - (this.moves - this.par) * 0.05 - (this.fails || 0) * 0.05); }
      this.load(); return;
    }
    return false;
  }
  onAid() { const i = this.sol.findIndex((v, i) => v !== this.pickd[i]); if (i >= 0) { this.pickd[i] = this.sol[i]; this.emit('fit', { i }); } }
  hud() {
    const t = this.totals(), S = this.bp.slots[this.sel], n = Object.keys(this.bp.need).length;
    const fx = e => Object.entries(e).map(([g, v]) => `${v > 0 ? '+' : '−'}${Math.abs(v)} ${g}`).join(' ') || 'No effect';
    return { goal: this.def.goal, info: { title: `${this.bp.name}${this.def.plans.length > 1 ? ` (${this.k + 1}/${this.def.plans.length})` : ''}`, text: this.bp.text },
      goals: Object.keys(this.bp.need).map(g => { const [lo, hi] = this.range(g), top = Math.max(10, (isFinite(hi) ? hi : lo) * 1.5), m = meter(g, t[g] / top, `${t[g]} ${this.ok(g, t[g]) ? '✓' : t[g] < lo ? '▲' : '▼'} (${!isFinite(lo) ? `≤${hi}` : !isFinite(hi) ? `≥${lo}` : `${lo}–${hi}`})`, this.ok(g, t[g]) ? 'good' : 'bad'); m.band = [clamp((isFinite(lo) ? lo : 0) / top, 0, 1), clamp((isFinite(hi) ? hi : top) / top, 0, 1)]; return m; }),
      tabs: this.bp.slots.map((s, i) => ({ id: i, label: s[0], sub: s[1][this.pickd[i]][0], on: i === this.sel })), meters: [], stats: this.limit ? [['Time', clock(this.left)]] : [],
      actions: [...S[1].map(([name, e], j) => ({ id: 'fit', arg: j, label: name, sub: fx(e), on: this.pickd[this.sel] === j })), { id: 'undo', label: 'Undo', off: !this.hist.length, group: 'u' }, { id: 'test', label: this.def.test || 'Approve design', sub: `${this.met()}/${n} requirements met`, tone: 'main', group: 'u' }] };
  }
  think(dt) {
    if (!this.ready(dt, 0.9)) return;
    const i = this.sol.findIndex((v, i) => v !== this.pickd[i]);
    if (i < 0) return void this.act('test');
    if (this.sel !== i) { this.sel = i; this.botT = 0.4; return; }
    this.act('fit', this.sol[i]);
  }
}

// Turn nested rings until their notches line up, against the drag of their neighbours.
export class Rings extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.k = 0; this.controls = { stick: 'x', a: 'Seat plate', b: 'Next ring', aim: false, drag: 'x' }; this.stats = { 'Plates seated': 0 }; this.load();
  }
  load() {
    const n = this.def.stages[this.k];
    this.rings = Array.from({ length: n }, (_, i) => ({ i, a: this.r.range(1, 5.2), goal: 0, drift: (i % 2 ? -1 : 1) * (0.15 + this.k * 0.08) * (this.def.drift ?? 1), done: false }));
    this.sel = 0;
  }
  get tol() { return 0.16 * Math.sqrt(this.assist); }
  select(i) { if (this.rings[i] && !this.rings[i].done) { this.sel = i; this.sfx('click'); } }
  command(id) {
    if (id === 'next') { for (let j = 1; j <= this.rings.length; j++) { const i = (this.sel + j) % this.rings.length; if (!this.rings[i].done) { this.sel = i; break; } } this.sfx('click'); return; }
    if (id !== 'seat') return false;
    const r = this.rings[this.sel];
    if (Math.abs(wrap(r.a - r.goal)) > this.tol) { this.miss = (this.miss || 0) + 1; r.a += 0.6; this.emit('jam'); return this.deny('It jammed. Line the notch up with the mark.'); }
    r.done = true; r.a = r.goal; this.count('Plates seated'); this.good(50); this.sfx('clunk', 1, this.sel); this.emit('seat', { i: r.i });
    const tot = this.def.stages.reduce((a, b) => a + b, 0); this.setProgress(Math.min(0.999, this.stats['Plates seated'] / tot));
    if (this.rings.every(q => q.done)) { this.k++; if (this.k >= this.def.stages.length) return this.win(1.1 - (this.miss || 0) * 0.1); this.say(this.def.between || 'Stage clear. Next assembly.', 'good'); this.sfx('chime'); this.load(); }
    else this.command('next');
  }
  tick(dt, inp) {
    const r = this.rings[this.sel];
    for (const q of this.rings) if (!q.done) q.a = wrap(q.a + q.drift * dt / this.assist * (q === r ? 0.5 : 1));
    if (r && !r.done && inp.x) { r.a = wrap(r.a - inp.x * 2.2 * dt); const nb = this.rings[this.sel + 1]; if (nb && !nb.done) nb.a = wrap(nb.a + inp.x * 0.5 * dt); this.turn = (this.turn || 0) + Math.abs(inp.x) * dt; if (this.turn > 0.15) { this.turn = 0; this.sfx('ratchet', 0.5); } }
    if (inp.aP) this.act('seat'); if (inp.bP) this.act('next');
  }
  hud() {
    const r = this.rings[this.sel], e = Math.abs(wrap(r.a - r.goal));
    return { goal: this.def.goal, info: { title: `Assembly ${Math.min(this.k + 1, this.def.stages.length)} of ${this.def.stages.length}`, text: this.def.tip }, meters: [meter('Alignment', 1 - e / Math.PI, e < this.tol ? 'Aligned' : `${Math.round(e * 57)}° off`, e < this.tol ? 'good' : 'cool')],
      stats: [['Seated', this.stats['Plates seated']], ...(this.limit ? [['Time', clock(this.left)]] : [])], actions: [{ id: 'seat', label: 'Seat plate', tone: 'main', key: 'a' }, { id: 'next', label: 'Next ring', key: 'b' }] };
  }
  think() { const r = this.rings[this.sel], e = wrap(r.goal - r.a); return { ...IDLE, x: clamp(-e * 4, -1, 1), aP: Math.abs(e) < this.tol * 0.5 }; }
}

// Lay conduits across a grid from sources to outlets without crossing, with required bends.
export class Route extends Mission {
  constructor(id, def, o) {
    super(id, def, o);
    this.k = 0; this.stats = { 'Conduits laid': 0, Resets: 0 }; this.controls = { stick: true, a: null, b: null, paint: true }; this.load();
  }
  load() {
    const L = this.def.levels[this.k]; this.W = L.w; this.H = L.h; this.block = new Set(L.block || []); this.bends = L.bends || 0;
    this.lines = L.lines.map(([a, b, sol], i) => ({ i, a, b, sol, path: [a], done: false }));
    this.sel = 0;
  }
  xy(c) { return [c % this.W, Math.floor(c / this.W)]; }
  adj(a, b) { const [x, y] = this.xy(a), [u, v] = this.xy(b); return Math.abs(x - u) + Math.abs(y - v) === 1; }
  owner(c) { return this.lines.find(l => l.path.includes(c) || l.b === c); }
  turns(p) { let n = 0; for (let i = 2; i < p.length; i++) if (p[i] - p[i - 1] !== p[i - 1] - p[i - 2]) n++; return n; }
  select(c) {
    if (c < 0 || c >= this.W * this.H) return false;
    const own = this.owner(c); let l = this.lines[this.sel];
    if (own && own.path.includes(c)) { this.sel = own.i; own.path = own.path.slice(0, own.path.indexOf(c) + 1); own.done = false; this.sfx('click'); return; }
    if (own && own !== l && !this.adj(l.path[l.path.length - 1], c)) { this.sel = own.i; this.sfx('click'); return; }
    if (l.done) { const n = this.lines.find(q => !q.done && this.adj(q.path[q.path.length - 1], c)); if (!n) return this.deny('Pick another conduit.'); l = n; this.sel = n.i; }
    // Walk toward the chosen cell one step at a time.
    let moved = false;
    for (let g = 0; g < 20; g++) {
      const h = l.path[l.path.length - 1]; if (h === c || l.done) break;
      const [x, y] = this.xy(h), [u, v] = this.xy(c);
      const opts = []; if (u !== x) opts.push(h + Math.sign(u - x)); if (v !== y) opts.push(h + Math.sign(v - y) * this.W);
      if (Math.abs(v - y) > Math.abs(u - x)) opts.reverse();
      const nx = opts.find(n => !this.block.has(n) && (!this.owner(n) || (this.owner(n) === l && n === l.b)));
      if (nx === undefined) break;
      if (nx === l.b && this.turns([...l.path, nx]) < this.bends) { if (!moved) return this.deny(`Too straight. Each conduit needs at least ${this.bends} bends.`); break; }
      l.path.push(nx); moved = true;
      if (nx === l.b) { l.done = true; this.count('Conduits laid'); this.good(60); this.sfx('lock', 1, l.i); this.emit('laid', { i: l.i }); const n = this.lines.find(q => !q.done); if (n) this.sel = n.i; }
    }
    if (!moved) return this.deny('Blocked.');
    this.sfx('ratchet'); this.check();
  }
  check() {
    const f = (this.k + this.lines.filter(l => l.done).length / this.lines.length) / this.def.levels.length; this.setProgress(Math.min(0.999, f));
    if (this.lines.every(l => l.done)) { this.k++; if (this.k >= this.def.levels.length) { this.k--; return this.win(1.1 - this.stats.Resets * 0.1 - (this.hints || 0) * 0.2); } this.say('Section complete.', 'good'); this.sfx('chime'); this.load(); this.emit('level'); }
  }
  command(id, arg) {
    if (id === 'line') { this.sel = arg; this.sfx('click'); return; }
    if (id === 'clear') { const l = this.lines[this.sel]; l.path = [l.a]; l.done = false; this.count('Resets'); this.sfx('click'); return; }
    if (id === 'hint') return this.hint();
    if (id === 'step') { const l = this.lines[this.sel], h = l.path[l.path.length - 1], [x, y] = this.xy(h), [dx, dy] = arg; if (x + dx < 0 || x + dx >= this.W || y + dy < 0 || y + dy >= this.H) return false; return this.select(h + dx + dy * this.W); }
    return false;
  }
  hint() {
    const l = this.lines.find(q => !q.done); if (!l) return false; this.hints = (this.hints || 0) + 1;
    for (const q of this.lines) if (q !== l && q.path.some(c => l.sol.includes(c))) { q.path = [q.a]; q.done = false; }
    l.path = [...l.sol]; l.done = true; this.sfx('lock'); const n = this.lines.find(q => !q.done); if (n) this.sel = n.i; this.check();
  }
  onAid() { this.hint(); this.hints--; }
  tick(dt, inp) {
    this.rep = (this.rep || 0) - dt; const ax = Math.abs(inp.x) > 0.5 ? Math.sign(inp.x) : 0, ay = Math.abs(inp.y) > 0.5 ? -Math.sign(inp.y) : 0;
    if (!ax && !ay) this.rep = 0; else if (this.rep <= 0) { this.rep = 0.18; this.act('step', ax ? [ax, 0] : [0, ay]); }
    if (inp.bP) this.act('line', (this.sel + 1) % this.lines.length);
  }
  hud() {
    const l = this.lines[this.sel], names = this.def.names || ['Conduit'];
    return { goal: this.def.goal, info: { title: `Section ${this.k + 1} of ${this.def.levels.length}`, text: `${this.def.tip}${this.bends ? ` Bends: ${this.turns(l.path)}/${this.bends}.` : ''}` },
      tabs: this.lines.map(q => ({ id: q.i, act: 'line', swatch: q.i, label: `${'①②③④⑤'[q.i]} ${names[q.i % names.length]}`, sub: q.done ? '✓ Laid' : '', on: q.i === this.sel })),
      meters: [meter('Fitted out', this.progress, null, 'gold')], stats: [], actions: [{ id: 'clear', label: 'Clear this one', group: 'r' }, { id: 'hint', label: 'Ask Argus', sub: 'Lays one for you', group: 'r' }] };
  }
  think(dt) {
    if (!this.ready(dt, 0.25)) return;
    const l = this.lines.find(q => !q.done); if (!l) return; this.sel = l.i;
    if (l.path.some((c, i) => c !== l.sol[i])) l.path = [l.a];
    this.select(l.sol[l.path.length]);
  }
}
