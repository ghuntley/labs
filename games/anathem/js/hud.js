// Everything drawn over the 3D view.
import { T } from '../core/tuning.js';
import { PARTS, CHAPTERS } from '../core/story.js';
import { TURN, MAIN, DECK } from '../core/deck.js';
import { FACTIONS, RHETOR, INCANTER } from '../core/powers.js';
import { PH } from '../core/arena.js';
import { nameOf, shortName, CAST } from '../core/cast.js';
import { rank } from '../core/save.js';
import { clamp } from '../core/util.js';
import { Board } from './board.js';
import { layoutFor } from '../core/device.js';
import { speakerName, pieces, captions } from '../core/script.js';

const $ = id => document.getElementById(id);
export const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const gradeEl = g => { const s = el('span', 'grade'); s.setAttribute('aria-label', `${g} of 3`); for (let i = 0; i < 3; i++) s.append(el(i < g ? 'span' : 'i', '', '◆')); return s; };
const set = (e, t) => { if (typeof e === 'string') e = $(e); if (e.textContent !== t) e.textContent = t; };
const bar = (e, v) => (typeof e === 'string' ? $(e) : e).style.setProperty('--v', clamp(v, 0, 1).toFixed(3));
const show = (e, on) => { if (typeof e === 'string') e = $(e); if (e.hidden === !!on) e.hidden = !on; };
const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII', 'XIV'];
export const partName = n => (n === 14 ? 'Calca' : `Part ${ROMAN[n]} · ${PARTS[n - 1].title}`);

export function setLayout(w, h) { const b = document.body, l = layoutFor(w, h); if (b.dataset.lay !== l) b.dataset.lay = l; b.toggleAttribute('data-big', w >= 700); return l; }
const flag = (e, k, on) => { if (e.classList.contains(k) !== !!on) e.classList.toggle(k, !!on); };
const home = (e, parent, before = null) => { if (e.parentNode !== parent) parent.insertBefore(e, before); };

export function factionCard(f, onPick, { full = true, arena = false } = {}) {
  const F = FACTIONS[f], b = el('button', 'fcard'); b.style.setProperty('--c', F.color); b.dataset.f = f; b.id = (arena ? 'side-' : 'pick-') + F.key;
  const ul = el('ul'); for (const p of F.powers) { const li = el('li'); li.append(el('b', '', p.name + '. '), p.world); if (full || arena) li.append(el('br'), el('small', '', 'In Dialog: ' + p.dialog)); ul.append(li); }
  const h = el('span', 'row'); h.append(el('span', 'g', F.glyph), el('b', '', F.plural)); b.append(h, el('span', 'lbl', F.school), el('em', '', F.creed));
  if (full) b.append(el('small', '', F.lore)); b.append(ul); b.onclick = () => onPick(f); return b;
}

const HOW = {
  course: ['Run through each ring of light.', 'Run through each ring of light.'],
  stealth: ['Keep out of the watchers\' cones of sight. Hold {sprint} to sneak.', 'Keep out of the watchers\' cones. Tap Sneak to move quietly.'],
  gather: ['Pick things up by walking over them, then carry them to the blue ring.', 'Walk over things to pick them up, then carry them to the blue ring.'],
  vlor: ['When a side flares, press ← or → just as the ring closes.', 'When a side flares, tap it just as the ring closes.'],
};

export class Hud {
  constructor(view, input, hooks) {
    this.view = view; this.input = input; this.hooks = hooks; this.root = $('hud'); this.cv = $('marks'); this.x = this.cv.getContext('2d'); this.board = new Board();
    this.pops = []; this.feeds = []; this.o = {}; this.hints = []; this.lay = 'wide'; this.layKey = '';
    // A tap on the touch pad must not also press the button that appears beneath it.
    $('rnext').onclick = e => { if (e.detail && performance.now() - (this.input.padAt || -1e9) < T.readerGuardS * 1000) return; this.advance(); }; $('qnext').onclick = () => this.advance();
    $('prompt').onclick = () => { this.input.edge.act = true; $('prompt').blur(); };
    for (const b of document.querySelectorAll('#vlor button')) { b.onpointerdown = e => { e.preventDefault(); this.g?.P?.input(+b.dataset.side); }; b.onclick = e => { if (e.detail === 0) this.g?.P?.input(+b.dataset.side); }; }
    this.opts = [0, 1, 2].map(i => { const b = el('button'); b.append(el('kbd', '', String(i + 1)), el('span')); b.onclick = () => this.g?.answer(i); $('qopts').append(b); return b; });
    this.recall = el('div'); this.recall.id = 'recall'; this.recall.hidden = true; $('qopts').before(this.recall);
    this.recallBtn = el('button', '', 'Recall what your side read'); this.recallBtn.id = 'recallbtn'; this.recallBtn.onclick = () => { this.recallOn = !this.recallOn; }; $('qopts').after(this.recallBtn);
  }
  get touch() { return this.input.device === 'touch'; }
  k(a) { return this.input.label(a); }
  resize(w, h) { const d = Math.min(devicePixelRatio || 1, 2); this.w = w; this.h = h; this.dpr = d; this.cv.width = w * d; this.cv.height = h * d; this.lay = setLayout(w, h); this.layKey = ''; if (this.line) { this.caps = this.captionsOf(this.line); this.cap = null; } if (this.g) this.arrange(this.g); }
  captionsOf(c) { return captions(c.text, this.lay === 'wide' ? 110 : 72); }

  reset(g) {
    this.g = g; this.pops = []; $('pops').replaceChildren(); this.hints = []; this.layKey = ''; this.aimed = null; this.view.cover = null; this.feeds = []; $('feed').replaceChildren(); this.shown = 0; this.rshown = 0; this.qkey = ''; this.pf = -1; this.focusI = -1; this.recallOn = false; this.taught = this.taught || {};
    for (const id of ['card', 'reader', 'ask', 'vlor', 'prompt', 'emotes', 'subs']) show(id, false);
    this.line = null; this.lit = [];
    for (const id of ['banner', 'toast', 'hint', 'alert']) $(id).classList.remove('on', 'out');
    this.root.classList.remove('loose', 'docked', 'roam', 'roomy', 'picking', 'busy', 'talking');
    this.board.close(); this.bT = this.tT = this.hT = 0; this.toasts = []; this.count = null;
    this.root.dataset.mode = g.mode; for (const k in this.root.dataset) if (k !== 'mode') delete this.root.dataset[k];
    show('b-journal', g.mode === 'chapter'); show('b-emote', false); $('roster').replaceChildren(); set('tally', ''); this.rkey = '';
    if (g.mode === 'chapter') { set('kicker', partName(g.ch.part)); set('ctitle', g.ch.title); set('myname', 'You'); if (!g.resumed) this.onPhase(g, 'intro'); }
    else { set('kicker', 'The Periklyne'); set('ctitle', 'Rhetors v Incanters'); }
    set('rnext', g.mode === 'arena' ? 'Close' : 'Continue');
  }
  clear() { this.x.setTransform(1, 0, 0, 1, 0, 0); this.x.clearRect(0, 0, this.cv.width, this.cv.height); }

  feed(t, c) { const d = el('div', '', t); if (c) d.style.color = c; $('feed').prepend(d); this.feeds.push({ d, t: 4 }); while (this.feeds.length > 4) this.feeds.shift().d.remove(); }
  flash(id, on) { const e = $(id); e.classList.remove('out'); if (on && e.classList.contains('on')) { e.classList.remove('on'); void e.offsetWidth; } e.classList.toggle('on', on); }
  fade(id, t) { const e = $(id); flag(e, 'on', t > 0); flag(e, 'out', t > 0 && t < 0.4); }
  banner(k, t, s = '', dur = 2.6) { set('bkicker', k); set('btitle', t); set('bsub', s); this.flash('banner', true); this.bT = dur + 0.4; }
  toast(k, t, s) { this.toasts.push([k, t, s]); }
  // Hints wait their turn, and wait while a banner holds the same edge.
  hint(t, dur = 5) { if (!this.hooks.hints() || this.hints.some(h => h[0] === t)) return; this.hints.push([t, dur]); }
  teach(id, keys, touch, dur) { if (this.taught[id]) return; this.taught[id] = 1; this.hint(this.fill(this.touch ? touch : keys), dur); }
  fill(s) { return s.replace(/\{(\w+)\}/g, (_, a) => this.k(a)); }
  // Points earned rise beside the score.
  pop(t, c = '#ffd890', n = 0) {
    const last = this.pops[this.pops.length - 1];
    if (n && last?.n && last.a < 0.8) { last.n += n; last.a = 0; last.e.textContent = '+' + last.n; return; }
    for (const p of this.pops) p.e.remove();
    const e = el('i', '', t); e.style.color = c; $('pops').append(e); this.pops = [{ e, n, a: 0 }];
  }

  advance() { const g = this.g; if (!g) return; if (g.mode === 'chapter' && g.phT < 0.25 && !g.reading) return; g.next(); }

  // The words scroll if they must; the buttons stay in reach.
  card(cls, ...kids) {
    const c = $('card'), body = el('div', 'scroll'); kids = kids.filter(Boolean); const foot = kids[kids.length - 1]?.classList.contains('row') ? kids.pop() : null;
    c.className = 'sheet ' + cls; body.append(...kids); c.replaceChildren(...[body, foot].filter(Boolean)); c.hidden = false; body.scrollTop = 0; return c;
  }
  go(label, f, id = 'next', primary = true) { const b = el('button', primary ? 'primary' : '', label); b.id = id; if (primary && !this.touch) b.append(el('kbd', '', 'Enter')); b.onclick = f || (() => this.advance()); return b; }
  row(...k) { const r = el('div', 'row'); r.append(...k.filter(Boolean)); return r; }

  onPhase(g, ph) {
    show('card', false); show('ask', ph === 'dialog'); show('vlor', false); this.root.classList.toggle('quiet', ['intro', 'brief', 'choose', 'outro', 'done'].includes(ph));
    if (ph !== 'praxis') this.board.close();
    if (ph !== 'study') { this.toasts = []; this.tT = 0; this.hints = []; this.hT = 0; this.fade('hint', 0); this.fade('toast', 0); }
    const ch = g.ch;
    if (ph === 'intro') {
      const first = PARTS[ch.part - 1].first === ch.id;
      let epi = null; if (ch.epi) { epi = el('div', 'epi'); epi.append(el('b', '', ch.epi[0] + '. '), ch.epi[1]); }
      this.card('low', el('div', 'lbl', partName(ch.part) + ` · ${ch.id + 1} of ${CHAPTERS.length}`), el('h2', '', ch.title), first ? this.said(el('p', 'note', PARTS[ch.part - 1].blurb), 'p' + ch.part) : null, epi && this.said(epi, `c${g.id}.e`), this.said(el('p', 'lead', ch.intro), `c${g.id}.i`),
        el('p', 'note', g.f ? `An echo of the ${FACTIONS[g.rival.f].plural}, ${nameOf(g.rival.key)}, races you for what can be learned here.` : `${nameOf(g.rival.key)} is racing you to learn what can be learned here.`), this.row(this.go('Begin')));
    } else if (ph === 'study') {
      this.banner(g.resumed ? 'Resumed' : 'Study', ch.title, `Reach each source before ${g.rivalName}`);
      this.teach('move', 'Move with WASD and drag to look. {sprint} sprints, {dash} dashes. Follow the golden light.', 'Left thumb moves, right thumb looks. Push far to sprint. Follow the golden light.', 7);
      if (g.f) this.teach('pow' + g.f, `{p1} ${g.powers[0].name} · {p2} ${g.powers[1].name}. Each costs one insight.`, `Tap ${g.powers[0].name} or ${g.powers[1].name}. Each costs one insight.`, 7);
    } else if (ph === 'brief') {
      const d = g.def, how = HOW[d.kind];
      this.card('', el('div', 'lbl', d.kind === 'faction' ? 'The turning point' : d.kind === 'duel' ? 'Periklynian Dialog' : 'Praxis'), el('h2', '', d.title), this.said(el('p', 'lead', d.brief), `c${g.id}.b`),
        how ? el('p', 'note', this.fill(how[this.touch ? 1 : 0]) + (d.race ? ` ${g.rivalName} runs too.` : '') + (d.hazard ? ' Red circles mark where danger will strike; dash through it.' : '')) : null,
        el('p', 'note', `You reached ${g.claims} of ${g.src.length} sources first.`), this.row(this.go(d.kind === 'faction' ? 'Consider' : 'Begin')));
    } else if (ph === 'praxis') {
      if (!g.P.world) this.board.open(g.P, this.touch); else { show('vlor', g.P.kind === 'vlor'); this.banner('Praxis', g.def.title, g.def.brief, 2.2); }
    } else if (ph === 'choose') {
      const s = el('div', 'sides'); s.append(factionCard(RHETOR, f => g.choose(f), { full: false }), factionCard(INCANTER, f => g.choose(f), { full: false }));
      this.card('pick', el('div', 'lbl', 'Two tendencies'), el('h2', '', 'Change the past, or steer the future?'), this.said(el('p', '', 'Since A.R. 2700 the rivalry of Procians and Halikaarnians has bred legends. One group put the bones in the ramp. The other took them away. Your choice shapes the rest of the journey.'), 'turn'), s);
    } else if (ph === 'dialog') { this.banner(g.D.duel ? 'Periklynian Dialog' : 'Dialog', nameOf(g.D.who), CAST[g.D.who]?.[1] || '', 1.8); this.qkey = ''; }
    else if (ph === 'outro') this.card('low', el('div', 'lbl', ch.title), this.said(el('p', 'lead', ch.outro), `c${g.id}.o`), this.row(this.go('Continue')));
  }

  result(g, r, save, { best, rankUp }) {
    const big = el('div', 'big', '0'); this.count = { e: big, v: r.score, t: 0 };
    const dl = el('dl'); const add = (a, b) => dl.append(el('dt', '', a), el('dd', '', b));
    add(`First to ${r.claims} of ${r.n} sources`, fmt(r.parts.study)); add('Motes and lore', fmt(r.parts.motes + r.parts.lore)); add(`Praxis · ${Math.round(r.praxis * 100)}%`, fmt(r.parts.praxis)); add(`Dialog · ${r.right} of ${r.total}`, fmt(r.parts.dialog)); add(nameOf(r.rival), fmt(r.rscore));
    const R = rank(save.xp), rk = el('div', 'rank', (rankUp ? 'New rank: ' : '') + R.name + (R.next ? ` · ${fmt(R.next - save.xp)} to ${rank(R.next).name}` : '')); const b = el('div', 'bar'), i = el('i'); bar(i, R.k); b.append(i); rk.append(b);
    const last = g.id === MAIN - 1, end = g.id === CHAPTERS.length - 1;
    const lore = g.lore.length ? el('p', 'note', `Lore found: ${g.lore.filter(l => l.got || l.known).length} of ${g.lore.length}`) : null;
    const sc = el('div', 'score'); sc.append(big, gradeEl(r.grade));
    const c = this.card('result', el('div', 'lbl', last ? 'The end of the account' : best ? 'New best' : g.ch.title), el('h2', '', r.won ? (r.grade === 3 ? 'Planed!' : 'You prevailed') : `${shortName(r.rival)} prevailed`), sc, dl, lore, rk,
      last ? el('p', 'lead', 'Here the line is drawn across the leaf. The three Calcas and the Periklyne remain open to you.') : g.id === TURN - 1 ? el('p', 'note', 'Ahead lies a choice between two tendencies.') : null,
      this.row(end ? null : this.go(last ? 'On to the Calcas' : 'Next chapter', () => this.hooks.next(g.id + 1), 'dnext'), this.go('Replay', () => this.hooks.next(g.id, true), 'dretry', end), this.go('Title', () => this.hooks.quit(), 'dquit', false)));
    c.dataset.score = r.score; c.dataset.grade = r.grade; this.root.dataset.result = r.score;
  }

  // ------------------------------------------------------------ events
  handle(g, e) {
    this.board.event(e);
    const fc = f => ['#e8c888', '#ff8a96', '#8cc8ff'][f];
    switch (e.type) {
      case 'phase': this.onPhase(g, e.ph); break;
      case 'score': if (e.x !== undefined) this.pop('+' + e.n, e.quiet ? '#e8dcc0' : '#ffd070', e.n); this.bump('score'); break;
      case 'read': { const s = g.src[e.i]; this.read(nameOf(s.who, g.id) + (CAST[s.who] ? ' · ' + CAST[s.who][1] : ''), s.title, s.text, e.first ? (s.revised ? 'Rewritten as yours' : 'First to learn this') : s.peer ? `${s.peer.name} was here first` : `${g.rivalName} was here first`, `c${g.id}.s${e.i}`);
        if (g.readN === 1) this.after = ['motes', 'Motes of light and first claims fill your insight. Spend it with {p1}.', 'Motes and first claims fill your insight. Spend it on your power.'];
        if (g.readN === 2 && g.lore.length) this.after = ['lore', 'Faint green glimmers mark hidden lore.', 'Faint green glimmers mark hidden lore.']; break; }
      case 'closed': show('reader', false); if (this.after) { this.teach(...this.after); this.after = null; } break;
      case 'rivalClaim': this.feed(`${g.rivalName} reached “${g.src[e.i].title}”`, '#ff9a70'); this.bump('rscore'); if (g.f === RHETOR) this.teach('rev', 'Press {p1} to Revise that claim into your own.', 'Tap Revise to make that claim your own.'); break;
      case 'peerClaim': this.feed(`${e.name} reached “${g.src[e.i].title}”`, '#d0a0ff'); break;
      case 'peerJoin': this.feed(`${e.name} is on the road`, '#d0a0ff'); break;
      case 'emote': this.feed(`${e.name}: ${e.text}`, '#e0d0ff'); break;
      case 'lore': this.toast('Lore discovered', g.lore[e.i].title, this.hooks.voice?.on && this.hooks.subs() && this.hooks.voice.lines(`c${g.id}.l${e.i}`) ? '' : g.lore[e.i].text); break;
      case 'refuse': if (e.k !== undefined) { const b = $('pbtns').children[e.k]; if (b) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); } if (e.why) this.feed(e.why, '#c8b8a0'); } break;
      case 'power': { const p = g.powers.find(p => p.key === e.key); this.feed(p.name + (e.key === 'revise' && e.i !== undefined ? `: “${g.src[e.i].title}” was always yours` : ''), fc(e.f)); break; }
      case 'rivalPower': this.feed(e.key === 'misdirect' ? `${g.rivalName} misdirects you. The marks fade.` : `${g.rivalName} shifts ahead.`, fc(e.f)); break;
      case 'hint': this.hint(this.touch ? 'Tap a golden marker to walk there.' : 'Follow the golden markers, or click one to walk there.'); break;
      case 'chosen': this.banner('You stand with the', FACTIONS[e.f].plural, FACTIONS[e.f].creed, 3); break;
      case 'gate': this.feed(e.name, '#9ad8ff'); break;
      case 'rivalWon': this.feed(`${g.rivalName} finished first`, '#ff9a70'); break;
      case 'caught': this.banner('', 'Discovered', 'Back to the last safe place', 1.5); break;
      case 'hurt': this.feed('Struck!', BAD); break;
      case 'vlor': this.vres = { perfect: 'Perfect', good: 'Countered', hit: 'Hit', early: 'Too soon' }[e.res]; break;
      case 'windup': this.vres = ''; break;
      case 'praxisEnd': if (g.P.world) { show('vlor', false); this.banner(`${Math.round(e.score * 100)}%`, e.score > 0.8 ? 'Mastery' : e.score > 0.5 ? 'Well done' : 'Praxis complete', g.P.note, 1.8); } break;
      case 'saved': this.feed('That error happened in another Narrative.', fc(2)); break;
      case 'ask': this.focusI = -1; break;
      // arena
      case 'aread': { const r = g.reading; if (!r) break; this.read(r.c.chapter, r.c.title, r.c.text, r.first ? 'Claimed for your side' : 'Studied', `c${r.c.ch}.s${DECK[g.v.cards[e.i].d][2]}`); break; }
      case 'a_claim': if (!e.mine) this.feed(`${FACTIONS[e.f].glyph} ${e.name} claimed a source`, fc(e.f)); else this.pop('Claimed!', fc(e.f)); break;
      case 'a_revise': case 'a_misdirect': case 'a_foresee': case 'a_shift': { const p = FACTIONS[e.f].powers.find(p => p.key === e.type.slice(2)); this.feed(`${e.name}: ${p.name}`, fc(e.f)); if (e.type === 'a_misdirect' && e.f !== g.f) this.banner('', 'Misdirected', 'The Rhetors have changed the subject', 1.5); break; }
      case 'a_saved': if (e.mine) this.feed('That error happened in another Narrative.', fc(2)); break;
      case 'a_join': if (!e.mine) this.feed(`${e.name} joins the ${FACTIONS[e.b]?.plural || ''}`, fc(e.b)); break;
      case 'joined': this.feed('Joined the live Periklyne', '#9f9'); break;
      case 'left': this.feed('Connection lost. Continuing offline.', '#fc8'); break;
      case 'aphase': this.arenaPhase(g, e.ph); break;
    }
  }
  bump(id) { const b = $(id); b.classList.remove('bump'); void b.offsetWidth; b.classList.add('bump'); }
  read(who, title, text, tag, key) { if (this.g.mode === 'chapter') { this.bT = 0; this.fade('banner', 0); } set('rwho', who); set('rtitle', title); $('rtext').textContent = text; this.said($('rtext'), key); set('rtag', tag); show('reader', true); $('reader').querySelector('.scroll').scrollTop = 0; }

  // ------------------------------------------------------------ voices
  // Split a passage into its spoken segments so each can be lit as it is heard.
  said(e, key) {
    e.dataset.v = key; const ls = key && this.hooks.voice?.lines(key); if (!ls) return e;
    const ps = pieces(ls), node = e.lastChild; if (!node || node.nodeType !== 3) return e;
    const plain = ls.map(l => l[1]), use = ps.join(' ') === node.data ? ps : plain.join(' ') === node.data ? plain : ls.length === 1 && plain[0].endsWith(node.data) ? [node.data] : null; if (!use) return e;
    const out = []; use.forEach((t, i) => { if (i) out.push(' '); const s = el('span', 'seg' + (ls[i][0] === 'narrator' ? '' : ' sp'), t); const n = speakerName(ls[i][0], key); if (n) s.title = n; out.push(s); });
    node.replaceWith(...out); return e;
  }
  speak(c) {
    for (const e of this.lit || []) e.classList.remove('lit'); this.lit = []; this.line = c; this.cap = null;
    if (!c) { show('subs', false); this.root.classList.remove('talking'); return; }
    const host = this.root.querySelector(`.sheet:not([hidden]) [data-v="${c.key}"]`);
    if (host) { if (!host.querySelector('.seg')) this.said(host, c.key); const s = host.querySelectorAll('.seg')[c.i]; if (s) { this.lit = [s]; this.reveal(s); } }
    else if (c.tag === 'ask' && /\.[qa]\d+$/.test(c.key) && !$('ask').hidden) this.lit = [$('ask')];
    else if (host) this.reveal(host);
    for (const e of this.lit) e.classList.add('lit');
    this.caps = this.captionsOf(c); set('subwho', speakerName(c.who, c.key)); $('subs').classList.toggle('narr', c.who === 'narrator');
    this.subtitle();
  }
  // Bring a spoken passage into view inside its scrolling panel.
  reveal(e) {
    const box = e.closest('.scroll'); if (!box || box.scrollHeight <= box.clientHeight + 2) return;
    const r = e.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (r.top < b.top || r.bottom > b.bottom) box.scrollTo({ top: Math.max(0, box.scrollTop + r.top - b.top - 12), behavior: 'smooth' });
  }
  subtitle() {
    const V = this.hooks.voice; if (!V) return;
    show('b-voice', V.on && !!V.last); $('b-voice').classList.toggle('on', V.busy);
    const c = this.line; if (!c) return;
    if (this.lit.length && (this.lit[0].isConnected === false || this.lit[0].closest('.sheet')?.hidden)) { for (const e of this.lit) e.classList.remove('lit'); this.lit = []; }
    const on = !this.lit.length && this.hooks.subs(); show('subs', on); this.root.classList.toggle('talking', on); if (!on) return;
    const p = V.progress, cap = this.caps.find(k => p < k[2]) || this.caps[this.caps.length - 1];
    if (cap !== this.cap) { this.cap = cap; set('subtext', cap[0]); }
  }

  // ------------------------------------------------------------ arrangement
  // Seat each movable piece on the edge that suits this screen and moment, and
  // tell the camera how much of the view the dock covers.
  arrange(g) {
    const tall = this.lay === 'tall', touch = this.touch, roam = !!g.moving, arena = g.mode === 'arena';
    const field = !$('board').hidden && $('board').classList.contains('field');
    const sheet = ['card', 'ask', 'board', 'reader'].map($).find(s => !s.hidden);
    const loose = sheet?.id === 'reader' && arena && touch; // read while walking, clear of the thumbs
    const docked = !!sheet && !loose && !field, asking = !$('ask').hidden;
    const key = [this.lay, touch, roam, sheet?.id, sheet?.className, field, loose].join();
    if (key !== this.layKey) {
      this.layKey = key; const R = this.root, foot = $('foot'), slot = $('slotC');
      flag(R, 'docked', docked); flag(R, 'loose', loose); flag(R, 'roam', roam); flag(R, 'field', field); flag(R, 'picking', sheet?.id === 'card' && sheet.classList.contains('pick'));
      flag(R, 'roomy', sheet?.id === 'ask' || (sheet?.id === 'card' && !sheet.classList.contains('low')));
      home($('reader'), loose ? (tall ? slot : this.lay === 'short' ? $('colL') : $('colR')) : $('dock'), loose ? null : $('ask'));
      const up = tall && (docked || touch || loose);
      if (up) { home($('subs'), slot); home($('hint'), slot); } else { home($('hint'), foot, $('prompt')); home($('subs'), foot, $('vlor')); }
      this.beside = false;
      if (tall) home($('net'), $('tl')); else home($('net'), $('b-emote').parentNode, $('b-emote'));
      if (asking) home($('powers'), $('dock')); else if (touch) home($('powers'), R, $('dock')); else home($('powers'), foot);
      this.measure = 3;
    }
    if (!this.view) return;
    if (!sheet || loose) { this.view.cover = null; return; }
    if (this.measure > 0 || (this.tick = (this.tick || 0) + 1) % 20 === 0) {
      this.measure--;
      if (field) this.board.fit();
      const r = (field ? $('prail') : $('dock')).getBoundingClientRect();
      if (field && tall) this.view.cover = null;
      else if (tall) { const top = Math.min(...[...$('dock').children].filter(c => c.offsetHeight).map(c => c.offsetTop + r.top)); this.view.cover = { x: 0, y: clamp(1 - top / this.h, 0, 0.7) }; }
      else this.view.cover = { x: clamp(1 - r.left / this.w, 0, 0.7), y: 0 };
    }
  }

  arenaPhase(g, ph) {
    const v = g.v; show('ask', ph === PH.ASK || ph === PH.REVEAL); if (ph !== PH.RESULT) show('card', false); this.root.classList.toggle('quiet', ph === PH.RESULT);
    if (ph === PH.STUDY) this.banner(`Round ${v.round}`, 'Study', 'Claim the sources before the other side. More open as time passes.');
    if (ph === PH.GATHER) this.banner('The Periklyne', 'Gather', g.me ? `You stand with the ${FACTIONS[g.f].plural}` : '', 2.5);
    if (ph === PH.ASK) { this.recallOn = false; this.focusI = -1; if (v.qi === 0) this.banner('', 'Dialog', 'Answer for what your side has learned', 1.6); }
    if (ph === PH.RESULT) {
      const t = el('table'); for (const p of v.players.slice().sort((a, b) => b.score - a.score)) { const r = el('tr'); r.className = 'pl'; const n = el('td', p.f === 1 ? 'rh' : 'in', `${FACTIONS[p.f].glyph} ${g.name(p.id)}`); r.append(n, el('td', '', `${p.right}/${v.cards.length}`), el('td', '', fmt(p.score))); if (p.id === g.id) r.classList.add('me'); t.append(r); }
      const sc = el('div', 'big'); sc.append(el('span', 'rh', fmt(v.team[1])), ' · ', el('span', 'in', fmt(v.team[2])));
      this.nextIn = el('p', 'note');
      const c = this.card('result', el('div', 'lbl', `Round ${v.round} · series ${v.wins[1]}–${v.wins[2]}`), el('h2', '', v.winner ? `${FACTIONS[v.winner].plural} prevail` : 'A stalemate'), sc, t, this.nextIn, this.row(this.go('Leave', () => this.hooks.quit(), 'dquit', false)));
      c.dataset.score = g.me?.score || 0; this.root.dataset.result = g.me?.score || 0;
    }
  }

  // ------------------------------------------------------------ input routing
  key(code, a) {
    const g = this.g; if (!g) return false;
    const n = /^(Digit|Numpad)([1-9])$/.exec(code || ''), num = n ? +n[2] - 1 : -1, go = a === 'act' || code === 'Enter' || code === 'NumpadEnter';
    if (!$('emotes').hidden && num >= 0) { $('emotes').children[num]?.click(); return true; }
    if (g.mode === 'chapter') {
      if (g.reading) { if (go || a === 'dash') { if (g.reading.t > 0.2) g.next(); return true; } return false; }
      if (['intro', 'brief', 'outro'].includes(g.ph)) { if (go || a === 'dash') { this.advance(); return true; } return false; }
      if (g.ph === 'done') { if (code === 'Enter' || code === 'NumpadEnter') { if (g.phT > 0.8) $('card').querySelector('.primary')?.click(); return true; } return false; }
      if (g.ph === 'choose') { if (num === 0 || num === 1) { g.choose(num + 1); return true; } return false; }
      if (g.ph === 'praxis') {
        if (g.P.kind === 'vlor') { if (a === 'left' || a === 'right') { g.P.input(a === 'left' ? -1 : 1); return true; } return false; }
        if (!g.P.world) return this.board.key_(code, a);
        return false;
      }
      if (g.ph === 'dialog') return this.askKey(code, a, num, go, !!g.D.shown);
      return false;
    }
    if (g.v.ph === PH.ASK || g.v.ph === PH.REVEAL) { if (code === 'KeyF' || code === 'Tab') { this.recallOn = !this.recallOn; return true; } return this.askKey(code, a, num, go, false); }
    return false;
  }
  askKey(code, a, num, go, shown) {
    const g = this.g;
    if (a === 'p1' || a === 'p2') { g.power(a === 'p1' ? 0 : 1); return true; }
    if (shown) { if (go || a === 'dash') { if (g.D.shown.t > 0.3) g.next(); return true; } return num >= 0; }
    if (num >= 0 && num < 3) { g.answer(num); return true; }
    if (a === 'up' || a === 'down') { this.focusI = this.focusI < 0 ? (a === 'down' ? 0 : 2) : (this.focusI + (a === 'down' ? 1 : 2)) % 3; return true; }
    if (go && this.focusI >= 0) { g.answer(this.focusI); return true; }
    return false;
  }
  pad(i) {
    const g = this.g; if (!g) return false;
    const map = { 0: ['Enter', 'act'], 12: ['ArrowUp', 'up'], 13: ['ArrowDown', 'down'], 14: ['ArrowLeft', 'left'], 15: ['ArrowRight', 'right'], 2: ['KeyQ', 'p1'], 3: ['KeyR', 'p2'], 1: ['Backspace', 'dash'] };
    if (g.ph === 'choose' && (i === 14 || i === 15)) { g.choose(i === 14 ? 1 : 2); return true; }
    if (g.ph === 'praxis' && g.P.kind === 'rhythm') { const l = { 14: 0, 2: 0, 13: g.P.lanes === 3 ? 1 : 0, 0: g.P.lanes - 1, 15: g.P.lanes - 1, 1: g.P.lanes - 1 }[i]; if (l !== undefined) { g.P.input(l); return true; } }
    if (g.ph === 'done' && i === 0) return this.key('Enter', 'act');
    if (!$('ask').hidden && i === 0 && this.focusI < 0 && !(g.D?.shown)) { this.focusI = 0; return true; }
    const m = map[i]; if (!m) return false;
    if (g.moving) return false;
    return this.key(m[0], m[1]);
  }

  // ------------------------------------------------------------ frame
  update(g, dt, link) {
    this.fade('banner', this.bT -= dt);
    const held = g.mode === 'chapter' && (g.reading || (g.ph !== 'study' && g.ph !== 'praxis'));
    const small = this.lay !== 'wide', talking = small && !!this.line && !$('subs').hidden;
    this.noRoom = talking ? (this.noRoom || 0) - dt : 0;
    const crowded = this.bT > 0 || (small && this.tT > 0) || this.noRoom > 0;
    const keep = () => { if (this.hT > 1) this.hints.unshift([$('hint').textContent, Math.max(3, this.hT)]); this.hT = 0; };
    if (held) { if (g.reading) keep(); this.hT = 0; if (!g.reading) this.hints = []; }
    else if (crowded && small) keep();
    else if ((this.hT -= dt) <= 0 && this.hints.length && !crowded) { const [t, d] = this.hints.shift(); set('hint', t); this.hT = d; this.fitAt = 0; }
    this.seatHint(talking && this.hT > 0, dt, keep);
    this.fade('hint', this.hT);
    flag(this.root, 'busy', this.bT > 0 || this.tT > 0);
    if (this.board.P) this.tT = 0;
    else if ((this.tT -= dt) <= 0) { const t = this.toasts.shift(); if (t) { set('tkicker', t[0]); set('ttitle', t[1]); set('ttext', t[2]); this.flash('toast', true); this.tT = t[2] ? 8 : 5; } }
    this.fade('toast', this.tT);
    this.pops = this.pops.filter(p => ((p.a += dt) < 1.3 ? true : (p.e.remove(), false)));
    this.feeds = this.feeds.filter(f => { f.t -= dt; if (f.t < 0.5) f.d.style.opacity = 0; if (f.t <= 0) { f.d.remove(); return false; } return true; });
    if (this.count) { this.count.t += dt; const k = Math.min(1, this.count.t / (T.countUpS * 1.5)); this.count.e.textContent = fmt(this.count.v * (1 - (1 - k) ** 3)); if (k >= 1) this.count = null; }
    if (document.body.dataset.f !== String(g.f)) document.body.dataset.f = g.f;
    this.powers(g); this.subtitle();
    if (g.mode === 'chapter') this.chapter(g, dt, link); else this.arena(g, dt);
    bar('stam', g.p.stam / T.staminaMax); $('stam').parentNode.classList.toggle('on', g.p.stam < T.staminaMax - 1);
    this.arrange(g);
    this.drawMarks(g, dt, link);
  }
  // On a small screen a hint shares the edges with a voice, if there is room
  // for both outside the middle of the view.
  seatHint(on, dt, keep) {
    const h = $('hint'), beside = on && this.lay === 'short';
    if (beside !== !!this.beside) {
      this.beside = beside; this.fitAt = 0;
      if (beside) home(h, $('colL')); else if ($('subs').parentNode === $('slotC')) home(h, $('slotC')); else home(h, $('foot'), $('prompt'));
    }
    flag(this.root, 'hinting', on);
    if (!on || (this.fitAt -= dt) > 0) return;
    this.fitAt = 0.5; h.classList.add('on');
    const r = h.getBoundingClientRect(), H = this.h, W = this.w;
    const fits = this.lay === 'tall' ? r.bottom < H * 0.4 : r.right < W * 0.4 ? r.bottom < H - 160 : r.bottom < H * 0.4;
    if (!fits) { keep(); this.noRoom = 1.5; flag(this.root, 'hinting', false); }
  }
  powers(g) {
    const F = FACTIONS[g.f], dlg = g.mode === 'chapter' ? g.ph === 'dialog' : g.v.ph === PH.ASK;
    const key = g.f + (dlg ? 'd' : 'w') + this.input.device;
    if (key !== this.pf) {
      this.pf = key; $('pbtns').replaceChildren(...F.powers.map((p, i) => { const b = el('button', 'pw'); b.id = 'pw' + i; b.title = dlg ? p.dialog : p.world; b.append(el('i'), el('kbd', '', this.k(i ? 'p2' : 'p1')), el('span', 'g', F.glyph), el('span', '', p.name));
        b.onpointerdown = e => { e.preventDefault(); this.g?.power(i); }; b.onclick = e => { if (e.detail === 0) this.g?.power(i); }; return b; }));
      $('insight').replaceChildren(...Array.from({ length: T.insightMax }, () => el('i')));
    }
    const ins = g.mode === 'chapter' ? g.ins : g.me?.ins || 0, cd = g.mode === 'chapter' ? g.cd : g.me?.cd || 0;
    [...$('insight').children].forEach((c, i) => c.classList.toggle('on', i < ins)); $('insight').setAttribute('aria-label', `Insight ${ins} of ${T.insightMax}`);
    [...$('pbtns').children].forEach((b, i) => { const ok = g.canPower(i); b.classList.toggle('off', !ok); b.setAttribute('aria-disabled', String(!ok)); bar(b.firstChild, cd / F.cooldown); });
    this.root.dataset.ins = ins; this.root.classList.toggle('nopow', g.mode === 'chapter' && !!g.reading);
  }

  chapter(g, dt, link) {
    const D = this.root.dataset; D.ph = g.ph; D.ch = g.id; D.score = g.score; D.read = g.readN; D.n = g.src.length; D.reading = g.reading ? 1 : 0; D.f = g.f;
    this.scores(g.score, g.rscore, dt); set('rname', (g.f ? FACTIONS[g.rival.f].glyph + ' ' : '') + g.rivalName); set('myname', (g.f ? FACTIONS[g.f].glyph + ' ' : '') + 'You');
    let obj = '', pr = 0, tm = '';
    if (g.ph === 'study') { obj = `Study the sources · ${g.readN}/${g.src.length}`; pr = g.readN / g.src.length; if (g.fore > 0) tm = `Foresight ${Math.ceil(g.fore)}s · double points`; else if (g.focus > 0) tm = `Focus ${Math.ceil(g.focus)}s`; else if (g.rival.lost > 0) tm = `${g.rivalName} is lost ${Math.ceil(g.rival.lost)}s`; }
    else if (g.ph === 'praxis') { const P = g.P; obj = P.world ? `${g.def.title} · ${P.target && P.kind !== 'gather' ? P.status.split(' · ')[0] : P.status}` : g.def.title; pr = P.prog; if (P.limit && P.world) tm = `${Math.max(0, Math.ceil(P.limit - P.t))}s`; this.board.update(dt); D.kind = P.kind; }
    else if (g.ph === 'dialog') { obj = `Dialog · ${g.D.k + 1}/${g.D.qs.length}`; pr = g.D.k / g.D.qs.length; this.ask(g); }
    set('objective', obj); bar('objbar', pr); set('timer', tm);
    const near = g.ph === 'study' && g.near;
    show('prompt', near); if (near) { set($('prompt').firstChild, this.k('act')); set($('prompt').lastChild, (near.person && !CAST[near.who][2].stone ? 'Speak with ' : 'Examine: ') + nameOf(near.who, g.id)); }
    $('t-act').classList.toggle('ready', !!near); set('t-act', near && near.person ? 'Speak' : 'Study');
    show('t-sneak', g.ph === 'praxis' && g.P.kind === 'stealth'); show('t-act', g.ph !== 'praxis');
    const al = g.ph === 'praxis' && g.P.kind === 'stealth' ? g.P.alert : 0; $('alert').classList.toggle('on', al > 0.01); bar('alert', al);
    if (g.ph === 'praxis' && g.P.kind === 'vlor') {
      const P = g.P, w = P.st === 'wind', r = $('vring'); r.style.setProperty('--s', w ? (1 + Math.max(-0.3, P.stT / P.wind) * 2.2).toFixed(3) : 1); r.style.setProperty('--o', w ? 1 : 0);
      r.firstChild.style.borderColor = w && Math.abs(P.stT) < P.win ? '#8fe09a' : '#ffb060'; set('vtext', w ? (P.side < 0 ? '◀ Left' : 'Right ▶') : this.vres || 'Ready');
      for (const b of document.querySelectorAll('#vlor button')) b.classList.toggle('warn', w && +b.dataset.side === P.side);
    }
    // fellow travellers
    const peers = link?.live ? [...link.peers.values()] : []; show('b-emote', !!link?.live); D.peers = peers.length; D.here = link?.live ? link.here.length : 0;
    const rk = peers.map(p => p.id + ':' + p.c + ':' + p.f).join() + (link?.tally || []).join();
    if (rk !== this.rkey) {
      this.rkey = rk; $('roster').replaceChildren(...peers.map(p => { const li = el('li', p.f === 1 ? 'rh' : p.f === 2 ? 'in' : '', (p.f ? FACTIONS[p.f].glyph + ' ' : '') + p.name + ' '); li.append(el('small', '', p.c === g.id ? 'here' : CHAPTERS[p.c]?.title || '')); return li; }));
      const t = link?.tally || [0, 0, 0], tot = t[0] + t[1] + t[2];
      set('tally', link?.live && tot && peers.length ? `Shared learning ${tot}` + (t[1] + t[2] ? ` · ◆ ${t[1]} ▲ ${t[2]}` : '') : '');
    }
  }
  scores(a, b, dt) {
    const f = (c, t) => (Math.abs(t - c) < 1 ? t : c + (t - c) * Math.min(1, dt * 8) + Math.sign(t - c) * 0.5);
    this.shown = f(this.shown, a); this.rshown = f(this.rshown, b); set('score', fmt(this.shown)); set('rscore', fmt(this.rshown)); bar('tug', (a + 100) / (a + b + 200));
  }

  ask(g) {
    const D = g.D, key = [D.k, D.struck, !!D.shown, D.shield, D.conv, D.rivalIn, this.focusI].join();
    bar('qbar', D.dur ? 1 - D.t / D.dur : 1); this.root.dataset.q = D.k; this.root.dataset.shown = D.shown ? 1 : 0;
    if (key === this.qkey) return; this.qkey = key;
    const who = shortName(D.who);
    set('qwho', `${nameOf(D.who)} · ${D.k + 1} of ${D.qs.length}`);
    set('qstate', D.shown ? '' : [D.shield && '▲ Foresight', D.conv && '▲ Converging', D.rivalIn ? `${who} has answered` : `${who} is thinking…`].filter(Boolean).join(' · '));
    this.fillAsk(D.q, D.opts, D.struck, D.shown ? D.shown.slot : -1, D.shown ? D.ok : -1, !!D.shown);
    $('ask').classList.toggle('shield', D.shield && !D.shown); $('ask').classList.toggle('conv', D.conv && !D.shown); $('ask').classList.remove('dazed');
    show('recall', false); show('recallbtn', false); show('qnext', !!D.shown);
    if (D.shown) { const p = $('qwhy').firstChild; p.replaceChildren(el('b', '', D.shown.ok ? `Correct +${D.shown.pts}. ` : D.shown.slot < 0 ? 'Time ran out. ' : 'Not so. '), D.why + (D.rivalOk ? ` ${who} had it right.` : ` ${who} erred.`)); set('qnext', D.k + 1 < D.qs.length ? 'Next' : 'Finish'); }
  }
  fillAsk(q, opts, struck, sel, ok, lock) {
    set('qtext', q);
    this.opts.forEach((b, i) => { set(b.lastChild, opts[i]); const st = (struck >> i) & 1; b.disabled = lock || !!st; b.className = [st && i !== sel ? 'struck' : '', i === ok ? 'ok' : ok >= 0 && i === sel ? 'bad' : '', ok < 0 && i === sel ? 'sel' : '', i === this.focusI && !lock ? 'focus' : ''].join(' ').trim(); });
    show('qwhy', ok >= 0); flag($('ask'), 'told', ok >= 0); $('qbody').scrollTop = 0; this.measure = 3;
  }

  arena(g, dt) {
    const v = g.v, me = g.me, D = this.root.dataset, f = g.f, o = 3 - f;
    D.ph = ['gather', 'study', 'ask', 'reveal', 'result'][v.ph]; D.score = me?.score || 0; D.f = f; D.live = g.net ? 1 : 0; D.players = v.players.length; D.humans = v.players.filter(p => !p.bot).length; D.round = v.round;
    this.scores(v.team[f], v.team[o], dt); set('myname', `${FACTIONS[f].glyph} ${FACTIONS[f].plural}`); set('rname', `${FACTIONS[o].plural} ${FACTIONS[o].glyph}`);
    const read = me ? v.cards.filter((c, i) => (me.read >> i) & 1).length : 0; D.read = read;
    set('objective', v.ph === PH.GATHER ? 'The round is about to begin' : v.ph === PH.STUDY ? `Study the sources · ${read}/${v.cards.length}` : v.ph === PH.RESULT ? '' : `Dialog · ${v.qi + 1}/${v.cards.length}`);
    bar('objbar', v.dur ? 1 - v.left / v.dur : 0); set('timer', `${Math.ceil(v.left)}s` + (me ? ` · you ${fmt(me.score)}` : ''));
    if (!g.reading) show('reader', false);
    show('prompt', g.near >= 0); if (g.near >= 0) { set($('prompt').firstChild, this.k('act')); set($('prompt').lastChild, v.cards[g.near].owner ? 'Study' : 'Claim this source'); }
    $('t-act').classList.toggle('ready', g.near >= 0); set('t-act', 'Study'); show('t-sneak', false); show('t-act', true);
    if (v.ph === PH.RESULT && this.nextIn) set(this.nextIn, `Next round in ${Math.ceil(v.left)}s`);
    const rk = v.players.map(p => p.id + ':' + p.score + ':' + p.f + g.name(p.id)).join();
    if (rk !== this.rkey) { this.rkey = rk; $('roster').replaceChildren(...v.players.slice().sort((a, b) => a.f - b.f || b.score - a.score).map(p => el('li', (p.f === 1 ? 'rh ' : 'in ') + (p.id === g.id ? 'me' : ''), `${FACTIONS[p.f].glyph} ${g.name(p.id)} ${fmt(p.score)}`))); }
    if ((v.ph === PH.ASK || v.ph === PH.REVEAL) && v.cards[v.qi]) {
      const Q = g.question(), rev = v.ph === PH.REVEAL, ans = me ? me.ans : -1, n = v.players.filter(p => p.ans >= 0).length, knows = g.knows(v.qi);
      bar('qbar', v.left / v.dur);
      const dazed = !rev && v.delay[f] > 0;
      const key = [v.round, v.qi, v.ph, ans, me?.struck, me?.shield, me?.conv, n, this.recallOn, this.focusI, dazed, knows].join();
      if (key !== this.qkey) {
        this.qkey = key; set('qwho', `${Q.chapter} · ${v.qi + 1} of ${v.cards.length}`);
        set('qstate', rev ? '' : dazed ? 'Misdirected…' : [me?.shield && '▲ Foresight', me?.conv && '▲ Converging', `${n}/${v.players.length} answered`].filter(Boolean).join(' · '));
        this.fillAsk(Q.text, Q.opts, me?.struck || 0, ans, rev ? Q.ok : -1, rev || ans >= 0 || !me);
        $('ask').classList.toggle('shield', !!me?.shield && !rev); $('ask').classList.toggle('conv', !!me?.conv && !rev); $('ask').classList.toggle('dazed', dazed);
        show('recallbtn', !rev && knows && ans < 0); set('recallbtn', this.recallOn ? 'Hide' : 'Recall what your side read' + (this.touch ? '' : ' (F)'));
        show('recall', !rev && knows && this.recallOn); set('recall', Q.src.text);
        show('qnext', false); if (rev) $('qwhy').firstChild.replaceChildren(el('b', '', ans === Q.ok ? 'Correct. ' : ans < 0 ? 'No answer. ' : 'Not so. '), Q.why);
      }
    }
  }

  // ------------------------------------------------------------ world markers
  targets(g) {
    const out = [];
    if (g.mode === 'chapter') {
      if (g.ph === 'study' && !g.reading && g.daze <= 0) for (const s of g.src) if (s.open && !s.read) out.push({ x: s.x, z: s.z, y: (this.view.marks.src?.[s.i]?.g.userData.y || 2.5) + 0.5, id: 's' + s.i, t: nameOf(s.who, g.id), c: s.owner === 2 ? '#ff9a70' : s.peer ? '#d0a0ff' : '#ffd070', edge: true, dim: s.owner === 2, walk: true });
      if (g.ph === 'study' && (g.focus > 0 || g.fore > 0)) g.lore.forEach((l, i) => { if (!l.got) out.push({ id: 'l' + i, x: l.x, z: l.z, y: 1.6, t: 'Hidden lore', c: '#70e0c0', edge: true, dim: true, walk: true }); });
      if (g.ph === 'praxis' && g.P.world && !g.P.done && g.P.target) { const t = g.P.target(); if (t) out.push({ id: 'p', x: t.x, z: t.z, y: 3.8, t: t.name || 'Next item', c: '#9ad8ff', edge: true }); }
    } else if (g.v.ph === PH.STUDY && !g.me?.lost) g.v.cards.forEach((c, i) => { if (g.open(i)) { const s = g.station(i); out.push({ ...s, id: 'a' + i, y: 3.2, t: c.owner ? 'Studied by ' + FACTIONS[c.f].plural : 'Unclaimed source', c: c.f ? FACTIONS[c.f].color : '#ffd070', f: c.f, dim: !!c.owner, edge: true, walk: true }); } });
    return out;
  }
  // Marks in the world are shapes only. The name and distance of the one ahead
  // are written under the objective.
  drawMarks(g, dt, link) {
    const x = this.x, W = this.w, H = this.h, o = this.o; x.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); x.clearRect(0, 0, W, H); x.lineJoin = 'round';
    const P = (a, y, b) => this.view.project(a, y + this.view.ground(a, b), b, o);
    const shape = (kind, px, py, r, c, rot = 0, hollow = false) => {
      x.save(); x.translate(px, py); x.rotate(rot); x.beginPath();
      if (kind === 'down') { x.moveTo(0, r); x.lineTo(-r, -r * 0.7); x.lineTo(0, -r * 0.2); x.lineTo(r, -r * 0.7); x.closePath(); }
      else if (kind === 'arrow') { x.moveTo(r * 1.4, 0); x.lineTo(-r * 0.6, -r); x.lineTo(-r * 0.1, 0); x.lineTo(-r * 0.6, r); x.closePath(); }
      else if (kind === 'tri') { x.moveTo(0, -r); x.lineTo(r, r * 0.8); x.lineTo(-r, r * 0.8); x.closePath(); }
      else if (kind === 'gem') { x.moveTo(0, -r * 1.15); x.lineTo(r, 0); x.lineTo(0, r * 1.15); x.lineTo(-r, 0); x.closePath(); }
      else if (kind === 'alarm') { x.rect(-r * 0.28, -r * 1.2, r * 0.56, r * 1.5); x.moveTo(r * 0.34, r * 0.85); x.arc(0, r * 0.85, r * 0.34, 0, 6.2832); }
      else if (kind === 'say') { x.ellipse(0, 0, r * 1.5, r, 0, 0, 6.2832); x.moveTo(-r * 0.2, r * 0.9); x.lineTo(-r * 0.7, r * 1.7); x.lineTo(r * 0.4, r * 0.9); }
      else x.arc(0, 0, r, 0, 6.2832);
      x.strokeStyle = 'rgba(0,0,0,.7)'; x.lineWidth = hollow ? 6 : 3.5; x.stroke();
      if (hollow) { x.strokeStyle = c; x.lineWidth = 2.5; x.stroke(); } else { x.fillStyle = c; x.fill(); }
      x.restore();
    };
    const crest = f => (f === 1 ? 'gem' : f === 2 ? 'tri' : 'down');
    this.hits = []; let aim = null, best = 1e9;
    const quiet = this.root.classList.contains('quiet') || (g.mode === 'chapter' && (g.reading || g.ph === 'dialog' || (g.ph === 'praxis' && !g.P.world))) || (g.mode === 'arena' && !g.moving);
    if (!quiet) {
      const tag = (b, kind, c, y = 2.25, r = 7) => { P(b.x, y + (g.L.space ? 0.6 : 0), b.z); if (o.vis) shape(kind, o.x, o.y, r, c); };
      if (g.mode === 'chapter') {
        if (g.ph === 'study') tag(g.rival, crest(g.f ? g.rival.f : 0), g.f ? FACTIONS[g.rival.f].color : '#ff9a70', 2.25, g.rival.lost > 0 ? 7 + Math.sin(g.t * 12) * 3 : 7);
        if (g.ph === 'praxis' && g.P.rival) tag(g.P.rival, 'down', '#ff9a70');
        if (g.ph === 'praxis' && g.P.guards) for (const w of g.P.guards) if (w.see) tag(w, 'alarm', '#ff6040', 2.4, 10);
        for (const p of link?.here || []) { tag(p, crest(p.f), p.f ? FACTIONS[p.f].color : '#d0a0ff'); if (p.sayT > 0) tag(p, 'say', '#fff', 2.75, 7); }
      } else for (const s of g.pos.values()) tag(s, crest(s.f), FACTIONS[s.f].color);
      const top = this.lay === 'tall' ? 150 : this.lay === 'short' ? 70 : 70, low = this.touch ? (this.lay === 'tall' ? 200 : 60) : 110;
      const yaw = this.view.yaw;
      for (const t of this.targets(g)) {
        const d = Math.hypot(t.x - g.p.x, t.z - g.p.z); P(t.x, t.y, t.z);
        // bearing from the camera's heading, clockwise
        const bear = Math.atan2(Math.sin(Math.atan2(g.p.x - t.x, g.p.z - t.z) - yaw), Math.cos(Math.atan2(g.p.x - t.x, g.p.z - t.z) - yaw));
        const rank = d * (1 + Math.abs(bear) * 0.8) * (t.dim ? 1.6 : 1) * (this.aimed === t.id ? 0.8 : 1);
        if (rank < best) { best = rank; aim = { t, d, bear }; }
        t.seen = o.vis && o.x > 24 && o.x < W - 24 && o.y > top && o.y < H - 30; t.px = o.x; t.py = o.y; t.d = d;
        if (t.seen) { if (t.walk) this.hits.push({ x: o.x, y: o.y + 30, t }); }
        else if (t.edge) {
          let dx = o.nx, dy = o.ny; if (o.behind) { dx = -dx; dy = -Math.abs(dy) - 0.5; }
          const a = Math.atan2(-dy * H, dx * W), m = 34, cy = (top + H - low) / 2, hh = (H - low - top) / 2;
          const k = Math.min((W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), hh / Math.abs(Math.sin(a) || 1e-6));
          t.px = W / 2 + Math.cos(a) * k; t.py = cy + Math.sin(a) * k; t.a = a;
          if (t.walk) this.hits.push({ x: t.px, y: t.py, t });
        }
        (this.drawn ||= []).push(t);
      }
      for (const t of this.drawn || []) {
        const on = aim?.t === t, r = (on ? 11 : 8) * clamp(1.25 - t.d / 60, 0.8, 1.2);
        if (t.seen) { if (t.d > 3) { shape(t.f ? crest(t.f) : 'gem', t.px, t.py - 6, r * 0.8, t.c, 0, !on); if (on) shape('dot', t.px, t.py - 6, r * 1.6 + Math.sin(g.t * 5) * 1.5, t.c, 0, true); } }
        else if (t.edge) { x.globalAlpha = on ? 1 : 0.7; shape('arrow', t.px, t.py, r, t.c, t.a); x.globalAlpha = 1; }
      }
      this.drawn = [];
    }
    this.aimed = aim?.t.id ?? null; show('aim', !!aim);
    if (aim) {
      const e = $('aim'); set(e.children[1], aim.t.t); set(e.children[2], Math.round(aim.d) + ' m');
      if (e.dataset.c !== aim.t.c) { e.dataset.c = aim.t.c; e.style.setProperty('--c', aim.t.c); }
      e.firstChild.style.setProperty('--a', Math.round(-aim.bear * 180 / Math.PI) + 'deg');
    }
  }
  pick(px, py) { let best = null, bd = 70; for (const h of this.hits || []) { const d = Math.hypot(h.x - px, h.y - py); if (d < bd) { bd = d; best = h.t; } } return best; }
}
const BAD = '#ff8070';
