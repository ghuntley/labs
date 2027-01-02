// Spoken lines with subtitles: staged scenes, and remarks during play.
import { $, h, fill, btn } from './ui.js';
import { lines } from './lines.js';
import { lengthOf } from './voice.js';
import { PEOPLE } from './campaign.js';
import { T } from './tuning.js';

export class Talk {
  constructor(app) {
    this.app = app; this.el = $('#talk'); this.barkEl = $('#bark'); this.home = this.barkEl.parentNode; this.cur = null; this.q = []; this.paused = false; this.token = 0;
    this.autoB = btn('Auto', () => { app.prefs.auto = !app.prefs.auto; app.savePrefs(); this.syncAuto(); }, '', { id: 't-auto' });
    fill($('#talkbar'), this.autoB, btn('Skip', () => this.skip(), '', { id: 't-skip' }), btn('Next', () => this.next(), 'primary', { id: 't-next' }));
    this.syncAuto();
  }
  syncAuto() { this.autoB.setAttribute('aria-pressed', String(!!this.app.prefs.auto)); }
  get active() { return !!this.scene; }
  get busy() { return !!this.cur; }
  load(...chs) { return Promise.all(chs.map(c => this.app.sound.voices.load(c))); }

  /** Plays a staged run of lines. Resolves when it ends or is skipped. */
  play(ref, { onLine, caption = '', onEnd } = {}) {
    this.stop();
    const list = Array.isArray(ref) ? ref : lines(ref);
    if (!list.length) return Promise.resolve();
    return new Promise(res => {
      this.scene = { list, i: -1, res, onLine, onEnd };
      this.el.hidden = false; this.el.classList.remove('ask'); $('#talkbar').hidden = false;
      fill($('#caption'), caption ? [].concat(caption).map((c, i) => h(i ? 'span' : 'b', c)) : null);
      this.el.classList.toggle('cap', !!caption); clearTimeout(this.capT); this.capT = setTimeout(() => this.el.classList.remove('cap'), 5000);
      this.next();
    });
  }
  /** A prompt in the same frame, answered by one button. */
  ask(text, label) {
    this.stop();
    return new Promise(res => {
      this.asking = res; this.el.hidden = false; this.el.classList.add('ask'); $('#talkbar').hidden = true;
      $('#who').textContent = ''; fill($('#line'), h('span', text), btn(label, () => { this.asking = null; this.el.hidden = true; this.el.classList.remove('ask'); res(); }, 'primary', { id: 't-ask' }));
      $('#sub').classList.remove('quiet');
    });
  }
  next() {
    const sc = this.scene; if (!sc) { if (this.asking) $('#t-ask')?.click(); return; }
    if (++sc.i >= sc.list.length) return this.finish();
    const l = sc.list[sc.i], P = PEOPLE[l.who] || PEOPLE.narr;
    $('#who').textContent = l.who === 'narr' ? '' : P.name; $('#sub').style.setProperty('--c', P.color); $('#sub').classList.toggle('narr', l.who === 'narr');
    $('#line').textContent = l.text; $('#sub').classList.toggle('quiet', !this.app.prefs.subs);
    sc.onLine?.(l, sc.i);
    this.speak(l); this.app.sound.warm(sc.list[sc.i + 1]);
  }
  skip() { if (this.scene) this.finish(true); }
  finish(skipped) {
    const sc = this.scene; if (!sc) return;
    this.hush(); this.scene = null; this.el.hidden = true; sc.onEnd?.(skipped); sc.res(!skipped);
  }

  async speak(l, bark) {
    this.hush(); const tok = ++this.token, S = this.app.sound;
    const len = lengthOf(l), read = Math.max(T.lineMinS, l.text.length / T.readCps);
    const cur = this.cur = { l, bark, t: 0, len: read, wait: true, voiced: false };
    if (this.app.auto) { cur.len = 0.05; cur.wait = false; return; }
    const clip = len ? await S.clip(l) : null;
    if (tok !== this.token) return;
    cur.wait = false; cur.t = 0;
    if (clip) { cur.voiced = true; cur.len = clip.buf.duration; if (this.paused) cur.later = clip; else S.speak(l, clip); }
    else if (!bark) $('#sub').classList.remove('quiet'); else this.barkEl.hidden = false;
  }
  hush() { this.token++; this.cur = null; this.app.sound.silence(); }

  /** A remark during play. `now` cuts in; otherwise it queues, or is dropped if `soft` and someone is speaking. */
  bark(ref, { now = false, soft = false, story = false } = {}) {
    const list = lines(ref); if (!list.length || this.scene) return;
    if (soft && (this.cur || this.q.length)) return;
    if (story) { // the story is never cut short by chatter, nor by itself
      list.forEach(l => { l.story = true; });
      this.q = this.q.filter(l => l.story); if (this.cur && !this.cur.l.story) this.hush();
    } else if (now) {
      this.q = this.q.filter(l => l.story); if (!this.cur?.l.story) this.hush();
    }
    this.q.push(...list); if (!this.cur) this.nextBark();
  }
  /** Moves the subtitles to wherever they can be seen. */
  dock(to = this.home) { if (this.barkEl.parentNode !== to) to.insertBefore(this.barkEl, to === this.home ? to.firstChild : to === document.body || to.id === 'upper' ? null : to.lastChild); }
  nextBark() {
    const l = this.q.shift();
    if (!l) { this.barkEl.hidden = true; this.onBark?.(null); return; }
    const P = PEOPLE[l.who] || PEOPLE.narr;
    this.barkEl.hidden = !this.app.prefs.subs && this.app.sound.live && this.app.prefs.voice > 0 && !!lengthOf(l);
    this.barkEl.firstChild.textContent = l.who === 'narr' ? '' : P.name; this.barkEl.lastChild.textContent = l.text; this.barkEl.style.setProperty('--c', P.color);
    this.onBark?.(l); this.speak(l, true);
  }
  quiet() { if (this.cur?.bark || this.q.length) { this.q = []; this.hush(); } this.barkEl.hidden = true; this.onBark?.(null); }
  stop() {
    this.q = []; this.hush(); this.barkEl.hidden = true; this.asking = null; this.paused = false;
    const sc = this.scene; this.scene = null; this.el.hidden = true; this.el.classList.remove('ask'); if (sc) sc.onEnd?.(true);
  }
  pause(on) {
    this.paused = on; const V = this.app.sound.voices;
    if (on) V.pause(); else if (this.cur?.later) { this.app.sound.speak(this.cur.l, this.cur.later); this.cur.later = null; } else if (this.app.sound.c) V.resume(this.app.sound.voice);
  }
  update(dt) {
    const c = this.cur; if (!c || c.wait || this.paused) return;
    c.t += dt;
    if (c.t < c.len + (this.app.quick ? 0 : T.voiceGapS)) return;
    if (c.bark) { this.cur = null; this.nextBark(); }
    else if (this.app.prefs.auto || this.app.auto) this.next();
  }
}
