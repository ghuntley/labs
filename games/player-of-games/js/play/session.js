// Common frame for every playable mode: HUD regions, camera, clock and teardown.
import { T, FEEL } from '../../core/tuning.js';
import { Clock, Buffer } from '../../core/feel.js';
import { $, h, fill, ibtn, Pins, clearFloats, clearBanner, float } from '../ui.js';
import { stepCursor } from '../input.js';
import { IN_PLAY } from '../../core/voice.js';
import { freezeGame, thawGame } from '../../core/resume.js';

export class Session {
  constructor(app, o = {}) {
    this.app = app; this.st = app.stage; this.o = o; this.kind = 'play';
    this.clock = new Clock(); this.buf = new Buffer(); this.pins = new Pins();
    this.fast = !!app.prefs.fast; this.cursor = -1; this.idle = 0; this.over = false; this.dead = false; this.userCam = false;
    this.done = new Promise(r => { this.resolve = r; });
    this.auto = !!(o.auto || app.auto);
  }
  sfx(n, g = 1, rate = 1, v) { const pan = v ? (this.st.project(v).x / this.st.w - 0.5) * 1.2 : 0; this.app.sound.play(n, g, rate, pan); }
  float(v, text, kind, col) { float(v, text, kind, col); }
  wait(s) { return this.clock.wait(s); }
  get speed() { return this.app.quick ? 12 : this.fast ? T.fastMul : 1; }

  mount() {
    const hud = $('hud'); hud.hidden = false; hud.className = this.kind; hud.dataset.kind = this.kind;
    for (const k of Object.keys(hud.dataset)) if (k !== 'kind') delete hud.dataset[k];
    this.el = {};
    for (const k of ['tl', 'tc', 'tr', 'side', 'info', 'bc', 'br', 'bl', 'seats', 'tip', 'say']) { this.el[k] = $('h-' + k); this.el[k].replaceChildren(); this.el[k].className = ''; }
    this.fastBtn = ibtn('fast', 'Faster play (F)', () => this.toggleFast(), { id: 'fast', pressed: this.fast });
    fill(this.el.tr, this.fastBtn, ibtn('help', 'Rules', () => this.help(), { id: 'rules' }), ibtn('menu', 'Menu (Esc)', () => this.app.pause(), { id: 'pause' }));
    if (this.cam !== false) fill(this.el.side,
      ibtn('rotl', 'Turn view left (Q)', () => this.app.input.dispatch('rotl'), { id: 'cam-l' }), ibtn('rotr', 'Turn view right (R)', () => this.app.input.dispatch('rotr'), { id: 'cam-r' }),
      ibtn('plus', 'Zoom in', () => this.app.input.dispatch('zin'), { id: 'cam-in' }), ibtn('minus', 'Zoom out', () => this.app.input.dispatch('zout'), { id: 'cam-out' }));
    this.applySpeed(); this.dock();
  }
  /** On a phone held sideways the scoreboard, hand and abilities move to the flanks, leaving the board the full height. */
  dock() {
    const flank = this.flank = this.kind !== 'lesser' && this.st.h <= 520 && this.st.w >= this.st.h && this.st.w > 600;
    $('hud').classList.toggle('flank', flank);
    const { tc, bc, tl, br } = this.el;
    if (flank) { if (tc.previousSibling !== tl) tl.after(tc); if (bc.nextSibling !== br) br.before(bc); }
    else { if (tc.parentNode.id !== 'h-centre') $('h-centre').prepend(tc); if (bc.parentNode.id !== 'h-lowc') $('h-lowc').append(bc); }
  }
  toggleFast() { this.fast = !this.fast; this.app.setPref('fast', this.fast); this.fastBtn.setAttribute('aria-pressed', String(this.fast)); this.applySpeed(); }
  applySpeed() { this.clock.speed = this.speed; if (this.view) this.view.speed = this.speed; }
  stat(o) { Object.assign($('hud').dataset, o); }
  title(kicker, title, sub) { fill(this.el.tl, h('div.kicker', kicker), h('h2#h-title', title), sub ? h('div#h-sub', sub) : null); }
  tip(text) { const t = this.el.tip; if (t.textContent !== (text || '')) t.textContent = text || ''; }
  /** Spoken lines wait their turn. A hint takes the caption without silencing the speaker. */
  say(who, text, s = 4, voice = IN_PLAY[who]) {
    if (text && voice && !this.net && this.app.sound.voice.busy(this.heard)) { (this.later ||= []).push([who, text, s, voice]); if (this.later.length > 3) this.later.shift(); return null; }
    fill(this.el.say, text ? [h('b', who), h('span', text)] : null); this.el.say.classList.toggle('on', !!text); this.sayT = s;
    this.heard = text && voice && !this.app.quick ? this.app.sound.voice.say(voice, text) : null;
    if (this.heard) this.sayT = Math.max(s, this.heard.dur + 0.6);
    return this.heard;
  }
  help() { this.app.help(); }

  // ---- keeping an unfinished game
  /** The saved state handed in, if it fits this game. */
  restored(kind, id) { const s = this.o.resume && thawGame(this.o.resume, kind, id); this.resumed = !!s; return s || null; }
  keep(kind, extra) { if (this.o.keep && !this.s.over && !this.over && !this.dead && !this.auto) this.o.keep(freezeGame(kind, this.s, extra)); }

  // ---- camera
  home(r, o = {}) {
    const st = this.st;
    this.fit = [r, o]; this.reframe();
    const { pitch, size } = this.homeCam;
    st.goal.pitch = pitch;
    this.app.input.yawLimit = o.limit ? [this.homeCam.yaw, o.limit] : null;
    if (FEEL.reveal && this.app.prefs.motion > 0.3 && !this.app.quick && !o.snap) {
      st.look({ ...this.homeCam, yaw: this.homeCam.yaw - 0.5, size: size * 1.35, pitch: pitch * 0.8 }, true); st.look(this.homeCam);
    } else st.look(this.homeCam, true);
    st.shiftNow = st.shift.slice();
  }
  /** Fit the board into the space the HUD leaves free. */
  reframe() {
    const [r, o] = this.fit, st = this.st, pitch = (o.pitch || T.boardPitchDeg) * Math.PI / 180, asp = st.w / st.h, tall = asp < 1;
    const [top, bot] = this.bands(tall);
    const free = Math.max(T.boardMinFrac, 1 - (top + bot) / st.h), half = o.tall ?? r * Math.sin(pitch) + 1;
    const wide = this.flank ? Math.max(0.5, 1 - 2 * Math.min(170, st.w * 0.24) / st.w) : 0.98;
    const size = Math.max(half / free, (r * (o.w || 1)) / asp / wide) * (o.k || 1);
    this.homeCam = { x: o.x || 0, y: o.y || 0, z: o.z || 0, yaw: o.yaw ?? 0, pitch, size }; this.free = [top, bot];
    st.zoom = [Math.min(3.5, size * 0.5), size * 1.25];
    st.shift = [0, o.shift ?? (top - bot) / 2 / st.h];
  }
  /** Pixels the lasting parts of the HUD take above and below the board. */
  bands(tall) {
    if (this.flank) return [12, 16];
    const H = this.st.h, rect = k => { const b = this.el?.[k]?.getBoundingClientRect(); return b && b.height > 0 ? b : null; };
    let top = 0, bot = 0;
    for (const k of tall ? ['tl', 'tr', 'tc', 'seats'] : ['tc', 'seats']) { const b = rect(k); if (b) top = Math.max(top, b.bottom); }
    for (const k of tall ? ['bc', 'br', 'bl'] : ['bc']) { const b = rect(k); if (b) bot = Math.max(bot, H - b.top); }
    // room for the prompt line, and for controls that come and go
    return [Math.max(top, 50) + 6, Math.max(bot, this.least || 60) + T.boardPadPx];
  }
  resized() { if (!this.fit) return; this.dock(); this.reframe(); this.st.look(this.userCam ? { size: this.homeCam.size } : this.homeCam); }
  /** Once the HUD has its contents, settle the view between its bands. */
  settle() {
    if (!this.fit || this.settled || this.dead) return; this.settled = true;
    const was = this.homeCam; this.reframe();
    if (this.userCam) return;
    if (this.st.goal.size === was.size) this.st.look({ size: this.homeCam.size });
    this.st.shiftNow = this.st.shift.slice();
  }
  resetCam() { if (this.homeCam) { this.st.look(this.homeCam); this.userCam = false; } }
  camMoved() { this.userCam = true; }
  follow(v, w = T.followWeight) {
    if (!FEEL.follow || this.userCam || !this.homeCam || this.app.prefs.motion < 0.3) return;
    this.st.look({ x: this.homeCam.x + (v.x - this.homeCam.x) * w, z: this.homeCam.z + (v.z - this.homeCam.z) * w });
  }

  // ---- input plumbing
  common(a) {
    if (a === 'fast') { this.toggleFast(); return true; }
    if (a === 'home') { this.resetCam(); return true; }
    return false;
  }
  moveCursor(dir, cells, start) {
    this.cursor = this.cursor < 0 ? start : stepCursor(cells(), this.cursor, dir);
    this.point(this.cursor, true); return true;
  }
  /** Run now, or hold the input briefly while an animation finishes. */
  queue(fn) { if (this.busy) this.buf.push(fn); else fn(); }

  update(dt) {
    if (this.dead) return;
    this.clock.tick(dt); this.buf.tick(dt);
    if (!this.busy && this.buf.item) this.buf.take()();
    this.view?.update(dt);
    this.tick?.(dt);
    if (this.later?.length && !this.app.sound.voice.busy(this.heard)) { if ((this.gapT = (this.gapT ?? 0.4) - dt) <= 0) { this.gapT = 0.4; this.say(...this.later.shift()); } }
    else if (this.sayT > 0 && (this.sayT -= dt) <= 0) { if (this.app.sound.voice.busy(this.heard)) this.sayT = 0.5; else this.say(); }
    this.pins.update();
  }
  finish(res) { if (this.over) return; this.over = true; this.stat({ over: 1 }); this.resolve(res); }
  dispose() {
    if (this.dead) return; this.dead = true;
    if (this.heard && this.app.sound.voice.cur === this.heard) this.app.sound.voice.stop();
    this.clock.kill(); this.buf.clear(); this.pins.clear(); clearFloats(); clearBanner();
    this.view?.dispose(); this.app.input.yawLimit = null;
    if (!this.over) { this.over = true; this.resolve(null); }
  }
}
