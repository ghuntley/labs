// Health, clock, hints and rivals over the picture.
import { T, RULES } from './tuning.js';
import { clock, hint, BANNERS, standings } from './wire.js';

const $ = (id) => document.getElementById(id);

export function rivalRow(r, li = document.createElement('li')) {
  const s = r.state;
  if (!li.firstChild) {
    li.innerHTML = '<span class="who"></span><span class="when"></span><span class="hp"><b></b></span><span class="meta"><span></span><span></span></span>';
  }
  const [who, when, hp, meta] = li.children;
  const set = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  li.className = `rival${s.p === 2 ? ' fury' : ''}${s.s === 1 ? ' won' : s.s === 2 ? ' lost' : ''}${r.me ? ' me' : ''}`;
  li.dataset.seat = r.seat;
  set(who, r.name);
  set(when, clock(s.t, s.s === 1));
  hp.firstChild.style.transform = `scaleX(${s.h / RULES.health})`;
  set(meta.children[0], s.s === 1 ? 'Warden felled' : s.s === 2 ? 'Fallen' : `${s.p === 2 ? 'Phase II' : 'Phase I'} · ${Math.ceil(s.h / RULES.health * 100)}%${s.a ? ' · practice' : ''}`);
  set(meta.children[1], '◆'.repeat(s.k) + '◇'.repeat(RULES.pips - s.k));
  return li;
}

export class Hud {
  constructor() {
    for (const id of ['hud', 'pips', 'charge', 'boss', 'boss-label', 'boss-phase', 'bar', 'lag', 'fill', 'clock', 'rivals', 'rivals-title', 'rival-list', 'banner', 'hint', 'caption', 'toasts', 'btn-strike', 'btn-roll']) this[id.replace(/-(\w)/g, (_, c) => c.toUpperCase())] = $(id);
    this.was = {};
    this.rows = new Map();
    this.keys = { roll: 'Space', strike: 'Click' };
  }
  show(on) { this.hud.hidden = !on; if (on) { this.was = {}; this.hud.classList.remove('gone'); } }
  changed(k, v) { if (this.was[k] === v) return false; this.was[k] = v; return true; }

  update(n) {
    if (this.hud.hidden) return;
    const prev = this.was.pips;
    if (this.changed('pips', n.pips)) {
      [...this.pips.children].forEach((p, i) => {
        p.classList.toggle('off', i >= n.pips);
        p.classList.toggle('lost', prev !== undefined && i >= n.pips && i < prev);
      });
      this.pips.classList.toggle('low', n.pips === 1);
      this.pips.setAttribute('aria-label', `${n.pips} of ${RULES.pips} health`);
      this.hud.dataset.pips = n.pips;
    }
    const hp = n.health / n.health_max;
    if (this.was.hp !== undefined && hp < this.was.hp) { this.boss.classList.remove('struck'); void this.boss.offsetWidth; this.boss.classList.add('struck'); }
    if (this.changed('hp', hp)) {
      this.fill.style.transform = `scaleX(${hp})`;
      this.bar.setAttribute('aria-valuenow', Math.ceil(hp * 100));
      this.hud.dataset.health = n.health;
    }
    const lag = Math.max(hp, Math.round(n.lag * 500) / 500);
    if (this.changed('lag', lag)) this.lag.style.transform = `scaleX(${lag})`;
    const open = n.open && n.state === 'playing';
    if (this.changed('open', open)) {
      this.boss.classList.toggle('open', open);
      this.bossLabel.textContent = open ? 'Open · Strike now' : 'Orrum, the Basalt Warden';
      this.btnStrike.classList.toggle('ready', open);
    }
    if (this.changed('danger', n.mood === 'windup' && n.glong - n.gt <= RULES.dangerSec)) this.btnRoll.classList.toggle('ready', this.was.danger);
    if (this.changed('phase', n.phase)) {
      this.boss.classList.toggle('fury', n.phase === 2);
      this.bossPhase.textContent = n.phase === 2 ? 'II' : 'I';
      this.hud.dataset.phase = n.phase;
    }
    const t = clock(n.ms);
    if (this.changed('t', t)) this.clock.textContent = t;
    const ch = Math.round(n.charge * 50) / 50;
    if (this.changed('ch', ch)) { this.charge.classList.toggle('on', ch > 0); this.charge.firstChild.style.transform = `scaleX(${ch})`; }

    const b = n.banner && n.banner_t > 0 && n.banner_t < (n.banner === 3 ? 1.7 : 2.3) ? n.banner : 0;
    if (this.changed('banner', b)) {
      if (b) { this.banner.children[0].textContent = BANNERS[b][0]; this.banner.children[1].textContent = BANNERS[b][1]; this.banner.classList.toggle('fury', b === 2); }
      this.banner.classList.toggle('on', !!b);
    }
    const h = n.state === 'playing' ? n.hint : 0;
    if (this.changed('hint', h)) {
      const x = hint(h, this.keys);
      if (x) { this.hint.children[0].textContent = x[0] ?? ''; this.hint.children[1].textContent = x[1]; this.hint.classList.toggle('cool', h === 2 || h === 4); }
      this.hint.classList.toggle('on', !!x);
    }
    if (this.changed('over', n.state !== 'playing' && n.state !== 'won' ? n.panel : n.state === 'won' && n.gt > 2.6 && n.mood === 'dead')) this.hud.classList.toggle('gone', this.was.over);
  }

  say(text) {
    this.caption.textContent = text;
    this.caption.classList.add('on');
    clearTimeout(this.capT);
    this.capT = setTimeout(() => this.caption.classList.remove('on'), T.captionMs);
  }
  toast(text, kind = '') {
    const el = document.createElement('div');
    el.className = `toast ${kind}`; el.textContent = text;
    this.toasts.append(el);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => el.classList.add('out'), T.toastMs);
    setTimeout(() => el.remove(), T.toastMs + 450);
  }
  showRivals(status, list) {
    this.rivals.hidden = status === 'off';
    this.rivals.dataset.status = status;
    this.rivals.classList.toggle('live', status === 'live');
    const title = status === 'live' ? (list.length ? `${list.length} live ${list.length === 1 ? 'rival' : 'rivals'}` : 'Live · no rivals yet')
      : status === 'joining' ? 'Looking for rivals…' : 'Offline · fighting alone';
    if (this.rivalsTitle.textContent !== title) this.rivalsTitle.textContent = title;
    const shown = standings(list).slice(0, T.rivalsShown);
    for (const [id, li] of this.rows) if (!shown.some((r) => r.seat === id)) { li.remove(); this.rows.delete(id); }
    shown.forEach((r, i) => {
      const li = rivalRow(r, this.rows.get(r.seat));
      this.rows.set(r.seat, li);
      if (this.rivalList.children[i] !== li) this.rivalList.insertBefore(li, this.rivalList.children[i] ?? null);
    });
  }
}
