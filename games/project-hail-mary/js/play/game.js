// Runs a puzzle: its stages, the partner's moves, spoken cues, hints and the frame around the view.
import { T, FEEL } from '../../core/tuning.js';
import { Clock, Buffer, Timing, leniency, hintDelay } from '../../core/feel.js';
import * as E from '../../core/play/index.js';
import { BARKS } from '../../core/barks.js';
import { WORDS, gloss } from '../../core/eridian.js';
import { PEOPLE } from '../story/index.js';
import { $, h, fill, ibtn, icon, chordGlyph } from '../ui.js';
import { timingBar, bindPress } from './controls.js';
import { VIEWS } from './views.js';

const KIND = { talk: 'Conversation', lab: 'Experiment', dial: 'Calibration', scan: 'Search', path: 'Expedition', fly: 'Piloting', beat: 'Steady hands', grow: 'Breeding' };
export const kindName = k => KIND[k] || 'Problem';
const MUSIC = { talk: 'contact', lab: 'think', dial: 'think', scan: 'mystery', path: 'tense', fly: 'voyage', beat: 'tense', grow: 'think' };

export class Game {
  /**
   * o: { puzzle, cues, kicker, seed, level, diorama, keep, resume, auto, net, partner }
   * net drives stages from outside: { me, send(a), ... }
   */
  constructor(app, o) {
    this.app = app; this.st = app.stage; this.o = o; this.P = o.puzzle; this.net = o.net || null;
    this.clock = new Clock(); this.buf = new Buffer(); this.cam = false;
    this.done = new Promise(r => { this.resolve = r; });
    this.auto = !!(o.auto || app.auto); this.level = o.level ?? app.prefs.level ?? 1;
    this.queue = []; this.fired = new Set(o.resume?.fired || []); this.miss = o.resume?.miss || 0; this.hints = 0; this.i = 0; this.idle = 0; this.busy = 0; this.barkT = 4;
    this.seed = o.resume?.seed ?? o.seed ?? 1;
  }
  get quick() { return this.app.quick; }
  sfx(n, g = 1, r = 1) { this.app.sound.play(n, g, r); }
  wait(s) { return this.clock.wait(this.quick ? 0.01 : s); }
  stat(o) { Object.assign($('hud').dataset, o); }

  async init() {
    const hud = $('hud'); hud.hidden = false; hud.className = '';
    for (const k of Object.keys(hud.dataset)) delete hud.dataset[k];
    this.el = {};
    for (const k of ['tl', 'tr', 'goal', 'say', 'note', 'side', 'ctl', 'crew', 'net']) { this.el[k] = $('h-' + k); this.el[k].replaceChildren(); this.el[k].className = ''; }
    this.hintBtn = ibtn('hint', 'Hint (H)', () => this.hint(), { id: 'hint' });
    fill(this.el.tr, this.hintBtn, ibtn('help', 'How to play', () => this.app.help(this.d?.k), { id: 'rules' }), ibtn('menu', 'Menu (Esc)', () => this.app.pause(), { id: 'pause' }));
    this.ro = new ResizeObserver(() => { this.dirty = true; });
    for (const id of ['h-top', 'h-left', 'h-right', 'h-bot', 'h-side']) this.ro.observe($(id));
    this.dock();
    if (this.net) { await this.net.ready(this); return; }
    const R = this.o.resume;
    await this.begin(R && this.P.stages[R.i] ? R.i : 0, R);
  }

  // ------------------------------------------------------------------ stages
  async begin(i, R) {
    const d = this.P.stages[i], o = { seed: (this.seed + i) >>> 0, easy: R ? !!R.easy : this.level === 0 };
    let s = R?.log ? E.replay(d, o, R.log) : null;
    this.log = s ? R.log.slice() : [];
    if (!s || s.over) { s = E.create(d, o); this.log = []; }
    this.i = i; this.opts = o;
    if (s.n) this.resumed = true;
    await this.mount(d, s, d.me ?? s.lead);
  }
  async mount(d, s, me) {
    this.unmount();
    this.d = d; this.s = s; this.me = me; this.aiT = T.aiThinkS; this.busy = 0; this.idle = 0; this.mercy = 0; this.stopT = 0; this.ended = false; this.stageMiss = 0; this.loading = true;
    this.stat({ kind: d.k, stage: this.i, me, over: '' });
    $('hud').dataset.theme = d.theme || '';
    const n = this.P.stages.length;
    this.o.kicker = this.net?.kicker?.() || this.o.kicker;
    fill(this.el.tl, h('div.kicker', this.o.kicker || kindName(d.k)), h('h2#h-title', d.title || this.P.title), n > 1 ? h('div.pips', this.P.stages.map((_, j) => h('i', { cls: j < this.i ? 'done' : j === this.i ? 'now' : '' }))) : null);
    this.goalText = h('span'); this.bar = h('i'); this.count = h('b');
    fill(this.el.goal, h('div.g', icon('target'), this.goalText, this.count), h('div.bar', this.bar));
    this.goalText.textContent = d.goal || '';
    this.el.note.replaceChildren(); this.el.side.replaceChildren(); this.el.ctl.replaceChildren(); this.el.side.className = ''; this.el.ctl.className = '';
    this.who();
    const V = this.view = new VIEWS[d.k](this, d);
    this.o.diorama?.hide(true);
    const first = (s.ev || []).slice();
    await V.init();
    if (this.dead || this.view !== V) { V.dispose(); return; }
    this.loading = false;
    const cur = this.app.sound.want;
    if (this.o.music !== false) this.app.sound.score(this.o.music || (this.o.cues && cur && cur !== 'theme' ? cur : MUSIC[d.k]));
    this.app.sound.ambience(V.amb || null);
    V.sync?.(true); V.draw?.(); this.progress();
    this.reframe(true);
    if (FEEL.reveal && this.app.prefs.motion > 0.3 && !this.quick && !this.st.fixed) { const g = { ...this.st.goal }; this.st.look({ ...g, size: g.size * T.revealZoom, yaw: g.yaw - T.revealTurnRad }, true); this.st.look(g); }
    V.event?.(first, -1); this.handle(first, -1);
    this.keep();
  }
  unmount() { this.dropCheck(); this.view?.dispose(); this.view = null; this.buf.clear(); }
  /** Who is playing which part. */
  who() {
    const team = this.s.duo || this.s.split, names = this.names();
    this.hintBtn.hidden = !!this.net?.live;
    if (!team && this.me === 0 && !this.net) { fill(this.el.crew); return; }
    fill(this.el.crew, (team || this.net ? [0, 1] : [this.me]).map(r => h('div.seat.r' + r, { cls: r === this.me ? 'me' : '', data: { role: r } }, icon(r ? this.partnerIcon : 'person'), h('span', names[r]), r === this.me ? h('em', 'you') : null)));
  }
  names() { return this.net?.names?.() || ['Grace', PEOPLE[this.P.partner]?.name || 'Rocky']; }
  get partnerIcon() { return this.eridian ? 'rocky' : 'person'; }
  get team() { return !!(this.s.duo || this.s.split); }
  get eridian() { return !!this.net || this.P.partner === 'rocky' || this.P.partner === 'kids'; }
  progress() {
    const [a, b] = E.progress(this.s, this.d);
    this.bar.style.width = (b ? Math.min(100, a / b * 100) : 0) + '%'; this.count.textContent = b > 1 ? `${a}/${b}` : '';
    this.stat({ prog: a, of: b, n: this.s.n });
    const t = E.turn(this.s, this.d);
    for (const e of this.el.crew.children) e.classList.toggle('turn', t.includes(+e.dataset.role) && t.length === 1);
    this.stat({ turn: t.includes(this.me) ? 'me' : 'them' });
  }
  keep() { if (this.o.keep && !this.auto && !this.dead && !this.over) this.o.keep({ id: this.P.id, i: this.i, seed: this.seed, easy: this.opts.easy, log: this.log, miss: this.miss, fired: [...this.fired] }); }

  // ------------------------------------------------------------------ acting
  get myTurn() { return !this.loading && !this.ended && E.turn(this.s, this.d).includes(this.me); }
  /** The player acts. */
  send(a, force) {
    if (this.dead || this.loading || this.ended || this.over || this.me < 0) return false;
    if (this.check && !force) return false;
    if (this.mercy > 0 && !force) return false;
    if ((this.busy > 0 || this.net?.pending) && !force) { this.buf.push(() => this.send(a)); return false; }
    this.idle = 0; this.hintBtn.classList.remove('nudge');
    const sk = !force && !this.auto && this.level > 0 && !this.net?.live && E.skill(this.s, this.d, a);
    if (sk && this.myTurn) { this.skillCheck(sk, a); return true; }
    if (this.net) return this.net.send(this.me, a);
    return this.apply(this.me, a);
  }
  apply(role, a) {
    if (!E.act(this.s, this.d, role, a)) { if (role === this.me && !this.auto) { this.sfx('deny', 0.5); this.view?.denied?.(a); } return false; }
    this.log.push([role, a[0], a[1] || 0, a[2] || 0]);
    this.after(this.s.ev, role);
    this.keep();
    return true;
  }
  /** React to a change of state, wherever it came from. */
  after(ev, role) {
    this.view?.event?.(ev, role);
    this.handle(ev, role);
    this.view?.sync?.(); this.view?.draw?.(); this.progress();
    if (this.s.over && !this.ended) this.finishStage();
  }
  hold(s) { if (!this.quick) this.busy = Math.max(this.busy, s); }
  handle(ev, role = -1) {
    for (const e of ev) {
      switch (e.e) {
        case 'cue': this.cue(e.c); break;
        case 'note': this.note(e.text); break;
        case 'info': this.note(e.text); break;
        case 'bonus': this.note(e.text, 'good'); this.sfx('pickup'); break;
        case 'good': if (e.text) this.note(e.text, 'good'); if (this.d.k !== 'beat' && this.d.k !== 'grow' && !(this.d.k === 'fly' && this.d.mode === 'hold')) this.sfx('good', 0.7); this.bark('good'); break;
        case 'bad': this.miss++; this.stageMiss++; if (e.text) this.note(e.text, 'bad'); this.sfx('bad', 0.8); this.st.shake(T.shakeBad); this.flash('bad'); this.bark('bad');
          if (!this.quick && !this.auto) { if (FEEL.hitStop) this.stopT = T.hitStopS; if (FEEL.mercy && role === this.me && !this.net?.live && this.d.k !== 'beat') this.mercy = T.missMercyS; }
          break;
        case 'learn': if (e.w?.length && this.app.learn?.(e.w)) { this.sfx('learn', 0.6); this.note(`New word: ${e.w.map(w => WORDS[w].gloss).join(', ')}`, 'good'); } break;
        case 'sig': this.signal(e); break;
      }
    }
  }
  flash(k) { const hud = $('hud'); hud.classList.remove('hit-' + k); void hud.offsetWidth; hud.classList.add('hit-' + k); }
  note(text, kind = '') {
    if (!text) return;
    fill(this.el.note, h('div.n', { cls: kind }, text)); this.noteT = T.noteS + text.length / 30;
  }
  /** A call between partners, sung in Eridian. */
  signal(e) {
    const w = e.w || []; if (!w.length) return;
    const el = h('div.sig.r' + e.role, icon(e.role ? 'rocky' : 'person'), chordGlyph(w.flatMap(x => WORDS[x]?.chords || [])), this.view?.mute && e.role !== this.me ? null : h('span', this.view?.say?.(e) || gloss(w)));
    fill(this.el.note, el); this.noteT = 3;
    if (!this.quick) this.app.sound.sing(w, { gap: T.chordShortS, gain: 0.7, rate: e.role ? 1 : 2 });
    this.view?.who(e.role ? 'rocky' : 'grace')?.sing(0.5);
  }

  // ---- timing checks attached to single actions
  lenient(zone = 1) { return leniency(this.level, zone, this.stageMiss, !this.net); }
  skillCheck(kind, a) {
    const t = new Timing(kind === 'hold' ? 'hold' : 'tap', { k: this.lenient(1.15), lead: 0.25, speed: 0.85 });
    const ui = timingBar(t);
    this.check = { t, ui, a };
    $('h-check').replaceChildren(ui.el); $('h-check').hidden = false; this.stat({ check: kind });
    bindPress(ui.btn, () => this.press(), () => this.release());
  }
  press() { const c = this.check; if (c) { const r = c.t.press(); if (r) this.checked(r); return true; } return this.view?.press?.(); }
  release() { const c = this.check; if (c) { const r = c.t.release(); if (r) this.checked(r); return true; } return this.view?.release?.(); }
  checked(r) {
    const { a } = this.check; this.dropCheck();
    if (r.g) { if (r.g === 2) this.sfx('perfect', 0.6); this.send(a, true); }
    else { this.miss++; this.stageMiss++; this.sfx('bad', 0.7); this.note('Not quite. Try again.', 'bad'); this.st.shake(T.shakeBad * 0.6); }
  }
  dropCheck() { if (!this.check) return; this.check = null; $('h-check').hidden = true; $('h-check').replaceChildren(); this.stat({ check: '' }); }

  hint() {
    if (this.loading || this.ended || this.over || this.net?.live) return;
    this.idle = 0; this.hintBtn.classList.remove('nudge');
    const a = E.ai(this.s, this.d, this.me);
    this.hints++; this.sfx('hint', 0.7);
    if (!a) { this.note(this.team ? `Wait for ${this.names()[1 - this.me]}.` : 'Keep going.'); return; }
    this.bark('hint', true);
    if (!this.view.hint?.(a)) this.note('Try the highlighted control.');
  }

  // ------------------------------------------------------------------ voices
  cue(c) {
    const L = this.o.cues?.[c]; if (!L || this.fired.has(c)) return;
    this.fired.add(c); this.queue.push(L);
  }
  bark(kind, sure) {
    if (!FEEL.barks || this.quick || this.queue.length || this.heard || (!this.net && (this.P.partner !== 'rocky' || this.P.solo))) return;
    if (!sure && (this.barkT > 0 || Math.random() > T.barkChance)) return;
    if (this.o.cues && Object.keys(this.o.cues).length) return;
    const who = this.me === 1 ? 'grace' : 'rocky', L = (BARKS[kind] || []).filter(l => l[0] === who);
    if (!L.length) return;
    this.barkT = T.barkGapS; this.speak(...L[Math.floor(Math.random() * L.length)]);
  }
  speak(who, text) {
    const P = PEOPLE[who], V = this.app.sound.voice;
    fill(this.el.say, h('div.line', { style: { '--c': P?.col || '#e8dcc8' }, cls: who === 'narr' ? 'narr' : '' }, who !== 'narr' ? h('b', P?.name || who) : null, h('span', text)));
    this.heard = this.quick ? null : V.say(who, text);
    this.sayT = this.quick ? 0.02 : this.heard ? this.heard.dur + 0.3 : 1.6 + text.length / 22;
    this.o.heard?.(who, text);
    const act = this.view?.who(who);
    if (act) { const hd = this.heard; act.mood(V.entry(who, text)?.mood); act.autoQuiet = true; if (this.view.D) this.view.D.line = { who, text, mood: act.feeling }; act.say(text, this.sayT, V.handle(hd)); }
  }
  get speaking() { return this.sayT > 0 || this.queue.length > 0; }
  hush() { this.queue = []; this.sayT = 0; if (this.heard) this.app.sound.voice.stop(); this.heard = null; this.el?.say.replaceChildren(); }

  // ------------------------------------------------------------------ endings
  async finishStage() {
    this.ended = true; this.dropCheck(); this.buf.clear(); const V = this.view, gone = () => this.dead || this.over || this.view !== V;
    const won = this.s.over === 1; this.stat({ over: won ? 'won' : 'lost' });
    if (this.net) { this.sfx(won ? 'win' : 'fail'); this.view?.end?.(won); this.bark(won ? 'win' : 'fail', true); this.net.ended(won); return; }
    this.view?.end?.(won);
    if (!won) {
      this.sfx('fail'); await this.wait(1);
      if (gone()) return;
      const v = await this.app.ask({ kind: 'result', kicker: this.P.title, title: 'That did not work', text: this.s.why || 'Have another go.', actions: [{ label: 'Try again', v: 'again', icon: 'undo' }, { label: 'Skip this problem', v: 'skip', cls: 'ghost' }] });
      if (gone() || v === null) return;
      if (v === 'skip') return this.skip();
      return this.change(() => this.begin(this.i));
    }
    const last = this.i + 1 >= this.P.stages.length;
    if (last) {
      this.sfx('win', 0.8);
      // anything the player raced past is still said
      for (const c of Object.keys(this.o.cues || {})) if (!this.fired.has(c) && !E.aside(this.P.stages, c)) this.cue(c);
    } else this.sfx('perfect', 0.6);
    await this.wait(last ? T.endHoldS : T.stageGapS);
    let waited = 0;
    while (!gone() && this.speaking && waited < (last ? T.cueEndWaitS * 2 : 4)) { await this.wait(0.2); waited += this.quick ? 1 : 0.2; }
    if (gone()) return;
    if (last) return this.finish({ won: true, left: this.quick ? [] : this.queue.slice(), miss: this.miss, hints: this.hints, stars: E.stars(this.miss + this.hints, this.P.par || 0) });
    await this.change(() => this.begin(this.i + 1));
  }
  async change(fn) {
    this.loading = true;
    if (!this.quick) { this.st.fadeGoal = 1; await this.wait(1 / T.fadePerS); }
    if (this.dead) return;
    try { await fn(); } catch (e) { console.error(e); this.finish({ won: true, skipped: true, left: E.untold(this.P.stages, this.o.cues, [...this.fired]), miss: this.miss, stars: 1 }); }
    this.st.fadeGoal = 0;
  }
  restart() { if (this.net || this.over || this.loading) return; this.ended = true; this.hush(); this.unmount(); this.change(() => this.begin(this.i)); }
  skip() { const left = E.untold(this.P.stages, this.o.cues, [...this.fired].filter(c => !this.queue.includes(this.o.cues[c]))); this.hush(); this.finish({ won: true, skipped: true, left, miss: this.miss, stars: 0 }); }
  finish(r) { if (this.over) return; this.over = true; this.resolve(r); }

  // ------------------------------------------------------------------ framing
  dock() { this.flank = this.st.h <= 520 && this.st.w > this.st.h * 1.2; $('hud').classList.toggle('flank', this.flank); }
  resized() { this.dock(); if (!this.loading) this.view?.draw?.(); this.reframe(); }
  reframe(snap) {
    const V = this.view; if (!V || this.loading) return;
    const st = this.st, c = V.cam, W = st.w, H = st.h, hud = $('hud');
    const top = $('h-top').getBoundingClientRect(), bot = $('h-bot').getBoundingClientRect(), side = this.el.side.getBoundingClientRect();
    let x0 = 0, x1 = W, y0 = top.bottom, y1 = bot.height ? bot.top + 16 : H;
    if (this.flank) {
      x0 = $('h-left').getBoundingClientRect().right; y0 = H * 0.12; y1 = H - 6;
      // a lone line of prompt sits under the scene and leaves it the whole width
      const slim = this.d?.k === 'scan'; hud.classList.toggle('slim', slim);
      if (slim) y1 = H - 48; else x1 = bot.left;
    } else if (W <= H) {
      const edge = bot.height ? this.el.ctl.getBoundingClientRect().top : H;
      hud.style.setProperty('--side', H - edge + 6 + 'px');
      hud.style.setProperty('--feed', top.bottom + 'px');
      y0 += Math.min(H * 0.07, 60); // room for a line of speech
      y1 = edge - (side.height ? side.height + 10 : 0);
    } else if (side.width) x1 = side.left;
    if (this.flank) { const r = $('h-right').getBoundingClientRect(); hud.style.setProperty('--low', H - r.top + 6 + 'px'); hud.style.setProperty('--room', Math.max(0, r.top - $('h-left').getBoundingClientRect().bottom - 12) + 'px'); }
    if (!this.flank) { const min = H * T.viewMinFrac; if (y1 - y0 < min) { const m = (y0 + y1) / 2; y0 = Math.max(0, m - min / 2); y1 = Math.min(H, y0 + min); } }
    const pad = T.viewPadPx, fw = Math.max(100, x1 - x0 - pad * 2), fh = Math.max(80, y1 - y0 - pad * 2);
    const size = Math.max(c.h / 2 * H / fh, c.w / 2 * H / fw);
    this.free = [x0, y0, x1, y1];
    st.shift = [((x0 + x1) / 2 - W / 2) / W, ((y0 + y1) / 2 - H / 2) / H];
    st.zoom = [size * 0.3, size * 3];
    st.look({ x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, size }, snap);
    if (snap) st.shiftNow = st.shift.slice();
  }

  // ------------------------------------------------------------------ frame and input
  update(dt) {
    if (this.dead) return;
    this.clock.tick(dt); this.buf.tick(dt); this.barkT -= dt;
    this.net?.update?.(dt);
    // speech
    if (this.sayT > 0) {
      this.sayT -= dt;
      if (this.sayT <= 0 && this.heard && this.app.sound.voice.busy(this.heard)) this.sayT = 0.2;
      if (this.sayT <= 0) { this.heard = null; this.gap = this.quick ? 0 : T.cueGapS; if (!this.queue.length) this.el.say.replaceChildren(); }
    } else if (this.queue.length && (this.gap = (this.gap || 0) - dt) <= 0) this.speak(...this.queue.shift());
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) this.el.note.replaceChildren();
    if (!this.view || this.loading) return;
    if (this.dirty) { this.dirty = false; this.reframe(); }
    this.mercy -= dt;
    // a mistake freezes the picture for an instant; the controls keep answering
    if (this.stopT > 0) this.stopT -= dt; else this.view.update(dt);
    if (this.check) { const r = this.check.t.tick(dt); this.check.ui.show(); if (r) this.checked(r); }
    if (this.busy > 0) this.busy -= dt;
    else if (this.buf.item && !this.net?.pending) this.buf.take()();
    if (this.ended || this.over) return;
    // the partner
    if ((!this.net || this.net.local) && (this.aiT -= dt) <= 0) {
      this.aiT = this.quick ? 0 : this.view.aiGap ?? T.aiStepS;
      const roles = this.auto ? [1 - this.me, this.me] : [1 - this.me];
      for (const r of roles) {
        if (r === this.me && !this.auto) continue;
        if (!this.auto && this.view.wait?.(r)) continue;
        const a = E.ai(this.s, this.d, r);
        if (a && (this.net ? this.net.send(r, a) : this.apply(r, a))) { if (!this.quick) this.aiT = Math.max(this.aiT, this.view.aiAfter?.(a, r) ?? T.aiThinkS * 0.6, this.busy); break; }
      }
    }
    if (!this.auto && this.myTurn && FEEL.hints && this.app.prefs.hints && (this.idle += dt) > hintDelay(this.level)) this.hintBtn.classList.add('nudge');
  }
  tap(x, y, touch) { if (this.ended && !this.net) { this.hurryUp(); return; } if (!this.loading && !this.check) { if (this.view) this.view.kbd = false; this.view?.tap(x, y, touch); } }
  hover(x, y) { if (!this.loading && !this.ended) this.view?.hover(x, y); }
  act(a) {
    if (this.loading || !this.view) return false;
    if (a === 'hint') { this.hint(); return true; }
    if (this.check) { if (a === 'confirm') { this.press(); return true; } if (a === 'cancel') { this.dropCheck(); return true; } return true; }
    if (this.ended) { if (a === 'confirm' && !this.net) { this.hurryUp(); return true; } return false; }
    if (this.o.key?.(a)) return true;
    return !!(this.view.act?.(a) || this.view.nav(a));
  }
  /** Move past the line being spoken. */
  hurryUp() { if (this.sayT > 0) { this.sayT = 0.001; if (this.heard) this.app.sound.voice.stop(); this.heard = null; } }
  up(a) { if (a === 'confirm' || (a === 'use' && this.d?.k === 'beat')) this.release(); }
  down(x, y, touch) { if (this.check) { this.press(); this.grab = true; return true; } if (!this.loading && !this.ended) return this.view?.down?.(x, y, touch); }
  swipe(a) { if (!this.loading && !this.ended && !this.check) this.view?.swipe?.(a); }
  drag(x, y, dx, dy) { this.view?.drag?.(x, y, dx, dy); }
  lift(x, y, lost) { if (this.grab) { this.grab = false; if (lost) this.check?.t.cancel(); else this.release(); return; } this.view?.lift?.(x, y, lost); }
  paused() { this.buf.clear(); this.dropCheck(); this.grab = false; this.view?.cancel?.(); }
  dispose() {
    if (this.dead) return; this.dead = true;
    this.ro?.disconnect(); this.clock.kill(); this.hush(); this.unmount();
    this.st.fadeGoal = 0;
    if (!this.over) { this.over = true; this.resolve(null); }
  }
}
