// The battle as seen and played: choreography, impact, command menus.
import { T, feel, clamp, lerp, damp, easeOut, easeInOut, gradeTiming } from './tuning.js';
import { SKILLS, SK, HEROES, AEONS, ITEMS, ENEMIES, FIGHTS, ELEM_INFO } from './data.js';
import * as B from './battle.js';
import { sprite, portraitURL, silhouette } from './art.js';
import { play, PAL, magicCircle, rise, explosion, pillar, slash } from './fx.js';
import { textCanvas } from './font.js';
import { $, h, face, bar, setBar, setText, show, List, ui } from './ui.js';
import { arenaSpot } from './nav.js';

const { K } = B;
const MELEE = new Set(['slash', 'claw', 'cyclone', 'cleave', 'valor', 'rush', 'verdict', 'l_bram', 'd_cross', 'filch', 'heave', 'l_hob', 'quake', 'd_quake', 'd_pile']);
const LEAP = new Set(['quake', 'd_quake', 'd_pile']);
const HUMAN = { b_rictus: 'rictus', b_cael: 'cael', trooper: 'trooper' };
const NUM = { hit: ['#ffffff', '#c8d0e8'], hurt: ['#ffffff', '#ffb0a0'], crit: ['#fff8b0', '#ffb030'], weak: ['#fff0c0', '#ff8040'], heal: ['#e0ffd8', '#60e080'], mp: ['#e0f0ff', '#70b0ff'], resist: ['#c0c0d0', '#8088a0'], gold: ['#fff8c0', '#f0c040'], reso: ['#e0ffff', '#50d8ff'] };
const STATUS = { haste: 'Haste', shell: 'Shell', regen: 'Regen', ascend: 'Ascend', guard: 'Guard', cover: 'Cover', ward: 'Ward' };
const elTag = el => (el && el !== 'none' ? h('span.el', { style: `color:${ELEM_INFO[el].color}`, title: ELEM_INFO[el].name }, ELEM_INFO[el].icon) : null);

// A battle simulated right here in the browser.
export function localSource(b) {
  return {
    b, remote: false, mine: u => u.side === 0 && !u.ally,
    send: (u, k, i, t) => B.command(b, u, k, i, t),
    tick(dt, hold) { if (hold && b.busy < dt + 0.02 && b.act) b.busy = dt + 0.02; B.step(b, dt); },
    name: u => u.allyName ?? '',
  };
}

export class Arena {
  constructor(game, src, o = {}) {
    this.g = game; this.src = src; this.o = o; this.fx = game.fx;
    const b = this.b = src.b;
    this.F = FIGHTS[b.f];
    this.t = 0; this.seen = o.from ?? 0; this.queue = []; this.cur = null; this.stop = 0; this.slow = 0;
    this.phase = 'intro'; this.pt = 0; this.dim = 0; this.dimTo = 0; this.speed = o.speed ?? 1; this.auto = !!o.auto;
    this.menu = null; this.readyQ = []; this.pending = new Map(); this.mem = {}; this.timers = []; this.extras = [];
    this.camKick = { x: 0, y: 0 };
    $('battle').hidden = false;
    this.layout();
    this.views = b.units.map(u => this.makeView(u));
    this.boss = this.views.find(v => v.E?.boss);
    this.buildHud();
    this.layout();
    for (const v of this.views) [v.x, v.y] = this.home(v);
    if (this.auto) this.setAuto(true, true);
    this.intro();
    this.drawHud();
  }

  // ------------------------------------------------------------ layout
  layout() {
    const r = this.g.r, [w, hgt, dpr] = r.size, portrait = hgt > w;
    const big = Math.max(...this.b.units.filter(u => u.side).map(u => sprite('m:' + ENEMIES[u.e].id, 3).h));
    const wide = Math.max(...this.b.units.filter(u => u.side).map(u => sprite('m:' + ENEMIES[u.e].id, 3).w));
    this.portrait = portrait;
    const mech = this.F.strider, bossy = this.b.units.some(u => u.side && ENEMIES[u.e].boss);
    this.sx = portrait ? (wide > 100 ? 2.3 : 2.5) : 2.9; this.sy = portrait ? 2.6 : mech ? 2.1 : 1.8;
    const hudPx = (portrait ? $('b-bottom').offsetHeight : $('b-party').offsetHeight) || (portrait ? 370 : 190);
    this.hudFrac = clamp((hudPx + 12) / hgt, 0.2, 0.6);
    const topPx = (bossy ? (w <= 1100 && hgt > 500 ? 125 : hgt <= 500 ? 56 : 78) : portrait ? 50 : 24) + (this.F.raid && hgt > 500 ? 30 : 0);
    const tall = Math.max(mech ? 56 : 36, big);
    // world-space extent of the formation
    const solo = this.b.units.filter(u => u.side).length === 1;
    this.ext = { up: Math.max(18 * this.sy + (mech ? 56 : 36), solo ? tall - (big > 80 ? Math.min(26, (big - 60) * 0.35) : 0) - 4 : 18 * this.sy + tall) + 12, down: 20 * this.sy + 14 };
    const free = 1 - this.hudFrac - topPx / hgt;
    this.topFrac = topPx / hgt;
    let needW = portrait ? Math.max(66 * this.sx + 56, wide + 100) : Math.max(80 * this.sx + 60, wide + 150);
    const needH = (this.ext.up + this.ext.down) / free;
    // Giant bosses get room of their own so the heroes never stand inside them.
    this.gap = 0; this.midX = null;
    if (bossy) {
      const boss = this.b.units.find(u => u.side && ENEMIES[u.e].boss), bx = boss.hx ?? boss.x;
      const heroes = this.b.units.filter(u => !u.side), hx0 = Math.min(...heroes.map(u => u.x)), hx1 = Math.max(...heroes.map(u => u.x));
      if (wide > 60) this.gap = Math.max(0, wide * 0.5 + 14 - (hx0 - bx) * this.sx);
      if (this.gap > 0 || (portrait && wide > 100)) {
        const left = (bx - 50) * this.sx - wide * 0.5 - 4, right = (hx1 - 50) * this.sx + this.gap + 18;
        needW = Math.max(portrait ? 66 * this.sx + 56 : needW, right - left);
        this.midX = (left + right) / 2;
      }
    }
    r.resize(w, hgt, dpr, [needW, needH]);
    this.big = big; this.wide = wide;
    if (!this.c) {
      const map = this.g.scene.map;
      this.c = this.o.at ?? arenaSpot(map, this.o.x, this.o.y, 80 * this.sx, 50 * this.sy);
      // Keep the visible battlefield on the map.
      if (!this.o.at && !map.sky) {
        const { W, H } = this.g.scene, t = this.camTarget(), visH = r.vh * (1 - this.hudFrac);
        const fit = (v, lo, hi) => (hi < lo ? (lo + hi) / 2 : clamp(v, lo, hi));
        this.c = [this.c[0] + fit(t.x, 0, W - r.vw) - t.x, this.c[1] + fit(t.y, 0, H - visH) - t.y];
      }
    }
  }
  wx(x) { return this.c[0] + (x - 50) * this.sx + (this.gap ? this.gap * clamp((x - 40) / 30) : 0); }
  wy(y) { return this.c[1] + (y - 30) * this.sy; }
  camTarget() {
    const r = this.g.r, mid = r.vh * (this.topFrac + (1 - this.hudFrac - this.topFrac) / 2);
    const cy = this.c[1] + (this.ext.down - this.ext.up) / 2;
    return { x: this.c[0] + (this.midX ?? 2 * this.sx) - r.vw / 2 + this.camKick.x, y: cy - mid + this.camKick.y };
  }

  makeView(u) {
    const v = { id: u.id, u, side: u.side, x: this.wx(u.x), y: this.wy(u.y), ox: 0, oy: 0, z: 0, pose: null, flash: 0, kb: 0, hp: u.hp, mp: u.mp, lag: u.hp, lagT: 0, die: u.hp <= 0 && u.side ? 1 : 0, dead: u.hp <= 0, ph: Math.random() * 3, alpha: 1, hurtT: 0, st: { ...u.st }, charge: u.charge > 0 };
    if (u.side === 0) {
      v.H = HEROES[u.h]; v.look = u.strider ? 'strider:' + (u.skin ?? v.H.id) : v.H.id;
      v.name = u.skin ? (u.skin === 'dunn' ? 'Dunn' : 'Pell') : v.H.name;
      v.faceLook = u.skin ? 'trooper' : v.H.id; v.dir = 2;
    } else {
      v.E = ENEMIES[u.e]; v.look = HUMAN[v.E.id] ?? 'm:' + v.E.id; v.human = !!HUMAN[v.E.id]; v.name = v.E.name; v.dir = 3;
    }
    const s = sprite(v.look, v.dir, 'ready', 0);
    v.h = v.side === 0 && !u.strider || v.human ? 32 : s.h; v.w = s.w;
    v.shadow = clamp(s.w * 0.36, 7, 70);
    if (v.E?.boss && this.b.units.filter(q => q.side).length === 1 && s.h > 80) v.drop = Math.min(26, (s.h - 60) * 0.35);
    v.y += v.drop ?? 0;
    return v;
  }
  home(v) { const u = this.b.units[v.id]; return [this.wx(u.x), this.wy(u.y) + (v.drop ?? 0)]; }

  intro() {
    for (const v of this.views) {
      if (v.side === 0) { const f = this.o.party?.[v.id]; v.from = f ? [f.x, f.y] : [v.x + 60, v.y]; }
      else v.from = this.o.foeAt && v.id === this.b.units.find(u => u.side).id ? [this.o.foeAt.x, this.o.foeAt.y] : [v.x - 50, v.y];
      if (Math.hypot(v.from[0] - v.x, v.from[1] - v.y) > 260) v.from = [v.x + (v.side ? -60 : 60), v.y];
    }
    const names = [...new Set(this.views.filter(v => v.side).map(v => v.name))];
    this.banner(this.F.raid ? 'Raid: ' + names[0] : this.boss ? names[0] + ' approaches!' : names.join(' · '), 1.8, !!this.boss);
    if (this.boss) { this.g.sfx(this.boss.human ? (this.boss.look === 'rictus' ? 'laugh' : 'charge') : 'roar', { vol: 0.8 }); this.fx.shake(0.4); }
  }

  // ------------------------------------------------------------ HUD
  buildHud() {
    const root = $('battle'); root.hidden = false; root.classList.remove('done');
    this.listEl = h('div.scroll', { id: 'b-list' });
    this.head = h('header');
    this.idleEl = h('div.idle', '');
    $('b-cmd').replaceChildren(this.head, this.listEl, this.idleEl); $('b-cmd').classList.remove('grow-up');
    this.list = new List(this.listEl, { onSel: it => this.help(it), back: () => this.back(), onOff: it => this.help(it, true) });
    const party = $('b-party'); party.replaceChildren();
    for (const v of this.views) if (v.side === 0) {
      const R = v.row = {};
      R.nm = h('span', v.name); R.st = h('div.st');
      R.hp = h('span'); R.mp = h('span.m');
      R.hb = bar('', true); R.ab = bar('atb'); R.rb = bar('rv');
      R.el = h('button.prow', { type: 'button', 'data-u': v.id, on: { click: () => this.clickRow(v) } }, face(v.faceLook), h('div', { style: 'min-width:0' }, h('div.nm', R.nm), R.st), h('div', h('div.nums', R.hp, R.mp), R.hb, h('div.gauges', R.ab, R.rb)));
      party.append(R.el);
    }
    show($('b-boss'), !!this.boss);
    if (this.boss) { const bb = $('b-boss').querySelector('.bar'); bb.lag = bb.children[0]; bb.fill = bb.children[1]; this.bossBar = bb; setText($('b-boss-name'), this.boss.name); }
    show($('b-raid'), false); show($('b-warn'), false); show($('b-help'), false); show($('b-cut'), false); show($('b-strike'), false);
    $('b-auto').onclick = () => { ui.sfx('ok'); this.setAuto(!this.auto); };
    $('b-speed').onclick = () => { ui.sfx('ok'); this.cycleSpeed(); };
    $('b-pause').onclick = () => this.g.pauseBattle();
    show($('b-speed'), !this.src.remote);
    const st = $('b-strike');
    st.onpointerdown = e => { e.preventDefault(); this.strike(); };
    st.onclick = e => { if (e.detail === 0) this.strike(); };
    this.syncTools(); this.showIdle();
    this.measure();
  }
  measure() { const hh = $('b-bottom').offsetHeight; if (hh !== this.bh) { this.bh = hh; $('battle').style.setProperty('--bh', hh + 'px'); } }
  syncTools() { $('b-auto').setAttribute('aria-pressed', String(this.auto)); setText($('b-speed'), this.speed + '×'); }
  setAuto(on, quiet) {
    this.auto = on;
    if (this.src.remote) { const u = this.b.units.find(u => this.src.mine(u)); if (u) this.src.send(u.id, K.auto, on ? 1 : 0, 0); }
    else { this.b.auto = on; this.b.hold = 1; }
    if (on) this.closeMenu();
    if (!quiet) this.g.opts.auto = on;
    this.syncTools();
  }
  cycleSpeed() { if (this.src.remote) return; this.speed = this.speed === 1 ? 1.5 : this.speed === 1.5 ? 2 : 1; this.g.opts.speed = this.speed; this.syncTools(); }
  banner(text, dur = 1.2, foe = false) { const e = $('b-banner'); setText(e, text); e.classList.toggle('foe', foe); e.hidden = false; this.bannerT = dur; }
  tip(parts) { this.tipText = parts; this.tipT = parts ? 9 : 0; this.tipUses = 0; this.help(this.list.cur); }
  help(it, loud) {
    const e = $('b-help');
    if (loud && it?.why) this.banner(it.why, 1, true);
    const useTip = this.tipText && this.menu && (this.menu.page === 'root' || this.menu.page === 'combo');
    e.classList.toggle('tipmsg', !!useTip);
    if (useTip) { show(e, true); if (e._tip !== this.tipText) { e._tip = this.tipText; e.replaceChildren(...this.tipText.map((t, i) => (i % 2 ? h('b.gold', t) : t))); } return; }
    e._tip = null;
    const t = it ? (it.off && it.why ? `${it.why}${it.desc ? ' · ' + it.desc : ''}` : it.desc) : '';
    show(e, !!t && !!this.menu); if (t) setText(e, t);
  }

  // ------------------------------------------------------------ commands
  controllable(u) { return this.src.mine(u) && !this.auto && !u.auto; }
  canAct(u) { return this.controllable(u) && B.isReady(this.b, u) && !this.pending.has(u.id) && this.views[u.id].hp > 0; }
  showIdle() { show(this.head, false); show(this.listEl, false); show(this.idleEl, true); this.idleSig = null; this.drawIdle(); }
  drawIdle() {
    const foes = this.views.filter(v => v.side && !v.dead);
    const msg = this.phase === 'end' ? '' : this.tipText ? this.tipText : this.auto ? ['Auto-battle is on.'] : this.src.remote && !this.views.some(v => !v.side && this.src.mine(v.u) && !v.dead) ? ['Your heroes have fallen. Hold on!'] : this.timingHint();
    const sig = foes.map(v => v.id + ':' + v.u.weak).join() + '|' + msg;
    if (sig === this.idleSig) return;
    this.idleSig = sig;
    const groups = new Map(); for (const v of foes) { const gq = groups.get(v.name) ?? { v, n: 0 }; gq.n++; groups.set(v.name, gq); }
    this.idleEl.replaceChildren(h('div.foes', [...groups.values()].map(({ v, n }) => h('div', h('span.grow', v.name + (n > 1 ? ` ×${n}` : '')), v.u.weak.map(elTag)))), h('div.msg' + (this.tipText ? '.tipmsg' : ''), [].concat(msg).map((t, i) => (i % 2 ? h('b', t) : t))));
  }
  timingHint() { return this.g.opts.timing ? ['', ui.touch ? 'Tap' : 'Space', ' as the ring closes to strike harder or guard.'] : ['Waiting for the next turn…']; }
  openMenu(uid) {
    this.menu = { uid, page: 'root' };
    this.g.sfx('ready');
    this.page('root');
    this.g.onMenu?.(this);
  }
  closeMenu() { this.menu = null; $('b-cmd').classList.remove('grow-up'); this.list.set([]); show($('b-help'), false); this.showIdle(); }
  get actor() { return this.menu ? this.b.units[this.menu.uid] : null; }
  skillItem(u, s, extra = {}) {
    const why = B.blocked(this.b, u, K.skill, s.i), cost = B.mpCost(u, s);
    const shape = { circle: 'Area', line: 'Line', all: 'All foes', allies: 'Party' }[s.shape];
    return { key: s.id, off: !!why, why, desc: [s.desc, shape && `[${shape}]`, s.brk && !/reak/.test(s.desc ?? '') ? 'Breaks charges.' : ''].filter(Boolean).join(' '),
      body: [elTag(s.el) ?? h('span.el.dim', s.kind === 'heal' || s.kind === 'revive' ? '+' : s.kind === 'buff' ? '↑' : '◆'), h('span.grow', extra.label ?? s.name, extra.sub ? h('span.sub', extra.sub) : null), cost ? h('span.cost', cost + ' MP') : null],
      cls: extra.cls, act: () => this.pick(K.skill, s.i) };
  }
  items(page) {
    const b = this.b, u = this.actor, H = HEROES[u.h];
    if (page === 'root') {
      const out = [];
      const lim = SK[H.limit];
      if (!u.strider && u.rv >= 100) out.push(this.skillItem(u, lim, { cls: 'limit', label: this.portrait ? undefined : '★ ' + lim.name }));
      out.push({ key: 'attack', label: 'Attack', desc: 'Strike one foe and recover a little MP.', act: () => this.pick(K.skill, 0) });
      out.push({ key: 'tech', label: u.strider ? 'Cannons' : 'Tech', desc: 'Techniques and spells.', act: () => this.page('tech') });
      if (!u.strider) {
        const cs = B.combosFor(b, u);
        if (cs.length) { const n = cs.filter(c => !B.blocked(b, u, K.skill, c.s.i)).length; out.push({ key: 'combo', label: n ? `Combo (${n})` : 'Combo', cls: n ? 'combo' : '', desc: n ? 'Combine with a ready ally for a powerful joint tech.' : 'Joint techs. Wait until an ally’s gauge is full too.', act: () => this.page('combo') }); }
        const art = SK[H.art]; out.push(this.skillItem(u, art, { cls: 'hot' }));
        if (u.aeon >= 0) { const it = this.skillItem(u, SK[AEONS[u.aeon].summon], { cls: 'hot', label: 'Summon' }); it.desc = `${AEONS[u.aeon].name}: ${SK[AEONS[u.aeon].summon].name}. ${it.desc}`; out.push(it); }
      }
      out.push({ key: 'item', label: 'Item', desc: 'Use an item from the shared pack.', off: !b.items.some(n => n > 0), why: 'No items', act: () => this.page('item') });
      out.push({ key: 'guard', label: 'Guard', desc: 'Halve damage until your next turn, which comes sooner.', act: () => this.issue(K.guard, 0, u.id) });
      if (!this.o.story && !B.blocked(b, u, K.flee) && (!this.src.remote || this.src.hosting)) out.push({ key: 'flee', label: 'Flee', desc: 'Escape the battle.', act: () => this.issue(K.flee, 0, u.id) });
      return out;
    }
    if (page === 'tech') return B.knownSkills(u).map(i => this.skillItem(u, SKILLS[i]));
    if (page === 'combo') return B.combosFor(b, u).map(c => {
      const crew = [u, ...c.with.map(i => b.units[i])], reso = B.resonant(crew);
      return this.skillItem(u, c.s, { cls: 'combo' + (reso ? ' reso' : ''), sub: crew.map(m => HEROES[m.h].name).join(' + ') + (reso ? ` · Resonance +${T.comboHumanBonus * 100}%` : '') });
    }).sort((x, y) => x.off - y.off);
    if (page === 'item') return ITEMS.filter(it => b.items[it.i] > 0).map(it => { const why = B.blocked(b, u, K.item, it.i); return { key: it.id, label: it.name, cost: '×' + b.items[it.i], desc: it.desc, off: !!why, why, act: () => this.pick(K.item, it.i) }; });
    if (page === 'target') {
      const m = this.menu, s = m.s;
      return this.candidates().map(v => {
        const V = this.views[v.id];
        let sub = '';
        if (v.side === 1) {
          const est = m.k === K.skill ? B.estimate(b, u, s, v, m.with.map(i => b.units[i])) : 0;
          const n = B.targetsFor(b, u, s, v.id).length;
          const tag = v.weak.includes(s.el) ? 'WEAK! ' : V.E.resist.includes(s.el) ? 'Resists. ' : '';
          sub = `${tag}~${est}${n > 1 ? ` · hits ${n}` : ''}${v.charge > 0 ? ' · charging' : ''}`;
        } else sub = `${Math.ceil(v.hp)}/${v.mhp} HP · ${v.mp} MP`;
        return { key: 't' + v.id, label: V.name, sub, tid: v.id, desc: v.side ? this.foeInfo(v) : `Choose ${V.name}.`, act: () => this.issue(m.k, m.i, v.id) };
      });
    }
    return [];
  }
  foeInfo(v) {
    const E = ENEMIES[v.e], f = a => a.map(e => ELEM_INFO[e].icon + ' ' + ELEM_INFO[e].name).join(', ');
    return [v.weak.length ? 'Weak: ' + f(v.weak) : '', E.resist.length ? 'Resists: ' + f(E.resist) : '', E.mech ? 'Machine' : ''].filter(Boolean).join(' · ') || 'No known weakness.';
  }
  candidates() {
    const s = this.menu.s, us = this.b.units;
    if (s.shape === 'ally') return us.filter(u => u.side === 0 && u.hp > 0);
    if (s.shape === 'fallen') return us.filter(u => u.side === 0 && u.hp <= 0);
    return us.filter(u => u.side === 1 && u.hp > 0).sort((a, c) => a.y - c.y);
  }
  page(p, keep) {
    const m = this.menu; if (!m) return;
    m.page = p;
    const V = this.views[m.uid];
    const title = { root: V.name, tech: V.u.strider ? 'Cannons' : 'Tech', combo: 'Combo', item: 'Items', target: m.s?.name }[p];
    const others = this.readyQ.filter(i => i !== m.uid).length;
    this.head.replaceChildren(...[
      p !== 'root' ? h('button', { type: 'button', 'aria-label': 'Back', on: { click: () => { ui.sfx('back'); this.back(); } } }, '←') : null,
      h('span.grow', { style: `color:${V.H.color}` }, title),
      p === 'root' && others ? h('button', { type: 'button', 'aria-label': 'Next hero', on: { click: () => this.nextHero() } }, 'Next →') : null,
      h('span.small', { style: 'color:#9ad8ff' }, `${this.actor.mp} MP`)].filter(Boolean));
    show(this.head, true); show(this.listEl, true); show(this.idleEl, false);
    const items = this.items(p);
    const short = innerHeight <= 500;
    const cols = p === 'root' ? (this.portrait ? 2 : short && items.length > 6 ? 4 : items.length > 6 || short ? 3 : 2) : p !== 'target' && short ? 2 : 1;
    this.listEl.classList.toggle('grid', cols > 1); for (const [n, c] of [[2, 'two'], [3, 'three'], [4, 'four']]) this.listEl.classList.toggle(c, cols === n && p === 'root'); this.list.o.cols = cols;
    let start = 0;
    if (p === 'root') { const k = items.findIndex(i => i.key === this.mem[m.uid]); if (k > 0 && items[0].cls !== 'limit') start = k; }
    if (p === 'target') {
      const c = this.candidates();
      let want;
      if (m.s.shape === 'ally') want = c.slice().sort((a, b) => (m.s.mana && !m.s.heal ? a.mp / a.mmp - b.mp / b.mmp : a.hp / a.mhp - b.hp / b.mhp))[0]?.id;
      else if (m.s.shape !== 'fallen') want = (c.find(v => v.charge > 0) ?? c.find(v => v.id === this.lastT))?.id;
      start = Math.max(0, items.findIndex(i => i.tid === want));
    }
    $('b-cmd').classList.toggle('grow-up', !this.portrait && p !== 'root');
    this.list.o.start = start;
    this.sig = this.signature();
    this.list.set(items, keep);
  }
  signature() { const m = this.menu; if (!m) return ''; if (m.page === 'target') return this.candidates().map(v => v.id).sort().join(); return this.items(m.page).map(i => i.key + (i.off ? 0 : 1) + (i.label ?? '')).join() + this.readyQ.length; }
  pick(k, i) {
    const m = this.menu, u = this.actor, s = k === K.item ? ITEMS[i] : SKILLS[i];
    if (m.page === 'root') this.mem[m.uid] = this.list.cur?.key;
    Object.assign(m, { k, i, s, prev: m.page, with: (s.duo || s.trio) ? B.combosFor(this.b, u).find(c => c.s === s)?.with ?? [] : [] });
    if (['self', 'allies', 'all'].includes(s.shape)) return this.issue(k, i, u.id);
    const c = this.candidates();
    if (!c.length) return;
    this.page('target');
  }
  back() {
    const m = this.menu; if (!m) return;
    if (m.page === 'target') this.page(m.prev);
    else if (m.page !== 'root') { const was = m.page; this.mem[m.uid] = was; this.page('root'); }
  }
  nextHero() {
    if (!this.menu || this.readyQ.length < 2) return;
    const i = this.readyQ.shift(); this.readyQ.push(i); ui.sfx('move'); this.openMenu(this.readyQ[0]);
  }
  issue(k, i, t) {
    const m = this.menu; if (!m) return;
    if (this.b.units[t]?.side === 1) this.lastT = t;
    const ok = this.src.send(m.uid, k, i, t);
    if (ok && this.src.remote) this.pending.set(m.uid, 1.5);
    this.readyQ = this.readyQ.filter(q => q !== m.uid);
    this.closeMenu();
    this.g.onCommand?.(this, k, i);
  }
  clickRow(v) {
    if (this.menu?.page === 'target') { const i = this.list.items.findIndex(it => it.tid === v.id); if (i >= 0) { this.list.select(i, true); this.list.activate(); } return; }
    if (this.readyQ.includes(v.id) && this.menu?.uid !== v.id) { this.readyQ = [v.id, ...this.readyQ.filter(q => q !== v.id)]; ui.sfx('move'); this.openMenu(v.id); }
  }
  // pointer on the battlefield (world coords)
  tap(x, y) {
    if (this.menu?.page === 'target') {
      let best = -1, bd = 1e9;
      this.list.items.forEach((it, i) => { const v = this.views[it.tid]; const d = Math.hypot((x - v.x) / Math.max(16, v.w * 0.6), (y - (v.y - v.h / 2)) / Math.max(20, v.h * 0.6)); if (d < bd) { bd = d; best = i; } });
      if (best >= 0 && bd < 1.6) { this.list.select(best, true); this.list.activate(); return; }
    }
    if (this.cur?.win && !this.cur.win.used) this.strike();
  }
  hover(x, y) {
    if (this.menu?.page !== 'target') return;
    this.list.items.forEach((it, i) => { const v = this.views[it.tid]; if (i !== this.list.i && Math.abs(x - v.x) < Math.max(12, v.w / 2) && y < v.y + 4 && y > v.y - v.h - 4) this.list.select(i, true, true); });
  }
  key(k, raw) {
    if (k === 'auto') { ui.sfx('ok'); this.setAuto(!this.auto); return; }
    if (k === 'speed') { this.cycleSpeed(); return; }
    if (this.phase !== 'fight') return;
    const w = this.cur?.win;
    if (k === 'strike' || (k === 'ok' && w && !w.used && (!this.menu || raw === 'Space'))) { this.strike(); return; }
    if (k === 'menu' || (k === 'back' && (!this.menu || this.menu.page === 'root'))) { this.g.pauseBattle(); return; }
    if (!this.menu) return;
    if (k === 'next' || ((k === 'right' || k === 'left') && this.menu.page === 'root' && this.list.o.cols === 1)) { this.nextHero(); return; }
    if (this.menu.page === 'target' && (k === 'left' || k === 'right')) { this.list.move(k === 'left' ? -1 : 1); return; }
    if (k === 'left' && this.list.o.cols === 1) { ui.sfx('back'); this.back(); return; }
    this.list.key(k);
  }

  // ------------------------------------------------------------ timed strikes
  strike() {
    const c = this.cur, w = c?.win;
    if (!w || w.used) return false;
    const err = Math.abs(c.t - w.at) * 1000;
    if (c.t < w.at - 0.45) return false; // far too early: ignore stray presses
    w.used = true;
    const grade = gradeTiming(err);
    const v = this.views[w.show];
    if (!grade) { this.fx.num(v.x, v.y - v.h - 8, 'Early', NUM.resist, { float: true, life: 0.5 }); return true; }
    w.grade = grade;
    this.g.sfx(w.guard ? 'guard' : 'perfect');
    this.fx.num(v.x, v.y - v.h - 14, w.guard ? (grade === 2 ? 'Perfect Guard!' : 'Guard!') : grade === 2 ? 'Perfect!' : 'Good!', grade === 2 ? NUM.gold : NUM.hit, { float: true, life: 0.8 });
    this.fx.ring(v.x, v.y - v.h / 2, w.guard ? '#80c0ff' : '#ffe080', 8, 34, 0.3, { flat: 1, w: 4 });
    for (const id of w.ids) this.src.send(id, K.timing, grade, c.ev.n);
    this.g.onTiming?.(grade);
    return true;
  }

  // ------------------------------------------------------------ choreography
  after(d, fn) { this.timers.push({ t: d, fn }); }
  begin(ev) {
    const A = this.views[ev.a];
    if (ev.k === K.timing) { this.applyTiming(ev); return; }
    if (ev.k === 9) {
      const s = SKILLS[ev.i]; A.charge = true; A.cs = s; A.ct = ev.r[0]?.[0];
      this.g.sfx('warn'); this.g.sfx('charge', { vol: 0.7 });
      this.fx.num(A.x, A.y - A.h - 10, '!', NUM.weak, { big: true });
      this.g.onCharge?.(this, A, s);
      return;
    }
    if (ev.k === 10) { this.echo(ev); return; }
    const c = this.cur = { ev, t: 0, steps: [], A };
    const at = (t, fn) => c.steps.push({ t, fn });
    const crew = [A, ...ev.w.map(i => this.views[i])];
    const res = ev.r.filter(r => !(r[2] & 512));
    const tv = [...new Set(res.map(r => r[0]))].map(i => this.views[i]);
    let end = ev.d;

    if (ev.k === K.guard) { A.pose = 'weak'; A.poseT = 0.3; this.g.sfx('guard', { vol: 0.6 }); this.fx.num(A.x, A.y - A.h - 6, 'Guard', NUM.mp, { float: true }); this.fx.ring(A.x, A.y, '#80b0ff', 6, 20, 0.35); c.end = 0.3; return; }
    if (ev.k === K.flee) {
      if (ev.r[0][2] & 32) { this.g.sfx('flee'); for (const v of this.views) if (!v.side && !v.dead) { v.dir = 3; v.flee = 1; } this.banner('Escaped!', 1); c.end = 0.8; }
      else { this.banner('Couldn’t escape!', 1, true); this.g.sfx('buzz'); c.end = 0.5; }
      return;
    }
    if (ev.k === K.item) {
      const it = ITEMS[ev.i]; this.banner(it.name, 0.9); A.pose = 'cast';
      at(0.15, () => play(it.revive ? 'raise' : 'heal', { fx: this.fx, src: A, tgt: tv, sfx: n => this.g.sfx(n) }));
      at(0.45, () => { this.impact(c, null); c.hit = true; });
      c.end = 0.8; return;
    }

    const s = SKILLS[ev.i], hero = A.side === 0;
    const primary = this.views[ev.t ?? ev.r[0]?.[0]] ?? A;
    const foesHit = tv.filter(v => v.side !== A.side);
    const first = foesHit.includes(primary) ? primary : foesHit[0];
    const tg = first ? [first, ...foesHit.filter(v => v !== first)] : tv.length ? tv : [A];
    const mid = { x: tg.reduce((a, v) => a + v.x, 0) / tg.length, y: tg.reduce((a, v) => a + v.y, 0) / tg.length, h: tg[0].h };
    const dmg = s.kind === 'phys' || s.kind === 'mag';
    if (s.charge) A.charge = false;
    if (s.id !== 'attack' && !(A.side && ['e_hit', 'e_bite', 'e_shot'].includes(s.id))) this.banner(s.name, Math.max(1, ev.d), !hero);

    let t = 0;
    const big = s.limit || s.summon || s.trio || s.duo;
    if (hero && (s.limit || s.trio || s.summon || ev.reso)) {
      const kick = s.limit ? 'Resolve' : s.summon ? 'Aeon Summon' : ev.reso ? 'Resonance' : 'Triple Tech';
      this.cutIn(A, kick, s.name, s.summon ? AEONS.find(a => a.summon === s.id).color : A.H.color);
      this.g.sfx(s.summon ? 'summon' : 'ascend');
      t += 0.55;
    }
    if (big || s.charge) this.dimTo = s.summon || s.trio || s.limit ? 0.55 : 0.3;

    let fxName = s.fx;
    if (s.id === 'attack') fxName = A.u.strider ? 'shot' : A.H.id === 'tam' ? 'arrow' : 'slash';
    const melee = MELEE.has(fxName) && dmg && !A.u.strider && (hero || (!LEAP.has(fxName) && (A.E.size <= 1.5 || fxName === 'slash' || fxName === 'claw')));

    // wind-up
    const wantTiming = this.g.opts.timing && feel.timing && dmg && !this.auto;
    let winIds = [];
    if (wantTiming) {
      if (hero) winIds = crew.filter(v => this.controllable(this.b.units[v.id])).map(v => v.id);
      else winIds = res.filter(r => !(r[2] & 284) && this.controllable(this.b.units[r[0]])).map(r => r[0]);
      if (hero) winIds = winIds.slice(0, 1);
    }
    for (const v of crew) {
      v.pose = melee ? 'windup' : 'cast';
      if (!melee && (s.kind !== 'phys' || big)) { const col = s.kind === 'heal' ? '#60e890' : s.el !== 'none' ? PAL[s.el][2] : hero ? v.H.color : '#ff6080'; magicCircle(this.fx, v.x, v.y, col, big ? 26 : 16, 0.8 + t); rise(this.fx, v.x, v.y, ['#ffffff', col], 10); }
    }
    if (crew.length > 1) { this.g.sfx('link'); for (let i = 0; i < crew.length; i++) { const p = crew[i], q = crew[(i + 1) % crew.length]; if (i || crew.length > 2) this.fx.add(0.5 + t, (g, u) => { g.globalAlpha = Math.sin(u * 3.14); g.strokeStyle = ev.reso ? '#60e8ff' : '#ffe080'; g.lineWidth = 2; g.beginPath(); g.moveTo(p.x, p.y - 16); g.lineTo(q.x, q.y - 16); g.stroke(); }, { add: true }); } }
    let lead = melee ? 0.1 : s.id === 'attack' || (!hero && !s.charge) ? 0.14 : 0.24;
    if (crew.length > 1) lead += 0.15;
    if (winIds.length) lead = Math.max(lead, melee ? 0.26 : 0.3);
    t += lead;

    if (s.summon) {
      const ae = AEONS.find(a => a.summon === s.id);
      const ex = { x: this.c[0] + 10, y: this.c[1] + 10, look: 'a:' + ae.id, t: 0, dur: 2.1, col: ae.color };
      at(t - 0.2, () => { this.extras.push(ex); this.fx.flash(ae.color, 0.4, 0.5); pillar(this.fx, ex.x, ex.y, ae.color, 40, 260, 0.6); });
      t += 0.6;
    }

    const T0 = tg[0];
    if (melee) {
      const dir = hero ? -1 : 1, dash = LEAP.has(fxName) ? 0.36 : 0.16;
      crew.forEach((v, i) => {
        const side = i % 2 ? -dir : dir;
        const gap = Math.max(14, T0.w * 0.42) + 8;
        const tx = (fxName === 'cyclone' ? T0.x - dir * 6 : T0.x - side * gap), ty = T0.y + 2 + (i > 1 ? 10 : 0) + (fxName === 'cyclone' ? 6 : 0);
        const giant = v.side && v.E.size > 1.5;
        at(t, () => { v.tw = { x0: v.x, y0: v.y, x1: giant ? lerp(v.x, tx, 0.35) : tx, y1: giant ? lerp(v.y, ty, 0.35) : ty, t: 0, d: dash, arc: LEAP.has(fxName) ? 60 : 6 }; v.pose = 'strike'; if (i % 2) v.dir = hero ? 3 : 2; });
      });
      t += dash;
    } else {
      for (const v of crew) at(t, () => { v.pose = s.kind === 'phys' ? 'strike' : 'cast'; v.lunge = 1; });
    }

    // The effect reports its own impact delay, so the rest is scheduled when it starts.
    const est = { heave: 0.62, l_hob: 1.0, verdict: 0.69, l_bram: 1.04, s_dusk: 0.82, finale: 0.82, trinity: 0.6, d_aurora: 0.6, s_aurenne: 0.6, l_tam: 0.6 }[fxName] ?? (melee ? 0.1 : 0.25);
    if (winIds.length && res.some(r => !(r[2] & 28))) c.win = { at: t + est, ids: winIds, guard: !hero, show: hero ? T0.id : winIds[0], from: Math.max(0, t + est - 0.6) };
    c.end = Infinity;
    at(t, () => {
      if (fxName === 'heave' || fxName === 'l_hob') { const d = fxName === 'l_hob' ? 1.0 : 0.62; T0.toss = { t: 0, d, h: fxName === 'l_hob' ? 220 : 46 }; A.toss = { t: 0, d, h: fxName === 'l_hob' ? 200 : 30, self: 1 }; }
      if (fxName === 'cyclone') A.spin = 0.45;
      const src = s.summon ? { x: this.c[0] + 10, y: this.c[1] + 10, h: 80 } : A;
      let d;
      if (ev.ward && !res.some(r => !(r[2] & 28))) {
        const W = this.views[ev.ward - 1];
        d = play('ward', { fx: this.fx, src: W, tgt: [W], sfx: n => this.g.sfx(n) });
        this.fx.num(W.x, W.y - W.h - 12, 'Absorbed!', NUM.mp, { float: true });
      } else if (A.H?.id === 'hob' && s.id === 'attack') {
        this.g.sfx('punch'); this.fx.ring(T0.x, T0.y - T0.h / 2, '#ffd080', 3, 16, 0.2, { flat: 1, w: 4 }); this.fx.burst(T0.x, T0.y - T0.h / 2, 10, PAL.fire, { sp: 100, life: 0.25 }); d = 0.04;
      } else d = play(fxName, { fx: this.fx, src, tgt: tg, mid: s.shape === 'line' || s.shape === 'circle' ? T0 : mid, el: s.el, color: A.H?.color, sfx: n => this.g.sfx(n, { pan: (mid.x - this.c[0]) / 200 }) });
      const hitAt = c.t + d;
      if (c.win) c.win.at = hitAt;
      at(hitAt, () => { this.impact(c, s); c.hit = true; });
      let tail = Math.max(0.28, Math.min(0.9, end - (hitAt - (big ? 0.4 : 0)) - 0.1));
      if (c.win) tail = Math.max(tail, 0.3);
      if (melee) at(hitAt + tail * 0.7, () => { for (const v of crew) { const [hx, hy] = this.home(v); v.tw = { x0: v.x, y0: v.y, x1: hx, y1: hy, t: 0, d: 0.18, arc: 8 }; v.dir = v.side ? 3 : 2; v.pose = null; } });
      c.end = hitAt + tail + (melee ? 0.14 : 0);
    });
  }
  cutIn(A, kick, name, col) {
    const e = $('b-cut'); e.querySelector('img').src = portraitURL(A.faceLook); e.querySelector('small').textContent = kick; e.querySelector('b').textContent = name;
    e.style.setProperty('--c', col); e.hidden = false; this.cutT = 0;
  }

  impact(c, s) {
    const ev = c.ev, A = c.A;
    let any = false, heavy = false, kill = false, n = 0;
    const perT = {};
    for (const [id, d, fl] of ev.r) {
      const v = this.views[id], k = (perT[id] = (perT[id] ?? -1) + 1), delay = k * 0.12 + (fl & 512 ? 0.3 : (n++ % 4) * 0.03);
      const top = v.y - Math.min(v.h, 70) * 0.7;
      if (fl & 4) { v.hp = Math.min(v.u.mhp, v.hp + d); v.lag = Math.max(v.lag, v.hp); if (v.dead && v.hp > 0) v.dead = false; this.fx.num(v.x, top, d, NUM.heal, { delay }); continue; }
      if (fl & 8) { this.fx.num(v.x, top, d + ' MP', NUM.mp, { delay: delay + 0.1 }); continue; }
      if (fl & 16) { this.fx.num(v.x, v.y - v.h - 4, STATUS[s?.buff] ?? 'Up', NUM.gold, { float: true, delay }); continue; }
      any = true;
      v.hp = Math.max(this.b.raid && v.side ? 1 : 0, v.hp - d); v.lagT = T.barLagHoldSec;
      const crit = fl & 2, weak = fl & 1, res = fl & 128;
      const col = crit ? NUM.crit : weak ? NUM.weak : res ? NUM.resist : v.side ? NUM.hit : NUM.hurt;
      const huge = crit || (s && (s.limit || s.trio || s.duo || s.summon || s.charge));
      this.fx.num(v.x, top, d, col, { big: !!huge, delay });
      if (weak) this.fx.num(v.x, top - 16, 'Weak!', NUM.weak, { float: true, delay: delay + 0.05, life: 0.8 });
      else if (crit) this.fx.num(v.x, top - 18, 'Critical!', NUM.crit, { float: true, delay: delay + 0.05, life: 0.8 });
      else if (res) this.fx.num(v.x, top - 12, 'Resist', NUM.resist, { float: true, delay, life: 0.7 });
      this.hurtFx(v, huge);
      if (huge || weak) heavy = true;
      if (fl & 256) { kill = true; this.fell(v); }
    }
    if (any) {
      this.g.sfx(A.side ? 'hurt' : heavy ? 'crit' : 'hit', { vol: 0.8 });
      if (feel.hitStop) this.stop = (kill && A.side === 0 ? T.hitStopKillMs : heavy ? T.hitStopHeavyMs : T.hitStopLightMs) / 1000;
      this.fx.shake(heavy ? 0.35 : 0.15);
      this.camKick.x = (A.side ? 1 : -1) * (heavy ? 5 : 2) * (feel.shake ? this.g.opts.shake : 0);
    }
    if (ev.ward && any) { const W = this.views[ev.ward - 1]; this.fx.num(W.x, W.y - W.h - 14, 'Warded', NUM.mp, { float: true }); }
    if (ev.cover) { const g = this.views[ev.r.find(r => !(r[2] & 28))?.[0]]; if (g) this.fx.num(g.x, g.y - g.h - 14, 'Cover!', NUM.gold, { float: true }); }
    if (ev.brk !== undefined) {
      const v = this.views[ev.brk]; v.charge = false;
      this.g.sfx('brk'); this.fx.flash('#ffe0a0', 0.35, 0.3); this.fx.shake(0.5);
      this.fx.num(v.x, v.y - Math.min(v.h, 80) - 10, 'BREAK!', NUM.gold, { big: true, life: 1.4 });
      this.fx.burst(v.x, v.y - v.h / 2, 40, PAL.light, { sp: 180, g: 200, life: 0.8 });
      this.banner('Charge broken! Strike now!', 1.4);
    }
    if (ev.loot !== undefined) { this.after(0.25, () => { if (ev.loot >= 0) { this.banner(`Filched ${ITEMS[ev.loot].name}!`, 1.3); this.g.sfx('item', { vol: 0.6 }); } else this.banner('Nothing to filch.', 1); }); }
    if (ev.ctr) this.after(0.2, () => { const [g, t, d] = ev.ctr, G = this.views[g], V = this.views[t]; G.lunge = 1; G.pose = 'strike'; G.poseT = 0.3; slash(this.fx, V.x, V.y - V.h / 2, 2.4, 22, '#80ff90'); this.g.sfx('slash'); this.fx.num(V.x, V.y - V.h - 8, 'Counter', NUM.heal, { float: true }); this.fx.num(V.x, V.y - V.h / 2, d, NUM.hit); V.hp = Math.max(0, V.hp - d); this.hurtFx(V); if (V.hp <= 0 && this.b.units[t].hp <= 0) this.fell(V); });
    if (ev.shift) { const u = this.b.units[ev.a]; this.after(0.3, () => this.banner(`${A.name} shifts: weak to ${u.weak.map(e => ELEM_INFO[e].name).join(' & ')}`, 1.8, true)); }
    if (ev.p2) this.after(0.3, () => { this.banner(A.E.phase2say ?? `${A.name} grows furious!`, 2, true); this.g.sfx('roar'); this.fx.shake(0.7); });
    if (ev.reso) this.fx.num(this.c[0], this.c[1] - 60, 'Resonance!', NUM.reso, { float: true, life: 1.3 });
  }
  hurtFx(v, heavy) { v.flash = 1; v.flashC = '#ffffff'; v.kb = heavy ? 1.5 : 1; v.hurtT = 0.3; if (v.row && this.g.opts.shake > 0 && !this.g.capture) { v.row.el.animate?.([{ transform: 'translateX(-5px)' }, { transform: 'none' }], 180); } }
  applyTiming(ev) {
    for (const [id, d, fl] of ev.r) {
      const v = this.views[id];
      const go = () => {
        if (fl & 4) { v.hp = Math.min(v.u.mhp, v.hp + d); v.lag = Math.max(v.lag, v.hp); if (d) this.fx.num(v.x + 8, v.y - v.h * 0.5, '+' + d, NUM.mp, { delay: 0.15 }); return; }
        v.hp = Math.max(this.b.raid && v.side ? 1 : 0, v.hp - d); v.lagT = T.barLagHoldSec;
        this.fx.num(v.x + 10, v.y - Math.min(v.h, 70) * 0.5, '+' + d, NUM.gold, { delay: 0.12 });
        this.hurtFx(v); this.fx.burst(v.x, v.y - v.h / 2, 12, PAL.light, { sp: 120 });
        if (fl & 256) this.fell(v);
      };
      // never show the bonus before the blow it belongs to
      const c = this.cur, q = this.queue.filter(e => e.k === K.skill).pop();
      if (q) (q.late ??= []).push(go); else if (c && !c.hit && c.ev.k === K.skill) (c.ev.late ??= []).push(go); else go();
    }
  }
  fell(v) {
    if (v.dead) return;
    v.dead = true; v.charge = false; v.pose = null;
    if (v.side === 0) { this.g.sfx('ko'); return; }
    v.dying = true;
    if (v.E.boss) {
      v.dieDur = 2.2; this.g.sfx('boom');
      for (let i = 0; i < 12; i++) this.after(i * 0.14, () => { explosion(this.fx, v.x + (Math.random() - 0.5) * v.w, v.y - Math.random() * v.h, i % 2 ? PAL.fire : PAL.shadow, 0.8); if (i % 3 === 0) this.g.sfx('boom', { vol: 0.5 }); this.fx.shake(0.3); });
      this.after(1.9, () => { this.fx.flash('#ffffff', 0.6, 0.6); this.g.sfx('shatter'); });
    } else { v.dieDur = T.deathFadeSec; this.g.sfx('die', { vol: 0.7 }); this.fx.burst(v.x, v.y - v.h / 2, 18, PAL.shadow, { sp: 70, up: 30, life: 0.7 }); }
    const last = this.views.every(q => !q.side || q.dead);
    if (last && feel.slowMo && !this.src.remote) this.slow = T.slowMoSec;
  }
  // another raider's blow, seen across timelines
  echo(ev) {
    const v = this.boss; if (!v || v.dead) return;
    const x = v.x + (Math.random() - 0.5) * 80, y = v.y - 30 - Math.random() * 60;
    slash(this.fx, x, y, Math.random() * 3, 30, '#60e0ff', { w: 5 });
    this.fx.burst(x, y, 10, PAL.time, { sp: 100 });
    this.fx.num(x, y - 10, ev.label ?? 'Echo', NUM.reso, { float: true, life: 1 });
    v.flash = Math.max(v.flash, 0.4);
  }

  // ------------------------------------------------------------ frame
  update(rdt) {
    this.b = this.src.b;
    let dt = rdt * (this.src.remote ? 1 : this.speed);
    if (this.src.remote && this.queue.length > 1) dt *= 1.6;
    if (this.stop > 0) { this.stop -= rdt; this.drawHud(); return 0; }
    if (this.slow > 0) { this.slow -= rdt; dt *= T.slowMoScale; }
    this.t += dt; this.pt += dt;
    if (this.tipT > 0 && !this.menu && (this.tipT -= rdt) <= 0) this.tipText = null;

    if (this.phase === 'intro') {
      const k = easeOut(clamp(this.pt / (T.formationSec + 0.2)));
      for (const v of this.views) { const [hx, hy] = this.home(v); v.x = lerp(v.from[0], hx, k); v.y = lerp(v.from[1], hy, k); v.moving = k < 0.95; if (v.side) v.alpha = 0.3 + 0.7 * k; }
      if (this.pt > T.formationSec + 0.3 || this.src.remote && this.pt > 0.5) { this.phase = 'fight'; this.pt = 0; for (const v of this.views) { v.moving = false; v.alpha = 1; } }
      if (this.src.remote) this.src.tick(dt, false);
    } else if (this.phase === 'fight') {
      if (!this.src.remote) this.b.wait = !!(this.menu && this.g.opts.wait);
      this.src.tick(dt, !!this.cur || this.queue.length > 0);
      this.b = this.src.b;
    }
    for (const e of this.b.ev) if (e.n > this.seen) { this.seen = e.n; if (e.k === K.timing || e.k === 10 || (e.k === 9 && !this.queue.length)) this.begin(e); else this.queue.push(e); }

    for (const tm of this.timers) { tm.t -= dt; if (tm.t <= 0) { tm.done = 1; tm.fn(); } }
    this.timers = this.timers.filter(tm => !tm.done);

    if (!this.cur && this.queue.length) this.begin(this.queue.shift());
    const c = this.cur;
    if (c) {
      c.t += dt;
      for (let guard = 0; guard < 20; guard++) {
        const i = c.steps.findIndex(s => s.t <= c.t);
        if (i < 0) break;
        const [s] = c.steps.splice(i, 1); s.fn();
      }
      if (c.hit && c.ev.late) { const l = c.ev.late; delete c.ev.late; l.forEach(f => f()); }
      if (c.win && !c.win.used && c.t > c.win.at + T.timingWindowMs / 1000) c.win.used = true;
      if (c.t >= c.end) {
        for (const s of c.steps) s.fn();
        if (c.ev.late) { c.ev.late.forEach(f => f()); delete c.ev.late; }
        for (const id of [c.ev.a, ...c.ev.w]) { const v = this.views[id]; v.pose = null; v.dir = v.flee ? 3 : v.side ? 3 : 2; }
        this.cur = null; this.dimTo = 0;
      }
    }
    // settle displayed values on the truth once nothing is in flight
    if (!this.cur && !this.queue.length && !this.timers.length) for (const v of this.views) {
      const u = this.b.units[v.id]; v.u = u; v.hp = u.hp; v.mp = u.mp; v.st = u.st; v.charge = u.charge > 0; if (v.charge) { v.cs = SKILLS[u.cs]; v.ct = u.ct; }
      if (u.hp <= 0 && !v.dead) this.fell(v); else if (u.hp > 0 && v.dead) { v.dead = false; v.dying = false; v.die = 0; }
    } else for (const v of this.views) { v.u = this.b.units[v.id]; if (!this.cur) v.mp = v.u.mp; }
    if (this.b.raid?.shared && this.boss && !this.boss.dead) { const u = this.b.units[this.boss.id]; if (Math.abs(u.hp - this.boss.hp) > u.mhp * 0.002 && !this.cur) this.boss.hp = u.hp; }

    this.animate(dt);
    this.dim += (this.dimTo - this.dim) * damp(8, dt);
    this.camKick.x *= 1 - damp(10, dt);

    if (this.phase === 'fight') {
      this.think(dt);
      if (this.b.over && !this.cur && !this.queue.length) this.finish();
    } else if (this.phase === 'end') {
      if (this.pt > this.endDur && !this.done) { this.done = true; this.o.done?.(this.b); }
    }
    // overlays
    if (this.bannerT > 0) { this.bannerT -= rdt; $('b-banner').style.opacity = clamp(this.bannerT / 0.2); if (this.bannerT <= 0) $('b-banner').hidden = true; }
    if (this.cutT !== undefined) {
      this.cutT += rdt; const e = $('b-cut'), u = this.cutT / 1.0;
      if (u >= 1) { e.hidden = true; this.cutT = undefined; }
      else { const k = u < 0.15 ? easeOut(u / 0.15) : u > 0.8 ? 1 - (u - 0.8) / 0.2 : 1; e.style.opacity = k; e.style.transform = `scaleY(${0.2 + 0.8 * k})`; e.style.justifyContent = 'center'; e.firstChild.style.transform = `translateX(${(1 - k) * -200 + u * 20}px)`; e.lastChild.style.transform = `translateX(${(1 - k) * 200 - u * 10}px)`; }
    }
    this.drawHud();
    return dt;
  }
  think(dt) {
    for (const [id, t] of this.pending) { const u = this.b.units[id]; if (t - dt <= 0 || !B.isReady(this.b, u)) this.pending.delete(id); else this.pending.set(id, t - dt); }
    this.readyQ = this.readyQ.filter(id => this.canAct(this.b.units[id]));
    for (const u of this.b.units) if (u.side === 0 && this.canAct(u) && !this.readyQ.includes(u.id)) this.readyQ.push(u.id);
    if (this.menu && !this.readyQ.includes(this.menu.uid)) this.closeMenu();
    // let the blow land before the next menu claims the same button
    const c = this.cur, busy = !this.src.remote && ((c?.win && !c.win.used) || (this.g.opts.wait && (this.queue.length > 0 || (c && c.ev.k === K.skill && !c.hit))));
    if (!this.menu && this.readyQ.length && !this.b.over && !busy) this.openMenu(this.readyQ[0]);
    else if (this.menu) {
      this.sigT = (this.sigT ?? 0) - dt;
      if (this.sigT <= 0) { this.sigT = 0.2; if (this.signature() !== this.sig) { if (this.menu.page === 'target' && !this.candidates().length) this.back(); else this.page(this.menu.page, true); } }
    }
  }
  finish() {
    this.phase = 'end'; this.pt = 0; this.closeMenu(); show($('b-warn'), false); show($('b-strike'), false);
    const o = this.b.over;
    if (o === 1) {
      if (this.F.endAt) { this.banner(`${this.boss.name} withdraws!`, 1.6, true); this.boss.withdraw = true; this.endDur = 1.6; }
      else {
        const wait = this.boss ? 1.6 : 0.5;
        this.endDur = wait + (this.o.quick ? 0.6 : 1.5);
        this.after(wait, () => { this.cheer = true; this.g.onVictory?.(this); this.banner('Victory!', 2); for (const v of this.views) if (!v.side) { v.dead = false; } });
      }
    } else if (o === 2) { this.g.onDefeat?.(this); this.banner('The party has fallen…', 2, true); this.endDur = 2.2; this.dimTo = 0.5; }
    else this.endDur = 0.3;
  }
  animate(dt) {
    for (const v of this.views) {
      v.ph += dt;
      if (v.tw) { const w = v.tw; w.t += dt; const k = clamp(w.t / w.d), e = easeInOut(k); v.x = lerp(w.x0, w.x1, e); v.y = lerp(w.y0, w.y1, e); v.z = Math.sin(k * Math.PI) * w.arc; if (k >= 1) { v.tw = null; v.z = 0; } }
      else if (this.phase !== 'intro') {
        if (v.flee) { v.x += 160 * dt; v.moving = true; }
        else if (v.withdraw) { v.alpha = Math.max(0, v.alpha - dt * 0.8); }
        else { const [hx, hy] = this.home(v); const fwd = !v.side && this.menu?.uid === v.id ? -10 : 0; v.x += (hx + fwd - v.x) * damp(10, dt); v.y += (hy - v.y) * damp(10, dt); }
      }
      v.rot = 0;
      if (v.toss) { const q = v.toss; q.t += dt; const k = clamp(q.t / q.d); v.z = Math.sin(k * Math.PI) * q.h; if (!q.self) v.rot = k * Math.PI * (k < 1 ? 1 : 0) || 0.001; if (k >= 1) { v.toss = null; v.z = 0; v.rot = 0; } }
      if (v.spin > 0) { v.spin -= dt; v.dir = [2, 0, 3, 1][Math.floor(v.spin * 20) % 4]; if (v.spin <= 0) v.dir = 2; }
      v.flash = Math.max(0, v.flash - dt / (T.flashMs / 1000) * 0.8);
      v.kb = Math.max(0, v.kb - dt / T.knockbackSec); v.hurtT -= dt;
      if (v.lunge > 0) v.lunge = Math.max(0, v.lunge - dt * 4);
      if (v.poseT > 0) { v.poseT -= dt; if (v.poseT <= 0) v.pose = null; }
      const back = v.side ? -1 : 1;
      v.ox = (feel.knockback ? back * v.kb * T.knockbackPx * (v.E?.boss ? 0.5 : 1) : 0) - back * Math.sin((v.lunge ?? 0) * Math.PI) * 8;
      if (v.charge && !v.dead) { v.ox += Math.sin(this.t * 60) * 1; if (Math.random() < dt * 30) { const a = Math.random() * 6.28, r = Math.max(20, v.w * 0.6); this.fx.p({ x: v.x + Math.cos(a) * r, y: v.y - v.h / 2 + Math.sin(a) * r, vx: -Math.cos(a) * r * 2.5, vy: -Math.sin(a) * r * 2.5, life: 0.4, s: 2, c: '#ff7050' }); } }
      if (v.st.ascend && Math.random() < dt * 20) this.fx.p({ x: v.x + (Math.random() - 0.5) * 16, y: v.y - Math.random() * 20, vy: -40, life: 0.6, s: 2, c: Math.random() < 0.5 ? '#ff90d0' : '#ffd080' });
      if (!v.side && v.u.rv >= 100 && !v.dead && Math.random() < dt * 8) this.fx.p({ x: v.x + (Math.random() - 0.5) * 14, y: v.y - 10, vy: -30, life: 0.7, s: 1.5, c: '#ff70c0', k: 'spark' });
      if (v.dying) { v.die = Math.min(1, v.die + dt / v.dieDur); if (v.E.boss && v.die < 1) v.ox += Math.sin(this.t * 80) * 2; }
      if (v.lag > v.hp) { if (v.lagT > 0) v.lagT -= dt; else v.lag = Math.max(v.hp, v.lag - v.u.mhp * T.barLagDrainPerSec * dt * 0.5); } else v.lag = v.hp;
    }
    for (const e of this.extras) e.t += dt;
    this.extras = this.extras.filter(e => e.t < e.dur);
  }

  drawHud() {
    for (const v of this.views) {
      const R = v.row; if (!R) continue;
      const u = v.u, f = v.hp / u.mhp;
      setText(R.hp, `${Math.ceil(v.hp)}/${u.mhp}`); setText(R.mp, u.strider ? '' : `${u.mp} MP`);
      setBar(R.hb, f, v.lag / u.mhp); R.hb.classList.toggle('low', f < 0.35);
      const queued = B.isQueued(this.b, v.id) || this.pending.has(v.id);
      setBar(R.ab, u.atb / 100); R.ab.classList.toggle('full', u.atb >= 100);
      setBar(R.rb, u.rv / 100); R.rb.classList.toggle('full', u.rv >= 100);
      const own = this.src.name(u);
      const st = Object.keys(v.st).map(k => STATUS[k]).filter(Boolean);
      const stt = v.dead ? 'Fallen' : queued ? 'Acting…' : st.length ? st.join(' ') : u.rv >= 100 ? 'Resolve!' : u.atb >= 100 ? 'Ready' : '';
      setText(R.st, own ? own + (stt ? ' · ' + stt : '') : stt); R.st.classList.toggle('own', !!own);
      R.el.classList.toggle('sel', this.menu?.page === 'target' ? this.list.cur?.tid === v.id : this.menu?.uid === v.id);
      R.el.classList.toggle('ready', u.atb >= 100 && !queued && !v.dead);
      R.el.classList.toggle('down', v.dead);
    }
    if (this.boss) {
      const v = this.boss, u = v.u;
      setBar(this.bossBar, v.hp / u.mhp, v.lag / u.mhp);
      setText($('b-boss-sub'), u.broken > 0 ? 'BROKEN · takes extra damage' : this.foeInfo(u));
    }
    const ch = this.views.find(v => v.charge && !v.dead && v.cs);
    show($('b-warn'), !!ch && this.phase === 'fight');
    if (ch) {
      const tgt = ch.cs.shape === 'one' ? ' on ' + (this.views[ch.ct]?.name ?? '') : '';
      const how = ch.u.weak.length ? `Hit with ${ch.u.weak.map(e => ELEM_INFO[e].name).join('/')} or a breaking tech` : 'Use a breaking tech or Guard';
      setText($('b-warn'), `${ch.name} charges ${ch.cs.name}${tgt}! ${how}.`);
    }
    const w = this.cur?.win, on = !!w && !w.used && this.cur.t >= w.from - 0.1;
    const sb = $('b-strike'); show(sb, on);
    if (on) { sb.classList.toggle('guard', w.guard); setText(sb.firstChild, w.guard ? 'Guard!' : 'Strike!'); }
    if (this.src.raidText) { const t = this.src.raidText(); show($('b-raid'), !!t); if (t) setText($('b-raid'), t); }
    if (!this.menu) this.drawIdle();
    this.measure();
  }

  // ------------------------------------------------------------ drawing
  actors() {
    const out = [];
    const sel = this.menu?.page === 'target' ? this.list.cur?.tid : undefined;
    let hitSet = null;
    if (sel !== undefined) hitSet = new Set(B.targetsFor(this.b, this.actor, this.menu.s, sel).map(u => u.id));
    for (const v of this.views) {
      if (v.side && v.die >= 1) continue;
      let spr, z = v.z;
      const fig = (!v.side && !v.u.strider) || v.human;
      if (fig) {
        let pose = v.pose ?? 'ready', f = Math.floor(v.ph * 2.5) % 2;
        if (v.dead && !v.side) { pose = 'ko'; f = 0; }
        else if (this.cheer && !v.side) { pose = 'cheer'; f = Math.floor(v.ph * 4) % 2; }
        else if (v.moving) { pose = 'walk'; f = Math.floor(v.ph * 10) % 4; }
        else if (v.hurtT > 0 && !v.tw) pose = 'hurt';
        else if (!v.pose && v.charge) pose = 'cast';
        else if (!v.pose && !v.side && (v.hp < v.u.mhp * 0.25 || v.st.guard)) pose = 'weak';
        else if (!v.pose && v.u.broken > 0) pose = 'kneel';
        if (!v.pose && pose === 'ready' && !v.side && v.dir === 2 && this.menu?.uid !== v.id) f = Math.floor(v.ph * 1.6) % 2;
        spr = sprite(v.look, pose === 'cheer' ? 0 : v.dir, pose, f);
        if (v.st.ascend) z += 4 + Math.sin(v.ph * 4) * 2;
      } else {
        spr = sprite(v.look, v.dir, v.moving ? 'walk' : 'idle', Math.floor(v.ph * (v.charge ? 10 : v.moving ? 10 : 5)) % 4);
        if (v.E?.fly) z += (v.E.boss ? 10 : 8) + Math.sin(v.ph * 3) * 3;
      }
      const a = { x: v.x, y: v.y, ox: v.ox, z, spr, shadow: v.shadow, alpha: v.alpha * (this.extras.length && !v.side ? 0.45 : 1), flash: v.flash * 0.85 * (this.g.opts.flash > 0 ? 1 : 0.3), flashC: '#ffffff', rot: v.rot };
      if (v.dying) { a.dissolve = v.E.boss ? clamp((v.die - 0.45) / 0.55) : Math.max(0.01, v.die); a.flashC = v.E.boss ? '#ff6040' : '#c080ff'; a.flash = 0; if (v.E.boss && !a.dissolve) { a.tintC = '#ff3020'; a.tintA = 0.3 + 0.2 * Math.sin(this.t * 30); } }
      if (v.charge) { a.aura = '#ff4020'; a.tintC = '#ff3010'; a.tintA = 0.15 + 0.15 * Math.sin(this.t * 12); }
      else if (v.st.ascend) { a.aura = '#ff70c0'; a.tintC = '#ff80c0'; a.tintA = 0.3; }
      else if (v.E?.boss && v.human) a.aura = v.look === 'rictus' ? '#ff50b0' : '#8050ff';
      else if (v.u.broken > 0) { a.tintC = '#ffe080'; a.tintA = 0.2; }
      if (hitSet?.has(v.id)) a.outline = v.side ? '#ffd060' : '#80ffa0';
      if (v.E?.boss && v.human && !v.dying) out.push({ x: v.x, y: v.y - 1, noShadow: true, draw: g => this.mantle(g, v) });
      out.push(a);
    }
    for (const e of this.extras) {
      const k = clamp(Math.min(e.t / 0.4, (e.dur - e.t) / 0.5));
      // Fit the Aeon between the boss bar and the command windows.
      const r = this.g.r, cam = this.camTarget(), top = cam.y + r.vh * this.topFrac + 4, bot = cam.y + r.vh * (1 - this.hudFrac) - 2;
      const sc = clamp(Math.min((bot - top) / 108, (r.vw * 0.8) / 128), 0.8, 1.5), foot = (top + bot) / 2 + 54 * sc;
      out.push({ x: e.x + (this.midX ?? 0), y: foot + 60, z: 60 + (1 - k) * 24 + Math.sin(e.t * 3) * 3, spr: sprite(e.look, 0, 'idle', Math.floor(e.t * 8) % 4), alpha: k, noShadow: true, aura: e.col, sx: sc, sy: sc });
    }
    return out;
  }
  // Human-sized bosses wear a spectral mantle so they read as bosses.
  mantle(g, v) {
    const x = v.x, y = v.y - 22, t = this.t, ric = v.look === 'rictus';
    g.save(); g.globalAlpha = v.alpha;
    const s = sprite(v.look, 3, 'cast', Math.floor(t * 2) % 2), sil = silhouette(s, ric ? '#ff40a0' : '#7040ff');
    g.globalCompositeOperation = 'lighter'; g.globalAlpha = 0.22 * v.alpha;
    g.drawImage(sil, x - s.ax * 2.4 - 8, y - s.ay * 2.4 + 14 + Math.sin(t * 2) * 3, s.w * 2.4, s.h * 2.4);
    g.globalAlpha = 0.8 * v.alpha;
    if (ric) {
      const cols = ['#ff60c0', '#60ffa0', '#ffe060'];
      for (let i = 0; i < 6; i++) { const a = t * 1.5 + i * 1.047, c = textCanvas('♪', cols[i % 3]); g.drawImage(c, Math.round(x + Math.cos(a) * 30 - 4), Math.round(y - 8 + Math.sin(a) * 22)); }
    } else {
      g.strokeStyle = '#b090ff'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y - 6, 26, 0, 7); g.stroke();
      for (let k = 0; k < 2; k++) { g.beginPath(); for (let i = 0; i <= 3; i++) { const a = -t * 0.6 + k * 1.047 + i * 2.094; g.lineTo(x + Math.cos(a) * 26, y - 6 + Math.sin(a) * 26); } g.stroke(); }
      g.fillStyle = '#c0a0ff'; g.beginPath(); g.arc(x, y - 40, 9, 0.6, 5.2); g.arc(x + 4, y - 41, 7, 5, 0.8, true); g.fill();
    }
    g.restore();
  }
  under(g) {
    // telegraphs
    for (const v of this.views) if (v.charge && !v.dead && v.cs) {
      const k = 1 - clamp((v.u.charge || 0) / (v.u.cmax || T.chargeSec));
      const ts = v.cs.shape === 'one' ? [this.views[v.ct]].filter(Boolean) : this.views.filter(q => !q.side && !q.dead);
      for (const q of ts) {
        g.fillStyle = 'rgba(255,40,30,0.22)'; g.strokeStyle = 'rgba(255,90,60,0.9)'; g.lineWidth = 1;
        g.beginPath(); g.ellipse(q.x, q.y, 18, 8, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = 'rgba(255,80,40,0.45)'; g.beginPath(); g.ellipse(q.x, q.y, Math.max(0.5, 18 * k), Math.max(0.5, 8 * k), 0, 0, 7); g.fill();
      }
    }
    // area preview
    const m = this.menu;
    if (m?.page === 'target' && this.list.cur) {
      const s = m.s, t = this.b.units[this.list.cur.tid], u = this.actor, col = ELEM_INFO[s.el]?.color ?? '#fff';
      g.save(); g.globalAlpha = 0.25 + Math.sin(this.t * 8) * 0.08; g.fillStyle = col; g.strokeStyle = col; g.lineWidth = 1.5;
      if (s.shape === 'circle') { g.beginPath(); g.ellipse(this.wx(t.x), this.wy(t.y), s.r * this.sx, s.r * this.sy, 0, 0, 7); }
      else if (s.shape === 'line') {
        const dx = t.x - u.x, dy = t.y - u.y, L = Math.hypot(dx, dy) || 1, nx = (-dy / L) * s.r, ny = (dx / L) * s.r, ex = u.x + (dx / L) * 95, ey = u.y + (dy / L) * 95;
        g.beginPath(); g.moveTo(this.wx(u.x + nx), this.wy(u.y + ny)); g.lineTo(this.wx(ex + nx), this.wy(ey + ny)); g.lineTo(this.wx(ex - nx), this.wy(ey - ny)); g.lineTo(this.wx(u.x - nx), this.wy(u.y - ny)); g.closePath();
      } else { g.beginPath(); g.ellipse(this.views[t.id].x, this.views[t.id].y, Math.max(12, this.views[t.id].w * 0.45), 6, 0, 0, 7); }
      g.fill(); g.globalAlpha = 0.9; g.stroke(); g.restore();
    }
    for (const v of this.views) if (!v.side && !v.dead && (v.st.shell || v.st.ward)) { g.strokeStyle = v.st.ward ? 'rgba(190,150,255,.7)' : 'rgba(120,170,255,.6)'; g.lineWidth = 1; g.beginPath(); g.ellipse(v.x, v.y, 11, 4.5, 0, 0, 7); g.stroke(); }
  }
  over(g) {
    const label = (txt, x, y, col = '#fff') => { const c = textCanvas(txt, col); g.drawImage(c, Math.round(x - c.width / 2), Math.round(y)); return c; };
    for (const v of this.views) {
      if (v.dead) continue;
      const top = v.y - v.h - (v.E?.fly ? 12 : 0) - 8;
      if (v.side && v !== this.boss) {
        const w = 24, x = Math.round(v.x - w / 2), y = Math.round(v.y + 5);
        g.fillStyle = '#0a0a20'; g.fillRect(x - 1, y - 1, w + 2, 4);
        g.fillStyle = '#ffd890'; g.fillRect(x, y, Math.round(w * v.lag / v.u.mhp), 2);
        g.fillStyle = '#f05048'; g.fillRect(x, y, Math.round(w * clamp(v.hp / v.u.mhp)), 2);
      }
      if (v.charge && v.u.cmax) {
        const w = 36, x = Math.round(v.x - w / 2), y = Math.round(Math.max(top - 4, this.g.cam.y + 40)), k = 1 - clamp(v.u.charge / v.u.cmax);
        g.fillStyle = '#0a0a20'; g.fillRect(x - 1, y - 1, w + 2, 5); g.fillStyle = '#ff5030'; g.fillRect(x, y, Math.round(w * k), 3);
        for (let i = 0; i < (v.u.brkHp ?? 0); i++) { g.fillStyle = '#0a0a20'; g.fillRect(x + i * 7 - 1, y + 5, 6, 6); g.fillStyle = '#ffe080'; g.fillRect(x + i * 7, y + 6, 4, 4); }
      }
      if (v.u.broken > 0) for (let i = 0; i < 3; i++) { const a = this.t * 5 + i * 2.1; label('★', v.x + Math.cos(a) * 12, top + Math.sin(a) * 3, '#ffe060'); }
      if (!v.side) {
        const own = this.src.tag?.(v.u);
        if (own && this.menu?.uid !== v.id) label(own, v.x, top - 6, this.src.mine(v.u) ? '#ffe080' : '#90e8ff');
        if (this.menu?.uid === v.id && this.menu.page !== 'target') label('▼', v.x, top - 6 + Math.round(Math.sin(this.t * 8) * 2), '#ffd860');
      }
    }
    if (this.menu?.page === 'target' && this.list.cur) {
      const v = this.views[this.list.cur.tid], y = v.y - Math.min(v.h, 90) / 2;
      const c = textCanvas('▶', '#ffe060'); g.drawImage(c, Math.round(v.x - Math.max(14, Math.min(v.w, 90) / 2) - 16 + Math.sin(this.t * 10) * 2), Math.round(y - 12), c.width * 2, c.height * 2);
    }
    const c = this.cur, w = c?.win;
    if (w && !w.used && c.t >= w.from) {
      const v = this.views[w.show], x = v.x, y = v.y - Math.min(v.h, 60) / 2, k = clamp((w.at - c.t) / (w.at - w.from || 1));
      const col = w.guard ? '#80c8ff' : '#ffe070';
      g.lineWidth = 3; g.strokeStyle = 'rgba(10,8,30,.6)'; g.beginPath(); g.arc(x, y, 10, 0, 7); g.stroke();
      g.lineWidth = 1.5; g.strokeStyle = '#fff'; g.beginPath(); g.arc(x, y, 10, 0, 7); g.stroke();
      g.lineWidth = 2.5; g.strokeStyle = col; g.beginPath(); g.arc(x, y, 10 + k * 30, 0, 7); g.stroke();
      if (this.g.teachTiming) label(ui.touch ? 'Tap!' : 'Space!', x, y + 16, col);
    }
  }
  lights() { return this.views.filter(v => !v.dead).map(v => ({ x: v.x, y: v.y - v.h / 2, c: v.side ? '#ffd8c8' : '#fff0e0', r: Math.max(46, v.w * 0.8), a: 0.75, bloom: 0.25 })); }
  destroy() { $('battle').hidden = true; $('b-banner').hidden = true; const [w, hh, d] = this.g.r.size; this.g.r.resize(w, hh, d); }
  resize() { this.layout(); for (const v of this.views) [v.x, v.y] = this.home(v); if (this.menu) this.page(this.menu.page, true); this.measure(); }
}
