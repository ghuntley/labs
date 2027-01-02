// In-play interface. Everything with words sits in the top or bottom band.
import { OVERLAYS, drawGame, keys } from './overlay.js';
import { CHARACTERS } from '../core/ids.js';
import { TUNE } from '../core/tuning.js';
import { N, ACT } from '../core/net.js';
import { CHAPTERS } from '../core/chapters.js';
import { peerColor } from '../core/coop.js';

const $ = (tag, cls, parent, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; parent?.append(e); return e; };
const text = (e, s) => { s = s || ''; if (e._t !== s) { e._t = s; e.textContent = s; } };
const vis = (e, on) => { if (e.hidden === !!on) e.hidden = !on; };
const width = (e, v) => { const w = (Math.max(0, Math.min(1, v || 0)) * 100).toFixed(1) + '%'; if (e._w !== w) { e._w = w; e.style.width = w; } };
const data = (e, k, v) => { v = String(v); if (e.dataset[k] !== v) e.dataset[k] = v; };
const bump = e => { e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); };

export class Hud {
  constructor(root, overlay, app) {
    this.root = root; this.cv = overlay; this.app = app;
    root.innerHTML = `<div class="fade"></div><div class="hurt"></div><div class="glow"></div>
      <div class="marks"></div><div class="tags"></div>
      <div class="tl"><div class="goal"></div><div class="vitals" hidden><div class="hp"><b></b><i></i></div><div class="sp"><i></i></div></div><div class="combo"></div></div>
      <div class="tc"><div class="timer"></div><div class="boss" hidden><span></span><div><i></i></div></div><div class="meter" hidden><span></span><div><i></i></div></div><div class="banner"><b></b><span></span></div><div class="toast"></div></div>
      <div class="tr"><div class="tally"><span class="coins"></span><span class="score"></span></div>
        <div class="party" hidden><div class="net"></div><div class="cheerbar" hidden><span></span><div><i></i></div></div><ul class="peers"></ul><div class="feed"></div>
        <div class="social" hidden><button class="cheer" aria-label="Cheer your friends"><kbd></kbd>Cheer</button><button class="emote" aria-label="Wave"><kbd></kbd>Wave</button></div></div></div>
      <div class="bc"><div class="hint"></div><div class="timing" hidden><kbd></kbd><span></span><div class="track"><i></i><b></b></div></div><button class="prompt" hidden><kbd></kbd><span></span></button>
      <div class="choices" hidden></div><div class="caption"></div><div class="sub" hidden aria-live="polite"><b></b><span></span></div></div>
      <button class="skip" hidden>Skip ▸▸</button>`;
    const q = s => root.querySelector('.' + s);
    for (const n of ['fade', 'hurt', 'glow', 'tl', 'tc', 'tr', 'bc', 'goal', 'vitals', 'combo', 'timer', 'boss', 'meter', 'banner', 'toast', 'coins', 'score', 'marks', 'tags', 'hint', 'timing', 'prompt', 'choices', 'caption', 'sub', 'skip', 'party', 'net', 'cheerbar', 'peers', 'feed', 'social', 'cheer', 'emote']) this[n] = q(n);
    this.prompt.onclick = () => { const g = app.g; if (g?.ui.prompt) g.input.tap(g.ui.prompt.action); };
    this.skip.onclick = () => app.g?.skip();
    this.cheer.onclick = () => { this.cheer.blur(); app.coop?.cheer(); };
    this.emote.onclick = () => { this.emote.blur(); app.coop?.gesture(); };
    this.reset();
  }
  reset() { Object.assign(this, { lag: 1, lagT: 0, hp: 1, shown: 0, coinN: 0, ch: undefined, cap: '', capT: 0, peerKey: '' }); }
  caption(s) { this.cap = s; this.capT = 2.5; }
  update(g, dt) {
    const u = g.ui, C = this.app.controls, cine = g.cine, S = this.app.settings;
    const bars = g.post.bars.toFixed(3); if (bars !== this._bars) { this._bars = bars; document.body.style.setProperty('--bars', bars); }
    this.root.classList.toggle('cine', cine); this.root.classList.toggle('choosing', !!u.choices);
    const fc = g.post.fadeColor.map(v => Math.round(v * 255)).join();
    this.fade.style.opacity = g.post.fade.toFixed(3); if (this._fc !== fc) { this._fc = fc; this.fade.style.background = `rgb(${fc})`; }
    this.hurt.style.opacity = (g.post.hurt * (S.flash ?? 1)).toFixed(2);
    text(this.goal, cine ? '' : keys(g, u.goal));
    text(this.hint, keys(g, u.hint));
    text(this.timer, [u.timer && `${u.timer.label} ${Math.floor(Math.ceil(u.timer.left) / 60)}:${String(Math.ceil(u.timer.left) % 60).padStart(2, '0')}`.trim(), u.counter && `${u.counter.label} ${u.counter.n}/${u.counter.of}`].filter(Boolean).join('   '));
    vis(this.boss, u.boss && !cine); if (u.boss) { text(this.boss.firstChild, u.boss.name); width(this.boss.querySelector('i'), u.boss.actor.hp / u.boss.actor.maxHp); }
    vis(this.meter, u.meter); if (u.meter) { text(this.meter.firstChild, u.meter.label); const i = this.meter.querySelector('i'); width(i, u.meter.v); i.style.background = u.meter.color || ''; }
    this.banner.classList.toggle('on', !!u.banner); if (u.banner) { text(this.banner.firstChild, u.banner.title); text(this.banner.lastChild, u.banner.sub); }
    text(this.toast, u.toast?.text);
    // The counter rolls up; the true total is already banked.
    const sc = g.stats.score; this.shown = sc < this.shown ? sc : Math.min(sc, this.shown + Math.max(1, Math.ceil(((sc - this.shown) * dt) / (TUNE.countUpSec * 0.4))));
    if (g.stats.coins > this.coinN) bump(this.coins); this.coinN = g.stats.coins;
    text(this.coins, g.stats.coins ? String(g.stats.coins) : ''); text(this.score, sc ? this.shown.toLocaleString('en') : '');
    const h = g.play?.hud; vis(this.vitals, h && !cine);
    if (h) {
      if (h.hp < this.hp - 1e-3) this.lagT = TUNE.hpLagDelaySec; this.hp = h.hp;
      if (h.hp >= this.lag) this.lag = h.hp; else if ((this.lagT -= dt) <= 0) this.lag = Math.max(h.hp, this.lag - dt * TUNE.hpLagPerSec);
      width(this.vitals.querySelector('.hp i'), h.hp); width(this.vitals.querySelector('.hp b'), this.lag); this.vitals.classList.toggle('low', h.hp < 0.3);
      const sp = this.vitals.querySelector('.sp'); vis(sp, h.special != null); if (h.special != null) { width(sp.firstChild, h.special); sp.classList.toggle('full', h.special >= 1); }
    }
    const combo = h && !cine && h.combo >= 3 ? `${h.combo} hits` : ''; if (combo && combo !== this.combo._t) bump(this.combo); text(this.combo, combo);
    const sub = u.sub && (S.subtitles !== false || !g.line?.id || !this.app.voiced?.(g)); vis(this.sub, sub);
    if (sub) { text(this.sub.firstChild, u.sub.who); text(this.sub.lastChild, u.sub.text); this.sub.firstChild.style.color = CHARACTERS[u.sub.id]?.color ? `color-mix(in srgb, ${CHARACTERS[u.sub.id].color} 55%, white)` : ''; }
    if (this.capT > 0) this.capT -= dt;
    text(this.caption, u.caption || (S.captions && this.capT > 0 ? `[${this.cap}]` : ''));
    vis(this.prompt, u.prompt && !u.choices); if (u.prompt) { text(this.prompt.firstChild, C.name(u.prompt.action, g)); text(this.prompt.lastChild, u.prompt.label); }
    const T = u.timing; vis(this.timing, T);
    if (T) { text(this.timing.children[0], C.name(T.action, g)); text(this.timing.children[1], (T.kind === 'mash' ? (S.assist ? 'Hold: ' : 'Tap! ') : T.kind === 'hold' ? 'Hold: ' : '') + T.label); data(this.timing, 'kind', T.kind); width(this.timing.querySelector('i'), T.p); }
    vis(this.skip, cine && !u.choices && !u.timing && !u.game);
    if (u.choices !== this.ch) {
      this.ch = u.choices; vis(this.choices, u.choices); this.choices.replaceChildren();
      if (u.choices) { if (u.choices.prompt) $('p', '', this.choices).textContent = u.choices.prompt; u.choices.items.forEach((t, i) => { const b = $('button', '', this.choices); b.textContent = `${i + 1}. ${t}`; b.onclick = () => { g.input.choice = i; }; }); }
    }
    if (u.choices) [...this.choices.querySelectorAll('button')].forEach((b, i) => b.classList.toggle('sel', C.selFor === u.choices && C.sel === i));
    this.drawParty(g, dt); this.drawMarks(g);
    // Facts for automated checks.
    if (this.app.run?.saved) data(this.root, 'at', this.app.run.saved);
    data(this.root, 'ch', g.chapter?.id || ''); data(this.root, 'scene', g.index); data(this.root, 'score', sc); data(this.root, 'state', g.state);
    data(this.root, 'mode', u.choices ? 'choose' : u.timing ? 'timing' : u.game ? 'game' : cine ? 'cine' : g.play?.fight ? 'fight' : g.free ? 'free' : 'wait');
    data(this.root, 'hp', h ? Math.round(Math.max(0, Math.min(1, h.hp)) * 100) : '');
    // Tell canvas painters how much room the DOM takes.
    const w = innerWidth, hh = innerHeight;
    if (hh > w * 1.05) { const y = Math.max(64, Math.ceil(this.tl.getBoundingClientRect().bottom) + 8) + 'px'; if (y !== this._tlh) { this._tlh = y; this.root.style.setProperty('--tlh', y); }
      const ph = this.padRoom(g, w, hh) + 'px'; if (ph !== this._ph) { this._ph = ph; this.root.style.setProperty('--padh', ph); } }
    const top = this.tc.getBoundingClientRect(), bot = this.bc.getBoundingClientRect();
    const lifted = this.lift || 0;
    u.frame = { w, h: hh, touch: C.device === 'touch', top: Math.max(0, top.bottom - 10), bottom: bot.height ? Math.max(0, (C.device === 'touch' && hh > w * 1.05 && !cine ? bot.height : hh - bot.top - lifted - 10)) : 0, pad: hh > w * 1.05 ? this.padRoom(g, w, hh) : 0, scale: S.textScale || 1, lift: 0 };
    this.paint(g);
    const lift = Math.min(u.frame.lift, Math.round(hh * 0.4));
    if (lift !== lifted) { this.lift = lift; this.bc.style.translate = lift ? `0 ${-lift}px` : ''; }
  }
  // Height the touch controls take at the foot of an upright screen.
  padRoom(g, w, h) {
    const C = this.app.controls, idle = C.pad.classList.contains('idle'), key = `${C.shown}|${w}x${h}|${idle}`;
    if (C.pad.hidden) return this._pad || 170;
    if (key !== this._padKey) {
      const held = C.base.classList.contains('on');
      if (!held) this._stick = idle ? 0 : h - C.base.getBoundingClientRect().top;
      let top = idle ? 0 : this._stick || 160;
      for (const b of C.btns.children) top = Math.max(top, h - b.getBoundingClientRect().top);
      this._pad = Math.ceil(top) + 8; this._padKey = held && !idle ? '' : key;
    }
    const u = g.ui; return u.game ? Math.max(this._pad, u.game.noStick && (u.buttons?.length ?? 9) <= 1 ? 125 : Math.min(225, Math.round(h * 0.26))) : this._pad;
  }
  drawParty(g, dt) {
    const K = this.app.coop, on = !!K && K.g === g && K.link.on; vis(this.party, on);
    const st = on ? K.link.status : 'off'; data(this.root, 'net', st); data(this.root, 'peers', on ? K.link.peers.size : 0); data(this.root, 'near', g.peers.size);
    const dusty = on && K.dustLeft > 0; this.glow.classList.toggle('on', !!dusty);
    if (!on) return;
    const peers = K.peers, w = K.link.world;
    this.aloneT = st === 'live' && !peers.length ? (this.aloneT || 0) + dt : 0; vis(this.net, this.aloneT < 8);
    text(this.net, st === 'live' ? (peers.length ? `Live · ${peers.length + 1} travellers` : 'Live · waiting for company') : st === 'off' ? 'Solo' : st === 'retrying' ? 'Reconnecting…' : 'Connecting…');
    data(this.net, 's', st);
    vis(this.cheerbar, w && (peers.length || w.cheer > 0 || dusty));
    if (w) { text(this.cheerbar.firstChild, dusty ? `✦ Fairy Dust ${Math.ceil(K.dustLeft)}s` : 'Cheer'); width(this.cheerbar.querySelector('i'), dusty ? K.dustLeft / (N.dustMs / 1000) : w.cheer / N.goal); this.cheerbar.classList.toggle('dust', !!dusty); }
    const rows = peers.map(p => [p.id, p.name, p.act === ACT.DOWN ? 'Down!' : K.sameScene(p) ? 'Here' : p.ch === N.rumble ? 'Rumble' : CHAPTERS[p.ch] ? `Ch. ${p.ch + 1}` : '']);
    const key = JSON.stringify(rows);
    if (key !== this.peerKey) { this.peerKey = key; this.peers.replaceChildren(...rows.map(([id, n, at]) => { const li = $('li', at === 'Down!' ? 'down' : ''); li.style.setProperty('--c', peerColor(id)); $('b', '', li).textContent = n; $('span', '', li).textContent = at; return li; })); }
    text(this.feed, K.feed.at(-1)?.text);
    vis(this.social, st === 'live' && peers.length > 0);
    if (peers.length) { const C = this.app.controls, k = C.device === 'touch'; text(this.cheer.firstChild, k ? '' : C.name('cheer', g)); text(this.emote.firstChild, k ? '' : C.name('emote', g)); this.cheer.disabled = !K.cheerReady; this.cheer.classList.toggle('urgent', peers.some(p => p.act === ACT.DOWN)); vis(this.emote, !g.cine); }
  }
  place(e, x, y, z) {
    const v = this.v3.set(x, y, z).project(this.app.V.camera); let a = v.x, b = v.y; if (v.z > 1) { a = -a; b = -1; }
    const off = Math.abs(a) > 0.95 || Math.abs(b) > 0.92 || v.z > 1, k = Math.max(1, Math.abs(a) / 0.94, Math.abs(b) / 0.9);
    e.style.transform = `translate(${((a / k) * 0.5 + 0.5) * innerWidth}px,${(0.5 - (b / k) * 0.5) * innerHeight}px)`; e.classList.toggle('off', off);
  }
  drawMarks(g) {
    const u = g.ui, V = this.app.V, list = g.cine ? [] : [...(u.marker ? [u.marker] : []), ...u.markers];
    this.v3 ||= new V.THREE.Vector3();
    while (this.marks.children.length < list.length) $('i', '', this.marks);
    [...this.marks.children].forEach((e, i) => {
      const m = list[i]; vis(e, m); if (!m) return; const w = g.locate(m.target), up = w.actor ? w.actor.height + 0.4 : w.thing ? w.thing.size3[1] + 0.4 : 1.2 * (g.player?.k || 1);
      this.place(e, w.pos[0], w.pos[1] + up, w.pos[2]);
    });
    // Companions carry a coloured, numbered pip; names live in the corner list.
    const ps = [...g.peers.values()].filter(a => a.visible);
    while (this.tags.children.length < ps.length) $('i', '', this.tags);
    [...this.tags.children].forEach((e, i) => { const a = ps[i]; vis(e, a); if (!a) return; e.style.setProperty('--c', a.data.color); e.classList.toggle('down', !a.alive); this.place(e, a.pos[0], a.pos[1] + a.height + 0.35 * Math.max(0.5, a.k), a.pos[2]); });
  }
  paint(g) {
    const clean = this.app.clean, u = g.ui, s = clean && u.overlay?.kind === 'note' ? null : u.overlay, a = clean ? null : u.game, p = s && (this.app.V.stage?.overlays?.[s.kind] || s.paint || OVERLAYS[s.kind]), d = a && (a.draw || ((a.bars || a.text || a.cursor) && drawGame)), extra = clean ? null : g.play?.draw;
    if (!p && !d && !extra && !this.painted) return;
    const c = this.cv, r = Math.min(2, devicePixelRatio || 1), w = innerWidth, h = innerHeight;
    if (c.width !== Math.round(w * r) || c.height !== Math.round(h * r)) { c.width = Math.round(w * r); c.height = Math.round(h * r); }
    const x = c.getContext('2d'); x.setTransform(r, 0, 0, r, 0, 0); x.clearRect(0, 0, w, h); this.painted = !!(p || d || extra);
    for (const [f, st] of [[p, s], [extra, g], [d, a]]) if (f) { x.save(); try { f(x, w, h, st, g); } catch (e) { if (!this.err) { this.err = 1; console.error(e); } } x.restore(); }
  }
}
