// In-play display: objective, vitals, markers, dialogue and skill challenges.
import { T } from '../core/tuning.js';
import { HERO, VIRTUES, BOOKS } from '../core/data.js';
import { COMBAT } from '../core/mission.js';
import { heroState } from '../core/rpg.js';
import { keyName } from './input.js';
import { clamp, dist } from '../core/util.js';
import { speaking, heard, handle } from './voice.js';
import { guessMood } from '../core/mood.js';

export const $ = id => document.getElementById(id);
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'style') e.style.cssText = v; else if (k === 'text') e.textContent = v; else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat()) if (c != null && c !== false) e.append(c);
  return e;
}
const setT = (e, t) => { t = String(t); if (e._t !== t) { e._t = t; e.textContent = t; } };
const setV = (e, v) => { v = Math.round(clamp(v, 0, 1) * 500) / 500; if (e._v !== v) { e._v = v; e.style.setProperty('--v', v); } };
export const GLYPH = { dash: '➤', nova: '✺', bolt: '➶', cone: '◭', pull: '◎', launch: '⇪', heal: '✚', shield: '⛨', decoy: '❖', summon: '⚑', root: '⌘', blink: '↯', rain: '☄', buff: '▲', mark: '⌖', wall: '⛰' };
export const chLabel = c => /^\d+$/.test(c.n) ? `Chapter ${c.n}` : c.n.startsWith('I-') ? `Interlude ${c.n}` : c.n;
export const bookName = id => BOOKS.find(b => b.id === id)?.name || '';
const TONE = { honor: '#ffd27a', wit: '#ff9ad0', guile: '#b8a0ff', resolve: '#8fd0ff', mercy: '#8fe0a0' };
const SKILL = { heal: 'Surgery', fabrial: 'Fabrial science', sketch: 'Sketching', study: 'Research', trade: 'Trade', rhythm: 'The Rhythms', cook: 'Cooking', train: 'Training', soulcast: 'Soulcasting', lightweave: 'Lightweaving', scheme: 'Scheming', sail: 'Seamanship', build: 'Building' };
const SEQ = [['◆', '#ff7a7a'], ['●', '#7ac8ff'], ['▲', '#8fe0a0'], ['■', '#ffd27a']];
const MARKC = { goal: '#ffd27a', exit: '#8affc0', clue: '#8ad0ff', item: '#b8f0ff', foe: '#ff6040', ward: '#7cc4ff', ring: '#bfe6ff', via: '#ffe9b8' };
const subLine = s => el('p', { class: s.text.length > 95 ? 'long' : null }, s.who ? el('b', { text: s.who + ': ' }) : null, s.text);
const ORD = ['', 'First', 'Second', 'Third', 'Fourth', 'Fifth'];

const HINTS = {
  go: ['{move} to move · {look} to look around · walk up to the marker', 'Left thumb moves · drag the scene to look'],
  fight: ['{light}/Click attack · {heavy}/Right-click heavy · {dodge} dodge · {block} block · {a0}{a1}{a2} abilities', 'Attack, dodge the red warnings, and use your abilities'],
  counter: ['Strike now to counter', 'Strike now to counter'],
  explore: ['Follow the marker · {sprint} to sprint', 'Follow the marker · push the stick far to sprint'],
  search: ['Search the area for glinting clues · {interact} to examine', 'Search for glinting clues and tap Use'],
  gather: ['Walk over each one to collect it', 'Walk over each one to collect it'],
  escort: ['Lead the way to the marker', 'Lead the way to the marker'],
  follow: ['Keep up with your guide', 'Keep up with your guide'],
  dash: ['Push on through the danger · {dodge} to dodge', 'Push on through the danger'],
  hold: ['Keep them away until time runs out · strike to draw them off', 'Keep them away until time runs out'],
  escape: ['Run! Hold {sprint} to sprint · {dodge} slips past blows', 'Run! Push the stick far to sprint'],
  chase: ['Hold {sprint} and run them down', 'Push the stick far to sprint after them'],
  stealth: ['Stay out of sight and use cover · {interact} distracts watchers', 'Stay out of sight and use cover · Use distracts watchers'],
  survive: ['Keep out of the marked ground · {dodge} to dodge · green ground mends you', 'Keep out of the marked ground · green ground mends you'],
  haul: ['Stay close behind the load to keep it moving', 'Stay close behind the load to keep it moving'],
  defend: ['Guard your charge through every wave', 'Guard your charge through every wave'],
  command: ['Break each front · {interact} rallies your troops', 'Break each front · Use rallies your troops'],
  fly: ['Fly through the rings · {sprint} boost · {rise}/{sink} climb and dive', 'Fly through the rings'],
  bridge: ['Carry the bridge forward · hold {block} to brace against volleys', 'Carry on · hold Brace when arrows come'],
  arena: ['Defend the Oathgate · {aid} lends Light to allies', 'Defend the Oathgate'],
};

export class Hud {
  constructor(app) {
    this.app = app; this.root = $('hud'); this.cv = $('marks'); this.g = this.cv.getContext('2d'); this.subs = []; this.pt = {}; this.sum = { dealt: {}, took: {}, heal: {} };
    $('h-banner').addEventListener('animationend', e => { e.currentTarget.className = ''; }); $('h-call').addEventListener('animationend', e => { e.currentTarget.className = ''; });
    const q = s => this.root.querySelector(s);
    this.hp = q('.hp'); this.light = q('.light'); this.xp = q('.xp'); this.boss = q('.boss'); this.unity = q('.unity');
    $('d-next').onclick = () => this.advance(); $('d-text').onclick = () => this.advance();
    $('d-again').onclick = () => { if (this.later) this.release(); else if (this.said) this.speak(...this.said); };
    $('d-auto').onclick = () => { app.prefs.autoVoice = !app.prefs.autoVoice; app.sfx('ui'); app.applyPrefs(); this.syncVoiceUi(); };
    $('d-skip').onclick = () => { const m = this.m; if (!m?.ui) return; app.sfx('back'); this.carry = null; this.hush(); if (m.ui.kind === 'lines') { this.logLines(m.ui, m.ui.i); m.act('skip'); } else if (m.ui.kind === 'game') m.act('auto'); else if (m.ui.kind === 'hold') m.act('done'); };
    $('h-card').onclick = () => { $('h-card').hidden = true; };
  }
  resize() { const d = Math.min(devicePixelRatio || 1, 2); this.cv.width = innerWidth * d; this.cv.height = innerHeight * d; this.dpr = d; this.dock(); if (this.cardT > 0) this.band(); }
  /** Spoken lines run along the bottom. Anything taller takes the right edge of a wide screen. */
  dock() {
    const d = $('dlg'), k = d.hidden ? '' : d.dataset.kind, wide = innerWidth >= 640 && innerWidth / innerHeight > 1.15;
    const at = !k ? '' : wide && (k === 'choice' || k === 'debate' || k === 'game') ? 'side' : 'low';
    if (document.body.dataset.dock !== at) document.body.dataset.dock = at;
    const v = this.app.view; if (!v) return;
    // How much of the screen the dialogue covers, so the camera can frame around it.
    const r = at && $('d-box').getBoundingClientRect();
    v.cover = !r ? null : at === 'side' ? { x: clamp((innerWidth - r.left) / innerWidth, 0, 0.6), y: 0 } : { x: 0, y: clamp((innerHeight - r.top) / innerHeight, 0, 0.6) };
  }
  mount(m) {
    this.m = m; this.lineKey = null; this.sum = { dealt: {}, took: {}, heal: {} }; this.subs = []; this.log = []; this.ui = null; this.pend = null; this.vh = null; this.said = null; this.carry = null; this.carried = false; this.later = null; this.gap = 0; this.deferred = false; this.kitKey = ''; this.cardT = 0; $('h-card').hidden = true; $('h-feed').replaceChildren(); $('h-subs').replaceChildren(); $('h-banner').className = ''; $('h-call').className = '';
    const c = m.isArena ? null : m.C.index[m.at];
    setT($('h-ch'), c ? `${bookName(c.book)} · ${chLabel(c)}` : 'Endless defence');
    $('h-pips').replaceChildren(...m.beats.map(() => el('i')));
    this.root.hidden = false; this.resize(); this.syncUi();
  }
  unmount() { this.m = null; this.pend = null; this.vh = null; this.said = null; this.carry = null; this.later = null; this.curSub = null; this.subs = []; this.root.hidden = true; $('dlg').hidden = true; document.body.dataset.talk = ''; document.body.dataset.dock = ''; document.body.dataset.fight = ''; if (this.app.view) Object.assign(this.app.view, { cover: null, mood: 0, miming: false, voiceWho: null, voiceLevel: 0, voiceDone: false, lips: null, speech: null }); this.g.clearRect(0, 0, this.cv.width, this.cv.height); this.ui = null; this.holding = false; }
  k(a) { return keyName(this.app.prefs.keys[a]); }
  fmt(s) { return s.replace(/\{(\w+)\}/g, (_, a) => a === 'move' ? ['up', 'left', 'down', 'right'].map(x => this.k(x)).join('') : a === 'look' ? 'drag' : `[${this.k(a)}]`); }

  banner(eyebrow, title, sub = '', d = T.bannerSec) { const b = $('h-banner'); b.children[0].textContent = eyebrow; b.children[1].textContent = title; b.children[2].textContent = sub; b.style.setProperty('--d', d + 's'); b.className = ''; void b.offsetWidth; b.className = 'on'; }
  call(t, c = '#cfeaff') { const e = $('h-call'); e.textContent = t; e.style.color = c; e.className = ''; void e.offsetWidth; e.className = 'on'; }
  feed(t) { const f = $('h-feed'), li = el('li', { text: t }); f.append(li); while (f.children.length > 5) f.firstChild.remove(); setTimeout(() => li.remove(), 5000); }
  sub(who, text, d, voiced) { this.subs.push({ who, text, d: d || clamp(text.length * 0.06, 2.2, 7), voiced }); }
  /** Hands over the lines from the road that have not been heard yet. */
  owed() {
    const V = this.app.voice; if (!V?.live || !V.pack || !this.app.prefs.autoVoice) return [];
    const out = [], c = this.curSub;
    if (c?.voiced && speaking(c.vh)) { const h = handle(c.vh); if (!h.src || h.dur - (V.audio.ctx.currentTime - h.t) > T.owedMinSec) { out.push([c.who, c.text]); this.carry = c.vh; this.carried = true; } else V.stop(); }
    if (c?.voiced) { this.curSub = null; $('h-subs').replaceChildren(); }
    for (const s of this.subs) if (s.voiced && V.has(s.who, s.text)) out.push([s.who, s.text]);
    this.subs = this.subs.filter(s => !s.voiced);
    if (out.length > T.owedMax) { this.carry = null; this.carried = false; V.stop(); }
    return out;
  }

  // ------------------------------------------------------------ voices
  speak(who, text) {
    this.said = [who, text]; this.gap = 0;
    if (this.app.held) { this.deferred = true; this.vh = null; this.syncVoiceUi(); return null; }
    this.deferred = false;
    if (this.carried) { this.carried = false; const h = this.carry; this.carry = null; if (speaking(h) && handle(h).text === text) { this.vh = h; this.syncVoiceUi(); return h; } }
    if (speaking(this.carry)) { this.later = this.said; this.vh = this.carry; } else { this.carry = this.later = null; this.vh = this.app.voice?.say(who, text) || null; }
    this.syncVoiceUi(); return this.vh;
  }
  /** After an oath has been heard, the line that was waiting behind it appears. */
  release() {
    this.carry = null; const [w, t] = this.said, u = this.ui; this.speak(w, t);
    if (u?.kind === 'lines') { const [who] = u.lines[u.i]; $('d-who').textContent = who || ''; $('d-note').textContent = this.m.cast?.[who]?.note || ''; $('d-text').className = who ? '' : 'narr'; this.full = t; this.shown = t.length; this.drawText(); this.dock(); }
  }
  hush() { if (this.vh && handle(this.vh) === this.app.voice?.cur) this.app.voice.stop(); this.vh = null; this.said = null; this.later = null; }
  syncVoiceUi() {
    const on = !!this.vh && !!this.said, a = $('d-auto');
    $('d-again').hidden = !on; a.hidden = !on || (this.ui?.kind !== 'lines' && !this.pend);
    a.textContent = this.app.prefs.autoVoice ? 'Auto on' : 'Auto off'; a.setAttribute('aria-pressed', String(!!this.app.prefs.autoVoice));
    $('dlg').classList.toggle('voiced', on); $('dlg').classList.toggle('nosubs', on && !this.app.prefs.subs);
  }
  card(d) { const c = $('h-card'); c.children[0].textContent = d.cat || 'Lore'; c.children[1].textContent = d.title; c.children[2].textContent = d.text; c.hidden = false; this.cardT = clamp(d.text.length * 0.07, 6, 14); this.band(); }
  /** Marks where the top band of readouts ends on upright screens. */
  band() { const y = Math.max($('h-left').getBoundingClientRect().bottom, $('h-side').getBoundingClientRect().bottom); this.root.style.setProperty('--band', `${Math.round(y + 6)}px`); }

  event(e) {
    const m = this.m; if (!m) return;
    switch (e.type) {
      case 'hit': if (this.app.prefs.numbers && e.n > 0) { if (e.a.hero) this.count('took', e.n, '#ff7a7a'); else if (e.src?.hero) this.count('dealt', m.isArena ? Math.max(1, Math.round(e.n * m.norm)) : e.n, e.crit ? '#ffd860' : '#fff'); } break;
      case 'heal': if (e.a.hero && this.app.prefs.numbers && e.n > 0) this.count('heal', e.n, '#80ff90'); break;
      case 'riposte': this.call('Counter!', '#ffe080'); break;
      case 'fury': this.call('Fury unleashed', '#ff9070'); break;
      case 'raid': this.call(`${m.beat.target} in danger!`, '#ffb080'); break;
      case 'shelter': this.call({ Shelter: 'Sheltered', 'Draw their fire': 'Their eyes are on you', 'Catch the cart': 'Got hold of it', 'Hold firm': 'Held firm', 'Catch your breath': 'Breathe', 'Find footing': 'Footing found' }[e.what] || 'Steadied', '#8affc0'); break;
      case 'ring': if (e.clean) this.call('Clean pass', '#bfe6ff'); break;
      case 'lure': this.call(e.how === 'Illusion' ? 'An illusion draws their eyes' : e.how === 'Toss a stone' ? 'They turn toward the sound' : `${e.how.slice(5)} draws them off`, '#c8b8ff'); break;
      case 'slip': this.call('Nearly caught! Fall back', '#ff9070'); break;
      case 'parry': this.call('Parry!'); break; case 'perfect': this.call('Perfect dodge', '#9fd8ff'); break; case 'secondWind': this.call('Second wind', '#fff'); break;
      case 'refuse': if (e.why && this.time - (this.refT || 0) > 1) { this.refT = this.time; this.feed(e.why); } if (e.slot !== undefined) { const b = this.acts?.[e.slot]; if (b) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); } } break;
      case 'cast': this.feed(e.ab.name); break;
      case 'bark': for (const [w, t] of e.lines) { this.sub(w, t, 0, true); this.log.push([w, t]); } break;
      case 'beat': this.hintT = 9; this.beatSeen = e.i; if (e.beat.pov !== this.lastPov && this.lastPov) this.banner('Meanwhile', e.beat.pov, '', 2.2); this.lastPov = e.beat.pov; break;
      case 'play': if (e.beat.type === 'boss' || e.beat.type === 'duel') this.banner(e.beat.type === 'boss' ? 'Reckoning' : 'Duel', e.beat.foeName, '', 2.6); else if (e.beat.type === 'fight') this.call(e.beat.foeName, '#ffb0a0'); this.hintT = 9; break;
      case 'beatDone': this.feed(`+${T.xpBeat} experience`); break;
      case 'detail': this.card(e.d); this.feed(`Lore found · +${T.xpDetail}`); break;
      case 'virtue': { const v = VIRTUES.find(v => v.id === e.tone); if (v) this.feed(`${v.name} +1`); break; }
      case 'right': this.call('Well argued', '#ffe0a0'); break;
      case 'wrong': case 'miss': { const b = $('d-body'); b.classList.remove('miss'); void b.offsetWidth; b.classList.add('miss'); break; }
      case 'step': if (e.perfect) this.call('Perfect', '#ffe0a0'); break;
      case 'wave': if (e.hold) { this.banner('Hold the line', e.hold, `Guard ${m.beat.target}`, 2.6); break; } if (e.more) { this.call('More are coming', '#ffb0a0'); break; } this.banner(e.boss ? 'A champion approaches' : '', `Wave ${e.n}${e.of ? ' of ' + e.of : ''}`, '', 2.2); break;
      case 'squad': if (e.left) this.call(`Front broken · ${e.left} left`, '#ffe0a0'); break;
      case 'order': this.call('Rally!', '#ffd27a'); break;
      case 'oath': { const H = HERO[m.hero]; if (this.app.voice?.live && this.app.voice.has(m.who, e.words)) { this.vh = this.said = null; this.carry = this.app.voice.say(m.who, e.words); } this.banner(H.order, `${ORD[e.ideal] || ''} ${H.idealName || 'Ideal'}`, '“These Words are accepted.”', 4.5); break; }
      case 'volley': this.call('Volley! Brace!', '#ffb080'); break;
      case 'volleyHit': this.call(e.ok ? 'Braced' : 'The crew is hit', e.ok ? '#bfe6ff' : '#ff8070'); break;
      case 'noticed': this.call('Seen!', '#ffd060'); break;
      case 'pickup': if (e.kind === 'coin') this.feed(`+${T.spheresKill} spheres`); break;
      case 'respawn': this.call('Rise again'); break;
      case 'yield': this.call('The tide turns', '#ffe0a0'); break;
    }
  }

  // ------------------------------------------------------------ dialogue
  logLines(u, from, to = u.lines.length) { for (let i = Math.max(from, u.lead || 0); i < to; i++) this.log.push(u.lines[i]); if (this.log.length > 300) this.log.splice(0, 100); }
  advance() {
    const m = this.m, u = m?.ui;
    if (this.pend) { const f = this.pend; this.pend = null; this.hush(); f(); this.syncUi(); return; }
    if (!u || u.kind !== 'lines') return;
    if (this.shown < this.full.length) { this.shown = this.full.length; this.drawText(); return; }
    if (this.later) { this.release(); return; }
    this.logLines(u, u.i, u.i + 1); if (!this.vh) this.app.sfx('page'); this.hush(); m.act('next'); this.syncUi();
  }
  pick(i) {
    const m = this.m, u = m?.ui; if (!u || this.pend) return;
    if (u.kind !== 'choice' && u.kind !== 'debate') return;
    const o = u.options[i]; if (!o || u.tried?.includes(i)) return; this.log.push([m.who, o.text]);
    const go = () => { if (m.ui === u) m.act('pick', i); }, V = this.app.voice;
    // The hero says the chosen answer aloud before the reply comes.
    if (this.app.prefs.voiceChoices && V?.live && V.has(m.who, o.text)) {
      this.pend = go; $('dlg').dataset.kind = 'lines'; this.dock(); $('d-who').textContent = m.who; $('d-note').textContent = ''; $('d-count').textContent = '';
      $('d-body').replaceChildren(); $('d-text').hidden = false; $('d-text').className = ''; $('d-next').hidden = false; $('d-skip').hidden = true;
      this.full = o.text; this.shown = o.text.length; this.drawText(); this.lineT = 0; this.speak(m.who, o.text); this.dock(); if (o.reply && typeof o.reply === 'string') V.warm(u.who, o.reply); else if (o.reply?.[0]) V.warm(...o.reply[0]);
      return;
    }
    go(); this.syncUi();
  }
  syncUi() {
    const m = this.m, u = m?.ui || null, key = u ? (u.kind === 'lines' ? u.i : u.kind === 'debate' ? u.tried.length : 0) : 0;
    if (u === this.ui && key === this.uiKey) return;
    const fresh = u !== this.ui; this.ui = u; this.uiKey = key; this.pend = null; this.hush(); this.syncVoiceUi();
    const d = $('dlg'); d.hidden = !u; document.body.dataset.talk = u ? '1' : '';
    if (!u) { this.dock(); this.holding = false; this.app.uiClosed?.(); return; }
    if (this.curSub?.vh) { this.curSub = null; $('h-subs').replaceChildren(); }
    if (fresh) { this.app.uiOpened?.(); this.holding = false; }
    d.dataset.kind = u.kind; d.dataset.mode = u.mode || u.game || ''; this.dock();
    const who = $('d-who'), note = $('d-note'), count = $('d-count'), text = $('d-text'), body = $('d-body'), next = $('d-next'), skip = $('d-skip');
    body.replaceChildren(); next.hidden = u.kind !== 'lines'; skip.hidden = !(u.kind === 'lines' || u.kind === 'game' || u.kind === 'hold'); text.className = ''; text.hidden = false; count.textContent = ''; note.textContent = '';
    const name = n => { who.textContent = n || ''; note.textContent = m.cast?.[n]?.note || ''; };
    const say = (t, type = true) => { this.full = t; this.shown = type && !this.vh && this.app.prefs.textSpeed < 3 ? 0 : t.length; this.drawText(); };
    if (u.kind === 'lines') {
      const [w, t] = u.lines[u.i]; name(w); if (!w) text.className = 'narr'; count.textContent = u.lines.length > 1 ? `${u.i + 1} / ${u.lines.length}` : '';
      const clue = i => u.clue && i >= (u.lead || 0); this.speak(clue(u.i) ? '' : w, t); const nx = u.lines[u.i + 1]; if (nx) this.app.voice?.warm(clue(u.i + 1) ? '' : nx[0], nx[1]);
      skip.textContent = 'Skip'; skip.hidden = u.lines.length - u.i < 2; say(t); this.lineT = 0;
      if (this.later) { const h = handle(this.carry); name(h.who); text.className = ''; say(h.text, false); }
    } else if (u.kind === 'choice') {
      name(m.who); note.textContent = 'How do you answer?'; text.hidden = true; this.full = ''; this.shown = 0;
      u.options.forEach((o, i) => body.append(el('button', { class: 'opt', id: 'opt' + i, style: `--c:${TONE[o.tone]}`, onclick: () => this.pick(i) }, el('kbd', { text: i + 1 }), el('em', { text: o.tone }), el('span', { text: o.text }))));
    } else if (u.kind === 'debate') {
      name(u.who); count.textContent = `Exchange ${u.round + 1} / ${u.of}`; if (fresh) this.log.push([u.who, u.claim]);
      this.speak(u.who, u.reply ? u.reply : u.claim); say(u.reply ? u.reply : u.claim, true); if (u.reply) body.append(el('p', { class: 'dim', text: `“${u.claim}”` }));
      u.options.forEach((o, i) => body.append(el('button', { class: 'opt' + (u.tried.includes(i) ? ' wrong' : ''), id: 'opt' + i, disabled: u.tried.includes(i), onclick: () => this.pick(i) }, el('kbd', { text: i + 1 }), el('span', { text: o.text }))));
    } else if (u.kind === 'hold') {
      who.textContent = u.mode === 'oath' ? `The ${ORD[u.ideal] || ''} ${HERO[m.hero].idealName || 'Ideal'}` : (m.beat.npc ? `With ${m.beat.npc}` : 'A moment to breathe');
      if (u.mode === 'resolve') count.textContent = `${u.n + 1} / ${u.of}`;
      say(u.text, false); this.log.push(['', u.text]); skip.textContent = 'Continue without holding';
      const b = this.holdBtn = el('button', { class: 'holdbtn', id: 'hold', text: this.app.prefs.tapHold ? (u.mode === 'oath' ? 'Speak' : 'Continue') : u.mode === 'oath' ? 'Hold to speak' : 'Hold' });
      this.pressable(b, on => { if (this.app.prefs.tapHold) { if (on) this.autoHold = true; } else this.holding = on; });
      this.autoHold = false; body.append(b, el('p', { class: 'dim', text: this.app.input?.device === 'touch' ? '' : this.app.prefs.tapHold ? 'Press Space' : 'Hold Space or the button' }));
    } else if (u.kind === 'game') {
      who.textContent = SKILL[u.skill] || 'Challenge'; count.textContent = `Step ${u.n + 1} / ${u.of}`; say(u.text, false); skip.textContent = 'Skip step';
      if (u.game === 'timing' || u.game === 'hold') {
        this.zone = el('div', { class: 'zone' }); this.cur = el('div', { class: u.game === 'timing' ? 'cur' : 'fill' });
        const b = el('button', { class: 'primary', id: 'g-press', text: u.game === 'timing' ? 'Strike in the marked zone' : 'Hold, and release in the zone', style: 'touch-action:none' });
        this.pressable(b, on => this.gamePress(on)); body.append(el('div', { class: 'track' }, this.zone, this.cur), b);
      } else if (u.game === 'seq') {
        this.seqInfo = el('p', { class: 'dim', style: 'text-align:center;margin:0' }); this.dots = el('div', { class: 'seqdots' });
        this.seqB = SEQ.map(([g, c], i) => el('button', { id: 'seq' + i, style: `--c:${c}`, 'aria-label': `Glyph ${i + 1}`, text: g, onclick: () => { this.lit = i; this.litT = 0.2; m.act('pick', i); } }));
        body.append(this.seqInfo, el('div', { class: 'seq' }, this.seqB), this.dots);
      } else {
        const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none');
        const path = (pts, st) => { const p = document.createElementNS(ns, 'polyline'); p.setAttribute('points', pts.map(q => `${q.x * 100},${q.y * 100}`).join(' ')); p.setAttribute('style', st); p.setAttribute('vector-effect', 'non-scaling-stroke'); svg.append(p); return p; };
        path(u.pts, 'fill:none;stroke:#3a2a1a55;stroke-width:2;stroke-dasharray:6 6'); this.ink = path([], 'fill:none;stroke:#2a1a10;stroke-width:4;stroke-linecap:round');
        this.traceB = u.pts.map((q, i) => el('button', { id: 'tr' + i, style: `left:${q.x * 100}%;top:${q.y * 100}%`, text: i + 1, onclick: () => m.act('pick', i), onpointerenter: e => { if (e.buttons || e.pointerType === 'touch') m.act('pick', i); }, onpointerdown: e => { e.target.releasePointerCapture?.(e.pointerId); m.act('pick', i); } }));
        const tr = el('div', { class: 'trace' }, svg, this.traceB);
        tr.addEventListener('pointermove', e => { if (!e.buttons) return; const t = document.elementFromPoint(e.clientX, e.clientY); const i = this.traceB.indexOf(t); if (i >= 0) m.act('pick', i); });
        body.append(el('p', { class: 'dim', style: 'margin:0;text-align:center', text: 'Trace the points in order' }), tr);
      }
    }
    this.dock();
  }
  pressable(b, f) {
    let on = false; const set = v => { if (v !== on) { on = v; f(v); } };
    b.addEventListener('pointerdown', e => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* gone */ } set(true); });
    for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(t, () => set(false));
    b.addEventListener('click', e => { if (e.detail === 0) { set(true); set(false); } }); // keyboard activation
    b.addEventListener('contextmenu', e => e.preventDefault());
  }
  gamePress(on) {
    const m = this.m, u = m?.ui; if (u?.kind !== 'game') return;
    if (u.game === 'timing') { if (on) m.act('press'); }
    else if (u.game === 'hold') { if (this.app.prefs.tapHold) { if (on) m.act(u.on ? 'release' : 'press'); } else m.act(on ? 'press' : 'release'); }
  }
  drawText() { const t = $('d-text'), n = Math.floor(this.shown); if (n >= this.full.length) t.textContent = this.full; else t.replaceChildren(this.full.slice(0, n), el('span', { class: 'rest', text: this.full.slice(n) })); }
  /** Keyboard for the open dialogue. Returns true when consumed. */
  key(code, down) {
    const u = this.m?.ui; if (!u) return false; const go = code === 'Space' || code === 'Enter' || code === 'KeyE' || code === this.app.prefs.keys.interact;
    if (!down) { if (go) { this.holding = false; if (u.kind === 'game' && u.game === 'hold' && !this.app.prefs.tapHold) this.gamePress(false); } return false; }
    const n = /^Digit([1-5])$/.exec(code)?.[1] - 1;
    if (this.pend) { if (go) this.advance(); return go || n >= 0; }
    if (code === 'KeyR' && this.said && this.vh && u.kind !== 'game') { if (this.later) this.release(); else this.speak(...this.said); return true; }
    if (u.kind === 'lines' && go) { this.advance(); return true; }
    if ((u.kind === 'choice' || u.kind === 'debate') && n >= 0) { this.pick(n); return true; }
    if (u.kind === 'hold' && go) { if (this.app.prefs.tapHold) this.autoHold = true; else this.holding = true; return true; }
    if (u.kind === 'game') {
      if (go && (u.game === 'timing' || u.game === 'hold')) { this.gamePress(true); return true; }
      if (go && u.game === 'trace') { this.m.act('pick', u.pos); return true; }
      if (u.game === 'seq' && n >= 0 && n < 4) { this.seqB[n].click(); return true; }
    }
    return false;
  }
  /** A line with nothing to say aloud, such as a pause, in a chapter that is otherwise spoken. */
  wordless(u) { const V = this.app.voice, [w, t] = u.lines[u.i]; return !!V?.live && !!V.pack && !V.clip(u.clue && u.i >= (u.lead || 0) ? '' : w, t); }
  stepUi(dt) {
    const m = this.m, u = m.ui; if (!u) return;
    if (this.deferred) { this.deferred = false; if (this.said) { this.speak(...this.said); if (this.vh) { this.shown = this.full.length; this.drawText(); } } }
    if (this.later && !speaking(this.carry)) this.release();
    if (this.vh && !speaking(this.vh)) {
      this.gap += dt; $('dlg').classList.remove('talking');
      if (this.pend) { if (this.gap > T.voiceGapSec * 0.6) this.advance(); return; }
      if (heard(this.vh)) { if (u.kind === 'lines' && this.app.prefs.autoVoice && this.gap > T.voiceGapSec) this.advance(); return; }
      this.vh = null; this.syncVoiceUi();
    } else if (this.vh) { $('dlg').classList.add('talking'); return; }
    $('dlg').classList.remove('talking');
    if (this.shown < this.full.length) { const before = Math.floor(this.shown); this.shown = Math.min(this.full.length, this.shown + dt * T.textCharsPerSec * [0.6, 1, 2][this.app.prefs.textSpeed]); if (Math.floor(this.shown) !== before) this.drawText(); }
    else if (u.kind === 'lines' && (this.app.prefs.autoText || (this.app.prefs.autoVoice && (u.i < (u.lead || 0) || this.wordless(u))))) { this.lineT += dt; if (this.lineT > 1.2 + this.full.length * 0.035) this.advance(); }
    if (u.kind === 'hold') { setV(this.holdBtn, u.t / u.need); if (this.holding || this.autoHold) m.act('hold', dt); else if (u.t > 0) m.act('release', dt); }
    if (u.kind === 'game') {
      if (u.win) { this.zone.style.left = `${(u.zone - u.win) * 100}%`; this.zone.style.width = `${u.win * 200}%`; if (u.game === 'timing') this.cur.style.left = `${u.pos * 100}%`; else this.cur.style.width = `${Math.min(1, u.fill) * 100}%`; }
      if (u.game === 'seq') {
        this.litT -= dt; let lit = this.litT > 0 ? this.lit : -1; const total = u.seq.length * 0.55;
        if (u.show > 0) { const e = total - u.show; lit = e >= 0 && e % 0.55 < 0.42 ? u.seq[Math.floor(e / 0.55)] : -1; }
        this.seqB.forEach((b, i) => b.classList.toggle('lit', i === lit)); setT(this.seqInfo, u.show > 0 ? 'Watch the pattern…' : 'Repeat the pattern'); setT(this.dots, u.seq.map((_, i) => (i < u.pos ? '◆' : '◇')).join(''));
      }
      if (u.game === 'trace') { this.traceB.forEach((b, i) => { b.className = i < u.pos ? 'got' : i === u.pos ? 'nx' : ''; }); this.ink.setAttribute('points', u.pts.slice(0, u.pos).map(q => `${q.x * 100},${q.y * 100}`).join(' ')); }
    }
  }

  // ------------------------------------------------------------ frame
  buildActs() {
    const S = this.m.w.S, key = S.kit.map(a => a.id).join() + JSON.stringify(this.app.prefs.keys) + this.m.isArena; if (key === this.kitKey) return; this.kitKey = key;
    const mk = (a, g, label, c, title, sm) => { const b = el('button', { class: 'act' + (sm ? ' sm' : ''), style: c ? `--c:${c}` : '', title, tabindex: -1, onpointerdown: e => { e.preventDefault(); this.app.input.set('hud', a, true); setTimeout(() => this.app.input.set('hud', a, false), 60); } }, el('kbd', { text: this.k(a) }), el('span', { class: 'g', text: g }), el('span', { text: label }), el('i')); return b; };
    this.acts = S.kit.map((A, i) => mk('a' + i, GLYPH[A.kind] || '✦', A.name, A.color, `${A.name}${A.surge ? ' · ' + A.surge : ''}\n${A.desc}\n${A.cost} Stormlight · ${A.cd}s`));
    this.tonicB = mk('tonic', '⚱', '3', '#ff8090', 'Drink a tonic', true); this.dodgeB = mk('dodge', '»', 'Dodge', null, 'Dodge', true);
    $('h-acts').replaceChildren(...this.acts, this.dodgeB, this.tonicB);
    const tb = this.app.touch?.els; if (tb) S.kit.forEach((A, i) => { tb['a' + i].firstChild.textContent = A.name; tb['a' + i].style.setProperty('--c', A.color); tb['a' + i].setAttribute('aria-label', A.name); });
  }
  update(dt) {
    const m = this.m; if (!m) return; this.time = (this.time || 0) + dt;
    this.syncUi(); this.stepUi(dt); this.syncUi();
    const w = m.w, p = w.p, S = w.S, b = m.beat, g = m.g || {}, app = this.app;
    this.buildActs();
    setT($('h-goal'), m.isArena ? 'Hold the Oathgate' : b?.obj || 'Chapter complete'); setT($('h-status'), m.status());
    [...$('h-pips').children].forEach((e, i) => { const c = i < m.i ? 'd' : i === m.i ? 'c' : ''; if (e.className !== c) e.className = c; });
    setT($('h-lore'), m.isArena ? `Score ${m.score.toLocaleString()}` : `◇ Lore ${m.found.size} / ${(m.ch.details || []).length}`);
    setT($('h-name'), p.pov); const H = HERO[m.hero];
    setT($('h-lvl'), `Lv ${S.level}${S.ideal ? ` · ${H.idealName || 'Ideal'} ${S.ideal}` : ''}`);
    setV(this.hp, p.hp / p.maxHp); setT($('h-hp'), `${Math.ceil(p.hp)} / ${p.maxHp}`); setV(this.light, p.light / p.maxLight); setT($('h-light'), `${Math.floor(p.light)}`);
    if ((this.slowT = (this.slowT || 0) - dt) <= 0) { this.slowT = 0.5; const hs = heroState(app.save, m.C, m.hero, m.isArena ? m.C.index.length - 1 : m.at); setV(this.xp, (hs.xp - hs.prev) / (hs.next - hs.prev)); $('h-sheet').classList.toggle('dot', hs.points > 0 || hs.tPoints > 0); }
    const boss = g.boss && !g.boss.dead && m.phase === 'play' ? g.boss : null; $('h-boss').hidden = !boss; if (boss) { setT($('h-bossname'), boss.name); setV(this.boss, boss.hp / boss.maxHp); }
    const fight = m.phase === 'play' && (m.isArena || COMBAT.has(b.type) || g.spar || (b.type === 'escape' && b.foe && !g.hunters));
    $('h-acts').hidden = !fight; $('h-me').classList.toggle('calm', !fight); if (document.body.dataset.fight !== (fight ? '1' : '')) document.body.dataset.fight = fight ? '1' : '';
    const tb = app.touch?.els;
    S.kit.forEach((A, i) => { const v = p.cds[i] / (A.cd * S.cdr), poor = p.light < A.cost; setV(this.acts[i], v); this.acts[i].classList.toggle('poor', poor); if (tb) { setV(tb['a' + i], v); tb['a' + i].classList.toggle('poor', poor); } });
    setV(this.dodgeB, p.dodgeCd / (T.dodgeSec + T.dodgeCooldownSec)); setT(this.tonicB.children[2], `× ${p.tonics}`); if (tb) setT(tb.tonic.firstChild, `✚ ${p.tonics}`);
    const f = m.focus(), touch = app.input?.device === 'touch';
    const pr = $('h-prompt'); pr.hidden = !f;
    if (f) { const label = f.kind === 'goal' ? (g.npc ? `Speak with ${b.npc}` : b.obj) : f.kind === 'clue' ? `Examine ${f.o.name}` : f.kind === 'lure' ? m.lureName() : `◇ ${f.o.title}`; const k = touch + label; if (pr._k !== k) { pr._k = k; pr.replaceChildren(...(touch ? [] : [el('kbd', { text: this.k('interact') }), ' ']), label); } }
    app.touch?.mode(fight ? 'fight' : p.mode === 'carry' ? 'carry' : p.mode === 'fly' ? 'fly' : b?.type === 'survive' || ((b?.type === 'escape' && !g.calm || b?.type === 'chase' && g.haz) && m.phase === 'play') ? 'evade' : 'walk', !!f || (b?.type === 'command' && m.phase === 'play'));
    if (app.input) app.input.fighting = !!fight;
    // hints
    this.hintT = (this.hintT || 0) - dt; let hint = '';
    if (app.prefs.hints && (m.phase === 'go' || m.phase === 'play')) {
      const type = m.phase === 'go' ? 'go' : g.spar || b.type === 'duel' || b.type === 'boss' ? 'fight' : g.guide || g.how === 'follow' ? 'follow' : g.cart ? 'haul' : g.dash || (g.how === 'reach' && g.haz) ? 'dash' : g.holdFor ? 'hold' : g.calm || g.how === 'reach' ? 'explore' : b.type, H2 = HINTS[type];
      const seen = (app.prefs.seen[type] || 0); if (this.hintFor !== type) { this.hintFor = type; app.prefs.seen[type] = seen + 1; }
      if (H2 && ((this.hintT > 0 && seen < 4) || m.idleT > 12 || m.fails > 0 && g.t < 8)) hint = touch ? H2[1] : this.fmt(H2[0]);
      if (fight && p.riposte > 0 && (app.prefs.seen.counter || 0) < 4) { if (!this.countering) app.prefs.seen.counter = (app.prefs.seen.counter || 0) + 1; hint = HINTS.counter[0]; }
      this.countering = p.riposte > 0;
      if (m.phase === 'play' && g.t > T.hintAfterSec && !m.isArena && !COMBAT.has(b.type) && g.t < T.hintAfterSec + 8) hint = 'Stuck? You can skip any objective from the pause menu.';
    }
    setT($('h-hint'), hint);
    const al = $('h-alert'); al.hidden = !(b?.type === 'stealth' && g.alert > 0.02 && m.phase === 'play'); if (!al.hidden) setV(al, g.alert);
    // subtitles
    if (!m.ui) {
      const c = this.curSub;
      if (!c && this.subs.length && !speaking(this.carry)) {
        const s = this.curSub = this.subs.shift(); if (s.voiced) s.vh = app.voice?.say(s.who, s.text) || null;
        $('h-subs').replaceChildren(...(s.vh && !app.prefs.subs ? [] : [subLine(s)]));
      } else if (c) {
        if (c.vh && speaking(c.vh)) c.d = T.voiceGapSec * 0.7;
        else if (c.vh && !heard(c.vh)) { c.vh = null; $('h-subs').replaceChildren(subLine(c)); }
        if ((c.d -= dt) <= 0) { this.curSub = null; $('h-subs').replaceChildren(); }
      }
    }
    if (app.view) {
      const v = app.view, u = m.ui, oath = speaking(this.carry), sub = u ? null : this.curSub;
      v.voiceWho = this.pend || oath ? m.who : sub?.voiced ? sub.who : null;
      v.voiceDone = !!this.vh && heard(this.vh) && !speaking(this.vh); v.voiceLevel = app.voice?.level() || 0;
      v.lips = app.voice ? app.voice.lips(v.lips || [0, 0.5]) : v.lips; v.speech = app.voice?.speech() || null;
      // Who is saying what, so faces can follow.
      let who = '', line = '', vh = this.vh;
      if (oath) { who = m.who; line = handle(this.carry).text; vh = this.carry; }
      else if (this.pend) [who, line] = this.said;
      else if (u?.kind === 'lines') { if (!u.clue || u.i < (u.lead || 0)) [who, line] = u.lines[u.i] || ['', '']; }
      else if (u?.kind === 'debate') { who = u.who; line = this.full; }
      else if (sub?.voiced) ({ who, text: line, vh } = sub);
      const key = who + line, pk = app.voice?.pack || null;
      if (key !== this.lineKey || pk !== this.moodPack) {
        if (key !== this.lineKey) this.mimeT = 0; this.lineKey = key; this.moodPack = pk;
        v.line = line; v.mood = line ? app.voice?.clip(who, line)?.mood || guessMood(line) : 0;
      }
      this.mimeT += dt; v.miming = !!who && !vh && this.mimeT < line.length / T.mimeCharsPerSec;
    }
    if (this.cardT > 0 && (this.cardT -= dt) <= 0) $('h-card').hidden = true;
    this.draw(dt);
  }
  net(status, n, unity, surge, peers) {
    const e = $('h-net'); e.className = (status === 'live' ? 'live' : '') + (surge ? ' surge' : '');
    setT($('h-netst'), status === 'live' ? `Live · ${n + 1}` : status === 'joining' || status === 'retrying' ? 'Connecting…' : 'Solo');
    setV(this.unity, surge ? 1 : unity / 100); setT($('h-unity'), surge ? 'United!' : `Unity ${Math.floor(unity)}%`);
    const key = peers.map(p => p.id + p.where).join('|'); if (key === this.peerKey) return; this.peerKey = key;
    $('h-peers').replaceChildren(...peers.slice(0, 7).map(p => el('li', { style: `--c:${p.color}` }, p.join ? el('button', { onclick: p.join, text: `Join ${p.name} · ${p.where}` }) : `${p.name} · ${p.where}`)));
  }

  /** Markers over the world are shapes only. Their names and distances are read in the objective panel. */
  draw(dt) {
    const g = this.g, v = this.app.view, m = this.m, W = innerWidth, H = innerHeight, pt = this.pt; g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); g.clearRect(0, 0, W, H);
    this.tally(dt);
    if (!v.W || v.loading || this.app.hideMarks) return;
    const w = m.w, p = w.p, u = this.app.prefs.scale || 1; let way = null;
    g.lineJoin = 'round';
    const ink = c => { g.fillStyle = c; g.strokeStyle = '#000b'; g.lineWidth = 3; g.stroke(); g.fill(); };
    const diamond = (x, y, r, c) => { g.beginPath(); g.moveTo(x, y - r); g.lineTo(x + r * 0.75, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.75, y); g.closePath(); ink(c); };
    const ring = (x, y, r, c) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.strokeStyle = '#000a'; g.lineWidth = 5; g.stroke(); g.strokeStyle = c; g.lineWidth = 2.5; g.stroke(); };
    const chevron = (x, y, r, c) => { g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x, y - r * 0.4); g.lineTo(x + r, y - r); g.lineTo(x, y + r * 0.5); g.closePath(); ink(c); };
    const spike = (x, y, r, c) => { g.beginPath(); for (let i = 0; i < 16; i++) { const a = i * Math.PI / 8, k = i % 2 ? r * 0.5 : r; g.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); } g.closePath(); ink(c); };
    const gauge = (x, y, r, k, c) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fillStyle = '#0009'; g.fill(); g.beginPath(); g.moveTo(x, y); g.arc(x, y, r - 1, -Math.PI / 2, -Math.PI / 2 + k * Math.PI * 2); g.closePath(); g.fillStyle = c; g.fill(); ring(x, y, r, c); };
    if (!m.ui) {
      let near = null;
      for (const a of w.actors) {
        if (a.dead || a.hidden || a.hero || a.decoy) continue; const b = v.bodies.get(a); if (!b) continue; const d = dist(a, p), top = b.root.position.y + b.height + 0.35;
        if (a.npc) { if (a.extra || (a.temp && !m.g?.marks?.some(k => k.ref === a)) || m.g?.party?.includes(a) && m.phase === 'play') continue; if (d < 12 && a.name !== m.g?.marks?.[0]?.label) { v.project(a.x, top, a.z, pt); if (pt.on) { g.globalAlpha = clamp((12 - d) / 4, 0, 0.85); ring(pt.x, pt.y, 4 * u, '#e8dcc0'); g.globalAlpha = 1; if (d < 7 && (!near || d < near.r)) near = { r: d, t: a.name, c: '#e8dcc0' }; } } continue; }
        if (a.watcher) { v.project(a.x, top, a.z, pt); if (pt.on && a.lured > 0) { ring(pt.x, pt.y - 6, 7 * u, '#c8b8ff'); continue; } if (pt.on && m.g.alert > 0 && (a.sees || !m.g.seen)) gauge(pt.x, pt.y - 6, 9 * u, clamp(m.g.alert, 0, 1), m.g.alert > 0.6 ? '#ff6040' : '#ffd060'); continue; }
        v.project(a.x, top, a.z, pt);
        if (a.hunter && !pt.on && d < 16) { this.edge(a, '#ff5040', true); continue; }
        if (a.hunter) { if (a.st === 'windup') spike(pt.x, pt.y - 16, 13 * u, '#ff6040'); continue; }
        if (a.team === 1 && a.st === 'windup' && (a.tgt === p || a.strikeMe)) {
          if (pt.on) { if (a.mv === 'swing' || !a.mv) chevron(pt.x, pt.y - 12, 11 * u, '#ffd060'); else spike(pt.x, pt.y - 16, 13 * u, '#ff6040'); }
          else this.edge(a, '#ff5040', true);
        }
        if (!pt.on || a.boss && m.g?.boss === a || (a.hp >= a.maxHp && !a.objective) || d > 40) continue;
        const bw = 54; g.fillStyle = '#000a'; g.fillRect(pt.x - bw / 2 - 1, pt.y - 1, bw + 2, 7); g.fillStyle = a.team === 1 ? '#e0503c' : '#60c080'; g.fillRect(pt.x - bw / 2, pt.y, bw * clamp(a.hp / a.maxHp, 0, 1), 5);
        if (a.mark > 0) ring(pt.x + bw / 2 + 9, pt.y + 2, 4, '#ff9ad0');
      }
      for (const d of m.details) { if (m.found.has(d.k)) continue; const r = dist(d, p); if (r < 16 && r > 2) { v.project(d.x, 1.3, d.z, pt); if (pt.on) { g.globalAlpha = clamp((16 - r) / 5, 0, 0.9); diamond(pt.x, pt.y, 6, '#ffd890'); g.globalAlpha = 1; } } }
      for (const k of m.g?.marks || []) {
        const o = k.ref || k; if (o.x === undefined) continue; const r = dist(o, p);
        if (k.kind === 'clue' && r > T.searchRevealRange && m.g.t < 25 && !m.quick) { continue; }
        const c = MARKC[k.kind] || '#fff';
        const b = k.ref ? v.bodies.get(k.ref) : m.g.npc === m.g.at ? v.bodies.get(m.g.npc) : null;
        if (!way || r < way.r) way = { r, c, t: k.label || '' };
        v.project(o.x, (k.y ?? (b ? b.root.position.y + b.height : 1.6)) + 0.6, o.z, pt);
        if (pt.on) { if (k.kind === 'via') chevron(pt.x, pt.y, 11 * u, c); else diamond(pt.x, pt.y, 10 * u, c); } else this.edge(o, c);
      }
      // a soft compass toward hidden clues
      if (m.beat?.type === 'search' && m.phase === 'play' && m.g.t < 25) { const hid = m.g.items.filter(i => !i.got); if (hid.length && hid.every(i => dist(i, p) > T.searchRevealRange)) { const n = hid.sort((a, b) => dist(a, p) - dist(b, p))[0]; this.edge(n, '#8ad0ff88', false, true); } }
      for (const b of v.peers.values()) { v.project(b.pos.x, b.pos.y + b.height + 0.4, b.pos.z, pt); if (pt.on) { const c = HERO[b.s.hero]?.color || '#fff'; ring(pt.x, pt.y, 7, c); diamond(pt.x, pt.y, 4, c); } }
      if (way) { const st = $('h-status').textContent, said = st + ' ' + (m.beat?.obj || ''); way.text = [way.t && !said.includes(way.t) ? way.t : '', /^\d+ m$/.test(st) ? '' : `${Math.round(way.r)} m`].filter(Boolean).join(' · '); }
      else if (near) way = { c: near.c, text: near.t };
    }
    const e = $('h-way'); setT(e, way?.text || ''); if (way && e._c !== way.c) { e._c = way.c; e.style.setProperty('--c', way.c); }
  }
  /** Damage dealt and taken, summed at the edges of the screen. */
  count(k, n, c) { const s = this.sum[k]; if (!(s.t > 0)) { s.n = 0; s.hits = 0; } s.n += n; s.hits++; s.t = T.tallySec; s.c = c; s.pop = true; }
  tally(dt) {
    for (const k of ['dealt', 'took', 'heal']) { const s = this.sum[k]; if (s.t > 0) s.t -= dt; }
    const D = this.sum.dealt, A = this.sum.took, G = this.sum.heal, de = $('h-dealt'), te = $('h-took');
    const dk = D.t > 0 ? `${D.n}|${D.hits}|${D.c}` : '';
    if (de._k !== dk) { de._k = dk; de.style.color = D.c; de.replaceChildren(...(dk ? [String(D.n), el('small', { text: D.hits > 1 ? `${D.hits} hits` : 'damage' })] : [])); }
    const hurt = A.t > 0 && (!(G.t > 0) || A.t >= G.t) ? A : G.t > 0 ? G : null, tk = hurt ? (hurt === A ? '−' : '+') + hurt.n : '';
    if (te._t !== tk) { setT(te, tk); if (hurt) te.style.color = hurt.c; }
    for (const [s, e] of [[D, de], [A, te], [G, te]]) if (s.pop) { s.pop = false; e.classList.remove('pop'); void e.offsetWidth; e.classList.add('pop'); }
  }
  edge(o, c, threat, force) {
    const g = this.g, p = this.m.w.p, yaw = this.app.view.cam.yaw, a = Math.atan2(o.x - p.x, o.z - p.z) - yaw, W = innerWidth, H = innerHeight;
    const R = Math.min(W, H) * (threat ? 0.22 : force ? 0.3 : 0.42), x = W / 2 - Math.sin(a) * R * (threat || force ? 1 : W / Math.min(W, H) * 0.9), y = H / 2 - Math.cos(a) * R;
    g.save(); g.translate(x, y); g.rotate(-a); g.beginPath(); g.moveTo(0, -12); g.lineTo(10, 8); g.lineTo(0, 3); g.lineTo(-10, 8); g.closePath(); g.fillStyle = c; g.strokeStyle = '#000a'; g.lineWidth = 2; g.stroke(); g.fill(); g.restore();
  }
}

export const CARE = () => [el('p', { text: 'This chapter touches on despair and thoughts of suicide. It is handled with care, and you can skip it.' }),
  el('p', {}, 'If you are struggling, support is available. In the US and Canada, call or text 988, or text HOME to 741741. Elsewhere, ', el('a', { href: 'https://www.iasp.info/suicidalthoughts/', target: '_blank', rel: 'noopener', text: 'find a helpline near you' }), '.')];
