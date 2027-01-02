// DOM heads-up display. Everything with words lives in the edge stacks.
import { SCREENS, drawActivity, hasDrawing } from './overlay.js';
import { T } from '../core/tuning.js';
import { shapeOf, thumbH } from '../core/layout.js';

const $ = id => document.getElementById(id);
export const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

export class Hud {
  constructor(V, dev, prefs) {
    Object.assign(this, { V, dev, prefs, v3: new V.THREE.Vector3(), marks: [], root: $('hud'), ov: $('overlay') });
    this.fmt = s => (s && s.includes('{') ? s.replace(/\{(\w+)\}/g, (m, a) => dev.label(a) || m) : s);
    this.reset();
    const q = $('qte');
    q.addEventListener('pointerdown', e => { e.preventDefault(); const a = this.g?.ui.qte?.action; if (a) { this.qa = a; try { q.setPointerCapture(e.pointerId); } catch { /* */ } this.g.input.press(a); } });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) q.addEventListener(t, () => { if (this.qa) { this.g?.input.release(this.qa); this.qa = null; } });
    q.addEventListener('click', e => { if (e.detail === 0 && this.g?.ui.qte) this.g.input.tap(this.g.ui.qte.action); });
    const s = $('skip');
    s.addEventListener('pointerdown', e => { e.preventDefault(); try { s.setPointerCapture(e.pointerId); } catch { /* */ } this.skipHeld = true; });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) s.addEventListener(t, () => { this.skipHeld = false; });
    s.addEventListener('click', e => { if (e.detail === 0) this.g?.skip(); });
    addEventListener('resize', () => { this.dirty = true; });
    // A tap that opened the choices must not also answer them when they appear under the finger.
    addEventListener('pointerdown', e => { this.armed = e.composedPath().includes($('choices')) ? this.choices : null; }, true);
  }
  reset() { this.c = {}; this.shown = 0; this.lag = 1; this.choices = null; this.sel = 0; this.skipT = 0; this.dirty = true; this.lastSub = null; $('feed').replaceChildren(); $('crew').replaceChildren(); $('choices').hidden = true; }
  set(id, v, fn) { if (this.c[id] === v) return false; this.c[id] = v; fn(v); return true; }
  text(id, v) { if (this.set(id, v, x => { $(id).textContent = x; })) this.dirty = true; }
  show(id, v) { if (this.set('h:' + id, !!v, x => { $(id).hidden = !x; })) this.dirty = true; }
  bar(id, v) { this.set('b:' + id, Math.round(v * 400) / 400, x => $(id).style.setProperty('--v', x)); }
  bump(id) { const e = $(id); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); }
  feed(msg) { const f = $('feed'), li = el('li', '', msg); f.prepend(li); while (f.children.length > 3) f.lastChild.remove(); setTimeout(() => li.remove(), 5000); }
  choiceKey(code) {
    const n = this.choices?.items.length; if (!n || !code) return;
    if (code === 'Enter' || code === 'Space') { this.g.input.choice = this.sel; return; }
    this.sel = (this.sel + (/Up|KeyW/.test(code) ? n - 1 : 1)) % n; this.markSel();
  }
  markSel() { [...$('choices').children[1].children].forEach((b, i) => b.classList.toggle('sel', i === this.sel)); }

  update(g, dt, x = {}) {
    this.g = g; const u = g.ui, dev = this.dev, h = g.play?.hud, body = document.body.classList;
    this.set('lb', Math.round(g.post.bars * 100) / 100, v => $('bars').style.setProperty('--lb', v));
    if (this.set('cine', g.cine, v => body.toggle('cine', v))) this.dirty = true;
    const shape = shapeOf(innerWidth, innerHeight);
    this.set('shape', shape + dev.device, () => { body.toggle('tall', shape === 'tall'); body.toggle('short', shape === 'short'); (dev.device === 'touch' ? $('tl') : $('bl')).append($('vitals')); this.dirty = true; });
    this.text('where', x.where || '');
    if (this.set('objective', u.objective, v => { $('objective').textContent = this.fmt(v); if (v) this.bump('objective'); })) this.dirty = true;
    this.text('counter', u.counter ? `${u.counter.label}: ${u.counter.n}${u.counter.of != null ? ' / ' + u.counter.of : ''}` : '');
    this.show('meter', u.meter); if (u.meter) { this.set('md', !!u.meter.danger, v => $('meter').classList.toggle('danger', v)); this.text('meterl', u.meter.label); this.bar('meterb', u.meter.v); }
    this.show('timer', u.timer);
    if (u.timer) { const s = Math.ceil(u.timer.left); this.set('tm', u.timer.label + s, () => { $('timer').textContent = `${u.timer.label ? u.timer.label + ' ' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; $('timer').classList.toggle('low', s <= 5); }); }
    this.show('boss', u.boss?.actor); if (u.boss?.actor) { this.text('bossname', u.boss.name || u.boss.actor.name); this.bar('bossb', Math.max(0, u.boss.actor.hp / u.boss.actor.maxHp)); }
    const sc = x.score ?? g.stats.score;
    if (sc !== this.shown) { if (sc < this.shown || this.instant) this.shown = sc; else { if (!this.rolling) this.bump('score'); this.shown = Math.min(sc, this.shown + Math.max(1, Math.ceil((sc - this.shown) * Math.min(1, dt * 8)))); } this.rolling = this.shown < sc; }
    this.set('score', this.shown, v => { $('score').textContent = v.toLocaleString('en-US'); }); this.set('sd', sc, v => { this.root.dataset.score = v; });
    const vit = !!h && u.hud !== false && !g.cine; this.show('vitals', vit); this.set('hpd', h ? Math.round(h.hp * 100) : '', v => { this.root.dataset.hp = v; });
    if (vit) {
      const hp = Math.max(0, Math.min(1, h.hp)); if (hp < (this.lastHp ?? 1)) this.lagT = 0.4; this.lastHp = hp; this.lagT -= dt;
      if (hp > this.lag) this.lag = hp; else if (this.lagT <= 0) this.lag = Math.max(hp, this.lag - dt * 0.8);
      this.bar('hpb', hp); this.bar('hplag', this.lag); this.bar('powb', h.power || 0);
      this.set('ready', !!h.ready, v => $('vitals').classList.toggle('ready', v));
      this.text('combo', h.combo >= 3 ? `${h.combo} hits!` : '');
    }
    this.set('ban', u.banner, b => { $('banner').classList.toggle('on', !!b); $('banner').hidden = !b; if (b) { $('btitle').textContent = b.title; $('bsub').textContent = b.sub || ''; } this.dirty = true; });
    this.text('toast', u.toast?.text || '');
    this.text('hint', this.prefs.hints || !g.free ? this.fmt(u.hint || h?.hint || '') : '');
    this.text('caption', (this.prefs.captions && u.caption) || x.caption || '');
    let cur = u.sub && (this.prefs.subs || !x.voiced) ? u.sub : null;
    if (cur) { if (cur !== this.lastSub) { this.lastSub = cur; this.subT = 0; this.subMin = Math.max(T.subMinSec, cur.text.length / T.subReadCps); } this.subT += dt; }
    else if (this.lastSub && !this.instant && !g.skipping && g.state === 'play' && !u.choices && (this.subT += dt) < this.subMin + T.subLingerSec) cur = this.lastSub; else this.lastSub = null;
    this.show('sub', cur);
    this.set('subv', cur, s => { if (!s) return; const e = $('sub'); e.firstChild.textContent = s.id === 'narrator' ? '' : s.who; e.lastChild.textContent = s.sung ? `♪ ${s.text} ♪` : s.text; e.className = s.id === 'narrator' ? 'narr' : s.vo ? 'vo' : ''; this.dirty = true; });
    const pr = !g.cine && u.prompt; this.show('prompt', pr);
    if (pr) this.set('pr', pr.action + pr.label + dev.device, () => { $('prompt').firstChild.textContent = dev.label(pr.action); $('prompt').lastChild.textContent = pr.label; });
    const q = u.qte; this.show('qte', q);
    if (q) {
      this.set('q', q.action + q.label + q.kind + dev.device, () => { const k = $('qte').querySelector('b'), t = dev.device === 'touch' ? (q.kind === 'hold' ? 'Hold' : 'Tap') : dev.label(q.action); k.textContent = t; k.classList.toggle('long', t.length > 2); $('qte').lastElementChild.textContent = (q.kind === 'mash' ? (g.opts.autoMash ? 'Tap or hold: ' : 'Tap fast: ') : q.kind === 'hold' ? 'Hold: ' : '') + q.label; });
      $('qtering').style.strokeDashoffset = 276.5 * (1 - Math.max(0, Math.min(1, q.kind === 'press' ? 1 - q.p : q.p)));
    }
    if (u.choices !== this.choices) {
      this.choices = u.choices; this.armed = null; const c = $('choices'); c.hidden = !u.choices; this.sel = 0; if (!u.choices) c.children[1].replaceChildren(); this.dirty = true; body.toggle('choosing', !!u.choices);
      if (u.choices) { c.children[0].textContent = u.choices.prompt; c.children[1].replaceChildren(...u.choices.items.map((t, i) => { const b = el('button'); b.append(el('kbd', '', String(i + 1)), el('span', '', t)); b.onclick = e => { if (this.armed === this.choices || (!e.detail && !e.pointerType)) g.input.choice = i; }; return b; })); this.markSel(); }
    }
    if (u.choices) $('choices').children[2].style.transform = `scaleX(${u.choices.limit ? Math.max(0, 1 - u.choices.t / u.choices.limit) : 0})`;
    const canSkip = g.cine && !g.skipping && !u.choices; this.show('skip', canSkip);
    if (canSkip) { this.text('skipk', dev.device === 'touch' ? '' : dev.device === 'pad' ? 'Y' : dev.label('skip')); this.skipT = this.skipHeld || g.input.down.skip ? this.skipT + dt : 0; $('skip').style.setProperty('--v', Math.min(1, this.skipT / T.skipHoldSec)); if (this.skipT >= T.skipHoldSec) { g.skip(); this.skipT = 0; this.skipHeld = false; } } else this.skipT = 0;
    this.show('cheer', x.cheer != null); if (x.cheer != null) { this.bar('cheerb', x.cheer); this.text('cheerl', x.cheerOn ? 'Ogre power!' : 'Team spirit'); }
    this.show('emote', x.crew?.length);
    this.set('crew', JSON.stringify(x.crew || []), () => $('crew').replaceChildren(...(x.crew || []).map(c => el('li', c.here ? 'here' : '', c.text))));
    this.markers(g, x.peers); this.controls(g, h); this.measure(g); this.overlay(g);
  }
  markers(g, peers = []) {
    const u = g.ui, list = g.cine ? [] : [...(u.marker ? [u.marker] : []), ...(u.markers || []), ...peers];
    while (this.marks.length < list.length) { const m = el('div', 'mk'); $('markers').append(m); this.marks.push(m); }
    const W = innerWidth, H = innerHeight; let info = '';
    const main = g.cine ? null : u.marker || (u.markers || []).find(m => m.label);
    if (main && g.player) { const p = g.where(main.target).pos, d = Math.round(Math.hypot(p[0] - g.player.pos[0], p[2] - g.player.pos[2])); info = [main.label, d > 4 ? d + ' m' : ''].filter(Boolean).join(' · '); }
    this.set('markinfo', info, v => { $('markinfo').textContent = v; });
    this.marks.forEach((m, i) => {
      const d = list[i]; m.hidden = !d; if (!d) return;
      const w = g.where(d.target), p = w.pos, up = w.actor ? w.actor.height + 0.4 : d.up ?? (w.prop ? w.prop.size[1] + 0.4 : 1.4);
      const v = this.v3.set(p[0], p[1] + up, p[2]).project(this.V.camera); let sx = v.x, sy = v.y; const behind = v.z > 1;
      if (behind) { sx = -sx; sy = -1; }
      const edge = behind || Math.abs(sx) > 0.93 || Math.abs(sy) > 0.86;
      if (d.peer && edge) { m.hidden = true; return; }
      if (edge) { const k = 1 / Math.max(Math.abs(sx) / 0.93, Math.abs(sy) / 0.86, 1e-3); sx *= k; sy *= k; }
      m.style.transform = `translate(${((sx * 0.5 + 0.5) * W).toFixed(1)}px,${((0.5 - sy * 0.5) * H).toFixed(1)}px)`;
      const cls = 'mk' + (d.peer ? ' peer' : '') + (edge ? ' edge' : ''); if (m.className !== cls) m.className = cls;
    });
  }
  controls(g, h) {
    const dev = this.dev, u = g.ui, fight = !!h && g.free; let list = [];
    if (u.touch) list = [...u.touch];
    else if (fight) list = [...(h.touch || ['attack', 'heavy', 'dodge', 'special', 'jump'])];
    else if (g.free) { list = [u.prompt ? u.prompt.action : 'jump']; if (u.prompt) list.push('jump'); if ([...g.props.values()].some(p => p.breakable && !p.broken)) list.push('attack'); }
    else if (u.activity) list = ['attack', 'use', 'jump'];
    if (u.prompt && !list.includes(u.prompt.action)) list.unshift(u.prompt.action);
    if (g.cine || u.choices) list = [];
    list = [...new Set(list)];
    this.set('still', !g.free && (!u.activity || (u.pointer && g.ctrl === 'none') || (u.tap && g.ctrl === 'none')), v => document.body.classList.toggle('still', v));
    if (dev.device === 'touch') { const was = dev.sig; dev.setPads(list, u.prompt?.action || (h?.ready ? 'special' : '')); if (was !== dev.sig) this.dirty = true; }
    const keys = this.prefs.hints && dev.device !== 'touch' && (fight || u.touch) && !g.cine ? list.slice(0, 6) : [];
    this.set('keys', keys.map(a => dev.label(a) + dev.short(a)).join(), () => $('keys').replaceChildren(...keys.map(a => { const d = el('div'); d.append(dev.short(a) + ' ', el('kbd', '', dev.label(a))); return d; })));
  }
  // Keeps the stacks clear of each other, of the thumb controls and of the middle of the screen.
  measure(g) {
    if (!this.dirty && g.ui.frame) return; this.dirty = false;
    const w = innerWidth, h = innerHeight, touch = this.dev.device === 'touch', thumbs = touch && !g.cine, tall = shapeOf(w, h) === 'tall', bc = $('bc'), tc = $('tc'), B = document.body.classList;
    const R = id => $(id).getBoundingClientRect(), drawn = hasDrawing(g.ui.activity) || !!this.V.play.draw?.[g.ui.activity?.kind] || !!g.ui.screen;
    const corners = Math.max(R('tl').bottom, R('tr').bottom, 60);
    if (tall) document.body.style.setProperty('--corners', Math.round(corners) + 'px');
    const lift = thumbs && tall ? (drawn ? thumbH(h) : Math.max(this.dev.padTop || 0, this.c.still ? 0 : 150)) : 0;
    bc.style.setProperty('--lift', lift + 'px');
    if (!tall) {
      // Fit the bottom stack between whatever sits in the lower corners.
      let l = 0, r = 0;
      if (thumbs) { if (!this.c.still) l = w < 760 ? 150 : 170; for (const p of this.dev.pads?.children || []) r = Math.max(r, w - p.getBoundingClientRect().left); }
      else if (!g.cine) { const v = R('bl'), k = R('keys'); if (v.height) l = v.right; if (k.width && k.height) r = w - k.left; }
      const room = Math.min(760, w - l - r - 24);
      if ((l || r) && !this.choices) { bc.style.width = Math.max(180, room) + 'px'; bc.style.left = (room > 180 ? (l + w - r) / 2 : w / 2) + 'px'; } else { bc.style.width = bc.style.left = ''; }
    } else bc.style.width = bc.style.left = '';
    B.remove('tight', 'tighter', 'high');
    const lo = h * 0.63, hi = h * 0.37;
    let b = R('bc'), t = R('tc');
    const over = () => b.height > 0 && b.top < lo;
    if (over() && tall && thumbs && !drawn) { B.add('tight'); b = R('bc'); }
    if (over() && tall && thumbs) {
      // No room above the thumbs in portrait: read along the top edge instead.
      B.remove('tight'); B.add('high'); bc.style.setProperty('--drop', Math.round((t.height ? t.bottom : corners) + 6) + 'px'); b = R('bc');
      if (b.bottom > hi) { B.add('tight'); t = R('tc'); bc.style.setProperty('--drop', Math.round((t.height ? t.bottom : Math.max(R('tl').bottom, R('tr').bottom, 60)) + 4) + 'px'); b = R('bc'); }
      if (b.bottom > hi) { B.add('tighter'); t = R('tc'); bc.style.setProperty('--drop', Math.round((t.height ? t.bottom : Math.max(R('tl').bottom, R('tr').bottom, 60)) + 4) + 'px'); b = R('bc'); }
    } else if (over()) { B.add('tight'); b = R('bc'); if (over()) { B.add('tighter'); b = R('bc'); } }
    if (t.height && t.bottom > hi && !B.contains('tight')) { B.add('tight'); t = R('tc'); }
    const up = B.contains('high');
    const topEdge = Math.max(t.height ? t.bottom : 0, tall ? corners : 0, up && b.height ? b.bottom : 0);
    g.ui.frame = { w, h, touch, top: Math.max(0, topEdge - 8), bottom: b.height && !up ? Math.max(0, (thumbs && tall ? h - thumbH(h) : h - 12) - b.top + 6) : 0 };
  }
  overlay(g) {
    const u = g.ui, s = u.screen, paint = s && (this.V.set?.screens?.[s.kind] || s.paint || SCREENS[s.kind]), a = hasDrawing(u.activity) || (u.activity && this.V.play.draw?.[u.activity.kind]) ? u.activity : null;
    const extra = this.V.play.overlay?.(g); if (!paint && !a && !extra && !this.painted) return;
    const o = this.ov, k = Math.min(devicePixelRatio || 1, 1.5), W = innerWidth, H = innerHeight;
    if (o.width !== Math.round(W * k) || o.height !== Math.round(H * k)) { o.width = Math.round(W * k); o.height = Math.round(H * k); }
    const c = o.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, o.width, o.height); c.setTransform(k, 0, 0, k, 0, 0);
    this.painted = !!(paint || a || extra);
    try { if (extra) { c.save(); extra(c, W, H, g); c.restore(); } if (paint) { c.save(); paint(c, W, H, s, g); c.restore(); } if (a) { c.save(); (a.draw || this.V.play.draw?.[a.kind] || drawActivity)(c, W, H, a, g, this.fmt); c.restore(); } } catch (e) { c.restore(); if (!this.warned) { this.warned = true; console.warn(e); } }
  }
  clearOverlay() { if (this.painted) { const c = this.ov.getContext('2d'); c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.ov.width, this.ov.height); this.painted = false; } $('bars').style.setProperty('--lb', 0); document.body.classList.remove('cine', 'choosing'); }
}
