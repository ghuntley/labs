// Everything drawn over the world. Words stay at the edges; the middle holds only marks.
import { T } from './tuning.js';
import { nameOf, COLORS } from './cast.js';
import { keyName } from './input.js';
import { STANDING, PERKS, echoes } from './campaign.js';
import { clamp } from './util.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
const LANE = ['#e8b04a', '#8cc4f0', '#e2553f', '#7fd6a0'];
const LANE_KEYS = ['D', 'F', 'J', 'K'];
const KIND = { choice: 'Decide', deduce: 'Deduce', note: 'Write it down', feed: 'Feed Sunshine something interesting' };

export function hintFor(g, B, dev, keys) {
  const k = a => keyName(keys[a][0]), t = dev === 'touch', pad = dev === 'pad';
  const A = t ? 'the button' : pad ? 'A' : k('act'), D = t ? 'the button' : pad ? 'X' : k('alt');
  const move = t ? 'Left thumb moves, drag to look' : pad ? 'Left stick moves' : `${k('up')}${k('left')}${k('down')}${k('right')} to move, drag to look`;
  const lr = t ? 'Drag left and right' : pad ? 'Steer with the left stick' : `${k('left')} and ${k('right')}`;
  const press = t ? 'Tap' : `Press ${A}`;
  switch (B.k) {
    case 'use': case 'find':
      if (B.seated) return t ? 'Tap what you want to look at.' : 'Pick something to look at.';
      if (B.targets.some(x => x.f === 'edge')) return 'Some things only show at the corner of your eye. Look slightly away from where they might be.';
      if (B.b.keep) return `These facts will fade. ${t ? 'Tap Write down' : `Press ${pad ? 'Y' : k('jot')}`} to keep one.`;
      return `${move}. ${t ? 'Tap a ring to go there.' : pad ? 'Press A at a ring.' : `${A} or click a ring to look closer.`}`;
    case 'go': return B.glare ? `When the glare builds, hold ${t ? 'Shut eyes' : D} to close your eyes.` : `${move}${t ? ', or tap where to go.' : pad ? '.' : `, ${k('run')} to hurry, or click where to go.`}`;
    case 'flee': return B.slow ? 'Keep moving.' : `Run for the marker.${t ? '' : pad ? '' : ' Click it to run straight there.'}`;
    case 'sneak': return 'Move while it looks away. Freeze when it turns.';
    case 'swim': return `Swim for the shore. ${press} for a stronger stroke.`;
    case 'follow': return 'Stay close to the light.';
    case 'loop': return 'Keep walking. Watch for anything that changes.';
    case 'hold': return `${lr} to keep the needle in the band${t ? '' : `, or hold ${A}`}.`;
    case 'recall': return t ? 'Tap the drifting lights.' : pad ? 'Steer onto a light and press A.' : `Click the drifting lights, or steer and press ${A}.`;
    case 'shoot': return t ? 'Tap the targets to fire.' : pad ? 'Aim and press A to fire.' : `Click the targets to fire, or aim and press ${A}.`;
    case 'link': return t ? 'Tap each pulsing point in turn.' : 'Connect each pulsing point in turn.';
    case 'sketch': return `${t ? 'Hold on' : pad ? 'Aim and hold A on' : `Hold the mouse or ${A} on`} each giant to sketch it. Let go before the strain fills.`;
    case 'fight': return `${t ? 'Strike' : pad ? 'A strikes' : `${A} or click to strike`}, ${t ? 'Dodge' : pad ? 'X dodges' : `${k('alt')} or right-click to dodge`} when the red circle fills.`;
    case 'ride': return `${lr} to stay upright.`;
    case 'drive': return `${lr} to steer. ${t ? 'Hold Boost' : `Hold ${pad ? 'A' : k('act')}`} to speed up.`;
    case 'fly': return `Steer through the lights. Hold ${t ? 'Boost' : A} to surge toward them.`;
    case 'rhythm': return t ? 'Tap each string as its note reaches the line.' : pad ? 'Play in time with the D-pad and face buttons.' : 'Press D F J K as notes reach the line, or Space for any string.';
  }
  return '';
}

// What the corner of the screen says after a decision.
export function toastFor(b, i) {
  const it = b.items[i]; if (!it) return '';
  if (it.note) return it.note;
  for (const s of it.set || []) {
    const m = /^([a-z_]+)([+-])\d+$/.exec(s); if (!m) continue;
    if (m[1] === 'heart') return 'You put people first.';
    if (m[1] === 'duty') return 'You put the work first.';
    if (m[1] === 'adam') return 'That will stay between you.';
    if (m[1] === 'sun') return m[2] === '+' ? 'Sunshine warms to you.' : 'Sunshine draws away.';
    if (STANDING[m[1]]) return m[2] === '+' ? `${STANDING[m[1]]} will remember that.` : `${STANDING[m[1]]} won't forget that.`;
  }
  if (echoes(b, i)) return 'That choice will matter.';
  return it.mute ? 'Your silence was noticed.' : '';
}

export class Hud {
  constructor(view, prefs) {
    this.view = view; this.prefs = prefs; this.c = $('marks'); this.x = this.c.getContext('2d');
    this.lc = $('lanes'); this.lx = this.lc.getContext('2d'); this.cache = {}; this.laneFx = [0, 0, 0, 0]; this.taught = new Set(); this.marks = []; this.toasts = []; this.cards = [];
    document.fonts?.addEventListener?.('loadingdone', () => { this.dirty = true; });
    for (const d of [1, 2, 3, 4, 5, 6, 7, 8, 9, -2, 0, -1]) {
      if (d === -2) { $('keys').append(el('span')); continue; }
      const b = el('button', '', d < 0 ? '⌫' : String(d)); b.dataset.d = d; if (d < 0) b.setAttribute('aria-label', 'Delete');
      b.onclick = () => { b.blur(); this.onPick?.(d); }; $('keys').append(b);
    }
  }
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; this.dirty = true; } }
  bar(id, v) { v = Math.round(clamp(v, 0, 1) * 400) / 400; if (this.cache[id] !== v) { this.cache[id] = v; $(id).style.setProperty('--v', v); } }
  vis(id, on) { on = !on; if (this.cache['h' + id] !== on) { this.cache['h' + id] = on; $(id).hidden = on; this.dirty = true; } }
  cls(id, c, on) { on = !!on; const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); this.dirty = true; } }
  data(k, v) { v = String(v); if (this.cache['d' + k] !== v) { this.cache['d' + k] = v; $('hud').dataset[k] = v; } }
  resize(w, h) { this.w = w; this.h = h; const s = Math.min(devicePixelRatio || 1, 2); this.s = s; this.c.width = w * s; this.c.height = h * s; this.lw = 0; this.dirty = true; }
  clear() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.c.width, this.c.height); this.marks = []; }
  key(a) { return this.dev === 'pad' ? { act: 'A', alt: 'X', jot: 'Y', remind: '↑' }[a] || '' : keyName(this.prefs.keys[a][0]); }

  reset(g) {
    this.cache = {}; this.dirty = true; this.g = g; this.shown = 0; this.bannerT = 0; this.hintT = 0; this.judgeT = 0; this.toastT = 0; this.cardT = 0; this.mindT = 0; this.time = 0;
    this.order = []; this.spotList = []; this.hover = null; this.toasts = []; this.cards = []; this.askB = null; this.askKey = ''; this.spotKey = ''; this.factEls = new Map(); this.line = null; this.B = null; this.lw = 0; this.picks = 0;
    for (const k in $('hud').dataset) delete $('hud').dataset[k];
    for (const id of ['feed', 'choices', 'facts', 'spots']) $(id).textContent = '';
    const s = g.scene;
    this.text('chapter', `${s.ch.title} · ${s.si + 1}/${s.ch.scenes.length}`); this.text('scenename', s.title);
    for (const id of ['objective', 'vitals', 'mind', 'prompt', 'spots', 'qte', 'balance', 'keypad', 'rhythm', 'talk', 'ask', 'result', 'card']) this.vis(id, false);
    for (const [id, c] of [['hud', 'over'], ['hud', 'talking'], ['hud', 'toasting'], ['warn', 'on'], ['banner', 'on'], ['toast', 'on']]) this.cls(id, c, false);
    this.text('hint', ''); this.text('judge', '');
    document.body.classList.remove('cine');
  }
  banner(kicker, title, sub, t = 3.2) { this.text('bkicker', kicker); this.text('btitle', title); this.text('bsub', sub); this.bannerT = t; this.cls('banner', 'on', true); }
  hint(t, dur = T.hintS) { this.text('hint', this.prefs.hints ? t : ''); this.hintT = dur; }
  feed(t, kind = '') { const f = $('feed'), d = el('div', kind, t); f.append(d); while (f.children.length > 4) f.firstChild.remove(); this.dirty = true; setTimeout(() => { d.remove(); this.dirty = true; }, 3400); }
  toast(t, echo) { if (t) { this.toasts.push({ t, echo }); if (this.toasts.length > 3) this.toasts.shift(); } }
  jolt(id, c) { const e = $(id); e.classList.remove(c); void e.offsetWidth; e.classList.add(c); setTimeout(() => e.classList.remove(c), 400); }

  handle(g, e) {
    switch (e.type) {
      case 'score': if (e.why !== 'Written down') this.feed(`${e.why} +${e.n}`, 'good'); break;
      case 'beat': {
        const B = e.beat; if (e.back) break;
        if (this.bannerT > 0.3) this.bannerT = 0.3;
        const kind = B.k + (B.seated ? 's' : '') + (B.glare ? 'g' : '') + (B.b.keep ? 'k' : '') + (B.targets?.some(t => t.f === 'edge') ? 'e' : '');
        const h = hintFor(g, B, this.dev, this.prefs.keys);
        this.hint(h && !(this.taught.has(kind) && (B.k === 'use' || B.k === 'find' || B.k === 'go')) ? h : '', this.taught.has(kind) ? 4 : T.hintS);
        this.taught.add(kind); this.hover = null;
        break;
      }
      case 'beatEnd': this.hint('', 0); break;
      case 'line': if (e.b.if && e.b.if !== this.lastEcho) { this.lastEcho = e.b.if; this.toast('An earlier choice echoes here.', true); } break;
      case 'chose': {
        this.picks++; this.toast(toastFor(e.b, e.i));
        for (const id of e.gained || []) { const p = PERKS.find(p => p.id === id); if (p) this.toast(`${p.name}. ${p.d}`, !p.bad); }
        break;
      }
      case 'fate': this.toasts.unshift(...e.fates.slice(0, 2).map(x => ({ t: x.text, echo: x.k > 1 }))); this.toastT = Math.min(this.toastT, 0.8); break;
      case 'card': this.cards.push(e.b); break;
      case 'fact': this.mindT = 3; break;
      case 'note': this.mindT = 3; this.feed('Written down', 'good'); break;
      case 'forgot': this.mindT = 2; this.feed('A memory slips away', 'bad'); break;
      case 'cmd': if (e.c === 'wipe' && g.facts.length) { this.mindT = 2.5; this.feed('Everything unwritten is gone', 'bad'); } break;
      case 'glimpse': this.feed('Something at the edge of sight', 'mem'); break;
      case 'dose': this.feed('The mnestic takes hold', 'good'); break;
      case 'doseEnd': if (g.beat?.hidden) this.feed('The dose wears off', 'bad'); break;
      case 'hint': if (e.text === 'dose') { this.text('hint', `Something here is hiding. ${this.dev === 'touch' ? 'Tap Mnestic' : `Press ${this.key('alt')}`} to take a mnestic.`); this.hintT = 12; } else { this.codeHelp = e.text; this.feed(e.text, 'good'); } break;
      case 'deny': if (e.why) this.feed(e.why, 'bad'); break;
      case 'wrong': this.feed(e.why || (g.beat?.k === 'code' ? 'Wrong code' : "That doesn't fit"), 'bad'); if (g.beat?.k === 'code') this.jolt('keypad', 'bad'); break;
      case 'right': if (!e.o) this.feed('Accepted', 'good'); break;
      case 'timeout': this.feed('Take your time'); break;
      case 'act': if (e.perfect) this.feed('Perfect timing', 'good'); break;
      case 'miss': this.jolt('qte', 'miss'); this.feed('Too slow', 'bad'); break;
      case 'mote': this.feed(e.m.label, e.empty ? '' : 'mem'); break;
      case 'link': this.feed(e.m.label, 'mem'); break;
      case 'fed': this.feed('Sunshine takes it gladly', 'mem'); break;
      case 'strain': this.feed('Look away and breathe', 'bad'); break;
      case 'loop': this.feed(e.n === 1 ? 'This stretch of road again' : e.n === 2 ? 'Was that gap there before?' : 'Round and round', 'mem'); break;
      case 'wobble': this.feed('You catch your balance'); break;
      case 'crash': this.feed('How did this go again?', 'mem'); break;
      case 'orbMiss': this.feed('It waits for you ahead'); break;
      case 'noteHit': this.laneFx[e.n.lane] = 1; this.judge((e.perfect ? 'Perfect' : 'Good') + (g.beat?.streak > 3 ? ` ×${g.beat.streak}` : '')); break;
      case 'noteMiss': if (e.n) this.judge('Missed'); break;
    }
  }
  judge(t) { this.text('judge', t); this.judgeT = 0.8; }

  say(g) {
    const l = g.line; this.line = l;
    if (!l) return;
    const b = l.b, who = nameOf(b.w, g.scene);
    if (this.bannerT > 0.2) this.bannerT = 0.2;
    this.text('talkwho', who); $('talkwho').style.color = COLORS[b.w] || '';
    this.text('talktext', b.t);
    $('talktext').className = b.w === 'narr' ? 'narr' : b.w === 'file' ? 'file' : l.thought ? 'thought' : '';
    this.cls('talk', 'mute', !this.prefs.subs && l.voiced);
    this.data('line', b.id);
  }
  ask(g, B) {
    const key = B ? `${B.round || 0}:${B.opts.map(o => (o.off ? 0 : 1)).join('')}:${this.voteKey || ''}` : '';
    if (B === this.askB && key === this.askKey) return;
    const same = B === this.askB && this.askRound === B.round; this.askB = B; this.askKey = key; this.askRound = B?.round;
    const ch = $('choices');
    if (!B) { ch.textContent = ''; this.order = []; this.vis('ask', false); return; }
    if (same) { for (const b of ch.children) { const o = B.opts.find(o => o.i === +b.dataset.pick); b.disabled = !!o.off; this.votes(B, o, b); } return; }
    ch.textContent = ''; this.order = [];
    $('ask').dataset.kind = B.kind; this.text('askkind', KIND[B.kind] || ''); this.text('askq', B.goal);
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
    em.textContent = `${n} here`; em.title = 'Colleagues who chose this';
  }

  update(g, dt, dev) {
    this.dev = dev; this.time += dt;
    const B = g.failed ? null : g.beat, mode = g.mode;
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) this.cls('banner', 'on', false);
    if (this.hintT > 0 && B && (this.hintT -= dt) <= 0) this.text('hint', '');
    if (this.judgeT > 0 && (this.judgeT -= dt) <= 0) this.text('judge', '');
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
      else if (B.motes) count = `${B.got} / ${B.motes.length}`;
      else if (B.orbs) count = `${B.got} / ${B.n}`;
      else if (B.foes) count = B.foes.length > 1 ? `${B.got} / ${B.foes.length}` : '';
      else if (B.k === 'drive') count = `${Math.max(0, Math.ceil(B.len - B.s))} m`;
      else if (B.k === 'rhythm') count = `${B.hits} / ${B.notes.length}`;
      else if (B.k === 'loop') count = B.laps ? `Lap ${B.laps + 1}` : '';
      else if (B.dest && !B.b.blocked) count = `${Math.ceil(g.dist(B.dest))} m`;
      this.text('goalcount', count);
    }
    if (B) {
      if (B.hp !== undefined) g1 = [B.k === 'drive' ? 'Armour' : 'Health', B.hp / T.hpMax, B.hp < 40 ? 'hot' : ''];
      if (B.foe?.who) g2 = [nameOf(B.foe.who.id, g.scene), B.foe.hp / B.foe.max, 'hot'];
      if (B.strain !== undefined) g1 = [B.glare ? 'Glare' : 'Strain', B.strain, 'hot'];
      if (B.k === 'sneak') { g1 = ['Exposure', B.seen, 'hot']; if (B.st === 'warn') warn = 'It is turning. Stop!'; else if (B.st === 'watch') warn = "Don't move"; else if (B.t < 3) { warn = 'Move now'; calm = true; } }
      if (B.k === 'flee' && !B.slow) { g1 = ['Distance', 1 - (B.danger || 0), B.danger > 0.6 ? 'hot' : '']; if (B.t < 2) warn = 'Run!'; }
      if (B.glare && B.glare.st !== 'calm') { if (g.eyes > 0.5) { warn = 'Eyes shut'; calm = true; } else warn = 'Shut your eyes!'; }
      if (B.k === 'sketch' && B.lock) warn = 'Look away';
      if (B.foe?.st === 'wind' && B.foe.t < B.foe.wind * 0.6) warn = 'Dodge!';
      if (g.dose > 0 && B.hidden) g2 = ['Mnestic', g.dose / (g.doseMax || T.doseS), 'cool'];
      if (B.mode === 'walk' && g.idle > T.hintAfterS && !B.nudged) { B.nudged = true; this.text('hint', B.hidden && g.dose <= 0 ? 'Take a mnestic to see what is hidden.' : 'Follow the marks at the edge of the screen. You can skip this moment from the pause menu.'); this.hintT = 8; }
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
    shed('tl', [$('where'), ...facts.slice(0, -1), $('mindlabel'), $('goalcount'), $('hint'), ...facts.slice(-1), $('toast')]);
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
    const explore = B && (B.k === 'use' || B.k === 'find');
    const needDose = explore && B.targets.some(t => t.f === 'hide' && !t.done && !t.shared) && g.dose <= 3;
    const open = g.facts.some(f => g.atRisk(f));
    const show = (g.facts.length > 0 && !g.failed && (!B || B.mode === 'walk' || B.mode === 'look' || B.mode === 'menu')) || needDose;
    this.vis('mind', show); if (!show) return;
    this.cls('mind', 'flash', this.mindT > 0);
    const list = $('facts'), live = g.facts.slice(-5);
    for (const [f, li] of this.factEls) if (!live.includes(f)) { li.remove(); this.factEls.delete(f); this.dirty = true; }
    for (const f of live) {
      let li = this.factEls.get(f);
      if (!li) { if (f.lost) continue; li = el('li', '', f.text); list.append(li); this.factEls.set(f, li); this.dirty = true; }
      const c = f.lost ? 'lost' : f.kept ? 'kept' : f.fragile ? 'fragile' : '';
      if ((li.dataset.c ?? '') !== c) { li.dataset.c = c; li.className = c; this.dirty = true; if (f.lost) setTimeout(() => { li.remove(); this.dirty = true; }, 1400); }
      if (c === 'fragile') { const k = clamp(f.life / T.factFadeS, 0, 1); li.style.setProperty('--o', (0.35 + 0.65 * k).toFixed(2)); li.style.setProperty('--b', ((1 - k) * 2.2).toFixed(1) + 'px'); }
      else if (c === 'kept') { li.style.removeProperty('--o'); li.style.removeProperty('--b'); }
    }
    this.vis('mindlabel', list.children.length > 0);
    this.vis('jot', open && g.notes > 0); this.vis('dose', needDose); this.cls('dose', 'call', needDose);
    for (const [id, a, label] of [['jot', 'jot', `Write down (${g.notes})`], ['dose', 'alt', 'Mnestic']]) {
      const k = this.key(a) + '|' + label; if (this.cache[id] === k) continue; this.cache[id] = k;
      const b = $(id); b.firstElementChild.textContent = this.key(a); b.lastElementChild.textContent = label;
    }
  }

  dock(g, B, dt) {
    const m = B?.mode;
    // prompt for what is in reach, or under the pointer
    let p = null;
    if (m === 'walk' && !B.targets[0]?.go) p = (this.hover && !this.hover.done ? this.hover : null) || B.near;
    else if (m === 'aim' && B.over?.label && B.k !== 'recall') p = B.over;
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

    this.vis('qte', m === 'act');
    if (m === 'act') {
      const timed = B.k === 'act';
      this.text('qteverb', B.verb); this.text('qtego', B.goal); this.text('qtekey', this.key('act'));
      this.bar('qtering', timed ? (B.hit >= 0 ? 1 : B.left / B.win) : B.prog);
      this.cls('qte', 'wait', timed && B.ready > 0); this.cls('qte', 'hit', timed && B.hit >= 0); this.cls('qte', 'green', B.k === 'dose');
    }
    const bal = m === 'hold' || B?.k === 'ride';
    this.vis('balance', bal);
    if (bal) {
      const x = m === 'hold' ? B.x : B.tilt, w = m === 'hold' ? B.band : 0.35;
      this.text('ballabel', m === 'hold' ? B.label : 'Balance');
      $('balneedle').style.setProperty('--x', clamp(x, -1, 1).toFixed(3)); $('balband').style.setProperty('--w', w.toFixed(3));
      this.cls('balance', 'out', Math.abs(x) > w); this.bar('balbar', B.prog);
    }
    this.vis('keypad', m === 'code');
    if (m === 'code') { this.text('codehint', B.helped ? `Try ${B.code}` : B.hint); this.text('codeout', B.typed.padEnd(B.code.length, '_')); }
    this.vis('rhythm', m === 'rhythm');
    if (m === 'rhythm') this.lanes(B, dt);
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
      if (hot) dot(px, py, r, 'rgba(232,176,74,.25)');
      ring(px, py, r, c, hot ? 2.5 : 2); dot(px, py, hot ? 5 : 3.5, c);
      if (t) this.marks.push({ x: px, y: py, t });
    };
    if (B.targets && B.k !== 'follow') for (const t of B.targets) {
      if (t.done || !t.seen) continue;
      const y = (t.fy || 0) + (t.who ? t.y + 0.45 : t.y ?? 1.2) + (this.view.S?.carry && g.form !== 'swim' ? this.view.S.carry : 0);
      const c = t.shared ? '#8cc4f0' : t.f === 'hide' ? '#7fd6a0' : t.main ? '#e8b04a' : '#f2eee4';
      place(V.project(t.x, y, t.z), t, c, t === B.near || t === this.hover || t === g.goal);
    }
    if (B.k === 'follow') { const s = V.project(B.light.x, B.light.y, B.light.z); if (s.vis) this.marks.push({ x: s.x, y: s.y, t: B.targets[0] }); else place(s, B.targets[0], '#ffc860'); }
    if (g.route && !g.goal && g.route.length) { const e = g.route[g.route.length - 1], s = V.project(e.x, g.L.ground(e.x, e.z), e.z); if (s.vis) { x.globalAlpha = 0.6; x.strokeStyle = '#fff'; x.lineWidth = 2; x.beginPath(); x.ellipse(s.x, s.y, 12, 5, 0, 0, 7); x.stroke(); x.globalAlpha = 1; } }
    if (B.foe && !B.over) {
      const f = B.foe, s = V.project(f.x, f.y + 2.1, f.z);
      if (!s.vis) place(s, null, '#e2553f');
      else {
        if (!f.who) { x.fillStyle = 'rgba(0,0,0,.6)'; x.fillRect(s.x - 25, s.y - 3, 50, 6); x.fillStyle = '#e2553f'; x.fillRect(s.x - 24, s.y - 2, 48 * f.hp / f.max, 4); }
        if (f.st === 'wind') { const k = 1 - f.t / f.wind; x.fillStyle = '#ffb04a'; x.beginPath(); x.moveTo(s.x, s.y - 30); x.lineTo(s.x + 11, s.y - 11); x.lineTo(s.x - 11, s.y - 11); x.closePath(); x.fill(); ring(s.x, s.y - 18, 26 - k * 12, '#ffb04a', 2); }
      }
    }
    if (B.chaser && !B.slow) place(V.project(B.chaser.x, B.chaser.y + 1.2, B.chaser.z), null, '#e2553f');
    if (B.orbs) { const o = B.orbs.find(o => !o.done); if (o) { const s = V.project(o.x, o.y, -o.s); if (!s.vis) place(s, null, '#ffc860'); } }
    if (B.mode === 'aim') {
      const R = V.aimPx(B);
      for (const m of B.motes) {
        if (m.done || B.t < m.born) continue;
        const s = V.moteScreen(B, m), hot = B.over === m;
        if (B.k === 'sketch') { ring(s.x, s.y, R, hot ? '#fff' : 'rgba(255,255,255,.7)', 2); if (m.k > 0) ring(s.x, s.y, R + 6, '#e8b04a', 5, -Math.PI / 2, -Math.PI / 2 + m.k * Math.PI * 2); }
        else if (B.k === 'link') ring(s.x, s.y, m === B.want ? R * (0.8 + pulse * 0.2) : R * 0.4, m === B.want ? '#b0ffd0' : 'rgba(127,214,160,.5)', 2.5);
        else if (B.k === 'shoot') { for (let i = 0; i < 4; i++) ring(s.x, s.y, R * 0.8, hot ? '#fff' : '#ff6a50', 2.5, i * 1.5708 + 0.3, i * 1.5708 + 1.27); }
        else ring(s.x, s.y, R * 0.75, hot ? '#fff' : 'rgba(255,220,150,.55)', hot ? 2.5 : 1.5);
      }
      if (this.dev !== 'touch') { const s = V.curScreen(B); ring(s.x, s.y, 7, '#fff', 2); dot(s.x, s.y, 2, '#fff'); }
    }
  }

  lanes(B, dt) {
    const c = this.lc, x = this.lx;
    if (!this.lw) { this.lw = c.clientWidth; this.lh = c.clientHeight; c.width = this.lw * this.s; c.height = this.lh * this.s; }
    const w = this.lw, h = this.lh; if (!w) return;
    x.setTransform(this.s, 0, 0, this.s, 0, 0); x.clearRect(0, 0, w, h);
    const lw = w / 4, hit = h - 56, R = Math.min(18, lw * 0.3);
    const bg = x.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, 'rgba(8,8,8,0)'); bg.addColorStop(0.4, 'rgba(8,8,8,.5)'); bg.addColorStop(1, 'rgba(8,8,8,.8)'); x.fillStyle = bg; x.fillRect(0, 0, w, h);
    x.textAlign = 'center'; x.textBaseline = 'middle';
    for (let i = 0; i < 4; i++) {
      const cx = lw * (i + 0.5), f = this.laneFx[i] = Math.max(0, this.laneFx[i] - dt * 4);
      const sg = x.createLinearGradient(0, 0, 0, h); sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(1, 'rgba(255,255,255,.35)'); x.fillStyle = sg; x.fillRect(cx - 0.5 - (3 - i) * 0.3, 0, 1 + (3 - i) * 0.6, hit);
      if (f > 0) { x.globalAlpha = f * 0.3; x.fillStyle = LANE[i]; x.fillRect(lw * i, hit - 140, lw, 140); x.globalAlpha = 1; }
      x.strokeStyle = LANE[i]; x.lineWidth = 2.5; x.beginPath(); x.arc(cx, hit, R + 3 + f * 6, 0, 7); x.stroke();
      if (this.dev === 'keys') { x.fillStyle = '#ece8df'; x.font = '700 15px Courier, monospace'; x.fillText(LANE_KEYS[i], cx, hit); }
    }
    for (const n of B.notes) {
      const d = n.t - B.clock; if (d > T.rhythmLeadS) break; if (n.st > 0 || d < -0.4) continue;
      const y = hit - d / T.rhythmLeadS * hit, cx = lw * (n.lane + 0.5);
      x.globalAlpha = n.st < 0 ? 0.3 : clamp((T.rhythmLeadS - d) * 3, 0, 1);
      x.fillStyle = LANE[n.lane]; x.shadowColor = LANE[n.lane]; x.shadowBlur = 12; x.beginPath(); x.arc(cx, y, R, 0, 7); x.fill(); x.shadowBlur = 0;
      x.fillStyle = '#fff'; x.beginPath(); x.arc(cx, y, R * 0.4, 0, 7); x.fill(); x.globalAlpha = 1;
    }
  }
}
