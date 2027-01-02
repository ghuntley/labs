// Runs the campaign: scenes, dialogue, choices and the puzzles between them.
import * as THREE from 'three';
import { untold } from '../core/play/index.js';
import { T } from '../core/tuning.js';
import { Guard, Clock, revealed, autoDelay } from '../core/feel.js';
import { holds, castOf, sceneAt, walk } from '../core/script.js';
import { has, mark } from '../core/save.js';
import { bookmark, markFor, kept } from '../core/resume.js';
import { PUZZLES } from '../core/puzzles/index.js';
import { WORDS, gloss } from '../core/eridian.js';
import { CHAPTERS, ACTS, FLAGS, FLAG_NOTES, PEOPLE, metBefore } from './story/index.js';
import { COL } from './gfx/fx.js';
import { damp } from './util.js';
import { Game, kindName } from './play/game.js';
import { $, h, fill, btn, ibtn, icon, toast, chordGlyph, wordIcon, stars } from './ui.js';

const STOP = Symbol('stop');
const QUIET = new Set(['set', 'cast', 'lore', 'music', 'pose', 'show', 'hide', 'word', 'fx']);

/** Story effects staged in the scene. Returns how long to hold for them. */
export function stageFx(app, d, name) {
  const st = app.stage, fx = st.fx, k = d.kit, snd = (n, g = 1) => app.sound.play(n, g);
  const a = d.get('grace') || [...d.actors.values()][0], [cx, cz] = d.centre || [0, 0];
  const at = k.fxAt[name] ? new THREE.Vector3(...k.fxAt[name]) : a ? a.pos.clone().setY(a.pos.y + 1.1) : new THREE.Vector3(cx, 1.2, cz);
  const flash = (r, g, b) => { st.flash.set(r, g, b); if (!st.post) veil(app, `rgba(${r * 400 | 0},${g * 400 | 0},${b * 400 | 0},${0.5 * st.opts.flash})`, 0.5); };
  k.on[name]?.();
  switch (name) {
    case 'whiteout': flash(0.9, 0.9, 0.95); return 0.5;
    case 'memory': snd('memory', 0.8); veil(app, 'memory', 1.4); return 0.7;
    case 'arms': snd('servo'); return 0.6;
    case 'fall': snd('fall'); st.shake(0.4); k.on.arms?.(); return 0.5;
    case 'clatter': snd('clatter'); fx.debris(at.x, 0.3, at.z, 10, 2.5, [0.6, 0.6, 0.65], 0.05); return 0.4;
    case 'vent': snd('vent'); fx.smoke(at.x, at.y, at.z, 14, { col: [0.8, 0.85, 0.9], size: 0.8, sp: 1.5, a: 0.5 }); return 0.8;
    case 'hiss': snd('hiss'); fx.smoke(at.x, at.y, at.z, 10, { col: [0.9, 0.85, 0.8], size: 0.5, sp: 1, a: 0.5 }); return 0.5;
    case 'cutoff': snd('cutoff'); st.shake(0.3); return 1.0;
    case 'power': snd('power'); flash(0.25, 0.2, 0.12); return 0.7;
    case 'throw': snd('throw'); fx.dart(at, at.clone().add(new THREE.Vector3(8, 4, -20)), COL.gold, 0.08, 1.2); a?.act('point', 1); return 0.6;
    case 'blast':
      snd('blast'); st.shake(0.9); flash(0.6, 0.35, 0.15);
      if (k.fxAt.far) { fx.glow(at.x, at.y, at.z, COL.fire, 60, 1.5, 1); fx.burst(at.x, at.y, at.z, COL.fire, 40, 30, 8, 1.5); }
      else if (k.fxAt.blast) fx.explode(at.x, at.y - 1, at.z, 1.5);
      else { fx.sparks(at.x, at.y + 0.5, at.z - 0.5, COL.ember, 40, 5, 0.8); fx.smoke(at.x, at.y, at.z, 8, { col: [0.3, 0.28, 0.26], size: 1 }); }
      return 1.0;
    case 'alarm': snd('alarm', 0.8); flash(0.4, 0.05, 0.03); return 0.6;
    case 'quake': snd('quake'); st.shake(1); fx.debris(cx, 2.6, cz, 14, 2, [0.5, 0.5, 0.5], 0.04); fx.sparks(cx + 1, 2.4, cz - 1, COL.ember, 20, 3); return 0.9;
    case 'groan': snd('groan'); st.shake(0.45); return 0.7;
    case 'crack': snd('crack'); st.shake(0.5); fx.sparks(at.x, at.y, at.z, COL.white, 20, 4); return 0.4;
    case 'clunk': snd('clunk'); st.shake(0.3); return 0.4;
    case 'knock': snd('knock'); for (let i = 0; i < 3; i++) fx.after(i * 0.3, () => fx.glow(at.x, at.y, at.z, COL.gold, 0.6, 0.3, 0.5)); return 1.0;
    case 'bang': snd('bang'); a?.act('work', 1.2); st.shake(0.2); for (let i = 0; i < 3; i++) fx.after(i * 0.35, () => fx.wave(at.x, at.y, at.z, 2.5, COL.air, 0.8)); return 1.0;
    case 'tap': snd('tap'); return 0.5;
    case 'slap': snd('slap'); st.shake(0.25); flash(0.2, 0.1, 0.1); return 0.4;
    case 'thump': snd('thump'); st.shake(0.4); d.get('rocky')?.act('high', 1); return 0.4;
    case 'static': snd('static', 0.8); return 0.8;
    case 'bell': snd('bell', 0.7); return 0.6;
    case 'chords': snd('chords'); d.get('kids')?.act('raise', 5); return 1.2;
    default: snd(name); return 0.3;
  }
}
/** A full-screen wash for transitions. */
export function veil(app, kind, s) {
  const v = $('veil'); if (!v || app.quick) return;
  v.className = ''; v.style.background = '';
  if (kind === 'memory') { void v.offsetWidth; v.style.animationDuration = s + 's'; v.className = 'memory'; }
  else { v.style.background = kind; v.style.transition = 'none'; v.style.opacity = 1; void v.offsetWidth; v.style.transition = `opacity ${s}s`; v.style.opacity = 0; }
}

export const flagsOf = n => new Set(FLAGS.filter((_, i) => (n >> i) & 1));
export const maskOf = set => FLAGS.reduce((m, f, i) => m | (set.has(f) ? 1 << i : 0), 0);
/** The looks a scene will need before the next one. */
function looksFrom(beats, i) { const out = new Set(); for (const b of beats.slice(i)) { if (b.k === 'set') break; for (const x of walk([b])) if (x.k === 'cast' || x.k === 'enter') for (const c of castOf(x.args)) out.add(c.look); } return [...out]; }

export class Director {
  constructor(app) {
    this.app = app; this.st = app.stage; this.clock = new Clock(); this.guard = new Guard(); this.dead = false; this.line = null; this.skipping = false; this.autoSet = null; this.cam = true; this.voice = app.sound.voice; this.log = [];
    this.flags = flagsOf(app.data.flags);
    this.build();
  }
  build() {
    this.who = h('div#who'); this.text = h('p#text'); this.opts = h('div#choices');
    this.box = h('div#talk.panel', { role: 'button', tabindex: '0', 'aria-label': 'Continue', onclick: () => this.advance(), snd: 'none' }, this.who, this.text, h('span.more', icon('right')));
    const tool = (label, fn, o) => { const b = btn(label, () => { fn(); b.blur(); }, { cls: 'ghost sm', ...o }); return b; };
    this.autoBtn = tool('Auto', () => { const on = !this.autoOn; this.app.setPref('auto', on); this.autoSet = on; this.showAuto(); }, { id: 'autoplay', pressed: false, icon: 'auto', title: 'Advance automatically' });
    this.againBtn = tool('Replay', () => this.replay(), { id: 'replay', icon: 'undo', title: 'Hear this line again (R)' });
    this.skipBtn = tool('Skip', () => this.skip(), { id: 'skip', icon: 'skip', title: 'Skip to the next choice or puzzle' });
    this.chap = h('div#chap'); this.cardEl = h('div#card'); this.tools = h('div#s-tools', this.againBtn, this.autoBtn, this.skipBtn);
    fill($('story'), h('div#s-top', this.chap, h('div.row', ibtn('log', 'Lines so far', () => this.showLog(), { id: 's-log' }), ibtn('book', 'Notebook', () => this.app.codex(), { id: 's-codex' }), ibtn('menu', 'Menu (Esc)', () => this.app.pause(), { id: 'pause2' }))),
      this.cardEl, h('div#s-bot', this.opts, this.tools, this.box));
    this.talking(false);
  }
  get d() { return this.app.view; }
  ok() { if (this.dead) throw STOP; }
  async w(p) { const v = await p; this.ok(); return v; }
  get still() { return this.skipping || this.app.quick; }
  wait(s) { return this.w(this.clock.wait(this.still ? 0 : s)); }

  // ------------------------------------------------------------------ saving
  save(at = this.i) {
    const d = this.app.data, C = CHAPTERS[this.ch];
    if (at >= C.beats.length && CHAPTERS[this.ch + 1]) { mark(d, 'done', this.ch); d.ch = this.ch + 1; d.beat = 0; }
    else { d.ch = this.ch; d.beat = Math.min(511, at, C.beats.length - 1); }
    d.flags = maskOf(this.flags);
    this.app.store.set('mark', null);
    this.app.save();
  }
  /** Every line leaves a bookmark on this device; the shared checkpoint follows at scenes and on leaving. */
  mark() { const d = this.app.data; if (!this.dead && this.C && d.ch === this.ch && this.i > d.beat) this.app.store.set('mark', markFor(d, Math.min(511, this.i))); }
  flush() { const m = bookmark(this.app.data, this.app.store.get('mark'), CHAPTERS); if (m && !this.dead && this.C) this.save(m.beat); }

  async start(ch, beat = 0) {
    const m = bookmark(this.app.data, this.app.store.get('mark'), CHAPTERS);
    if (m && beat > 0 && ch === this.app.data.ch && beat === this.app.data.beat) beat = m.beat;
    this.ch = Math.max(0, Math.min(CHAPTERS.length - 1, ch)); this.i = beat;
    if (beat === 0) this.app.store.set('game', null);
    // arriving partway through the book, the notebook knows what came before
    const before = metBefore(this.ch); for (const id of before.lore) this.app.lore(id, true); this.app.learn(before.words, true);
    try {
      while (this.ch < CHAPTERS.length) {
        await this.chapter();
        mark(this.app.data, 'done', this.ch); this.ch++; this.i = 0;
        if (this.ch >= CHAPTERS.length) break;
        this.save();
      }
      await this.ending();
    } catch (e) { if (e !== STOP) { console.error(e); this.app.fail('The story could not continue. Your progress is saved.'); } }
  }

  async chapter() {
    const C = this.C = CHAPTERS[this.ch], A = ACTS[C.act];
    if (this.i >= C.beats.length) this.i = 0;
    document.body.dataset.ch = C.id;
    fill(this.chap, h('div.kicker', `Part ${C.act + 1} · ${A.title}`), h('b', `${C.i + 1}. ${C.title}`));
    this.app.screen('story'); this.talking(false); this.app.input.target = this;
    if (!this.app.quick) this.voice.open(C.id, CHAPTERS[this.ch + 1]?.id);
    if (this.i > 0) {
      const s = sceneAt(C.beats, this.i, this.flags);
      let dark = false;
      for (const b of C.beats.slice(0, this.i)) {
        if (!holds(b, this.flags)) continue;
        if (b.k === 'say') this.remember(b.who, b.text);
        if (b.k === 'lore') for (const id of b.args) this.app.lore(id, true);
        if (b.k === 'word') this.app.learn(b.args, true);
        if (b.k === 'set') dark = false;
        if (b.k === 'fx') { if (b.args[0] === 'blackout') dark = true; if (b.args[0] === 'wake') dark = false; }
      }
      if (s.set) {
        await this.scene(s.set, s.cast.map(c => c.look)); await this.w(this.d.cast(s.cast));
        for (const [id, p] of Object.entries(s.poses)) this.d.pose(id, p, true);
        for (const p of s.shown) this.d.show(p, true, true);
        if (s.music) this.music(s.music);
        this.d.frame(null, true); this.fresh = false;
        if (dark) this.dark(true, true);
      }
    } else { this.save(); this.card = true; }
    for (; this.i < C.beats.length; this.i++) {
      const b = C.beats[this.i];
      document.body.dataset.beat = this.i;
      if (!holds(b, this.flags)) continue;
      if (this.card && !QUIET.has(b.k)) {
        this.card = false;
        const first = !C.i || CHAPTERS[C.i - 1].act !== C.act;
        fill(this.cardEl, h('div.kicker', first ? `Part ${C.act + 1} · ${A.title}` : `Chapter ${C.i + 1}`), h('div.ct', C.title), first ? h('div.cs', A.sub) : null);
        this.cardEl.className = ''; void this.cardEl.offsetWidth; this.cardEl.className = 'show';
        this.app.sound.play('chapter', 0.7);
        if (this.d && !this.d.def.vista && this.d.held !== 'lids') this.d.wide(true);
        await this.wait(this.app.prefs.motion > 0.3 ? T.chapterHoldS : 0.4);
      }
      if (b.k === 'say' || b.k === 'choice') this.mark();
      await this.beat(b);
    }
    this.skipping = false; this.talking(false);
    await this.wait(0.6);
  }

  // ------------------------------------------------------------------ staging
  dark(on, snap) {
    const was = this.isDark; this.isDark = on; const st = this.st, L = this.d?.kit.lids, lids = !!L;
    // behind heavy lids a little light still comes through
    st.fadeGoal = on ? (lids ? 0.55 : 1) : 0; st.daze = on && lids ? 1 : 0;
    document.body.classList.toggle('dazed', on && lids && !st.post);
    if (lids) {
      for (const a of this.d.actors.values()) a.root.visible = !on;
      if (on) { this.stirred = 0; this.d.uncover(); this.d.held = 'lids'; this.camHold = 99; st.look({ x: L.x, y: L.y, z: L.z, yaw: L.yaw, pitch: L.pitch, size: L.dist * Math.tan(st.camera.fov * Math.PI / 360) }, true); }
      else if (was) { this.d.held = null; this.camHold = 0; this.d.frame(null, true); st.post?.cut(); }
    }
    if (snap || this.still) { st.fade = st.fadeGoal; st.dazeNow = st.daze; }
    document.body.classList.toggle('dark', on);
  }
  async scene(id, looks = []) {
    this.talking(false);
    if (this.isDark) this.dark(false);
    const d = await this.w(this.app.scene(id, [...looks, ...looksFrom(this.C.beats, this.i + (this.C.beats[this.i]?.k === 'set' ? 1 : 0))]));
    this.userCam = false; this.fresh = true; this.camHold = 0;
    this.app.sound.ambience(d.o.dark ? null : d.def.amb || null);
    this.app.input.yawLimit = [d.yaw, d.def.vista ? 1.2 : 0.6];
    document.body.dataset.set = d.name;
  }
  music(m) { this.mus = m; this.app.sound.score(m); }
  remember(who, text) { this.log.push({ who, text }); if (this.log.length > T.logLines) this.log.shift(); }
  showLog() {
    const cur = this.line; let heard = false;
    const rows = this.log.map(l => {
      const who = PEOPLE[l.who], can = this.voice.live && this.voice.entry(l.who, l.text), told = l.who === 'narr';
      return h(can ? 'button.said' : 'div.said', { style: { '--c': who?.col || '#c8d4e4' }, cls: told ? 'told' : '', snd: 'none', onclick: can ? () => { heard = true; this.voice.say(l.who, l.text, { aside: true }); } : null }, told ? null : h('b', who?.name || l.who), h('span', l.text));
    });
    this.app.dialog('Lines so far', rows.length ? h('div.saidlist', rows) : h('p.note', 'Nothing has been said yet.'), { kind: 'log', onclose: () => { if (heard) { this.voice.stop(); if (cur && this.line === cur) this.replay(); } } });
    const body = $('dlg-body'); body.scrollTop = body.scrollHeight;
  }

  async beat(b) {
    const a = b.args || [], d = this.d;
    switch (b.k) {
      case 'set': if (this.i > 0 && this.C.beats[this.i] === b) this.save(); await this.scene(a[0]); break;
      case 'cast': if (d) await this.w(d.cast(castOf(a))); break;
      case 'enter': if (d) for (const c of castOf(a)) await this.w(d.enter(c, this.still)); break;
      case 'exit': for (const id of a) d?.leave(id, this.still); break;
      case 'go': if (d) { const p = d.go(a[0], a[1], this.still); if (!this.still) await this.w(Promise.race([p, this.clock.wait(1.2)])); } break;
      case 'act': if (!this.still) d?.act(a[0], a[1]); break;
      case 'pose': d?.pose(a[0], a[1], this.still || this.fresh); break;
      case 'show': case 'hide': for (const p of a) d?.show(p, b.k === 'show', this.still); break;
      case 'fx': await this.fx(a[0]); break;
      case 'music': this.music(a[0]); break;
      case 'cam': if (d) { d.cam(a[0], this.still); this.camHold = 1; } break;
      case 'wait': await this.wait(+a[0] || 1); break;
      case 'flag': this.flags.add(a[0]); break;
      case 'title': fill(this.cardEl, h('div.ct', b.text)); this.cardEl.className = ''; void this.cardEl.offsetWidth; this.cardEl.className = 'show'; break;
      case 'chord': if (!this.still) this.app.sound.sing(a); break;
      case 'lore': for (const id of a) this.app.lore(id, this.skipping); break;
      case 'word': { const got = this.app.learn(a, true); if (got.length && !this.skipping) { toast(got.map(w => WORDS[w].gloss).join(', '), { title: got.length > 1 ? 'New Eridian words' : 'New Eridian word', icon: 'note', kind: 'word' }); this.app.sound.play('learn', 0.5); } break; }
      case 'say': await this.say(b); break;
      case 'sing': await this.say({ ...b, text: gloss(b.words) }); break;
      case 'choice': await this.choose(b); break;
      case 'play': await this.play(b); break;
    }
  }
  async fx(name) {
    const d = this.d; if (!d) return;
    if (name === 'blackout') { this.dark(true, this.fresh); return this.wait(0.4); }
    if (name === 'wake') { this.dark(false); if (!this.still) this.app.sound.play('wake'); return; }
    if (name === 'sleep') {
      if (this.still) return;
      this.talking(false); this.app.sound.play('sleep', 0.8); this.st.fadeGoal = 1; await this.wait(1.1);
      const next = this.C.beats.slice(this.i + 1).find(b => b.k !== 'music');
      if (next?.k !== 'set') { this.st.fadeGoal = 0; await this.wait(0.4); }
      return;
    }
    if (this.skipping) { d.kit.on[name]?.(); return; }
    if (this.app.quick) { d.kit.on[name]?.(); return; }
    if (name === 'memory') this.talking(false);
    await this.wait(stageFx(this.app, d, name));
  }

  // ------------------------------------------------------------------ dialogue
  get autoOn() { return this.autoSet ?? (!!this.app.prefs.auto && (!!this.line?.v || !!this.line?.b.words)); }
  showAuto() { this.autoBtn.setAttribute('aria-pressed', String(this.autoOn)); this.againBtn.hidden = !this.line?.v && !this.line?.b.words; }
  speak(who, text) { return this.app.quick ? null : this.voice.say(who, text); }
  voiceOf(v) { return this.voice.handle(v); }
  perform(L) {
    const b = L.b;
    if (b.words) { L.len = this.app.quick ? 0 : this.app.sound.sing(b.words); L.act?.sing(L.len); L.t = 0; return; }
    L.v = this.speak(b.who, b.text);
    if (L.act) { L.act.autoQuiet = true; L.act.say(b.text, L.v ? L.v.dur : 1 + b.text.length / 16, this.voiceOf(L.v)); }
  }
  replay() { const L = this.line; if (!L) return; L.held = 0; this.perform(L); }
  done() { const L = this.line; if (!L) return; this.line = null; this.voice.stop(); L.act?.say(null); L.res(); }
  talking(on) { this.box.hidden = !on; this.tools.hidden = !on; document.body.dataset.talk = on ? '1' : ''; }

  async say(b) {
    this.remember(b.who, b.words ? `♪ ${b.text}` : b.text);
    if (this.skipping) return;
    const who = PEOPLE[b.who], d = this.d, narr = b.who === 'narr', act = narr ? null : d?.get(b.who);
    this.stirred = this.isDark ? (this.stirred || 0) + 1 : 0;
    this.talking(true);
    this.box.className = 'panel ' + (narr ? 'narr' : b.words ? 'sung' : act ? 'spoken' : 'remote');
    this.box.style.setProperty('--c', who?.col || '#c8d4e4');
    this.who.textContent = narr ? '' : who?.name || b.who;
    const mood = b.words ? '' : this.voice.entry(b.who, b.text)?.mood || '';
    if (d) {
      d.line = { who: b.who, text: b.text, mood };
      if (act) act.mood(mood);
      d.speak(act ? act.id : null);
      if (this.camHold < 0 && d.held) d.held = null;
      if (d.held) this.camHold--;
      if (this.userCam && ++this.adrift > 2) { this.userCam = false; d.resumeCam(); }
      if (!this.userCam) {
        const moving = this.app.prefs.motion > 0.3 && !this.app.quick;
        if (this.fresh && !act && moving && !d.held) { d.wide(); this.st.look({ size: this.st.goal.size * 0.85 }); }
        else if (moving) { if (this.fresh) d.frame(act ? act.id : null); else d.shoot(act ? act.id : null, mood); }
        else d.frame(null, true);
      }
      this.fresh = false;
    }
    const on = h('span'), off = h('span.ghosted', b.text);
    if (b.words) fill(this.text, chordGlyph(b.words.flatMap(w => WORDS[w]?.chords || []), { cls: 'big' }), h('span.gloss', wordIcon(b.words[0]), ' ', b.text));
    else fill(this.text, on, off);
    this.guard.reset();
    await this.w(new Promise(res => {
      const L = this.line = { b, t: 0, n: 0, on, off, res, held: 0, v: null, act };
      this.perform(L);
      if (L.v) { const n = this.C.beats.slice(this.i + 1, this.i + 8).find(x => (x.k === 'say' || x.k === 'choice') && holds(x, this.flags)); if (n) this.voice.warm(n.who || 'narr', n.text); }
      else if (!b.words) this.app.sound.play('voice', 0.3, 0.9 + ((b.who.length * 7) % 5) * 0.06);
      this.showAuto(); this.reveal(!!b.words);
    }));
    this.line = null;
  }
  reveal(all) {
    const L = this.line, len = L.b.text.length, n = all || this.app.quick ? len : revealed(len, L.t, this.app.prefs.text);
    if (n !== L.n || n === len) { L.n = n; L.on.textContent = L.b.text.slice(0, n); L.off.textContent = L.b.text.slice(n); }
    this.box.classList.toggle('full', n >= len);
  }
  advance() {
    const L = this.line; if (!L || this.app.paused) return;
    if (!this.guard.open && !this.app.quick) return;
    if (L.n < L.b.text.length) { this.reveal(true); this.guard.reset(); return; }
    this.done();
  }
  skip() { if (!this.line) return; this.skipping = true; this.done(); }

  async choose(b) {
    this.skipping = false; this.talking(true); this.tools.hidden = true;
    this.box.className = 'panel ask'; this.who.textContent = ''; this.text.textContent = b.text;
    this.d?.speak(null); document.body.dataset.talk = 'choice';
    if (this.d && !this.userCam) { this.d.held = null; this.d.frame(null, this.app.prefs.motion <= 0.3, 1.1); this.fresh = false; }
    this.speak('narr', b.text);
    const o = await this.w(new Promise(res => {
      this.pick = i => { if (b.opts[i]) { this.pick = null; res(b.opts[i]); } };
      fill(this.opts, b.opts.map((o, i) => h('button.choice', { onclick: () => this.pick?.(i), data: { choice: i } }, h('kbd', String(i + 1)), h('span', o.text))));
    }));
    fill(this.opts); document.activeElement?.blur?.(); this.voice.stop();
    this.remember('narr', `› ${o.text}`);
    for (const x of b.opts) if (x.flag) this.flags.delete(x.flag);
    if (o.flag) this.flags.add(o.flag);
    for (const x of o.then) if (holds(x, this.flags)) await this.beat(x);
    if (this.C.beats[this.i] === b) this.save(this.i + 1);
  }

  // ------------------------------------------------------------------ puzzles
  async play(b) {
    this.skipping = false; this.talking(false); this.save();
    const P = PUZZLES[b.id]; if (!P) return;
    const at = `${this.ch}:${this.i}`, resume = kept(this.app.store.get('game'), P, at);
    let r = null;
    if (!resume) {
      const v = await this.w(this.app.ask(briefing(P, { skip: true })));
      if (v === null) throw STOP;
      if (v === 'skip') r = { skipped: true, left: untold(P.stages, b.cues) };
    }
    if (!r) {
      for (const [w, t] of Object.values(b.cues).slice(0, 2)) this.voice.warm(w, t);
      const g = new Game(this.app, { puzzle: P, cues: b.cues, seed: 1 + this.ch * 31 + this.i, diorama: this.d, resume, keep: f => { if (!this.dead) this.app.store.set('game', { ...f, at }); }, heard: (w, t) => this.remember(w, t) });
      r = await this.w(this.app.run(g));
      if (!r) throw STOP;
      this.app.solved(P.id, r);
      await this.w(this.app.back());
      this.app.screen('story'); this.app.input.target = this; this.userCam = false;
      if (this.mus) this.app.sound.score(this.mus);
      if (this.d) { this.app.sound.ambience(this.d.o.dark ? null : this.d.def.amb || null); this.app.input.yawLimit = [this.d.yaw, this.d.def.vista ? 1.2 : 0.6]; }
      if (!r.skipped) toast(P.title, { title: `${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}  Solved`, icon: 'check', kind: 'good' });
    } else {
      // skipped conversations still teach their words
      for (const d of P.stages) if (d.k === 'talk') for (const q of d.rounds) if (q.learn || q.k === 'echo' || q.k === 'make') this.app.learn([].concat(q.learn || q.w).flatMap(w => w.split(' ')), true);
    }
    this.app.store.set('game', null);
    this.save(this.i + 1);
    // what a skipped puzzle would have told is still part of the story
    for (const [who, text] of r.left || []) await this.say({ k: 'say', who, text });
  }

  async ending() {
    const d = this.app.data; d.ch = 0; d.beat = 0; this.app.store.set('mark', null); this.app.save();
    this.app.sound.sting('victory');
    const asked = new Set(); for (const c of CHAPTERS) if (has(d, 'done', c.i)) for (const b of c.beats) if (b.k === 'choice') for (const o of b.opts) if (o.flag) asked.add(o.flag);
    await this.w(this.app.ask({ kind: 'result', kicker: 'The end', title: 'Project Hail Mary', text: 'Two worlds are safe, and class is in session.',
      body: [h('ul.recap', FLAGS.filter(f => asked.has(f)).map(f => h('li', FLAG_NOTES[f][this.flags.has(f) ? 0 : 1]))), this.app.tally()],
      actions: [{ label: 'Joint missions', v: 'live', icon: 'live' }, { label: 'Back to title', v: 'title' }] })).then(v => { if (v === 'live') this.app.open('live'); else if (v) this.app.leave(); });
  }

  update(dt) {
    this.clock.tick(dt); this.guard.tick(dt);
    const L = this.line;
    if (this.isDark && this.st.daze) { // each line lets in a little more, and a voice stirs it
      const lv = L?.v ? this.voice.level(L.v) : 0;
      const n = Math.min(1, (this.stirred || 0) / 7);
      this.st.fadeGoal = damp(this.st.fadeGoal, 0.6 - n * 0.22 - lv * 0.08, 3, dt); this.st.daze = 1 - n * 0.22;
    }
    if (!L) return;
    L.t += dt;
    if (L.b.words) { if (this.autoOn && L.t > L.len + T.singHoldS) this.done(); return; }
    const heard = L.v && L.v.state !== 'lost';
    if (heard && this.voice.busy(L.v)) { if (L.n < L.b.text.length) this.reveal(); return; }
    if (L.n < L.b.text.length) this.reveal();
    else if (this.autoOn && (L.held += dt) > (heard ? T.voiceGapS : autoDelay(L.b.text.length))) this.done();
  }
  tap() { this.advance(); }
  camMoved() { this.userCam = true; this.adrift = 0; this.d?.release(); }
  act(a) {
    if (this.pick) {
      const B = [...this.opts.children], i = B.indexOf(document.activeElement);
      if (a[0] === 'n' && a.length === 2) { this.pick(+a[1] - 1); return true; }
      if (a === 'up' || a === 'down') { B[(i + (a === 'up' ? -1 : 1) + B.length) % B.length].focus(); return true; }
      if (a === 'confirm') { if (i >= 0) this.pick(i); else B[0].focus(); return true; }
      return false;
    }
    if (a === 'confirm' || a === 'right') { this.advance(); return true; }
    if (a === 'again') { this.replay(); return true; }
    return false;
  }
  dispose() {
    this.flush(); this.dead = true; this.st.daze = 0; document.body.classList.remove('dazed'); this.voice.stop(); this.voice.id = null; this.clock.kill(); this.line?.res(); this.line = null;
    $('story').replaceChildren(); document.body.classList.remove('dark');
    for (const k of ['ch', 'beat', 'talk', 'set']) delete document.body.dataset[k];
  }
}

/** The card that introduces a puzzle. */
export function briefing(P, o = {}) {
  const kinds = [...new Set(P.stages.map(d => kindName(d.k)))];
  const team = P.stages.some(d => d.split);
  return { kind: 'brief', kicker: kinds.join(' · '), title: P.title, text: P.brief,
    body: [h('div.chips', P.solo === 'rocky' ? h('span.chip.r1', icon('rocky'), 'You play Rocky') : team ? h('span.chip.r1', icon('rocky'), `With ${PEOPLE[P.partner]?.name || 'Rocky'}`) : null, P.stages.length > 1 ? h('span.chip', icon('next'), `${P.stages.length} stages`) : null, o.stars ? stars(o.stars) : null)],
    actions: [{ label: o.go || 'Begin', v: 'go', icon: 'play' }, o.skip ? { label: 'Skip', v: 'skip', cls: 'ghost', icon: 'skip' } : { label: 'Back', v: 'back', cls: 'ghost' }] };
}
