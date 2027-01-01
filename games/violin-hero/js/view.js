// Composes a frame: stage, fingerboard, effects and the heads-up display.
import { Stage } from './stage.js';
import { Highway, FONT, chevron } from './highway.js';
import { Fx } from './fx.js';
import { T, FEEL, STRINGS } from './tuning.js';
import { STARS } from './chart.js';
import { sectionAt } from './score.js';
import { TAU, clamp, lerp, damp, easeOut, easeBack, rgba, lin, glow, rrect, circle, star, line } from './paint.js';

const GOLD = '#ffd45e';
const SERIF = '"Playfair Display", Georgia, serif';
const GRADE = { perfect: ['PERFECT', '#fff1b8'], great: ['GREAT', '#8ff5d0'], good: ['GOOD', '#9cc8ff'], miss: ['MISS', '#ff6b7a'] };

export class View {
  constructor(cv) {
    this.cv = cv; this.g = cv.getContext('2d', { alpha: false });
    this.stage = new Stage(); this.hw = new Highway(); this.fx = new Fx(9);
    this.w = 1280; this.h = 720; this.dpr = 1;
    this.opts = { shake: 1, flash: 1, motion: 1, hud: true, keys: true, touch: false, speed: 1, offset: 0, labels: {}, hints: true, quality: 1 };
    this.mode = 'menu'; this.reset();
  }
  reset() {
    this.fx.clear(); this.hw.reset(); this.judge = null; this.shown = 0; this.banner = null; this.callouts = []; this.hint = null;
    this.multPop = 0; this.comboPop = 0; this.crowdLag = T.crowdStart; this.sec = -1; this.time = 0; this.hurt = 0; this.readyPop = 0; this.mates = []; this.ens = null; this.lastStar = 0; this.count = ''; this.sparkAcc = 0;
  }
  resize(w, h, dpr = 1) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    this.layout();
  }
  applyOpts(o) {
    Object.assign(this.opts, o);
    const s = this.stage; s.shake = this.opts.shake; s.flashAmt = this.opts.flash; s.motion = this.opts.motion;
    if (this.opts.quality >= 1 && this.opts.sharp) s.soft = 0;
    if (s.quality !== this.opts.quality) { s.quality = this.opts.quality; s.art = null; this.fx.max = s.fx.max = this.opts.quality < 1 ? 260 : 700; }
    this.hw.speed = this.opts.speed; this.layout();
  }
  layout() {
    const { w, h } = this, touch = this.opts.touch, manual = this.e ? !this.e.auto : false;
    this.tall = h > w * 1.05;
    this.u = clamp(Math.min(w / 1280, h / 720) * (this.tall ? 1.9 : 1), 0.62, 1.8);
    if (this.tall) this.u = clamp(w / 430, 0.75, 1.6);
    const u = this.u;
    let L;
    if (this.tall) {
      const padH = touch && manual ? clamp(h * 0.15, 96, 150) : 0;
      const width = Math.min(w * 0.94, 620), bottom = h - padH;
      const hit = bottom - (touch ? Math.max(70, h * 0.1) : 70 * u) - (padH ? -20 : 0);
      L = { cx: w / 2, top: h * 0.27, hit, width: width * 0.9, bottom: h };
      this.stageH = h * 0.46; this.pads = padH ? { y: h - padH, h: padH, split: w / 2, x0: 0, x1: w } : null;
    } else {
      const short = h < 500;
      const width = clamp(Math.min(w * 0.36, h * 0.72), 300, 760) * (touch ? 1.12 : 1);
      const side = touch && manual;
      const cx = w / 2;
      const hit = h - Math.max(h * (touch ? 0.17 : 0.15), 64);
      L = { cx: side ? w * 0.42 : cx, top: h * (short ? 0.1 : 0.2), hit, width: side ? Math.min(width, w * 0.46) : Math.min(width, w * 0.6), bottom: h };
      this.stageH = h;
      this.pads = side ? { x0: w * 0.70, x1: w, y: h * 0.3, h: h * 0.7, split: w * 0.85, sideBySide: true } : null;
    }
    if (this.hwOverride) Object.assign(L, this.hwOverride(w, h));
    this.hw.layout(L);
  }
  bind(e, sc, { looks = [0], marks } = {}) {
    this.e = e; this.sc = sc; this.reset(); this.mode = 'play';
    this.stage.setVenue(sc.song.venue);
    this.stage.setCast(looks, marks || (this.tall ? 'tall' : looks.length > 1 ? 'wide' : 'solo'));
    for (const p of this.stage.cast) { p.cheer = 0; p.mood = 0; p.ownPower = 0; p.hidden = false; }
    this.stage.dark = 0; this.stage.power = 0; this.stage.camT = { x: 800, y: 450, z: 1 };
    this.layout();
  }

  say(text, sub = '', col = '#ffffff', life = 1.8, big = false, serif = false) { this.banner = { text, sub, col, life, age: 0, big, serif }; }
  callout(text, col = GOLD) { this.callouts.push({ text, col, age: 0 }); if (this.callouts.length > 3) this.callouts.shift(); }

  // ------------------------------------------------------------ reactions
  on(ev) {
    const e = this.e, hw = this.hw, st = this.stage, me = st.cast[0], n = ev.n, q = this.opts.quality;
    const X = l => hw.xAt(l, 0), Y = hw.hitY, lw = hw.laneW;
    switch (ev.type) {
      case 'hit': {
        const nx = e.notes[n.i + 1];
        let dur = n.len || Math.min(0.4, nx ? nx.t - n.t : 0.4);
        if (!n.len) { let k = n.i + 1; while (e.notes[k] && e.notes[k].kind === 'slur') { dur = e.notes[k].t - n.t + (e.notes[k].len || 0.15); k++; } }
        hw.onHit(n, n.played, dur);
        if (me) { if (n.kind === 'pizz') me.pluck(n.lane, n.p); else if (n.kind === 'slur') me.finger(n.lane, n.p); else me.stroke(n.played, Math.max(0.1, dur), n.lane, n.p, n.acc || n.kind === 'open'); }
        const col = e.cresc ? GOLD : STRINGS[n.lane].color;
        const cnt = Math.round((ev.grade === 'perfect' ? T.sparksPerfect : ev.grade === 'great' ? T.sparksGreat : T.sparksGood) * q * (e.notes.length > 300 ? 0.7 : 1));
        if (FEEL.particles) for (const l of n.kind === 'open' ? [0, 1, 2, 3] : n.lane2 >= 0 ? [n.lane, n.lane2] : [n.lane]) {
          this.fx.burst(X(l), Y, n.kind === 'open' ? cnt >> 1 : cnt, { col: [col, '#ffffff', STRINGS[l].glow], speed: lw * 6, life: T.sparkLifeSec, size: lw * 0.045, dir: -Math.PI / 2 + n.played * 0.5, spread: 1.1, g: lw * 9 });
          if (ev.grade === 'perfect') this.fx.burst(X(l), Y, 2, { col: '#ffffff', speed: lw * 2.5, life: 0.4, size: lw * 0.12, kind: 'star', g: 0 });
        }
        if (n.kind === 'open') { st.addTrauma(0.25); this.fx.ring(hw.cx, Y, '#d9b0ff', lw, lw * 3.2, 0.4, 8, 0.3); if (FEEL.particles) this.fx.burst(hw.cx - n.played * hw.W / 2, Y, 24 * q, { col: ['#e0c0ff', '#ffffff'], speed: lw * 12, dir: n.played > 0 ? 0 : Math.PI, spread: 0.25, g: 0, life: 0.4, size: 5 }); }
        else if (n.acc) st.addTrauma(T.traumaHit * 2);
        this.judge = { g: ev.grade, age: 0, err: ev.err, text: n.kind === 'turn' ? 'BOW CHANGE' : ev.legato && e.auto ? 'LEGATO' : '' };
        this.comboPop = 1;
        if (FEEL.particles && (n.len > 0.5 || this.fx.r() < 0.12)) st.notesFrom(0, STRINGS[n.lane].glow, 1);
        break;
      }
      case 'miss':
        hw.onMiss(n); this.judge = { g: 'miss', age: 0, err: 0, text: '' }; this.hurt = 1;
        if (me) { me.stop(); me.mood = -1; this.moodT = 0.8; }
        if (ev.lost >= 10) { st.addTrauma(T.traumaMiss * 1.5); this.callout(`${ev.lost} streak lost`, '#ff8a94'); }
        break;
      case 'wrongWay': hw.wrong = 1; this.judge = { g: 'miss', age: 0, err: 0, text: n.dir > 0 ? 'BOW  →' : '←  BOW' }; break;
      case 'stroke': if (!e.holds.length) { hw.side[ev.dir > 0 ? 1 : 0] = 1; } break;
      case 'drop': this.judge = { g: 'miss', age: 0, err: 0, text: 'LET GO' }; if (me) me.stop(); hw.travelLeft = 0; break;
      case 'held': if (!n.tied && FEEL.particles) { this.fx.ring(X(n.lane), Y, STRINGS[n.lane].glow, lw * 0.3, lw * 0.9, 0.35, 5, 0.55); this.fx.burst(X(n.lane), Y, 10 * q, { col: [STRINGS[n.lane].glow, '#fff'], speed: lw * 4, kind: 'star', size: lw * 0.09, g: 0, life: 0.5 }); } break;
      case 'mult': this.multPop = 1; if (ev.mult <= 4 && !e.cresc) this.callout(`${ev.mult}× multiplier`, STRINGS[(ev.mult - 1) % 4].glow); break;
      case 'streak': this.say(`${ev.combo}`, 'NOTE STREAK', '#ffffff', 1.5); st.fireworks(4, 'spark', 0.7); st.flash(st.V.key, 0.4); break;
      case 'phrase':
        this.callout('Crescendo charge', GOLD);
        if (FEEL.particles) { const [mx, my] = this.meterPos(); for (let i = 0; i < 14; i++) { const sx = X(n.lane), d = 0.5 + i * 0.02; this.fx.add({ x: sx, y: Y, vx: (mx - sx) / d + (this.fx.r() - 0.5) * 200, vy: (my - Y) / d + (this.fx.r() - 0.5) * 200, life: d, size: 10 * this.u, col: GOLD, drag: 0, kind: 'star', rot: 0, vr: 8 }); } }
        break;
      case 'ready': this.readyPop = 1; this.callout('Crescendo ready!', GOLD); break;
      case 'refuse': this.refuse = 1; break;
      case 'crescOn':
        this.say('CRESCENDO', 'Double score', GOLD, 1.8, true); st.power = 1; st.addTrauma(T.traumaCrescendo); st.flash('#ffb040', 0.9); st.fireworks(6, 'fire', 1.2); st.lightning(); st.bump = 1;
        this.fx.ring(hw.cx, Y, GOLD, lw, this.w * 0.7, 0.7, 14, 0.4); break;
      case 'crescOff': st.power = this.ens?.tutti ? 1 : 0; break;
      case 'fail': st.power = 0; st.dark = 0.55; if (me) { me.stop(); me.mood = -1; this.moodT = 99; } break;
    }
  }

  update(dt, t) {
    this.time += dt;
    const e = this.e, st = this.stage;
    if (this.mode !== 'play' || !e) { st.update(dt, this.time * 1.8, 0.55); this.fx.update(dt); return; }
    const sc = this.sc, beat = t / sc.spb + (t < 0 ? 4000 : 0);
    const si = sectionAt(sc, Math.max(0, t)), sec = sc.sections[si];
    if (si !== this.sec && t >= 0) {
      const prev = sc.sections[this.sec]; this.sec = si;
      if (this.sec > 0 || t < 1) {
        if (!prev || sec.energy > prev.energy + 0.1) { if (sec.energy >= 0.85) { st.fireworks(6, sec.energy >= 1 ? 'fire' : 'spark'); st.flash(st.V.key, 0.6); st.lightning(); st.bump = 1; } }
        if (si > 0 && sec.label && (!this.banner || this.banner.age > 1) && sec.label !== prev?.label) this.section = { text: sec.label, age: 0 };
      }
    }
    if (this.section && (this.section.age += dt) > 2.4) this.section = null;
    st.energyT = t < 0 ? 0.25 : t > sc.length ? 0.5 : sec.energy * (0.55 + 0.45 * clamp(e.crowd * 1.3));
    st.hype = clamp(e.crowd * 0.9 + (e.combo > 20 ? 0.15 : 0));
    if (sc.song.venue === 2 && sec.energy > 0.85 && Math.floor(beat / 16) !== this.lastBar) { this.lastBar = Math.floor(beat / 16); st.lightning(); }
    const me = st.cast[0];
    if (me) { me.vibOn = e.vibrating; if (this.moodT > 0) { this.moodT -= dt; if (this.moodT <= 0) me.mood = 0; } else me.mood = e.crowd < 0.25 ? -0.6 : 0; }
    this.hw.update(dt, e);
    // sustain sparks
    if (FEEL.particles && e.holds.length) {
      this.sparkAcc += dt * T.holdSparksPerSec * this.opts.quality * (e.vibrating ? 1.5 : 1);
      while (this.sparkAcc > 1) { this.sparkAcc--; const h = e.holds[0]; this.fx.burst(this.hw.xAt(h.lane, 0), this.hw.hitY, 1, { col: e.vibrating && h.vib ? [GOLD, '#fff'] : [STRINGS[h.lane].color, STRINGS[h.lane].glow], speed: this.hw.laneW * 4.5, life: 0.4, size: this.hw.laneW * 0.04, spread: 0.7, g: 300 }); }
    }
    st.update(dt, beat, sc.spb); this.fx.update(dt);
    const score = this.ens ? (this.ens.rows.find(r => r.me)?.score ?? e.score) : e.score; // one scale for the whole quartet
    this.shown = this.shown > score ? score : damp(this.shown, score, T.scoreRollRate, dt); if (score - this.shown < 2) this.shown = score;
    if (this.judge && (this.judge.age += dt) > T.judgeShowSec) this.judge = null;
    if (this.banner && (this.banner.age += dt) > this.banner.life) this.banner = null;
    for (const c of this.callouts) c.age += dt; this.callouts = this.callouts.filter(c => c.age < 1.8);
    if (this.hint && (this.hint.age += dt) > this.hint.life) this.hint = null;
    this.multPop = damp(this.multPop, 0, 8, dt); this.comboPop = damp(this.comboPop, 0, 12, dt); this.hurt = damp(this.hurt, 0, 5, dt); this.readyPop = damp(this.readyPop, 0, 3, dt); this.refuse = damp(this.refuse || 0, 0, 6, dt);
    this.crowdLag = e.crowd > this.crowdLag ? e.crowd : damp(this.crowdLag, e.crowd, 2.5, dt);
    const stars = e.stars; if (stars > this.lastStar) { this.lastStar = stars; this.starPop = 1; }
    this.starPop = damp(this.starPop || 0, 0, 4, dt);
  }

  // ------------------------------------------------------------ drawing
  draw(t = 0) {
    const g = this.g, { w, h } = this;
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
    if (this.mode !== 'play' || !this.e) {
      if (this.menuTall) { const sh = Math.round(h * 0.62); g.fillStyle = '#0e0614'; g.fillRect(0, 0, w, h); this.stage.draw(g, w, sh); }
      else this.stage.draw(g, w, h);
      if (this.overlay) this.overlay(g, this);
      return;
    }
    const st = this.stage;
    if (this.tall && !this.fullStage) {
      g.fillStyle = st.V.dark; g.fillRect(0, 0, w, h);
      st.draw(g, w, this.stageH);
      g.fillStyle = lin(g, 0, this.stageH * 0.6, 0, this.stageH, rgba(st.V.dark, 0), st.V.dark); g.fillRect(0, this.stageH * 0.6, w, this.stageH * 0.4 + 1);
    } else st.draw(g, w, h);
    if (this.mates.length && this.opts.hud) this.drawMateTags(g);
    if (!this.hideHw) {
      // settle the eye on the board
      if (!this.tall) { g.fillStyle = lin(g, 0, h * 0.55, 0, h, 'rgba(0,0,0,0)', 'rgba(0,0,0,.45)'); g.fillRect(0, h * 0.55, w, h * 0.45); }
      const sh = st.trauma * st.trauma * this.opts.shake * 5 * this.u;
      g.save(); if (sh > 0.1) g.translate(Math.sin(this.time * 70) * sh, Math.cos(this.time * 53) * sh);
      this.hw.draw(g, this.e, t + this.opts.offset, this.sc, { accent: st.V.accent, flash: this.opts.flash, bowLen: this.tall ? 0.86 : 1.0, bowTravel: this.tall ? 0.1 : 0.13 });
      this.fx.draw(g);
      g.restore();
    }
    if (this.hurt > 0.02 || (this.e.crowd < 0.25 && !this.e.noFail)) {
      const a = Math.max(this.hurt * 0.25 * this.opts.flash, this.e.crowd < 0.25 && !this.e.noFail ? 0.25 + 0.1 * Math.sin(this.time * 6) : 0);
      if (a > 0.01) { const gr = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.75); gr.addColorStop(0, 'rgba(255,0,40,0)'); gr.addColorStop(1, `rgba(255,0,40,${a})`); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    }
    if (this.opts.hud && !this.hideHw) this.hud(g, t);
    if (this.overlay) this.overlay(g, this);
  }

  txt(s, x, y, size, col = '#fff', { align = 'center', font = `italic 800 ${size}px ${FONT}`, stroke = 0.2, base = 'alphabetic', alpha = 1 } = {}) {
    const g = this.g; g.font = font; g.textAlign = align; g.textBaseline = base;
    const a = g.globalAlpha; g.globalAlpha = a * alpha;
    if (stroke) { g.lineJoin = 'round'; g.lineWidth = size * stroke; g.strokeStyle = 'rgba(12,6,18,.85)'; g.strokeText(s, x, y); }
    g.fillStyle = col; g.fillText(s, x, y); g.globalAlpha = a;
  }
  meterPos() {
    const hw = this.hw, u = this.u;
    if (this.tall) return [this.w - 28 * u, hw.top + 62 * u];
    if (this.pads) return [Math.min(this.pads.x0 - 30, hw.xAt(3.6, 0.3) + 50 * u), Math.max(110 * u, hw.hitY - 190 * u)];
    return [Math.min(this.w - 40 * u, hw.xAt(3.6, 0.05) + 58 * u), hw.hitY - 175 * u];
  }

  hud(g, t) {
    const e = this.e, hw = this.hw, u = this.u, { w, h } = this, tall = this.tall;
    // ---- judgement + combo, riding above the board
    const jy = lerp(hw.top, hw.hitY, tall ? 0.42 : 0.5);
    if (e.combo >= 5) {
      const s = (tall ? 54 : 64) * u * (1 + this.comboPop * 0.12);
      this.txt(String(e.combo), hw.cx, jy - 34 * u, s, e.cresc ? GOLD : '#ffffff', { alpha: 0.5 + this.comboPop * 0.3, stroke: 0.12 });
    }
    if (this.judge) {
      const j = this.judge, [label, col] = GRADE[j.g], k = j.age / T.judgeShowSec, pop = 1 + 0.35 * Math.max(0, 1 - j.age / 0.09);
      const s = (j.text ? 24 : 30) * u * pop;
      this.txt(j.text || label, hw.cx, jy, s, col, { alpha: clamp((1 - k) * 2.5) });
      if (!j.text && (j.g === 'great' || j.g === 'good') && this.opts.timing !== false) this.txt(j.err < 0 ? 'EARLY' : 'LATE', hw.cx, jy + 20 * u, 15 * u, '#d8d0e8', { alpha: clamp((1 - k) * 2.5) * 0.9, font: `600 ${15 * u}px ${FONT}` });
    }

    // ---- score block, top left
    const sx = (tall ? 14 : 26) * u, sy = (tall ? 44 : 62) * u;
    { g.save(); g.scale(1, 0.5); const gr = g.createRadialGradient(0, 0, 0, 0, 0, 420 * u); gr.addColorStop(0, 'rgba(10,5,16,.75)'); gr.addColorStop(1, 'rgba(10,5,16,0)'); g.fillStyle = gr; g.fillRect(0, 0, 420 * u, 420 * u); g.restore(); }
    if (!tall) this.txt(`${e.chart.L.name.toUpperCase()} · ${e.chart.L.sub.toUpperCase()}`, sx, 24 * u, 15 * u, this.stage.V.accent, { align: 'left', font: `600 ${15 * u}px ${FONT}` });
    this.txt(Math.round(this.shown).toLocaleString('en-US'), sx, sy, (tall ? 34 : 46) * u, '#fff', { align: 'left' });
    const par = e.chart.par;
    for (let i = 0; i < 5; i++) {
      const lo = i ? STARS[i - 1] * par : 0, hi = STARS[i] * par, f = clamp((e.score - lo) / (hi - lo)), r = (tall ? 9 : 11) * u * (i === this.lastStar - 1 ? 1 + (this.starPop || 0) * 0.6 : 1);
      const x = sx + 10 * u + i * (tall ? 21 : 26) * u, y = sy + (tall ? 17 : 22) * u;
      star(g, x, y, r); g.fillStyle = 'rgba(20,10,30,.55)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = 'rgba(255,230,170,.45)'; g.stroke();
      if (f > 0) { g.save(); g.beginPath(); g.rect(x - r, y + r - 2 * r * f, 2 * r, 2 * r * f); g.clip(); star(g, x, y, r); g.fillStyle = GOLD; g.fill(); g.restore(); }
    }
    // crowd meter
    const cw = (tall ? 104 : 150) * u, chh = (tall ? 7 : 9) * u, cx0 = sx, cy0 = sy + (tall ? 34 : 44) * u;
    const cc = e.crowd < 0.3 ? '#ff4d5e' : e.crowd < 0.6 ? '#ffb52e' : '#3ee6a0';
    rrect(g, cx0 - 2, cy0 - 2, cw + 4, chh + 4, chh); g.fillStyle = 'rgba(10,5,16,.7)'; g.fill();
    rrect(g, cx0, cy0, Math.max(chh, cw * this.crowdLag), chh, chh / 2); g.fillStyle = 'rgba(255,255,255,.55)'; g.fill();
    rrect(g, cx0, cy0, Math.max(chh, cw * e.crowd), chh, chh / 2); g.fillStyle = cc; g.fill();
    if (!tall) this.txt(e.crowd < 0.3 ? 'Crowd restless' : e.crowd < 0.6 ? 'Crowd warming up' : e.crowd < 0.85 ? 'Crowd loves it' : 'Standing ovation', cx0 + cw + 10 * u, cy0 + 9 * u, 16 * u, cc, { align: 'left', font: `600 ${16 * u}px ${FONT}` });

    // multiplier medallion beside the board
    const m = e.mult * e.boost, R0 = (tall ? 22 : 34) * u, mr = R0 * (1 + this.multPop * 0.25);
    const MX = tall ? w / 2 + 30 * u : Math.max(R0 + 8, hw.xAt(-0.6, 0.05) - R0 - 26 * u), MY = tall ? 40 * u : hw.hitY - 60 * u;
    const base = Math.min(T.maxMult, 1 + Math.floor(e.combo / T.comboStep)), prog = base >= T.maxMult ? 1 : (e.combo % T.comboStep) / T.comboStep;
    const mc = e.cresc || e.boost > 1 ? GOLD : STRINGS[base - 1].color;
    if (base >= 4 || e.cresc) { g.globalCompositeOperation = 'lighter'; glow(g, mc, MX, MY, mr * 2.1, 0.55); g.globalCompositeOperation = 'source-over'; }
    circle(g, MX, MY, mr, 'rgba(15,10,22,.88)');
    g.lineCap = 'butt';
    for (let i = 0; i < T.comboStep; i++) { const a0 = -Math.PI / 2 + i / T.comboStep * TAU + 0.07; g.beginPath(); g.arc(MX, MY, mr - 3 * u, a0, a0 + TAU / T.comboStep - 0.14); g.lineWidth = 6 * u; g.strokeStyle = i < Math.round(prog * T.comboStep) ? mc : 'rgba(255,255,255,.16)'; g.stroke(); }
    this.txt(`${+m.toFixed(1)}×`, MX, MY + 1, mr * 0.9, mc === GOLD ? GOLD : '#fff', { base: 'middle', stroke: 0.1 });

    this.drawMeter(g);
    this.drawKeys(g);

    // ---- progress
    const pw = tall ? w : Math.min(w * 0.4, 520 * u), px = (w - pw) / 2, py = tall ? 0 : 14 * u, pr = clamp(t / this.sc.length);
    if (!tall) {
      this.txt(this.sc.song.title, w / 2, py + 30 * u, 20 * u, '#fff', { font: `italic 900 ${20 * u}px ${SERIF}`, alpha: 0.92 });
    }
    const by = tall ? 0 : py;
    g.fillStyle = 'rgba(0,0,0,.45)'; g.fillRect(px, by, pw, 5 * u);
    g.fillStyle = this.stage.V.accent; g.fillRect(px, by, pw * pr, 5 * u);
    g.fillStyle = 'rgba(255,255,255,.5)'; for (const s of this.sc.sections) if (s.t > 0) g.fillRect(px + pw * s.t / this.sc.length, by, 1.5, 5 * u);
    if (this.section) { const a = clamp(this.section.age * 4) * clamp((2.4 - this.section.age) * 2); this.txt(this.section.text.toUpperCase(), w / 2, tall ? hw.top - 6 * u : by + 56 * u, 17 * u, this.stage.V.accent, { alpha: a, font: `600 ${17 * u}px ${FONT}` }); }

    // ---- ensemble
    if (this.ens) this.drawEnsemble(g);

    // ---- callouts
    this.callouts.forEach((c, i) => {
      const a = clamp(c.age * 8) * clamp((1.8 - c.age) * 3), [mx2, my2] = this.meterPos();
      const x = tall ? w - 10 * u : mx2 > w - 220 * u ? mx2 - 44 * u : mx2 + 40 * u, y = (tall ? my2 + 110 * u : my2 + 60 * u) - (this.callouts.length - 1 - i) * 26 * u - easeOut(c.age * 3) * 8 * u;
      this.txt(c.text, x, y, 21 * u, c.col, { align: tall || x < mx2 ? 'right' : 'left', alpha: a });
    });

    // ---- banner
    if (this.banner) {
      const b = this.banner, k = b.age / b.life, s = easeBack(b.age / 0.35), a = clamp((1 - k) * 4);
      const y = h * (tall ? 0.2 : 0.24); let size = (b.big ? 76 : 60) * u * (tall ? 0.7 : 1);
      const face = px => b.serif ? `italic 900 ${px}px ${SERIF}` : `italic 800 ${px}px ${FONT}`;
      g.font = face(size); const raw = g.measureText(b.text).width; if (raw > w * 0.86) size *= w * 0.86 / raw;
      g.save(); g.globalAlpha = a; g.translate(w / 2, y); if (!b.serif) g.transform(1, 0, -0.12, 1, 0, 0); g.scale(s, s);
      g.font = face(size); const tw = Math.max(g.measureText(b.text).width, 200 * u) + 120 * u;
      g.fillStyle = lin(g, -tw / 2, 0, tw / 2, 0, 'rgba(10,5,15,0)', 'rgba(10,5,15,.75)', 'rgba(10,5,15,.75)', 'rgba(10,5,15,0)'); const bh = b.sub ? Math.max(size * 0.62, 26 * u) : size * 0.25;
      g.fillRect(-tw / 2 - 60 * u, -size * 0.95, tw + 120 * u, size * 0.95 + bh);
      g.fillStyle = b.col; g.fillRect(-tw / 2, bh, tw * easeOut(b.age * 2), 3 * u);
      this.txt(b.text, 0, 0, size, b.big ? lin(g, 0, -size * 0.8, 0, 0, '#fffbe0', b.col, '#ff8a1a') : b.col, { stroke: 0.1, font: face(size) });
      const ss = Math.max(size * 0.3, 15 * u);
      if (b.sub) this.txt(b.sub.toUpperCase(), 0, Math.max(size * 0.45, ss * 1.3), ss, '#fff', { font: `600 ${ss}px ${FONT}` });
      g.restore();
    }
    // ---- hint
    if (this.hint && (this.opts.hints || this.hint.force)) {
      const H = this.hint, a = clamp(H.age * 5) * clamp((H.life - H.age) * 3); let size = (tall ? 19 : 23) * u;
      g.font = `600 ${size}px ${FONT}`;
      const lines = [];
      H.text.split('\n').forEach((para, pi) => {
        let cur = '';
        for (const word of para.split(' ')) { const nx = cur ? cur + ' ' + word : word; if (cur && g.measureText(nx).width > w - 60 * u) { lines.push(cur); cur = word; } else cur = nx; }
        lines.push(cur); if (pi === 0) H.head = lines.length;
      });
      const tw = Math.max(...lines.map(l => g.measureText(l).width)) + 36 * u, th = lines.length * size * 1.2 + 18 * u;
      const y = tall ? (this.ens ? Math.max(hw.top, 100 * u + this.ens.rows.length * 17 * u + 66 * u) : Math.max(96 * u, hw.top - th - 34 * u)) : Math.max(hw.top + 10 * u, 84 * u), x = clamp(hw.cx, tw / 2 + 6, w - tw / 2 - 6);
      g.save(); g.globalAlpha = a; rrect(g, x - tw / 2, y, tw, th, 12 * u); g.fillStyle = 'rgba(14,8,22,.86)'; g.fill(); g.strokeStyle = H.col || GOLD; g.lineWidth = 2; g.stroke();
      lines.forEach((l, i) => this.txt(l, x, y + 9 * u + size * (0.95 + i * 1.2), size, i >= H.head ? '#f0e8f6' : (H.col || GOLD), { font: `600 ${size}px ${FONT}`, stroke: 0 }));
      g.restore();
    }
    if (this.count) { const f = this.countK || 0; this.txt(this.count, hw.cx, lerp(hw.top, hw.hitY, 0.55), 110 * u * (1.3 - easeOut(f * 3) * 0.3), '#fff', { base: 'middle', alpha: clamp(1.4 - f) }); }
  }

  drawMeter(g) {
    const e = this.e, u = this.u, tall = this.tall, [x, y] = this.meterPos();
    const H = (tall ? 70 : this.pads ? 120 : 160) * u, W = (tall ? 14 : 20) * u, top = y - H / 2;
    const X = x + (this.refuse || 0) * Math.sin(this.time * 80) * 5 * u;
    const lit = e.ready || e.cresc, pul = 0.5 + 0.5 * Math.sin(this.time * 8);
    this.meterBox = { x: X - 34 * u, y: top - 40 * u, w: 68 * u, h: H + 90 * u };
    if (lit) { g.globalCompositeOperation = 'lighter'; glow(g, '#ffb030', X, y, H * 0.7, 0.35 + pul * 0.25 + this.readyPop * 0.5, 1.4); g.globalCompositeOperation = 'source-over'; }
    // Stacked cells; half a meter is enough to fire.
    const cells = 8, gap = 3 * u, ch = (H - gap * (cells - 1)) / cells;
    rrect(g, X - W - 6 * u, top - 6 * u, W * 2 + 12 * u, H + 12 * u, 10 * u); g.fillStyle = 'rgba(14,8,20,.78)'; g.fill();
    g.lineWidth = 2 * u; g.strokeStyle = lit ? GOLD : 'rgba(255,230,180,.4)'; g.stroke();
    for (let i = 0; i < cells; i++) {
      const f = clamp(e.charge * cells - i), cw = W * (0.55 + 0.45 * i / (cells - 1)), cy = top + H - (i + 1) * ch - i * gap;
      g.fillStyle = 'rgba(255,255,255,.1)'; g.fillRect(X - cw, cy, cw * 2, ch);
      if (f > 0) { g.fillStyle = e.cresc && e.crescWarn && pul > 0.5 ? '#ffffff' : i >= cells / 2 ? (lit ? '#fff0a8' : GOLD) : (lit ? GOLD : '#e8962e'); g.fillRect(X - cw, cy + ch * (1 - f), cw * 2, ch * f); }
    }
    line(g, X - W - 10 * u, y, X + W + 10 * u, y, '#fff', 2 * u);
    const oy = top + H + (tall ? 26 : 34) * u, orr = (tall ? 17 : 24) * u;
    circle(g, X, oy, orr, lit ? GOLD : 'rgba(14,8,20,.85)'); g.lineWidth = 2 * u; g.strokeStyle = lit ? '#fff6d0' : 'rgba(255,230,180,.5)'; g.stroke();
    // crescendo hairpin
    g.beginPath(); g.moveTo(X + orr * 0.55, oy - orr * 0.42); g.lineTo(X - orr * 0.6, oy); g.lineTo(X + orr * 0.55, oy + orr * 0.42);
    g.lineJoin = 'round'; g.lineCap = 'round'; g.lineWidth = orr * 0.2; g.strokeStyle = lit ? '#3a1c00' : 'rgba(255,255,255,.65)'; g.stroke();
    if (e.ready) {
      const lab = this.opts.touch ? 'TAP!' : (this.opts.labels.cresc || 'Enter'), s = (tall ? 18 : 24) * u * (1 + pul * 0.08);
      this.txt(lab, tall ? X - 8 * u : X, top - 16 * u, s, GOLD);
    } else if (!tall) this.txt(e.cresc ? 'FORTISSIMO' : 'CRESCENDO', X, top - 14 * u, 15 * u, e.cresc ? GOLD : 'rgba(255,240,220,.8)', { font: `600 ${15 * u}px ${FONT}` });
  }

  keycap(g, x, y, label, col, on, size) {
    const u = this.u; g.font = `600 ${size}px ${FONT}`;
    const w = Math.max(size * 1.5, g.measureText(label).width + size * 0.8), h = size * 1.45;
    rrect(g, x - w / 2, y - h / 2 + (on ? 2 * u : 0), w, h, size * 0.3); g.fillStyle = on ? col : 'rgba(15,10,22,.8)'; g.fill(); g.lineWidth = 1.5; g.strokeStyle = rgba(col, 0.9); g.stroke();
    this.txt(label, x, y + size * 0.36 + (on ? 2 * u : 0), size, on ? '#140c18' : '#fff', { font: `600 ${size}px ${FONT}`, stroke: 0 });
    return w;
  }

  drawKeys(g) {
    const e = this.e, hw = this.hw, u = this.u, lab = this.opts.labels, { w, h } = this;
    const holding = e.holds.find(n => n.vib);
    // next stroke the bow hand owes
    let nextBow = null;
    if (!e.auto) for (let i = e.next; i < e.notes.length && i < e.next + 8; i++) { const n = e.notes[i]; if (n.st === 0 && n.hand) { if (n.t - e.t < 1.2) nextBow = n; break; } }
    if (this.opts.touch) {
      if (this.pads) {
        const P = this.pads;
        g.fillStyle = lin(g, 0, P.y, 0, P.y + P.h, 'rgba(10,6,16,.2)', 'rgba(10,6,16,.85)'); if (!P.sideBySide) g.fillRect(0, P.y, w, P.h);
        for (const d of [-1, 1]) {
          const i = d > 0 ? 1 : 0, x0 = i ? P.split : P.x0, x1 = i ? P.x1 : P.split, on = hw.side[i];
          const want = nextBow && (e.chart.L.anyWay || nextBow.dir === d), near = want ? clamp(1 - (nextBow.t - e.t) / 1.0) : 0;
          const bx = x0 + 6, by = P.y + 8, bw = x1 - x0 - 12, bh = P.h - 16;
          rrect(g, bx, by, bw, bh, 16); g.fillStyle = `rgba(${120 + on * 135 | 0},${70 + on * 120 | 0},${40 + on * 60 | 0},${0.55 + on * 0.4})`; g.fill();
          g.lineWidth = 2 + near * 3; g.strokeStyle = want ? rgba(GOLD, 0.4 + near * 0.6) : 'rgba(255,230,200,.35)'; g.stroke();
          const cx = bx + bw / 2, cy = by + bh / 2 - 6, r = Math.min(bw, bh) * 0.2;
          chevron(g, cx - d * r * 0.5, cy, r, d, r * 0.4, `rgba(255,240,220,${0.5 + on * 0.5})`); chevron(g, cx + d * r * 0.6, cy, r, d, r * 0.4, '#fff');
          this.txt(d > 0 ? 'DOWN-BOW' : 'UP-BOW', cx, by + bh - 10, 14 * Math.max(1, u * 0.9), 'rgba(255,240,220,.8)', { font: `600 ${14 * Math.max(1, u * 0.9)}px ${FONT}`, stroke: 0 });
        }
      }
      // vibrato button
      const r = Math.max(30, 32 * u);
      const vb = this.vibBox = this.tall ? { x: r + 8, y: Math.max(hw.top + 50 * u, this.ens ? 100 * u + this.ens.rows.length * 17 * u + 60 * u + r : 0), r } : { x: this.pads ? (this.pads.x0 + this.pads.x1) / 2 : w - r - 24, y: this.pads ? this.pads.y - r - 6 : h - r - 90, r };
      if (!e.autoVib) {
        const act = !!holding, on = e.vibrating;
        g.globalAlpha = act || on ? 1 : 0.4;
        circle(g, vb.x, vb.y, r, on ? GOLD : 'rgba(20,12,28,.75)'); g.lineWidth = 3; g.strokeStyle = GOLD; g.stroke();
        this.wave(g, vb.x, vb.y - 6, r * 1.1, on ? '#2a1600' : GOLD, on ? this.time * 30 : 0);
        this.txt('VIBRATO', vb.x, vb.y + r * 0.55, r * 0.36, on ? '#2a1600' : '#fff', { font: `600 ${r * 0.36}px ${FONT}`, stroke: 0 });
        g.globalAlpha = 1;
      } else this.vibBox = null;
      return;
    }
    this.vibBox = null;
    if (!this.opts.keys) return;
    const by2 = hw.hitY + Math.min(hw.laneW * 0.4, 46), ky = Math.min(h - 14 * u, by2 + 36 * u), ks = 16 * u;
    const fade = this.opts.keysAlways || e.t < 14 ? 1 : 0.55;
    g.globalAlpha = fade;
    for (let i = 0; i < 4; i++) this.keycap(g, hw.xAt(i, 0), ky, lab['s' + i] || 'ASDF'[i], STRINGS[i].color, e.down[i] > 0, ks);
    if (!e.auto) for (const d of [-1, 1]) {
      const x = hw.cx + d * (hw.W * 0.63 + 44 * u), y = Math.min(h - 26 * u, by2), on = hw.side[d > 0 ? 1 : 0] > 0.4;
      const want = nextBow && (e.chart.L.anyWay || nextBow.dir === d), near = want ? clamp(1 - (nextBow.t - e.t)) : 0;
      circle(g, x, y, 22 * u, on ? GOLD : 'rgba(15,10,22,.8)'); g.lineWidth = 2 + near * 3; g.strokeStyle = want ? GOLD : 'rgba(255,255,255,.4)'; g.stroke();
      chevron(g, x, y, 10 * u, d, 5 * u, on ? '#1a1020' : want ? GOLD : '#fff');
      this.keycap(g, x + d * 50 * u, y, lab[d > 0 ? 'bowR' : 'bowL'] || (d > 0 ? 'K' : 'J'), GOLD, on, ks);
    }
    g.globalAlpha = 1;
    if (holding && !e.autoVib) {
      const x = hw.xAt(holding.lane, 0), y = hw.hitY - hw.laneW * 1.25, on = e.vibrating;
      const bx = clamp(x, hw.cx - hw.W / 2 + 60 * u, hw.cx + hw.W / 2 - 60 * u);
      rrect(g, bx - 62 * u, y - 17 * u, 124 * u, 34 * u, 17 * u); g.fillStyle = on ? GOLD : 'rgba(15,10,22,.85)'; g.fill(); g.strokeStyle = GOLD; g.lineWidth = 2; g.stroke();
      this.txt(on ? 'VIBRATO' : `HOLD ${lab.vib || 'Space'}`, bx, y + 7 * u, 19 * u, on ? '#2a1600' : GOLD, { font: `italic 800 ${19 * u}px ${FONT}`, stroke: 0 });
    }
  }
  wave(g, x, y, w, col, ph) { g.beginPath(); for (let i = 0; i <= 20; i++) { const q = i / 20; g.lineTo(x - w / 2 + q * w, y + Math.sin(q * 12.6 + ph) * w * 0.13); } g.strokeStyle = col; g.lineWidth = 3; g.lineCap = 'round'; g.stroke(); }

  drawMateTags(g) {
    const F = this.stage.F; if (!F || this.tall) return; const u = this.u; // the standings carry the names on a phone
    this.mates.forEach((m, i) => {
      const k = i + 1; if (k >= this.stage.cast.length) return;
      const [x, y, s] = this.stage.mark(k), X = clamp(F.x + x * F.z, 60 * u, this.w - 60 * u), Y = Math.max(70 * u, F.y + (y - 470 * s) * F.z);
      if (Math.abs(X - this.hw.cx) < this.hw.W * 0.3 && !this.tall) return;
      this.txt(m.name, X, Y, 18 * u, m.col || '#fff');
      this.txt(m.waver ? 'NEEDS A LIFT' : m.combo >= 5 ? `${m.combo} streak` : '♪', X, Y + 18 * u, 14 * u, m.waver ? '#ff8a94' : '#e8dcf5', { font: `600 ${14 * u}px ${FONT}` });
    });
  }

  drawEnsemble(g) {
    const E = this.ens, u = this.u, tall = this.tall, { w } = this;
    const bw = (tall ? 140 : 230) * u, rows = E.rows, rh = (tall ? 17 : 26) * u;
    const left = tall ? 14 * u : w - bw - 24 * u, top = tall ? 100 * u : 84 * u;
    rrect(g, left - 8 * u, top - 8 * u, bw + 16 * u, rows.length * rh + 50 * u, 10 * u); g.fillStyle = 'rgba(12,7,18,.6)'; g.fill();
    if (E.net) { const fs = (tall ? 12 : 15) * u, y = top + rows.length * rh + 42 * u + fs; circle(g, left + 4 * u, y - fs * 0.33, 4 * u, E.net.startsWith('LIVE') ? '#ff5a7a' : '#9a8aa8'); this.txt(E.net, left + 14 * u, y, fs, '#e8dcf5', { align: 'left', font: `600 ${fs}px ${FONT}` }); }
    rows.forEach((r, i) => {
      const yy = top + i * rh + rh * 0.72, fs = (tall ? 14 : 19) * u;
      if (r.me) { g.fillStyle = 'rgba(255,212,94,.18)'; g.fillRect(left - 4 * u, top + i * rh, bw + 8 * u, rh); }
      circle(g, left + 6 * u, yy - fs * 0.33, 5 * u, r.col);
      this.txt(r.name, left + 18 * u, yy, fs, r.me ? GOLD : '#fff', { align: 'left', font: `600 ${fs}px ${FONT}`, stroke: 0 });
      this.txt(Math.round(r.score).toLocaleString('en-US'), left + bw, yy, fs, '#fff', { align: 'right', font: `600 ${fs}px ${FONT}`, stroke: 0 });
    });
    const hy = top + rows.length * rh + 8 * u;
    this.txt(E.tutti ? 'TUTTI! ×1.5' : 'HARMONY', left, hy + 12 * u, 14 * u, E.tutti ? GOLD : '#cdbfdc', { align: 'left', font: `600 ${14 * u}px ${FONT}`, stroke: 0 });
    rrect(g, left, hy + 20 * u, bw, 9 * u, 5 * u); g.fillStyle = 'rgba(255,255,255,.15)'; g.fill();
    rrect(g, left, hy + 20 * u, Math.max(9 * u, bw * clamp(E.tutti ? E.left : E.harmony)), 9 * u, 5 * u); g.fillStyle = E.tutti ? GOLD : lin(g, left, 0, left + bw, 0, '#c58bff', '#6ae0ff'); g.fill();
  }
}
