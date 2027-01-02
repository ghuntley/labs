// Heads-up display. Every word sits against an edge of the screen.
import { T, FEEL } from './tuning.js';
import { nameOf } from './campaign.js';
import { keyName } from './input.js';
import { PEERS } from './cast.js';
import { clamp, hashStr } from './util.js';

const $ = id => document.getElementById(id);
const fmt = n => Math.round(n).toLocaleString('en-US');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export const chapterName = c => `Chapter ${c.n}`;
export const hex = c => '#' + c.toString(16).padStart(6, '0');
const TINT = { davy: '#8fd0ff', N: '#c9d6e6', dad: '#ff8a70', mom: '#ffc890', millie: '#9be0a8', cox: '#c0c8d8', leo: '#e0c070', prof: '#d0b0ff', matar: '#ff6a5a', captor: '#ff8070', captor2: '#ff8070', news: '#a0b8d0', guide: '#7fe0d0' };
const SPARE = ['#f0c8a0', '#b8d8c0', '#e8b8d0', '#c8c8f0', '#e8e0a0', '#a8d8e8'];
export const tintOf = w => TINT[w] || SPARE[hashStr(w) % SPARE.length];
const VIA = { phone: 'on the phone', tv: 'on TV', radio: 'radio', memory: 'remembered', muffled: 'down the hall', letter: 'letter' };
export const whoOf = l => (l.w === 'N' ? '' : nameOf(l.w) + (VIA[l.fx] && l.w !== 'news' ? ` · ${VIA[l.fx]}` : ''));

export const CAPTION = { alarm: 'Alarm ringing', applause: 'Applause', boom: 'Explosion', bus: 'Bus engine', car: 'Car engine', cash: 'Cash register', chime: 'Doorbell', chopper: 'Helicopter overhead', clang: 'Heavy clang',
  crash: 'Crash', dart: 'Something stings', door: 'Door slams', hit: 'A blow', knock: 'Knocking', pop: 'Cork pops', ricochet: 'Ricochet', ring: 'Phone ringing', shatter: 'Glass shatters', shot: 'Gunshot', shots: 'Gunfire',
  shutter: 'Camera shutter', siren: 'Siren', slip: 'Loose stones', snore: 'Snoring', spill: 'A spill', splash: 'Splash', steam: 'Steam hisses', thunder: 'Thunder', tv: 'Television static', whistle: 'Whistle' };
const GOAL_C = { go: '#ffc860', use: '#ffc860', item: '#ffc860', jump: '#7cc8ff', recall: '#7cc8ff', drop: '#70e0a0', friend: '#70e0a0', foe: '#ff6050', mark: '#c8a0ff', air: '#7cc8ff' };
const PAD = { jump: 'A', act: 'X', recall: 'B', give: 'Y', walk: 'LT' };
export const keyFor = (a, dev, keys) => (dev === 'pad' ? PAD[a] || '' : dev === 'touch' ? '' : keyName(keys[a]?.[0]));

// Tasks in which a button is held down.
export function holds(t) {
  if (!t) return false;
  const h = t.hint;
  return h === 'recall' || h === 'still' || h === 'mark' || h === 'relayCarry' || h === 'relay';
}
// What pressing on the world itself does.
export function pointFor(t) {
  if (!t) return 'aim';
  const h = t.hint, v = t.verbs();
  if (h === 'recall' || h === 'escape') return 'recall';
  if (h === 'still' || h === 'ride' || h === 'drill' || h === 'throw' || h === 'bait' || h === 'catch') return 'act';
  if ((h === 'mark' || h === 'wait') && v.act) return 'act';
  if (h === 'use' && v.act && t.noJump) return 'act';
  return 'aim';
}

export function hintFor(g, dev, keys, prefs = {}) {
  const t = g.task; if (!t) return '';
  const touch = dev === 'touch', pad = dev === 'pad', k = a => keyFor(a, dev, keys);
  const move = touch ? 'Drag on the left' : pad ? 'Left stick' : `${k('left')} ${k('right')}`;
  const steer = touch ? 'drag left and right' : pad ? 'steer with the left stick' : `steer with ${k('left')} and ${k('right')}`;
  const press = a => (touch ? `Tap ${t.verbs()[a] || 'the button'}` : `Press ${k(a)}`);
  const hold = a => (prefs.toggleHold ? press(a) : touch ? `Hold ${t.verbs()[a] || 'anywhere'}` : `Hold ${k(a)}`);
  const jump = touch ? 'Tap where you want to be, or tap Jump' : pad ? 'Press A to jump, or aim with the right stick' : `Click where you want to be, or press ${k('jump')}`;
  const place = t.label || t.d?.name;
  switch (t.hint) {
    case 'move': return `${move} to move.${t.noJump ? '' : ` ${jump} to jump.`}`;
    case 'use': return `Go to the marker, then ${touch ? 'tap the button' : `press ${k('act')}`}.`;
    case 'jump': return `${jump}.`;
    case 'recall': return `${hold('recall')} ${t.held ? 'to jump together' : `to picture ${place && place !== 'that spot' ? place : 'that place'}`}.`;
    case 'escape': return `${touch ? 'Tap anywhere' : `Press ${k('jump')}`} to get away!`;
    case 'quiet': return 'Creep past. Stop moving whenever he stirs.';
    case 'sneak': return `Wait until the watcher looks away, then jump past. ${touch ? 'Tap Duck' : `Press ${k('act')}`} to hide.`;
    case 'gather': return `Reach each marker${t.noJump ? '' : ', on foot or by jumping'}.`;
    case 'deliver': return 'Carry it to the green marker.';
    case 'still': return `${hold('act')} to keep still.`;
    case 'calm': return `Keep the needle in the middle: ${steer}.`;
    case 'wait': return `Stand by the marker. ${touch ? 'Tap Wait' : `Press ${k('act')}`} to let time pass.`;
    case 'mark': return `Get close to each violet marker, then ${touch ? 'hold the button' : `${prefs.toggleHold ? 'press' : 'hold'} ${k('act')}`} to fix it in memory.`;
    case 'friend': return `Go to them. ${touch ? 'Tap Take arm' : `Press ${k('act')}`}, then jump together.`;
    case 'take': return `${touch ? 'Tap Jump' : `Press ${k('jump')}`} to land behind him, then grab him.`;
    case 'drop': return `Jump behind each one and ${touch ? 'tap Grab' : `press ${k('act')}`}. Jump away when one winds up.`;
    case 'haunt': return `${touch ? 'Tap Jump' : `Press ${k('jump')}`} to appear behind him again and again.`;
    case 'lead': return 'Run! Lead them away first.';
    case 'evade': return 'Now jump somewhere they cannot follow.';
    case 'climb': return `${jump}. Climb one ledge at a time.`;
    case 'fall': return 'Step off the edge.';
    case 'air': return `${touch ? 'Tap Into the air' : `Press ${k('jump')}`} to appear in midair.`;
    case 'falling': return `Let yourself drop, then ${touch ? 'tap Jump clear' : `press ${k('jump')}`}.`;
    case 'ride': return `${touch ? 'Tap' : `Press ${k('jump')}`} on each signal to keep the journey moving.`;
    case 'drill': return `Wait for the bang, then ${touch ? 'tap' : `press ${k('jump')}`} at once.`;
    case 'bait': return `Hold still. The moment one turns on you, ${touch ? 'tap' : `press ${k('jump')}`}.`;
    case 'catch': return `Line up above him (${steer}) and ${touch ? 'tap Dive' : `press ${k('jump')}`} to close in.`;
    case 'throw': return `${touch ? 'Tap' : `Press ${k('act')}`} to throw.`;
    case 'relay': return `Find stranded people and rescue them. ${touch ? 'Tap a site button to go there' : pad ? 'LB and RB pick a site' : 'Keys 1–4 jump to known sites'}. Avoid patrols.`;
    case 'relayCarry': return `Reach a jump site, then ${touch ? 'hold Safe zone' : `${prefs.toggleHold ? 'press' : 'hold'} ${k('recall')}`} to bring them home.`;
  }
  return '';
}

export class Hud {
  constructor(view, prefs) {
    this.view = view; this.prefs = prefs; this.c = $('marks'); this.x = this.c.getContext('2d'); this.cache = {};
    this.sites = [0, 1, 2, 3].map(i => {
      const b = el('button', 'site'); b.append(el('kbd', '', String(i + 1)), el('span', '', i ? `Site ${i}` : 'Home'));
      b.onclick = () => { this.onSite?.(i); b.blur(); }; $('sites').append(b); return b;
    });
  }
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; } }
  bar(id, v) { v = Math.round(clamp(v || 0, 0, 1) * 400) / 400; if (this.cache[id] !== v) { this.cache[id] = v; $(id).style.setProperty('--v', v); } }
  vis(id, on) { on = !on; if (this.cache['h' + id] !== on) { this.cache['h' + id] = on; $(id).hidden = on; } }
  cls(id, c, on) { on = !!on; const k = id + '.' + c; if (this.cache[k] !== on) { this.cache[k] = on; $(id).classList.toggle(c, on); } }
  data(k, v) { v = String(v); if (this.cache['d' + k] !== v) { this.cache['d' + k] = v; $('hud').dataset[k] = v; } }
  resize(w, h) {
    this.w = w; this.h = h; const s = this.s = Math.min(devicePixelRatio || 1, 2); this.c.width = w * s; this.c.height = h * s;
    this.upright = h > w; this.short = !this.upright && h <= 520; document.body.classList.toggle('small', this.upright && h <= 700);
    // on tall screens passing words gather above the thumbs
    if (this.upright) { $('tl').after($('top'), $('sites')); $('dock').prepend($('feed'), $('hint'), $('caption'), $('word')); if (h <= 700 && !this.g?.relay) $('sites').after($('hint')); }
    else { $('tr').after($('top')); $('bark').after($('sites')); $('top').prepend($('word')); $('banner').after($('hint'), $('caption')); $('tr').append($('feed')); }
    document.body.classList.toggle('upright', this.upright); document.body.classList.toggle('short', this.short);
  }
  clear() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.c.width, this.c.height); }

  reset(g, s) {
    this.cache = {}; this.g = g; this.shown = g.score; this.bannerT = this.hintT = this.capT = this.wordT = this.noteT = 0; this.lines = 0; this.hintKey = '';
    const h = $('hud'); for (const k in h.dataset) delete h.dataset[k]; h.className = '';
    $('feed').textContent = ''; $('choices').textContent = '';
    for (const id of ['word', 'bark', 'banner', 'note']) $(id).className = '';
    this.text('chapter', s ? `${chapterName(s.ch)} · ${s.si + 1}/${s.ch.scenes.length}` : 'Rescue Relay'); this.text('scenename', s ? s.title : g.M.name);
    for (const id of ['goal', 'goalcount', 'timer', 'hint', 'caption', 'word']) this.text(id, '');
    for (const id of ['result', 'talk', 'meterbox', 'p-act', 'p-recall', 'p-jump', 'party']) this.vis(id, false);
    this.vis('sites', !!g.relay); this.vis('journalbtn', !g.relay);
    this.cls('hud', 'relay', g.relay);
    if (this.w) this.resize(this.w, this.h);
  }
  banner(kicker, title, sub, t = 3) { this.text('bkicker', kicker); this.text('btitle', title); this.text('bsub', sub || ''); this.bannerT = t; this.cls('banner', 'on', true); this.cls('left', 'titled', true); }
  hint(t, dur = 7) { this.text('hint', this.prefs.hints && FEEL.hints ? t : ''); this.hintT = dur; }
  feed(t) { const f = $('feed'), d = el('div', '', t); f.append(d); while (f.children.length > 3) f.firstChild.remove(); setTimeout(() => d.remove(), 2800); }
  // News from another jumper, shown wherever there is room for it.
  tell(t) { this.feed(t); if (getComputedStyle($('feed')).display === 'none' && !this.g?.talk) this.word(t, 'crew', 2.4); }
  word(t, kind = '', dur = 1.6) { this.text('word', t); $('word').className = 'on ' + kind; this.cache['word.on'] = true; this.wordT = dur; }
  caption(t) { if (this.prefs.captions && t) { this.text('caption', `[${t}]`); this.capT = 2.4; } }
  quiet(l) { return !this.prefs.subs && !!this.voiced?.(l); }

  handle(g, e) {
    switch (e.type) {
      case 'score': if (e.label) this.word(`${e.label} +${e.n}`, 'good', 1.3); break;
      case 'deny': this.word(e.why, 'bad', 1.4); break;
      case 'task': if (!g.away && this.bannerT > 0.6) this.bannerT = 0.6; break;
      case 'miss': this.word('Missed', 'bad', 1); break;
      case 'lost': this.word(e.why, 'bad', 3); break;
      case 'retry': this.word('Try again', '', 1); break;
      case 'phase': this.word(e.text, '', 1.6); break;
      case 'stunned': this.word('Spotted!', 'bad'); break;
      case 'spotted': this.word('Spotted! Jump away', 'bad', 1.2); break;
      case 'jump': if (e.a.me && e.chain >= 2) this.feed(`Chain ×${e.chain + 1}`); break;
      case 'arrive': if (!e.back) this.banner('Arrived', e.name, '', 1.8); else if (this.bannerT > 0) this.bannerT = 0.01; break;
      case 'site': this.feed(`Jump site ${e.i} remembered`); break;
      case 'wave': this.word('More people found', '', 2); break;
      case 'rescued': if (!e.mine) this.feed(`${this.nameFor?.(e.by) || 'Crew'} rescued someone`); break;
      case 'round': this.text('scenename', e.M.name); this.banner('Rescue Relay', e.M.name, 'Bring everyone to the safe zone', 3); break;
      case 'note': this.text('notetitle', e.title); this.text('notetext', e.text); this.cls('note', 'on', true); this.noteT = clamp(e.text.length / 22, 4, 8); break;
      case 'sfx': this.caption(CAPTION[e.name]); break;
      case 'signal': if (e.bang) this.caption('Bang!'); break;
      case 'line': this.line(g, e.l); break;
      case 'choice': this.ask(g, e.ask); break;
    }
  }
  line(g, l) {
    if (g.talk?.l !== l) return;
    this.text('talkwho', whoOf(l)); $('talkwho').style.setProperty('--c', tintOf(l.w)); this.text('talktext', l.t);
    this.cls('talktext', 'narr', l.w === 'N'); this.cls('talktext', 'far', !!l.fx);
    const hide = this.quiet(l); this.cls('talktext', 'quiet', hide); this.vis('talkwho', !hide && l.w !== 'N');
    const p = $('talktext'); p.style.animation = 'none'; void p.offsetWidth; p.style.animation = '';
    $('choices').textContent = ''; this.vis('talkbar', true); this.data('line', ++this.lines); this.data('asking', 0);
  }
  ask(g, a) {
    if (g.ask !== a) return;
    this.vis('talkwho', true); this.text('talkwho', 'Choose'); $('talkwho').style.setProperty('--c', '#ffc860'); this.text('talktext', a.ask);
    for (const c of ['narr', 'far', 'quiet']) this.cls('talktext', c, false);
    $('choices').replaceChildren(...a.opts.map((o, i) => { const b = el('button'); b.dataset.pick = i; b.append(el('kbd', '', String(i + 1)), el('span', '', o.label)); b.onclick = ev => { ev.stopPropagation(); this.onPick?.(i); }; return b; }));
    this.vis('talkbar', false); this.data('asking', 1);
  }

  update(g, dt, dev) {
    const tick = (k, f) => { if (this[k] > 0 && (this[k] -= dt) <= 0) f(); };
    tick('bannerT', () => { this.cls('banner', 'on', false); this.cls('left', 'titled', false); });
    tick('wordT', () => { $('word').classList.remove('on'); });
    tick('hintT', () => this.text('hint', ''));
    tick('capT', () => this.text('caption', ''));
    tick('noteT', () => this.cls('note', 'on', false));
    const mode = g.mode, t = g.task, live = mode === 'play';
    this.data('mode', mode); this.data('task', t?.k || ''); this.data('jumps', g.stats.jumps); this.data('set', g.L.id); this.data('step', g.si); this.data('rest', g.p.pose && g.p.mark?.bed ? 'bed' : '');
    const talking = mode === 'talk' || mode === 'choice';
    this.vis('talk', talking); this.cls('hud', 'talking', talking); this.cls('hud', 'lost', mode === 'lost');
    if (!talking) this.data('asking', 0);

    this.shown += (g.score - this.shown) * Math.min(1, dt * 8); if (Math.abs(g.score - this.shown) < 1) this.shown = g.score;
    this.text('score', fmt(this.shown));
    this.text('goal', t ? t.goal : ''); this.cls('tl', 'idle', !t);
    this.bar('goalbar', t ? t.progress : g.progress);
    this.text('goalcount', t && t.of > 1 && !g.relay && t.k !== 'evade' && t.k !== 'catch' ? `${Math.min(t.n, t.of)}/${t.of}` : '');
    const tm = t?.timer; this.text('timer', tm == null ? '' : g.relay ? `${Math.floor(tm / 60)}:${String(Math.floor(tm % 60)).padStart(2, '0')}` : `${Math.ceil(tm)}s`);
    this.cls('timer', 'low', tm != null && tm < (g.relay ? 20 : 4));

    // hints follow each change of verb
    if (live) {
      const key = t.hint;
      if (key !== this.hintKey || this.hintTask !== t) {
        const fresh = !this.taught?.has(key); this.taught?.add(key);
        const urgent = ['escape', 'falling', 'evade', 'recall', 'relayCarry', 'drill', 'bait'].includes(key);
        if (fresh || urgent || this.hintTask !== t) this.hint(hintFor(g, dev, this.prefs.keys, this.prefs), fresh ? 8 : urgent ? 4 : 3.5);
        this.hintKey = key; this.hintTask = t;
      } else if (t.idle > T.hintS) { t.idle = 0; this.hint(hintFor(g, dev, this.prefs.keys, this.prefs), 7); }
    } else if (!t) { this.hintKey = ''; if (this.hintT > 0) { this.hintT = 0; this.text('hint', ''); } }

    // subtitles over play
    const c = g.cue && !talking && !this.quiet(g.cue.l) ? g.cue.l : null;
    if (c && c !== this.cue) { this.text('barkwho', whoOf(c)); $('barkwho').style.setProperty('--c', tintOf(c.w)); this.text('barktext', c.t); this.cls('bark', 'narr', c.w === 'N'); }
    this.cue = c; this.cls('bark', 'on', !!c);

    const m = live ? t.meter : null;
    this.vis('meterbox', !!m);
    if (m) {
      this.text('meterlabel', m.label); this.bar('meterbar', m.v); this.cls('meterbox', 'bad', m.bad); this.cls('meterbox', 'wait', m.wait);
      this.vis('needle', m.needle !== undefined);
      if (m.needle !== undefined) { $('band').style.width = `${m.band * 100}%`; $('pin').style.left = `${50 + m.needle * 50}%`; this.cls('needle', 'in', Math.abs(m.needle) < m.band); }
    }

    const v = live ? t.verbs() : { jump: '', act: '', recall: '' };
    const desk = dev !== 'touch';
    const showJump = desk && v.jump && v.jump !== 'Jump' && v.jump !== v.act;
    const showRecall = desk && v.recall && v.recall !== v.jump && v.recall !== v.act;
    this.prompt('act', desk ? v.act : '', dev);
    this.prompt('recall', showRecall ? (t.k === 'recall' || t.label ? `${v.recall}${holds(t) && !this.prefs.toggleHold ? ' (hold)' : ''}` : v.recall) : '', dev);
    this.prompt('jump', showJump ? v.jump : '', dev);
    this.bar('p-recall', g.p.charge || 0);
    if (g.relay) {
      this.vis('sites', live);
      this.sites.forEach((b, i) => { const off = !(g.w.sites & (1 << i)) || (g.held >= 0 && !(i === 0 && t.canHome())); if (b.disabled !== off) b.disabled = off; });
    }
    this.draw(g, live ? t : null);
  }
  prompt(a, label, dev) {
    const id = 'p-' + a; this.vis(id, !!label); if (!label) return;
    const key = keyFor(a, dev, this.prefs.keys), s = key + '|' + label;
    if (this.cache[id] !== s) { this.cache[id] = s; const b = $(id); b.querySelector('kbd').textContent = key; b.querySelector('span').textContent = label; }
  }

  // Arrows at the edge for goals out of view, and small marks over other jumpers.
  draw(g, t) {
    this.clear(); if (!this.view.g) return;
    const x = this.x, W = this.w, H = this.h; x.setTransform(this.s, 0, 0, this.s, 0, 0);
    const called = [];
    for (const p of this.view.peers || []) {
      const q = this.view.screen(p.x, p.y + 2.15), call = p.call > performance.now();
      if (call) {
        if (q.on) { const u = (performance.now() % 800) / 800; x.globalAlpha = 1 - u; x.strokeStyle = hex(PEERS[p.id % PEERS.length]); x.lineWidth = 3; x.beginPath(); x.arc(q.x, q.y - 5, 10 + u * 22, 0, 7); x.stroke(); x.globalAlpha = 1; }
        else called.push({ x: p.x, y: p.y, c: hex(PEERS[p.id % PEERS.length]) });
      }
      if (!q.on) continue;
      x.fillStyle = hex(PEERS[p.id % PEERS.length]); x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 2;
      x.beginPath(); x.moveTo(q.x - 7, q.y - 9); x.lineTo(q.x + 7, q.y - 9); x.lineTo(q.x, q.y); x.closePath(); x.stroke(); x.fill();
    }
    if (!t || this.view.noMarks) return;
    const gs = [...called, ...t.goals().slice().sort((a, b) => g.dist(a) - g.dist(b)).slice(0, 3)];
    const pad = 26, top = Math.min(H * 0.3, 150), bot = H - (this.upright ? 190 : 110);
    for (const q of gs) {
      const s = this.view.screen(q.x, q.y + 1); if (s.on) continue;
      const cx = W / 2, cy = (top + bot) / 2, dx = s.x - cx, dy = s.y - cy;
      const k = Math.min(Math.abs((W / 2 - pad) / (dx || 1e-6)), Math.abs(((bot - top) / 2) / (dy || 1e-6)));
      x.save(); x.translate(cx + dx * k, cy + dy * k); x.rotate(Math.atan2(dy, dx));
      x.fillStyle = 'rgba(8,12,20,.6)'; x.beginPath(); x.arc(0, 0, 16, 0, 7); x.fill();
      x.strokeStyle = q.c || GOAL_C[q.kind] || '#ffc860'; x.lineWidth = 3.5; x.lineJoin = x.lineCap = 'round';
      x.beginPath(); x.moveTo(-4, -8); x.lineTo(5, 0); x.lineTo(-4, 8); x.stroke(); x.restore();
    }
  }
}
