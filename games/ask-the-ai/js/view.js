// Draws a duel: the studio, the cast, effects and (through hud.js) the overlay.
import { T, FX, FEEL } from './tuning.js';
import * as P from './paint.js';
import { INK, CREAM, KCOL, KLIGHT, clamp, lerp, sat, damp, outBack, outCubic, rr, circ, ell, fs, line, poly, burst, glow, text, badge } from './paint.js';
import { drawFrank, drawHost, CREW, POSES } from './chars.js';
import { SETS, FLOOR, backdrop, animateSet, drawDesk, deskProps, crowd } from './sets.js';
import { Particles, Popups, Spring } from './fx.js';
import * as L from './lines.js';
import { EV, LIVE } from './room.js';
import { drawHud, drawBubble, layoutFor } from './hud.js';
import { rng } from './rules.js';

const KIND_POSE = ['waffle', 'tangent', 'denial', 'refusal'];
const KIND_EXPR = ['waffle', 'shifty', 'innocent', 'stern'];

export class View {
  constructor(cv, prefs) {
    this.cv = cv; this.c = cv.getContext('2d'); this.prefs = prefs;
    this.fx = new Particles(3); this.pops = new Popups();
    this.t = 0; this.hud = true; this.cam = { x: 0, y: 0, zoom: 1 };
    this.insets = { t: 0, r: 0, b: 0, l: 0 };
    this.keyName = a => '';
    this.buttons = [];
    this.taught = new Set();
    this.resize(innerWidth, innerHeight, 1, false);
    this.reset(null);
  }
  resize(w, h, dpr, touch) {
    this.w = w; this.h = h; this.dpr = dpr; this.touch = touch;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.relayout();
  }
  relayout() { this.L = layoutFor(this.w, this.h, this.insets, { touch: this.touch, live: !!this.seat, big: !!this.prefs.big, kinds: this.d?.kinds.length ?? 4 }); }

  reset(d, seat = null, o = {}) {
    this.d = d; this.seat = seat; this.opts = o;
    this.set = d ? d.round % 5 : 0;
    this.fx = new Particles((d?.seed ?? 1) + 5); this.pops.clear(); this.r = rng((d?.seed ?? 1) + 11);
    this.trauma = 0; this.hitStop = 0; this.slow = 0; this.punch = 0;
    this.f = { sq: new Spring(0, 300, 14), dx: new Spring(0, 160, 13), lift: new Spring(0, 200, 14), lean: new Spring(0, 150, 12), ant: new Spring(0, 120, 6), tilt: new Spring(0, 150, 10),
      hands: [[-78, 18], [78, 18]], expr: 'happy', pose: 'idle', hold: 0, flash: 0, talk: 0, glitch: 0 };
    this.hst = { k: new Spring(0, 260, 18), pose: 'idle', expr: 'idle', hold: 0, talk: 0 };
    this.shots = []; this.say = null; this.bark = null; this.banner = null; this.tipBox = null; this.stamp = null;
    this.hpShown = 1; this.hpLag = 1; this.lagHold = 0; this.scoreShown = 0; this.scoreBump = 0; this.streakBump = 0; this.airBump = 0;
    this.btn = Array.from({ length: 6 }, () => ({ down: 0, no: 0, glow: 0 }));
    this.hype = 0; this.mates = new Map(); this.beams = []; this.missRun = 0; this.exT = 0;
    this.debris = []; this.endT = 0; this.caption = null; this.marks = []; this.grillA = 0;
    this.pinFx = null; this.goldTips = 0;
    if (this.w) this.relayout();
    if (d) { this.hpShown = this.hpLag = this.hpFrac(); }
  }

  // ------------------------------------------------------------ reading state
  hpFrac() { return this.seat ? sat(this.seat.hp / this.seat.room.max) : this.d ? sat(this.d.hp / this.d.maxHp) : 1; }
  get air() { return this.seat ? this.seat.room.left : this.d.air; }
  get score() { return this.seat ? this.seat.me?.pts ?? 0 : this.d.score; }
  get heat() { return this.seat ? this.seat.room.heat / 100 : this.d.heat / T.heatMax; }
  nameOf(id) { return this.opts.nameOf ? this.opts.nameOf(id) : 'Reporter'; }

  // ------------------------------------------------------------ direction
  announce(head, sub = '', col = '#ffd23f', life = 1.6, o = {}) { this.banner = { head, sub, col, life, t: 0, ...o }; }
  tip(str, life = 3.5, id) {
    if (this.prefs.hints === false) return;
    if (id) { if (this.taught.has(id)) return; this.taught.add(id); }
    this.tipBox = { str, life, t: 0 };
  }
  cap(str) { if (this.prefs.captions) this.caption = { str, t: 0 }; }
  shake(a) { if (FEEL.shake) this.trauma = Math.min(1, this.trauma + a); }
  stop(s) { if (FEEL.hitStop && !this.seat) this.hitStop = Math.max(this.hitStop, s); }
  kick(a) { if (FEEL.camPunch) this.punch = Math.max(this.punch, a); }
  frankDo(pose, expr, hold) { Object.assign(this.f, { pose, expr, hold }); }
  hostDo(pose, expr, hold) { Object.assign(this.hst, { pose, expr, hold }); this.hst.k.x = Math.max(this.hst.k.x, 0.55); this.hst.k.to = 1; }
  get fHead() { const L_ = this.L; return [L_.fx + clamp(this.f.dx.x, -70, 70) * L_.fs, L_.fy - 290 * L_.fs]; }

  handle(e) {
    const d = this.d, Lo = this.L, u = Lo.u, [hx, hy] = this.fHead;
    switch (e.type) {
      case 'begin':
        this.announce(this.seat ? 'GO LIVE!' : 'ON AIR!', '', '#ff5c5c', 0.9);
        this.f.lift.kick(-500); break;
      case 'ask': {
        const ex = e.ex;
        this.say = null; this.bark = null; this.stamp = null; this.exT = 0;
        this.f.hold = 0; this.f.talk = 1; this.f.sq.kick(-2.2); this.f.ant.kick(8);
        if (ex.type === 'swerve') this.f.glitch = 0.5;
        if (ex.type === 'decoy' || ex.type === 'chain') { this.kick(0.5); this.f.lift.kick(500); }
        if (ex.type !== 'dodge' && !this.seat) {
          const [a, b] = L.SPECIAL_TEXT[ex.type];
          if (ex.first || this.prefs.hints !== false && !this.taught.has(ex.type)) this.tip(b, 3.2, ex.type);
        } else if (ex.type !== 'dodge') this.tip(L.SPECIAL_TEXT[ex.type][1], 2.6, ex.type);
        if (ex.type === 'bait') this.cap('[Frank whispers]');
        if (ex.type === 'chain') this.cap('[Frank inhales deeply]');
        if (ex.type === 'swerve') this.cap('[wobbly voice]');
        break;
      }
      case 'swerve':
        this.f.dx.kick(e.ex.v % 2 ? 900 : -900); this.f.sq.kick(3); this.f.glitch = 0.35; this.f.talk = 1; this.exT = 0;
        this.pops.add('SWERVE!', hx, hy - 150 * Lo.fs, { col: '#7dffea', size: 30 * u, life: 0.8 });
        this.fx.burst(hx, hy + 60 * u, 10, { kind: 'puff', cols: ['#ffffff'], speed: 260 * u, g: 0, size: 16 * u });
        break;
      case 'reveal': this.f.sq.kick(2); break;
      case 'glint':
        if (!e.ex.grill) for (let i = 0; i < 5; i++) this.fx.add({ kind: 'glint', x: hx + (this.r() - 0.5) * 260 * Lo.fs, y: hy + (this.r() - 0.5) * 160 * Lo.fs, size: 12 * u, life: 0.5, col: '#fff3a0' });
        break;
      case 'hit': this.onHit(e); break;
      case 'link': {
        this.fire(e.k, 0.7); this.hostDo('attack', 'fierce', 0.3);
        this.pops.add(L.pick(L.JABS[e.k], e.i + e.ex.v), hx, hy - 150 * Lo.fs, { col: KLIGHT[e.k], size: 22 * u, life: 0.6, plain: true });
        break;
      }
      case 'fizzle':
        this.btn[e.k] && (this.btn[e.k].no = 1);
        if (e.k >= 0) this.pops.add('fizzle', hx, hy - 120 * Lo.fs, { size: 20 * u, life: 0.5, plain: true, col: '#ddd' });
        break;
      case 'nudge':
        this.btn[e.k].no = 1;
        this.tip(`${L.KIND_TEXT[e.want].tell}. ${L.KIND_TEXT[e.want].fix}`, 2.5);
        break;
      case 'miss': {
        const ex = e.ex;
        if (this.btn[e.k]) this.btn[e.k].no = 1;
        this.shake(FX.traumaMiss); this.missRun++;
        this.hostDo('recoil', 'shock', 0.7);
        if (e.lost > 0) { this.airBump = -1; this.pops.add(`-${+e.lost.toFixed(1)}s`, Lo.clock.x, Lo.clock.y + 46 * u, { col: '#ff6b6b', size: 26 * u, rise: -20 * u }); }
        if (e.why === 'link') { this.pops.add('OOPS', hx, hy - 130 * Lo.fs, { col: '#ff6b6b', size: 28 * u }); break; }
        this.frankDo(e.why === 'bait' ? 'refusal' : 'smug', e.why === 'bait' ? 'stern' : 'smug', 1.3);
        this.f.lift.kick(420);
        const pool = e.why === 'bait' ? L.CLAM : e.why === 'decoy' ? L.DECOY_MISS : L.SMUGS;
        this.bark = { str: L.pick(pool, ex.v), t: 0, mood: 'smug' };
        this.stamp = { str: e.why === 'bait' ? 'TOO SOON' : 'DEFLECTED', col: '#ff5c5c', t: 0 };
        this.say = { str: e.why === 'decoy' ? 'You! Obviously you.' : e.why === 'bait' ? 'AHA! So you admit—' : L.KIND_TEXT[e.k].say, t: 0, weak: true };
        if (e.want >= 0 && (d.stats.misses <= 3 || this.missRun >= T.hintAfterMisses || d.stats.wrong[e.want] >= 2))
          this.tip(`${L.KIND_TEXT[e.want].tell}. ${L.KIND_TEXT[e.want].fix} (${L.KIND_TEXT[e.want].verb})`, 3);
        else if (e.why === 'bait') this.tip('When Frank leans in to confess, wait. Don\'t press anything!', 3);
        else if (e.why === 'decoy') this.tip('The real Frank fidgets and sweats. The fakes hold still.', 3);
        this.cap('[buzzer]');
        break;
      }
      case 'timeout':
        this.frankDo('cheer', 'grin', 1.1); this.hostDo('shrug', 'sad', 1);
        this.f.lift.kick(500);
        this.bark = { str: L.pick(L.DODGED, e.ex.v), t: 0, mood: 'smug' };
        this.stamp = { str: 'WRIGGLED OUT', col: '#c9c3dc', t: 0 };
        this.say = null;
        break;
      case 'blurt':
        this.frankDo('panic', 'shock', 1.5); this.hostDo('cheer', 'happy', 1.2);
        this.bark = { str: L.BAITS[e.ex.line][1], t: 0, mood: 'blurt' };
        this.impact(hx, hy, 2, '#7dff6a');
        this.pops.add('SLIPPED UP!', hx, hy - 150 * Lo.fs, { col: '#7dff6a', size: 40 * u, life: 1.2, rot: -0.06 });
        this.pops.add('+' + e.pts, hx + 90 * u, hy - 60 * Lo.fs, { size: 24 * u, col: '#fff' });
        this.missRun = 0; this.hype = 1;
        break;
      case 'shield': this.pops.add('CUE CARD SAVED YOU', Lo.hx + 40 * u, Lo.hy - 260 * Lo.hs, { col: '#8fe6ff', size: 22 * u, life: 1.3 }); break;
      case 'gasp': this.announce('DEAD AIR?!', 'One last gasp. Make it count!', '#ff8a5c', 1.5); break;
      case 'rescued': this.pops.add(`STREAK SAVED +${e.n}`, Lo.scoreBox.x, Lo.scoreBox.y + 80 * u, { col: '#7dff6a', size: 22 * u, life: 1.4 }); break;
      case 'streak':
        this.streakBump = 1; this.hype = 1;
        this.pops.add(`${e.n} IN A ROW!`, this.w / 2, Lo.stageMid, { col: '#ffd23f', size: (30 + Math.min(20, e.n)) * u, life: 1.1, rot: 0.05 });
        this.cap('[audience cheers]'); break;
      case 'spawn':
        if (e.c.type === 'slip') { this.tip(this.touch ? 'Frank let something slip! Tap the gold bubble.' : `Frank let something slip! Press ${this.keyName('grab')} or click it.`, 3, 'slip'); this.cap('[tiny whisper]'); }
        else { this.tip(this.touch ? 'Pop-up! Tap it away before it eats your airtime.' : `Pop-up! ${this.keyName('grab')} or click to swat it.`, 3, 'popup'); this.cap('[pop-up chime]'); }
        break;
      case 'slip': case 'swat': {
        const [x, y] = this.clutterPos(e.c);
        this.btn[4].down = 1;
        if (e.type === 'slip') {
          this.fx.burst(x, y, 16, { kind: 'star', cols: ['#ffd23f', '#fff3a0'], speed: 380 * u, size: 9 * u, life: 0.7 });
          this.pops.add('CAUGHT! +' + e.pts, x, y - 30 * u, { col: '#ffd23f', size: 24 * u });
          this.f.sq.kick(2.5); this.f.flash = 0.6; this.airBump = 1;
          if (!d.ex || d.ex.done) this.frankDo('panic', 'shock', 0.6);
        } else {
          this.fx.burst(x, y, 14, { kind: 'shard', cols: ['#ffffff', '#c9d5e6', '#ff5c5c'], speed: 420 * u, size: 10 * u, g: 900 * u });
          this.pops.add('SWATTED', x, y - 20 * u, { col: '#8fe6ff', size: 22 * u, life: 0.7 });
        }
        this.fx.add({ kind: 'ring', x, y, size: 70 * u, life: 0.3, col: '#fff' });
        break;
      }
      case 'popped': {
        const [x, y] = this.clutterPos(e.c);
        this.airBump = -1; this.shake(0.2);
        this.pops.add(e.lost ? `-${+e.lost.toFixed(1)}s` : 'SPAMMED', x, y, { col: '#ff6b6b', size: 26 * u });
        break;
      }
      case 'nope': if (this.btn[e.k]) this.btn[e.k].no = Math.max(this.btn[e.k].no, 0.6); break;
      case 'heatFull':
        this.btn[5].glow = 1;
        this.tip(this.touch ? 'The Grill is hot! Tap GRILL for rapid fire.' : `The Grill is hot! Press ${this.keyName('grill')} for rapid fire.`, 3.5, this.taught.has('grill1') ? 'grill2' : 'grill1');
        break;
      case 'grill':
        this.announce(this.seat ? 'PRESS FRENZY!' : 'GRILL HIM!', 'Rapid fire. No penalties!', '#ff8a3d', 1.3, { big: 1 });
        this.shake(0.5); this.kick(1); this.hype = 1; this.tipBox = null; this.cap('[flames roar]');
        break;
      case 'grillWarn': this.pops.add('COOLING OFF…', this.w / 2, Lo.stageMid, { col: '#ffcf8a', size: 24 * u }); break;
      case 'grillEnd': this.fx.burst(hx, hy, 12, { kind: 'puff', cols: ['#dddddd'], speed: 200 * u, g: -200 * u, size: 22 * u, life: 0.9 }); break;
      case 'phase2':
        this.announce('OVERCLOCKED!', L.PHASE2, '#ff4d6d', 2.2, { big: 1 });
        this.shake(0.7); this.f.glitch = 1.5; this.kick(1.2); break;
      case 'pinStart':
        if (FEEL.slowMo) this.slow = FX.slowMoSec;
        this.stop(FX.bigStopSec); this.shake(0.6);
        this.announce('COMPOSURE CRACKED!', '', '#ffd23f', 0.95, { big: 1 });
        this.frankDo('panic', 'panic', 99); this.tipBox = null;
        break;
      case 'pinMiss':
        this.pops.add('MISSED! AGAIN!', this.w / 2, Lo.stageMid, { col: '#ff8a5c', size: 30 * u });
        this.f.dx.kick(e.x > 0 ? -1400 : 1400); this.shake(0.25); break;
      case 'pinned':
        this.pinFx = { t: 0, perfect: e.perfect };
        this.banner = null;
        this.pops.add(e.perfect ? 'BULLSEYE!' : 'PINNED!', this.w / 2, Lo.stageMid - 40 * u, { col: '#ffd23f', size: 64 * u, life: 2.2, rise: 10, rot: -0.07 });
        this.pops.add('+' + e.pts, this.w / 2, Lo.stageMid + 20 * u, { col: '#fff', size: 30 * u, life: 1.8, rise: 10 });
        break;
      case 'end': this.onEnd(e); break;
      case 'room': this.onRoom(e); break;
      case 'segLocal': this.fire(e.k, 0.6); this.hostDo('attack', 'fierce', 0.25); this.btn[e.k].down = 1; break;
      case 'freeLocal': this.btn[4].down = 1; break;
    }
  }

  onHit(e) {
    const Lo = this.L, u = Lo.u, ex = e.ex;
    const k = ex.type === 'decoy' ? 1 : e.k;
    this.missRun = 0;
    if (this.btn[e.k]) this.btn[e.k].down = 1;
    this.streakBump = 1;
    this.hostDo('attack', k === 3 ? 'happy' : 'fierce', ex.grill ? 0.3 : 0.75);
    this.hst.talk = 0.6;
    let str;
    if (e.special === 'decoy') str = 'Found you, Frank!';
    else if (e.special === 'chain') str = 'Objection! To ALL of it!';
    else if (ex.grill) str = L.pick(L.JABS[k], ex.v);
    else if (e.q === 0) str = L.KIND_TEXT[k].say;
    else str = L.LINES[ex.kind][ex.line][1];
    this.say = { str, t: 0, k };
    const big = e.q === 2;
    if (!ex.grill) {
      this.bark = { str: e.special === 'chain' ? L.pick(L.CHAIN_DONE, ex.v) : e.q === 0 ? L.pick(L.EARLY, ex.v) : L.pick(big ? L.OUCH_BIG : L.OUCH, ex.v), t: -0.12, mood: 'ouch' };
      this.stamp = { str: e.tag === 'read' ? 'CALLED IT!' : e.special ? 'BUSTED!' : big ? 'GOTCHA!' : e.q === 0 ? 'HALF CREDIT' : 'BLOCKED!', col: big ? '#ffd23f' : e.q === 0 ? '#c9c3dc' : KCOL[k], t: 0, big };
    }
    if (big && !ex.grill) this.airBump = 1;
    this.fire(k, big ? 1.3 : 1, () => {
      const [hx, hy] = this.fHead;
      this.impact(hx, hy, ex.grill ? 0.6 : e.q, KCOL[k], k);
      this.frankDo('hurt', k === 3 && !big ? 'love' : big && !ex.grill ? (e.special ? 'dizzy' : 'shock') : 'hurt', ex.grill ? 0.35 : 1.0);
      if (ex.grill) this.pops.add(['POW!', 'BAM!', 'ZING!', 'BONK!'][ex.v % 4], hx + (this.r() - 0.5) * 200 * u, hy - 100 * Lo.fs, { col: KCOL[k], size: 30 * u, life: 0.55, rot: (this.r() - 0.5) * 0.5 });
      if (!this.seat) this.pops.add('+' + e.pts, hx + (Lo.portrait ? 100 : 150) * u, hy + (Lo.portrait ? 90 : -40) * u, { col: big ? '#ffd23f' : '#fff', size: (big ? 28 : 22) * u, life: 0.8 });
    });
    // The blow itself registers on the same frame; the prop just follows through.
    this.f.sq.kick(1.5);
  }
  fire(k, pow, land) {
    const Lo = this.L;
    const [hx, hy] = this.fHead;
    if (land) land();
    this.shots.push({ k, pow, t: 0, life: 0.16, x0: Lo.hx + 120 * Lo.hs, y0: Lo.hy - 170 * Lo.hs, x1: hx, y1: hy + 20 * Lo.fs });
  }
  impact(x, y, q, col, k = -1) {
    const u = this.L.u, big = q >= 2;
    this.f.sq.kick(big ? 5 : 3.2); this.f.dx.kick((big ? 900 : 520) * (q < 1 ? 0.5 : 1)); this.f.lean.kick(big ? 5 : 3); this.f.ant.kick(25); this.f.tilt.kick(4);
    this.f.flash = 1;
    this.stop(big ? FX.gotchaStopSec : q >= 1 ? FX.hitStopSec : 0.02);
    this.shake(big ? FX.traumaGotcha : q >= 1 ? FX.traumaHit : 0.12);
    if (big) this.kick(1); else if (q >= 1) this.kick(0.4);
    this.hype = Math.min(1, this.hype + (big ? 0.7 : 0.3));
    this.scoreBump = 1; this.lagHold = FX.barHoldSec;
    this.marks.push({ x: x - 40 * u, y: y + 10 * u, t: 0, k, big, rot: this.r() * 3 });
    const n = big ? 18 : q >= 1 ? 10 : 6;
    const kind = k === 3 ? 'heart' : k === 2 ? 'paper' : 'star';
    this.fx.burst(x - 30 * u, y, n, { kind, cols: k === 2 ? ['#ffffff', KLIGHT[2]] : [col, '#ffffff', '#ffd23f'], speed: (big ? 620 : 420) * u, size: (big ? 11 : 8) * u, life: 0.65, dir: -0.6, spread: 4.5, g: 700 * u });
    this.fx.burst(x - 30 * u, y, big ? 12 : 6, { kind: 'spark', cols: ['#fff6c0', col], speed: 800 * u, size: 5 * u, life: 0.3, g: 0, drag: 5 });
    this.fx.add({ kind: 'ring', x: x - 30 * u, y, size: (big ? 150 : 90) * u, life: 0.32, col: big ? '#fff3a0' : '#ffffff' });
    if (big) {
      this.fx.burst(x, y - 90 * u, 4, { kind: 'char', chars: ['?', '!', '#', '?!'], cols: [col, '#fff'], speed: 560 * u, size: 10 * u, life: 0.8, dir: -Math.PI / 2, spread: 2.6, g: 500 * u, drag: 2 });
      if (this.debris.length < 26) for (let i = 0; i < 2; i++) this.debris.push({ x: (this.r() - 0.5) * 520, y: this.r() * 40, r: this.r() * 3, k: this.debris.length });
    }
  }
  onEnd(e) {
    const Lo = this.L, u = Lo.u;
    this.endT = 0; this.say = this.bark = this.stamp = this.tipBox = null;
    if (e.won) {
      this.frankDo('pinned', 'dizzy', 99); this.hostDo('cheer', 'happy', 99);
      this.shake(FX.traumaBig); this.kick(1.5); this.hype = 1; this.f.sq.kick(7);
      this.stop(FX.bigStopSec);
      const [hx, hy] = this.fHead;
      this.fx.burst(hx, hy, 40, { kind: 'star', cols: [...KCOL, '#fff'], speed: 900 * u, size: 12 * u, life: 1.1 });
      this.fx.confetti(0, -20, this.w, 120, u);
      if (this.seat) { this.pinFx = { t: 0 }; this.announce('FRANK IS PINNED!', this.seat.room.pinner ? `${this.nameOf(this.seat.room.pinner)} landed the last word` : '', '#ffd23f', 3, { big: 1 }); }
      this.cap('[crowd goes wild]');
    } else {
      this.frankDo('cheer', 'smug', 99); this.hostDo('recoil', 'sad', 99);
      this.announce(this.seat ? 'FRANK ESCAPES!' : 'WE\'RE OFF AIR', this.seat ? 'He outlasted the press corps.' : L.pick(['Frank talked out the clock.', 'And that\'s all the time we have!', 'Cut to commercial. Frank waves goodbye.'], this.d.seed), '#ff6b6b', 3, { big: 1 });
      this.cap('[sad trombone]');
    }
  }

  mateAt(id) {
    const m = this.mates.get(id);
    return m ? [m.x, m.y - 60 * this.L.u] : [this.L.hx, this.L.hy - 150 * this.L.hs];
  }
  onRoom(e) {
    const Lo = this.L, u = Lo.u, me = this.seat.id, [hx, hy] = this.fHead;
    const m = this.mates.get(e.a);
    switch (e.ev) {
      case EV.HIT:
        if (e.a !== me && m) {
          m.k = 1; m.say = L.pick(L.JABS[e.b] ?? L.BOT_BARKS, (this.t * 10) | 0); m.sayT = 0; m.col = KCOL[e.b];
          this.beams.push({ x0: m.x, y0: m.y - 70 * u, x1: hx, y1: hy + 30 * u, t: 0, col: KCOL[e.b] ?? '#fff' });
          this.f.sq.kick(1.2); this.lagHold = Math.max(this.lagHold, 0.15);
        }
        break;
      case EV.FOLLOW: {
        const [ax, ay] = this.mateAt(e.a), [bx, by] = this.mateAt(e.b);
        this.beams.push({ x0: bx, y0: by, x1: ax, y1: ay, t: -0.3, col: '#7dff6a', wide: true });
        const mine = e.a === me || e.b === me;
        this.pops.add(mine ? 'FOLLOW-UP! +' + (e.a === me ? LIVE.followPts : LIVE.followPts / 2) : 'FOLLOW-UP!', mine ? hx : ax, mine ? hy + 150 * Lo.fs : ay - 50 * u, { col: '#7dff6a', size: (mine ? 32 : 18) * u, life: 1.1 });
        if (mine) { this.shake(0.3); this.fx.burst(hx, hy, 14, { kind: 'star', cols: ['#7dff6a', '#fff'], speed: 500 * u, size: 9 * u }); }
        break;
      }
      case EV.FAULT: if (m) { m.say = 'Oof.'; m.sayT = 0; m.col = '#c9c3dc'; m.k = -1; } break;
      case EV.SCRUM:
        this.announce('FILIBUSTER!', 'Everyone counter the talking points together!', '#7dffea', 1.5, { big: 1 });
        this.frankDo('cheer', 'grin', 1.2); this.say = this.bark = this.stamp = null; this.shake(0.3); break;
      case EV.SEG:
        if (e.a !== me && m) { m.k = 1; this.beams.push({ x0: m.x, y0: m.y - 70 * u, x1: hx, y1: hy, t: 0, col: KCOL[e.b] }); this.f.sq.kick(1.5); }
        else if (e.a === me) this.impact(hx, hy, 0.6, KCOL[e.b], e.b);
        break;
      case EV.SCRUMWIN:
        this.announce('FILIBUSTER BROKEN!', `+${LIVE.scrumAirSec}s on the clock`, '#7dff6a', 1.6, { big: 1 });
        this.impact(hx, hy, 2, '#7dff6a'); this.frankDo('hurt', 'dizzy', 1.4); this.airBump = 1; break;
      case EV.SCRUMFAIL:
        this.announce('HE TALKED THROUGH IT', 'Frank regains some composure', '#ff6b6b', 1.5);
        this.frankDo('smug', 'smug', 1.2); break;
      case EV.TAPE:
        if (e.a === me) { this.announce('RATE LIMITED!', 'A colleague can cut you loose', '#ff5c5c', 1.3); this.say = this.bark = this.stamp = null; this.cap('[error tone]'); }
        else if (m) { this.pops.add('HELP!', m.x, m.y - 130 * u, { col: '#ff5c5c', size: 24 * u, life: 1.4 }); this.tip(this.touch ? `${this.nameOf(e.a)} is rate limited! Tap CUT LOOSE to free them.` : `${this.nameOf(e.a)} is rate limited! Press ${this.keyName('grab')} to cut them loose.`, 3, 'rescue'); }
        break;
      case EV.FREE: {
        const [x, y] = this.mateAt(e.b);
        this.fx.burst(x, y, 14, { kind: 'conf', cols: ['#ff5c5c', '#fff'], speed: 400 * u, size: 10 * u, life: 0.8 });
        if (e.a && e.a !== e.b) this.pops.add(e.a === me ? `RESCUED! +${LIVE.rescuePts}` : e.b === me ? `${this.nameOf(e.a)} freed you!` : 'RESCUED!', e.a === me || e.b === me ? this.w / 2 : x, e.a === me || e.b === me ? Lo.stageMid : y - 60 * u, { col: '#7dff6a', size: (e.a === me || e.b === me ? 30 : 18) * u, life: 1.2 });
        break;
      }
    }
  }

  clutterPos(c) {
    const s = this.L.slots[c.slot % this.L.slots.length];
    const bob = c.type === 'slip' ? Math.sin(c.t * 3 + c.v) * 8 * this.L.u - c.t * 6 * this.L.u : 0;
    return [s[0], s[1] + bob];
  }

  // ------------------------------------------------------------ update
  update(dt, raw = dt) {
    const d = this.d;
    this.t += raw;
    this.trauma = Math.max(0, this.trauma - FX.shakeDecayPerSec * raw);
    this.punch = damp(this.punch, 0, 9, raw);
    this.fx.step(dt || raw * 0.15); this.pops.step(raw);
    for (const b of this.btn) { b.down = Math.max(0, b.down - raw * 5); b.no = Math.max(0, b.no - raw * 3); b.glow = Math.max(0, b.glow - raw); }
    for (const k of ['say', 'bark', 'stamp', 'banner', 'tipBox', 'caption', 'pinFx']) if (this[k]) this[k].t += raw;
    if (this.banner && d?.phase === 'pin' && d.pin.t >= -0.3) this.banner = null; // make way for the pin meter
    if (this.banner && this.banner.t > this.banner.life) this.banner = null;
    if (this.tipBox && this.tipBox.t > this.tipBox.life) this.tipBox = null;
    if (this.caption && this.caption.t > 2) this.caption = null;
    for (const s of this.shots) s.t += raw;
    this.shots = this.shots.filter(s => s.t < s.life + 0.1);
    for (const s of this.beams) s.t += raw;
    this.beams = this.beams.filter(s => s.t < 0.35);
    for (const s of this.marks) s.t += raw;
    this.marks = this.marks.filter(s => s.t < 0.22);
    if (!d) return;
    this.exT += dt;
    if (d.over) this.endT += raw;

    const f = this.f, h = this.hst;
    for (const s of [f.sq, f.dx, f.lift, f.lean, f.ant, f.tilt, h.k]) s.step(raw);
    f.flash = Math.max(0, f.flash - raw / (FX.flashSec * 1.6));
    f.glitch = Math.max(0, f.glitch - raw);
    f.talk = Math.max(0, f.talk - raw * 1.1); h.talk = Math.max(0, h.talk - raw);
    if (f.hold > 0) f.hold -= raw;
    if (h.hold > 0) { h.hold -= raw; if (h.hold <= 0) { h.pose = 'idle'; h.expr = 'idle'; h.k.to = 0; } }
    if (h.hold > 0 && h.hold < 0.25) h.k.to = 0;

    // Where Frank wants to be.
    const ex = d.ex;
    let pose = 'idle', expr = this.hpFrac() < 0.35 ? 'sad' : 'happy', dx = 0, lean = 0, lift = 0;
    if (d.phase === 'intro') { pose = 'wave'; expr = 'grin'; f.talk = 0.6; }
    else if (ex && !ex.done) {
      const k = d.showing(ex);
      if (ex.type === 'bait') { pose = 'whisper'; expr = 'sly'; dx = -50; lean = -0.1; f.talk = Math.max(f.talk, ex.t < 1.6 ? 0.4 : 0); }
      else if (ex.type === 'chain') { pose = 'talk'; expr = 'grin'; f.talk = 0.8; lift = 10 + Math.sin(this.t * 20) * 4; }
      else if (k < 0) { pose = 'idle'; expr = 'flat'; }
      else { pose = KIND_POSE[k]; expr = KIND_EXPR[k]; if (k === 1) { dx = 40; lean = 0.06; } if (k === 0) dx = Math.sin(this.t * 3) * 26; if (k === 2) lift = 8; }
      if (ex.grill) { expr = 'panic'; pose = 'panic'; dx = Math.sin(this.t * 9) * 50; }
    } else if (this.seat?.room.scrum) { pose = 'talk'; expr = 'smug'; f.talk = 0.8; lift = 16; }
    if (d.phase === 'pin') { dx = Math.sin(d.pin.t * 5) * 30; lean = Math.sin(d.pin.t * 5) * 0.08; }
    if (f.hold > 0) { pose = f.pose; expr = f.expr; }
    if (d.over && d.won) { dx = 0; lean = 0.12; lift = -14; }
    if (d.over && !d.won) lift = Math.abs(Math.sin(this.t * 7)) * 30;
    f.curPose = pose; f.curExpr = expr;
    f.dx.to = dx; f.lean.to = lean; f.lift.to = lift;
    f.hands = blendHands(f.hands, pose, raw);

    const target = this.hpFrac();
    this.hpShown = target;
    if (this.lagHold > 0) this.lagHold -= raw; else this.hpLag = Math.max(target, this.hpLag - FX.barDrainPerSec * raw * 0.6);
    if (this.hpLag < target) this.hpLag = target;
    const sc = this.score;
    this.scoreShown = Math.abs(sc - this.scoreShown) < 2 ? sc : damp(this.scoreShown, sc, 12, raw);
    this.scoreBump = Math.max(0, this.scoreBump - raw * 4); this.streakBump = Math.max(0, this.streakBump - raw * 4);
    this.airBump = damp(this.airBump, 0, 5, raw);
    this.hype = Math.max(d.grilling || (d.over && d.won) ? 0.8 : 0, this.hype - raw * 0.8);
    this.grillA = damp(this.grillA, d.grilling ? 1 : 0, 8, raw);
    if (d.grilling && this.r() < raw * 40) this.fx.add({ kind: 'dot', x: this.r() * this.w, y: this.L.floorY + 20, vx: (this.r() - 0.5) * 60, vy: -200 - this.r() * 300, size: (3 + this.r() * 5) * this.L.u, life: 1.2, col: this.r() < 0.5 ? '#ffb21e' : '#ff5c3d' });
    if ((this.hpFrac() < 0.3 || d.phase2) && !d.over && this.r() < raw * 5) { const [x, y] = this.fHead; this.fx.add({ kind: 'puff', x: x + (this.r() - 0.5) * 80 * this.L.fs, y: y - 80 * this.L.fs, vx: (this.r() - 0.5) * 40, vy: -90 * this.L.u, size: 12 * this.L.u, life: 1, col: '#6d6680' }); }

    if (this.seat) {
      const others = this.seat.room.players.filter(p => p.id !== this.seat.id && !p.away);
      for (const id of [...this.mates.keys()]) if (!others.some(p => p.id === id)) this.mates.delete(id);
      others.forEach((p, i) => {
        let m = this.mates.get(p.id);
        if (!m) this.mates.set(p.id, m = { k: 0, sayT: 9, x: 0, y: 0, born: 0 });
        let [x, y] = this.L.mates[i] ?? this.L.mates[0];
        if (this.L.mateRow) { const u = this.L.u, cw = Math.min(150 * u, (this.w - 16) / 3 - 6); x = this.w / 2 + (i - (others.length - 1) / 2) * (cw + 6); y = this.L.mateRow.y + 93 * u; }
        Object.assign(m, { x, y, p });
        m.k = damp(m.k, 0, 6, raw); m.sayT += raw; m.born += raw;
      });
    }
  }

  // ------------------------------------------------------------ draw
  draw() {
    const c = this.c, d = this.d, Lo = this.L, { w, h, dpr } = this;
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over';
    if (!d) return;
    const shakeAmt = this.trauma * this.trauma * (this.prefs.shake ?? 1);
    const motion = this.prefs.motion ?? 1;
    let zoom = (1 + this.punch * FX.camPunch * motion + this.grillA * 0.02 * motion) * this.cam.zoom;
    if (Math.abs(zoom - 1) < 0.002) zoom = 1;
    const sx = shakeAmt * FX.shakeMaxPx * Lo.u * (Math.sin(this.t * 71) + Math.sin(this.t * 43.7) * 0.5) * 0.7;
    const sy = shakeAmt * FX.shakeMaxPx * Lo.u * (Math.sin(this.t * 59.3) + Math.sin(this.t * 37.1) * 0.5) * 0.7;
    c.save();
    const cx = w / 2 + this.cam.x, cy = Lo.camY + this.cam.y;
    if (zoom !== 1 || shakeAmt > 0.001 || this.cam.x || this.cam.y) {
      c.translate(w / 2 + sx, Lo.camY + sy);
      if (shakeAmt > 0.001) c.rotate(shakeAmt * FX.shakeMaxDeg * Math.PI / 180 * Math.sin(this.t * 31));
      c.scale(zoom, zoom);
      c.translate(-cx, -cy);
    }
    this.drawStage(c);
    c.restore();

    // grill heat haze and low-air vignette
    if (this.grillA > 0.02) this.drawFlames(c);
    const low = !d.over && d.phase === 'play' && this.air < T.lowAirSec;
    if (low || d.phase2 && !d.over) {
      const a = low ? 0.25 + 0.15 * Math.sin(this.t * 8) : 0.18;
      const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.7);
      g.addColorStop(0, 'rgba(255,0,40,0)'); g.addColorStop(1, `rgba(255,20,50,${a * Math.max(0.4, this.prefs.flash ?? 1)})`);
      c.fillStyle = g; c.fillRect(0, 0, w, h);
    }
    this.buttons = [];
    if (this.hud) drawHud(this, c);
    else if (this.hudOnlyBubble) drawBubble(this, c);
    this.pops.draw(c, w, this.hud && !this.noMeters ? Lo.top + Lo.barH + (Lo.portrait ? 0 : 10 * Lo.u) : 0);
    if (this.overlay) this.overlay(c, this);
  }

  drawStage(c) {
    const d = this.d, Lo = this.L, f = this.f, { w, h } = this;
    const bs = Lo.bs, ox = Lo.bx, oy = Lo.floorY - FLOOR * bs;
    // Overscan so shake and zoom never reveal an edge.
    const pad = Math.ceil(Math.max(w, h) * 0.08);
    const q = Math.min(this.dpr, 1.5);
    if (this.cam.zoom < 1 || Math.abs(this.cam.x) > pad || Math.abs(this.cam.y) > pad) {
      const P2 = Math.ceil(Math.max(w, h) * 0.6);
      const cv = backdrop(this.set, Math.round((w + P2 * 2) * 0.75), Math.round((h + P2 * 2) * 0.75), bs * 0.75, (ox + P2) * 0.75, (oy + P2) * 0.75);
      c.drawImage(cv, -P2, -P2, w + P2 * 2, h + P2 * 2);
    } else {
      // Whole device pixels keep the blit a straight copy.
      const P0 = Math.round(pad * q), cv = backdrop(this.set, Math.ceil(w * q) + P0 * 2, Math.ceil(h * q) + P0 * 2, bs * q, Math.round(ox * q) + P0, Math.round(oy * q) + P0);
      c.drawImage(cv, -P0 / q, -P0 / q, cv.width / q, cv.height / q);
    }
    c.save(); c.translate(ox, oy); c.scale(bs, bs); animateSet(c, this.set, this.t, this.hype); c.restore();

    // key light on the hot seat
    c.save(); c.globalCompositeOperation = 'lighter';
    const lc = d.grilling ? '255,140,60' : '255,240,210';
    const g = c.createLinearGradient(0, -50, 0, Lo.fy);
    g.addColorStop(0, `rgba(${lc},0.09)`); g.addColorStop(1, `rgba(${lc},0.02)`);
    c.fillStyle = g;
    for (let i = 0; i < 3; i++) { const a = (40 + i * 30) * Lo.fs, b = (190 + i * 60) * Lo.fs; poly(c, [Lo.fx - a, -60, Lo.fx + a, -60, Lo.fx + b, Lo.fy, Lo.fx - b, Lo.fy]); c.fill(); }
    c.restore();
    ell(c, Lo.fx, Lo.fy, 270 * Lo.fs, 40 * Lo.fs); c.fillStyle = 'rgba(255,240,210,.13)'; c.fill();

    // lingering scrap from earlier blows
    for (const p of this.debris) {
      c.save(); c.translate(Lo.fx + p.x * Lo.fs, Lo.fy + (p.y + 6) * Lo.fs); c.scale(Lo.fs, Lo.fs * 0.6); c.rotate(p.r); c.globalAlpha = 0.75;
      if (p.k % 3 === 0) { circ(c, 0, 0, 13); fs(c, '#e0a040', 3); } else { c.fillStyle = p.k % 3 === 1 ? '#fffaf0' : KLIGHT[p.k % 4]; c.fillRect(-14, -10, 28, 20); c.strokeStyle = INK; c.lineWidth = 2.5; c.strokeRect(-14, -10, 28, 20); }
      c.restore();
    }

    if (this.seat) this.drawMates(c);

    const ex = d.ex;
    const stress = 1 - this.hpFrac();
    if (ex?.type === 'decoy' && !(ex.done && ex.after > 0.9)) this.drawDecoys(c, ex);
    else {
      const k = ex && !ex.done && !ex.grill && (ex.type === 'dodge' || ex.type === 'swerve' || ex.type === 'poker') ? d.showing(ex) : -1;
      const o = { x: Lo.fx, y: Lo.fy, s: Lo.fs, shell: this.set, t: this.t, pose: f.curPose, expr: f.curExpr, hands: f.hands,
        roll: clamp(f.dx.x, -70, 70) * 0.8, dx: clamp(f.dx.x, -70, 70) * 0.2, lift: Math.max(-20, f.lift.x), lean: f.lean.x, tilt: f.tilt.x, squash: clamp(f.sq.x, -0.25, 0.3), ant: clamp(f.ant.x, -1.5, 1.5),
        talk: f.talk > 0.05 ? 1 : 0, look: [clamp(-0.7 + f.dx.x / 80, -1, 1), 0], prop: k >= 0 && f.hold <= 0 ? k : undefined,
        bulb: k >= 0 ? KCOL[k] : d.phase2 ? '#ff4d6d' : undefined, stress, sweat: d.grilling || d.phase === 'pin' ? 1 : stress > 0.4 ? stress : 0,
        glitch: f.glitch + (ex?.type === 'swerve' && !ex.turned && !ex.done ? 0.3 : 0), hot: d.grilling || d.phase2, blink: (this.t % 3.3) < 0.1,
        faceCol: d.phase2 && !d.over ? '#ff8a9a' : undefined };
      if (k === 1) o.look = [1, -0.5]; if (k === 2) o.look = [0.3, -1];
      if (ex && !ex.done && d.inGold(ex) && !ex.grill && ex.type !== 'poker') {
        const [hx, hy] = this.fHead;
        glow(c, hx, hy + 40 * Lo.fs, 260 * Lo.fs, '#ffd23f', 0.55);
      }
      drawFrank(c, o);
      if (f.flash > 0 && (this.prefs.flash ?? 1) > 0) {
        const [hx, hy] = this.fHead;
        c.save(); c.globalCompositeOperation = 'lighter'; glow(c, hx, hy + 30 * Lo.fs, 190 * Lo.fs, '#ffffff', 0.75 * f.flash * (this.prefs.flash ?? 1)); c.restore();
      }
      if (this.pinFx) this.drawPin(c);
    }

    // host and desk
    const hs = this.hst;
    if (!Lo.noHost) {
      const showDesk = !(Lo.portrait && ex?.type === 'decoy' && !(ex.done && ex.after > 0.9));
      if (showDesk) {
        drawHost(c, { x: Lo.hx, y: Lo.hy, s: Lo.hs, look: this.opts.look ?? 0, t: this.t, pose: hs.pose, k: clamp(hs.k.x, 0, 1.2), expr: d.phase === 'pin' ? 'fierce' : hs.expr, talk: hs.talk > 0 || (d.phase === 'intro' && d.phaseT < 1.2) ? 1 : 0 });
        drawDesk(c, this.set, Lo.hx + 20 * Lo.hs, Lo.hy, 330, Lo.hs, Lo.portrait ? '' : this.seat ? 'PRESS' : 'Q&A');
        deskProps(c, this.set, Lo.hx + 110 * Lo.hs, Lo.hy - 4 * Lo.hs, Lo.hs * 0.8, this.t);
        if (this.seat?.me?.tape > 0) this.drawTape(c, Lo.hx, Lo.hy - 110 * Lo.hs, 150 * Lo.hs);
      }
    }

    // projectiles
    for (const s of this.shots) {
      const k = sat(s.t / s.life);
      const x = lerp(s.x0, s.x1, k), y = lerp(s.y0, s.y1, k) - Math.sin(k * Math.PI) * 50 * Lo.u;
      c.save(); c.globalAlpha = s.t > s.life ? sat(1 - (s.t - s.life) / 0.1) : 1;
      c.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const k0 = Math.max(0, k - 0.5 + i * 0.1);
        line(c, [lerp(s.x0, s.x1, k0), lerp(s.y0, s.y1, k0) - Math.sin(k0 * Math.PI) * 50 * Lo.u + (i - 1) * 12 * Lo.u, x, y + (i - 1) * 6 * Lo.u], (10 - i * 2) * Lo.u * s.pow, i === 1 ? '#fff' : KCOL[s.k]);
      }
      if (k < 1) { badge(c, s.k, x, y, 20 * Lo.u * s.pow); }
      c.restore();
    }
    for (const b of this.beams) {
      if (b.t < 0) { c.save(); c.globalAlpha = 0.9; c.setLineDash([10 * Lo.u, 10 * Lo.u]); c.lineDashOffset = -this.t * 80; c.beginPath(); c.moveTo(b.x0, b.y0); c.quadraticCurveTo((b.x0 + b.x1) / 2, Math.min(b.y0, b.y1) - 120 * Lo.u, b.x1, b.y1); fs(c, null, 6 * Lo.u, b.col); c.restore(); continue; }
      const k = sat(b.t / 0.25), x = lerp(b.x0, b.x1, k), y = lerp(b.y0, b.y1, k) - Math.sin(k * Math.PI) * 60 * Lo.u;
      if (b.wide) continue;
      c.save(); c.globalAlpha = 1 - sat((b.t - 0.2) / 0.15); circ(c, x, y, 9 * Lo.u); fs(c, b.col, 3 * Lo.u); c.restore();
    }
    for (const m of this.marks) {
      const k = m.t / 0.22, r = (m.big ? 95 : 62) * Lo.u * outBack(k * 2.5);
      c.save(); c.globalAlpha = 1 - sat((k - 0.5) * 2);
      burst(c, m.x, m.y, r, 11, 0.62, m.rot, m.rot); fs(c, m.big ? '#ffd23f' : '#ffffff', 5 * Lo.u);
      burst(c, m.x, m.y, r * 0.62, 9, 0.6, -m.rot); c.fillStyle = m.k >= 0 ? KCOL[m.k] : '#7dff6a'; c.fill();
      c.restore();
    }
    this.fx.draw(c);
    crowd(c, w, Lo.crowdY, Lo.u * (Lo.portrait ? 0.8 : 1), this.t, this.hype * (this.prefs.motion ?? 1), SETS[this.set].crowd);
  }

  drawPin(c) {
    const Lo = this.L, p = this.pinFx, [hx, hy] = this.fHead;
    const k = outCubic(p.t / 0.18), s = Lo.fs * (1 + (1 - k) * 2.5);
    c.save(); c.translate(hx + 70 * Lo.fs, hy - 70 * Lo.fs - (1 - k) * 200 * Lo.u); c.rotate(0.6); c.scale(s, s); c.globalAlpha = sat(p.t * 8);
    poly(c, [-7, 0, 7, 0, 0, 90]); fs(c, '#d5deea', 5);
    rr(c, -34, -20, 68, 26, 10); fs(c, '#e8404f', 6);
    rr(c, -20, -80, 40, 64, 10); fs(c, '#ff5c6a', 6);
    rr(c, -40, -108, 80, 36, 16); fs(c, p.perfect ? '#ffd23f' : '#ff5c6a', 6);
    line(c, [-24, -96, 6, -96], 6, 'rgba(255,255,255,.7)');
    c.restore();
  }

  drawTape(c, x, y, r) {
    c.save(); c.translate(x, y);
    for (const a of [-0.35, 0.35]) {
      c.save(); c.rotate(a);
      c.fillStyle = '#ff3b4f'; c.fillRect(-r, -r * 0.16, r * 2, r * 0.32); c.strokeStyle = INK; c.lineWidth = Math.max(2, r * 0.04); c.strokeRect(-r, -r * 0.16, r * 2, r * 0.32);
      text(c, '429 · 429 · 429', 0, 1, r * 0.2, { face: P.MONO, fill: '#fff', max: r * 1.9 });
      c.restore();
    }
    c.restore();
  }

  drawMates(c) {
    const Lo = this.L, u = Lo.u, s = Lo.ms;
    if (Lo.mateRow) return;
    for (const m of this.mates.values()) {
      const p = m.p, col = CREW[p.slot % 4], pop = outBack(m.born / 0.4);
      c.save(); c.translate(m.x, m.y); c.scale(pop, pop);
      const open = this.seat.room.open?.by === p.id;
      if (open) glow(c, 0, -80 * s, 150 * s, '#7dff6a', 0.8);
      c.save(); c.beginPath(); c.rect(-200 * s, -400 * s, 400 * s, 400 * s + 4); c.clip();
      drawHost(c, { x: 0, y: -Math.max(0, m.k) * 10 * s, s, look: p.look, t: this.t + p.slot, flip: m.x > Lo.fx, pose: m.k > 0.3 ? 'attack' : p.tape > 0 ? 'recoil' : this.d.over && this.d.won ? 'cheer' : 'idle', k: Math.max(0, m.k), expr: p.tape > 0 || m.k < -0.2 ? 'shock' : m.k > 0.3 ? 'fierce' : 'idle', tie: col });
      c.restore();
      rr(c, -95 * s, -8 * s, 190 * s, 70 * s, 12 * s); fs(c, SETS[this.set].desk, 4);
      rr(c, -95 * s, -8 * s, 190 * s, 16 * s, 8 * s); fs(c, col, 4);
      if (p.tape > 0) this.drawTape(c, 0, -110 * s, 120 * s);
      c.restore();
    }
  }

  decoyPos(i) { return this.L.decoys[i]; }
  drawDecoys(c, ex) {
    const Lo = this.L, u = Lo.u;
    for (let i = 0; i < 3; i++) {
      const [x, y, s] = this.decoyPos(i), real = i === ex.real;
      const inn = outBack((ex.t - i * 0.06) / 0.35);
      let o = { x, y, s: s * Math.max(0.01, inn), shell: this.set, chair: false, t: 0.4, pose: 'idle', expr: 'happy', look: [0, 0] };
      if (real) {
        const jit = ex.first || this.d.round < 4 ? 1 : 0.7;
        Object.assign(o, { t: this.t, expr: (this.t % 1.6) < 0.8 ? 'happy' : 'shifty', sweat: 0.4 + 0.5 * jit, dx: Math.sin(this.t * 23) * 3 * jit, look: [Math.sin(this.t * 4), 0], blink: (this.t % 0.9) < 0.12, tilt: Math.sin(this.t * 5) * 0.05 * jit, lift: Math.abs(Math.sin(this.t * 6)) * 6 });
      }
      if (ex.done) {
        if (real) Object.assign(o, { expr: ex.result === 'miss' || ex.result === 'timeout' ? 'smug' : 'shock', pose: ex.result === 'gotcha' ? 'hurt' : 'cheer', t: this.t });
        else { o.alpha = sat(1 - ex.after * 1.5); o.lean = (i - 1 || 1) * ex.after * 1.5; o.expr = 'flat'; }
      }
      ell(c, x, y, 90 * s, 14 * s); c.fillStyle = 'rgba(20,8,30,.3)'; c.fill();
      drawFrank(c, o);
      if (!ex.done || real) {
        const by = y + 26 * u * (Lo.portrait ? 0.8 : 1);
        circ(c, x, by, 20 * Math.max(0.8, u)); fs(c, ex.done ? '#7dff6a' : CREAM, 4);
        text(c, this.touch ? String(i + 1) : this.keyName('c' + i) || String(i + 1), x, by + 1, 20 * Math.max(0.8, u), { face: P.DISPLAY, max: 30 * u });
      }
    }
  }

  drawFlames(c) {
    const { w, h } = this, Lo = this.L, a = this.grillA;
    const warn = this.d.grillT < T.grillWarnSec ? 0.55 + 0.45 * Math.sin(this.t * 18) : 1;
    c.save(); c.globalAlpha = a * 0.85 * warn;
    const g = c.createLinearGradient(0, h, 0, h * 0.45); g.addColorStop(0, 'rgba(255,90,20,.55)'); g.addColorStop(1, 'rgba(255,90,20,0)');
    c.fillStyle = g; c.fillRect(0, h * 0.45, w, h * 0.55);
    const base = Math.max(Lo.fy, Lo.floorY) + 30 * Lo.u, step = 54 * Lo.u, n = Math.ceil(w / step) + 1;
    [['rgba(255,70,40,.6)', 1], ['rgba(255,160,40,.6)', 0.68], ['rgba(255,235,120,.55)', 0.4]].forEach(([col, k], layer) => {
      c.beginPath(); c.moveTo(-step, h); c.lineTo(-step, base);
      for (let i = 0; i <= n; i++) {
        const x = i * step + (layer % 2) * step / 2, edge = 0.55 + 0.9 * Math.abs(x / w - 0.5) * 1.6;
        const fh = (70 + 35 * Math.sin(i * 1.7 + this.t * 8 + layer * 2) + 20 * Math.sin(i * 0.7 - this.t * 5)) * Lo.u * k * a * edge;
        const sway = Math.sin(this.t * 6 + i) * 10 * Lo.u, hw = step * 0.62;
        c.lineTo(x - hw, base);
        c.bezierCurveTo(x - hw, base - fh * 0.5, x + sway - hw * 0.1, base - fh * 0.6, x + sway, base - fh);
        c.bezierCurveTo(x + sway + hw * 0.2, base - fh * 0.55, x + hw, base - fh * 0.5, x + hw, base);
      }
      c.lineTo(w + step, base); c.lineTo(w + step, h); c.closePath();
      c.fillStyle = col; c.fill();
    });
    c.restore();
  }
}

function blendHands(cur, pose, dt) {
  const tgt = POSES[pose] ?? POSES.idle;
  return cur.map((h, i) => [damp(h[0], tgt[i][0], 22, dt), damp(h[1], tgt[i][1], 22, dt)]);
}
