// Everything drawn over the scene during play. Words live at the edges.
import { PEOPLE, KNACKS, nameOf } from '../core/catalog.js';
import { overlay, clearZone } from './overlay.js';

const $ = id => document.getElementById(id);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const VERB = { use: 'Use', alt: 'Act', back: 'Back', swap: 'Swap', clue: 'Knack', run: 'Run' };

export class Hud {
  constructor(controls) {
    this.c = controls; this.root = $('hud'); this.cv = $('overlay'); this.ctx = this.cv.getContext('2d');
    this.cache = {}; this.pins = []; this.sel = 0; this.buttons = {};
    for (const a of ['use', 'alt', 'back', 'swap', 'clue']) { const b = el('button', 'tb tb-' + a); b.dataset.act = a; b.type = 'button'; $('buttons').append(b); controls.button(b, a); this.buttons[a] = b; }
    controls.button($('skip'), 'skip'); controls.button($('boardBtn'), 'board');
    $('prompt').addEventListener('click', () => this.g?.input.tap('use'));
    $('cue').addEventListener('pointerdown', e => { e.preventDefault(); const q = this.g?.ui.cue; if (q) { try { $('cue').setPointerCapture(e.pointerId); } catch {} this.g.input.press(q.action); this.cueAct = q.action; } });
    for (const t of ['pointerup', 'pointercancel']) $('cue').addEventListener(t, () => { if (this.cueAct) this.g?.input.release(this.cueAct); this.cueAct = null; });
  }
  // Run fn only when the value behind `k` changed.
  when(k, v, fn) { if (this.cache[k] !== v) { this.cache[k] = v; fn(v); } }
  text(id, v) { this.when(id, v, () => { const e = $(id); e.textContent = v || ''; e.hidden = !v; }); }
  reset() { this.cache = {}; this.shown = undefined; this.menu = null; $('menu').hidden = true; $('menu').replaceChildren(); }
  show(on) { this.root.hidden = !on; if (!on) this.ctx.clearRect(0, 0, this.cv.width, this.cv.height); }
  keys(s) {
    if (s && this.c.device === 'touch') s = s.replace(/Hold \{run\}/g, 'Push the stick all the way').replace(/^\{move\} to drive/, 'Steer with the stick');
    return s ? s.replace(/\{(\w+)\}/g, (m, a) => this.g.input.label(a)) : '';
  }

  menuKey(a) {
    const m = this.g?.ui.menu; if (!m) return false; const n = m.items.length;
    if (a === 'up' || a === 'left') this.sel = (this.sel + n - 1) % n; else if (a === 'down' || a === 'right') this.sel = (this.sel + 1) % n;
    else if (a === 'use') { if (m.t > 0.25) this.g.input.pick = this.sel; return true; } else return false;
    this.mark(); $('menu').querySelector('.sel')?.scrollIntoView?.({ block: 'nearest' }); this.g.sound('ui_move'); return true;
  }
  mark() { [...$('menu').querySelectorAll('button')].forEach((b, i) => b.classList.toggle('sel', i === this.sel)); }

  update(g, view, x = {}) {
    this.g = g; const u = g.ui, touch = this.c.device === 'touch', dev = this.c.device;
    this.when('mode', `${g.cine}|${!!u.game}|${!!u.menu}|${dev}|${u.show}`, () => { const d = this.root.dataset; d.cine = g.cine ? 1 : 0; d.game = u.game ? 1 : 0; d.menu = u.menu ? 1 : 0; d.dev = dev; d.show = u.show ? 1 : 0; });
    $('fade').style.opacity = g.fx.fade.toFixed(3);
    this.when('fc', g.fx.fadeColor.join(), () => { $('fade').style.background = `rgb(${g.fx.fadeColor.map(v => v * 255).join()})`; });
    $('bars').style.setProperty('--bars', g.fx.bars.toFixed(3));

    this.text('goalText', g.cine ? '' : u.goal);
    this.when('goalOn', !!u.goal && !g.cine, v => { $('goal').hidden = !v; });
    this.text('hint', x.hints === false ? '' : this.keys(u.hint));
    this.when('title', u.title, t => { $('title').hidden = !t; if (t) { $('title').replaceChildren(el('b', '', t.text), el('span', '', t.sub)); } });
    if (u.title) $('title').style.opacity = Math.min(1, u.title.t * 3, (u.title.sec - u.title.t) * 2);
    this.when('note', u.note, n => { const e = $('note'); e.hidden = !n; if (n) { e.className = n.kind; e.replaceChildren(...(n.kind ? [el('small', '', { clue: 'Clue', photo: 'Lost photo' }[n.kind] || n.kind)] : []), el('span', '', n.text)); } });
    this.when('sub', x.subs === false ? null : u.sub, s => {
      const e = $('sub'); e.hidden = !s; if (!s) return;
      const b = el('b', '', s.name); b.style.color = PEOPLE[s.who]?.color || '#e8dcc8';
      e.className = (s.phone ? 'phone ' : '') + (s.name ? '' : 'narr'); e.replaceChildren(...(s.name ? [b] : []), el('span', '', s.text));
    });
    this.text('caption', x.caption || '');
    this.when('card', u.card, c => { const e = $('card'); e.hidden = !c; if (c) { e.className = c.kind || ''; e.replaceChildren(el('b', '', c.title || ''), el('p', '', c.text || '')); if (c.art) { const im = el('img'); im.alt = ''; im.src = this.artUrl ? this.artUrl(c.art) : c.art; e.prepend(im); } if (c.paint) { const cv = el('canvas'); cv.width = 320; cv.height = 200; c.paint(cv.getContext('2d'), 320, 200); e.prepend(cv); } } });

    // prompt
    const p = g.cine ? null : u.prompt;
    this.when('prompt', p && `${p.label}|${p.need}|${dev}`, () => {
      const e = $('prompt'); e.hidden = !p; if (!p) return;
      e.replaceChildren(el('kbd', '', touch ? '●' : g.input.label(p.action)), el('span', '', p.label), ...(p.need ? [el('em', '', `${nameOf(p.need)} · ${KNACKS[p.need]?.label || ''}`)] : []));
    });
    // timed cue
    const q = u.cue;
    this.when('cue', q, () => { const e = $('cue'); e.hidden = !q; if (q) { e.className = q.kind; e.querySelector('kbd').textContent = touch ? '●' : g.input.label(q.action); e.querySelector('span').textContent = (q.kind === 'mash' ? (g.holdToMash || g.easy ? 'Hold: ' : 'Tap fast: ') : q.kind === 'hold' ? (g.holdToMash ? 'Press: ' : 'Hold: ') : '') + q.label; e.style.setProperty('--zone', q.zone); } });
    if (q) $('cue').style.setProperty('--p', Math.min(1, q.p).toFixed(3));
    // timer and meters
    this.text('timer', u.timer ? `${u.timer.label ? u.timer.label + ' ' : ''}${Math.floor(Math.ceil(u.timer.left) / 60)}:${String(Math.ceil(u.timer.left) % 60).padStart(2, '0')}` : '');
    this.when('meters', u.meters.map(m => m.id + m.label).join('|'), () => $('meters').replaceChildren(...u.meters.map(m => { const d = el('div', 'meter' + (m.bad ? ' bad' : '')); d.append(el('span', '', m.label), el('i')); return d; })));
    u.meters.forEach((m, i) => { const d = $('meters').children[i]; if (d) { d.style.setProperty('--v', m.v.toFixed(3)); if (m.text) d.firstChild.textContent = `${m.label} ${m.text}`; } });
    // menu
    if (u.menu !== this.menu) {
      this.menu = u.menu; const e = $('menu'); e.hidden = !u.menu; this.sel = Math.max(0, u.menu?.items.findIndex(i => !i.off) ?? 0);
      if (u.menu) {
        e.className = u.menu.kind; e.replaceChildren(...(u.menu.title ? [el('p', '', u.menu.title)] : []));
        const list = el('div', 'opts');
        u.menu.items.forEach((it, i) => {
          const b = el('button', 'opt'); b.type = 'button'; b.disabled = !!it.off;
          b.append(el('kbd', '', String(i + 1)), el('span', '', it.text)); if (it.tag) { const t = el('em', '', it.tag); if (PEOPLE[it.who]) t.style.color = PEOPLE[it.who].color; b.append(t); }
          b.onclick = () => { g.input.pick = i; }; b.onpointerenter = ev => { if (ev.pointerType === 'mouse') { this.sel = i; this.mark(); } };
          list.append(b);
        });
        e.append(list); if (u.menu.limit) e.append(el('i', 'fuse')); this.mark();
      }
    }
    if (u.menu?.limit) $('menu').style.setProperty('--p', Math.max(0, 1 - u.menu.t / u.menu.limit).toFixed(3));

    // party
    const party = g.party.length > 1 && !g.cine && !u.game ? g.party : [];
    this.when('party', party.map(a => a.id + (a === g.me)).join() + g.canSwap + dev, () => {
      $('party').replaceChildren(...party.map(a => {
        const b = el('button', 'pal' + (a === g.me ? ' me' : '')); b.type = 'button'; b.style.setProperty('--c', PEOPLE[a.who]?.color || '#ccc'); b.title = a.name; b.setAttribute('aria-label', `Play as ${a.name}`);
        b.append(el('b', '', a.name[0])); if (a === g.me) b.append(el('span', '', `${a.name}${KNACKS[a.who] ? ' · ' + KNACKS[a.who].label : ''}`));
        b.onclick = () => { if (g.free && g.canSwap && a !== g.me && !a.fixed) { g.become(a); g.sound('swap'); } };
        return b;
      }));
    });
    // score rolls up toward the real total
    const target = g.stats.score;
    if (this.shown === undefined || target < this.shown || x.instant) this.shown = target;
    else if (target > this.shown) { if (this.target !== target) { const e = $('score'); e.classList.remove('bump'); void e.offsetWidth; e.classList.add('bump'); } this.shown = Math.min(target, this.shown + Math.max(2, Math.ceil((target - this.shown) * 0.12))); }
    this.target = target;
    this.text('score', x.score === false ? '' : this.shown.toLocaleString('en-US'));
    if (g.input.held.skip) $('skip').style.setProperty('--p', Math.min(1, (g.input.heldFor.skip || 0) / 0.7).toFixed(2));
    this.when('skipHeld', !!g.input.held.skip, v => { if (!v) $('skip').style.setProperty('--p', 0); });
    this.when('skip', g.cine && !g.skipping && !u.menu ? dev : '', v => { $('skip').hidden = !v; $('skip').textContent = v === 'touch' ? 'Skip ›' : (innerWidth < 600 ? `Skip · ${g.input.label("skip")}` : `Hold ${g.input.label("skip")} to skip`); });

    // touch buttons
    if (touch) {
      const acts = u.menu || g.cine ? [] : u.game ? u.buttons || [] : g.free ? ['use', ...(g.party.length > 1 && g.canSwap ? ['swap'] : []), ...(x.knack !== false && KNACKS[g.me?.who] ? ['clue'] : [])] : [];
      const lab = a => u.labels?.[a] || (a === 'use' && p ? 'Use' : a === 'clue' ? KNACKS[g.me?.who]?.label || 'Knack' : VERB[a]);
      this.when('tb', acts.map(a => a + lab(a)).join() + this.c.wantsStick() + !!p, () => {
        for (const [a, b] of Object.entries(this.buttons)) { b.hidden = !acts.includes(a); b.textContent = lab(a); }
        this.buttons.use.classList.toggle('live', !!p || !!u.game);
        $('pad').querySelector('.stick').hidden = !this.c.wantsStick();
      });
    }
    this.fit(g);
    this.drawPins(g, view, x);
    this.drawOverlay(g, view, touch);
  }
  // Keep stacked text out of the middle of the screen.
  fit(g) {
    const low = $('low'), top = $('top'), h = innerHeight, z = clearZone(innerWidth, h);
    const sig = `${innerWidth}|${h}|${g.ui.sub?.text}|${g.ui.hint}|${!!g.ui.prompt}|${!!g.ui.cue}|${g.ui.menu?.items.length}|${g.ui.meters.length}|${!!g.ui.title}|${g.ui.note?.text}|${g.cine}|${this.c.device}|${g.party.length}|${$('caption').textContent}`;
    this.when('fit', sig, () => {
      low.style.removeProperty('--drop'); low.classList.remove('tight'); top.classList.remove('tight');
      const opts = low.querySelector('.opts'); if (opts) opts.style.maxHeight = '';
      let r = low.getBoundingClientRect();
      if (r.height && r.top < z.y1) {
        const padUp = this.c.device === 'touch' && h > innerWidth && !g.cine && !g.ui.menu;
        const room = padUp ? 0 : Math.max(0, h - r.bottom - 10), over = z.y1 - r.top;
        low.style.setProperty('--drop', Math.min(room, over) + 'px');
        r = low.getBoundingClientRect();
        if (r.top < z.y1) { low.classList.add('tight'); r = low.getBoundingClientRect(); }
        if (padUp && r.top < z.y1) low.style.setProperty('--drop', Math.min(z.y1 - r.top, Math.max(0, h - r.bottom - 150)) + 'px');
        if (opts && r.top < z.y1) opts.style.maxHeight = Math.max(h < 480 ? 80 : 96, opts.clientHeight - (low.getBoundingClientRect().top < z.y1 ? z.y1 - low.getBoundingClientRect().top : 0)) + 'px';
      }
      if (top.getBoundingClientRect().bottom > z.y0) top.classList.add('tight');
    });
  }
  drawPins(g, view, x = {}) {
    const list = g.cine || !g.ui.show ? [] : x.tags?.length ? g.ui.pins.concat(x.tags) : g.ui.pins, w = innerWidth, h = innerHeight, box = $('pins');
    while (this.pins.length < list.length) { const e = el('i', 'pin'); box.append(e); this.pins.push(e); }
    this.pins.forEach((e, i) => {
      const p = list[i]; if (!p) { e.hidden = true; return; }
      const t = g.where(p.at), at = t.body?.height ? [t.pos[0], t.body.eye[1] + 0.35, t.pos[2]] : [t.pos[0], t.pos[1] + (p.up ?? (t.body ? t.body.size[1] + 0.3 : 1.1)), t.pos[2]];
      let s = view.project(at); const d = g.me ? Math.hypot(at[0] - g.me.pos[0], at[2] - g.me.pos[2]) : 9;
      let edge = !s || s[0] < 0.04 || s[0] > 0.96 || s[1] < 0.08 || s[1] > 0.92;
      if (!s) { const f = g.cam.forward, rx = (at[0] - g.cam.pos[0]) * -f[2] + (at[2] - g.cam.pos[2]) * f[0]; s = [rx > 0 ? 0.96 : 0.04, 0.6]; }
      if (p.tag) { e.hidden = edge; e.className = 'pin tag'; e.style.setProperty('--c', p.tag); e.style.transform = `translate(${s[0] * w}px, ${s[1] * h}px)`; return; }
      e.hidden = (edge && (p.extra || p.photo)) || d < 1.2;
      e.className = 'pin' + (edge ? ' edge' : '') + (p.extra ? ' extra' : '') + (p.photo ? ' photo' : '') + (g.pulse > 0 || p.spotted ? ' lit' : '');
      e.style.setProperty('--c', p.spotted ? '#5ad1ff' : PEOPLE[p.need]?.color || '');
      e.style.transform = `translate(${Math.max(0.04, Math.min(0.96, s[0])) * w}px, ${Math.max(0.1, Math.min(0.9, s[1])) * h}px)`;
    });
  }
  drawOverlay(g, view, touch) {
    const s = g.ui.game, cv = this.cv, c = this.ctx;
    if (!s?.draw && !this.dirty) return;
    const w = innerWidth, h = innerHeight, k = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(w * k) || cv.height !== Math.round(h * k)) { cv.width = Math.round(w * k); cv.height = Math.round(h * k); }
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, w, h); this.dirty = !!s?.draw;
    if (!s?.draw) return;
    const top = $('top').getBoundingClientRect().bottom, low = $('low').getBoundingClientRect();
    const pk = $('pack'), right = !pk.hidden && !pk.classList.contains('alone') && h > 500 ? pk.getBoundingClientRect().bottom + 8 : 0;
    const ui = overlay(c, w, h, g, { touch, right, top: Math.max(16, top + 8), bottom: Math.max(h - low.top + 8, touch && h > w && !g.ui.menu ? 180 : 0), project: p => { const r = view.project(p); return r && [r[0] * w, r[1] * h]; } });
    try { c.save(); s.draw(c, w, h, s, ui); } catch (e) { if (!s.drawFailed) { s.drawFailed = true; console.error(e); } } finally { c.restore(); }
  }
}
