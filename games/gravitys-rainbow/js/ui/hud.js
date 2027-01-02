// Everything drawn over the picture. Text stays at the edges of the screen.
import { T } from '../core/tuning.js';
import { nameOf } from '../core/campaign.js';
import { clamp, wrap } from '../core/util.js';
import { keyName, schemeOf } from '../app/input.js';
import { CAPTION } from '../app/sound.js';
import { peerColor } from '../core/link.js';

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export const chapterName = c => `Chapter ${c.n}`;
export const hex = c => '#' + c.toString(16).padStart(6, '0');
const TINTS = ['#e8b46a', '#9cc8b8', '#e89a8a', '#a8b8e8', '#c8d08a', '#d8a8d0', '#e8d08a'];
export const tintOf = w => TINTS[[...w].reduce((h, c) => h * 31 + c.charCodeAt(0) >>> 0, 7) % TINTS.length];
const VIA = { phone: 'by telephone', radio: 'over the radio' };
export const whoOf = l => (l.w === 'N' ? '' : nameOf(l.w) + (VIA[l.fx] ? ` · ${VIA[l.fx]}` : ''));
const PAD = { act: 'A', alt: 'LT', dash: 'B', give: 'Y', skip: 'Y', run: 'LB' };
export const keyFor = (a, dev, keys) => (dev === 'pad' ? PAD[a] || '' : dev === 'touch' ? '' : keyName(keys[a]?.[0]));
export const KIND = { go: 'Explore', find: 'Search', link: 'Deduction', song: 'Song', sneak: 'Stealth', grid: 'Plotting', seance: 'Séance', lure: 'Octopus', ride: 'Chase', fling: 'Pie fight', circuit: 'Circuit', dodge: 'Evasion' };
export const PLACE = { roof: 'Chelsea rooftop', london: 'South London', visitation: 'The White Visitation', riviera: 'Côte d’Azur', zurich: 'Zürich', tunnels: 'Mittelwerk', ride: 'Under the mountain', sky: 'Over the Harz', berlin: 'Berlin', grid: 'The grid', heath: 'Lüneburg Heath', theatre: 'The Orpheus' };

export function hintFor(g, dev, keys, prefs = {}) {
  const t = g.task; if (!t) return '';
  const touch = dev === 'touch', pad = dev === 'pad', k = a => keyFor(a, dev, keys);
  const hold = (a, name) => (touch ? `Hold ${name}` : `${prefs.toggleHold ? 'Press' : 'Hold'} ${k(a)}`);
  const press = (a, name) => (touch ? `Tap ${name}` : `Press ${k(a)}`);
  const tap = touch ? 'Tap' : pad ? `Choose with the stick and press A on` : 'Click';
  switch (t.kind) {
    case 'go': return touch ? 'Left thumb to walk, drag on the right to look.' : pad ? 'Left stick to walk, right stick to look.' : `${k('up')}${k('left')}${k('down')}${k('right')} to walk. Click to capture the mouse, or drag to look.`;
    case 'find':
      if (t.d.look) return touch ? 'Drag to look around, or tap the marker.' : 'Turn toward the marker and keep looking.';
      if (t.d.sense) return `${hold('alt', 'Suspect')} to see what others miss.${t.targets.some(o => o.it.watch) ? ' Get within sight of each one.' : ''}`;
      return touch ? 'Walk up to each glint and tap it.' : `Walk up to each glint and ${pad ? 'press A' : `press ${k('act')} or click`}.`;
    case 'link': return `${tap} one clue, then ${t.d.free ? 'the other end of its thread to cut it' : 'the clue it connects to'}.`;
    case 'song': return touch ? 'Tap the matching third of the screen as each beat lands.' : pad ? 'Strike X, A or B as each beat lands.' : 'Strike A, S or D (or the arrow keys) as each beat lands.';
    case 'sneak': return `Keep out of sight. ${hold('alt', 'Suspect')} to spot watchers. ${press('act', 'Toss coin')} to distract the nearest.`;
    case 'grid': return `${touch ? 'Tap' : pad ? 'Press A on' : `Click or press ${k('act')} on`} each strike before its ring runs out.`;
    case 'seance': return touch ? 'Drag up and down to keep the needle inside the voice.' : `${pad ? 'Hold A' : `Hold ${k('act')}`} to raise the needle, release to lower it${pad ? '' : ', or drag with the mouse'}.`;
    case 'lure': return `${touch ? 'Tap Dangle crab' : hold('act')} to lead Grigori to each ring. ${press('dash', 'Dodge')} when he rears.`;
    case 'ride': return touch ? 'Swipe or use the arrows to change track. Swipe down to duck.' : `${pad ? 'Steer' : `${k('left')} and ${k('right')} steer`}, ${pad ? 'A' : k('dash')} ducks under beams.`;
    case 'fling': return `${touch ? 'Tap near the aeroplane to throw' : pad ? 'Aim and press A to throw' : `Aim ahead of the aeroplane and click or press ${k('act')}`}. ${press('dash', 'Duck')} when it dives.`;
    case 'circuit': return `${touch ? 'Tap' : pad ? 'Steer toward' : `Click or steer with ${k('up')}${k('left')}${k('down')}${k('right')} toward`} a socket to hop there. ${t.insp ? 'Keep ahead of the inspector.' : 'Light every waiting socket.'}`;
    case 'dodge': return `${t.search ? 'Run for the cellar and keep out of the searchlights.' : 'Leave each marked patch before the masonry lands.'} ${press('dash', 'Dash')} to get clear.`;
    case 'coop': return `${hold('alt', 'Suspect')} to uncover relays. ${hold('act', 'Wire')} beside one. Stay off marked ground.`;
  }
  return g.hintText || '';
}

export class Hud {
  constructor(view, prefs) {
    this.view = view; this.prefs = prefs; this.c = $('marks'); this.x = this.c.getContext('2d'); this.cache = {};
    this.lanes = [...document.querySelectorAll('#lanes button')]; this.flash = [0, 0, 0];
  }
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; } }
  bar(id, v) { v = Math.round(clamp(v || 0, 0, 1) * 400) / 400; if (this.cache[id] !== v) { this.cache[id] = v; $(id).style.setProperty('--v', v); } }
  vis(id, on) { on = !on; if (this.cache['h' + id] !== on) { this.cache['h' + id] = on; $(id).hidden = on; } }
  cls(id, c, on) { on = !!on; const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); } }
  data(k, v) { v = String(v); if (this.cache['d' + k] !== v) { this.cache['d' + k] = v; $('hud').dataset[k] = v; } }
  resize(w, h) {
    this.w = w; this.h = h; const s = this.s = Math.min(devicePixelRatio || 1, 2); this.c.width = w * s; this.c.height = h * s;
    this.upright = h > w; this.short = !this.upright && h <= 520; document.body.classList.toggle('small', this.upright && h <= 700);
    if (this.upright) { $('tl').after($('top')); $('dock').prepend($('feed'), $('hint'), $('caption'), $('word')); if (h <= 700) $('top').after($('hint')); }
    else { $('tr').after($('top')); $('top').prepend($('word')); $('banner').after($('hint'), $('caption')); $('clues').before($('feed')); }
    document.body.classList.toggle('upright', this.upright); document.body.classList.toggle('short', this.short);
  }
  clear() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.c.width, this.c.height); $('veil').style.opacity = 0; }

  reset(g, s) {
    this.cache = {}; this.g = g; this.shown = g.points; this.bannerT = this.hintT = this.capT = this.wordT = this.noteT = 0; this.task = undefined; this.said = null; this.asked = null;
    const h = $('hud'); for (const k in h.dataset) delete h.dataset[k]; h.className = '';
    $('feed').textContent = ''; $('choices').textContent = ''; $('clues').textContent = ''; $('nerve').textContent = '';
    for (const id of ['word', 'bark', 'banner', 'note']) $(id).className = '';
    this.text('chapter', s ? `${chapterName(s.ch)} · ${s.si + 1}/${s.ch.scenes.length}` : 'Co-op'); this.text('scenename', s ? s.title : 'The We-System');
    for (const id of ['goal', 'goalcount', 'timer', 'hint', 'caption', 'word']) this.text(id, '');
    for (const id of ['result', 'talk', 'meterbox', 'p-act', 'p-alt', 'p-dash', 'party', 'lanes', 'needle', 'clues', 'hist']) this.vis(id, false);
    this.vis('journalbtn', !g.coop); this.cls('hud', 'coop', g.coop);
  }
  banner(kicker, title, sub, t = 3) { this.text('bkicker', kicker); this.text('btitle', title); this.text('bsub', sub || ''); this.bannerT = t; this.cls('banner', 'on', true); this.cls('left', 'titled', true); }
  hint(t, dur = 8) { this.text('hint', this.prefs.hints ? t : ''); this.hintT = dur; }
  feed(t) { const f = $('feed'), d = el('div', '', t); f.append(d); while (f.children.length > 3) f.firstChild.remove(); setTimeout(() => d.remove(), 2800); }
  tell(t) { this.feed(t); if (getComputedStyle($('feed')).display === 'none' && this.g?.mode !== 'talk') this.word(t, 'crew', 2.4); }
  word(t, kind = '', dur = 1.6) { this.text('word', t); $('word').className = 'on ' + kind; this.cache['word.on'] = true; this.wordT = dur; }
  caption(t) { if (this.prefs.captions && t) { this.text('caption', `[${t}]`); this.capT = 2.6; } }
  quiet(l) { return !this.prefs.subs && !!this.voiced?.(l); }

  handle(g, e) {
    switch (e.type) {
      case 'sfx': this.caption(CAPTION[e.name]); break;
      case 'event': if (!e.quiet) this.caption(CAPTION[e.name]); break;
      case 'dossier': this.text('notetitle', e.title); this.text('notetext', e.text); this.noteT = 7; this.cls('note', 'on', true); break;
      case 'link': this.word('Connected', 'good'); break;
      case 'cut': this.word('Let go', 'good'); break;
      case 'wrong': this.word('No connection', 'bad'); break;
      case 'far': this.word('Too far away', '', 1); break;
      case 'noticed': this.word('Noticed', 'bad'); break;
      case 'decoy': this.word('Distracted', 'good', 1.2); break;
      case 'note': this.flash[e.lane] = 1; if (e.combo && e.combo % 8 === 0) this.word(`${e.combo} in a row`, 'good', 1); break;
      case 'near': this.word('Close one', 'good', 1); break;
      case 'splat': this.word('Splat!', 'good', 0.9); break;
      case 'leg': this.word('He follows', 'good'); break;
      case 'attune': this.word('A voice comes through', 'good', 1.2); break;
      case 'light': this.word('Lit', 'good', 0.8); break;
      case 'wired': if (e.mine) this.word('Relay wired', 'good'); else this.feed(`${this.nameFor?.(e.by) || 'An agent'} wired a relay`); break;
      case 'reveal': if (g.coop) this.feed('Relay uncovered'); break;
      case 'wave': this.word('More relays in play', 'crew', 2); break;
      case 'hurt': if (g.coop) this.word('Caught in the sweep', 'bad'); break;
      case 'round': this.shown = 0; this.task = undefined; break;
      case 'taskDone': if (e.kind !== 'go') this.word('Done', 'good', 1.2); break;
      case 'histogram': {
        const lam = g.task ? g.task.total / g.task.cells.length : 0.4, pois = k => Math.exp(-lam) * lam ** k / [1, 1, 2, 6][k] * 64;
        $('hist').replaceChildren(el('b', '', 'Strikes per square: seen / chance'), ...e.hist.map((n, k) => el('div', '', `${k}${k === 3 ? '+' : ' '}: ${n} / ${k < 3 ? pois(k).toFixed(0) : Math.max(0, 64 - pois(0) - pois(1) - pois(2)).toFixed(0)}`)));
        break;
      }
    }
  }
  line(l) {
    $('said').style.setProperty('--c', tintOf(l.w)); this.text('talkwho', whoOf(l));
    const p = $('talktext'); p.textContent = l.t; p.className = (l.w === 'N' ? 'narr' : '') + (this.quiet(l) ? ' quiet' : '');
    p.style.animation = 'none'; void p.offsetWidth; p.style.animation = '';
  }
  ask(a) {
    this.text('talkwho', ''); const p = $('talktext'); p.textContent = a.ask; p.className = 'narr';
    $('choices').replaceChildren(...a.opts.map((o, i) => { const b = el('button'); b.dataset.pick = i; b.append(el('kbd', '', String(i + 1)), el('span', '', o.label)); b.onclick = e => { e.stopPropagation(); this.onPick?.(i); }; return b; }));
  }
  clues(t) {
    $('clues').replaceChildren(...t.targets.map(o => { const b = el('button', '', o.label); b.dataset.clue = o.id; b.onclick = () => { this.onClue?.(o.id); b.blur(); }; return b; }));
  }

  update(g, dt, dev) {
    const tick = (k, f) => { if (this[k] > 0 && (this[k] -= dt) <= 0) f(); };
    tick('bannerT', () => { this.cls('banner', 'on', false); this.cls('left', 'titled', false); });
    tick('hintT', () => this.text('hint', '')); tick('capT', () => this.text('caption', '')); tick('wordT', () => this.cls('word', 'on', false)); tick('noteT', () => this.cls('note', 'on', false));
    const mode = g.coop && g.w.over ? 'over' : g.mode, t = mode === 'play' ? g.task : null, talking = mode === 'talk' || mode === 'choice';
    this.data('mode', mode); this.data('set', g.scene.set); this.data('task', t ? t.kind : ''); this.data('points', g.points);
    this.vis('talk', talking); this.cls('hud', 'talking', talking);
    if (mode === 'talk' && this.said !== g.line) { this.said = g.line; this.line(g.line); }
    if (this.asked !== (g.ask || null)) { this.asked = g.ask || null; if (g.ask) { this.said = null; this.ask(g.ask); } else $('choices').textContent = ''; }
    this.vis('talkbar', mode === 'talk');

    this.shown += (g.points - this.shown) * Math.min(1, dt * 8); if (Math.abs(g.points - this.shown) < 1) this.shown = g.points;
    this.text('score', Math.round(this.shown).toLocaleString('en-US')); this.cls('score', 'x2', g.mult > 1);

    const sch = schemeOf(t);
    if (t !== this.task) {
      this.task = t; this.clueKey = '';
      if (t) { const key = t.kind + (t.d.sense ? 's' : '') + (t.d.look ? 'l' : '') + (t.d.kind || '') + (t.d.free ? 'f' : '') + (t.insp ? 'i' : ''); this.hint(hintFor(g, dev, this.prefs.keys, this.prefs), this.taught?.has(key) ? 5 : 9); this.taught?.add(key); if (t.kind === 'link') this.clues(t); }
      else this.text('hint', '');
      this.cls('hud', 'board', sch === 'board'); this.cls('hud', 'still', !!t && sch !== 'walk');
    }
    this.cls('tl', 'idle', !t);
    this.text('goal', t ? t.d.goal : '');
    if (t) {
      this.bar('goalbar', t.progress); this.text('goalcount', t.count);
      const left = g.coop ? Math.ceil(g.left) : -1; this.text('timer', left >= 0 ? `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : ''); this.cls('timer', 'low', left >= 0 && left < 20);
      if (t.idle > T.hintAfterS && !this.hinted) { this.hinted = true; this.hint(hintFor(g, dev, this.prefs.keys, this.prefs), 7); } else if (t.idle < 1) this.hinted = false;
    }
    const nk = t?.maxNerve ? `${t.nerve}/${t.maxNerve}` : '';
    if (nk !== this.cache.nerve) { this.cache.nerve = nk; $('nerve').replaceChildren(...(nk ? Array.from({ length: t.maxNerve }, (_, i) => el('i', i < t.nerve ? '' : 'off')) : [])); }

    let m = t?.meter; if (t?.kind === 'seance') m = { label: t.inside ? 'Listening' : 'Find the voice', v: t.fill };
    this.vis('meterbox', !!m); if (m) { this.text('meterlabel', m.label); this.bar('meterbar', m.v); this.cls('meterbox', 'bad', m.danger); }
    this.vis('hist', !!t?.hist);
    this.vis('needle', t?.kind === 'seance');
    if (t?.kind === 'seance') { const b = $('band').style; b.bottom = `${t.centre * 100}%`; b.height = `${t.band * 200}%`; $('pin').style.bottom = `${t.v * 100}%`; this.cls('needle', 'in', t.inside); }
    this.vis('lanes', t?.kind === 'song'); if (t?.kind === 'song') this.drawLanes(t, dt);
    this.vis('clues', t?.kind === 'link');
    if (t?.kind === 'link') {
      const key = t.targets.map(o => (o.off ? 2 : t.from === o ? 1 : 0) + (t.focus === o || this.view.hover === o.id ? 'f' : '')).join();
      if (key !== this.clueKey) { this.clueKey = key; [...$('clues').children].forEach((b, i) => { const o = t.targets[i]; b.disabled = !!o.off; b.setAttribute('aria-pressed', String(t.from === o)); b.classList.toggle('focus', t.focus === o || this.view.hover === o.id); }); }
    }

    const c = g.cur, showBark = !!c && !talking && !this.quiet(c.line);
    this.cls('bark', 'on', showBark);
    if (showBark && this.barked !== c) { this.barked = c; this.text('barkwho', whoOf(c.line)); this.text('barktext', c.line.t); $('bark').style.setProperty('--c', tintOf(c.line.w)); this.cls('bark', 'narr', c.line.w === 'N'); }

    let act = '', alt = '', dash = '', fill = 0;
    if (t) {
      if (t.kind === 'find') { act = t.prompt(); if (t.d.look && t.focus) fill = t.focus.hold / T.lookHoldS; if (t.d.sense) alt = 'Suspect'; }
      else if (t.kind === 'link') { act = dev === 'keys' && !t.held ? '' : t.prompt(); if (t.from) alt = 'Let go'; }
      else if (t.kind === 'coop') { act = t.prompt(); alt = 'Suspect'; dash = 'Dash'; fill = t.fill; }
      else if (t.kind === 'sneak') { act = t.decoy > 0 ? '' : 'Toss coin'; alt = 'Suspect'; dash = 'Dash'; }
      else if (t.kind !== 'go' && t.kind !== 'song') { act = t.ctl.act || ''; dash = t.ctl.dash || ''; }
    }
    this.prompt('act', act, dev, t); this.prompt('alt', alt, dev); this.prompt('dash', dash, dev);
    $('p-act').style.setProperty('--v', fill.toFixed(2)); this.cls('p-alt', 'on', g.suspect > 0.5 && !g.suspectLock); this.cls('p-act', 'on', t?.dangle);
    this.draw(g, t);
  }
  prompt(a, label, dev, t) {
    this.vis('p-' + a, !!label); if (!label) return;
    const k = keyFor(a === 'act' && t && !t.ctl.dash && dev === 'keys' && this.prefs.keys.dash[0] === 'Space' && t.kind !== 'find' ? 'dash' : a, dev, this.prefs.keys);
    if (this.cache['p' + a] !== k + label) { this.cache['p' + a] = k + label; const b = $('p-' + a); b.querySelector('kbd').textContent = k; b.querySelector('span').textContent = label; }
  }
  drawLanes(t, dt) {
    const col = ['#ef8a5a', '#f0c674', '#8cc8b8'];
    this.lanes.forEach((b, i) => {
      const cv = b.firstChild, w = b.clientWidth, h = b.clientHeight; if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      const x = cv.getContext('2d'), y0 = h - 34; x.clearRect(0, 0, w, h); this.flash[i] = Math.max(0, this.flash[i] - dt * 4);
      const shape = (y, r) => { x.beginPath(); if (i === 0) x.arc(w / 2, y, r, 0, 7); else if (i === 1) { x.moveTo(w / 2, y - r * 1.2); x.lineTo(w / 2 + r * 1.2, y); x.lineTo(w / 2, y + r * 1.2); x.lineTo(w / 2 - r * 1.2, y); x.closePath(); } else x.rect(w / 2 - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8); };
      x.fillStyle = `rgba(255,240,210,${0.1 + this.flash[i] * 0.6})`; x.fillRect(0, y0 - 2, w, 4);
      x.strokeStyle = col[i]; x.lineWidth = 2; shape(y0, 13 + this.flash[i] * 6); x.stroke();
      x.fillStyle = col[i];
      for (const n of t.notes) { if (n.lane !== i || n.hit > 0) continue; const d = n.t - t.t; if (d > T.songLeadS || d < -0.2) continue; x.globalAlpha = n.hit < 0 ? 0.3 : 1; shape(y0 - d / T.songLeadS * (y0 + 10), 11); x.fill(); }
      x.globalAlpha = 1;
    });
  }
  // Wordless guides: a reticle, an arrow toward the goal, and marks over other players.
  draw(g, t) {
    const x = this.x, v = this.view, w = this.w, h = this.h; x.setTransform(this.s, 0, 0, this.s, 0, 0); x.clearRect(0, 0, w, h);
    const veil = v.E.q.level === 0 ? Math.max(v.hurtV * 0.8, g.paranoia * 0.5, (t?.alert || 0) * 0.6) : 0;
    $('veil').style.opacity = veil.toFixed(2);
    if (!t) return;
    const q = {};
    if ((t.kind === 'find' && !t.d.look) || t.kind === 'fling' || t.kind === 'coop' || t.kind === 'sneak') {
      x.strokeStyle = t.focus ? '#f0c674' : 'rgba(255,245,225,.7)'; x.lineWidth = 2; x.beginPath(); x.arc(w / 2, h / 2, t.focus ? 9 : t.kind === 'fling' ? 12 : 3, 0, 7); x.stroke();
    }
    const goal = t.goalPoint();
    if (goal) {
      const o = { x: goal.x, y: (goal.y || 0) + (goal.y ? 0.3 : 1.2), z: goal.z }; v.project(o, q);
      const col = t.kind === 'link' ? '#ff5a44' : '#f0c674';
      if (q.on && q.x > 40 && q.x < w - 40 && q.y > 60 && q.y < h - 80) {
        if (t.kind !== 'find' || t.d.sense) { x.fillStyle = col; x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 2; x.beginPath(); x.moveTo(q.x, q.y - 9); x.lineTo(q.x + 7, q.y); x.lineTo(q.x, q.y + 9); x.lineTo(q.x - 7, q.y); x.closePath(); x.fill(); x.stroke(); }
      } else {
        const a = wrap(Math.atan2(o.x - g.p.x, o.z - g.p.z) - g.p.yaw), ang = -a - Math.PI / 2, R = Math.min(w, h) * 0.36;
        x.save(); x.translate(w / 2 + Math.cos(ang) * R, h / 2 + Math.sin(ang) * R * 0.8); x.rotate(ang);
        x.fillStyle = col; x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 2; x.beginPath(); x.moveTo(14, 0); x.lineTo(-8, -11); x.lineTo(-3, 0); x.lineTo(-8, 11); x.closePath(); x.fill(); x.stroke(); x.restore();
      }
    }
    for (const p of [...v.peers, ...(g.crew || [])]) {
      v.project({ x: p.x, y: 2.15, z: p.z }, q); if (!q.on) continue;
      x.fillStyle = hex(peerColor(p.id)); x.beginPath(); x.moveTo(q.x - 6, q.y - 6); x.lineTo(q.x + 6, q.y - 6); x.lineTo(q.x, q.y + 3); x.fill();
      if (p.call > performance.now()) { x.strokeStyle = x.fillStyle; x.lineWidth = 2; x.beginPath(); x.arc(q.x, q.y, 12 + (performance.now() / 40) % 10, 0, 7); x.stroke(); }
    }
  }
}
