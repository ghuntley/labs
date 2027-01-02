// In-game interface. Everything with words sits at an edge of the screen.
import { dock, project, clearZone, TITLE_FONT } from '../engine/layout.js';
import { TOUCH_NAMES, NO_STICK } from './devices.js';

const $ = id => document.getElementById(id);
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };

export class Hud {
  constructor(dev, prefs) {
    this.dev = dev; this.prefs = prefs; this.cache = {}; this.cv = $('overlay'); this.ctx = this.cv.getContext('2d');
    this.buttons = {}; const box = $('buttons');
    for (const a of ['use', 'jump', 'hit', 'heavy', 'grab', 'dodge', 'roar', 'sneak']) { const b = el('button', 'tb tb-' + a, TOUCH_NAMES[a]); b.dataset.act = a; b.type = 'button'; dev.bindButton(b, a); box.append(b); this.buttons[a] = b; }
    dev.bindButton($('skipbtn'), 'skip');
    $('skipbtn').addEventListener('click', e => { if (e.detail === 0) this.g?.skip(); });
  }
  txt(s) { return String(s || '').replace(/\{(\w+)\}/g, (_, a) => `[${this.dev.label(a)}]`); }
  put(id, v, fn) { if (this.cache[id] === v) return; this.cache[id] = v; const e = $(id); if (fn) fn(e, v); else { e.textContent = v ?? ''; e.hidden = !v; } }
  reset() { this.cache = {}; this.boxT = 0; this.choice = undefined; this.ghost = 1; this.shown = undefined; this.hpWas = 1; $('feed').replaceChildren(); }
  feed(t) { const f = $('feed'), d = el('div', '', t); f.append(d); while (f.children.length > 4) f.firstChild.remove(); setTimeout(() => d.remove(), 5000); }

  update(g, dt, x = {}) {
    this.g = g; const u = g.ui, H = g.sys?.hud, body = document.body;
    body.classList.toggle('cine', g.cine); body.classList.toggle('still', !u.game && !g.free); body.classList.toggle('choosing', !!u.choice); body.classList.toggle('aiming', !!u.prompt || (!!u.game && g.control === 'none' && (!!u.game.cursor || NO_STICK.test(u.game.kind)))); body.classList.toggle('nohud', !u.show);
    this.put('goal', g.cine ? '' : this.txt(u.goal));
    this.put('where', x.where || '');
    const sc = g.stats.score; this.shown = this.shown === undefined || sc < this.shown || !dt ? sc : Math.min(sc, this.shown + Math.max(1, (sc - this.shown) * Math.min(1, dt * 8), 120 * dt));
    this.put('score', g.chapter?.id === 'sandbox' ? '' : String(Math.round(this.shown)));
    this.put('count', u.count ? `${u.count.label} ${u.count.n}/${u.count.of}`.trim() : '');
    this.put('timer', u.timer ? `${u.timer.label} ${Math.floor(Math.ceil(u.timer.left) / 60)}:${String(Math.ceil(u.timer.left) % 60).padStart(2, '0')}`.trim() : '');
    const bar = (id, d) => { const e = $(id); e.hidden = !d; if (!d) return; if (e.firstChild.textContent !== d.label) e.firstChild.textContent = d.label; e.lastChild.firstChild.style.width = (d.v * 100).toFixed(1) + '%'; e.lastChild.firstChild.style.background = d.color || ''; };
    bar('meter', u.meter); bar('boss', u.boss && { label: u.boss.name, v: Math.max(0, u.boss.actor.hp / u.boss.actor.maxHp) });
    const fadeEl = (id, o, fill) => { const e = $(id); if (this.cache[id] !== o) { this.cache[id] = o; e.hidden = !o; if (o) fill(e, o); } if (o) e.style.opacity = Math.min(1, o.t * 4, (o.dur - o.t) * 2.5); };
    fadeEl('banner', u.title, (e, o) => { e.firstChild.textContent = o.text; e.lastChild.textContent = o.sub; });
    fadeEl('toast', u.toast, (e, o) => { e.textContent = o.text; });
    // subtitles
    const sub = u.sub && (this.prefs.subs || !x.voiced) ? u.sub : null;
    if (this.cache.sub !== sub) { this.cache.sub = sub; const e = $('sub'); e.hidden = !sub; if (sub) { e.firstChild.textContent = sub.who; e.firstChild.hidden = !sub.who; e.lastChild.textContent = sub.text; e.dataset.who = sub.id; e.classList.toggle('off', !!sub.off); } }
    this.put('caption', x.caption || '');
    // A legend of keys says nothing on a touch screen, where the buttons carry their names.
    this.put('hint', g.cine || (this.dev.device === 'touch' && /^\{\w+\}[^·]*·.*\{\w+\}/.test(u.hint || '')) ? '' : this.txt(u.hint));
    const use = !g.cine && u.use; this.put('use', use ? `${this.dev.label(use.action)}|${use.label}` : '', (e, v) => { e.hidden = !v; if (v) { const [k, l] = v.split('|'); e.firstChild.textContent = k; e.lastChild.textContent = l; } });
    // timed prompt
    const P = u.prompt, pe = $('prompt'); pe.hidden = !P;
    if (P) {
      this.put('promptk', `${P.action}|${P.label}|${P.kind}`, () => { pe.querySelector('kbd').textContent = this.dev.label(P.action); pe.querySelector('b').textContent = ({ mash: 'Tap! ', hold: 'Hold! ', timing: 'Now? ' }[P.kind] || '') + P.label; pe.dataset.kind = P.kind; });
      const fill = pe.querySelector('i'), zone = pe.querySelector('s');
      if (P.kind === 'timing') { zone.hidden = false; zone.style.left = P.zone[0] * 100 + '%'; zone.style.width = (P.zone[1] - P.zone[0]) * 100 + '%'; fill.style.left = P.v * 100 + '%'; fill.style.width = '6px'; }
      else { zone.hidden = true; fill.style.left = 0; fill.style.width = (P.kind === 'press' ? 1 - P.v : P.v) * 100 + '%'; }
    }
    // choices
    if (this.choice !== u.choice) {
      this.choice = u.choice; const e = $('choice'); e.hidden = !u.choice; e.replaceChildren();
      if (u.choice) { this.dev.unlock(); if (u.choice.ask) e.append(el('p', '', u.choice.ask)); u.choice.items.forEach((t, i) => { const b = el('button'); b.type = 'button'; b.append(el('kbd', '', String(i + 1)), el('span', '', t)); b.onclick = () => this.dev.queue.push(['pick', i]); e.append(b); }); }
    }
    if (u.choice && (this.dev.device === 'pad' || this.dev.keyed === u.choice)) [...$('choice').querySelectorAll('button')].forEach((b, i) => b.classList.toggle('sel', i === this.dev.sel));
    if ((u.game && g.control === 'none') || g.cine) { if (this.dev.locked && u.game) this.dev.unlock(); }
    // vitals
    $('vitals').hidden = !H;
    if (H) {
      if (H.hp < (this.hpWas ?? 1)) this.ghostWait = 0.45; this.hpWas = H.hp; this.ghostWait = (this.ghostWait || 0) - dt;
      this.ghost = H.hp > this.ghost ? H.hp : this.ghostWait > 0 ? this.ghost : Math.max(H.hp, this.ghost - dt * 0.6);
      $('hp').style.width = H.hp * 100 + '%'; $('hpg').style.width = this.ghost * 100 + '%'; $('spirit').style.width = H.spirit * 100 + '%'; $('vitals').classList.toggle('full', H.spirit >= 1);
      $('roarc').style.width = H.roar * 100 + '%'; this.put('roarl', H.roarLabel, (e, v) => { e.textContent = v; });
      this.put('combo', H.combo > 2 ? `${H.combo} hits!` : '');
    }
    // skip
    const sk = g.cine && !g.skipping; $('skipbtn').hidden = !sk;
    if (sk) { const held = g.input.held.skip ? g.input.time.skip || 0 : 0; $('skipbtn').style.setProperty('--p', Math.min(1, held / 0.6)); if (held > 0.6) { g.skip(); g.input.release('skip'); } this.put('skipk', this.dev.device === 'touch' ? 'Hold to skip' : `Hold ${this.dev.device === 'pad' ? '↓' : this.dev.label('skip')} to skip`, (e, v) => { e.textContent = v; }); }
    // touch buttons
    if (this.dev.device === 'touch') {
      let list = [];
      if (P) list = [P.action]; else if (u.choice || g.cine) list = []; else if (u.game) list = [...(u.buttons || []), ...(g.control === 'walk' && u.use ? ['use'] : [])];
      else if (g.still) list = u.use ? [u.use.action] : [];
      else if (g.free) { list = H ? [...H.buttons] : [...(g.can('jump') ? ['jump'] : []), ...(g.can('roar') ? ['roar'] : []), ...(g.can('sneak') ? ['sneak'] : []), ...(g.can('brawl') ? ['hit', 'heavy', 'dodge'] : [])]; if (u.use) list.unshift(u.use.action); }
      const labels = { ...(H ? { roar: H.roarLabel } : g.sys?.style ? { roar: g.sys.style.label } : {}), ...(u.labels || {}) };
      if (u.use && !P) labels[u.use.action] = 'Use';
      for (const a of list) if (!this.buttons[a]) { const b = el('button', 'tb tb-' + a, TOUCH_NAMES[a] || a); b.dataset.act = a; b.type = 'button'; this.dev.bindButton(b, a); $('buttons').append(b); this.buttons[a] = b; }
      body.classList.toggle('halves', u.game?.kind === 'evade' && list.length === 2 && !P);
      body.classList.toggle('lanes', !!u.game && list.length > 1 && list.length <= 4 && g.control === 'none' && u.game.kind !== 'course');
      const key = list.join() + JSON.stringify(labels);
      if (this.cache.tb !== key) { this.cache.tb = key; for (const [a, b] of Object.entries(this.buttons)) { const i = list.indexOf(a); b.hidden = i < 0; b.style.order = i; b.dataset.i = i; b.classList.toggle('main', i === 0); b.textContent = labels[a] || TOUCH_NAMES[a]; if (u.game?.lane && list.length > 1) b.dataset.n = i + 1; else delete b.dataset.n; } }
    }
    this.draw(g, x);
  }

  draw(g, x) {
    const c = this.ctx, w = innerWidth, h = innerHeight, dpr = Math.min(2, devicePixelRatio || 1);
    if (this.cv.width !== Math.round(w * dpr) || this.cv.height !== Math.round(h * dpr)) { this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr); }
    c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, h);
    const u = g.ui, p = g.post;
    if (p.hurt > 0.01) { const gr = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.7); gr.addColorStop(0, 'rgba(160,30,10,0)'); gr.addColorStop(1, `rgba(160,30,10,${p.hurt * 0.6})`); c.fillStyle = gr; c.fillRect(0, 0, w, h); }
    if (p.bars > 0.01 && !this.noBars) { const bh = h * (h > w ? 0.06 : 0.09) * p.bars; c.fillStyle = '#000'; c.fillRect(0, 0, w, bh); c.fillRect(0, h - bh, w, bh); }
    const safe = fn => { c.save(); try { fn(); } catch (e) { if (!this.err) { this.err = e; console.error(e); } } c.restore(); };
    if (!g.cine && u.show && g.state === 'play') {
      let seen = 0; for (const m of u.marks) safe(() => { if (this.marker(c, g, m.at, w, h, 0.7)) seen++; });
      // With every errand out of view, point to the nearest.
      if (!seen && !u.mark && u.marks.length && g.player) safe(() => this.marker(c, g, u.marks.map(m => m.at).sort((a, b) => g.player.distTo(a) - g.player.distTo(b))[0], w, h, 1));
      if (u.mark) safe(() => this.marker(c, g, u.mark.at, w, h, g.cam.stroll?.guided ? 0.9 : 1));
      for (const m of x.guests || []) safe(() => this.guest(c, g, m, w, h));
      if (g.sys?.fight && g.player) for (const f of g.sys.fighters) if (f.up && f.side === 'foe' && f.f?.st === 'windup') safe(() => this.threat(c, g, f, w, h));
    }
    if (u.card || u.game) {
      if (!this.boxT || (this.boxT -= 1) <= 0 || this.boxKey !== this.cache.sub + '|' + this.cache.count + this.cache.hint + this.cache.goal + this.cache.use) {
        this.boxT = 20; this.boxKey = this.cache.sub + '|' + this.cache.count + this.cache.hint + this.cache.goal + this.cache.use;
        const B = $('bc').getBoundingClientRect(), T = $('tc').getBoundingClientRect(), touch = g.input.device === 'touch';
        let bottom = B.height ? B.top : h - 12, top = T.height ? T.bottom : 12;
        if (touch && h > w) { const K = $('buttons').getBoundingClientRect(); bottom = Math.min(bottom, K.height ? K.top - 8 : h); if (!document.body.classList.contains('aiming')) bottom = Math.min(bottom, h - 180); }
        if (h > w) top = Math.max(top, $('tl').getBoundingClientRect().bottom);
        g.hudBox = { w, h, top, bottom };
      }
    }
    if (u.card) safe(() => drawCard(c, w, h, u.card, g));
    if (u.game) safe(() => drawGame(c, w, h, u.game, g, s => this.txt(s)));
  }
  marker(c, g, at, w, h, k) {
    const s = g.spot(at), k0 = Math.min(1.5, Math.max(0.12, (g.player?.h || 1.8) / 1.8)), up = s.actor ? s.actor.h + 0.5 * k0 : s.prop ? s.prop.size[1] + 0.5 * k0 : 1.6 * k0, bob = Math.sin(g.clock * 4) * 4;
    let [px, py, z] = project(g, [s.pos[0], s.pos[1] + up, s.pos[2]], w, h);
    const m = 36, inside = z > 0 && px > m && px < w - m && py > m && py < h - m, r = 11 * k;
    c.fillStyle = '#f6c945'; c.strokeStyle = '#3a2410'; c.lineWidth = 3;
    if (inside) { c.beginPath(); c.moveTo(px, py + bob); c.lineTo(px - r, py - r * 1.3 + bob); c.lineTo(px, py - r * 2.4 + bob); c.lineTo(px + r, py - r * 1.3 + bob); c.closePath(); c.stroke(); c.fill(); return true; }
    if (k < 1) return false;
    let dx = px - w / 2, dy = py - h / 2; if (z <= 0) { dx = -dx; dy = Math.abs(dy) + h * 0.2; }
    const t = Math.min((w / 2 - m) / Math.abs(dx || 1e-6), (h / 2 - m - 40) / Math.abs(dy || 1e-6));
    c.translate(w / 2 + dx * t, h / 2 + dy * t); c.rotate(Math.atan2(dy, dx)); c.beginPath(); c.moveTo(16, 0); c.lineTo(-10, -13); c.lineTo(-4, 0); c.lineTo(-10, 13); c.closePath(); c.stroke(); c.fill();
  }
  // An attacker winding up out of view shows as a chevron at the edge.
  threat(c, g, f, w, h) {
    const [px, py, z] = project(g, f.chest, w, h); if (z > 0 && px > 0 && px < w && py > 0 && py < h) return;
    const p = g.player.pos, fw = g.cam.forward, dx = f.pos[0] - p[0], dz = f.pos[2] - p[2], l = Math.hypot(fw[0], fw[2]) || 1;
    const an = Math.atan2((dx * -fw[2] + dz * fw[0]) / l, (dx * fw[0] + dz * fw[2]) / l), u = Math.min(1, f.f.t / (f.f.dur || 0.6));
    c.translate(w / 2 + Math.sin(an) * w * 0.42, h / 2 - Math.cos(an) * h * 0.38); c.rotate(an); c.scale(1 + u * 0.4, 1 + u * 0.4);
    c.fillStyle = '#ffb030'; c.strokeStyle = '#3a1408'; c.lineWidth = 4; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(0, -18); c.lineTo(18, 10); c.lineTo(0, 2); c.lineTo(-18, 10); c.closePath(); c.stroke(); c.fill();
  }
  guest(c, g, m, w, h) {
    const [px, py, z] = project(g, [m.a.pos[0], m.a.pos[1] + m.a.h + 0.35, m.a.pos[2]], w, h); if (z <= 0) return;
    c.fillStyle = m.color || '#7fd0ff'; c.strokeStyle = '#1a2a3a'; c.lineWidth = 2.5; c.beginPath(); c.arc(px, py, 7, 0, 7); c.fill(); c.stroke();
    const Z = clearZone(w, h, g.input.device === 'touch');
    if (px < Z.x - 60 || px > Z.r + 60 || py < Z.y - 10 || py > Z.b + 30) { c.font = '700 13px system-ui'; c.textAlign = 'center'; c.lineWidth = 3; c.strokeText(m.name, px, py - 13); c.fillText(m.name, px, py - 13); }
  }
}

export function drawCard(c, w, h, s, g) {
  if (s.draw) return s.draw(c, w, h, s, g);
  const t = g.clock - s.t0;
  if (s.kind === 'tint') { c.globalAlpha = s.alpha ?? 0.3; c.fillStyle = s.color || '#000'; c.fillRect(0, 0, w, h); return; }
  if (s.bg) { c.fillStyle = s.bg; c.fillRect(0, 0, w, h); }
  c.globalAlpha = Math.min(1, t * 2.5); const D = dock(c, w, h, g);
  const o = { font: TITLE_FONT, bg: 'rgba(244,230,196,0.94)', color: '#3b2410' };
  if (s.sub) D.text('bottom', s.sub, { ...o, weight: 'italic 400' });
  D.text('bottom', s.text, { ...o, size: D.px * 1.5 });
}

export function drawGame(c, w, h, s, g, txt = v => v) {
  if (s.draw) return s.draw(c, w, h, s, g);
  const D = dock(c, w, h, g);
  if (s.text) D.text('top', txt(s.text));
  for (const b of [...(s.bars || [])].reverse()) D.bar('bottom', b.label, b.v, b);
  const K = s.cursor;
  if (K) {
    const X = v => (v * 0.5 + 0.5) * w, Y = v => (0.5 - v * 0.5) * h;
    for (const [mx, my] of K.marks || []) { c.strokeStyle = 'rgba(255,240,200,0.7)'; c.lineWidth = 2; c.setLineDash([5, 6]); c.beginPath(); c.arc(X(mx), Y(my), h * 0.045, 0, 7); c.stroke(); }
    c.setLineDash([]); const r = h * (K.r || 0.06) * 0.6;
    for (const [col, lw] of [['#2a1a0a', 6], [K.lock ? '#b6e04a' : '#fff6dc', 3]]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(X(K.x), Y(K.y), K.lock ? r * 0.8 : r, 0, 7); c.stroke(); }
  }
  const L = s.lane;
  if (L) {
    const n = L.acts.length, b = D.slot('bottom', Math.min(520, w - 40), 34 * n + 8), x0 = b.x + 40;
    c.fillStyle = 'rgba(38,26,14,0.75)'; c.fillRect(b.x, b.y, b.w, b.h);
    const cols = ['#f6c945', '#8fd14f', '#6fc3ff', '#ff8a7a'];
    L.acts.forEach((a, i) => { const y = b.y + 21 + i * 34; c.strokeStyle = cols[i % 4]; c.lineWidth = 3; c.beginPath(); c.arc(x0, y, 13, 0, 7); c.stroke();
      if (n > 1) { const t = g.input.device === 'touch' ? String(i + 1) : g.input.label(a).slice(0, 3); c.fillStyle = '#fff'; c.font = `700 ${t.length > 2 ? 10 : 13}px system-ui`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(t, x0, y); } });
    for (const nt of L.notes) { const d = nt.t - s.t; if (nt.r > 0 || d > L.lead || d < -0.3) continue; const i = L.acts.indexOf(nt.a), x = x0 + d / L.lead * (b.w - 60), y = b.y + 21 + i * 34;
      c.fillStyle = nt.r < 0 ? '#777' : cols[i % 4]; c.beginPath(); if (i % 4 === 1) c.rect(x - 9, y - 9, 18, 18); else if (i % 4 === 2) { c.moveTo(x, y - 12); c.lineTo(x + 12, y); c.lineTo(x, y + 12); c.lineTo(x - 12, y); c.closePath(); } else if (i % 4 === 3) { c.moveTo(x, y - 12); c.lineTo(x + 12, y + 9); c.lineTo(x - 12, y + 9); c.closePath(); } else c.arc(x, y, 10, 0, 7); c.fill(); }
  }
}
