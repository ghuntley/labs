// Dialogs: chapters, rumble roster, settings, help and recap.
import { CHAPTERS, ACTS } from '../core/chapters.js';
import { loadChapter } from '../core/registry.js';
import { KEYS, ACTION_NAMES } from '../core/input.js';
import { who } from '../core/ids.js';
import { RUMBLE_HEROES } from '../core/rumble.js';
import { GROUPS, DIFFICULTY, defaults } from './settings.js';
import { keyName } from './controls.js';
import { STAMPS } from './stamps.js';

export const $ = id => document.getElementById(id);
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e[k] = v; else if (k.startsWith('data-') || k.startsWith('aria-') || k === 'role') e.setAttribute(k, v); else e[k] = v; }
  e.append(...kids.filter(k => k != null && k !== false)); return e;
}
export const stars = n => '★'.repeat(n) + '☆'.repeat(3 - n);
export const fmt = n => Math.round(n).toLocaleString('en');
export const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const NAMES = { up: 'Move forward', down: 'Move back', left: 'Move left', right: 'Move right', ...ACTION_NAMES, act: 'Attack / action', use: 'Use / next line', sprint: 'Run', swap: 'Switch hero', skip: 'Skip cutscene (hold)', cheer: 'Cheer friends', emote: 'Wave' };
const PADN = { up: 'Left stick', jump: 'A', dodge: 'B', act: 'X', use: 'Y', special: 'RB', sprint: 'RT', sneak: 'LT', swap: 'LB', skip: 'Hold Y', cheer: 'D-pad ↑', emote: 'D-pad ↓' };
const TOUCH = [['Move', 'Left thumb'], ['Look', 'Drag on the right'], ['Actions', 'Buttons on the right'], ['Next line', 'Tap the screen'], ['Skip cutscene', 'Skip button']];

export class Menus {
  constructor(app) {
    this.app = app; this.tab = null; this.stab = 'Game';
    for (const d of document.querySelectorAll('dialog')) {
      d.querySelector('[data-close]').onclick = () => this.close(d);
      d.addEventListener('click', e => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) this.close(d); } });
      d.addEventListener('close', () => { app.controls.capture = null; });
    }
  }
  sfx(n) { this.app.audio.sound(n, { vol: 0.6 }); }
  open(id) { const d = $('dlg-' + id); this[id](); if (!d.open) d.showModal(); return d; }
  close(d) { this.sfx('ui_back'); d.close(); }
  closeAll() { for (const d of document.querySelectorAll('#game dialog[open]')) d.close(); }
  tabs(host, names, cur, pick) {
    host.replaceChildren(...names.map(([id, label]) => el('button', { role: 'tab', 'aria-selected': String(id === cur), 'data-tab': id, onclick: () => { this.sfx('page_turn'); pick(id); host.querySelector(`[data-tab="${id}"]`)?.focus({ preventScroll: true }); } }, label)));
  }

  chapters() {
    const S = this.app.save; this.tab ||= CHAPTERS[S.ch].act;
    this.tabs($('tabs'), ACTS.map((a, i) => [a.id, `${['I', 'II', 'III'][i]}. ${a.title}`]), this.tab, id => { this.tab = id; this.chapters(); $('chlist').parentNode.scrollTop = 0; });
    $('chlist').replaceChildren(...CHAPTERS.map((c, i) => [c, i]).filter(([c]) => c.act === this.tab).map(([c, i]) => {
      const here = S.started && S.ch === i, scenes = el('div', { class: 'scenes', hidden: true });
      const more = el('button', { class: 'more', 'aria-expanded': 'false', 'aria-label': `Scenes in ${c.title}`, onclick: async () => {
        this.sfx('ui_move'); const open = scenes.hidden; scenes.hidden = !open; more.setAttribute('aria-expanded', String(open));
        if (!open || scenes.childElementCount) return;
        scenes.textContent = 'Turning pages…';
        try {
          const ch = await loadChapter(c.id);
          scenes.replaceChildren(...ch.scenes.map((s, k) => el('button', { 'data-scene': k, class: here && S.scene === k ? 'here' : '', onclick: () => this.app.begin(i, k) }, el('i', {}, String(k + 1)), s.title || s.id)));
        } catch { scenes.textContent = 'Could not load the scenes.'; }
      } }, 'Scenes');
      return el('li', { class: (S.stars[i] ? 'done ' : '') + (here ? 'here' : '') },
        el('button', { class: 'ch', 'data-ch': c.id, onclick: () => this.app.begin(i, 0) },
          el('span', { class: 'num' }, String(i + 1)),
          el('span', { class: 'what' }, el('b', {}, c.title), el('small', {}, c.blurb), el('em', {}, `Playing as ${who(c.hero).def.name}${S.best[i] ? ` · Best ${fmt(S.best[i])}` : ''}${here ? ' · You are here' : ''}`)),
          el('span', { class: 'st', 'aria-label': `${S.stars[i]} of 3 stars` }, stars(S.stars[i]))),
        more, scenes);
    }));
  }
  rumble() {
    const S = this.app.save, P = this.app.settings;
    $('heroes').replaceChildren(...RUMBLE_HEROES.map((h, i) => el('button', { class: 'hero' + (i === P.hero ? ' last' : ''), 'data-hero': i, onclick: () => this.app.rumble(i) },
      el('i', { style: `background:${who(h.ref).def.color}` }), el('b', {}, h.name), el('small', {}, h.about))));
    $('rumblenote').textContent = [S.rumble ? `Your best: ${fmt(S.rumble)} points, ${S.wave} of 8 waves cleared.` : 'Pick a hero to begin.', P.online ? '' : 'Online play is off, so you fight alone.'].join(' ');
  }
  settings() {
    const P = this.app.settings, box = $('opts');
    this.tabs($('stabs'), Object.keys(GROUPS).map(k => [k, k]), this.stab, id => { this.stab = id; this.settings(); box.scrollTop = 0; });
    const set = (k, v) => { P[k] = v; this.app.applySettings(k); };
    const rows = GROUPS[this.stab].map(([k, label, kind, a, b, step]) => {
      const id = 'o-' + k, name = el('label', { htmlFor: id }, label);
      if (kind === 'flag') { const btn = el('button', { id, class: 'flag', role: 'switch', 'aria-checked': String(P[k]), onclick: () => { set(k, !P[k]); btn.setAttribute('aria-checked', String(P[k])); btn.textContent = P[k] ? 'On' : 'Off'; this.sfx('ui_move'); } }, P[k] ? 'On' : 'Off'); return el('div', { class: 'opt' }, name, btn); }
      if (kind === 'pick') {
        const note = k === 'difficulty' ? el('small', {}, DIFFICULTY[P[k]][1]) : null;
        const seg = el('div', { id, class: 'seg', role: 'group', 'aria-label': label }, ...a.map(([v, t]) => el('button', { 'aria-pressed': String(P[k] === v), 'data-v': v, onclick: e => {
          set(k, v); this.sfx('ui_move'); for (const o of seg.children) o.setAttribute('aria-pressed', String(o === e.currentTarget)); if (note) note.textContent = DIFFICULTY[v][1]; } }, t)));
        return el('div', { class: 'opt wide' }, name, seg, note);
      }
      const show = v => (k === 'sens' ? v.toFixed(1) + '×' : Math.round(v * 100) + '%'), out = el('output', {}, show(P[k]));
      const inp = el('input', { id, type: 'range', min: a, max: b, step, value: P[k], oninput: () => { set(k, +inp.value); out.textContent = show(P[k]); }, onchange: () => this.sfx('coin') });
      return el('div', { class: 'opt' }, name, inp, out);
    });
    if (this.stab === 'Controls' && this.app.controls.device !== 'touch') {
      rows.push(el('h3', {}, 'Keys'));
      for (const k of Object.keys(KEYS)) {
        const label = () => (this.app.controls.keys[k] || []).map(keyName).join(' / ') || '—';
        const b = el('button', { class: 'bind', 'data-bind': k, onclick: () => {
          b.textContent = 'Press a key…';
          this.app.controls.capture = e => {
            e.preventDefault(); e.stopPropagation(); this.app.controls.capture = null;
            if (e.code !== 'Escape') {
              for (const o of Object.keys(KEYS)) { const cur = this.app.controls.keys[o]; if (o !== k && cur.includes(e.code)) P.keys[o] = cur.filter(c => c !== e.code); }
              P.keys[k] = [e.code, ...this.app.controls.keys[k].filter(c => c.startsWith('Mouse'))]; set('keys', P.keys);
            }
            const y = box.scrollTop; this.settings(); box.scrollTop = y; box.querySelector(`[data-bind="${k}"]`)?.focus({ preventScroll: true });
          };
        } }, label());
        rows.push(el('div', { class: 'opt' }, el('span', {}, NAMES[k]), b));
      }
      rows.push(el('button', { id: 'resetkeys', onclick: () => { set('keys', {}); this.settings(); } }, 'Restore default keys'));
    }
    if (this.stab === 'Game' && this.app.screen === 'title') rows.push(el('div', { class: 'opt' }, el('span', {}, 'Saved progress'), el('button', { id: 'erase', class: 'danger', onclick: () => { this.closeAll(); this.app.erase(); } }, 'Erase…')));
    if (this.stab === 'Picture') rows.push(el('button', { id: 'calm', onclick: () => { Object.assign(P, { shake: 0, flash: 0, motion: 0 }); set('shake', 0); this.settings(); } }, 'Turn off shake, flashes and motion'),
      el('button', { id: 'lively', onclick: () => { const d = defaults(); Object.assign(P, { shake: 1, flash: 1, motion: 1, dof: d.dof }); set('shake', 1); this.settings(); } }, 'Restore full effects'));
    box.replaceChildren(...rows);
  }
  help() {
    const C = this.app.controls, tr = (a, b, c) => el('tr', {}, el('th', {}, a), el('td', {}, b), c !== undefined ? el('td', {}, c) : null);
    if (C.device === 'touch') $('helptable').replaceChildren(...TOUCH.map(([a, b]) => tr(a, b)));
    else $('helptable').replaceChildren(el('tr', {}, el('th', {}, ''), el('th', {}, 'Keyboard'), el('th', {}, 'Gamepad')),
      tr('Move', C.name('move'), 'Left stick'), tr('Look', 'Mouse', 'Right stick'),
      ...Object.keys(KEYS).filter(k => !['up', 'down', 'left', 'right'].includes(k)).map(k => tr(NAMES[k], C.keys[k].map(keyName).join(' / '), PADN[k] || '')), tr('Pause', 'Esc', 'Start'));
    if (!this.credited) {
      this.credited = true;
      Promise.all(Object.keys(STAMPS).filter(f => f.endsWith('CREDITS.md')).map(f => fetch(`${f}?v=${STAMPS[f]}`).then(r => (r.ok ? r.text() : '')).catch(() => ''))).then(all => {
        $('credits').replaceChildren(...all.filter(t => t && !/^\s*</.test(t)).map(t => el('pre', {}, t.replace(/^#+\s*/gm, '').replace(/\[([^\]]+)\]\(([^)]+)\)/g, '$1 ($2)').trim())));
      });
    }
  }
  recap() {
    const r = this.app.run, c = CHAPTERS[r?.ch];
    $('recapbody').replaceChildren(...[c && el('p', { class: 'lede' }, c.blurb), ...(r?.log.length ? r.log.slice(-40).map(l => el('p', {}, el('b', {}, l.who + ': '), l.text)) : [el('p', { class: 'note' }, 'Nothing has been said in this chapter yet.')])].filter(Boolean));
    requestAnimationFrame(() => { $('recapbody').scrollTop = 1e6; });
  }
}
