// Conversations and research sessions.
import { T } from './tuning.js';
import { Sim, lineTime } from './sim.js';
import { clamp, damp, wrap } from './util.js';

class Script extends Sim {
  constructor(b, o) { super(b, o); this.manualLines = true; this.endDelay = 0.3; this.auto = !!o.auto; this.cur = null; this.age = 0; this.hold = 0; }
  show(l) { this.cur = l; this.age = 0; this.dur = this.quick ? 0.05 : lineTime(l.text) + 0.8; if (l.title) this.intel++; this.emit('line', { line: l, dur: this.dur, talk: true }); }
  wantsNext(dt, I) {
    this.age += dt;
    if (I.c) { this.hold += dt; if (this.hold > T.skipHoldS) return 'skip'; } else this.hold = 0;
    const pressed = this.take('a') || this.take('b'); this.take('c');
    return (pressed && this.age > 0.12) || ((this.auto || this.quick) && (this.narr && this.cur ? this.age > 0.3 && this.narr.cur === this.cur && this.narr.ready : this.age > this.dur));
  }
  skipAll() { this.intel = this.lines.filter(l => l.title).length; this.said = this.lines.length; this.emit('skipped'); this.win(); }
}

export class Talk extends Script {
  constructor(b, o) { super(b, o); this.i = -1; this.next(); }
  verbs() { return ['Next', '', 'Skip']; }
  next() {
    this.i++;
    if (this.i >= this.lines.length) { this.said = this.lines.length; this.add(50); return this.win(); }
    this.said = this.i + 1; this.progress = this.i / this.lines.length; this.show(this.lines[this.i]);
  }
  step(dt, I) { const w = this.wantsNext(dt, I); if (w === 'skip') this.skipAll(); else if (w) this.next(); }
  flush() {}
  hud() { return { meters: [], info: `${Math.min(this.i + 1, this.lines.length)}/${this.lines.length}`, prompt: '' }; }
}

// Places on the globe: [label, lat, lon]
const EARTH = {
  35: [['Los Angeles', 34, -118], ['Trace the Raft’s orbit: Philippines', 14, 125], ['Trace the orbit: Aleutians', 52, -175], ['The Raft, off Oregon', 44.5, -126]],
  42: [['Port Sherman', 44.6, -124], ['Where the Orthos came from', 57, -153], ['Rife’s uplink, Houston', 30, -95], ['The Raft’s Core', 44, -127]],
};

export class Research extends Script {
  constructor(b, o = {}) {
    super(b, o);
    this.kind = this.p.kind || 'ask';
    // Split the script into topics, each opened by a question or a card.
    const n = this.lines.length, per = Math.max(2, Math.ceil(n / (this.kind === 'earth' ? 4 : 5)));
    this.topics = []; let cur = [];
    const me = { hiro: 'Hiro', yt: 'Y.T.' }[this.pov] || 'Hiro';
    this.lines.forEach((l, i) => {
      const opener = l.title || (l.who === me && /\?/.test(l.text)) || (this.kind === 'brief' && l.who !== me);
      if (cur.length >= per || (cur.length >= Math.ceil(per * 0.6) && opener && n - i > 1)) { this.topics.push(cur); cur = []; }
      cur.push(l);
    });
    if (cur.length) { if (cur.length < 2 && this.topics.length) this.topics[this.topics.length - 1].push(...cur); else this.topics.push(cur); }
    const places = EARTH[o.ch] || EARTH[35];
    this.topics = this.topics.map((lines, i) => {
      const card = lines.find(l => l.title), q = lines.find(l => l.who === me && l.text.includes('?')) || lines.find(l => l.text.includes('?')) || lines[0];
      let label = this.kind === 'earth' ? places[i % places.length][0] : card && (this.kind === 'archive' || !q.text.includes('?')) ? card.title : q.text;
      if (this.kind === 'archive' && card) label = card.title;
      if (label.length > 64) { const s = label.match(/[^.?!]*\?/); label = s && s[0].length < 70 ? s[0].trim() : label.slice(0, 60).replace(/\s\S*$/, '') + '…'; }
      const t = { i, lines, label, done: false };
      if (this.kind === 'earth') { const last = this.topics.length - 1, pl = places[i === last ? 3 : i === 0 ? 0 : 1 + (i - 1) % 2]; [t.label, t.lat, t.lon] = pl; if (i > 2 && i < last) { t.lat -= 12 * i / 2; t.label += ' relay'; } }
      return t;
    });
    // the opening lines play by themselves
    this.open = null; this.k = 0; this.sel = 0; this.lat = 20; this.lon = -60; this.lock = 0;
    this.ordered = this.kind !== 'ask' && this.kind !== 'archive';
    this.begin(this.topics[0], true);
  }
  verbs() { return this.open ? ['Next', '', 'Skip'] : [this.kind === 'earth' ? 'Scan' : 'Ask', '', 'Skip']; }
  get choices() { const left = this.topics.filter(t => !t.done); return this.ordered ? left.slice(0, 1) : left.slice(0, 3); }
  begin(t, silent) { this.open = t; this.k = 0; t.done = true; if (!silent) { this.emit('open', { t }); this.add(50); } this.show(t.lines[0]); this.said++; }
  step(dt, I) {
    const w = this.wantsNext(dt, I);
    if (w === 'skip') return this.skipAll();
    this.progress = Math.min(0.99, this.said / this.lines.length);
    if (this.open) {
      if (!w) return;
      if (++this.k < this.open.lines.length) { this.said++; return this.show(this.open.lines[this.k]); }
      this.open = null; this.cur = null; this.sel = 0; this.age = 0; this.emit('choose');
      if (!this.choices.length) { this.add(200); this.win(); }
      return;
    }
    const ch = this.choices;
    if (this.kind === 'earth') {
      const t = ch[0];
      this.lon = wrap((this.lon + I.x * 70 * dt + (I.dx || 0) * 40) * Math.PI / 180) * 180 / Math.PI; this.lat = clamp(this.lat + I.y * 50 * dt + (I.dy || 0) * 40, -70, 75);
      const dl = wrap((t.lon - this.lon) * Math.PI / 180) * 180 / Math.PI, err = Math.hypot(dl * Math.cos(t.lat * Math.PI / 180), t.lat - this.lat);
      this.err = err; this.near = err < 14;
      if (this.near) { this.lock += dt; if (!I.x && !I.y) { this.lon += dl * Math.min(1, dt * 3); this.lat = damp(this.lat, t.lat, 3, dt); } } else this.lock = 0;
      if ((w && this.near) || this.lock > 1.2 || I.pick >= 0) { this.lock = 0; this.begin(t); } else if (w && !this.auto) this.emit('deny');
      return;
    }
    const nav = I.y < -0.5 || I.x > 0.5 ? 1 : I.y > 0.5 || I.x < -0.5 ? -1 : 0;
    if (nav && nav !== this.nav) { this.sel = (this.sel + nav + ch.length) % ch.length; this.emit('move'); }
    this.nav = nav;
    if (I.pick >= 0 && ch[I.pick]) return this.begin(ch[I.pick]);
    if (w && (this.age > 0.25 || this.quick)) this.begin(ch[Math.min(this.sel, ch.length - 1)]);
  }
  flush() {}
  hud() { return { meters: [], info: `${this.topics.filter(t => t.done).length}/${this.topics.length} ${this.kind === 'earth' ? 'located' : this.kind === 'brief' ? 'points made' : 'files read'}`, prompt: !this.open && this.kind === 'earth' ? (this.near ? 'a:Scan' : 'Turn the globe to find the signal') : '' }; }
}
