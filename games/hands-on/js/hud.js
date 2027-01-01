// DOM side of the in-game display.
import { T } from './tuning.js';
import { keyName } from './input.js';

export const $ = id => document.getElementById(id);
export const NAMES = { pad: 'Controller', mug: 'Mug', ball: 'Ball', drawer: 'Drawer', lamp: 'Lamp', wave: 'Wave', cheer: 'Thumbs up' };
const k = s => `<kbd>${s}</kbd>`;
export function aimKeys(keys) {
  const c = ['aimLeft', 'aimUp', 'aimDown', 'aimRight'].map(n => keys[n]);
  return c.join() === 'ArrowLeft,ArrowUp,ArrowDown,ArrowRight' ? k('Arrows') : c.map(x => k(keyName(x))).join('');
}

export function verb(obj, a) {
  switch (obj) {
    case 'pad': return 'Pick up controller';
    case 'mug': return 'Pick up mug';
    case 'ball': return 'Pick up ball';
    case 'drawer': return a.drawerOpen ? 'Close drawer' : 'Open drawer';
    case 'lamp': return a.lampOn ? 'Switch lamp off' : 'Switch lamp on';
    case 'wave': return 'Wave';
    case 'cheer': return 'Give a thumbs up';
  }
  return '';
}

/** Control hint for the current situation. Returns trusted HTML. */
export function hintFor(goal, a, dev, keys) {
  const K = n => k(keyName(keys[n]));
  const touch = dev === 'touch', gp = dev === 'gamepad';
  const act = touch ? 'Tap' : gp ? `Press ${k('✕')}` : `Press ${K('act')} or click`;
  const obj = goal ? goal.obj : a.holding;
  if (!obj) return touch ? 'Tap anything on the table.' : gp ? `Choose with ${k('L1')} ${k('R1')} and press ${k('✕')}.` : 'Click anything on the table, or use the number keys.';
  if (a.current !== obj) {
    const v = verb(obj, a).toLowerCase();
    if (obj === 'wave' || obj === 'cheer') return touch ? `Tap <b>${obj === 'wave' ? 'Wave' : 'Nice'}</b> below.` : gp ? `Press ${k(obj === 'wave' ? 'D-pad ↑' : 'D-pad ↓')}.` : `Press ${K(obj)} to ${v}.`;
    return touch ? `Tap the ${NAMES[obj].toLowerCase()} to ${v}.` : gp ? `Choose the ${NAMES[obj].toLowerCase()} with ${k('L1')} ${k('R1')}, then ${k('✕')}.` : `Click it or press ${K(obj)} to ${v}.`;
  }
  const kind = goal?.kind;
  if (kind === 'pick') return '';
  if (obj === 'pad') {
    const fly = touch ? 'Left stick flies, arrows climb and descend.' : gp ? `Left stick flies. ${k('R2')} climbs, ${k('L2')} descends.` : `${K('fwd')}${K('left')}${K('back')}${K('right')} fly, ${K('up')} climbs, ${K('sink')} descends.`;
    const beam = touch ? 'Push the right stick toward a spark.' : gp ? 'Push the right stick toward a spark.' : `Aim the beam at sparks with ${aimKeys(keys)}.`;
    const flip = touch ? 'Tap the flip button.' : gp ? `Press ${k('✕')} to flip.` : `Press ${K('act')} to flip.`;
    if (kind === 'ring') return fly;
    if (kind === 'spark') return `Fly near a spark. ${beam}`;
    if (kind === 'flip') return flip;
    return `${fly} ${beam}`;
  }
  if (obj === 'mug') return a.coffee > 0 ? `${act} to sip.` : 'Empty. Put the mug down for a refill.';
  if (obj === 'ball') return a.assist ? `${act} to toss.` : `${act} to toss, then again as the ring closes.`;
  return '';
}

export class Hud {
  constructor() {
    this.el = $('hud'); this.cache = {}; this.shown = 0; this.pops = []; this.tags = new Map();
    this.dock = [...document.querySelectorAll('#dock [data-obj]')];
    this.capT = 0; this.bannerT = 0; this.clock = 0;
  }
  text(id, v) { v = String(v); if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; } }
  html(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).innerHTML = v; } }
  data(key, v) { v = String(v); if (this.el.dataset[key] !== v) this.el.dataset[key] = v; }
  attr(id, name, v) { const c = id + name; if (this.cache[c] !== v) { this.cache[c] = v; $(id).setAttribute(name, v); } }
  retrigger(el, cls) { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); }

  keys(keys) { for (const el of document.querySelectorAll('kbd[data-key]')) el.textContent = keyName(keys[el.dataset.key]); }

  goal(session) {
    const g = session.goal;
    if (session.free) { this.text('goal-step', 'Free play'); this.text('goal-title', 'Make yourself at home'); this.text('goal-count', ''); this.attr('goal-icon', 'href', '#i-wave'); return; }
    const sig = session.index + '/' + session.goals.length;
    if (this.cache.pips !== sig) {
      this.cache.pips = sig;
      $('pips').innerHTML = session.goals.map((_, i) => `<li class="${i < session.index ? 'done' : i === session.index ? 'now' : ''}"></li>`).join('');
    }
    this.text('goal-step', g ? `Goal ${session.index + 1} of ${session.goals.length}` : 'All done');
    this.text('goal-title', g ? g.title : 'Lovely evening');
    this.text('goal-count', g && g.need > 1 ? `${g.have}/${g.need}` : '');
    this.attr('goal-icon', 'href', '#i-' + (g ? g.obj : 'check'));
  }

  score(target, dt) {
    if (target < this.shown) this.shown = target;
    if (this.shown < target) this.shown = Math.min(target, this.shown + Math.max(60, (target - this.shown) * 2.5 / T.scoreRollSec) * dt);
    this.text('score', Math.round(this.shown));
  }

  actions(a) {
    const mode = a.holding && a.phase !== 'lower' ? a.holding : 'none';
    const box = $('actions');
    if (box.dataset.mode !== mode) { box.dataset.mode = mode; $('flight').hidden = mode !== 'pad'; }
    if (mode === 'mug') this.text('act-label', a.coffee > 0 ? 'Sip' : 'Empty');
    if (mode === 'ball') this.text('act-label', a.ballState === 'air' ? 'Catch' : 'Toss');
    for (const b of this.dock) b.classList.toggle('on', b.dataset.obj === a.current);
  }
  want(obj) { if (this.cache.want === obj) return; this.cache.want = obj; for (const b of this.dock) b.classList.toggle('want', b.dataset.obj === obj); }

  legend(a, dev, keys) {
    let h = '';
    if (a.holding === 'pad' && a.ready) {
      const K = n => k(keyName(keys[n]));
      const rows = dev === 'gamepad'
        ? [[k('L'), 'Fly'], [k('R2') + k('L2'), 'Climb / descend'], [k('R'), 'Beam'], [k('✕') + k('△') + k('□'), 'Tricks'], [k('○'), 'Magnet pulse'], [k('Share'), 'Put down']]
        : [[K('fwd') + K('left') + K('back') + K('right'), 'Fly'], [K('up') + K('sink'), 'Climb / descend'], [aimKeys(keys), 'Beam'], [K('act') + K('spin') + K('roll'), 'Tricks'], [K('pulse'), 'Magnet pulse']];
      h = rows.map(([a1, b]) => `<div>${a1}<span>${b}</span></div>`).join('');
    }
    this.html('keys', h);
  }

  place(el, x, y, extra = '') { el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) ${extra}`; }

  pop(x, y, text, cls = '') {
    const el = document.createElement('div'); el.className = 'pop ' + cls; el.textContent = text;
    $('pops').append(el);
    // keep simultaneous pops apart
    const near = this.pops.filter(p => p.t < 0.5 && Math.abs(p.x - x) < 120 && Math.abs(p.y - y) < 60).length;
    this.pops.push({ el, x: Math.max(70, Math.min(innerWidth - 70, x)), y: Math.max(120, y) - near * 26, t: 0 });
    if (this.pops.length > 8) this.pops.shift().el.remove();
  }
  toast(text, warm = false) {
    const box = $('toasts');
    if ([...box.children].some(c => c.textContent === text)) return;
    const el = document.createElement('div'); el.className = 'toast' + (warm ? ' warm' : ''); el.textContent = text;
    box.append(el);
    while (box.children.length > 3) box.firstChild.remove();
    (this.toasts ??= []).push({ el, t: 0 });
  }
  banner(small, big) {
    const b = $('banner'); b.children[0].textContent = small; b.children[1].textContent = big;
    this.retrigger(b, 'on'); this.bannerT = 2.2;
  }
  caption(text) { $('caption').textContent = text; this.capT = 1.8; }

  tag(seat, color) {
    let t = this.tags.get(seat.i);
    if (seat.kind === 'empty') { if (t) { t.el.remove(); this.tags.delete(seat.i); } return; }
    if (!t) { const el = document.createElement('div'); el.className = 'tag'; el.innerHTML = '<span></span><small></small><b></b>'; $('tags').append(el); t = { el, say: 0 }; this.tags.set(seat.i, t); }
    t.el.style.setProperty('--c', color);
    t.el.children[0].textContent = seat.name;
    t.el.children[1].textContent = seat.kind === 'bot' ? 'bot' : '';
    t.el.children[2].textContent = ''; t.el.classList.remove('say'); t.say = 0;
  }
  say(seat, text) { const t = this.tags.get(seat.i); if (!t) return; t.el.children[2].textContent = text; t.el.classList.add('say'); t.say = 2.5; }

  update(dt) {
    for (const p of this.pops) {
      p.t += dt; const u = p.t / 1.2;
      const s = p.t < 0.12 ? 0.7 + (p.t / 0.12) * 0.4 : Math.max(1, 1.1 - (p.t - 0.12));
      this.place(p.el, p.x, p.y - 40 * (1 - (1 - Math.min(1, u)) ** 2), `translate(-50%, -50%) scale(${s.toFixed(3)})`);
      p.el.style.opacity = u > 0.7 ? Math.max(0, (1 - u) / 0.3) : 1;
      if (u >= 1) p.el.remove();
    }
    this.pops = this.pops.filter(p => p.t < 1.2);
    if (this.toasts) {
      for (const t of this.toasts) { t.t += dt; if (t.t > 3) t.el.classList.add('out'); if (t.t > 3.5) t.el.remove(); }
      this.toasts = this.toasts.filter(t => t.t <= 3.5);
    }
    for (const t of this.tags.values()) if (t.say > 0 && (t.say -= dt) <= 0) { t.el.children[2].textContent = ''; t.el.classList.remove('say'); }
    if (this.capT > 0 && (this.capT -= dt) <= 0) $('caption').textContent = '';
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').classList.remove('on');
  }
  clear() {
    for (const p of this.pops) p.el.remove(); this.pops = [];
    $('toasts').textContent = ''; this.toasts = [];
    $('banner').classList.remove('on'); $('caption').textContent = '';
    this.shown = 0;
  }
}
