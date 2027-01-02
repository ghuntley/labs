// Rules of the playable set pieces (see pieces.js). No drawing here: each trial
// keeps its state, takes moves through act() and reports what happened in `events`.
//
// Nothing can be lost outright. A slip costs marks and eases what follows.
import { T, FEEL } from './tuning.js';
import { rng, BY_ID, SECTORS } from './galaxy.js';
import { PIECES } from './pieces.js';

const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const approach = (v, to, k, dt) => v + (to - v) * (1 - Math.exp(-k * dt));

class Trial {
  constructor(id, { assist = false, misses = 0, seed = 7 } = {}) {
    this.id = id; this.P = PIECES[id]; this.assist = assist; this.misses = misses; this.slips = 0;
    this.R = rng(seed); this.t = 0; this.events = []; this.won = false; this.live = !this.constructor.waits; this.said = new Set(); this.note = '';
    this.helped = false;
  }
  // Targets widen with the assist and, a little, after each slip.
  get ease() { return (this.assist ? T.trialAssistScale : 1) * (FEEL.trialEase ? Math.min(T.trialEaseMaxScale, 1 + this.slips * T.trialEaseScalePerSlip) : 1); }
  emit(type, o = {}) { this.events.push({ type, ...o }); }
  tell(note) { this.note = note; this.emit('note', { note }); }
  say(k, again = false) { if (!this.P.say[k] || (this.said.has(k) && !again)) return; this.said.add(k); this.emit('say', { k }); }
  slip(note, k = 'miss', o = {}) { this.misses++; this.slips++; this.emit('miss', o); this.tell(note); this.say(k, true); }
  hit(note, o = {}) { this.idle = 0; this.emit('hit', o); if (note) this.tell(note); }
  win() { if (this.won) return; this.won = true; this.emit('won'); }
  begin() { if (!this.live) { this.live = true; this.emit('begin'); this.say('start'); } }
  // Stepped finely, so that every frame rate plays alike.
  update(dt) {
    if (this.won || !this.live || dt <= 0) return;
    const n = Math.ceil(dt / T.trialStepSec - 1e-6), h = dt / n;
    for (let i = 0; i < n && !this.won; i++) { this.t += h; this.idle = (this.idle || 0) + h; this.step(h); }
  }
  // Help that arrives unasked after long stillness or repeated slips.
  get stuck() { return !this.won && !this.helped && !this.assist && ((this.idle || 0) > T.trialHintAfterSec || this.slips >= T.trialHintSlips); }
  step() {}
  act(a, v) {
    if (this.won) return false;
    if (a === 'begin') { this.begin(); return true; }
    return this.move(a, v) !== false;
  }
  // Asking for help costs the highest mark; help offered unasked does not.
  hint(free = false) { this.helped = true; if (!free) this.misses = Math.max(this.misses, T.trialCleanSlips + 1); this.aid(); }
  aid() { this.assist = true; this.tell('The way is a little wider now.'); }
}

// ---------------------------------------------------------------- steer the current of history
const GATES = [
  [0.30, 0.17, 'Preserve what is known'], [0.66, 0.15, 'A refuge far from the core'], [0.42, 0.135, 'A world without metals'],
  [0.74, 0.12, 'Science as the only coin'], [0.36, 0.11, 'Faith, then trade'], [0.58, 0.10, 'The Second Empire'],
];
class Plan extends Trial {
  static waits = true;
  constructor(...a) {
    super(...a);
    this.gates = GATES.map(([y, h, name], i) => ({ x: (i + 1) / (GATES.length + 0.4), y, h, name, open: false }));
    this.x = 0; this.y = 0.5; this.to = 0.5; this.dir = 0; this.g = 0; this.back = 0; this.trail = [[0, 0.5]];
  }
  get gate() { return this.gates[this.g]; }
  get speed() { return 1 / (GATES.length + 0.4) / T.planGateSec; }
  half(g) { return Math.min(0.3, g.h * this.ease); }
  // Years of darkness still ahead, falling geometrically with each gate.
  get years() { return this.g >= GATES.length ? 1000 : Math.round(30000 * (1 / 30) ** (this.g / GATES.length) / 100) * 100; }
  get progress() { return this.g / GATES.length; }
  drift() { return this.g < 1 ? 0 : Math.sin(this.x * 23 + this.g) * T.planDriftPerSec * Math.min(1.5, 0.5 + this.g * 0.25) / this.ease; }
  move(a, v) {
    if (a === 'aim') { this.begin(); this.to = clamp(v, 0.04, 0.96); }
    else if (a === 'steer') { if (v) this.begin(); this.dir = Math.sign(v); }
    else return false;
  }
  step(dt) {
    const d = this.drift() * dt;
    this.to = clamp(this.to + this.dir * T.planSteerPerSec * dt + d, 0.04, 0.96);
    this.y = approach(this.y, this.to, T.planFollowK, dt);
    if (this.back > 0) { const s = Math.min(this.back, dt); this.back -= s; this.x -= s * this.speed * 2; while (this.trail.length > 1 && this.trail.at(-1)[0] > this.x) this.trail.pop(); return; }
    this.x += this.speed * dt;
    if (this.x - this.trail.at(-1)[0] > 0.006) this.trail.push([this.x, this.y]);
    const g = this.gate;
    if (g && this.x >= g.x) {
      if (Math.abs(this.y - g.y) <= this.half(g)) {
        g.open = true; this.g++;
        this.hit(this.gate ? `Next: ${this.gate.name}.` : 'The path is open.', { i: this.g - 1 });
        if (this.g === 3) this.say('half');
      } else {
        this.x = g.x; this.back = T.planRewindSec / 2;
        this.slip(`The current ran ${this.y < g.y ? 'above' : 'below'} the passage. Try that stretch again.`, 'miss', { i: this.g });
      }
    }
    if (this.x >= 1) { this.x = 1; this.trail.push([1, this.y]); this.win(); }
  }
  auto() { this.begin(); this.dir = 0; const g = this.gate; if (g) { const from = this.g ? this.gates[this.g - 1].y : 0.5, k = clamp(1 - (g.x - this.x) * (GATES.length + 0.4) * 1.25); this.to = from + (g.y - from) * k * k * (3 - 2 * k); } }
}

// ---------------------------------------------------------------- prune a treaty
// [clause, binds?, what the analysis finds]
export const CLAUSES = [
  ['Both parties cherish the ancient friendship of their peoples.', false, 'Sentiment. It obliges no one.'],
  ['The King of Anacreon alone shall levy taxes in his realm.', true, 'Binding: the revenue is Anacreon\'s.'],
  ['In the spirit of twelve thousand years of shared glory,', false, 'Ornament. Nothing follows from it.'],
  ['Anacreon may, as it sees fit, honour the Emperor\'s wishes.', false, 'A duty owed only at will is no duty.'],
  ['No Imperial fleet shall enter Anacreonian space uninvited.', true, 'Binding: the Empire\'s navy is shut out.'],
  ['The Emperor regards Anacreon with paternal benevolence.', false, 'Goodwill on paper. It compels nothing.'],
  ['Anacreon\'s courts shall be final, with appeal to no other.', true, 'Binding: Imperial law no longer reaches.'],
  ['Mutual esteem shall endure, circumstances permitting.', false, 'A promise with an open door out of it.'],
];
class Logic extends Trial {
  constructor(...a) { super(...a); this.cut = CLAUSES.map(() => 0); this.mark = -1; } // 0 unread, 1 struck, 2 kept
  get empty() { return CLAUSES.filter(c => !c[1]).length; }
  get struck() { return this.cut.filter(c => c === 1).length; }
  get progress() { return this.struck / this.empty; }
  move(a, i) {
    if (a !== 'strike' || !CLAUSES[i] || this.cut[i]) return false;
    const [, binds, why] = CLAUSES[i];
    if (this.mark === i) this.mark = -1;
    if (binds) { this.cut[i] = 2; this.slip(why + ' Keep it.', 'miss', { i }); return; }
    this.cut[i] = 1; this.hit(why, { i });
    if (this.struck === this.empty - 1) this.say('left');
    if (this.struck === this.empty) { this.cut = this.cut.map(c => c || 2); this.win(); }
  }
  aid() { this.mark = CLAUSES.findIndex((c, i) => !c[1] && !this.cut[i]); this.tell('The marked clause binds no one.'); }
  auto() { this.act('strike', CLAUSES.findIndex((c, i) => !c[1] && !this.cut[i])); }
}

// ---------------------------------------------------------------- play four kingdoms off against each other
class Balance extends Trial {
  static waits = true;
  constructor(...a) {
    super(...a);
    this.home = BY_ID.terminus;
    this.k = this.P.at.slice(1).map((id, i) => ({ id: BY_ID[id], name: SECTORS[BY_ID[id]].name, r: i ? 0.15 + i * 0.03 : 0.4, cool: 0, push: i === 0 }));
    this.checks = 0; this.grace = T.balanceGraceSec; this.lull = 0; this.last = [-1, -1]; this.order = [1, 3, 2, 0, 2, 1, 0, 3];
  }
  get progress() { return this.checks / T.balanceCheckCount; }
  get months() { return Math.round(this.progress * 6); }
  get threats() { return this.k.map((k, i) => i).filter(i => this.k[i].push).sort((a, b) => this.k[b].r - this.k[a].r); }
  move(a, i) {
    const k = this.k[i];
    if (a !== 'rouse' || !k) return false;
    this.begin();
    const lead = this.threats[0];
    if (k.push) { k.r = Math.min(0.97, k.r + 0.08); this.slip(`${k.name} is the one advancing. Rouse one of its rivals instead.`, 'miss', { i }); return; }
    if (k.cool > 0) { this.emit('wait', { i }); this.tell(`${k.name}'s court has just heard from you. Try another rival.`); return false; }
    if (lead === undefined) { this.emit('wait', { i }); this.tell('All is quiet for the moment. Watch for the next fleet to move.'); return false; }
    const L = this.k[lead];
    L.r = Math.max(0.1, L.r - T.balanceCheckDist); L.push = false;
    k.r = Math.min(0.6, k.r + T.balanceRiseDist); k.cool = T.balanceCoolSec;
    this.checks++;
    this.hit(`${k.name} stirs, and ${L.name} draws back.`, { i, on: lead });
    if (this.checks === T.balanceCheckCount / 2) this.say('half');
    if (this.checks >= T.balanceCheckCount) { for (const o of this.k) { o.push = false; o.r = 0.3; } this.win(); return; }
    this.last = [i, lead];
    if (this.lull <= 0) this.lull = T.balanceLullSec;
  }
  // The next to reach for Terminus is never the one just roused.
  stir() {
    const [i, lead] = this.last, want = this.checks >= T.balanceCheckCount / 2 ? 2 : 1;
    for (let n = 0; this.threats.length < want && n < 16; n++) {
      const j = this.order[(this.checks * 3 + n) % this.order.length];
      if (j !== i && !this.k[j].push && (j !== lead || n > 7)) { this.k[j].push = true; this.k[j].r = Math.max(this.k[j].r, 0.3); this.emit('threat', { i: j }); }
    }
  }
  step(dt) {
    for (const k of this.k) { k.cool = Math.max(0, k.cool - dt); if (!k.push) k.r = Math.max(0.12, k.r - 0.02 * dt); }
    if (this.lull > 0 && (this.lull -= dt) <= 0) { this.lull = 0; this.stir(); }
    if ((this.grace -= dt) > 0) return;
    const v = T.balancePushPerSec * (0.8 + this.checks * 0.06) / this.ease;
    this.threats.forEach((i, n) => {
      const k = this.k[i], was = k.r; k.r += v * (n ? 0.6 : 1) * dt;
      if (was < 0.75 && k.r >= 0.75) this.emit('warn', { i });
      if (k.r >= 1) { k.r = 0.45; this.grace = T.balanceGraceSec; this.slip(`${k.name}'s fleet reached Terminus before its rivals moved. The month is played again.`, 'miss', { i }); }
    });
  }
  best() { return !this.threats.length ? -1 : this.k.map((k, i) => i).filter(i => !this.k[i].push && this.k[i].cool <= 0).sort((a, b) => this.k[a].r - this.k[b].r)[0] ?? -1; }
  auto(eager = true) { this.begin(); const i = this.best(); if (i >= 0 && (eager || this.k[this.threats[0]].r > 0.6)) this.act('rouse', i); }
}

// ---------------------------------------------------------------- the curse, system by system
// [name, what it is, where along the hull from prow (-1) to stern (1), height]
export const SYSTEMS = [['Eyes', 'televisors', -0.7, 0.02], ['Arms', 'grapples', -0.3, -0.1], ['Fists', 'atom blasts', 0.05, 0.08], ['Voice', 'communications', 0.4, 0.2], ['Heart', 'motors', 0.78, 0]];
export const LOCK = 0.75; // share of the ring's sweep at which it meets the mark
class Curse extends Trial {
  constructor(...a) { super(...a); this.i = 0; this.p = 0; this.rest = T.curseLeadSec; this.live = true; this.called = false; }
  get progress() { return this.i / SYSTEMS.length; }
  get power() { return 1 - 0.95 * this.progress; }
  get sweep() { return T.curseRingSec * (1 - this.i * 0.05) * (this.assist ? T.curseAssistScale : 1); }
  // Seconds from the moment of the lock: negative before it.
  get off() { return (this.p - LOCK) * this.sweep; }
  window() { return T.curseWindowSec * this.ease; }
  get inside() { const w = this.window(); return this.off >= -w && this.off <= w + (FEEL.trialGrace ? T.curseGraceSec : 0); }
  call() { this.called = true; this.say('s' + this.i, true); this.tell(`Curse its ${SYSTEMS[this.i][0].toLowerCase()}: the ${SYSTEMS[this.i][1]}.`); }
  step(dt) {
    if (!this.called) this.call();
    // `held` keeps the pause open while the last words of the curse are still spoken.
    if (this.rest > 0) { if (this.held && this.i && this.rest < 0.3 && (this.waited = (this.waited || 0) + dt) < T.curseHoldSec) return; this.rest -= dt; if (this.rest <= 0) { this.waited = 0; this.rest = 0; this.p = 0; if (this.i) this.call(); } return; }
    const was = this.p; this.p = (this.p + dt / this.sweep) % 1;
    if (was < LOCK && this.p >= LOCK) this.emit('beat', { i: this.i });
  }
  move(a) {
    if (a !== 'lock') return false;
    if (this.rest > 0) { this.emit('wait', { i: this.i }); return false; }
    if (!this.inside) { this.slip(this.off < 0 ? 'Too soon. Wait for the ring to meet the mark.' : 'Too late. The ring comes round again.', 'miss', { i: this.i }); this.p = 0; return; }
    this.hit(`${SYSTEMS[this.i][0]}: the ${SYSTEMS[this.i][1]} are dead.`, { i: this.i });
    this.i++; this.p = 0;
    if (this.i >= SYSTEMS.length) this.win(); else this.rest = T.curseRestSec;
  }
  auto() { if (this.rest <= 0 && Math.abs(this.off) < T.curseWindowSec * 0.5) this.act('lock'); }
}

// ---------------------------------------------------------------- hold the transmuter in its band
class Gold extends Trial {
  static waits = true;
  constructor(...a) { super(...a); this.v = 0.15; this.vel = 0; this.on = false; this.fill = 0; this.burn = 0; this.stall = 0; }
  get progress() { return this.fill; }
  get mid() { return 0.55 + Math.sin(this.t * 0.55) * 0.14 * Math.min(1, this.fill * 3) + Math.sin(this.t * 1.3) * 0.04 * this.fill; }
  get band() { return Math.min(0.24, T.goldBandHalf * this.ease); }
  get inside() { return Math.abs(this.v - this.mid) <= this.band; }
  move(a, v) {
    if (a === 'feed') { if (v) this.begin(); this.on = !!v; }
    else if (a === 'toggle') { this.begin(); this.on = !this.on; }
    else return false;
  }
  step(dt) {
    if (this.stall > 0) { this.stall = Math.max(0, this.stall - dt); this.vel = 0; this.v = approach(this.v, 0.3, 3, dt); return; }
    this.vel = approach(this.vel, this.on ? T.goldRisePerSec : -T.goldFallPerSec, T.goldInertiaK, dt);
    this.v = clamp(this.v + this.vel * dt);
    if (this.v === 0 || this.v === 1) this.vel = 0;
    const was = this.fill;
    if (this.inside) this.fill = clamp(this.fill + dt / T.goldFillSec);
    if (Math.floor(was * 4) < Math.floor(this.fill * 4) && this.fill < 1 && Math.floor(this.fill * 4) !== 2) this.emit('chime');
    if (was < 0.5 && this.fill >= 0.5) { this.hit('The iron is turning. The band wanders as it heats.'); this.say('half'); }
    if (this.v > this.mid + this.band) {
      if (this.burn === 0) this.emit('warn');
      this.burn += dt / (T.goldBurnSec * this.ease);
      if (this.burn >= 1) { this.burn = 0; this.stall = T.goldStallSec; this.fill = Math.max(0, this.fill - 0.1); this.slip('The chamber overheated and cut out. Ease off sooner.'); }
    } else this.burn = Math.max(0, this.burn - dt);
    if (this.fill >= 1) { this.on = false; this.win(); }
  }
  auto() { this.begin(); this.on = this.v + this.vel * 0.2 < this.mid; }
}

// ---------------------------------------------------------------- search the recording
// Things in the frozen frame, in shares of its width and height. The view moves
// them to where they are drawn.
export const CLUES = [
  { id: 'hand', x: 0.66, y: 0.27, name: 'the missionary\'s raised hand' },
  { id: 'gun', x: 0.40, y: 0.50, name: 'Mallow\'s blaster', why: 'Only your own blaster. Look for the glint.' },
  { id: 'face', x: 0.585, y: 0.36, name: 'the missionary\'s face', why: 'A bruise and a scream. The glint was elsewhere.' },
  { id: 'lamp', x: 0.20, y: 0.16, name: 'a cabin lamp', why: 'A cabin lamp. Look nearer the missionary.' },
  { id: 'badge', x: 0.84, y: 0.52, name: 'an officer\'s badge', why: 'An officer\'s insignia. Nothing hidden there.' },
];
export const GLINT = 0.68;
class Record_ extends Trial {
  constructor(...a) { super(...a); this.phase = 0; this.pos = 0.1; this.dir = 0; this.lx = 0.3; this.ly = 0.7; this.dx = 0; this.dy = 0; this.seen = new Set(); this.shown = false; this.ramp = 0; this.clues = CLUES.map(c => ({ ...c })); this.asp = 1.6; }
  // Clues that fall outside a narrow frame are left out.
  place(at, asp) {
    this.asp = asp;
    this.clues = CLUES.filter(c => at[c.id]).map(c => ({ ...c, x: at[c.id][0], y: at[c.id][1] })).filter(c => c.id === 'hand' || (c.x > 0.03 && c.x < 0.97 && c.y > 0.03 && c.y < 0.97));
  }
  get progress() { return this.won ? 1 : this.phase ? 0.5 : 0; }
  get window() { return T.recordWindowHalf * this.ease; }
  get reach() { return T.recordReachR * this.ease; }
  // How strongly the glint shows at this moment of the recording.
  get glint() { const d = Math.abs(this.pos - GLINT) / (this.window * 2.2); return clamp(1 - d * d); }
  near() { let b = null, bd = this.reach; for (const c of this.clues) { const d = Math.hypot((c.x - this.lx) * this.asp, c.y - this.ly); if (d < bd) { bd = d; b = c; } } return b; }
  move(a, v) {
    if (this.phase === 0) {
      if (a === 'scrub') { this.pos = clamp(v); return; }
      if (a === 'roll') { if (Math.sign(v) !== this.dir) this.ramp = 0; this.dir = Math.sign(v); return; }
      if (a === 'take') {
        if (Math.abs(this.pos - GLINT) > this.window) { this.slip(this.pos < GLINT ? 'No glint yet. Look further on.' : 'The glint has passed. Go back a little.', 'miss'); return; }
        this.phase = 1; this.pos = GLINT; this.dir = 0; this.hit('Now bring the lens to the glint and enlarge it.', { i: 0 }); this.say('found'); return;
      }
      return false;
    }
    if (a === 'lens') { this.lx = clamp(v[0]); this.ly = clamp(v[1]); return; }
    if (a === 'pan') { if (!this.dx && !this.dy) this.ramp = 0; this.dx = Math.sign(v[0]); this.dy = Math.sign(v[1]); return; }
    if (a === 'take') {
      const c = this.near();
      if (c?.id === 'hand') { this.lx = c.x; this.ly = c.y; this.dx = this.dy = 0; this.hit('', { i: 1 }); this.win(); return; }
      if (c) this.seen.add(c.id);
      this.slip(c ? c.why : 'Empty air. Look where the light glints.', 'miss'); return;
    }
    return false;
  }
  step(dt) {
    // Held keys start gently, for fine placing, and gather speed.
    this.ramp = Math.min(1, this.ramp + dt / T.trialRampSec); const k = 0.35 + 0.65 * this.ramp;
    if (this.phase === 0) {
      this.pos = clamp(this.pos + this.dir * T.recordScrubPerSec * k * dt);
      const near = Math.abs(this.pos - GLINT) <= this.window;
      if (near && !this.near0) { this.emit('chime'); this.idle = 0; }
      this.near0 = near;
    } else {
      const s = T.recordLensPerSec * k * (this.near() ? 0.6 : 1) * dt;
      this.lx = clamp(this.lx + this.dx * s / this.asp); this.ly = clamp(this.ly + this.dy * s);
    }
  }
  aid() { this.shown = true; this.tell(this.phase ? 'The glint is ringed on the recording.' : 'The moment of the glint is marked on the timeline.'); }
  auto() { if (this.phase === 0) this.act('scrub', GLINT); else this.act('lens', [this.clues[0].x, this.clues[0].y]); this.act('take'); }
}

// ---------------------------------------------------------------- three years of doing nothing
class Embargo extends Trial {
  static waits = true;
  constructor(...a) {
    super(...a);
    [this.home, this.foe, ...this.from] = this.P.at.map(i => BY_ID[i]);
    this.years = 0; this.resolve = 0.8; this.ships = []; this.spawn = 1.5; this.cool = 0; this.n = 0; this.demand = 0; this.asked = 0; this.recalled = 0;
  }
  get progress() { return clamp(this.years / 3); }
  get korell() { return 1 - this.progress; }
  move(a, i) {
    if (a === 'recall') {
      const s = i === undefined ? this.ships.filter(s => !s.back).sort((p, q) => q.u - p.u)[0] : this.ships.find(s => s.n === i && !s.back);
      this.begin();
      if (!s) { this.emit('wait'); this.tell('No smugglers are under way.'); return false; }
      s.back = true; this.recalled++; this.hit('', { i: s.n, ship: s }); return;
    }
    if (a === 'aid') {
      this.begin();
      if (this.cool > 0) { this.emit('wait'); this.tell('The last markets are still opening.'); return false; }
      this.resolve = clamp(this.resolve + T.embargoAidShare); this.cool = T.embargoAidCoolSec;
      this.hit('New markets open, and Terminus steadies.', { aid: true }); return;
    }
    if (a === 'hold' || a === 'attack') {
      if (this.demand <= 0) return false;
      this.demand = 0;
      if (a === 'attack') { this.years = Math.max(0, this.years - 0.4); this.resolve = clamp(this.resolve - 0.1, 0.15); this.slip('You call the fleet back at the last moment. Months of patience are lost.', 'miss', { attack: true }); return; }
      this.resolve = clamp(this.resolve + 0.1); this.hit('The fleet stays in port. Let Korell wait.', { held: true }); return;
    }
    return false;
  }
  step(dt) {
    this.years += dt / T.embargoYearSec;
    this.cool = Math.max(0, this.cool - dt);
    const had = this.resolve; this.resolve -= T.embargoDrainPerSec * dt / this.ease;
    if (had >= 0.3 && this.resolve < 0.3) { this.emit('warn'); this.tell('Terminus is losing heart. Open new markets.'); }
    if (this.asked === 0 && this.years > 0.6 || this.asked === 1 && this.years > 2.1) { this.asked++; this.demand = T.embargoDemandSec * this.ease; this.say('y1', true); this.emit('demand'); this.tell('Sutt demands an offensive against Korell.'); }
    if (this.years > 1.3) this.say('y2');
    if (this.demand > 0 && (this.demand -= dt) <= 0) { this.demand = 0; this.resolve -= 0.15; this.emit('lapsed'); this.tell('Silence answered Sutt, and the Council grumbled.'); }
    if (this.resolve <= 0) { this.resolve = 0.5; this.years = Math.max(0, this.years - 0.3); this.slip('Unrest on Terminus cost months. Open new markets before resolve runs out.', 'y2'); }
    if ((this.spawn -= dt) <= 0) {
      this.spawn = T.embargoSpawnSec * (1.25 - this.progress * 0.45) * (0.8 + this.R() * 0.4) * this.ease;
      this.ships.push({ n: this.n, from: this.from[(this.n * 3 + Math.floor(this.R() * 2)) % this.from.length], u: 0, back: false }); this.n++;
      this.emit('spawn');
    }
    for (const s of this.ships) {
      if (s.back) { s.u -= dt / T.embargoSailSec * 2.5; continue; }
      s.u += dt / (T.embargoSailSec * this.ease);
      if (s.u >= 1) { s.gone = true; this.years = Math.max(0, this.years - T.embargoLeakYears); this.slip('A smuggler reached Korell with spare parts.', 'leak', { leak: true }); }
    }
    this.ships = this.ships.filter(s => !s.gone && s.u >= 0);
    if (this.years >= 3) { this.years = 3; this.demand = 0; this.ships = []; this.win(); }
  }
  auto() {
    this.begin();
    if (this.demand > 0) this.act('hold');
    if (this.ships.some(s => !s.back && s.u > 0.4)) this.act('recall');
    if (this.resolve < 0.5 && this.cool <= 0) this.act('aid');
  }
}

const KINDS = { plan: Plan, logic: Logic, balance: Balance, curse: Curse, gold: Gold, record: Record_, embargo: Embargo };
export const makeTrial = (id, o) => new KINDS[id](id, o);
