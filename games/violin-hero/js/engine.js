// Judgement and scoring. Pure logic on song time; no DOM, no audio.
import { T, FEEL } from './tuning.js';
import { starsFor } from './chart.js';

export const PENDING = 0, HIT = 1, MISS = 2, SKIP = 3;
const POINTS = { perfect: 'perfectPoints', great: 'greatPoints', good: 'goodPoints' };

export class Engine {
  // auto: every stroke may be played by finger alone. autoVib: vibrato applies itself.
  // noFail: the crowd never walks out. solo=false disables hidden mercy.
  constructor(chart, { auto = false, autoVib = false, noFail = false, solo = true, startAt = -Infinity, on = () => {} } = {}) {
    this.chart = chart; this.L = chart.L; this.on = on;
    this.auto = auto || !chart.manual; this.autoVib = autoVib; this.noFail = noFail; this.solo = solo;
    this.notes = chart.notes.map(n => ({ ...n, st: PENDING, grade: '', err: 0, hold: 0, held: 0, paid: 0, vpaid: 0, vtime: 0, liftAt: -1, got: 0, gotAt: 0, mult: 1 }));
    this.win = T.goodSec * this.L.window;
    this.next = 0; this.t = -Infinity;
    this.score = 0; this.combo = 0; this.maxCombo = 0;
    this.counts = { perfect: 0, great: 0, good: 0, miss: 0 };
    this.crowd = T.crowdStart; this.charge = 0; this.cresc = false; this.crescWarn = false;
    this.boost = 1; // shared Tutti multiplier from the ensemble
    this.down = [0, 0, 0, 0]; this.upAt = [-9, -9, -9, -9]; this.downAt = [-9, -9, -9, -9];
    this.vibOn = false; this.holds = []; this.pendingBow = null;
    this.broken = new Set(); this.phrasesDone = 0; this.lastHit = -9; this.errSum = 0; this.errN = 0;
    this.stats = { holds: 0, holdsDone: 0, vibSec: 0, turns: 0, slurs: 0, strays: 0, crescendos: 0, wrongWay: 0, opens: 0 };
    this.over = false; this.failed = false; this.bowDir = 1; this.total = this.notes.length;
    if (startAt > -Infinity) this.skipTo(startAt);
  }

  // Late joiners start mid-song; earlier notes are neither hit nor missed.
  skipTo(t) {
    for (const n of this.notes) {
      if (n.st !== PENDING) continue;
      if (n.t < t || (n.from >= 0 && this.notes[n.from].st === SKIP && n.kind === 'turn')) { n.st = SKIP; this.total--; if (n.phrase >= 0) this.broken.add(n.phrase); }
      else break;
    }
    for (const h of this.holds) h.hold = 3;
    this.holds = []; this.pendingBow = null;
    while (this.next < this.notes.length && this.notes[this.next].st !== PENDING) this.next++;
    this.t = Math.max(this.t, t - this.win);
  }

  get mult() { return Math.min(T.maxMult, 1 + Math.floor(this.combo / T.comboStep)) * (this.cresc ? T.crescendoMult : 1); }
  get hits() { return this.counts.perfect + this.counts.great + this.counts.good; }
  get judged() { return this.hits + this.counts.miss; }
  get accuracy() { const j = this.judged; return j ? (this.counts.perfect + this.counts.great * 0.8 + this.counts.good * 0.5) / j : 1; }
  get ready() { return !this.cresc && this.charge >= T.crescendoMin - 1e-9; }
  get stars() { return starsFor(this.score, this.chart.par); }
  get vibrating() { return this.holds.some(h => h.liftAt < 0) && (this.vibOn || (this.autoVib && this.holds.some(h => h.vib))); }
  needsBow(n) { return n.hand && !this.auto; }
  emit(type, o = {}) { o.type = type; o.t = this.t; this.on(o); }

  // ------------------------------------------------------------ time
  update(t) {
    if (this.over) return;
    const dt = this.t === -Infinity ? 0 : Math.max(0, t - this.t);
    if (t < this.t) return;
    this.t = t;
    if (this.cresc) {
      this.charge = Math.max(0, this.charge - dt / (T.crescendoBeats * this.chart.spb));
      const left = this.charge * T.crescendoBeats * this.chart.spb;
      if (!this.crescWarn && left < T.crescendoWarnSec) { this.crescWarn = true; this.emit('crescEnd'); }
      if (this.charge <= 0) { this.cresc = false; this.emit('crescOff'); }
    }
    if (this.pendingBow && t - this.pendingBow.t > T.bowBufferSec) { const p = this.pendingBow; this.pendingBow = null; this.stray(p.n.lane, 'finger'); }
    for (let i = this.holds.length - 1; i >= 0; i--) this.tickHold(this.holds[i], t);
    if (this.half && t - this.half.gotAt > T.chordGraceSec) { const h = this.half; this.half = null; if (h.st === PENDING) this.hit(h, h.gotAt, true); if (this.over) return; }
    // Leave room for an input still being dispatched.
    const late = t - T.maxDispatchSec;
    for (let i = this.next; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.t + this.win >= late) break;
      if (n.st === PENDING) {
        if (n.got && !this.needsBow(n)) this.hit(n, n.gotAt, true); // half a double stop still counts, modestly
        else this.miss(n);
        if (this.over) return;
      }
    }
    while (this.next < this.notes.length && this.notes[this.next].st !== PENDING) this.next++;
  }

  tickHold(n, t) {
    const end = n.t + n.len;
    if (n.liftAt >= 0 && t - n.liftAt > (FEEL.regrab ? T.regrabSec : 0)) return this.endHold(n, false);
    const upto = Math.min(n.liftAt >= 0 ? n.liftAt : t, end);
    const span = Math.max(0, upto - n.heldFrom);
    if (span > n.held) {
      const d = span - n.held; n.held = span;
      const due = Math.floor(n.held / this.chart.spb * T.holdPointsPerBeat * n.mult);
      this.score += due - n.paid; n.paid = due;
      if ((this.vibOn || (this.autoVib && n.vib)) && upto - n.t >= (n.kind === 'turn' ? 0 : T.vibratoDelaySec)) {
        n.vtime += d; this.stats.vibSec += d;
        if (n.vib) {
          const v = Math.floor(n.vtime / this.chart.spb * T.vibratoPointsPerBeat * n.mult);
          this.score += v - n.vpaid; n.vpaid = v;
          this.addCharge(d / this.chart.spb * T.vibratoChargePerBeat);
        }
      }
    }
    if (t >= end) this.endHold(n, true);
  }

  endHold(n, done) {
    const i = this.holds.indexOf(n);
    if (i < 0) return;
    this.holds.splice(i, 1);
    n.hold = done ? 2 : 3; n.endAt = this.t;
    if (done) { this.stats.holdsDone++; this.score += Math.round(T.holdDoneBonus * n.mult); }
    else this.hurt(T.crowdDrop);
    this.emit(done ? 'held' : 'drop', { n });
  }

  addCharge(v) {
    const was = this.ready;
    this.charge = Math.min(1, this.charge + v);
    if (!was && this.ready) this.emit('ready');
  }
  hurt(v) {
    if (this.cresc) v *= 0.5;
    v *= this.L.drain;
    if (FEEL.mercy && this.solo && this.crowd < T.mercyBelow) v *= T.mercyScale;
    this.crowd = Math.max(this.noFail ? 0.05 : 0, this.crowd - v);
    if (this.crowd <= 0 && !this.over) { this.over = this.failed = true; this.clear(); this.emit('fail'); }
  }
  heal(v) { this.crowd = Math.min(1, this.crowd + v * (this.cresc ? T.crowdCrescendo : 1)); }

  // ------------------------------------------------------------ judging
  grade(err) {
    if (!FEEL.timingTiers) return 'great';
    const a = Math.abs(err), w = this.L.window;
    return a <= T.perfectSec * w ? 'perfect' : a <= T.greatSec * w ? 'great' : 'good';
  }

  hit(n, t, weak = false, how = '') {
    if (n.st !== PENDING || this.over) return;
    // Anything skipped over on the way here is gone.
    for (let i = this.next; i < n.i; i++) if (this.notes[i].st === PENDING) { this.miss(this.notes[i]); if (this.over) return; }
    for (const h of [...this.holds]) this.endHold(h, h.tied || t >= h.t + h.len - this.grace(h));
    n.st = HIT; n.err = t - n.t; n.grade = weak ? 'good' : this.grade(n.err); n.at = t;
    const before = this.mult;
    this.combo++; this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.counts[n.grade]++; this.errSum += n.err; this.errN++;
    n.mult = this.mult * this.boost;
    let pts = T[POINTS[n.grade]];
    if (n.kind === 'turn') { pts = Math.round(pts * 0.6) + T.turnPoints; this.stats.turns++; }
    if (n.kind === 'open') { pts += T.grandBonus; this.stats.opens++; }
    let legato = false;
    if (n.kind === 'slur') {
      const p = this.notes[n.from];
      legato = p.st === HIT && (this.down[p.lane] > 0 || t - this.upAt[p.lane] <= T.legatoOverlapSec);
      if (legato) { this.stats.slurs++; if (FEEL.legatoBonus) pts += T.legatoPoints; }
    }
    n.pts = Math.round(pts * n.mult);
    this.score += n.pts;
    this.heal(n.grade === 'perfect' ? T.crowdPerfect : T.crowdHit);
    this.lastHit = t;
    if (n.kind !== 'pizz') this.bowDir = how === 'L' ? -1 : how === 'R' ? 1 : n.dir;
    n.played = this.bowDir;
    if (n.len > 0) {
      n.hold = 1; n.heldFrom = Math.max(t, n.t); this.holds.push(n); this.stats.holds++;
      if (!this.gripped(n)) n.liftAt = t;
    }
    this.emit('hit', { n, grade: n.grade, err: n.err, legato, weak });
    if (this.mult > before) this.emit('mult', { mult: this.mult });
    if (this.combo % 50 === 0) this.emit('streak', { combo: this.combo });
    if (n.phrase >= 0 && !this.broken.has(n.phrase) && this.chart.phrases[n.phrase].z === n.i) {
      this.phrasesDone++; this.emit('phrase', { n }); this.addCharge(T.phraseCharge);
    }
  }

  miss(n) {
    if (n.st !== PENDING) return;
    n.st = MISS; n.at = this.t;
    const lost = this.combo;
    this.combo = 0; this.counts.miss++;
    if (n.phrase >= 0 && !this.broken.has(n.phrase)) { this.broken.add(n.phrase); this.emit('phraseLost', { n }); }
    if (this.pendingBow?.n === n) this.pendingBow = null;
    // Why did it go by? Useful for hints.
    const why = !this.needsBow(n) ? '' : n.kind !== 'open' && this.gripped(n) ? 'bow' : n.wrong ? 'way' : 'finger';
    this.emit('miss', { n, lost, why });
    this.hurt(T.crowdMiss);
  }

  stray(lane, why = '') {
    if (FEEL.strayForgiveness && this.t - this.lastHit < T.strayGuardSec) return;
    this.stats.strays++;
    // Bowing into empty air between phrases is free; inside a phrase it breaks the streak when bowing by hand.
    const inPlay = this.near(this.t, 1.0);
    if (inPlay && why !== 'tap') { if (this.combo > 0 && !this.L.anyWay) { this.emit('snap', { lost: this.combo }); this.combo = 0; } }
    this.emit('stray', { lane, why });
    if (inPlay) this.hurt(T.crowdStray);
  }
  near(t, r) {
    for (let i = Math.max(0, this.next - 3); i < this.notes.length; i++) { const n = this.notes[i]; if (n.st === SKIP) continue; if (Math.abs(n.t - t) <= r) return true; if (n.t > t + r) break; }
    return false;
  }

  grace(n) { return FEEL.releaseGrace ? Math.max(T.releaseGraceSec, n.len * T.releaseGraceRatio) : 0; }
  gripped(n) { return this.down[n.lane] > 0 || (n.lane2 >= 0 && this.down[n.lane2] > 0); }
  onLane(n, lane) { return n.kind === 'open' ? this.auto || !n.hand : n.lane === lane || n.lane2 === lane; }

  // Earliest pending note in reach that satisfies pred.
  find(t, pred) {
    for (let i = this.next; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (n.t - this.win > t) break;
      if (n.st !== PENDING || t > n.t + this.win) continue;
      if (pred(n)) return n;
    }
    return null;
  }
  // Is another, closer candidate on the same string waiting behind n?
  pick(t, pred) {
    const n = this.find(t, pred);
    if (!n || t <= n.t) return n;
    for (let i = n.i + 1; i < this.notes.length; i++) {
      const m = this.notes[i];
      if (m.t - this.win > t) break;
      if (m.st === PENDING && pred(m)) return (t - n.t > this.win * 0.6 && Math.abs(m.t - t) < (t - n.t) * 0.5) ? m : n;
    }
    return n;
  }

  // ------------------------------------------------------------ input
  press(lane, t) {
    if (this.over) return;
    this.advance(t);
    if (this.over) return;
    this.down[lane]++; this.downAt[lane] = t;
    for (const h of this.holds) if (h.liftAt >= 0 && this.gripped(h)) {
      const turn = this.notes[h.i + 1];
      if (!(h.tied && turn && !this.needsBow(turn) && turn.t - t <= this.win)) { h.liftAt = -1; this.emit('regrab', { n: h }); return; }
    }
    if (this.pendingBow) {
      const p = this.pendingBow;
      if (this.fits(p.n, t)) { this.pendingBow = null; this.hit(p.n, p.t, false, p.how); return; }
      if (this.onLane(p.n, lane)) return;
    }
    const n = this.pick(t, m => this.onLane(m, lane));
    if (!n) { if (this.auto) this.stray(lane, 'tap'); else this.emit('touch', { lane }); return; }
    if (this.needsBow(n)) { this.emit('touch', { lane, n }); return; }
    if (n.lane2 >= 0) {
      const bit = lane === n.lane ? 1 : 2, other = lane === n.lane ? n.lane2 : n.lane;
      if (!n.got) n.gotAt = t;
      n.got |= bit;
      if (n.got === 3 || this.down[other] > 0) this.hit(n, n.gotAt);
      else if (!FEEL.chordGrace) this.hit(n, t, true);
      else this.half = n;
      return;
    }
    this.hit(n, t);
  }

  release(lane, t) {
    if (this.down[lane] <= 0) return;
    if (!this.over) this.advance(t);
    this.down[lane] = Math.max(0, this.down[lane] - 1);
    if (this.down[lane] > 0) return;
    this.upAt[lane] = t;
    for (const h of [...this.holds]) {
      if (this.gripped(h) || h.liftAt >= 0) continue;
      const end = h.t + h.len;
      // Lifting to re-strike a bow change is expected.
      if (h.tied && !this.needsBow(this.notes[h.i + 1]) && end - t <= Math.max(this.win, 0.2) + 0.08) { this.tickHold(h, end); continue; }
      if (!h.tied && t >= end - this.grace(h)) { this.endHold(h, true); continue; }
      h.liftAt = t;
      if (!FEEL.regrab) this.endHold(h, false);
    }
  }

  // A finger that has only just lifted still counts for the stroke.
  fretted(l, t) { return this.down[l] > 0 || (FEEL.bowBuffer && t - this.upAt[l] <= T.bowBufferSec && this.upAt[l] > this.lastHit); }
  fits(n, t) {
    if (n.kind === 'open') return true;
    if (n.lane2 >= 0) return this.fretted(n.lane, t) && this.fretted(n.lane2, t);
    return this.fretted(n.lane, t);
  }

  // Draw the bow: dir -1 left, +1 right.
  bow(dir, t) {
    if (this.over) return;
    this.advance(t);
    if (this.over) return;
    this.bowDir = dir;
    this.emit('stroke', { dir });
    const how = dir < 0 ? 'L' : 'R';
    if (this.pendingBow) { this.pendingBow = null; }
    if (this.auto) return;
    // The nearest stroke in reach; a fingered note may be bowed too.
    let n = null;
    for (let i = this.next; i < this.notes.length; i++) {
      const m = this.notes[i];
      if (m.t - this.win > t) break;
      if (m.st !== PENDING || t > m.t + this.win || m.kind === 'pizz') continue;
      if (!n) { n = m; if (m.hand) break; continue; }
      if (m.hand) { if (Math.abs(m.t - t) <= Math.abs(n.t - t) + 0.02 || !this.fits(n, t)) n = m; break; }
    }
    if (!n) { this.stray(-1, 'air'); return; }
    if (this.needsBow(n) && !this.L.anyWay && n.dir !== dir) {
      n.wrong = true; this.stats.wrongWay++;
      this.emit('wrongWay', { n, dir });
      return;
    }
    if (this.fits(n, t)) { this.hit(n, t, false, how); return; }
    if (!n.hand) return; // fingered notes look after themselves
    if (FEEL.bowBuffer) this.pendingBow = { n, t, how };
    else this.stray(n.lane, 'finger');
  }

  vibrato(on, t) { if (this.over) return; this.advance(t); if (this.vibOn !== on) { this.vibOn = on; this.emit('vib', { on }); } }

  crescendo(t) {
    if (this.over) return false;
    this.advance(t);
    if (!this.ready) { if (!this.cresc) this.emit('refuse'); return false; }
    this.cresc = true; this.crescWarn = false; this.stats.crescendos++;
    this.emit('crescOn');
    return true;
  }

  advance(t) { if (t > this.t) this.update(t); }

  // Forget held inputs (pause, blur). Sustains in flight are settled kindly.
  clear() {
    for (const h of [...this.holds]) { h.hold = 2; h.endAt = this.t; }
    this.holds = []; this.pendingBow = null; this.vibOn = false;
    this.down.fill(0); this.upAt.fill(-9);
  }
  finish() {
    if (this.over) return;
    this.update(this.chart.length + 5);
    this.over = true; this.clear();
  }

  result() {
    return { score: this.score, stars: this.stars, acc: this.judged ? this.accuracy : 0, maxCombo: this.maxCombo, counts: { ...this.counts },
      total: this.total, hits: this.hits, full: this.counts.miss === 0 && this.hits === this.notes.length, phrases: this.phrasesDone,
      offsetMs: this.errN ? Math.round(this.errSum / this.errN * 1000) : 0, failed: this.failed, ...this.stats };
  }
}
