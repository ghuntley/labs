// Everything drawn over the world. Words stay at the edges; the middle holds only marks.
import { T } from './tuning.js';
import { nameOf, COLORS } from './cast.js';
import { keyName } from './input.js';
import { STANDING, PERKS, echoes } from './campaign.js';
import { MORSE } from './beats.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const KIND = { choice: 'Decide', deduce: 'Deduce', gates: 'Logic gate' };
const MACHINE = new Set(['game', 'warn', 'sophon', 'control', 'radio']);
const two = n => String(n).padStart(2, '0');
export const clock = s => { s = Math.ceil(s); return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`; };
const ORBIT_NOTE = { three: 'Chaos and brief order, without end', dream: 'The pattern never repeats', fit: 'The model fits', rip: 'Inside the Roche limit', chaos: 'Two futures part' };

export function hintFor(g, B, dev, keys) {
  const k = a => keyName(keys[a][0]), t = dev === 'touch', pad = dev === 'pad';
  const A = t ? 'the button' : pad ? 'A' : k('act');
  const all = `${k('up')}${k('left')}${k('down')}${k('right')}`;
  const move = t ? 'Left thumb moves, drag to look' : pad ? 'Left stick moves' : `${all} to move, drag to look`;
  const lr = t ? 'Drag left and right' : pad ? 'Steer with the left stick' : `${k('left')} and ${k('right')}`;
  const press = t ? 'Tap' : `Press ${A}`;
  switch (B.k) {
    case 'use': case 'find':
      if (B.seated) return t ? 'Tap what you want to look at.' : 'Pick something to look at.';
      return `${move}. ${t ? 'Tap a ring to go there.' : pad ? 'Press A at a ring.' : `${A} or click a ring to look closer.`}`;
    case 'go': return B.b.blocked ? (t ? 'Push forward.' : `${pad ? 'Push the left stick' : `Hold ${k('up')}`} to push forward.`) : `${move}${t ? ', or tap where to go.' : pad ? '.' : `, ${k('run')} to hurry, or click where to go.`}`;
    case 'trek': return B.kind === 'cold' ? 'Stop beside a fire to warm up.' : B.kind === 'hot' ? 'Rest in the shade of the rocks to cool down.' : 'The sky keeps changing. Fires for the cold, shade for the heat.';
    case 'hold': return `${lr} to keep the needle in the band${t ? '' : `, or hold ${A}`}.`;
    case 'recall': return B.kind === 'debris' ? (t ? 'Tap the drifting stones to push off.' : pad ? 'Steer onto a stone and press A.' : `Click the drifting stones, or steer and press ${A}.`) : t ? 'Tap the drifting lights.' : pad ? 'Steer onto a light and press A.' : `Click the drifting lights, or steer and press ${A}.`;
    case 'shoot': return t ? 'Tap the weak points to fire.' : pad ? 'Aim and press A to fire.' : `Click the weak points to fire, or aim and press ${A}.`;
    case 'link': return t ? 'Tap each pulsing point in turn.' : 'Connect each pulsing point in turn.';
    case 'sketch': return `${t ? 'Tap' : pad ? 'Aim and press A on' : 'Click'} each subject${B.kind === 'photo' ? ' to photograph it' : ''}.`;
    case 'track': return `Keep the sight on the target. ${t ? 'Drag to follow it.' : pad ? 'Follow with the left stick.' : `Follow with the mouse or ${all}.`}`;
    case 'morse': return 'Match the pattern of short and long flashes to a digit on the chart.';
    case 'tune': return `${t ? 'Drag' : pad ? 'Use the left stick' : `Use ${all} or drag`} to lay your wave over the signal, then hold still.`;
    case 'pool': return t ? 'Drag to aim. Hold Shoot for power and let go.' : pad ? 'Aim with the left stick. Hold A for power and release.' : `Aim with ${k('left')} ${k('right')} or by dragging. Click, or hold ${A} and release, to shoot.`;
    case 'zither': return `${press} as the needle crosses the band.`;
    case 'orbit':
      if (B.kind === 'three') return t ? 'Tap three places to set down the suns.' : pad ? 'Move with the left stick and press A to set down each sun.' : 'Click three places to set down the suns.';
      if (B.kind === 'evolve') return `Watch which system lasts. ${t ? 'Tap one twice to keep it.' : pad ? 'Choose with the left stick and press A.' : `Choose with ${k('left')} ${k('right')} and press ${A}, or click twice.`}`;
      if (B.kind === 'fit') return `${lr} until the curve runs through the observations.`;
      return `${press} to begin.`;
    case 'drive': return `${lr} to steer. ${t ? 'Hold Boost' : `Hold ${A}`} to speed up.`;
    case 'fly': return `Steer through the lights. Hold ${t ? 'Boost' : A} to surge toward them.`;
  }
  return '';
}

// What the corner of the screen says after a decision.
export function toastFor(b, i) {
  const it = b.items[i]; if (!it) return '';
  if (it.note) return it.note;
  for (const s of it.set || []) {
    const m = /^([a-z_]+)([+-])\d+$/.exec(s); if (!m) continue;
    if (m[1] === 'heart') return 'You chose compassion.';
    if (m[1] === 'reason') return 'You followed reason.';
    if (m[1] === 'doubt') return 'Your faith in people wears thinner.';
    if (STANDING[m[1]]) return m[2] === '+' ? `${STANDING[m[1]]} will remember that.` : `${STANDING[m[1]]} won't forget that.`;
  }
  if (echoes(b, i)) return 'That choice will matter.';
  return it.mute ? 'Your silence was noticed.' : '';
}

export class Hud {
  constructor(view, prefs) {
    this.view = view; this.prefs = prefs; this.c = $('marks'); this.x = this.c.getContext('2d');
    this.cache = {}; this.taught = new Set(); this.marks = []; this.toasts = []; this.cards = [];
    document.fonts?.addEventListener?.('loadingdone', () => { this.dirty = true; });
    // each key carries its own Morse pattern, so the keypad is the chart
    const code = (box, c) => { for (const s of c) box.append(el('i', s === '-' ? 'dash' : 'dot')); return box; };
    for (const d of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) {
      const b = el('button'); b.dataset.d = d; b.setAttribute('aria-label', String(d)); b.append(el('b', '', String(d)), code(el('span', 'morse'), MORSE[d]));
      b.onclick = () => { b.blur(); this.onPick?.(d); }; $('keys').append(b);
    }
    this.code = code;
  }
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; this.dirty = true; } }
  bar(id, v) { v = Math.round(clamp(v, 0, 1) * 400) / 400; if (this.cache[id] !== v) { this.cache[id] = v; $(id).style.setProperty('--v', v); } }
  vis(id, on) { on = !on; if (this.cache['h' + id] !== on) { this.cache['h' + id] = on; $(id).hidden = on; this.dirty = true; } }
  cls(id, c, on) { on = !!on; const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); this.dirty = true; } }
  data(k, v) { v = String(v); if (this.cache['d' + k] !== v) { this.cache['d' + k] = v; $('hud').dataset[k] = v; } }
  resize(w, h) { this.w = w; this.h = h; const s = Math.min(devicePixelRatio || 1, 2); this.s = s; this.c.width = w * s; this.c.height = h * s; this.dirty = true; }
  clear() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.c.width, this.c.height); this.marks = []; }
  key(a) { return this.dev === 'pad' ? { act: 'A', signal: '↑' }[a] || '' : keyName(this.prefs.keys[a][0]); }

  reset(g) {
    this.cache = {}; this.dirty = true; this.g = g; this.shown = 0; this.bannerT = 0; this.hintT = 0; this.toastT = 0; this.cardT = 0; this.mindT = 0; this.time = 0;
    this.order = []; this.spotList = []; this.hover = null; this.toasts = []; this.cards = []; this.askB = null; this.askKey = ''; this.spotKey = ''; this.factEls = new Map(); this.line = null; this.B = null; this.picks = 0;
    for (const k in $('hud').dataset) delete $('hud').dataset[k];
    for (const id of ['feed', 'choices', 'facts', 'spots']) $(id).textContent = '';
    const s = g.scene;
    this.text('chapter', `${s.ch.title} · ${s.si + 1}/${s.ch.scenes.length}`); this.text('scenename', s.title);
    for (const id of ['objective', 'vitals', 'mind', 'prompt', 'spots', 'qte', 'balance', 'keypad', 'count', 'talk', 'ask', 'result', 'card']) this.vis(id, false);
    for (const [id, c] of [['hud', 'over'], ['hud', 'talking'], ['hud', 'toasting'], ['warn', 'on'], ['banner', 'on'], ['toast', 'on']]) this.cls(id, c, false);
    this.text('hint', '');
    document.body.classList.remove('cine');
  }
  banner(kicker, title, sub, t = 3.2) { this.text('bkicker', kicker); this.text('btitle', title); this.text('bsub', sub); this.bannerT = t; this.cls('banner', 'on', true); }
  hint(t, dur = T.hintS) { this.text('hint', this.prefs.hints ? t : ''); this.hintT = dur; }
  feed(t, kind = '') { const f = $('feed'), d = el('div', kind, t); f.append(d); while (f.children.length > 4) f.firstChild.remove(); this.dirty = true; setTimeout(() => { d.remove(); this.dirty = true; }, 3400); }
  toast(t, echo) { if (t) { this.toasts.push({ t, echo }); if (this.toasts.length > 3) this.toasts.shift(); } }
  jolt(id, c) { const e = $(id); e.classList.remove(c); void e.offsetWidth; e.classList.add(c); setTimeout(() => e.classList.remove(c), 400); }

  handle(g, e) {
    switch (e.type) {
      case 'score': this.feed(`${e.why} +${e.n}`, 'good'); break;
      case 'beat': {
        const B = e.beat; if (e.back) break;
        if (this.bannerT > 0.3) this.bannerT = 0.3;
        const kind = B.k + (B.seated ? 's' : '') + (B.b.blocked ? 'b' : '') + (B.mode === 'play' || B.k === 'trek' || B.k === 'recall' ? B.kind || '' : '');
        const h = hintFor(g, B, this.dev, this.prefs.keys);
        this.hint(h && !(this.taught.has(kind) && (B.k === 'use' || B.k === 'find' || B.k === 'go')) ? h : '', this.taught.has(kind) ? 4 : T.hintS);
        this.taught.add(kind); this.hover = null;
        break;
      }
      case 'beatEnd': this.hint('', 0); break;
      case 'line': if (e.b.if && e.b.if !== this.lastEcho) { this.lastEcho = e.b.if; this.toast('An earlier choice echoes here.', true); } break;
      case 'chose': {
        this.picks++; this.toast(toastFor(e.b, e.i));
        for (const id of e.gained || []) { const p = PERKS.find(p => p.id === id); if (p) this.toast(`${p.name}. ${p.d}`, true); }
        break;
      }
      case 'fate': this.toasts.unshift(...e.fates.slice(0, 2).map(x => ({ t: x.text, echo: x.k > 1 }))); this.toastT = Math.min(this.toastT, 0.8); break;
      case 'card': this.cards.push(e.b); break;
      case 'fact': this.mindT = 3; break;
      case 'hint': this.feed(e.text, 'good'); break;
      case 'wrong': this.feed(e.why || "That doesn't fit", 'bad'); if (g.beat?.k === 'morse') this.jolt('keypad', 'bad'); break;
      case 'right': if (!e.o) this.feed('Decoded', 'good'); break;
      case 'timeout': this.feed('Take your time'); break;
      case 'act': if (e.perfect) this.feed('Perfect timing', 'good'); break;
      case 'miss': this.jolt('qte', 'miss'); this.feed('Too slow', 'bad'); break;
      case 'mote': this.feed(e.m.label, e.kind === 'debris' ? '' : 'mem'); break;
      case 'link': this.feed(e.m.label, 'mem'); break;
      case 'tuned': this.feed(e.kind === 'fit' ? 'The model fits' : 'Signal locked', 'good'); break;
      case 'potted': if (!e.law) this.feed('Potted', 'good'); else this.feed(e.law, 'bad'); break;
      case 'missed': this.feed('Missed. Try again.', 'bad'); break;
      case 'pluck': this.feed(e.perfect ? 'Perfect tension' : 'Made fast', 'good'); break;
      case 'slack': this.jolt('balance', 'miss'); break;
      case 'orbit': this.hint('', 0); break;
      case 'bred': if (!e.good) this.feed('Kept for the next generation'); break;
      case 'orbMiss': this.feed('It waits for you ahead'); break;
    }
  }

  say(g) {
    const l = g.line; this.line = l;
    if (!l) return;
    const b = l.b, who = nameOf(b.w, g.scene);
    if (this.bannerT > 0.2) this.bannerT = 0.2;
    this.text('talkwho', who); $('talkwho').style.color = COLORS[b.w] || '';
    this.text('talktext', b.t);
    $('talktext').className = b.w === 'narr' ? 'narr' : MACHINE.has(b.w) ? 'file' : l.thought ? 'thought' : '';
    this.cls('talk', 'mute', !this.prefs.subs && l.voiced);
    this.data('line', b.id);
  }
  ask(g, B) {
    const key = B ? `${B.round || 0}:${B.out ?? ''}:${B.opts.map(o => (o.off ? 0 : 1)).join('')}:${this.voteKey || ''}` : '';
    if (B === this.askB && key === this.askKey) return;
    const same = B === this.askB && this.askRound === B.round; this.askB = B; this.askKey = key; this.askRound = B?.round;
    const ch = $('choices');
    if (!B) { ch.textContent = ''; this.order = []; this.vis('ask', false); return; }
    if (same) { for (const b of ch.children) { const o = B.opts.find(o => o.i === +b.dataset.pick); b.disabled = !!o.off; b.classList.toggle('right', B.k === 'gates' && B.out === o.i); this.votes(B, o, b); } return; }
    ch.textContent = ''; this.order = [];
    $('ask').dataset.kind = B.kind; this.text('askkind', B.k === 'gates' ? `${KIND.gates} ${B.got + 1} / ${B.n}` : KIND[B.kind] || ''); this.text('askq', B.q || B.goal);
    B.opts.forEach((o, n) => {
      const b = el('button', o.earned ? 'earned' : ''); b.dataset.pick = o.i; b.style.setProperty('--i', n); b.disabled = !!o.off;
      b.append(el('kbd', '', String(n + 1)), el('span', '', o.label));
      if (o.earned) b.title = 'Earned by an earlier choice';
      this.votes(B, o, b);
      b.onclick = ev => { ev.stopPropagation(); b.blur(); this.onPick?.(o.i); };
      ch.append(b); this.order.push(o.i);
    });
    this.vis('ask', true);
  }
  votes(B, o, b) {
    const n = B.k === 'choice' && this.votesFor ? this.votesFor(B.b.n, o.i) : 0;
    let em = b.querySelector('em'); if (!n) { em?.remove(); return; }
    if (!em) b.append(em = el('em'));
    em.textContent = `${n} here`; em.title = 'Other observers who chose this';
  }

  update(g, dt, dev) {
    this.dev = dev; this.time += dt;
    const B = g.failed ? null : g.beat, mode = g.mode;
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.cls('banner', 'on', false);
    if (this.hintT > 0 && B && (this.hintT -= dt) <= 0) this.text('hint', '');
    if (this.mindT > 0) this.mindT -= dt;
    this.toastT -= dt;
    if (this.toastT <= 0) {
      const n = this.toasts.shift();
      if (n) { this.text('toasttext', n.t); this.cls('toast', 'echo', n.echo); this.toastT = T.toastS; this.onToast?.(); }
      this.cls('toast', 'on', !!n); this.cls('hud', 'toasting', !!n);
    }
    this.cardT -= dt;
    if (this.cardT <= 0) { const c = this.cards.shift(); if (c) { this.text('cardtitle', c.card); this.text('cardtext', c.d); this.cardT = T.cardS; } this.vis('card', !!c); }

    this.shown = g.score - this.shown < 2 ? g.score : this.shown + (g.score - this.shown) * Math.min(1, dt * 10);
    this.text('score', fmt(Math.floor(this.shown)));
    this.data('score', g.score); this.data('scene', g.scene.i); this.data('mode', mode); this.data('beat', g.beat?.k || ''); this.data('progress', Math.round(g.progress * 100)); this.data('picks', this.picks);

    const C = g.count; this.vis('count', !!C);
    if (C) { this.text('count', C.text || clock(C.s)); this.cls('count', 'still', !C.run && !C.text); this.cls('count', 'words', !!C.text); }
    if (g.line !== this.line) this.say(g);
    if (g.line) this.cls('talk', 'mute', !this.prefs.subs && g.line.voiced);
    this.vis('talk', !!g.line);
    this.ask(g, B?.mode === 'menu' ? B : null);
    if (B?.mode === 'menu') { this.vis('timer', B.limit > 0); if (B.limit > 0) { this.bar('timerbar', B.left / B.limit); this.cls('timer', 'low', B.left < 3); } }
    const cine = mode === 'talk' || mode === 'menu' || (mode === 'wait' && !this.B);
    if (B) this.B = B.mode === 'menu' ? null : B;
    if (g.line) this.B = null;
    this.cls('hud', 'talking', cine || mode === 'done');
    document.body.classList.toggle('cine', cine && !this.noBars);

    // objective
    const obj = !!B && B.mode !== 'menu' && B.mode !== 'act';
    this.vis('objective', obj);
    let count = '', g1 = null, g2 = null, warn = '', calm = false;
    if (obj) {
      this.text('goal', B.goal); this.bar('goalbar', B.prog);
      if (B.k === 'find') count = `${B.targets.filter(t => t.done).length} / ${B.targets.length}`;
      else if (B.motes && B.k !== 'track') count = `${B.got} / ${B.motes.length}`;
      else if (B.k === 'drive') count = `${Math.max(0, Math.ceil(B.len - B.s))} m`;
      else if (B.k === 'orbit' && B.st === 'watch') count = B.kind === 'chaos' ? `Divergence ${(B.gap || 0.004).toFixed(3)}` : ORBIT_NOTE[B.kind] || '';
      else if (B.k === 'orbit' && B.kind === 'evolve') count = `Generation ${B.got + 1} / ${B.n}`;
      else if (B.n > 1) count = `${B.got} / ${B.n}`;
      else if (B.dest && !B.b.blocked) count = `${Math.ceil(g.dist(B.dest))} m`;
      this.text('goalcount', count);
    }
    if (B) {
      if (B.hp !== undefined) g1 = ['The Santana', B.hp / T.hpMax, B.hp < 40 ? 'hot' : ''];
      if (B.k === 'trek') {
        const cold = B.phase === 'cold';
        g1 = [cold ? 'Warmth' : 'Endurance', B.life, B.safe ? 'cool' : B.life < 0.4 ? 'hot' : ''];
        if (B.kind === 'mixed') g2 = [cold ? 'Cold spell' : 'Heat spell', B.left / T.trekPhaseS, ''];
        if (B.warned) warn = cold ? 'Heat is coming' : 'Cold is coming';
        else if (B.safe) { warn = cold ? 'Warming up' : 'In the shade'; calm = true; }
        else if (B.life < 0.45) warn = cold ? 'Find a fire' : 'Find shade';
      }
      if (B.k === 'tune') g1 = ['Signal', B.rest > 0 ? 1 : B.q || 0, B.in || B.rest > 0 ? 'cool' : ''];
      if (B.k === 'track' && B.out > 1.5) warn = 'Keep it in the sight';
      if (B.k === 'pool' && B.law && B.st !== 'done') warn = B.lawName;
      if (B.mode === 'walk' && g.idle > T.hintAfterS && !B.nudged) { B.nudged = true; this.text('hint', 'Follow the marks at the edge of the screen. You can skip this moment from the pause menu.'); this.hintT = 8; }
    }
    if (g.failed) warn = g.failed;
    this.vis('vitals', !!(g1 || g2));
    if (!g1 && g2) { g1 = g2; g2 = null; }
    for (const [id, q] of [['g1', g1], ['g2', g2]]) {
      if (id === 'g2') this.vis(id, !!q);
      if (q) { this.text(id + 'label', q[0]); this.bar(id + 'bar', q[1]); if (id === 'g1') this.bar('g1lag', q[1]); this.cls(id, 'hot', q[2] === 'hot'); this.cls(id, 'cool', q[2] === 'cool'); }
    }
    if (warn) this.text('warn', warn); this.cls('warn', 'on', !!warn); this.cls('warn', 'calm', calm);

    this.mind(g, B);
    this.draw(g, B);
    this.dock(g, B, dt);
    if (this.dirty || this.roster !== $('roster').firstChild) this.tidy();
  }

  // When a corner fills up, the least urgent things make way so that nothing reaches the middle of the picture.
  tidy() {
    this.dirty = false; this.roster = $('roster').firstChild;
    for (const e of this.shed || []) e.classList.remove('shed');
    this.shed = [];
    const W = this.w, lim = this.h * 0.39, kids = id => [...$(id).children];
    const over = id => { const r = $(id).getBoundingClientRect(); return r.bottom > lim && r.right > W * 0.3 && r.left < W * 0.7; };
    const shed = (id, list) => { if (!over(id)) return; for (const e of list) { e.classList.add('shed'); this.shed.push(e); if (!over(id)) return; } };
    const facts = kids('facts'), feed = kids('feed'), rows = kids('roster');
    shed('tl', [$('where'), ...facts.slice(0, -1), $('mindlabel'), $('goalcount'), $('hint'), ...facts.slice(-1), $('toast'), $('g2')]);
    shed('tr', [$('score'), ...rows.slice(3).reverse(), ...feed.slice(0, -1), $('cardtext'), ...rows.slice(0, 3).reverse(), $('party').firstElementChild, ...feed.slice(-1), $('card')]);
    // long lines at a large text size give up a little of it
    for (const [id, top] of [['talk', 'talkbox'], ['ask', 'askhead']]) {
      const e = $(id); if (e.hidden) continue;
      e.style.removeProperty('--ts');
      const k = parseFloat(getComputedStyle(e).getPropertyValue('--ts')) || 1;
      for (let s = k; s > 0.85 && $(top).getBoundingClientRect().top < this.h * 0.61;) { s -= 0.08; e.style.setProperty('--ts', s.toFixed(2)); }
    }
  }

  mind(g, B) {
    const show = g.facts.length > 0 && !g.failed && (!B || B.mode === 'walk' || B.mode === 'look' || B.mode === 'menu');
    this.vis('mind', show); if (!show) return;
    this.cls('mind', 'flash', this.mindT > 0);
    const list = $('facts'), live = g.facts.slice(-4);
    for (const [f, li] of this.factEls) if (!live.includes(f)) { li.remove(); this.factEls.delete(f); this.dirty = true; }
    for (const f of live) if (!this.factEls.has(f)) { const li = el('li', '', f.text); list.append(li); this.factEls.set(f, li); this.dirty = true; }
  }

  dock(g, B) {
    const m = B?.mode;
    // prompt for what is in reach, or under the pointer
    let p = null;
    if (m === 'walk' && !B.targets[0]?.go) p = (this.hover && !this.hover.done ? this.hover : null) || B.near;
    else if (m === 'aim' && B.over?.label && B.k !== 'recall') p = B.over;
    else if (B?.k === 'link') p = B.want; // name the next link before it is reached
    this.promptT = p;
    this.vis('prompt', !!p);
    if (p) { this.text('prompttext', p.label); this.text('promptkey', this.key('act')); }

    // seated looking: a list along the bottom
    const look = m === 'look' ? B.targets.filter(t => !t.done && t.seen) : [];
    const sk = look.map(t => t.at).join();
    if (sk !== this.spotKey || B !== this.spotB) {
      this.spotKey = sk; this.spotB = B; this.spotList = look; const s = $('spots'); s.textContent = '';
      look.forEach((t, i) => { const b = el('button'); b.dataset.spot = t.at; b.append(el('kbd', '', String(i + 1)), el('span', '', t.label)); b.onclick = () => { b.blur(); this.onTouch?.(t); }; b.onpointerenter = () => { this.hover = t; }; b.onpointerleave = () => { this.hover = null; }; s.append(b); });
    }
    this.vis('spots', look.length > 0);
    if (look.length) [...$('spots').children].forEach((b, i) => b.classList.toggle('hot', look[i] === this.hover));

    const tool = m === 'play' && !!B.verb && B.k !== 'zither';
    this.vis('qte', m === 'act' || tool);
    if (m === 'act' || tool) {
      const timed = B.k === 'act';
      this.text('qteverb', B.verb); this.text('qtego', tool ? '' : B.goal); this.text('qtekey', this.key('act'));
      this.bar('qtering', timed ? (B.hit >= 0 ? 1 : B.left / B.win) : B.k === 'pool' ? B.power : tool ? (B.k === 'orbit' && B.kind === 'three' ? B.prog : 1) : B.prog);
      this.cls('qte', 'wait', (timed && B.ready > 0) || (B.k === 'pool' && (B.st === 'roll' || B.st === 'done'))); this.cls('qte', 'hit', timed && B.hit >= 0);
      this.cls('qte', 'red', B.kind === 'transmit' || B.kind === 'stop'); this.cls('qte', 'tool', tool);
    }
    const bal = m === 'hold' || B?.k === 'zither';
    this.vis('balance', bal);
    if (bal) {
      const at = B.k === 'zither' ? B.at : 0;
      this.text('ballabel', B.k === 'zither' ? `Tension · string ${Math.min(B.n, B.got + 1)}` : B.label);
      $('balneedle').style.setProperty('--x', clamp(B.x, -1, 1).toFixed(3)); $('balband').style.setProperty('--w', B.band.toFixed(3)); $('balband').style.setProperty('--x', at.toFixed(3));
      this.cls('balance', 'out', B.k === 'hold' && Math.abs(B.x) > B.band); this.cls('balance', 'sweep', B.k === 'zither'); this.bar('balbar', B.prog);
    }
    this.vis('keypad', m === 'code');
    if (m === 'code') {
      const d = +B.code[B.typed.length];
      this.text('codeout', B.typed.padEnd(B.code.length, '_'));
      if (this.cache.morse !== d) { this.cache.morse = d; const s = $('signal'); s.textContent = ''; this.code(s, MORSE[d]); }
      [...$('signal').children].forEach((c, i) => c.classList.toggle('on', i < B.sym || (i === B.sym && B.lit)));
      this.cls('lamp', 'on', B.lit);
      for (const b of $('keys').children) b.classList.toggle('help', !!B.helped && +b.dataset.d === d);
    }
  }

  // The mark nearest a screen point.
  pick(x, y, r = T.clickPickPx) {
    let best = null, bd = r;
    for (const k of this.marks) { const d = Math.hypot(k.x - x, k.y - y); if (d < bd) { bd = d; best = k.t; } }
    return best;
  }

  draw(g, B) {
    const x = this.x, V = this.view, w = this.w, h = this.h; this.clear();
    if (!B || !w) return;
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.lineCap = 'round';
    const ring = (px, py, r, c, lw = 2, a0 = 0, a1 = 7) => { x.strokeStyle = 'rgba(0,0,0,.55)'; x.lineWidth = lw + 3; x.beginPath(); x.arc(px, py, r, a0, a1); x.stroke(); x.strokeStyle = c; x.lineWidth = lw; x.stroke(); };
    const dot = (px, py, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); };
    const pulse = 0.5 + 0.5 * Math.sin(this.time * 4);
    // Keeps a mark on screen; off-screen marks become arrows on the rim.
    const place = (s, t, c, hot, edge = true) => {
      let px = s.x, py = s.y; const mx = 34, my = 90;
      if (s.behind || px < mx || px > w - mx || py < my * 0.6 || py > h - my * 0.6) {
        if (!edge) return;
        let dx = px - w / 2, dy = py - h / 2; if (s.behind) { dx = (dx > 0 ? -1 : 1) * w; dy = h * 0.2; }
        const k = Math.min((w / 2 - mx) / (Math.abs(dx) || 1e-3), (h / 2 - my) / (Math.abs(dy) || 1e-3)); px = w / 2 + dx * k; py = h / 2 + dy * k;
        x.save(); x.translate(px, py); x.rotate(Math.atan2(dy, dx)); x.beginPath(); x.moveTo(10, 0); x.lineTo(-7, -9); x.lineTo(-3, 0); x.lineTo(-7, 9); x.closePath();
        x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 4; x.stroke(); x.fillStyle = c; x.fill(); x.restore();
        if (t) this.marks.push({ x: px, y: py, t });
        return;
      }
      const r = hot ? 15 : 10 + pulse * 1.5;
      if (hot) dot(px, py, r, 'rgba(242,169,74,.25)');
      ring(px, py, r, c, hot ? 2.5 : 2); dot(px, py, hot ? 5 : 3.5, c);
      if (t) this.marks.push({ x: px, y: py, t });
    };
    let near = null; if (B.k === 'trek') for (const t of B.targets) if (t.shelter && t.seen && (!near || g.dist(t) < g.dist(near))) near = t;
    if (B.targets) for (const t of B.targets) {
      if (t.done || !t.seen) continue;
      if (t.shelter && g.dist(t) > 70) continue;
      const y = (t.fy || 0) + (t.who ? t.y + 0.45 : t.y ?? 1.2);
      const c = t.shelter ? (t.shelter === 'fire' ? '#ffa040' : '#70c0ff') : t.shared ? '#8cc4f0' : t.main ? '#f2a94a' : '#f2eee4';
      place(V.project(t.x, y, t.z), t, c, t === B.near || t === this.hover || t === g.goal, !t.shelter || (B.life < 0.5 && t === near));
    }
    if (g.route && !g.goal && g.route.length) { const e = g.route[g.route.length - 1], s = V.project(e.x, g.L.ground(e.x, e.z), e.z); if (s.vis) { x.globalAlpha = 0.6; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.ellipse(s.x, s.y, 12, 5, 0, 0, 7); x.stroke(); x.globalAlpha = 1; } }
    if (B.orbs) { const o = B.orbs.find(o => !o.done); if (o) { const s = V.project(o.x, o.y, -o.s); if (!s.vis) place(s, null, '#ffc860'); } }
    if (B.mode === 'aim') {
      const R = V.aimPx(B);
      if (B.k === 'track' && (B.kind === 'scope' || B.kind === 'bird')) {
        // looking through an eyepiece
        const r = Math.max(w, h) * (w < h ? 0.42 : 0.46), gr = x.createRadialGradient(w / 2, h / 2, r * 0.8, w / 2, h / 2, r);
        gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.92)'); x.fillStyle = gr; x.fillRect(0, 0, w, h);
      }
      if (B.k === 'sketch' && B.kind === 'photo') {
        const m = Math.min(w, h) * 0.08, l = 28; x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 2; x.beginPath();
        for (const [sx, sy] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) { const cx = sx > 0 ? m : w - m, cy = sy > 0 ? m : h - m; x.moveTo(cx + sx * l, cy); x.lineTo(cx, cy); x.lineTo(cx, cy + sy * l); }
        x.stroke();
      }
      for (const m of B.motes) {
        if (m.done || B.t < m.born) continue;
        const s = V.moteScreen(B, m), hot = B.over === m;
        if (B.k === 'sketch') { ring(s.x, s.y, R, hot ? '#fff' : 'rgba(255,255,255,.7)', 2); if (m.k > 0) ring(s.x, s.y, R + 6, '#f2a94a', 5, -Math.PI / 2, -Math.PI / 2 + m.k * Math.PI * 2); }
        else if (B.k === 'link') ring(s.x, s.y, m === B.want ? R * (0.8 + pulse * 0.2) : R * 0.4, m === B.want ? '#fff' : 'rgba(255,255,255,.4)', 2.5);
        else if (B.k === 'shoot') { for (let i = 0; i < 4; i++) ring(s.x, s.y, R * 0.8, hot ? '#fff' : '#ff6a50', 2.5, i * 1.5708 + 0.3, i * 1.5708 + 1.27); }
        else if (B.k === 'track') { const c = B.on ? '#7fd6a0' : '#ffb04a'; for (let i = 0; i < 4; i++) ring(s.x, s.y, R * 0.7, c, 2.5, i * 1.5708 + 0.4 + this.time, i * 1.5708 + 1.17 + this.time); }
        else ring(s.x, s.y, R * 0.75, hot ? '#fff' : 'rgba(255,220,150,.55)', hot ? 2.5 : 1.5);
      }
      if (B.k === 'track') {
        const s = V.curScreen(B), c = B.on ? '#7fd6a0' : '#fff';
        ring(s.x, s.y, R, c, 1.5); if (B.prog > 0) ring(s.x, s.y, R + 6, '#f2a94a', 4, -Math.PI / 2, -Math.PI / 2 + B.prog * Math.PI * 2);
        x.strokeStyle = c; x.lineWidth = 2; x.beginPath();
        for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.moveTo(s.x + i * R * 0.3, s.y + j * R * 0.3); x.lineTo(s.x + i * R * 1.25, s.y + j * R * 1.25); }
        x.stroke();
      } else if (this.dev !== 'touch') { const s = V.curScreen(B); ring(s.x, s.y, 7, '#fff', 2); dot(s.x, s.y, 2, '#fff'); }
    }
  }
}
