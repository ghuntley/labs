// Conversations, choices, chapter cards and the in-game panels.
import { $, esc, chName } from './hud.js';
import { icon } from './icons.js';
import { T } from '../core/tuning.js';
import { fmt, clamp } from '../core/util.js';
import { GEAR, MAP_ZONES, unlockAt, countBits, xpNeed } from '../core/game.js';
import { CAST, RELICS, PERKS, SKINS, ABILITIES } from '../core/data.js';
import { STORY, ACTS, LORE, SIDE } from '../core/story.js';
import { ZONES } from '../core/zones.js';
import { GAMES } from '../core/arcade.js';
import { EMOTES, PHRASES, RAIDS } from '../core/live.js';
import { promptLine, askLine, loreLine, sideLine } from '../core/script.js';
import { find, faceAt, mime } from './voice.js';

export const whoName = w => CAST[w]?.name ?? '';
export const whoCol = w => CAST[w]?.color || '#c8c8c8';
const ic = (n, c) => `<i class="ic"${c ? ` style="--c:${c}"` : ''}>${icon(n)}</i>`;
const KEYS = [['copper', 'key', '#e08a50'], ['jade', 'key', '#50d090'], ['crystal', 'key', '#a0e0ff'], ['egg', 'egg', '#f0f0ff']];
const TABS = [['map', 'Map'], ['hero', 'Character'], ['journal', 'Journal'], ['contracts', 'Contracts'], ['board', 'Scoreboard'], ['social', 'Players']];
const TITLES = { map: 'Star map', hero: 'Character', journal: 'Journal', contracts: 'Contracts', board: 'Scoreboard', social: 'Players', shop: 'Quartermaster', emote: 'Emotes' };
const gearText = g => (g.slot === 0 ? `Damage ×${g.dmg.toFixed(2)}` : g.slot === 1 ? (g.def ? `${Math.round(g.def * 100)}% damage reduction` : 'Basic protection') : g.desc);
const gearIcon = g => ['sword', 'shield', 'gem'][g.slot];
const item = (o) => `<${o.btn ? `button data-do="${o.btn}" data-v="${o.v ?? ''}"` : 'div'} class="item ${o.cls || ''}"${o.id ? ` id="${o.id}"` : ''}>${o.icon ? ic(o.icon, o.col) : ''}<div>${o.tag ? `<span class="tag"${o.col ? ` style="--c:${o.col}"` : ''}>${o.tag}</span>` : ''}<b>${o.t}</b>${o.s ? `<small>${o.s}</small>` : ''}</div>${o.right || ''}</${o.btn ? 'button' : 'div'}>`;
const btn = (d, v, t, o = '') => `<button data-do="${d}" data-v="${v}" ${o}>${t}</button>`;

/** Chapter list shared by the title screen and the journal. `all` opens later chapters for a visit. */
export function chapterList(ch, inGame, all = false) {
  let h = '', act = -1;
  if (!inGame && ch < STORY.length - 1) h += '<div class="list">' + item({ icon: all ? 'book' : 'lock', col: '#6fd6ff', t: all ? 'Every chapter is open' : 'Skip ahead',
    s: all ? 'Visiting a later chapter lends you its hero. Your own campaign stays where you left it.' : 'Open every chapter, titles and all, and play any of them on its own.',
    right: btn('all', all ? 0 : 1, all ? 'Hide later chapters' : 'Show all chapters', `id="chall" aria-pressed="${all}"`) }) + '</div>';
  for (const q of STORY) {
    if (q.act !== act) { if (act >= 0) h += '</div>'; act = q.act; h += `<h3>${ACTS[act]}</h3><div class="list">`; }
    const done = q.n < ch, cur = q.n === ch;
    if (all && q.n > ch) { h += item({ icon: 'play', col: '#6fd6ff', t: `${q.n}. ${esc(q.title)}`, s: esc(q.sum), right: btn('visit', q.n, 'Visit') }); continue; }
    h += item({ icon: done ? 'check' : cur ? 'play' : 'lock', col: done ? '#6fe39a' : cur ? '#ffc94a' : '#667', cls: cur ? 'on' : done ? '' : 'dim', t: `${q.n ? q.n + '. ' : ''}${done || cur ? esc(q.title) : 'Undiscovered'}`, s: done || cur ? esc(q.sum) : '',
      right: done ? btn('replay', q.n, 'Replay') : cur ? btn('continue', q.n, inGame ? 'Continue' : 'Play', 'class="primary"') : '' });
  }
  return h + '</div>';
}

export class UI {
  constructor(app) {
    this.app = app; this.m = null; this.log = []; this.lineT = 0; this.after = 0;
    $('t-next').onclick = () => this.next(); $('talkbox').onclick = () => this.next();
    $('t-skip').onclick = () => this.skip(); $('t-replay').onclick = () => this.speak();
    $('t-auto').onclick = () => this.toggleAuto();
    // a clicked control lets go of focus, so Space keeps advancing the conversation
    $('talkctl').addEventListener('click', e => { if (e.detail) e.target.closest('button')?.blur(); });
    $('askopts').onclick = e => { const b = e.target.closest('button'); if (b) this.pick(+b.dataset.i); };
    $('cgo').onclick = () => this.proceed(false); $('croam').onclick = () => this.proceed(true);
    $('cperklist').onclick = e => { const b = e.target.closest('button'); if (b) { this.g.pickPerk(+b.dataset.i); this.perks(); } };
    $('pclose').onclick = () => this.closePanel();
    for (const t of ['pointerdown', 'touchmove', 'scroll', 'wheel']) $('pbody').addEventListener(t, () => { this.touched = performance.now(); }, { passive: true });
    let outside = false; $('panel').addEventListener('pointerdown', e => { outside = e.target.id === 'panel'; });
    $('panel').addEventListener('click', e => { if (outside && e.target.id === 'panel') this.closePanel(); outside = false; });
    $('ptabs').onclick = e => { const b = e.target.closest('button'); if (b) { this.app.sound.play('ui'); this.g.panel(b.dataset.tab); } };
    $('pbody').onclick = e => { const b = e.target.closest('[data-do]'); if (b && !b.disabled) this.act(b.dataset.do, b.dataset.v); };
  }
  get g() { return this.app.game; }
  get voice() { return this.app.sound.voice; }

  reset() { this.m = null; this.log = []; this.sync(true); }
  remember(l) { if (l && this.log[this.log.length - 1] !== l) { this.log.push(l); if (this.log.length > 40) this.log.shift(); } }
  sync(force) {
    const m = this.g?.modal || null;
    if (m === this.m && !force) return;
    const prev = this.m; this.m = m;
    $('talk').hidden = m?.k !== 'talk'; $('ask').hidden = !(m?.k === 'choose' || m?.k === 'quiz'); $('card').hidden = m?.k !== 'chapter';
    $('panel').hidden = m?.k !== 'panel'; $('arcade').hidden = m?.k !== 'game';
    $('hud').classList.toggle('busy', !!m); $('hud').dataset.modal = m?.k || ''; this.app.hud.cache['#modal'] = m?.k || '';
    $('pause2').hidden = !(m?.k === 'choose' || m?.k === 'quiz' || m?.k === 'chapter');
    this.reframe();
    if (prev && this.voice.cur?.prio === 2) this.voice.stop();
    if (prev?.k === 'panel' && m?.k !== 'panel' && this.voice.cur?.panel) this.voice.stop();
    this.app.arcade.sync(m?.k === 'game' ? m : null);
    if (!m) { if (document.activeElement instanceof HTMLElement && $('hud').contains(document.activeElement)) document.activeElement.blur(); return; }
    if (m.k === 'talk') this.line();
    else if (m.k === 'choose' || m.k === 'quiz') this.ask();
    else if (m.k === 'chapter') this.card();
    else if (m.k === 'panel') this.panel(prev?.k === 'panel' && prev.id === m.id);
  }
  /** Tell the camera how much of the view the open card covers, so faces stay in the clear. */
  reframe() {
    const m = this.m, V = this.app.view, box = m?.k === 'talk' ? $('talk') : m?.k === 'choose' || m?.k === 'quiz' ? $('ask').firstElementChild : m?.k === 'chapter' ? $('card').firstElementChild : null;
    V.cover = [0, 0]; if (!box) return;
    const r = box.getBoundingClientRect(), w = V.w || innerWidth, h = V.h || innerHeight;
    if (m.k === 'chapter' && r.left > w * 0.3) V.cover = [(w - r.left) / w, 0];
    else V.cover = [0, clamp((h - (m.k === 'talk' ? Math.min($('talkbox').getBoundingClientRect().top, $('talkctl').getBoundingClientRect().top || h) : r.top)) / h, 0, 0.7)];
  }
  focus(el) { if (el && this.app.input.device !== 'touch') el.focus({ preventScroll: true }); }

  // ------------------------------------------------------------ talk
  line() {
    const m = this.m, l = m.lines[m.i], box = $('talk');
    this.li = m.i; this.remember(l);
    box.classList.toggle('narr', l.who === 'narr'); box.classList.toggle('sys', l.who === 'sys' || l.who === 'wopr');
    box.style.setProperty('--c', whoCol(l.who));
    $('whoname').textContent = whoName(l.who); $('whocall').hidden = !l.call;
    $('lineon').textContent = ''; $('lineoff').textContent = l.text;
    $('t-next').textContent = m.i === m.lines.length - 1 ? 'Done' : 'Next';
    $('t-skip').hidden = m.lines.length - m.i < 2;
    $('t-auto').setAttribute('aria-pressed', String(this.app.prefs.auto));
    $('talk').dataset.who = l.who; $('talk').dataset.i = m.i;
    this.speak(); this.reframe();
  }
  speak() {
    const m = this.m; if (m?.k !== 'talk') return;
    const l = m.lines[m.i];
    this.lineT = 0; this.after = 0; this.full = false; this.f = find(l);
    this.h = this.app.quiet ? null : this.voice.say(l, 2, { delay: m.i === 0 ? (this.app.hud.bT > 1 || this.app.hud.bq.length ? 1.2 : 0.15) : 0 });
    this.read = Math.max(T.readMinS, l.text.length / T.readCharsPerS);
    $('talk').classList.toggle('nosub', !this.app.prefs.subs && !!this.h);
    $('t-replay').hidden = !this.h;
    $('talk').dataset.voiced = this.h ? '1' : '0';
  }
  next() {
    if (this.m?.k !== 'talk' || this.lineT < 0.15) return;
    if (!this.h && !this.full && this.n < this.m.lines[this.m.i].text.length) { this.full = true; return; }
    this.g.advance(); this.follow();
  }
  follow() { if (this.m === this.g.modal && this.m?.k === 'talk' && this.m.i !== this.li) this.line(); else this.sync(); }
  skip() { if (this.m?.k === 'talk') { for (const l of this.m.lines.slice(this.m.i + 1)) this.remember(l); this.g.advance(true); this.sync(); } }
  toggleAuto() { this.app.setPref('auto', !this.app.prefs.auto); $('t-auto').setAttribute('aria-pressed', String(this.app.prefs.auto)); }
  /** True once the current line has been heard or read. */
  get lineDone() { const h = this.h; return h && !h.failed ? h.done : this.lineT >= this.read; }

  // ------------------------------------------------------------ choices
  ask() {
    const m = this.m, s = this.g.run?.s, box = $('ask'), quiz = m.k === 'quiz';
    const l = s ? (quiz ? askLine(s, m.i) : promptLine(s)) : null;
    box.classList.toggle('choose', !quiz); box.classList.toggle('flick', !!m.flick);
    $('asktitle').textContent = quiz ? m.title : 'Your answer';
    $('askmeta').innerHTML = quiz ? `${m.flick ? `<span class="x">${'✕'.repeat(m.strikes)}${'·'.repeat(3 - m.strikes)}</span> &nbsp; ` : ''}${m.qs.length > 1 ? `${m.i + 1} / ${m.qs.length}` : ''}` : '';
    const who = l && l.who !== 'narr' ? l.who : '';
    $('askwho').textContent = whoName(who); $('askwho').style.setProperty('--c', whoCol(who));
    $('askq').textContent = quiz ? m.q : l && who ? l.text : m.prompt;
    const opts = quiz ? m.opts : m.opts.map(t => ({ t }));
    $('askopts').innerHTML = opts.map((o, i) => `<button data-i="${i}"${o.off ? ' disabled' : ''}${o.ok && this.app.reveal ? ' data-ok="1"' : ''}><kbd>${i + 1}</kbd><span>${esc(o.t)}</span></button>`).join('');
    this.focus($('askopts').querySelector('button:not(:disabled)')); this.reframe();
    const key = quiz ? m.i : 0;
    if (this.asked !== m || this.askedI !== key) {
      const again = this.asked === m; this.asked = m; this.askedI = key;
      this.askL = l; this.f = find(l); this.lineT = 0; this.read = l ? Math.max(T.readMinS, l.text.length / T.readCharsPerS) : 0;
      this.h = l && !this.app.quiet ? this.voice.say(l, 2, { delay: again ? 0.35 : 0.1 }) : null;
    }
  }
  pick(i) {
    const m = this.m; if (!m || m.t < 0.2) return;
    if (m.k === 'choose') { this.app.sound.play('ui'); this.g.choose(i); }
    else if (m.k === 'quiz') {
      const ok = m.opts[i]?.ok; this.g.answer(i);
      if (this.g.modal === m) {
        this.ask();
        if (!ok) { const b = $('ask'); b.classList.remove('shake'); void b.offsetWidth; b.classList.add('shake'); if (m.flick && !this.app.quiet) this.voice.bark('wrong', 0); }
      }
    }
    this.sync();
  }

  // ------------------------------------------------------------ chapter card
  card() {
    const m = this.m, g = this.g;
    $('ckicker').textContent = m.end ? 'The Hunt is won' : `${chName(m.q)} complete`;
    $('ctitle').textContent = m.end ? 'Parzival wins' : m.q.title;
    $('csum').textContent = m.end ? 'You found Halliday\'s egg. The OASIS is yours to roam, and every chapter can be replayed from the journal.' : m.q.sum;
    const r = g.relics; $('ckeys').innerHTML = KEYS.map(([id, i, c]) => `<i class="ic ${r.includes(id) ? 'got' : ''}" style="--c:${c}" title="${RELICS[id][0]}">${icon(i)}</i>`).join('');
    const rows = m.replay ? [] : [['Progress', `${m.q.n + 1} / ${STORY.length}`], ['Level', g.level], ...(m.cr ? [['Credits earned', '+' + fmt(m.cr)]] : []), ...(g.score ? [['Scoreboard', fmt(g.score)]] : [])];
    $('cstats').innerHTML = rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
    $('cgo').textContent = m.next ? `Next: ${m.next.title}` : 'Explore the OASIS';
    $('croam').hidden = !(m.next && m.canRoam);
    $('card').dataset.ch = m.q.n;
    this.perks(); this.focus($('cgo')); this.reframe();
  }
  perkHtml() { const g = this.g, sig = g.d.perks.join(); if (this.offerFor !== sig || this.offerG !== g) { this.offer = g.perkOffer(); this.offerFor = sig; this.offerG = g; } return this.offer.map(i => `<button class="perk" data-i="${i}" data-do="perk" data-v="${i}"><b>${PERKS[i].name}${g.d.perks[i] ? ` ${g.d.perks[i] + 1}` : ''}</b><span>${PERKS[i].desc}</span></button>`).join(''); }
  perks() { const on = this.g.perkPoints > 0; $('cperks').hidden = !on; if (on) { $('cperks').firstChild.textContent = `Choose a perk${this.g.perkPoints > 1 ? ` (${this.g.perkPoints} left)` : ''}`; $('cperklist').innerHTML = this.perkHtml(); } else if (this.m?.k === 'chapter') this.focus($('cgo')); }
  proceed(roam) { if (this.m?.k !== 'chapter' || this.m.t < 0.4) return; this.app.sound.play('ui'); this.g.proceed(roam); this.sync(); }

  // ------------------------------------------------------------ per frame
  /** Drive the speaker's face from the line being heard. */
  lips(l, h) {
    const sp = this.app.view.speech; if (sp.held) return;
    if (!l) { sp.who = null; sp.level = 0; sp.face = ''; return; }
    const t = h ? h.t : this.lineT * (this.f ? this.f.dur / this.read : 1);
    sp.who = l.call ? null : l.who; sp.face = faceAt(this.f, t); sp.on = h ? !h.done && h.t >= 0 : this.lineT < this.read * 0.8;
    if (h) this.voice.mouth(sp); else if (sp.on) mime(this.lineT, sp); else sp.level = 0;
  }
  update(dt) {
    this.sync();
    const m = this.m;
    if (m && (this.rf = (this.rf || 0) - dt) <= 0) { this.rf = 0.5; this.reframe(); }
    if (m?.k === 'choose' || m?.k === 'quiz') { this.lineT += dt; this.lips(this.askL, this.h && !this.h.failed ? this.h : null); }
    else if (m?.k !== 'talk') this.lips(null);
    if (!m) return;
    if (m.k === 'talk') {
      if (m.i !== this.li) this.line();
      this.lineT += dt;
      const t = m.lines[m.i].text, h = this.h && !this.h.failed ? this.h : null;
      if (this.h?.failed) $('talk').classList.remove('nosub');
      const f = h ? (h.done ? 1 : Math.max(0, h.t / h.dur)) : Math.min(1, this.lineT / this.read);
      const n = this.full || this.app.quiet ? t.length : h ? Math.ceil(t.length * Math.min(1, f * 1.25 + 0.08)) : Math.ceil(this.lineT * T.textCharsPerS);
      if (n !== this.n || this.shown !== t) { this.n = n; this.shown = t; $('lineon').textContent = t.slice(0, n); $('lineoff').textContent = t.slice(n); }
      $('linebar').style.setProperty('--v', f.toFixed(3));
      this.lips(m.lines[m.i], h);
      if (this.lineDone) { this.after += dt; if (this.app.prefs.auto && !this.app.bot && this.after > T.lineGapS) { this.g.advance(); this.follow(); } }
    } else if (m.k === 'panel' && (m.id === 'social' || m.id === 'board' || m.id === 'map') && (this.pt = (this.pt || 0) + dt) > 1.5 && performance.now() - (this.touched || 0) > 2500) { this.pt = 0; this.panel(true); }
  }
  key(code, a) {
    const m = this.m; if (!m) return false;
    if (m.k === 'talk') {
      if (['Space', 'Enter', 'NumpadEnter'].includes(code) || a === 'use') { this.next(); return true; }
      if (code === 'KeyX') { this.skip(); return true; }
      if (code === 'KeyA') { this.toggleAuto(); return true; }
      if (code === 'KeyR') { this.speak(); return true; }
      return false;
    }
    if (m.k === 'choose' || m.k === 'quiz') { const d = /^(Digit|Numpad)([1-9])$/.exec(code); if (d) { this.pick(+d[2] - 1); return true; } return false; }
    if (m.k === 'panel') {
      const same = { map: 'map', hero: 'hero', journal: 'journal', social: 'social', emote: 'emote' }[a];
      if (code === 'Escape' || a === 'pause' || same === m.id) { this.closePanel(); return true; }
      if (same) { this.g.panel(same); this.sync(); return true; }
      if (m.id === 'emote') { const d = /^Digit([1-8])$/.exec(code); if (d) { this.act('say', +d[1] - 1); return true; } }
      return false;
    }
    if (m.k === 'game') return this.app.arcade.key(code, true);
    return false;
  }

  // ------------------------------------------------------------ panels
  closePanel() { if (this.g?.modal?.k === 'panel') { this.app.sound.play('back'); this.g.close(); this.sync(); } }
  panel(keep) {
    const m = this.m, id = m.id, body = $('pbody');
    $('ptitle').textContent = TITLES[id] || '';
    $('panel').dataset.id = id;
    const tabs = TABS.some(t => t[0] === id) ? TABS.map(([t, n]) => `<button data-tab="${t}" role="tab" aria-selected="${t === id}">${n}</button>`).join('') : '';
    if (this.tabs !== tabs) { this.tabs = tabs; $('ptabs').innerHTML = tabs; $('ptabs').querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); }
    const html = this['p_' + id](this.g, m);
    if (keep && html === this.lastHtml) return;
    this.lastHtml = html; const y = body.scrollTop; body.innerHTML = html; body.scrollTop = keep ? y : 0;
    if (!keep) {
      this.focus($('pclose'));
      if (id === 'shop') this.voice.bark('shop', 3, { panel: true });
      if (id === 'contracts' && m.giver) this.voice.bark(m.giver === 'wizard' ? 'wizard' : 'board', 3, { panel: true });
    }
  }
  act(d, v) {
    const g = this.g, A = this.app; let again = true;
    A.sound.play('ui');
    switch (d) {
      case 'go': if (v === g.zone) break; g.travel(v); break;
      case 'follow': g.close(); g.follow(); break;
      case 'continue': g.close(); if (!g.run) g.resume(); break;
      case 'replay': g.close(); g.startReplay(+v); break;
      case 'raid': g.close(); g.joinRaid(); break;
      case 'join': g.close(); g.joinPeer(+v); break;
      case 'rally': g.rally(); A.hud.toast('Rally called', 'gold', 'Other gunters can join you here'); g.close(); break;
      case 'buy': if (g.buy(v)) this.voice.bark('buy', 2, { panel: true }); break;
      case 'equip': g.equip(v); break;
      case 'perk': g.pickPerk(+v); break;
      case 'skin': g.setSkin(+v); break;
      case 'accept': { const c = SIDE[+v]; g.accept(+v); this.voice.say(sideLine(c), 1); A.hud.caption(whoName(c.giver), c.text, 4, false, whoCol(c.giver)); break; }
      case 'drop': g.dropSide(); g.updateGoal(); break;
      case 'hear': { const l = this.log[+v]; if (l && !this.voice.say(l, 1, { panel: true })) A.hud.toast('Turn voices on in Settings to listen'); again = false; break; }
      case 'lore': { const h = this.voice.say(loreLine(+v), 1, { panel: true }); if (!h) A.hud.toast('Turn voices on in Settings to listen'); again = false; break; }
      case 'emote': g.close(); A.emote(+v); break;
      case 'say': g.close(); A.say(+v); break;
      case 'online': A.goOnline(); break;
    }
    this.sync();
    if (again && this.m?.k === 'panel') this.panel(true);
  }

  raidHtml(g) {
    if (!g.raidsOpen) return '<p class="note">World bosses appear once you have explored a little further.</p>';
    const r = g.raid, left = `${Math.floor(r.left / 60)}:${String(Math.floor(r.left % 60)).padStart(2, '0')}`;
    const here = RAIDS.some(x => x.zone === g.zone);
    const call = btn('rally', '', here && (r.st !== 1 || (!r.by.length && r.zone !== g.zone)) ? 'Summon boss here' : 'Call for help');
    if (r.st === 1) return item({ icon: 'skull', col: '#ff6a5a', tag: `World boss · ${left} left`, t: esc(r.name), s: `${esc(ZONES[r.zone].name)} · ${Math.ceil(r.hp / r.max * 100)}% health · ${r.by.length} fighting`, right: g.raidEnt ? call : btn('raid', '', 'Join fight', 'class="primary" id="joinraid"') }) + (g.raidEnt ? '' : `<div class="chips" style="margin-top:.5em">${call}</div>`);
    return item({ icon: 'skull', col: '#889', tag: 'World boss', t: r.st === 2 ? `${esc(r.name)} was slain` : r.st === 3 ? `${esc(r.name)} escaped` : 'The worlds are quiet', s: `Next boss in about ${Math.ceil(r.left / 10) * 10} s`, right: call });
  }
  p_map(g) {
    let h = '';
    const G = g.goal, target = g.stepDef ? (g.stepDef.k === 'travel' && g.run ? g.stepDef.to : g.stepDef.zone) : null;
    if (g.quest) h += `<h3>The Hunt</h3>` + item({ icon: 'star', cls: 'goal', tag: chName(g.quest), t: esc(g.quest.title), s: esc(g.run ? G.text : `Continues in ${ZONES[g.stepDef.zone].name}`), right: G.travel ? btn('follow', '', g.run ? 'Go' : 'Resume', 'class="primary"') : '<span class="tag">In progress</span>' });
    h += `<h3>World boss</h3>${this.raidHtml(g)}`;
    const row = id => {
      const z = ZONES[id], open = g.canGo(id) || target === id, here = id === g.zone || ZONES[g.zone].parent === id, fare = g.fare(id);
      const tags = [z.real ? 'Earth' : `Sector ${z.sector}`, z.rules && z.rules !== 'pve' ? z.rules : '', z.raid ? 'World boss' : ''].filter(Boolean).join(' · ');
      const goal = target && (target === id || ZONES[target]?.parent === id);
      if (!open) return item({ icon: 'lock', col: '#667', cls: 'dim', t: 'Uncharted world', s: `Opens in chapter ${unlockAt(id)}` });
      return item({ icon: z.real ? 'hero' : 'map', col: z.real ? '#c8b090' : '#6fd6ff', cls: goal ? 'goal' : here ? 'on' : '', tag: (goal ? 'Objective · ' : '') + (g.side?.zone === id ? 'Contract · ' : '') + esc(tags), t: esc(z.name), s: esc(z.sub),
        right: here ? '<span class="tag">You are here</span>' : btn('go', id, fare ? `¢ ${fmt(fare)}` : 'Travel', fare > g.d.cr ? 'disabled' : '') });
    };
    const ids = [...MAP_ZONES].sort((a, b) => unlockAt(a) - unlockAt(b));
    h += `<h3>The OASIS</h3><div class="cols">${ids.filter(i => !ZONES[i].real).map(row).join('')}</div>`;
    h += `<h3>The real world</h3><div class="cols">${ids.filter(i => ZONES[i].real).map(row).join('')}</div>`;
    if (g.run && g.stepDef.k !== 'travel') h += '<p class="note">Travelling away pauses the story. Resume it any time.</p>';
    return h;
  }
  p_hero(g) {
    const st = g.sim.st, d = g.d, pc = v => Math.round(v * 100) + '%';
    let h = `<div class="stats">${[['Level', g.level], ['Experience', g.level >= 99 ? 'Max' : `${fmt(d.xp)} / ${fmt(xpNeed(g.level))}`], ['Health', fmt(st.hp)], ['Damage', fmt(st.dmg)], ['Defence', pc(st.def)], ['Critical', pc(st.crit)], ['Credits', fmt(d.cr)], ['Score', fmt(g.score)]].map(([a, b]) => `<div><span class="lbl">${a}</span><b>${b}</b></div>`).join('')}</div>`;
    if (g.perkPoints) h += `<h3>Choose a perk (${g.perkPoints})</h3><div class="perks">${this.perkHtml()}</div>`;
    const owned = PERKS.map((p, i) => (d.perks[i] ? item({ t: `${p.name} ×${d.perks[i]}`, s: p.desc, icon: 'star', col: '#b99cff' }) : '')).join('');
    if (owned) h += `<h3>Perks</h3><div class="cols">${owned}</div>`;
    h += '<h3>Equipment</h3><div class="cols">' + GEAR.filter(x => g.has(x.id)).map(x => { const on = x.slot > 1 || d.eq[x.slot] === x.i; return item({ icon: gearIcon(x), t: esc(x.name), s: gearText(x), cls: on ? 'on' : '', right: on ? `<span class="tag">${x.slot > 1 ? 'Active' : 'Equipped'}</span>` : btn('equip', x.id, 'Equip') }); }).join('') + '</div>';
    h += '<h3>Abilities</h3><div class="cols">' + ABILITIES.map(a => item({ icon: a.id, cls: g.level >= a.lvl ? '' : 'dim', tag: g.level >= a.lvl ? `${a.cost} energy · ${a.cd} s` : `Level ${a.lvl}`, t: a.name, s: a.desc })).join('') + '</div>';
    h += '<h3>Avatar</h3><div class="chips">' + SKINS.map((s, i) => btn('skin', i, s.name, d.skin === i ? 'class="primary"' : '')).join('') + '</div><p class="note">Other gunters see this look. Story scenes keep Parzival\'s own.</p>';
    const r = g.relics;
    if (r.length) h += '<h3>Keepsakes</h3><div class="cols">' + r.map(id => { const k = KEYS.find(k => k[0] === id); return item({ icon: k ? k[1] : 'gem', col: k ? k[2] : '#a9b4c6', t: esc(RELICS[id][0]), s: esc(RELICS[id][2]) }); }).join('') + '</div>';
    return h;
  }
  p_shop(g) {
    let h = `<p><b style="color:var(--gold)">¢ ${fmt(g.d.cr)}</b> credits</p>`;
    ['Weapons', 'Armour', 'Trinkets'].forEach((n, s) => {
      h += `<h3>${n}</h3><div class="cols">` + GEAR.filter(x => x.slot === s && x.price).map(x => {
        const own = g.has(x.id), on = s < 2 && g.d.eq[s] === x.i;
        return item({ icon: gearIcon(x), t: esc(x.name), s: gearText(x), cls: own ? 'on' : '', right: own ? (s < 2 && !on ? btn('equip', x.id, 'Equip') : '<span class="tag">Owned</span>') : btn('buy', x.id, `¢ ${fmt(x.price)}`, g.d.cr < x.price ? 'disabled' : '') });
      }).join('') + '</div>';
    });
    return h;
  }
  p_journal(g) {
    const n = countBits(g.d.loreA) + countBits(g.d.loreB);
    let h = '';
    if (this.log.length) h += '<h3>Recently heard</h3><div class="list">' + this.log.map((l, i) => [l, i]).slice(-12).reverse().map(([l, i]) => item({ tag: esc(whoName(l.who) || 'Wade'), col: whoCol(l.who), t: `<span class="said">${esc(l.text)}</span>`, right: find(l) ? btn('hear', i, 'Listen') : '' })).join('') + '</div>';
    h += `<h3>Grail Diary · ${n} / ${LORE.length} pages</h3>`;
    if (!n) h += '<p class="note">One page per chapter is hidden somewhere in its world. Look for a floating scroll with a blue glow.</p>';
    h += '<div class="list">' + LORE.map((l, i) => (g.loreFound(i) ? item({ icon: 'book', col: '#6fd6ff', t: esc(l[0]), s: esc(l[1]), right: btn('lore', i, 'Listen') }) : '')).join('') + '</div>';
    const best = Object.values(GAMES).filter(x => x.slot !== undefined && g.d.best[x.slot]);
    h += `<h3>Record</h3><div class="stats">${[['Foes defeated', fmt(g.d.kills)], ['World bosses', fmt(g.d.raids)], ['Contracts', `${countBits(g.d.side)} / ${SIDE.length}`], ['Time played', `${Math.floor(g.d.time / 3600)}h ${Math.floor(g.d.time / 60) % 60}m`], ...best.map(x => [x.name, fmt(g.d.best[x.slot])])].map(([a, b]) => `<div><span class="lbl">${a}</span><b>${b}</b></div>`).join('')}</div>`;
    if (g.d.ch < STORY.length - 1) h += '<p class="note">To skip ahead, choose <b>Chapters</b> on the title screen and show all chapters.</p>';
    return h + chapterList(g.d.ch, true);
  }
  p_contracts(g, m) {
    const cs = g.contracts(m.giver).sort((a, b) => (a.done - b.done) || (b.open - a.open) || a.need - b.need);
    let h = `<p class="note">${m.giver ? `${esc(whoName(m.giver))} has work for you.` : 'Optional hunts from the Gunter Herald on Incipio and Sage Morden on Gygax.'} Each pays credits and ${fmt(T.sideScore)} score.</p><div class="list">`;
    for (const c of cs) {
      const on = g.side?.i === c.i;
      h += item({ icon: c.done ? 'check' : c.open ? 'sword' : 'lock', col: c.done ? '#6fe39a' : c.open ? '#6fd6ff' : '#667', cls: on ? 'on' : c.open && !c.done ? '' : 'dim', tag: `${esc(ZONES[c.zone].name)} · ¢ ${fmt(c.cr)}`, t: esc(c.title), s: c.open || c.done ? esc(c.text) : `Available from chapter ${c.need}`,
        right: c.done ? '<span class="tag">Done</span>' : on ? btn('drop', '', 'Abandon') : c.open ? btn('accept', c.i, 'Accept') : '' });
    }
    return h + '</div>';
  }
  p_board(g) {
    const rows = g.board();
    return `<table class="board">${rows.map((r, i) => `<tr class="${r.me ? 'me' : r.sixer ? 'sixer' : r.live ? 'live' : r.score ? '' : 'zero'}"><td>${String(i + 1).padStart(2, '0')}</td><td>${esc(r.name)}${r.live ? ' ◆' : ''}</td><td>${String(r.score).padStart(7, '0')}</td></tr>`).join('')}</table><p class="note">Keys and gates earn the big points. World bosses, contracts, diary pages, flawless puzzles and arcade wins add to your total. ◆ marks a live player.</p>`;
  }
  p_social(g) {
    const st = this.app.link.status;
    let h = `<h3>World boss</h3>${this.raidHtml(g)}<h3>Gunters online</h3>`;
    if (!g.net) h += `<p class="note">${st === 'connecting' || st === 'retrying' ? 'Connecting to the live OASIS…' : 'You are playing solo. AI gunters join you against world bosses.'}</p>${st === 'off' && this.app.link.client ? btn('online', '', 'Go online', 'class="primary"') : ''}`;
    else if (!g.peers.size) h += '<p class="note">Nobody else is in this instance yet. AI gunters will help with world bosses until someone arrives.</p>';
    else h += '<div class="list">' + [...g.peers.values()].map(p => item({ icon: 'hero', col: '#6fd6ff', tag: `Level ${p.lvl} · ${p.ch >= 40 ? 'Hunt complete' : chName(STORY[p.ch])}`, t: esc(p.name), s: esc(ZONES[p.zone].name), right: btn('join', p.id, 'Join') })).join('') + '</div>';
    return h + this.p_emote(g);
  }
  p_emote() {
    return `<h3>Emotes</h3><div class="chips">${EMOTES.map((e, i) => btn('emote', i, e[0].toUpperCase() + e.slice(1))).join('')}</div><h3>Call out</h3><div class="chips">${PHRASES.map((e, i) => btn('say', i, `<kbd>${i + 1}</kbd> ${esc(e)}`)).join('')}</div>`;
  }
}
