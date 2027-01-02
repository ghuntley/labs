// Dialogue, choices, loot, crafting, death and chapter results.
import { T } from '../core/tuning.js';
import { TIERS } from '../core/data.js';
import * as S from '../core/state.js';
import { CHAPTERS } from '../story/chapters.js';
import { lineKey } from './cues.js';
import { icon } from './icons.js';
import { $, esc, el, btn, text, html, show, cls, replay, speaker, boxName, tierCol, item, itemIcon, clock } from './dom.js';

const QUIPS = ['The audience is demanding a refund.', 'Somewhere, a trillion aliens just groaned.', 'That one is going in the blooper reel.', 'Donut will deny knowing you.', 'Have you tried not standing there?', 'The System AI rates that death a solid six.'];
const PANELS = { talk: 'talk', ask: 'ask', boxes: 'boxes', craft: 'craft', menu: 'cmenu', dead: 'dead', end: 'end' };

export class Scenes {
  constructor(o) {
    this.o = o; this.sound = o.sound; this.mode = '';
    this.shown = document.createTextNode(''); this.rest = el('span', 'rest'); $('talktext').append(this.shown, this.rest);
    $('talkbox').onclick = () => this.advance();
    $('skip').onclick = e => { e.currentTarget.blur(); this.skip(); };
    $('auto').onclick = e => { e.currentTarget.blur(); o.setAuto(!o.auto()); this.syncAuto(); };
    $('openbox').onclick = () => this.openBox(); $('openall').onclick = () => this.openAll();
    $('crafthit').addEventListener('pointerdown', e => { e.preventDefault(); this.g?.craftHit(); });
    $('crafthit').addEventListener('click', e => { if (e.detail === 0) this.g?.craftHit(); });
    $('retry').onclick = () => this.retry(); $('next').onclick = () => o.next();
    $('deadquit').onclick = $('endquit').onclick = () => o.quit();
  }
  bind(g) { this.g = g; this.mode = ''; this.line = null; this.voice = null; this.wait = 0; for (const id of Object.values(PANELS)) show($(id), false); document.body.dataset.mode = ''; this.syncAuto(); }
  syncAuto() { $('auto').setAttribute('aria-pressed', String(!!this.o.auto())); }

  // ------------------------------------------------------------ dialogue
  say(line) {
    const g = this.g, [name, col] = speaker(line.who), box = $('talkbox'), w = line.who;
    this.line = line; this.t = 0; this.after = 0; this.n = -1;
    box.className = w === 'n' ? 'n' : w === 'sys' || w === 'card' ? 'sys' : w === 'ach' ? 'sys ach' : w === 'ann' || w === 'host' ? 'ann' : /chat$/.test(w) ? 'chat' : '';
    box.style.setProperty('--c', w === 'ach' ? tierCol(line.box?.tier || 'gold') : col);
    box.dataset.who = w;
    text($('talkwho'), w === 'ach' ? 'New achievement!' : w === 'card' ? '' : name);
    show($('talktitle'), !!line.title); text($('talktitle'), line.title || '');
    show($('talkreward'), !!line.box); if (line.box) text($('talkreward'), `Reward: ${boxName(line.box)}`);
    const showName = g.beat?.t === 'show' ? g.beat.a?.[0] : ''; show($('showtag'), !!showName); if (showName) text($('showname'), showName);
    this.voice = this.sound?.line(lineKey(w, line.text), 5, w === 'ach' ? 0.35 : 0.05, !this.voice) || null;
    this.late = !!this.voice?.silent && !!this.sound.ctx && !this.sound.muted && this.sound.vol.voice > 0;
    if (this.voice?.silent) this.voice = null;
    cls(box, 'voiced', !!this.voice);
    // decode what comes next
    const nx = g.queueL?.find(x => x[0] === 'say' || x[0] === 'card' || x[0] === 'ach');
    if (nx) this.sound?.warm(lineKey(nx[0] === 'say' ? nx[1] : nx[0], nx[2]));
    this.reveal(this.voice || this.o.instant?.() ? line.text.length : 0);
  }
  reveal(n) {
    const t = this.line.text; n = Math.min(t.length, Math.floor(n));
    if (n === this.n) return; this.n = n;
    this.shown.data = t.slice(0, n); this.rest.textContent = t.slice(n);
    if (!this.voice) cls($('talkbox'), 'done', n >= t.length);
  }
  get talking() { const v = this.voice; return !!v && this.sound.speaking === v && !v.silent && !v.over; }
  advance() {
    const g = this.g; if (!g || g.mode !== 'talk' || !this.line) return;
    if (this.t < 0.12) return; // one press, one line
    if (this.n < this.line.text.length) { this.reveal(1e9); return; }
    this.sound?.hush(T.voiceHoldS); this.voice = null; g.advance();
  }
  skip() { const g = this.g; if (g?.mode !== 'talk') return; this.sound?.hush(); this.voice = null; g.skipTalk(); }
  stepTalk(dt) {
    const g = this.g, L = this.line; if (!L) return;
    this.t += dt;
    let done;
    if (this.voice) {
      const v = this.voice;
      if ((v.pending && this.t > T.voiceWaitS) || v.silent || (this.sound.speaking === v && !this.sound.audible && this.t > 0.5)) { if (this.sound.speaking === v) this.sound.hush(); this.voice = null; this.late = false; cls($('talkbox'), 'voiced', false); this.reveal(1e9); return; }
      done = !this.talking || this.t > v.d + v.delay + T.voiceWaitS + 1;
      cls($('talkbox'), 'done', done);
      if (done && !this.o.auto()) cls($('talkbox'), 'voiced', false);
    } else {
      // the audio context can take a moment to wake after the first tap
      if (this.late && this.t < 1.5 && this.sound.audible) { this.late = false; this.say(L); return; }
      if (this.n < L.text.length) this.reveal(this.t * T.typeCharsPerS); done = this.n >= L.text.length;
    }
    if (done) {
      this.after += dt;
      for (const e of g.ents) if (e.talk && (this.voice || this.after > 1.5)) e.talk = false;
      const gap = this.voice ? T.autoGapS : T.autoReadBaseS + L.text.length / (T.readCharsPerS * 1.6);
      if (this.o.auto() && this.after > gap) this.advance();
    }
  }

  // ------------------------------------------------------------ modes
  handle(g, evs) {
    for (const e of evs) {
      if (e.t === 'line' && e.line === g.line) this.say(e.line);
      else if (e.t === 'box') this.loot(e);
      else if (e.t === 'craft') { text($('craftmsg'), e.ok ? (e.perfect ? 'Perfect!' : 'Nice work') : 'Missed. The zone widens a little.'); if (!e.ok) replay($('craftbar'), 'miss'); this.craftSteps(); }
    }
  }
  enter(m) {
    const g = this.g, q = g.goal, prev = this.mode; this.mode = m;
    document.body.dataset.mode = m;
    const seen = document.body.dataset.seen || ''; if (!seen.split(' ').includes(m)) document.body.dataset.seen = (seen + ' ' + m).trim();
    for (const k in PANELS) show($(PANELS[k]), k === m && m !== 'dead' && m !== 'end');
    if (prev === 'talk' && m !== 'talk') { if (this.voice && this.sound.speaking === this.voice) this.sound.hush(); this.voice = null; this.line = null; }
    const focus = id => { if (!this.o.touch()) $(id)?.focus({ preventScroll: true }); };
    this.t0 = 0;
    if (m === 'ask') {
      text($('askq'), q.text);
      const style = S.has(g.s, 'style');
      $('choices').replaceChildren(...q.choices.map(([h, label], i) => btn(`<kbd>${i + 1}</kbd><span>${esc(label)}</span>${style && h >= 2 ? `<em title="Crowd appeal">${'★'.repeat(Math.min(5, h))}</em>` : ''}`, () => { if (this.t0 > 0.25) g.choose(i); })));
      if (this.o.pad()) $('choices').firstChild.focus({ preventScroll: true });
    } else if (m === 'boxes') { $('boxloot').replaceChildren(); this.boxHead(); focus('openbox'); }
    else if (m === 'craft') { text($('craftname'), q.recipe.name); text($('craftmsg'), 'Stop the needle in the zone'); this.craftSteps(); }
    else if (m === 'menu') this.o.menu.open(g, this.o.coop());
    else if (m === 'dead') { text($('deadwhy'), g.why || ''); text($('deadquip'), QUIPS[(g.s.deaths + g.ch.n) % QUIPS.length]); }
    else if (m === 'end') this.results();
  }
  update(dt) {
    const g = this.g; if (!g) return;
    if (g.mode !== this.mode) this.enter(g.mode);
    this.t0 += dt;
    const q = g.goal;
    switch (this.mode) {
      case 'talk': if (g.line && g.line !== this.line) this.say(g.line); this.stepTalk(dt); break;
      case 'craft': {
        const w = T.craftWindow + q.miss * 0.08, z = $('craftzone'), pf = $('craftperfect');
        z.style.left = (q.zone - w / 2) * 100 + '%'; z.style.width = w * 100 + '%';
        pf.style.left = (0.5 - T.craftPerfect / w / 2) * 100 + '%'; pf.style.width = T.craftPerfect / w * 100 + '%';
        $('craftneedle').style.left = q.pos * 100 + '%';
        text($('crafttime'), q.limit ? '· ' + clock(q.limit) : '');
        break;
      }
      case 'dead': if (this.t0 > T.retryDelayS * (this.o.fast ? 0.2 : 1) && $('dead').hidden) { show($('dead'), true); if (!this.o.touch()) $('retry').focus({ preventScroll: true }); } break;
      case 'end':
        if (this.t0 > (this.o.fast ? 0.1 : 0.6) && $('end').hidden) { show($('end'), true); if (!this.o.touch()) $(g.result.last ? 'endquit' : 'next').focus({ preventScroll: true }); }
        if (!$('end').hidden) { const k = Math.min(1, (this.t0 - 0.6) / 0.9); text($('endscore'), Math.round(g.result.score * (this.o.fast ? 1 : 1 - (1 - Math.max(0, k)) ** 3)).toLocaleString('en-US')); }
        break;
    }
  }
  retry() { if (this.g?.mode === 'dead' && !$('dead').hidden) { this.sound?.hush(); this.g.retry(); } }

  // ------------------------------------------------------------ loot
  boxHead() {
    const g = this.g, left = g.boxesLeft, bq = g.boxGoal, b = left > 0 ? g.s.boxes[0] : bq.got.at(-1)?.b;
    if (!b) return;
    $('boxes').firstElementChild.style.setProperty('--c', tierCol(b.tier));
    text($('boxcount'), left > 0 ? `${b.who === 'donut' ? "Donut's loot" : 'Loot'} · ${bq.n + 1} of ${bq.total}` : 'All boxes opened');
    text($('boxname'), boxName(b));
    html($('boxqueue'), g.s.boxes.slice(0, Math.min(left, 14)).map(x => icon('chest', tierCol(x.tier))).join(''));
    html($('openbox'), left > 0 ? `${bq.n ? 'Open next' : 'Open'} <kbd>Space</kbd>` : 'Continue <kbd>Space</kbd>');
    show($('openall'), left > 1);
  }
  lootRow([id, n], k) { const it = item(id); const li = el('li', '', `${itemIcon(id)}<div><b>${id === 'gold' ? `${n} gold` : esc(it.name) + (n > 1 ? ` ×${n}` : '')}</b><small>${esc(it.desc)}</small></div>`); li.style.setProperty('--i', tierCol(it.tier)); li.style.setProperty('--k', Math.min(k, 12)); return li; }
  loot(e) { if (this.bulk) return; $('boxloot').replaceChildren(...e.items.map((x, k) => this.lootRow(x, k))); this.boxHead(); }
  openBox() {
    const g = this.g; if (g?.mode !== 'boxes' || this.t0 < 0.2) return;
    if (g.boxesLeft > 0) g.openNext(); else g.closeBoxes();
  }
  openAll() {
    const g = this.g; if (g?.mode !== 'boxes') return;
    const all = new Map(); let r;
    while ((r = g.openNext())) for (const [id, n] of r.items) all.set(id, (all.get(id) || 0) + n);
    this.bulk = true; this.o.flush(); this.bulk = false;
    $('boxloot').replaceChildren(...[...all].sort((a, b) => (TIERS[item(b[0]).tier]?.rank ?? -1) - (TIERS[item(a[0]).tier]?.rank ?? -1)).map((x, k) => this.lootRow(x, k)));
    this.boxHead(); if (!this.o.touch()) $('openbox').focus({ preventScroll: true });
  }
  craftSteps() { const q = this.g.goal; if (q?.recipe) html($('craftsteps'), q.recipe.steps.map((s, i) => `<li class="${i < q.n ? 'ok' : i === q.n ? 'now' : ''}">${esc(s)}</li>`).join('')); }

  results() {
    const g = this.g, r = g.result, nx = CHAPTERS[r.ch];
    text($('endkicker'), r.last ? 'The crawl continues…' : `Chapter ${r.ch} complete`);
    text($('endtitle'), r.last ? 'To be continued' : r.title); text($('endscore'), '0');
    $('end').dataset.score = r.score; $('end').dataset.ch = r.ch;
    const rows = r.last ? [['Total score', g.s.score.toLocaleString('en-US')], ['Kills', g.s.kills], ['Achievements', g.s.ach.length + g.s.feats.length], ['Level', g.s.lvl], ['Boxes opened', g.s.opened], ['Deaths', g.s.deaths]]
      : [['Time', clock(r.time)], ['Kills', r.kills], ['Deaths', r.deaths], ['Level', g.s.lvl], ['Achievements', g.s.ach.length + g.s.feats.length], ['Total', g.s.score.toLocaleString('en-US')]];
    html($('endstats'), rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join(''));
    text($('endnote'), r.last ? 'Carl, Donut and Mongo descend to the third floor. Thanks for watching Dungeon Crawler World.' : `Next: Chapter ${nx.n}, ${nx.title}` + (r.skipped ? ' · Skipped objectives keep this chapter off the leaderboard.' : ''));
    show($('next'), !r.last); text($('endquit'), r.last ? 'Return to title' : 'Save and quit');
  }

  /** Keyboard and gamepad handling outside of play. Returns true when used. */
  key(a) {
    const g = this.g; if (!g) return false;
    const ok = a === 'enter' || a === 'roll' || a === 'use' || a === 'light' || (a === 'click' && g.mode === 'talk');
    switch (g.mode) {
      case 'talk': if (a === 'skip') { this.skip(); return true; } if (ok) { this.advance(); return true; } if (a === 'taunt') { this.o.setAuto(!this.o.auto()); this.syncAuto(); return true; } return false;
      case 'ask': { const m = /^s(\d)$/.exec(a); if (m) { if (this.t0 > 0.25) g.choose(+m[1]); return true; } return this.nav(a, [...$('choices').children]); }
      case 'boxes': if (a === 'roll' || a === 'use') { this.openBox(); return true; } return false;
      case 'craft': if (ok) { g.craftHit(); return true; } return false;
      case 'menu':
        if (a === 'menu' || a === 'esc' || a === 'map') { g.closeMenu(); return true; }
        if (this.o.pad()) { if (a === 'cycle' || a === 'item') { this.o.menu.step(a === 'item' ? -1 : 1); return true; } if (a === 'stomp') { g.closeMenu(); return true; } return this.nav(a, [...$('cmenu').querySelectorAll('#menubody button:not(:disabled), #menuclose')]); }
        return false;
      case 'dead': if (a === 'roll' && this.o.pad()) { this.retry(); return true; } return false;
      case 'end': if (a === 'roll' && this.o.pad() && !$('end').hidden) { g.result.last ? this.o.quit() : this.o.next(); return true; } return false;
    }
    return false;
  }
  nav(a, list) {
    if (!list.length) return false;
    const i = list.indexOf(document.activeElement);
    const d = { back: 1, taunt: 1, fwd: -1, potion: -1 }[a];
    if (d && (this.o.pad() || this.g.mode === 'ask')) { list[(i + d + list.length) % list.length].focus(); return true; }
    if ((a === 'roll' || a === 'light') && this.o.pad()) { (list[i] || list[0]).click(); return true; }
    return false;
  }
}
