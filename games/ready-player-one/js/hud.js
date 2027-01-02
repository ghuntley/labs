// Heads-up display: gauges, objectives, action bar, markers and the minimap.
// Words stay in docks along the edges; the world itself only carries shapes.
import { T } from '../core/tuning.js';
import { clamp, dist, fmt, wrap, angleTo } from '../core/util.js';
import { xpNeed } from '../core/game.js';
import { RELICS, CAST } from '../core/data.js';
import { ZONES } from '../core/zones.js';
import { ACTS } from '../core/story.js';
import { icon } from './icons.js';
import { keyName, answeredTouch } from './input.js';

export const $ = id => document.getElementById(id);
export const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const chName = q => (q.n ? `Chapter ${q.n}` : 'Prologue');
const TINT = { white: '#e8eefc', fire: '#ff9a50', gold: '#ffc94a', storm: '#8fb8ff', crystal: '#9fe8ff' };
const MOVES = { slam: 'Ground slam', quake: 'Shockwave', nova: 'Nova · get close', rain: 'Barrage', breath: 'Breath', beam: 'Beam', charge: 'Charge', volley: 'Volley', summon: 'Summoning' };
const EMOTE = { wave: 'waves', cheer: 'cheers', dance: 'starts dancing', bow: 'bows', point: 'points ahead', think: 'ponders' };
const clock = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Which arrangement suits this screen. */
export const layoutFor = (w, h) => (w < h * 0.95 ? 'tall' : h < 540 ? 'short' : 'wide');
// Where the movable pieces go in each arrangement: [dock, ...ids in order].
const DOCKS = {
  wide: { 'd-tl': ['hero', 'quest'], 'd-tr': ['topright', 'toasts'], 'd-tc': ['boss', 'focus', 'nums', 'death', 'banner'], 'd-bc': ['caption', 'hint', 'warn', 'channel', 'prompt', 'actionbar'], 'd-br': ['extras'] },
  tall: { 'd-tr': ['topright'], 'd-tc': ['boss', 'focus', 'nums', 'warn', 'death', 'banner', 'caption', 'hint', 'toasts'], 'd-bc': ['channel', 'prompt', 'actionbar'], 'd-br': ['extras'] },
  short: { 'd-tr': ['topright', 'toasts'], 'd-tc': ['boss', 'focus', 'nums', 'warn', 'death', 'banner', 'caption', 'hint'], 'd-bc': ['channel', 'prompt', 'extras', 'actionbar'], 'd-br': [] },
};
let padK = 1;
export function arrange(w, h) {
  const b = document.body, lay = layoutFor(w, h);
  document.documentElement.style.setProperty('--vh', h + 'px');
  const tab = Math.min(w, h) >= 600; b.classList.toggle('tab', tab);
  // the button cluster shrinks on small phones but never below a 44 px target
  const k = lay === 'tall' ? clamp(Math.min(w / 450, h / 900), 0.85, 1) : lay === 'short' ? clamp(h / 460, 0.85, 1) : 1;
  b.style.setProperty('--padk', k.toFixed(3));
  if (b.dataset.lay !== lay) { b.dataset.lay = lay; for (const d in DOCKS[lay]) $(d).append(...DOCKS[lay][d].map($)); }
  padK = k;
  return lay;
}

/** A press that also lands while another finger holds the stick, where browsers send no click. */
export function onTap(el, fn) {
  let down = null;
  el.addEventListener('pointerdown', e => { if (e.pointerType === 'touch') down = { id: e.pointerId, x: e.clientX, y: e.clientY, t: e.target }; });
  el.addEventListener('pointercancel', () => { down = null; });
  el.addEventListener('pointerup', e => {
    if (!down || down.id !== e.pointerId) return; const d = down; down = null;
    if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 14) return;
    answeredTouch(); fn(d.t);
  });
  el.addEventListener('click', e => fn(e.target));
}

const GEM = [[0, -7], [6, 0], [0, 7], [-6, 0]], CHEV = [[-7, -5], [0, -1], [7, -5], [0, 6]], TRI = [[0, -10], [9, 6], [-9, 6]], ARROW = [[12, 0], [-8, -10], [-3, 0], [-8, 10]];
const SPIKE = [[0, -11], [3, -3], [10, 0], [3, 3], [0, 10], [-3, 3], [-10, 0], [-3, -3]];
const STAR = Array.from({ length: 10 }, (_, i) => { const a = i * Math.PI / 5, r = i % 2 ? 4 : 9; return [Math.sin(a) * r, -Math.cos(a) * r]; });

class Lag {
  constructor(a, b) { this.a = $(a); this.b = $(b); this.v = 1; this.l = 1; this.t = 0; }
  set(v, dt) {
    if (v < this.v - 1e-4) this.t = T.barDelayS;
    this.v = v; this.t -= dt;
    if (this.l < v) this.l = v; else if (this.t <= 0) this.l = Math.max(v, this.l - T.barDrainPerS * dt);
    this.a.style.setProperty('--v', v.toFixed(3)); this.b.style.setProperty('--v', this.l.toFixed(3));
  }
}

export class Hud {
  constructor(view, prefs, act) {
    this.view = view; this.prefs = prefs; this.act = act;
    this.c = $('hudc'); this.g = this.c.getContext('2d'); this.mm = $('minimap').getContext('2d');
    this.hp = new Lag('hpbar', 'hplag'); this.boss = new Lag('bossbar', 'bosslag'); this.fbar = new Lag('fbar', 'flag');
    this.cache = {}; this.pt = {}; this.bubbles = new Map(); this.timers = {}; this.left = {}; this.bq = []; this.tq = []; this.seen = new Set();
    this.pads = [...document.querySelectorAll('#pads [data-act]')];
    const tap = (id, f) => onTap($(id), t => { const b = t.closest?.('button'); if (b && !b.disabled) { b.blur(); act(f(b)); } });
    tap('actionbar', b => b.dataset.a); tap('extras', b => b.dataset.a);
    tap('prompt', () => 'use'); tap('qgo', () => 'follow'); tap('raidbox', () => 'raid');
  }
  resize(w, h) {
    this.w = w; this.h = h; this.dpr = Math.min(2, devicePixelRatio || 1); this.c.width = w * this.dpr; this.c.height = h * this.dpr;
    this.lay = arrange(w, h); this.small = this.lay !== 'wide'; this.belowT = 0; this.ctl = 0; this.unfold(); this.dock();
  }
  /** Long reading goes down the left edge where there is room for it. */
  dock() {
    if (this.lay !== 'wide') return;
    const c = $('caption'), lore = c.classList.contains('lore'), to = $(lore ? 'd-tl' : 'd-bc');
    if (c.parentNode !== to) { if (lore) to.append(c); else to.prepend(c); }
  }
  text(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).textContent = v; } }
  html(id, v) { if (this.cache[id] !== v) { this.cache[id] = v; $(id).innerHTML = v; } }
  show(id, on) { const k = '!' + id; if (this.cache[k] !== on) { this.cache[k] = on; $(id).hidden = !on; } }
  bar(id, v) { const s = clamp(v, 0, 1).toFixed(3); if (this.cache[id] !== s) { this.cache[id] = s; $(id).style.setProperty('--v', s); } }
  data(k, v) { v = String(v); if (this.cache['#' + k] !== v) { this.cache['#' + k] = v; $('hud').dataset[k] = v; } }
  cls(el, c, on) { el.classList.toggle(c, !!on); }

  reset() {
    this.cache = {}; this.seen = new Set(); this.bubbles.clear(); this.slots = null; this.bq = []; this.tq = []; this.crowded = false; this.bT = 0; this.bOn = false; this.shownCr = null; this.mapFor = null; this.hp.l = this.hp.v = 1; this.left = {}; this.foe = null; this.foeT = 0; this.belowT = 0; this.unfold();
    for (const k in $('hud').dataset) delete $('hud').dataset[k];
    $('toasts').replaceChildren(); $('nums').replaceChildren(); $('heronum').textContent = '';
    for (const id of ['banner', 'caption', 'hint', 'warn']) $(id).classList.remove('on', 'out');
    this.dead(false);
  }
  dead(on) { this.show('death', on); $('deathveil').hidden = !on; }
  clear() { this.g.setTransform(1, 0, 0, 1, 0, 0); this.g.clearRect(0, 0, this.c.width, this.c.height); }

  // ------------------------------------------------------------ transient messages
  timed(id, s) { $(id).classList.add('on'); this.left[id] = s; }
  toast(t, kind = '', sub = '') {
    if (this.lay === 'tall' && this.crowded && this.tq.length < 4) { this.tq.push([t, kind, sub]); return; }
    const box = $('toasts'); if (box.lastChild?.firstChild?.textContent === t) return;
    const d = document.createElement('div'); d.className = 'toast ' + kind; d.textContent = t; d.style.setProperty('--d', T.toastS + (sub ? 1.5 : 0) + 's');
    if (sub) { const s = document.createElement('small'); s.textContent = sub; d.append(s); }
    box.append(d); while (box.children.length > (this.lay === 'tall' && this.small ? 1 : this.small ? 2 : 4)) box.firstChild.remove();
    d.addEventListener('animationend', () => d.remove());
  }
  banner(title, kicker = '', sub = '', dur = T.bannerS, col = '') {
    this.bq.push({ title, kicker, sub, dur, col }); if (this.bq.length > 3) this.bq.splice(1, 1);
  }
  hint(html, s = 5) { $('hint').innerHTML = html; this.timed('hint', s); }
  warn(t) { $('warn').textContent = t; this.timed('warn', 1.3); }
  caption(who, text, s = 3, lore = false, col) {
    const c = $('caption'); c.firstChild.textContent = who; c.lastChild.textContent = text; c.classList.toggle('lore', lore); c.style.setProperty('--c', col || ''); this.dock(); this.timed('caption', s);
  }
  bubble(id, text) { this.bubbles.set(id, { text, t: 4 }); }
  /** Damage dealt, beside the name of its target. */
  num(text, col, size = 1) {
    if (!this.prefs.numbers) return;
    const box = $('nums'), s = document.createElement('span'); s.textContent = text; s.style.setProperty('--c', col); s.style.setProperty('--s', size);
    s.addEventListener('animationend', () => s.remove()); s.born = this.age || 0; box.append(s); while (box.children.length > (this.tucked ? 1 : this.small ? 3 : 4)) box.firstChild.remove();
  }
  /** Damage taken and healing, beside the hero's own bar. */
  mine(text, col) {
    if (!this.prefs.numbers) return;
    const s = $('heronum'); s.textContent = text; s.style.setProperty('--c', col); s.classList.remove('pop'); void s.offsetWidth; s.classList.add('pop'); s.born = this.age || 0;
  }

  handle(g, e) {
    switch (e.k) {
      case 'hit': if (!e.ally) { this.foe = e.e; this.foeT = 4; this.num(fmt(e.n) + (e.crit ? '!' : ''), e.crit ? '#ffc94a' : '#fff', e.crit ? 1.3 : e.heavy ? 1.12 : 1); } break;
      case 'hurt': if (e.n >= 1) this.mine('-' + fmt(e.n), '#ff6a5a'); break;
      case 'healed': this.mine('+' + fmt(e.v), '#6fe39a'); break;
      case 'perfect': this.num('Perfect dodge', '#6fd6ff', 1.1); break;
      case 'deny': if (e.quiet) { const b = this.lastSlot; if (b) { b.classList.remove('no'); void b.offsetWidth; b.classList.add('no'); } } else this.warn(e.why); break;
      case 'toast': this.toast(e.text, e.kind === 'quest' ? 'gold' : e.kind); break;
      case 'zone': { const z = ZONES[e.id]; this.bubbles.clear(); this.foe = null; $('nums').replaceChildren(); this.zoneBanner = { z, t: 0.3 }; break; }
      case 'chapter': this.zoneBanner = null; this.bq = []; this.bT = 0; this.banner(e.q.title, e.q.n ? `${ACTS[e.q.act]} · ${chName(e.q)}` : 'Prologue', e.q.sum, 4); break;
      case 'level': {
        const l = $('lvl'); l.classList.remove('bump'); void l.offsetWidth; l.classList.add('bump');
        this.toast(`Level ${e.lvl} reached`, 'gold', e.learned.length ? 'New ability: ' + e.learned.map(a => a.name).join(', ') : Math.floor(e.lvl / 10) > Math.floor(e.was / 10) ? 'A perk point is waiting' : '');
        break;
      }
      case 'relic': { const r = RELICS[e.id]; if (!r) break; if (e.major) { this.bq = []; this.bT = 0; this.banner(r[0], 'Acquired', r[2], 4); } else this.toast(r[0], 'gold', 'Added to your keepsakes'); break; }
      case 'gear': if (!e.quiet) this.toast(e.g.name, 'good', e.g.slot < 2 ? 'Equipped' : e.g.desc); break;
      case 'credits': this.toast(`+${fmt(e.n)} credits`, 'gold'); break;
      case 'score': this.toast(`+${fmt(e.n)} on the Scoreboard`, 'gold'); break;
      case 'perk': this.toast(e.perk.name, 'good', e.perk.desc); break;
      case 'boss': this.banner(e.e.name, 'Boss', '', 2.2, '#ff7a6a'); break;
      case 'rage': this.toast(`${e.e.name} is enraged`, 'deny'); break;
      case 'wave': if (e.n > 1) this.banner(`Wave ${e.n}`, `of ${e.of}`, '', 1.4); break;
      case 'died': $('deathwhy').textContent = e.why + (e.lost ? ` · lost ${fmt(e.lost)} credits` : g.run?.s.k === 'fight' ? ' · the fight restarts from its beginning' : ''); this.dead(true); break;
      case 'respawn': this.dead(false); break;
      case 'raid': if (g.canGo(e.raid.zone) || g.net) this.toast(`${e.raid.name} has appeared`, 'deny', `World boss on ${ZONES[e.raid.zone].name}`); break;
      case 'raidwon': this.banner('Victory', e.name, `+${fmt(e.cr)} credits · +${fmt(T.raidScore)} score · your share ${Math.round(e.share * 100)}%`, 4); break;
      case 'sidedone': this.banner(e.c.title, 'Contract complete', `+${fmt(e.c.cr)} credits · +${fmt(T.sideScore)} score`, 3); break;
      case 'peerjoin': this.toast(`${e.p.name} logged in`); break;
      case 'peerleft': this.toast(`${e.p.name} logged out`); break;
      case 'rally': this.toast(`${e.p.name} calls for help`, 'gold', `On ${ZONES[e.zone]?.name}. Join from the Players panel.`); break;
      case 'peeremote': if (e.p.zone === g.zone && EMOTE[e.e]) { this.bubble(e.p.id, e.e); this.toast(`${e.p.name} ${EMOTE[e.e]}`); } break;
    }
  }

  // ------------------------------------------------------------ per frame
  buildBar(g) {
    const sim = g.sim, key = (sim.p.form ? 'g' : 'h') + JSON.stringify(this.prefs.keys).length + this.prefs.keys.a0[0];
    if (this.slots && this.barKey === key) return;
    this.barKey = key; const box = $('actionbar'); box.replaceChildren(); this.slots = [];
    const mk = (a, ic, label, col, ab, cls = '') => {
      const b = document.createElement('button'); b.className = 'slot ' + cls; b.dataset.a = a; b.title = label; b.setAttribute('aria-label', label); b.tabIndex = -1;
      if (col) b.style.setProperty('--c', col);
      b.innerHTML = `<i>${icon(ic)}</i><kbd>${keyName(this.prefs.keys[a][0])}</kbd><b></b>`; box.append(b);
      const pad = this.pads.find(p => p.dataset.act === a);
      if (pad && ab) { pad.firstChild.innerHTML = icon(ic); pad.style.setProperty('--c', col); pad.setAttribute('aria-label', ab.name); }
      this.slots.push({ a, b, pad, ab, els: [b, pad].filter(Boolean), was: false });
    };
    sim.abilities.forEach((ab, i) => mk('a' + i, ab.id, `${ab.name}: ${ab.desc}`, TINT[ab.col] || '#fff', ab));
    for (const p of this.pads) if (p.classList.contains('ab')) p.hidden = !sim.abilities[+p.dataset.act[1]];
    mk('heal', 'heal', 'Heal', '#6fe39a', null, 'sep'); mk('dodge', 'dodge', 'Dodge', '#cfd8ea');
  }

  update(g, dt, dev) {
    const sim = g.sim, p = sim.p, st = sim.st, hud = $('hud');
    const fight = sim.canFight;
    if (this.manual) { // captured frames run without CSS animation, so numbers expire on the game clock
      this.age = (this.age || 0) + dt; const box = $('nums'), h = $('heronum');
      while (box.firstChild && this.age - box.firstChild.born > 1) box.firstChild.remove();
      if (h.textContent && this.age - h.born > 1) h.textContent = '';
    }
    this.cls(hud, 'peace', !fight); this.cls($('touch'), 'peace', !fight);
    // banners
    if (this.zoneBanner && (this.zoneBanner.t -= dt) <= 0) { const z = this.zoneBanner.z; this.zoneBanner = null; if (!this.bq.length && !(this.bT > 0)) this.banner(z.name, z.rules && z.rules !== 'pve' ? z.rules : z.real ? 'The real world' : 'OASIS', z.sub, 2.6); }
    const ban = $('banner'), held = g.modal && g.modal.k !== 'talk';
    if (!held) this.bT -= dt;
    if (this.bOn && this.bT < 0.4) ban.classList.add('out');
    if (this.bT <= 0) {
      if (this.bOn) { this.bOn = false; ban.classList.remove('on', 'out'); this.bT = 0.2; }
      else if (this.bq.length && !held) { const b = this.bq.shift(); $('btitle').textContent = b.title; $('bkicker').textContent = b.kicker; $('bsub').textContent = b.sub; ban.style.setProperty('--c', b.col || ''); ban.classList.remove('out'); ban.classList.add('on'); this.bOn = true; this.bT = b.dur + 0.4; }
    }
    // On small screens one message shows at a time; the others wait their turn.
    const L = this.left, cap = L.caption > 0, lore = cap && $('caption').classList.contains('lore');
    const one = this.small && !document.body.classList.contains('tab');
    for (const id in L) {
      if (L[id] <= 0) continue;
      const wait = !!g.modal || (id === 'hint' && (lore || (one && cap))) || (one && id !== 'warn' && this.bOn);
      this.cls($(id), 'on', !wait);
      if (!wait && (L[id] -= dt) <= 0) $(id).classList.remove('on');
    }
    this.crowded = !g.modal && !document.body.classList.contains('tab') && (this.bOn || L.caption > 0 || L.hint > 0);
    if (this.tq.length && !this.crowded && !g.modal && !$('toasts').children.length) this.toast(...this.tq.shift());
    this.cls(hud, 'lore', lore); this.cls(hud, 'down', p.dead > 0);
    const msg = !g.modal && (this.bOn || cap || L.hint > 0 || p.dead > 0);
    this.cls(hud, 'msg', msg || (this.fold > 2 && !g.modal && this.brief));
    if (!p.dead) this.dead(false);

    // hero
    const hp = Math.ceil(p.hp);
    this.text('lvl', String(g.level)); this.text('hpv', `${fmt(hp)} / ${fmt(st.hp)}`);
    this.hp.set(clamp(p.hp / st.hp, 0, 1), dt); this.cls(this.hp.a.parentNode, 'low', p.hp < st.hp * 0.3);
    this.bar('enbar', p.en / T.energyMax); this.bar('xpbar', g.level >= 99 ? 1 : g.d.xp / xpNeed(g.level));
    if (this.shownCr == null || Math.abs(this.shownCr - g.d.cr) < 1) this.shownCr = g.d.cr; else this.shownCr += (g.d.cr - this.shownCr) * Math.min(1, dt * 6) + Math.sign(g.d.cr - this.shownCr) * 0.5;
    if (Math.abs(this.shownCr - g.d.cr) < 1) this.shownCr = g.d.cr;
    this.text('credits', fmt(this.shownCr)); this.text('score', g.score ? fmt(g.score) : '');
    $('veil').style.opacity = this.view.S.post ? 0 : (Math.max(this.view.hurtV * 0.7, p.hp < st.hp * 0.3 ? 0.5 : 0) * (0.3 + 0.7 * this.prefs.flash)).toFixed(2);

    // objectives
    const G = g.goal, key = a => (dev === 'touch' ? '' : dev === 'pad' ? '<kbd>D-pad ↑</kbd> ' : `<kbd>${keyName(this.prefs.keys[a][0])}</kbd> `);
    if (G) {
      this.text('qch', G.kind === 'free' ? 'Free roam' : `${g.replay ? 'Replay · ' : g.o.visit ? 'Visit · ' : ''}${G.ch ? 'Chapter ' + G.ch : 'Prologue'}${G.n ? ` · ${G.i + 1}/${G.n}` : ''}`);
      this.text('qtitle', G.title);
      if (this.cache.qtext !== G.text) { const q = $('qtext'); q.classList.remove('new'); void q.offsetWidth; q.classList.add('new'); }
      this.text('qtext', G.text); this.text('qcount', G.count || '');
      const far = G.at && !G.fighting ? dist(G.at, p) : 0; this.text('qdist', far >= 4 * sim.k ? `${Math.round(far)} m` : '');
      const go = G.travel ? (G.resume ? 'Resume story' : G.to ? `Travel to ${ZONES[G.to].name}` : 'Continue') : !g.run && g.sideGoal && !g.sideGoal.at ? `Travel to ${ZONES[g.sideGoal.to].name}` : '';
      this.show('qgo', !!go); this.cls(hud, 'go', !!go); if (go) this.html('qgo', key('follow') + esc(go));
    }
    const S = g.sideGoal; this.show('side', !!S); if (S) { this.text('stitle', S.title + (S.at ? ` · ${Math.round(dist(S.at, p))} m` : '')); this.text('stext', S.text); }
    const R = g.raidsOpen ? g.raid : null, raidOn = !!R && R.st === 1 && !(g.run && !g.raidEnt && (g.run.s.k === 'fight' || g.cur.ch < 12));
    this.show('raidbox', raidOn);
    if (raidOn) { this.text('raidlbl', g.raidEnt ? 'World boss · here' : `World boss · ${ZONES[R.zone].name}`); this.text('raidname', R.name); this.bar('raidbar', R.hp / R.max); this.text('raidsub', `${clock(R.left)} left${R.by.length ? ` · ${R.by.length} fighting` : ''}${g.raidEnt ? '' : ' · tap to join'}`); }

    // world
    this.text('zonename', sim.L.name);
    this.html('party', [...g.peers.values()].map(o => `<li class="${o.zone === g.zone ? 'here' : ''}">${esc(o.name)} · ${o.lvl}${o.zone === g.zone ? '' : ' · ' + esc(ZONES[o.zone].name)}</li>`).join(''));
    this.cls(document.querySelector('#quick [data-panel="hero"]'), 'dot', g.perkPoints > 0); this.cls($('pause'), 'dot', g.perkPoints > 0 && this.lay === 'short');

    // boss
    let boss = null;
    for (const e of sim.ents) if (e.boss && !e.dead && !e.passive && e.st !== 'idle' && e.st !== 'return' && dist(e, p) < 70 * sim.k) { boss = e; break; }
    this.show('boss', !!boss);
    if (boss) { if (this.bossE !== boss) { this.bossE = boss; this.boss.l = this.boss.v = boss.hp / boss.max; } this.text('bossname', boss.name); this.boss.set(clamp(boss.hp / boss.max, 0, 1), dt); this.cls($('boss'), 'rage', boss.raged); this.text('bossmove', boss.st === 'special' && boss.stT < boss.wind ? MOVES[boss.move] || '' : ''); }

    const f = this.focused = boss ? null : this.pickFocus(g, dt);
    this.show('focus', !!f);
    if (f) {
      const foe = f.team === 1, peer = f.team === undefined, el = $('focus');
      this.cls(el, 'foe', foe); this.text('fname', f.name);
      this.text('fsub', peer ? `Level ${f.lvl}` : foe ? '' : f.n?.shop ? 'Merchant' : f.n?.side ? 'Contracts' : '');
      const col = foe ? '#ffb0a0' : peer ? '#6fd6ff' : f.story ? CAST[f.who]?.color || '#ffc94a' : f.n?.shop || f.n?.side ? '#ffd060' : '#d8dee8';
      if (this.cache.fcol !== col) { this.cache.fcol = col; el.style.setProperty('--c', col); }
      if (foe) { const v = clamp(f.hp / f.max, 0, 1); if (this.fE !== f) { this.fE = f; this.fbar.l = this.fbar.v = v; } this.fbar.set(v, dt); }
    }

    // abilities
    this.show('actionbar', fight);
    if (fight) {
      this.buildBar(g);
      for (const s of this.slots) {
        let cd = 0, lab = '', poor = false, lock = false;
        if (s.ab) { lock = !sim.unlocked(s.ab); const c = p.cd[s.ab.id] || 0; if (c > 0) { cd = c / (s.ab.cd * st.cdr); lab = String(Math.ceil(c)); } poor = p.en < s.ab.cost; if (lock) lab = 'L' + s.ab.lvl; }
        else if (s.a === 'heal') { lab = String(p.heals); poor = !p.heals; }
        else { cd = Math.max(0, p.dodgeCd / T.dodgeCooldownS); poor = p.en < st.dodgeCost; }
        const sig = `${lab}|${poor}|${lock}|${cd.toFixed(2)}`; if (s.sig === sig) continue; s.sig = sig;
        for (const el of s.els) {
          el.style.setProperty('--cd', cd.toFixed(2)); el.classList.toggle('cd', cd > 0 && !!s.ab); el.classList.toggle('poor', poor); el.classList.toggle('locked', lock);
          const b = el.querySelector('b'); if (b) b.textContent = lab;
          if (el === s.pad && s.ab) el.hidden = lock;
        }
        if (s.was && cd <= 0 && s.ab) { s.b.classList.remove('ready'); void s.b.offsetWidth; s.b.classList.add('ready'); }
        s.was = cd > 0;
      }
    }
    if (this.lay === 'tall' && dev === 'touch' && fight && !g.modal) { // keep the prompt just above the highest button in use
      const n = this.pads.filter(b => !b.hidden).length;
      if (n !== this.ctl) { this.ctl = n; let top = 0; for (const b of this.pads) if (!b.hidden) top = Math.max(top, $('pads').offsetHeight - b.offsetTop); hud.style.setProperty('--ctl', Math.round(top * padK + 20) + 'px'); }
    }
    // extras
    const ex = [];
    if (g.goal?.at && !g.goal.fighting) ex.push(['walk', 'walk', this.walking ? 'Stop' : 'Auto-walk', this.walking]);
    if (g.has('mount') && !sim.L.indoor && !sim.L.void && !sim.L.real && !p.form) ex.push(['mount', 'mount', p.mount ? 'Dismount' : 'Ride', p.mount]);
    if (g.canUltra) ex.push(['ultra', 'ultra', g.ultraT > 0 ? `${Math.ceil(g.ultraT)} s` : g.ultraCd > 0 ? `${Math.ceil(g.ultraCd)} s` : 'Transform', g.ultraT > 0]);
    this.html('extras', ex.map(([a, i, t, on]) => `<button data-a="${a}" aria-pressed="${!!on}"><i class="ic">${icon(i)}</i>${t}${dev === 'keys' ? ` <kbd>${keyName(this.prefs.keys[a][0])}</kbd>` : ''}</button>`).join(''));

    const pr = !g.modal && g.prompt && !g.prompt.anywhere ? g.prompt : null;
    this.show('prompt', !!pr);
    if (pr) { this.text('ptext', pr.label || 'Interact'); this.text('pkey', dev === 'pad' ? 'Y' : keyName(this.prefs.keys.use[0])); }
    this.show('channel', !!g.channel); if (g.channel) { this.text('chtext', g.channel.label); this.bar('chbar', g.channel.t / g.channel.dur); }

    // state for automated checks
    this.data('zone', g.zone); this.data('ch', g.cur.ch); this.data('st', g.cur.st); this.data('lvl', g.level); this.data('hp', hp); this.data('maxhp', st.hp);
    this.data('cr', g.d.cr); this.data('score', g.score); this.data('modal', g.modal?.k || ''); this.data('peers', g.peers.size); this.data('kills', g.d.kills);
    this.data('x', p.x.toFixed(1)); this.data('z', p.z.toFixed(1)); this.data('done', g.d.ch);
    if (g.modal) { this.seen.add(g.modal.k === 'game' ? g.modal.phase : g.modal.k); this.data('seen', [...this.seen].join(' ')); }

    if (this.lay === 'tall' && !g.modal) {
      const phone = !document.body.classList.contains('tab'); this.clock = (this.clock || 0) + dt;
      // refit at once when something appears, so nothing flashes across the middle
      const sig = phone ? [msg, !!boss, !!f, raidOn, !!S, !$('qgo').hidden, $('toasts').children.length, !!$('nums').firstChild, L.warn > 0, this.cache.qtext, this.cache.bossmove].join() : '';
      if ((this.belowT -= dt) <= 0 || sig !== this.fitSig) {
        this.belowT = 0.15; this.fitSig = sig;
        if (phone) this.fit(hud, msg, !!boss || f?.team === 1);
        const y = this.under();
        if (y !== this.below) { this.below = y; hud.style.setProperty('--below', y + 'px'); }
      }
    }
    this.draw(g, dt);
    if ((this.lay === 'wide' || (this.lay === 'tall' && Math.min(this.w, this.h) >= 600)) && !g.modal && (this.mmT = (this.mmT || 0) - dt) <= 0) { this.mmT = 0.05; this.minimap(g); }
  }

  under() { return Math.round(Math.max($('d-tl').getBoundingClientRect().bottom, $('topright').firstElementChild.getBoundingClientRect().bottom) + 6); }
  unfold() { this.fold = 0; this.foldT = 0; this.fitSig = ''; this.tucked = false; $('hud').classList.remove('snug', 'snugger'); $('nums').classList.remove('tuck', 'lost'); }
  /** On an upright phone, before the stack reaches the middle of the view: trim the tracker, move damage
   *  numbers onto their target's bar, then fold the rest of the tracker away. */
  fit(hud, msg, fighting) {
    const dock = $('d-tc'), nums = $('nums'), limit = this.h * T.hudReachFrac;
    const brief = $('toasts').children.length > 0 || this.left.warn > 0, frame = [$('boss'), $('focus')].find(e => e.offsetHeight);
    if (this.fold > 2 && this.brief && !msg) $('qtext').classList.remove('new'); // measuring would replay its entrance
    const set = n => { this.cls(hud, 'snug', n > 0); this.cls(nums, 'tuck', n > 1 && !!frame); this.cls(hud, 'snugger', n > 2 && fighting); this.cls(hud, 'msg', msg || (n > 2 && brief)); };
    const over = n => this.under() + dock.offsetHeight + (fighting && n < 2 && !nums.firstChild && this.prefs.numbers ? 26 : 0) > limit;
    let n = 0; set(0);
    while (n < 3 && over(n)) set(++n);
    if (n >= this.fold) { this.fold = n; this.foldT = this.clock; } else if (this.clock - this.foldT > T.hudUnfoldS) this.fold = n; else set(n = this.fold);
    this.brief = brief; this.tucked = n > 1 && !!frame;
    this.cls(nums, 'lost', !frame && n > 2 && over(n));
    if (!this.tucked) return;
    while (nums.children.length > 1) nums.firstChild.remove();
    const bar = frame.querySelector('.bar');
    nums.style.setProperty('--y', Math.round(frame.offsetTop + (frame.id === 'boss' ? bar.offsetTop + bar.offsetHeight / 2 : frame.offsetHeight / 2)) + 'px');
  }

  /** The one figure worth naming: the target, the last foe struck, or whoever is in front of the hero. */
  pickFocus(g, dt) {
    const sim = g.sim, p = sim.p, k = sim.k, V = this.view;
    this.foeT -= dt;
    if (p.target && !p.target.dead) return p.target;
    if (this.foe && this.foeT > 0 && !this.foe.gone && !this.foe.dead) return this.foe;
    if (this.foe && this.foeT > 3 && this.foe.dead) return this.foe;
    let best = null, bs = 1e9;
    const offer = (o, range, bias = 0) => {
      const d = dist(o, p) / k; if (d > range) return;
      const off = Math.abs(wrap(angleTo(p, o) - V.yaw)); if (off > 0.9 && d > 3) return;
      const s = d / range + off + bias; if (s < bs) { bs = s; best = o; }
    };
    for (const e of sim.ents) {
      if (e.hidden || e.dead || e.gone || !e.name) continue;
      if (e.npc) offer(e, e.story || e.n.shop || e.n.side ? 22 : 8, e.story ? -0.4 : 0);
      else if (e.team === 1 && !e.passive) offer(e, e.st === 'idle' ? 25 : 30, e.st === 'idle' ? 0 : -1);
    }
    for (const o of g.peers.values()) if (o.zone === g.zone) offer(o, 25, -0.5);
    return best;
  }

  draw(g, dt) {
    const c = this.g, V = this.view, sim = g.sim, p = sim.p, k = sim.k, P = this.pt, u = clamp(Math.min(this.h, this.w * 1.4) / 800, 0.8, 1.4);
    this.clear(); if (g.modal || V.sim !== sim) return;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.lineJoin = 'round';
    const poly = (x, y, pts, col, s = 1, rot = 0) => {
      c.save(); c.translate(x, y); c.rotate(rot); c.scale(s * u, s * u); c.beginPath();
      pts.forEach(([a, b], i) => (i ? c.lineTo(a, b) : c.moveTo(a, b))); c.closePath();
      c.lineWidth = 3; c.strokeStyle = 'rgba(0,0,0,.7)'; c.stroke(); c.fillStyle = col; c.fill(); c.restore();
    };
    const ring = (x, y, r, col) => { c.beginPath(); c.arc(x, y, r * u, 0, 7); c.lineWidth = 5 * u; c.strokeStyle = 'rgba(0,0,0,.7)'; c.stroke(); c.lineWidth = 2.5 * u; c.strokeStyle = col; c.stroke(); c.beginPath(); c.arc(x, y, r * 0.35 * u, 0, 7); c.fillStyle = col; c.fill(); };
    const bob = Math.sin(g.t * 4) * 2 * u;
    for (const e of sim.ents) {
      if (e.hidden || e.dead || e.gone) continue;
      const d = dist(e, p);
      if (e.npc) {
        const mark = e.n.shop ? 'shop' : e.n.side ? 'side' : e.story ? 'story' : '';
        if (!mark || d > 40 * k || (e === g.goal?.at && d >= 4 * k)) continue;
        V.project(e.x, e.y + V.heightOf(e) + 0.4 * k, e.z, P); if (!P.on) continue;
        c.globalAlpha = clamp((40 * k - d) / (8 * k), 0, 1);
        if (mark === 'shop') ring(P.x, P.y + bob, 7, '#ffc94a');
        else if (mark === 'side') poly(P.x, P.y + bob, STAR, '#ffc94a');
        else poly(P.x, P.y + bob, CHEV, CAST[e.who]?.color || '#ffc94a');
        c.globalAlpha = 1;
      } else if (e.team === 1 && !e.passive && d < 45 * k) {
        const sel = p.target === e || this.focused === e; if (e.st === 'idle' && !sel && d > 25 * k) continue;
        const tall = V.heightOf(e); V.project(e.x, e.y + tall + 0.3 * k, e.z, P);
        if (P.on && P.y < 0 && P.x > 0 && P.x < this.w) { // a tall foe whose head is out of frame
          const Q = V.project(e.x, e.y + tall * 0.4, e.z, this.pt2 ||= {});
          if (Q.on && Q.y > 0 && Q.y < this.h) { if (e.boss) continue; P.y = Math.max(P.y, this.h * 0.16); }
        }
        if (!P.on || P.x < 0 || P.x > this.w || P.y < 0 || P.y > this.h) {
          // off-screen attacker, marked along the edge it comes from
          if (e.st !== 'idle' && e.st !== 'return' && d < 25 * k) {
            const a = wrap(angleTo(p, e) - V.yaw), dx = -Math.sin(a), dy = -Math.cos(a), s = 1 / Math.max(Math.abs(dx) / (this.w * 0.44), Math.abs(dy) / (this.h * 0.36));
            poly(this.w / 2 + dx * s, this.h / 2 + dy * s, ARROW, e.st === 'wind' || e.st === 'special' ? '#ff4030' : 'rgba(255,90,70,.7)', e.boss ? 1.2 : 0.9, Math.atan2(dy, dx));
          }
          continue;
        }
        if (e.boss) { if (e.st === 'idle') poly(P.x, P.y, TRI, '#ff6a5a', 1.3, Math.PI); continue; }
        if (e.st === 'idle' && !sel) { poly(P.x, P.y, GEM, 'rgba(255,110,90,.75)', 0.6); continue; }
        const w = (sel ? 70 : 54) * u, h = 6 * u;
        c.fillStyle = 'rgba(0,0,0,.65)'; c.fillRect(P.x - w / 2 - 1, P.y - 1, w + 2, h + 2);
        c.fillStyle = e.d.ai === 'brute' ? '#ff9a40' : '#ff4a3a'; c.fillRect(P.x - w / 2, P.y, w * clamp(e.hp / e.max, 0, 1), h);
        if (sel) { c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(P.x - w / 2 - 2, P.y - 2, w + 4, h + 4); }
        if (e.st === 'wind' && e.mode !== 'cast') poly(P.x, P.y - 14 * u, SPIKE, '#ff5040', 1 + 0.3 * clamp(e.stT / (e.wind || 0.6), 0, 1));
      } else if (e.ally && d < 30 * k) { V.project(e.x, e.y + V.heightOf(e) + 0.3 * k, e.z, P); if (P.on) poly(P.x, P.y, CHEV, '#8fe8b0', 0.7); }
    }
    for (const [id, o] of g.peers) {
      if (o.zone !== g.zone) continue;
      const h = (V.peers.get(id)?.f.height || 1.8 * k) + 0.4 * k;
      V.project(o.x, o.y + h, o.z, P); if (!P.on) continue;
      poly(P.x, P.y, GEM, '#6fd6ff');
      const b = this.bubbles.get(id);
      if (b) { // a speech bubble with three dots; the words are in the toast
        const y = P.y - 26 * u; c.globalAlpha = clamp(b.t * 3, 0, 1);
        c.fillStyle = 'rgba(10,16,32,.88)'; c.strokeStyle = '#6fd6ff'; c.lineWidth = 1.5; c.beginPath(); c.ellipse(P.x, y, 17 * u, 11 * u, 0, 0, 7); c.fill(); c.stroke();
        c.fillStyle = '#fff'; for (let i = -1; i <= 1; i++) { c.beginPath(); c.arc(P.x + i * 7 * u, y + Math.sin(g.t * 8 + i) * 1.5, 2.2 * u, 0, 7); c.fill(); }
        c.globalAlpha = 1;
      }
    }
    for (const [id, b] of this.bubbles) if ((b.t -= dt) <= 0) this.bubbles.delete(id);

    // objective marker
    const mark = (at, col, main) => {
      if (!at) return;
      const d = dist(at, p); if (d < 4 * k) return;
      V.project(at.x, (at.y || 0) + (at.id ? V.heightOf(at) + 1.3 * k : 3.2 * k), at.z, P);
      let x = P.x, y = P.y; const m = 40;
      const off = !P.on || x < m || x > this.w - m || y < m || y > this.h - m;
      if (off) {
        const a = wrap(angleTo(p, at) - V.yaw), dx = -Math.sin(a), dy = -Math.cos(a), rx = this.w / 2 - m, ry = this.h / 2 - m * 1.6;
        const s = 1 / Math.max(Math.abs(dx) / rx, Math.abs(dy) / ry); x = this.w / 2 + dx * s; y = this.h / 2 + dy * s;
        poly(x, y, ARROW, col, 1, Math.atan2(dy, dx));
      } else if (!main || g.goal.kind === 'get') poly(x, y, GEM, col, 1.3);
    };
    if (g.goal && !g.goal.fighting) mark(g.goal.at, '#ffc94a', true);
    if (g.sideGoal?.at) mark(g.sideGoal.at, '#6fd6ff', false);
    if (g.raidEnt && g.raidEnt.st === 'idle') mark(g.raidEnt, '#ff6a5a', false);
  }

  // ------------------------------------------------------------ minimap
  bake(L) {
    const R = L.indoor ? 80 : (L.navR || L.r) + 20, S = 512, cv = document.createElement('canvas'); cv.width = cv.height = S;
    const c = cv.getContext('2d'), s = S / (2 * R);
    c.setTransform(s, 0, 0, s, S / 2, S / 2);
    c.fillStyle = L.indoor || L.void ? 'rgba(0,0,0,0)' : L.terrain?.grass ? '#2c4a34' : L.look === 'neon' || L.look === 'vector' ? '#1c1c3a' : '#3a3a40'; c.fillRect(-R, -R, 2 * R, 2 * R);
    c.fillStyle = '#4a5064'; for (const r of L.rooms) c.fillRect(r.x - r.w / 2, r.z - r.d / 2, r.w, r.d);
    c.strokeStyle = 'rgba(220,200,160,.35)'; c.lineCap = 'round';
    for (const p of L.paths) { c.lineWidth = p.w; c.beginPath(); p.pts.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z))); c.stroke(); }
    for (const o of L.cols) {
      if (o.thin || o.off || (o.r !== undefined && o.r < 0.8)) continue;
      c.fillStyle = L.void ? '#5a6480' : L.indoor ? '#1a1e2c' : 'rgba(200,205,220,.45)';
      if (o.r !== undefined) { c.beginPath(); c.arc(o.x, o.z, o.r, 0, 7); c.fill(); }
      else { c.save(); c.translate(o.x, o.z); c.rotate(Math.atan2(o.s, o.c)); c.fillRect(-o.hw, -o.hd, o.hw * 2, o.hd * 2); c.restore(); }
    }
    this.map = { cv, R }; this.mapFor = L;
  }
  minimap(g) {
    const sim = g.sim, L = sim.L, p = sim.p, c = this.mm, k = sim.k;
    if (this.mapFor !== L) this.bake(L);
    const range = (L.indoor ? 22 : 70) * k, s = 100 / range, yaw = this.view.yaw;
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 200, 200);
    c.save(); c.beginPath(); c.arc(100, 100, 100, 0, 7); c.clip();
    // camera forward is up
    c.translate(100, 100); c.rotate(yaw + Math.PI); c.scale(s, s); c.translate(-p.x, -p.z);
    const R = this.map.R; c.drawImage(this.map.cv, -R, -R, 2 * R, 2 * R);
    const dot = (o, col, r = 4, edge) => {
      let x = o.x - p.x, z = o.z - p.z; const d = Math.hypot(x, z), lim = range * 0.92;
      if (d > lim) { if (!edge) return; x *= lim / d; z *= lim / d; }
      c.fillStyle = col; c.strokeStyle = '#000'; c.lineWidth = 1.5 / s; c.beginPath(); c.arc(p.x + x, p.z + z, r / s, 0, 7); c.fill(); c.stroke();
    };
    for (const e of L.exits) if (g.exitOpen(e)) dot(e, '#b99cff', 5);
    for (const e of sim.ents) { if (e.dead || e.hidden) continue; if (e.team === 1) dot(e, '#ff4a3a', e.boss ? 7 : 3.5, e.raid); else if (e.ally) dot(e, '#6fe39a', 3.5); else if (e.n?.shop || e.n?.side || e.story) dot(e, '#ffe9a0', 4); }
    for (const o of g.peers.values()) if (o.zone === g.zone) dot(o, '#6fd6ff', 5, true);
    for (const it of g.items) if (!it.got) dot(it, '#ffc94a', 5, true);
    if (g.sideGoal?.at) dot(g.sideGoal.at, '#6fd6ff', 6, true);
    if (g.goal?.at) dot(g.goal.at, '#ffc94a', 7, true);
    c.restore();
    c.save(); c.translate(100, 100); c.rotate(yaw - p.a); c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -9); c.lineTo(6, 7); c.lineTo(0, 4); c.lineTo(-6, 7); c.closePath(); c.stroke(); c.fill(); c.restore();
  }
}
