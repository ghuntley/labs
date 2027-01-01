// DOM for the HUD and menus. Writes only when something changed.
import { T } from './tuning.js';
import { SKINS } from './skins.js';
import { BIOMES, STAGE, stageOf } from './course.js';
import { hex, colorOf } from './overlay.js';

export const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const ordinal = n => n + (['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : n % 10] ?? 'th');
const cache = new Map();
export function text(id, v) {
  v = String(v);
  if (cache.get(id) === v) return;
  cache.set(id, v);
  $(id).textContent = v;
}
export function show(id, on) { const e = $(id); if (e.hidden === !!on) e.hidden = !on; }
export function retrigger(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }
export function h(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === 'class') e.className = v; else if (k === 'style') e.style.cssText = v; else if (k in e) e[k] = v; else e.setAttribute(k, v);
  }
  e.append(...kids.filter(k => k != null));
  return e;
}

export function frogFace(i) {
  const s = SKINS[i], b = hex(s.body), d = hex(s.dark), c = hex(s.scarf), eye = hex(s.eyes ?? 0xffb21f), ink = '#1d1530';
  const hats = {
    goggles: `<path d="M22 17q10-12 20 0z" fill="#9a5a2e" stroke="${ink}" stroke-width="2"/><circle cx="27" cy="13" r="4.5" fill="#8fe4ff" stroke="#c98a2a" stroke-width="2.5"/><circle cx="37" cy="13" r="4.5" fill="#8fe4ff" stroke="#c98a2a" stroke-width="2.5"/>`,
    cap: `<path d="M21 18a11 10 0 0 1 22 0z" fill="#2f6bff" stroke="${ink}" stroke-width="2"/><path d="M32 18h17" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`,
    bow: `<path d="M32 14 22 8v12zM32 14l10-6v12z" fill="#ffe23d" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><circle cx="32" cy="14" r="3" fill="#ffb000" stroke="${ink}" stroke-width="1.5"/>`,
    tophat: `<path d="M24 3h16v13H24z" fill="#2a2238" stroke="${ink}" stroke-width="2"/><path d="M25 12h14" stroke="#ffc928" stroke-width="3"/><path d="M19 17h26" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`,
    propeller: `<path d="M22 18a10 9 0 0 1 20 0z" fill="#ff4b3e" stroke="${ink}" stroke-width="2"/><path d="M32 9V4M22 4h20" stroke="${ink}" stroke-width="3" stroke-linecap="round"/>`,
    mohawk: `<path d="M24 18 25 5l5 7 2-11 2 11 5-7 1 13z" fill="#ff3d9a" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>`,
    viking: `<path d="M22 12 13 3l3 13zM42 12l9-9-3 13z" fill="#fff4dc" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/><path d="M20 19a12 12 0 0 1 24 0z" fill="#aab4c0" stroke="${ink}" stroke-width="2"/>`,
    flower: [0, 72, 144, 216, 288].map(a => `<circle cx="${32 + Math.cos(a * Math.PI / 180) * 5}" cy="${11 + Math.sin(a * Math.PI / 180) * 5}" r="4" fill="#fff" stroke="${ink}" stroke-width="1.2"/>`).join('') + `<circle cx="32" cy="11" r="3.5" fill="#ffb000"/>`,
    crown: `<path d="M22 18V6l5 5 5-8 5 8 5-5v12z" fill="#ffc928" stroke="${ink}" stroke-width="2" stroke-linejoin="round"/>`,
  };
  const wrap = document.createElement('span');
  wrap.innerHTML = `<svg class="face" viewBox="0 0 64 64" aria-hidden="true">
    <path d="M14 52q18 10 36 0l-4 9H18z" fill="${c}" stroke="${ink}" stroke-width="2.5" stroke-linejoin="round"/>
    <g stroke="${ink}" stroke-width="5"><circle cx="18" cy="24" r="11" fill="${b}"/><circle cx="46" cy="24" r="11" fill="${b}"/><ellipse cx="32" cy="38" rx="27" ry="17" fill="${b}"/></g>
    <g fill="${b}"><circle cx="18" cy="24" r="11"/><circle cx="46" cy="24" r="11"/><ellipse cx="32" cy="38" rx="27" ry="17"/></g>
    <path d="M9 44q23 16 46 0-8 11-23 11T9 44z" fill="${hex(s.belly)}"/>
    ${s.spots ? `<circle cx="30" cy="27" r="3" fill="${hex(s.spots)}"/><circle cx="36" cy="31" r="2" fill="${hex(s.spots)}"/>` : `<circle cx="32" cy="28" r="2.5" fill="${d}" opacity=".5"/>`}
    ${[18, 46].map(x => `<circle cx="${x}" cy="24" r="8" fill="#fff" stroke="${ink}" stroke-width="1.5"/><circle cx="${x + (x < 30 ? 1 : -1)}" cy="25" r="5.5" fill="${eye}"/><circle cx="${x + (x < 30 ? 1 : -1)}" cy="25" r="3.6" fill="${ink}"/><circle cx="${x + 1}" cy="22.5" r="1.6" fill="#fff"/>`).join('')}
    <ellipse cx="14" cy="38" rx="4" ry="2.5" fill="${hex(s.cheek)}"/><ellipse cx="50" cy="38" rx="4" ry="2.5" fill="${hex(s.cheek)}"/>
    <path d="M17 41q15 10 30 0" fill="none" stroke="#4a0f1e" stroke-width="3" stroke-linecap="round"/>
    ${hats[s.hat] ?? ''}</svg>`;
  return wrap.firstChild;
}

export function missionList(el, list, animate = false) {
  el.replaceChildren(...list.map(m => {
    const fill = h('i');
    const k = m.value / m.goal;
    fill.style.transform = `scaleX(${animate ? (m.sum ? m.base / m.goal : 0) : k})`;
    if (animate) setTimeout(() => (fill.style.transform = `scaleX(${k})`), 350);
    return h('li', { class: m.done ? 'done' : '' }, h('span', {}, m.text), h('b', {}, m.done ? 'Done!' : `${fmt(m.value)}/${fmt(m.goal)}`), h('div', { class: 'bar' }, fill));
  }));
}

export class Hud {
  constructor() {
    this.root = $('hud');
    this.shown = 0;
    this.hearts = -1;
    this.pips = [...$('pips').children].slice(1);
    this.slowT = 0;
    $('hearts').replaceChildren(...Array.from({ length: T.maxHearts }, () => {
      const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      s.innerHTML = '<use href="#i-heart"/>';
      return s;
    }));
  }
  reset(best) {
    this.shown = 0; this.hearts = -1; this.best = best; this.place = 0; this.mult = 1; this.slowT = 0; this.ladderKey = '';
    $('toasts').replaceChildren();
    $('banner').className = ''; $('callout').className = '';
    for (const id of ['hint', 'heronwarn', 'caption', 'sprint', 'chain', 'power']) show(id, false);
    this.root.classList.remove('sprinting');
    text('score', '0');
    $('trackdots').replaceChildren();
  }
  toast(msg, kind = '') {
    const box = $('toasts');
    const t = h('div', { class: `toast ${kind}` }, msg);
    box.append(t);
    while (box.children.length > 3) box.firstChild.remove();
    setTimeout(() => t.remove(), 3000);
  }
  banner(small, strong, sub = '', color = '#fff', quick = false) {
    const b = $('banner');
    b.children[0].textContent = small; b.children[1].textContent = strong; b.children[2].textContent = sub;
    b.style.setProperty('--bc', color);
    b.classList.toggle('quick', quick);
    retrigger(b, 'show');
  }
  callout(msg, color = '#ffc928') {
    const c = $('callout');
    c.textContent = msg; c.style.setProperty('--cc', color);
    retrigger(c, 'show');
  }
  hint(html) {
    if (html === this.hintHtml) return;
    this.hintHtml = html;
    show('hint', !!html);
    if (html) $('hint').innerHTML = html;
  }
  caption(msg) {
    text('caption', msg); show('caption', true);
    clearTimeout(this.capT);
    this.capT = setTimeout(() => show('caption', false), 2200);
  }

  update(rally, dt) {
    const f = rally.player;
    // Hearts
    if (f.hearts !== this.hearts) {
      [...$('hearts').children].forEach((s, i) => {
        const lost = i >= f.hearts;
        s.classList.remove('hit', 'gain');
        if (this.hearts >= 0) {
          if (lost && i < this.hearts) retrigger(s, 'hit');
          if (!lost && i >= this.hearts) retrigger(s, 'gain');
        }
        s.classList.toggle('lost', lost);
      });
      $('hearts').setAttribute('aria-label', `${f.hearts} heart${f.hearts === 1 ? '' : 's'}`);
      $('hearts').dataset.n = f.hearts;
      this.hearts = f.hearts;
    }
    // The real total is immediate; only the display rolls.
    if (this.shown !== f.score) {
      const diff = f.score - this.shown;
      if (diff >= 100) retrigger($('score'), 'bump');
      this.shown = diff < 0 || diff < 4 ? f.score : this.shown + Math.max(diff * (1 - Math.exp(-14 * dt)), Math.min(diff, 60 * dt + 1));
      if (Math.abs(f.score - this.shown) < 1) this.shown = f.score;
      text('score', fmt(this.shown));
    }
    $('score').dataset.v = f.score;
    if (this.best > 0) {
      const ahead = f.score > this.best;
      text('bestline', ahead ? 'New best!' : `Best ${fmt(this.best)}`);
      $('bestline').classList.toggle('ahead', ahead);
    } else text('bestline', '');

    const m = f.mult;
    show('chain', f.chain > 0);
    if (f.chain > 0) {
      text('mult', `×${m}`);
      text('chainn', `${f.chain} stunt${f.chain === 1 ? '' : 's'}`);
      $('chain').dataset.m = m;
      $('chainbar').style.transform = `scaleX(${Math.max(0, f.chainT / T.chainWindowSec).toFixed(3)})`;
      if (m > this.mult) retrigger($('mult'), 'bump');
    }
    this.mult = m;
    const pw = f.frenzy > 0 ? 'frenzy' : f.bubble ? 'bubble' : '';
    show('power', !!pw);
    if (pw) {
      text('powername', pw === 'frenzy' ? 'FRENZY!' : 'Bubble shield');
      $('power').classList.toggle('bubblep', pw === 'bubble');
      $('powerbar').style.transform = `scaleX(${pw === 'frenzy' ? (f.frenzy / T.frenzySec).toFixed(3) : 1})`;
    }

    // Leap pips
    const inf = f.frenzy > 0;
    this.pips.forEach((p, i) => { const v = inf ? '1' : (Math.floor(Math.min(1, Math.max(0, f.spring - i)) * 12) / 12).toString(); if (p.v !== v) { p.v = v; p.style.setProperty('--f', v); } });
    $('pips').classList.toggle('inf', inf);
    const n = Math.floor(f.spring);
    text('leapcount', inf ? '∞' : n);
    $('btn-leap').classList.toggle('empty', !inf && n < 1);
    const ch = f.state === 'charge' ? Math.min(1, 0.15 + f.charge / T.leapCharge2Sec) : 0;
    if (ch !== this.ch) { this.ch = ch; $('btn-leap').style.setProperty('--ch', ch.toFixed(2)); }

    const gap = f.useHeron ? f.y - f.heron : 99;
    const danger = f.alive && gap < T.heronWarnTiles ? 1 - Math.max(0, gap) / T.heronWarnTiles : 0;
    show('heronwarn', danger > 0.25 && f.heronDelay <= 0.5);
    const dv = (Math.round(danger * 10) / 10) * 0.9;
    if (dv !== this.dv) { this.dv = dv; $('vignette').style.setProperty('--danger', dv); }
    const fz = inf ? 1 : 0;
    if (fz !== this.fz) { this.fz = fz; $('vignette').style.setProperty('--frenzy', fz * (this.flash ?? 1)); }

    text('rows', f.progress);
    this.slowT -= dt;
    if (this.slowT > 0) return;
    this.slowT = 0.15;
    const stage = stageOf(f.maxRow + 1);
    text('biome', BIOMES[rally.course.row(Math.max(0, f.row)).biome].name);
    const list = rally.standings();
    const place = list.findIndex(s => s.me) + 1;
    show('place', list.length > 1);
    text('placen', ordinal(place)); text('placeof', `of ${list.length}`);
    $('place').classList.toggle('first', place === 1);
    if (this.place && place < this.place) retrigger($('place'), 'bump');
    this.place = place;
    const frac = r => Math.max(0, Math.min(1, (r - stage * STAGE) / (STAGE - 1)));
    $('trackfill').style.transform = `scaleX(${frac(f.maxRow).toFixed(3)})`;
    const dots = $('trackdots');
    while (dots.children.length < list.length) dots.append(h('i'));
    while (dots.children.length > list.length) dots.lastChild.remove();
    list.forEach((s, i) => {
      const d = dots.children[i];
      d.style.left = `${(frac(s.row) * 100).toFixed(1)}%`;
      d.style.setProperty('--c', s.live ? colorOf(s.f) : colorOf(s));
      d.classList.toggle('me', !!s.me);
    });
    const top = list.slice(0, 6);
    if (place > 6) top[5] = list[place - 1];
    const key = top.map(s => `${s.id}:${s.row}:${s.f.wins ?? 0}`).join() + place;
    if (key !== this.ladderKey) {
      this.ladderKey = key;
      $('ladder').replaceChildren(...(list.length > 1 ? top.map(s => {
        const li = h('li', { class: s.me ? 'me' : '' }, h('em', {}, list.indexOf(s) + 1), h('i', { style: `--c:${colorOf(s.live ? s.f : s)}` }), h('span', {}, s.name));
        if (s.f.wins) { li.insertAdjacentHTML('beforeend', '<svg><use href="#i-crown"/></svg>'); li.append(String(s.f.wins)); }
        li.append(h('b', {}, s.row));
        return li;
      }) : []));
    }
  }
  clearFx() { $('vignette').style.setProperty('--danger', 0); $('vignette').style.setProperty('--frenzy', 0); this.dv = this.fz = 0; }
}
