// The heads-up display: bars, objective, hotbar, nameplates, minimap, toasts and captions.
import { T } from '../core/tuning.js';
import { ABILITIES, HOTBAR, SKILLS, ITEMS, BOSSES } from '../core/data.js';
import * as S from '../core/state.js';
import * as N from '../core/net.js';
import { clamp, dist, wrap } from '../core/util.js';
import { captionPages } from '../core/spoken.js';
import { icon } from './icons.js';
import { SLOT_KEYS, keyName } from './input.js';
import { $, esc, el, text, html, show, cls, bar, replay, speaker, boxName, tierCol, item, itemIcon, clock } from './dom.js';

const STATUS = { iron: 'Iron Skin', might: 'Double damage', immune: 'Immune', poison: 'Poisoned', taint: 'Tainted: no healing', buzzed: 'Buzzed' };
const CHATTERS = ['xXglorpXx', 'voidmom', 'KuaFan88', 'tentacle_tim', 'orcbait', 'snarkle', 'moonpie', 'Zzyzx', 'catperson9', 'blorbo'];
const CHATCOL = ['#ff8a8a', '#8ad0ff', '#a0f0a0', '#ffd080', '#e0a0ff', '#80f0e0'];
export const QUICK_ITEMS = ['healscroll', 'ironskin', 'antidote', 'smoothie', 'bandage', 'spikemod', 'alarmmod', 'mana', 'toast', 'biscuit'];
const PINNED = ['heal', 'potion', 'missile', 'bomb'];
const cdMax = a => a === 'heal' ? T.healCooldownS : a === 'potion' ? T.potionCooldownS : a === 'taunt' ? T.tauntCooldownS : a === 'heavy' ? T.heavyCooldownS : a === 'stomp' ? T.stompCooldownS : ABILITIES[a]?.cd || 1;

/** The consumable the quick-item key reaches for. */
export function quickItem(g) {
  const s = g.s, p = g.p, has = id => S.count(s, id) > 0;
  if (!S.has(s, 'inventory') || p.cat) return null;
  if (p.debuffs.taint && has('smoothie')) return 'smoothie';
  if (p.debuffs.poison && has('antidote')) return 'antidote';
  if (p.hp < p.max * 0.6) for (const id of ['healscroll', 'bandage', 'biscuit']) if (has(id)) return id;
  if (p.mana < 2 && g.donut && g.donut.mana < 3) for (const id of ['mana', 'toast']) if (has(id)) return id;
  return ['ironskin', 'spikemod', 'alarmmod', 'healscroll', 'bandage', 'mana', 'toast', 'smoothie', 'antidote', 'biscuit'].find(has) || null;
}

class Lag {
  constructor(e) { this.e = e; this.fill = e.querySelector('.fill'); this.lag = e.querySelector('.lag'); this.label = e.querySelector('span'); this.v = this.l = 1; this.wait = 0; }
  set(v, dt, label) {
    v = clamp(v, 0, 1);
    if (v < this.v - 0.001) this.wait = T.barLagMs / 1000;
    this.v = v;
    if (this.l < v) this.l = v; else if ((this.wait -= dt) <= 0) this.l = Math.max(v, this.l - dt / T.barDrainS * 0.5);
    bar(this.fill, v); if (this.lag) bar(this.lag, this.l);
    if (label !== undefined && this.label) text(this.label, label);
  }
}

/** Draw the level from above. `span` is metres across, or 0 to fit the whole level. */
export function drawMap(c, g, span = 0, yaw = 0) {
  const x = c.getContext('2d'), W = c.width, H = c.height, L = g.L, p = g.p;
  x.setTransform(1, 0, 0, 1, 0, 0); x.clearRect(0, 0, W, H);
  let k, cx, cz;
  if (span) { k = W / span; cx = p.x; cz = p.z; } else { k = Math.min(W / (L.x1 - L.x0 + 6), H / (L.z1 - L.z0 + 6)); cx = (L.x0 + L.x1) / 2; cz = (L.z0 + L.z1) / 2; }
  const co = Math.cos(yaw), si = Math.sin(yaw);
  // forward (+z when yaw = 0) is up; screen right is -x
  const P = (wx, wz) => { const dx = wx - cx, dz = wz - cz, f = dx * si + dz * co, r = -dx * co + dz * si; return [W / 2 + r * k, H / 2 - f * k]; };
  const quad = (q, pad) => { x.beginPath(); [[q.x0 - pad, q.z0 - pad], [q.x1 + pad, q.z0 - pad], [q.x1 + pad, q.z1 + pad], [q.x0 - pad, q.z1 + pad]].forEach(([a, b], i) => x[i ? 'lineTo' : 'moveTo'](...P(a, b))); x.closePath(); x.fill(); };
  x.fillStyle = 'rgba(150,120,200,.55)'; for (const q of L.rects) quad(q, 1.5 / k + 0.2);
  x.fillStyle = '#241a33'; for (const q of L.rects) quad(q, 0);
  const R = span ? 3.5 : 5;
  const dot = (o, col, r = R, shape) => {
    let [a, b] = P(o.x, o.z);
    if (span) { const dx = a - W / 2, dy = b - H / 2, d = Math.hypot(dx, dy), m = W / 2 - 8; if (d > m) { if (!shape) return; a = W / 2 + dx / d * m; b = H / 2 + dy / d * m; } }
    x.fillStyle = col; x.beginPath();
    if (shape === 'd') { x.moveTo(a, b - r * 1.6); x.lineTo(a + r * 1.6, b); x.lineTo(a, b + r * 1.6); x.lineTo(a - r * 1.6, b); } else x.arc(a, b, r, 0, 7);
    x.fill();
  };
  for (const pr of g.props) if (pr.model === 'stairwell') dot(pr, '#ffe080', R * 1.6, 'd');
  for (const e of g.ents) {
    if (e.gone || e.hidden || e === p) continue;
    if (e.dead) { if (e.team === 'foe' && !e.small) { const [a, b] = P(e.x, e.z); x.strokeStyle = '#777'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(a - 3, b - 3); x.lineTo(a + 3, b + 3); x.moveTo(a + 3, b - 3); x.lineTo(a - 3, b + 3); x.stroke(); } continue; }
    if (e.team === 'foe' || e.team === 'chaser' || e.monster) dot(e, '#ff4040', e.boss || e.team === 'chaser' ? R * 2 : R);
    else if (e === g.cat) dot(e, '#ff9a30');
    else if (e.team === 'peer' || e.crawler || e.ally) dot(e, '#5aa0ff');
    else dot(e, '#f0f0f0', R * 0.8);
  }
  const q = g.goal;
  if (q && !q.done) { if (q.targets) for (const t of q.targets) { if (!t.done) dot(t.e || t.pr, '#ffc94a', R, 'd'); } else if (q.pt && q.kind !== 'survive' && !(q.kind === 'fight' && q.engaged)) dot(q.pt, '#ffc94a', R * 1.2, 'd'); }
  const [a, b] = P(p.x, p.z); x.save(); x.translate(a, b); x.rotate(-(p.yaw - yaw)); x.fillStyle = '#50f080'; x.strokeStyle = '#000'; x.lineWidth = 1.5;
  x.beginPath(); x.moveTo(0, -R * 2.2); x.lineTo(R * 1.5, R * 1.6); x.lineTo(0, R * 0.8); x.lineTo(-R * 1.5, R * 1.6); x.closePath(); x.fill(); x.stroke(); x.restore();
}

export class Hud {
  constructor(view, input) {
    this.view = view; this.input = input; this.root = $('hud');
    this.hp = new Lag($('hpbar')); this.mp = new Lag($('mpbar')); this.xp = new Lag($('xpbar')); this.chp = new Lag($('chpbar')); this.cmp = new Lag($('cmpbar')); this.boss = new Lag($('bossbar'));
    $('caticon').innerHTML = icon('cat'); $('btn-menu').innerHTML = icon('menu'); $('btn-gift').innerHTML = icon('gift');
    this.pads = {};
    for (const [a, i] of [['light', 'fist'], ['heavy', 'heavy'], ['stomp', 'foot'], ['roll', 'roll']]) { const b = $('t-' + a); b.innerHTML = icon(i) + '<i class="cd"></i>'; this.pads[a] = b; }
    this.plates = new Map(); this.hits = { myhit: { t: 0 }, theirhit: { t: 0 }, callout: { t: 0 } }; this.threats = []; this.slots = []; this.pt = { x: 0, y: 0 };
    this.opts = { nums: true, subs: true, chat: true };
    this.upright = matchMedia('(orientation: portrait) and (max-width: 700px)'); this.upright.addEventListener?.('change', () => this.arrange());
    this.reset();
  }
  reset() {
    for (const id of ['feed', 'chat', 'toasts', 'plates', 'roster', 'hotbar', 'status']) $(id).replaceChildren();
    for (const id of ['bark', 'refuse']) { $(id).replaceChildren(); $(id)._h = $(id)._t = undefined; $(id).classList.remove('on'); }
    for (const id in this.hits) { this.hits[id].t = 0; $(id).className = id === 'callout' ? '' : 'hit'; }
    this.cap = null; this.shelf = 0; this.focus = null; this.focusT = 0; this.far = 0; this.sig = ''; this.root.dataset.crowd = this.root.dataset.crowdb = '';
    $('banner').classList.remove('on'); show($('hint'), false); show($('intro'), false); show($('prompt'), false); show($('marker'), false);
    this.plates.clear(); this.threats = []; this.slots = []; this.slotKey = ''; this.sel = 0;
    this.timers = []; this.toastQ = []; this.toastOn = []; this.barkT = this.refuseT = this.hintT = this.bannerT = 0; this.slowT = 0; this.mapT = 0;
    for (const l of [this.hp, this.chp, this.boss]) l.v = l.l = 0;
  }
  /** On upright touch screens the thumbs own the bottom, so captions ride under the top bar. */
  arrange() {
    const up = this.dev === 'touch' && this.upright.matches, c = $('caps');
    cls(this.root, 'upright', up);
    if (up && c.parentNode !== $('tc')) $('callrow').after(c); else if (!up && c.parentNode !== $('bc')) $('bc').prepend(c);
  }
  measure() {

    const h = $('hotbar').offsetHeight || $('ridehud').offsetHeight; if (h !== this.hb) { this.hb = h; this.root.style.setProperty('--hb', h + 'px'); }
    this.fit();
  }
  /** Keeps words out of the middle of the screen: when the stacks at the top or bottom grow
   * too tall, the least important readouts step aside until there is room again. */
  fit() {
    const H = this.view.stage.h, tc = $('tc'), bc = $('bc'), R = this.root;
    const set = (k, n) => { const v = n ? String(n) : ''; if ((R.dataset[k] || '') !== v) R.dataset[k] = v; };
    set('crowd', 0); set('crowdb', 0);
    const lim = H * T.hudEdgeShare;
    let n = 0;
    while (n < 4 && tc.getBoundingClientRect().bottom > lim) set('crowd', ++n);
    n = 0;
    while (n < 2 && H - bc.getBoundingClientRect().top > lim) set('crowdb', ++n);
  }
  later(t, fn) { this.timers.push({ t, fn }); }
  key(a) { return this.input ? keyName(this.input.keyFor(a)) : ''; }
  get dev() { return this.input?.device || 'keys'; }

  // ------------------------------------------------------------ messages
  feed(h, tone = '') {
    const f = $('feed'), d = el('div', tone, h); f.append(d);
    while (f.children.length > 6) f.firstChild.remove();
    this.later(5, () => d.classList.add('out')); this.later(5.6, () => d.remove());
  }
  chat(t) {
    if (!this.opts.chat) return;
    const c = $('chat'), i = Math.random() * CHATTERS.length | 0, d = el('div', '', `<b style="color:${CHATCOL[i % 6]}">${CHATTERS[i]}</b>${esc(t)}`); c.append(d);
    while (c.children.length > 4) c.firstChild.remove();
    this.later(7, () => d.classList.add('out')); this.later(7.6, () => d.remove());
  }
  toast(o) { if (this.toastQ.length < 8) this.toastQ.push(o); }
  stepToasts(dt) {
    // one announcement at a time
    if (this.bannerT > 0 && !this.toastOn.length) return;
    for (const t of this.toastOn) { t.t -= dt; if (t.t <= 0 && !t.out) { t.out = true; t.e.classList.add('out'); } if (t.t < -0.35) t.e.remove(); }
    this.toastOn = this.toastOn.filter(t => t.t >= -0.35);
    // a banner that arrives over a toast sends it back to the queue
    if (this.bannerT > 0 && this.toastOn.length) { for (const t of this.toastOn) { t.e.remove(); if (!t.out && t.age < 1.5) this.toastQ.unshift(t.o); } this.toastOn = []; return; }
    if (this.toastQ.length && !this.toastOn.length) {
      const o = this.toastQ.shift(), e = el('div', 'toast' + (o.mini ? ' mini' : ''), `${icon(o.icon || 'trophy', o.col)}<div>${o.kicker ? `<div class="lbl">${esc(o.kicker)}</div>` : ''}<b>${esc(o.title)}</b>${o.text ? `<p>${esc(o.text)}</p>` : ''}${o.extra ? `<em>${esc(o.extra)}</em>` : ''}</div>`);
      if (o.col) e.style.setProperty('--c', o.col);
      $('toasts').append(e); this.toastOn.push({ e, o, t: o.dur || (o.mini ? 2.6 : T.toastS), age: 0 });
    }
    for (const t of this.toastOn) t.age += dt;
  }
  banner(kicker, title, sub = '', dur = T.bannerS) { text($('bkicker'), kicker); text($('btitle'), title); text($('bsub'), sub); replay($('banner'), 'on'); this.bannerT = dur; }
  /** How many characters of caption fit in a couple of lines on this screen. */
  captionRoom() {
    const { w, h } = this.view.stage, touch = this.dev === 'touch';
    if (this.root.classList.contains('upright')) return w < 380 || h < 720 ? T.captionCharsTight : T.captionCharsPhone;
    if (h <= 560) return touch ? Math.round(clamp((w - 350) / 3.6, 70, 130)) : T.captionCharsPhone * 1.2;
    return touch ? T.captionCharsPhone * 1.4 : T.captionChars;
  }
  bark(who, t, dur = 3, title) {
    const [name, col] = speaker(who), head = title || name;
    const pages = captionPages(t, Math.max(48, this.captionRoom() - (head ? head.length * (title ? 1 : 0.6) : 0)));
    const total = pages.reduce((s, p) => s + p.length, 0), speak = Math.max(0.5, dur - 0.4);
    let at = 0;
    this.cap = { dur, i: -1, pages: pages.map((p, i) => { const o = { at, h: (head && (!title || i === 0) ? `<b style="color:${col}">${esc(head)}</b>` : '') + (who === 'n' ? `<i>${esc(p)}</i>` : esc(p)) }; at += speak * p.length / total; return o; }) };
    this.barkT = dur; $('bark').classList.add('on'); this.page();
  }
  page() {
    const c = this.cap; if (!c) return;
    const t = c.dur - this.barkT; let i = 0;
    while (i + 1 < c.pages.length && c.pages[i + 1].at <= t) i++;
    if (i !== c.i) { c.i = i; html($('bark'), c.pages[i].h); this.sig = ''; }
  }
  refuse(t) {
    if (this.barkT > 0 && this.opts.subs) return this.callout(t, 'bad');
    text($('refuse'), t); $('refuse').classList.add('on'); this.refuseT = 1.4;
  }
  hint(h, dur = 5) { html($('hint'), h); show($('hint'), !!h); this.hintT = dur; }

  // All text stays at the edges of the screen: hits add up beside the bars they move.
  num(id, n, c = '') {
    if (!this.opts.nums) return;
    const h = this.hits[id], e = $(id);
    if (c === 'other' && h.t > 0.3 && h.c !== 'other') return;
    h.sum = h.t > 0 && h.c === c ? h.sum + n : n; h.c = c; h.t = T.combatTextS;
    e.textContent = (c === 'hurt' ? '−' : c === 'heal' ? '+' : '') + Math.round(h.sum) + (c === 'crit' ? '!' : '');
    e.className = 'hit ' + c; replay(e, 'on');
  }
  callout(t, c = '') { const e = $('callout'); e.textContent = t; e.className = c; replay(e, 'on'); this.hits.callout.t = T.combatTextS * 1.4; }

  // ------------------------------------------------------------ events
  handle(g, evs) {
    for (const e of evs) switch (e.t) {
      case 'hit':
        if (e.kind === 'ally' && e.e.team !== 'foe') break;
        if (e.src === g.p || this.focusT <= 0) { this.focus = e.e; this.focusT = 4; }
        if (e.blocked) { if (e.src === g.p) this.callout('Blocked', 'dim'); break; }
        if (e.dot && e.n < 3) break;
        this.num('theirhit', e.n, e.crit ? 'crit' : e.src === g.p ? '' : 'other'); break;
      case 'hurt': if (e.n > 0) this.num('myhit', e.n, 'hurt'); break;
      case 'heal': if (e.n > 0) this.num('myhit', e.n, 'heal'); break;
      case 'dodge': this.callout('Perfect dodge!'); break;
      case 'weak': this.callout(e.stun ? 'Stunned!' : 'Weak spot!', 'gold'); break;
      case 'note': if (/multi-kill|FIREBALL/.test(e.text)) this.callout(e.text, 'gold'); else this.feed(esc(e.text), e.tone); break;
      case 'feed': this.feed(esc(e.text), e.tone); break;
      case 'refuse': this.refuse(e.why); break;
      case 'chat': this.chat(e.text); break;
      case 'loot': { const it = item(e.id); this.feed(`${itemIcon(e.id)}${e.id === 'gold' ? `+${e.n} gold` : esc(it.name) + (e.n > 1 ? ` ×${e.n}` : '')}`, e.id === 'gold' ? 'gold' : ''); break; }
      case 'codex': this.feed(`${icon('book')}Codex: ${esc(e.title)}`, 'dim'); break;
      case 'learn': { const A = ABILITIES[e.a]; if (A) this.toast({ mini: true, icon: A.icon, kicker: A.donut ? 'Donut learned' : 'New ability', title: A.name, text: A.desc, dur: 4 }); break; }
      case 'skill': if (SKILLS[e.k]) this.feed(`${icon('star2')}${esc(SKILLS[e.k][0])} ${e.n}`, 'gold'); break;
      case 'star': this.toast({ mini: true, icon: 'star2', title: `${e.k === 'silver' ? 'Silver' : 'Bronze'} boss star earned`, col: tierCol(e.k) }); break;
      case 'levelup': this.toast({ mini: true, icon: 'star2', title: `Level ${e.lvl}!`, text: S.has(g.s, 'menu') ? 'A stat point is waiting in your menu.' : '', col: '#ffc94a' }); break;
      case 'favor': this.banner(e.shared ? 'The whole crawl is trending' : 'The audience is on its feet', 'Fan Favorite', `${T.favorMult}× damage for ${T.favorS} seconds`, 2.2); break;
      case 'sponsor': this.feed(`${icon('gift')}A sponsor sent you a Benefactor Box`, 'gold'); break;
      case 'ach': if (!e.staged) this.toast({ icon: 'trophy', kicker: 'New achievement!', title: e.title, text: e.text, extra: e.box ? `Reward: ${boxName(e.box)}` : '', col: e.box ? tierCol(e.box.tier) : undefined, dur: e.dur || T.toastS + 1 }); break;
      case 'raid': if (e.on) this.toast({ mini: true, icon: 'raise', kicker: 'World event', title: e.name, text: 'Every hit you land wounds it. Bring it down together.', col: '#c58bff', dur: 4 }); else if (e.won) this.toast({ mini: true, icon: 'trophy', kicker: 'World event cleared', title: e.name, extra: e.mine ? 'Reward: Gold World Event Box' : '', col: '#ffc94a' }); break;
      case 'debuff': if (STATUS[e.k]) this.feed(esc(STATUS[e.k]), 'pink'); break;
      case 'goal': if (e.g.text) replay($('goal'), 'pop'); break;
      case 'boss': { const d = e.def; text($('introrank'), `${d.rank} · Level ${d.lvl}`); text($('introname'), d.name); text($('introdesc'), d.desc); text($('introclue'), d.clue); text($('bossrank'), `${d.rank} · Lv ${d.lvl}`); text($('bossname'), d.name); this.boss.v = this.boss.l = e.e.hp / e.e.max; break; }
      case 'reset': for (const p of this.plates.values()) p.e.remove(); this.plates.clear(); this.barkT = 0; $('bark').classList.remove('on'); break;
      case 'swap': if (e.on) this.banner('Now playing', 'Princess Donut', '', 1.8); break;
    }
  }

  // ------------------------------------------------------------ hotbar
  buildSlots(g) {
    const p = g.p, q = g.goal, want = q && !q.done && q.kind === 'do' ? q.verb : null;
    let list = p.cat ? ['missile'] : HOTBAR.filter(a => S.available(g.s, a) || a === want);
    if (!p.cat && (S.available(g.s, 'taunt') || want === 'taunt')) list.push('taunt');
    if (g.ride || p.drag) list = [];
    let qi = g.ride ? null : quickItem(g);
    // phones keep the essentials in reach and page through the rest
    let more = 0;
    const room = this.dev === 'touch' ? this.slotRoom() : 99;
    if (qi) list = [...list, 'item'];
    if (list.length > room) {
      const need = want || (q && !q.done ? q.need : null);
      const pinned = [...list.filter(a => a === need), ...list.filter(a => PINNED.includes(a) && a !== need)].slice(0, Math.max(2, room - 3));
      const rest = list.filter(a => !pinned.includes(a)), per = Math.max(1, room - 1 - pinned.length);
      more = Math.ceil(rest.length / per); this.shelf = (this.shelf || 0) % more;
      list = [...pinned, ...rest.slice(this.shelf * per, this.shelf * per + per)];
    }
    qi = list.includes('item') ? qi : null; list = list.filter(a => a !== 'item');
    const key = list.join() + '|' + qi + '|' + this.dev + '|' + (this.input?.rev || 0) + '|' + more + (more ? this.shelf : '');
    if (key === this.slotKey) return;
    this.slotKey = key;
    const box = $('hotbar'); box.replaceChildren(); this.slots = [];
    const add = (act, ic, name, desc, k, c) => {
      const b = el('button', 'slot ' + c, `${icon(ic)}<i class="cd"></i><span class="cds"></span><span class="n"></span><kbd>${esc(k)}</kbd>`);
      b.type = 'button'; b.dataset.act = act; b.dataset.tip = `${name}: ${desc}`; b.setAttribute('aria-label', name); b.tabIndex = -1;
      box.append(b); const s = { a: act, b, cd: b.children[1], cds: b.children[2], n: b.children[3], was: false }; this.slots.push(s); return s;
    };
    list.forEach((a, i) => { const A = ABILITIES[a]; add(a, A.icon, A.name, A.desc, a === 'taunt' ? this.key('taunt') : SLOT_KEYS[i], A.donut ? 'donut' : ''); });
    if (qi) { const it = ITEMS[qi]; add('item', it.icon, it.name, it.desc, this.key('item'), 'item').item = qi; }
    if (more) text(add('more', 'more', 'More abilities', '', '', 'more').n, `${this.shelf + 1}/${more}`);
    if (this.sel >= this.slots.length) this.sel = 0;
  }
  /** How many touch-sized slots fit in one row. */
  slotRoom() {
    const { w, h } = this.view.stage;
    if (w <= 700 && h > w) return Math.floor((w - 12) / 48);
    if (h <= 560) return Math.max(6, Math.floor((w - 347) / 47));
    return Math.max(6, Math.floor((w - (h > w ? 400 : 440)) / 53));
  }
  flip() { this.shelf = (this.shelf || 0) + 1; }
  slotAction(i) { const s = this.slots[i]; return s && s.a !== 'taunt' && s.a !== 'item' ? s.a : null; }
  cycle() { if (this.slots.length) this.sel = (this.sel + 1) % this.slots.length; }
  selected() { return this.slots[this.sel]?.a; }

  // ------------------------------------------------------------ frame
  update(g, dt, coop) {
    for (const t of this.timers) if ((t.t -= dt) <= 0) t.fn();
    if (this.timers.some(t => t.t <= 0)) this.timers = this.timers.filter(t => t.t > 0);
    if (this.barkT > 0) { if ((this.barkT -= dt) <= 0) $('bark').classList.remove('on'); else this.page(); }
    if (this.refuseT > 0 && (this.refuseT -= dt) <= 0) $('refuse').classList.remove('on');
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) show($('hint'), false);
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').classList.remove('on');
    for (const id in this.hits) { const h = this.hits[id]; if (h.t > 0 && (h.t -= dt) <= 0) $(id).classList.remove('on'); }
    this.focusT -= dt;
    this.stepToasts(dt);

    const p = g.p, s = g.s, q = g.goal, play = g.mode === 'play', live = q && !q.done;
    const intro = play && q?.kind === 'boss' && q.intro > 0;
    cls(this.root, 'nohud', !g.hud); cls(this.root, 'intro', intro); cls(this.root, 'nosubs', !this.opts.subs); show($('intro'), intro);
    $('vignette').style.opacity = this.view.stage.post ? 0 : (this.view.hurtK || 0).toFixed(2);

    // vitals
    text($('lvl'), s.lvl); text($('mename'), p.cat ? 'Princess Donut' : 'Carl');
    this.hp.set(p.hp / p.max, dt, `${Math.ceil(p.hp)} / ${p.max}`); this.mp.set(p.mana / p.maxMana, dt, `${Math.floor(p.mana)} / ${p.maxMana}`); this.xp.set(s.xp / S.xpNeed(s.lvl), dt);
    cls($('me'), 'low', p.hp < p.max * 0.3);
    const cat = g.donut && !g.donut.hidden && S.has(s, 'awake'); show($('cat'), cat);
    if (cat) { this.chp.set(g.cat.hp / g.cat.max, dt); this.cmp.set(g.cat.mana / g.cat.maxMana, dt); }

    // objective
    show($('goal'), live && !!q.text);
    if (live) {
      text($('goaltext'), q.text);
      let m = '';
      if (q.kind === 'fight') m = q.engaged ? `${q.n} / ${q.total} defeated` : 'Find the fight';
      else if (q.targets && q.targets.length > 1) m = `${q.n} / ${q.targets.length}`;
      else if (q.kind === 'do' && q.count > 1) m = `${q.n} / ${q.count}`;
      else if (q.kind === 'menu') m = this.dev === 'keys' ? `Press ${this.key('menu')} to open your menu` : 'Open your crawler menu';
      else if (q.kind === 'escort' && dist(q.who, p) > 9) m = 'Stay close';
      if (q.need === 'stomp') m += ' · finish them with a stomp'; if (q.need === 'jug') m += " · use Jug O' Boom";
      text($('goalmeta'), m); text($('goaldist'), this.far ? `· ${this.far} m` : '');
    }
    const left = !live ? null : q.kind === 'survive' ? q.hold - q.t : q.limit ? q.limit - q.t : null;
    show($('timer'), left !== null);
    if (left !== null) { html($('timer'), `<small>${q.cold ? 'Freezing' : q.kind === 'survive' ? 'Hold on' : 'Time left'}</small>${clock(left)}`); cls($('timer'), 'cold', q.cold); cls($('timer'), 'urgent', left < 8); }

    const boss = live && q.kind === 'boss' && !intro ? q.boss : null;
    show($('boss'), !!boss); cls(this.root, 'hasboss', !!boss); cls(this.root, 'bannering', this.bannerT > 0);
    if (g.mode !== 'talk') show($('showtag'), false);
    if (boss) { this.boss.set(boss.hp / boss.max, dt); const w = boss.weakT > 0; cls($('bossbar'), 'weak', w); cls($('bossclue'), 'weak', w); text($('bossclue'), w ? 'Weak spot exposed! Strike now!' : BOSSES[boss.kind].clue); }

    // interaction
    const it = play ? g.interactable() : null;
    show($('prompt'), !!it);
    if (it) { const pr = $('prompt'); text(pr.lastChild, it.label); text(pr.firstChild, this.key('use')); }

    // riding
    const R = g.ride; show($('ridehud'), !!R);
    if (R) { bar($('ridebar'), R.d / R.len); bar($('heatbar'), R.heat); show($('gapbox'), !!R.chaser); if (R.chaser) { text($('gapv'), Math.round(R.gap) + ' m'); cls($('gapbox'), 'near', R.gap < 12); } }

    // hotbar
    this.buildSlots(g);
    this.slots.forEach((sl, i) => {
      const A = ABILITIES[sl.a];
      if (!A) { if (sl.item) text(sl.n, S.count(s, sl.item)); cls(sl.b, 'sel', this.dev === 'pad' && i === this.sel); return; }
      const cd = p.cds[sl.a] || 0, forced = g.wants(sl.a);
      bar(sl.cd, cd / cdMax(sl.a), '--c'); text(sl.cds, cd > 0.95 ? Math.ceil(cd) : '');
      if (sl.was && cd <= 0) replay(sl.b, 'ready'); sl.was = cd > 0;
      if (A.item) text(sl.n, S.ammo(s, sl.a));
      const caster = A.donut && !p.cat ? g.donut : p;
      cls(sl.b, 'off', !forced && ((A.mana && (!caster || caster.mana < (sl.a === 'heal' ? 1.5 : A.mana))) || (A.item && !S.ammo(s, sl.a))));
      cls(sl.b, 'want', forced || (live && q.need === sl.a));
      cls(sl.b, 'sel', this.dev === 'pad' && i === this.sel);
    });
    if (this.dev === 'touch') {
      for (const a of ['heavy', 'stomp', 'roll']) bar(this.pads[a].lastChild, a === 'roll' ? p.rollCd / T.rollCooldownS : (p.cds[a] || 0) / cdMax(a), '--c');
      for (const a in this.pads) cls(this.pads[a], 'want', g.wants(a) || (live && q.need === a));
      show($('pads'), !(p.drag || p.carry));
      for (const a of ['light', 'heavy', 'stomp']) show(this.pads[a], R ? a === 'light' && !!R.chaser : !g.safe || g.wants(a));
      show(this.pads.roll, !g.safe || g.wants('roll') || !!R);
      const fist = R?.chaser ? 'bomb' : 'fist'; if (this.fist !== fist && (this.fist || R)) { this.fist = fist; this.pads.light.firstChild.outerHTML = icon(fist); this.pads.light.setAttribute('aria-label', fist === 'bomb' ? 'Drop bomb' : 'Punch'); }
      if (R?.chaser) cls(this.pads.light, 'want', R.gap < 14 && R.bombCd <= 0);
      cls(this.root, 'nopads', $('pads').hidden || Object.values(this.pads).every(b => b.hidden));
    }

    const slow = (this.slowT -= dt) <= 0;
    if (slow) { this.slowT = 0.2; this.arrange(); this.slow(g, coop); }
    if (play) {
      this.world(g, dt);
      const sig = `${this.barkT > 0}${this.refuseT > 0}${this.hintT > 0}${this.bannerT > 0}${this.toastOn.length}${this.hits.callout.t > 0 || this.hits.theirhit.t > 0}${!!it}${!$('target').hidden}${!!boss}${left !== null}${this.slots.length}${!!R}`;
      if (slow || sig !== this.sig) { this.sig = sig; this.measure(); }
    }
    const D = this.root.dataset, put = (k, v) => { v = String(v); if (D[k] !== v) D[k] = v; };
    put('ch', g.ch.n); put('beat', g.bi); put('hp', Math.ceil(p.hp)); put('max', p.max); put('mana', Math.floor(p.mana)); put('maxmana', p.maxMana); put('lvl', s.lvl);
    put('score', s.score); put('gold', s.gold); put('kills', s.kills); put('hype', Math.round(g.hype)); put('foes', g.foes().length); put('kind', live ? q.kind : ''); put('peers', coop ? coop.peers.size : 0); put('slots', this.slots.length);
  }

  slow(g, coop) {
    const s = g.s, p = g.p, q = g.goal;
    html($('stars'), '★'.repeat(Math.min(6, s.stars.bronze)) + (s.stars.silver ? `<span class="s">${'★'.repeat(s.stars.silver)}</span>` : ''));
    const fp = S.has(s, 'menu') ? S.freePts(s) : 0; show($('pts'), fp > 0); if (fp) text($('pts'), `+${fp} pt${fp > 1 ? 's' : ''}`);
    const st = [];
    for (const k in p.buffs) if (p.buffs[k] > 0) st.push(`<span>${STATUS[k] || k} ${Math.ceil(p.buffs[k])}s</span>`);
    for (const k in p.debuffs) if (p.debuffs[k] > 0) st.push(`<span class="bad">${STATUS[k] || k} ${Math.ceil(p.debuffs[k])}s</span>`);
    if (g.favorT > 0) st.push(`<span>Fan Favorite ${Math.ceil(g.favorT)}s</span>`);
    if (p.sneak) st.push('<span>Sneaking</span>'); if (p.carry) st.push('<span>Carrying</span>');
    if (g.cat.down > 0 && g.donut) st.push('<span class="bad">Donut is down</span>');
    html($('status'), st.join(''));

    show($('clock'), !!g.clock && g.ch.n > 1); text($('clockv'), g.clock); text($('clocklbl'), !/\d/.test(g.clock || '') ? '' : g.safe ? 'Safe zone' : 'Time to level collapse'); cls($('clock'), 'safe', g.safe);

    const menuGoal = q?.kind === 'menu' && !q.done, canMenu = (S.has(s, 'menu') || menuGoal) && !g.ride;
    show($('btn-menu'), canMenu); cls($('btn-menu'), 'glow', menuGoal);
    const free = g.freeBoxes(), badge = free + (S.has(s, 'menu') ? S.freePts(s) : 0);
    html($('btn-menu'), icon('menu') + (badge ? `<span class="dot">${badge}</span>` : ''));
    show($('minimap'), S.has(s, 'minimap') && !g.ride);

    const style = S.has(s, 'style'); show($('ratings'), style);
    if (style) {
      const v = s.views; show($('ratings').firstChild, v[0] > 0);
      if (v[0] > 0) { html($('c-views'), icon('eye') + S.fmt(v[0])); html($('c-fol'), icon('user') + S.fmt(v[1])); html($('c-fav'), icon('heart') + S.fmt(v[2])); }
      bar($('hypebar'), g.hype / 100); cls($('ratings'), 'favor', g.favorT > 0); text($('hypelbl'), g.favorT > 0 ? 'Fan Favorite!' : v[0] > 0 || this.dev === 'touch' ? 'Hype' : 'Highlight reel hype');
    }
    html($('purse'), S.has(s, 'inventory') ? `<span title="Gold">${icon('gold')}${s.gold}</span>` + (s.boxes.length ? `<span title="Unopened loot boxes">${icon('chest')}${s.boxes.length}</span>` : '') : '');

    const on = !!coop && (coop.open || coop.humans > 0); cls(this.root, 'nocrawl', !on);
    if (on) {
      const w = coop.w, r = w.raid;
      bar($('sharedbar'), w.until ? 1 : w.hype / N.R.hypeGoal);
      html($('roster'), [...coop.peers.values()].sort((x, y) => !!x.ai - !!y.ai).slice(0, 5).map(o => `<li class="${o.ai ? '' : 'human'} ${o.f & N.FLAG.FIGHT ? 'fight' : ''}"><span>${esc(o.name)}</span><span>Ch ${o.ch}</span><i style="transform:scaleX(${(o.hp || 0) / 100})"></i></li>`).join(''));
      $('btn-gift').disabled = !coop.canGift;
      show($('raid'), r.live && coop.open);
      if (r.live) { text($('raidname'), N.RAIDS[r.kind]); bar($('raidbar'), r.hp / r.max); }
    }
  }

  world(g, dt) {
    const V = this.view, pt = this.pt, W = V.stage.w, H = V.stage.h, p = g.p, q = g.goal;
    if ((this.mapT -= dt) <= 0 && !$('minimap').hidden) { this.mapT = 0.1; drawMap($('minimap'), g, g.lay === 'room' ? 22 : 56, V.cam.yaw); }
    const seen = new Set();
    // marks over heads carry no words; the one in focus is named at the top edge
    const plate = (id, o, y, c, hp, tag) => {
      if (!V.project(o.x, y, o.z, pt) || pt.x < -50 || pt.x > W + 50 || pt.y < 0 || pt.y > H) return;
      seen.add(id);
      let P = this.plates.get(id);
      if (!P) { const e = el('div', 'plate ' + c, '<div><i></i><div class="bar hp"><i class="fill"></i></div></div>'); $('plates').append(e); this.plates.set(id, P = { e, st: e.firstChild.children[0], b: e.firstChild.children[1] }); }
      const k = tag || ''; if (P.k !== k) { P.k = k; P.st.className = k; }
      show(P.b, hp !== null); if (hp !== null) bar(P.b.firstChild, hp);
      P.e.style.transform = `translate(${pt.x.toFixed(1)}px,${pt.y.toFixed(1)}px)`;
    };
    let nT = 0, near = null, nd = 1e9;
    const consider = (e, d) => { if (d < nd) { nd = d; near = e; } };
    const threat = e => {
      const vis = V.project(e.x, 1, e.z, pt) && pt.x > 0 && pt.x < W && pt.y > 0 && pt.y < H;
      if (!vis) {
        let t = this.threats[nT]; if (!t) { t = this.threats[nT] = el('div', 'threat'); $('plates').append(t); }
        const a = wrap(Math.atan2(e.x - p.x, e.z - p.z) - V.cam.yaw), r = Math.min(W, H) * 0.36;
        show(t, true); t.style.transform = `translate(${W / 2 - Math.sin(a) * r}px,${H / 2 - Math.cos(a) * r}px) rotate(${-a}rad)`; nT++;
      }
    };
    if (!g.ride) {
      for (const e of g.ents) {
        if (e.dead || e.gone || e.hidden || e === p || e.extra) continue;
        const d = dist(e, p);
        if (e.team === 'foe') {
          if (!e.boss && d < 30 && (e.hp < e.max || e.stun > 0 || e.def.hp >= 1.5)) { plate(e.id, e, V.top(e) + 0.25, 'foe', e.hp / e.max, e.stun > 0 ? 'stun' : e.shieldT > 0 ? 'shield' : ''); consider(e, d); }
          else if (!e.boss && d < 12 && !e.def.small) consider(e, d + 10);
          if ((e.st === 'wind' || e.st === 'dash') && d < 25 && nT < 6) threat(e);
        } else if (e.team === 'chaser') { if (d < 30 && nT < 6 && !V.cam.cine) threat(e); }
        else if (e.team === 'peer') { if (d < 40) plate(e.id, e, V.top(e) + 0.25, 'peer', null, 'dot'); if (d < 8) consider(e, d + 20); }
        else if (e.ally) { if (e.hp < e.max) plate(e.id, e, V.top(e) + 0.25, 'ally', e.hp / e.max); if (d < 5 && e.name) consider(e, d + 20); }
        else if (e.nid && d < 14 && g.hud && !e.monster && e.name !== e.nid) { plate(e.id, e, V.top(e) + 0.25, e.crawler ? 'peer' : 'npc', null, 'dot'); if (d < 7) consider(e, d + 20); }
      }
      if (q?.targets && !q.done) q.targets.forEach((t, i) => { if (t.done) return; const o = t.e || t.pr; if (t.e) { const P = this.plates.get(t.e.id); if (P) { P.e.remove(); this.plates.delete(t.e.id); seen.delete(t.e.id); } } plate('t' + i, o, t.e ? V.top(o) + 0.3 : V.gy(o.x, o.z) + (o.y || 0) + 1.7, 'use', null, 'gem'); });
    }
    const f = this.focusT > 0 && this.focus && !this.focus.dead && !this.focus.gone && this.focus.team === 'foe' ? this.focus : near;
    const named = !!f && !f.boss && !(q?.kind === 'boss' && !q.done);
    show($('target'), named);
    if (named) {
      const foe = f.team === 'foe', T_ = $('target');
      text($('tname'), foe ? `${f.name} · Lv ${f.lvl}${f.stun > 0 ? ' · stunned' : ''}` : f.name);
      cls(T_, 'friend', !foe); show(T_.lastChild, foe); if (foe) bar($('tbar'), f.hp / f.max);
    }
    for (let i = nT; i < this.threats.length; i++) show(this.threats[i], false);
    for (const [id, P] of this.plates) if (!seen.has(id)) { P.e.remove(); this.plates.delete(id); }


    // objective marker
    const gp = !g.ride && g.goalPoint(), M = $('marker');
    const d = gp ? dist(gp, p) : 0;
    this.far = gp && d >= 3.5 ? Math.round(d) : 0;
    if (!this.far) { show(M, false); return; }
    show(M, true);
    const vis = V.project(gp.x, V.gy(gp.x, gp.z) + 2.4, gp.z, pt) && pt.x > 40 && pt.x < W - 40 && pt.y > 60 && pt.y < H - 60;
    cls(M, 'edge', !vis); show(M.firstChild, !vis || !q.targets);
    if (!vis) {
      const a = wrap(Math.atan2(gp.x - p.x, gp.z - p.z) - V.cam.yaw), dx = -Math.sin(a), dy = -Math.cos(a), k = Math.min((W / 2 - 50) / (Math.abs(dx) || 1e-6), (H / 2 - 90) / (Math.abs(dy) || 1e-6));
      pt.x = W / 2 + dx * k; pt.y = H / 2 + dy * k; M.style.setProperty('--a', `${-a}rad`);
    }
    M.style.transform = `translate(${pt.x.toFixed(1)}px,${pt.y.toFixed(1)}px)`;
  }
}
