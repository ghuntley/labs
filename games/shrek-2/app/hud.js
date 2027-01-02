// In-play interface. Everything with words sits in the top or bottom band.
import { OVERLAYS, drawGame, keys } from './overlay.js';
import { CHARACTERS } from '../core/ids.js';

const $ = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; parent?.append(e); return e; };
const text = (e, s) => { s = s || ''; if (e._t !== s) { e._t = s; e.textContent = s; } };
const vis = (e, on) => { if (e.hidden === !!on) e.hidden = !on; };
const width = (e, v) => { const w = (Math.max(0, Math.min(1, v)) * 100).toFixed(1) + '%'; if (e._w !== w) { e._w = w; e.style.width = w; } };

export class Hud {
  constructor(root, overlay, app) {
    this.root = root; this.cv = overlay; this.app = app;
    root.innerHTML = `<div class="fade"></div><div class="hurt"></div>
      <div class="tl"><div class="goal"></div><div class="vitals" hidden><div class="hp"><b></b><i></i></div><div class="sp"><i></i></div></div></div>
      <div class="tc"><div class="timer"></div><div class="boss" hidden><span></span><div><i></i></div></div><div class="meter" hidden><span></span><div><i></i></div></div><div class="banner"><b></b><span></span></div><div class="toast"></div></div>
      <div class="tr"><span class="coins"></span><span class="score"></span></div>
      <div class="marks"></div>
      <div class="bc"><div class="hint"></div><div class="timing" hidden><kbd></kbd><span></span><div class="track"><i></i><b></b></div></div><button class="prompt" hidden><kbd></kbd><span></span></button>
      <div class="choices" hidden></div><div class="caption"></div><div class="sub" hidden aria-live="polite"><b></b><span></span></div></div>
      <button class="skip" hidden>Skip ▸▸</button>`;
    const q = s => root.querySelector(s);
    for (const n of ['fade', 'hurt', 'tl', 'tc', 'tr', 'bc', 'goal', 'vitals', 'timer', 'boss', 'meter', 'banner', 'toast', 'coins', 'score', 'marks', 'hint', 'timing', 'prompt', 'choices', 'caption', 'sub', 'skip']) this[n] = q('.' + n);
    this.prompt.onclick = () => { const g = app.g; if (g?.ui.prompt) g.input.tap(g.ui.prompt.action); };
    this.skip.onclick = () => app.g?.skip();
    this.lag = 1; this.v3 = null;
  }
  update(g, dt) {
    const u = g.ui, V = this.app.V, C = this.app.controls, cine = g.cine, S = this.app.settings;
    document.body.style.setProperty('--bars', g.post.bars.toFixed(3));
    this.root.classList.toggle('cine', cine);
    const fc = g.post.fadeColor.map(v => Math.round(v * 255)).join();
    this.fade.style.opacity = g.post.fade.toFixed(3); if (this._fc !== fc) { this._fc = fc; this.fade.style.background = `rgb(${fc})`; }
    this.hurt.style.opacity = (g.post.hurt * (S.flash ?? 1)).toFixed(2);
    text(this.goal, cine ? '' : keys(g, u.goal));
    text(this.hint, keys(g, u.hint));
    text(this.timer, [u.timer && `${u.timer.label} ${Math.floor(Math.ceil(u.timer.left) / 60)}:${String(Math.ceil(u.timer.left) % 60).padStart(2, '0')}`.trim(), u.counter && `${u.counter.label} ${u.counter.n}/${u.counter.of}`].filter(Boolean).join('   '));
    vis(this.boss, u.boss); if (u.boss) { text(this.boss.firstChild, u.boss.name); width(this.boss.querySelector('i'), u.boss.actor.hp / u.boss.actor.maxHp); }
    vis(this.meter, u.meter); if (u.meter) { text(this.meter.firstChild, u.meter.label); const i = this.meter.querySelector('i'); width(i, u.meter.v); i.style.background = u.meter.color || ''; }
    this.banner.classList.toggle('on', !!u.banner); if (u.banner) { text(this.banner.firstChild, u.banner.title); text(this.banner.lastChild, u.banner.sub); }
    text(this.toast, u.toast?.text);
    text(this.coins, g.stats.coins ? `● ${g.stats.coins}` : ''); text(this.score, g.stats.score ? String(g.stats.score) : '');
    const h = g.play?.hud; vis(this.vitals, h && !cine);
    if (h) { this.lag = h.hp > this.lag ? h.hp : Math.max(h.hp, this.lag - dt * 0.4); width(this.vitals.querySelector('.hp i'), h.hp); width(this.vitals.querySelector('.hp b'), this.lag); const sp = this.vitals.querySelector('.sp'); vis(sp, h.special != null); if (h.special != null) { width(sp.firstChild, h.special); sp.classList.toggle('full', h.special >= 1); } }
    const sub = u.sub && S.subtitles !== false; vis(this.sub, sub);
    if (sub) { text(this.sub.firstChild, u.sub.who); text(this.sub.lastChild, u.sub.text); this.sub.firstChild.style.color = CHARACTERS[u.sub.id]?.color ? `color-mix(in srgb, ${CHARACTERS[u.sub.id].color} 55%, white)` : ''; }
    text(this.caption, u.caption);
    vis(this.prompt, u.prompt && !u.choices); if (u.prompt) { text(this.prompt.firstChild, C.name(u.prompt.action, g)); text(this.prompt.lastChild, u.prompt.label); }
    const T = u.timing; vis(this.timing, T);
    if (T) { text(this.timing.children[0], C.name(T.action, g)); text(this.timing.children[1], (T.kind === 'mash' ? 'Tap! ' : T.kind === 'hold' ? 'Hold: ' : '') + T.label); this.timing.dataset.kind = T.kind; width(this.timing.querySelector('i'), T.p); }
    vis(this.skip, cine && !u.choices && !u.timing && !u.game);
    if (u.choices !== this.ch) {
      this.ch = u.choices; vis(this.choices, u.choices); this.choices.replaceChildren();
      if (u.choices) { if (u.choices.prompt) $('p', '', this.choices).textContent = u.choices.prompt; u.choices.items.forEach((t, i) => { const b = $('button', '', this.choices); b.textContent = `${i + 1}. ${t}`; b.onclick = () => { g.input.choice = i; }; }); }
    }
    if (u.choices) [...this.choices.querySelectorAll('button')].forEach((b, i) => b.classList.toggle('sel', C.selFor === u.choices && C.sel === i));
    this.drawMarks(g);
    // Tell canvas painters how much room the DOM takes.
    const w = innerWidth, hh = innerHeight, top = this.tc.getBoundingClientRect(), bot = this.bc.getBoundingClientRect();
    u.frame = { w, h: hh, touch: C.device === 'touch', top: Math.max(0, top.bottom - 10) + (hh > w * 1.05 ? 0 : 0), bottom: bot.height ? Math.max(0, (C.device === 'touch' && hh > w * 1.05 && !cine ? bot.height : hh - bot.top - 10)) : 0, scale: S.textScale || 1 };
    this.paint(g);
  }
  drawMarks(g) {
    const u = g.ui, V = this.app.V, list = g.cine ? [] : [...(u.marker ? [u.marker] : []), ...u.markers];
    while (this.marks.children.length < list.length) $('i', '', this.marks); this.v3 ||= new V.THREE.Vector3();
    [...this.marks.children].forEach((e, i) => {
      const m = list[i]; vis(e, m); if (!m) return; const w = g.locate(m.target), up = w.actor ? w.actor.height + 0.4 : w.thing ? w.thing.size3[1] + 0.4 : 1.2 * (g.player?.k || 1);
      const v = this.v3.set(w.pos[0], w.pos[1] + up, w.pos[2]).project(V.camera); let x = v.x, y = v.y; if (v.z > 1) { x = -x; y = -1; }
      const off = Math.abs(x) > 0.95 || Math.abs(y) > 0.92 || v.z > 1, k = Math.max(1, Math.abs(x) / 0.94, Math.abs(y) / 0.9);
      e.style.transform = `translate(${((x / k) * 0.5 + 0.5) * innerWidth}px,${(0.5 - (y / k) * 0.5) * innerHeight}px) rotate(45deg)`; e.classList.toggle('off', off);
    });
  }
  paint(g) {
    const u = g.ui, s = u.overlay, a = u.game, p = s && (this.app.V.stage?.overlays?.[s.kind] || s.paint || OVERLAYS[s.kind]), d = a && (a.draw || ((a.bars || a.text || a.cursor) && drawGame)), extra = g.play?.draw;
    if (!p && !d && !extra && !this.painted) return;
    const c = this.cv, r = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
    if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
    const x = c.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h); this.painted = !!(p || d || extra);
    for (const [f, st] of [[p, s], [extra, g], [d, a]]) if (f) { x.save(); try { f(x, w, h, st, g); } catch (e) { if (!this.err) { this.err = 1; console.error(e); } } x.restore(); }
  }
}
