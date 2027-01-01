// The battle interface: DOM panels plus a 2D overlay for bars and numbers.
import { F, clamp, damp } from './tuning.js';
import { icon, drawPiece } from './icons.js';
import { HEROES, ITEMS, TEAMS, RUNES, PINGS, U as UT, val } from '../core/data.js';
import { MAP, W, H, G } from '../core/map.js';
import { K, S } from '../core/sim.js';
import { R, xpToNext, control } from '../core/rules.js';
import { talentPending, canLearn, drainOf } from '../core/wire.js';
import { keyFor, keyName } from './records.js';

export const clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
// A chess clock face: whole seconds, then tenths near the flag.
export function face(t) {
  if (t <= 0) return '0:00.0';
  if (t < F.clockTenthsSec) { const d = Math.floor(t * 10); return `0:${String(Math.floor(d / 10)).padStart(2, '0')}.${d % 10}`; }
  return clock(Math.ceil(t - 1e-6));
}
const signed = n => `${n < 0 ? '−' : '+'}${+Math.abs(n).toFixed(1)}s`;
const WHY = { move: 'Move', pawns: 'Pawns', check: 'Check', rune: 'Rune', kill: 'Capture', tower: 'Tower', boss: 'Automaton', steal: 'Stolen' };
export function clockRules(inc) {
  const s = k => signed(inc * R.inc[k]);
  return `<ul class="incs"><li><b>${s('move')}</b> Land a gambit on an enemy champion</li><li><b>${s('pawns')}</b> Every ${R.pawnsPerInc} pawns you last-hit</li><li><b>${s('check')}</b> Give check</li><li><b>${s('rune')}</b> Take a rune</li><li><b>${s('kill')}</b> Capture a champion, and seize tempo</li><li><b>${s('tower')}</b> Topple a tower, and seize tempo</li><li><b>${s('boss')}</b> Dismantle the Automaton</li></ul>
  <p><b>Tempo.</b> After a capture or a fallen tower, and while you hold their King in check, your clock stops and theirs runs ${R.pressDrain === 2 ? 'twice' : R.pressDrain + '×'} as fast.</p>`;
}
const $ = (r, s) => r.querySelector(s);
const setText = (el, s) => { s = String(s); if (el._t !== s) { el._t = s; el.textContent = s; } };
const setW = (el, f) => { const s = `${(clamp(f, 0, 1) * 100).toFixed(1)}%`; if (el._w !== s) { el._w = s; el.style.width = s; } };
const tog = (el, c, on) => { if (el._c?.[c] !== !!on) { (el._c ||= {})[c] = !!on; el.classList.toggle(c, !!on); } };
const show = (el, on) => { if (el.hidden === !!on) el.hidden = !on; };
const TIER = ['#9fb4c8', '#8fd18a', '#6fb6ff', '#f0b44a'];

export function abilityTip(h, i, lvl = 1, rank = 1) {
  const d = HEROES[h];
  if (i === 4) return `<b>${d.gambit.name}</b><em>Gambit · ${d.gambit.charges} charges</em><p>${d.gambit.text}</p><p class="num">${d.gambit.dmg[0] + d.gambit.dmg[1] * (lvl - 1)} damage, +50% on a capture. Hitting a champion earns clock time.</p>`;
  const a = d.abilities[i], r = Math.max(1, rank);
  const amt = a.id === 'decree' ? `+${Math.round(val(a.dmg, r) * 100)}% attack speed` : ['outpost', 'castle'].includes(a.id) ? `${val(a.dmg, r)} shield` : a.id === 'blessing' ? `${val(a.dmg, r)} healing` : a.id === 'chain' ? `${val(a.dmg, r)} damage per hit` : `${val(a.dmg, r)} damage`;
  return `<b>${a.name}</b><em>${i === 3 ? 'Ultimate' : 'Ability'} · rank ${rank}/${i === 3 ? 2 : R.maxRank}</em><p>${a.text}</p><p class="num">${amt} · ${val(a.mana, r)} mana · ${+val(a.cd, r).toFixed(1)}s cooldown</p>`;
}

export class Hud {
  constructor(app) {
    this.app = app; this.el = document.getElementById('hud'); this.ov = document.getElementById('overlay'); this.cx = this.ov.getContext('2d');
    this.g = null; this.pingMode = 0;
  }
  resize() {
    const dpr = Math.min(2, devicePixelRatio || 1); this.dpr = dpr;
    this.ov.width = Math.round(innerWidth * dpr); this.ov.height = Math.round(innerHeight * dpr);
  }
  face(h, cls = '') { const d = HEROES[h.type], url = this.app.portraits?.get(d.key, h.team); return url ? `<img class="face ${cls}" src="${url}" alt="">` : `<span class="face glyph ${cls}" style="color:${d.color}">${icon(d.key)}</span>`; }

  mount(g) {
    this.g = g; this.t = 0; this.mt = 0; this.banners = []; this.bannerT = 0; this.gold = g.self.gold; this.pings = []; this.pingMode = 0; this.lag = 1; this.lagT = 0; this.lastHp = 1;
    const P = this.app.prefs, kb = a => `<kbd>${keyName(keyFor(P, a))}</kbd>`, d = g.def, v = g.v;
    const mine = v.heroes.filter(h => h.team === g.team), theirs = v.heroes.filter(h => h.team !== g.team);
    const chip = h => `<div class="chip ${h.slot === g.me ? 'me' : ''}" data-s="${h.slot}">${this.face(h)}<i class="hp"><b></b></i><span class="rs"></span><u></u></div>`;
    this.el.style.setProperty('--hero', d.color);
    this.el.style.setProperty('--ally', g.sc.pal.ally); this.el.style.setProperty('--foe', g.sc.pal.foe);
    this.el.innerHTML = `
    <div id="vignette"></div><div id="hurry"></div><div id="flyers"></div>
    <div id="top">
      <div class="side ally">${mine.map(chip).join('')}</div>
      <div id="scorebox">
        ${[0, 1].map(i => `${i ? `<div id="mid"><div class="kills"><b id="sc-a">0</b><i>–</i><b id="sc-b">0</b></div><small id="phase">${icon('bolt')}<span></span></small></div>` : ''}<div class="clk ${i ? 'foe' : 'ally'}" id="clk-${i ? 'b' : 'a'}"><i class="plunger"></i><span class="chead"><small class="who-c"></small><em class="cstate"></em></span><b class="digits" id="clock-${i ? 'b' : 'a'}">0:00</b><span class="cbar"><i></i></span><div class="pops"></div></div>`).join('')}
      </div>
      <div class="side foe">${theirs.map(chip).join('')}</div>
    </div>
    <div id="siege" hidden><div class="siege-h">${icon('king')}<b id="siege-t"></b><span id="siege-s"></span></div><div class="bar"><i id="siege-hp"></i><i id="siege-net"></i></div></div>
    <div id="corner">
      <button id="h-scores" class="ib" aria-label="Scoreboard" title="Scoreboard">${icon('board')}</button>
      <button id="h-ping" class="ib" aria-label="Ping" title="Ping">${icon('ping')}</button>
      <button id="h-menu" class="ib" aria-label="Menu" title="Menu">${icon('menu')}</button>
    </div>
    <div id="pingbar" hidden>${PINGS.map((p, i) => `<button data-p="${i}" id="ping-${i}">${p}</button>`).join('')}</div>
    <div id="net" hidden></div>
    <ol id="feed" aria-live="polite"></ol>
    <div id="guide" hidden><b id="guide-t"></b><span id="guide-s"></span><button id="guide-x" aria-label="Hide objectives">${icon('close')}</button></div>
    <div id="banner" aria-live="polite"><b></b><span></span></div>
    <div id="toasts" aria-live="polite"></div>
    <div id="caption" hidden></div>
    <div id="mapwrap"><canvas id="minimap" width="234" height="318" aria-label="Minimap"></canvas><button id="h-center" class="ib" hidden aria-label="Centre camera">${icon('target')}</button></div>
    <div id="talents" hidden></div>
    <div id="death" hidden><b id="death-t"></b><span id="death-s"></span><small>Your clock keeps running. Shop while you wait.</small></div>
    <button id="quick" hidden><span class="qi"></span><span class="qt"><small>Quick buy ${kb('buy')}</small><b></b></span><span class="qc"></span></button>
    <div id="stickzone" data-game-controls><div id="stick"><div id="knob"></div></div></div>
    <div id="dock">
      <div id="hero-card"><div class="pframe">${this.face(g.self)}<b id="lvl">1</b></div><div class="hinfo"><b>${d.name}</b><small id="kda">0 / 0 / 0</small><div class="xp"><i id="xp"></i></div></div></div>
      <div id="core">
        <div id="abils" data-game-controls>
          ${[0, 1, 2, 3, 4].map(i => `<div class="slotw s${i}"><button class="learn" id="learn-${i}" data-l="${i}" hidden aria-label="Upgrade">+</button><button class="ab ${i === 3 ? 'ult' : i === 4 ? 'gam' : ''}" id="ab-${i}" aria-label="${g.ability(i).name}">${icon(i === 4 ? 'g_' + d.key : d.abilities[i].id)}<i class="cd"></i><span class="cdt"></span>${kb(i === 4 ? 'gambit' : 'a' + i)}<span class="pips"></span>${i === 4 ? '<span class="chg"></span>' : ''}</button></div>`).join('')}
          <button id="atk" class="tch" aria-label="Attack">${icon('sword')}</button>
          <button id="atk2" class="tch" aria-label="Attack nearest pawn">${icon('pawn')}</button>
        </div>
        <div class="bars"><div class="bar hpb"><i class="lag" id="hp-lag"></i><i id="hp"></i><i id="hp-sh"></i><span id="hp-t"></span></div><div class="bar mpb"><i id="mp"></i><span id="mp-t"></span></div></div>
      </div>
      <div id="side-r">
        <div id="items">${Array.from({ length: R.maxItems }, (_, i) => `<button class="it" id="it-${i}" data-i="${i}" aria-label="Empty slot"></button>`).join('')}</div>
        <div class="row2"><button id="recall" class="mini" aria-label="Recall">${icon('recall')}<span>Recall</span>${kb('recall')}<i class="cd"></i></button><button id="shopbtn" class="mini gold" aria-label="Shop">${icon('coin')}<span id="gold">0</span>${kb('shop')}</button></div>
      </div>
    </div>
    <div id="cancel" hidden>${icon('close')}</div>
    <div id="buffs"></div>
    <section id="shop" class="plate" hidden aria-label="Shop"></section>
    <section id="scores" class="plate" hidden aria-label="Scoreboard"></section>
    <div id="tip" hidden></div>
    <div id="finale" hidden><b></b><span></span></div>`;
    const q = s => $(this.el, s); this.q = q;
    this.$ = {}; for (const n of this.el.querySelectorAll('[id]')) this.$[n.id] = n;
    const E = this.$, I = this.app.input;
    this.chips = [...this.el.querySelectorAll('.chip')].map(el => ({ el, s: +el.dataset.s, hp: q2(el, 'i b'), rs: q2(el, '.rs'), u: q2(el, 'u') }));
    for (const c of this.chips) c.el.onclick = () => { const h = v.heroes[c.s]; if (h.slot === g.me) g.center(); else if (!h.dead && (h.team === g.team || g.sc.ents.get(h.id)?.seen)) { if (g.self.dead) { g.follow = h.id; g.free = null; } else g.lookAt(h.x, h.z); } };
    this.abs = [0, 1, 2, 3, 4].map(i => { const el = E['ab-' + i]; I.bindAbility(el, i); this.tipOn(el, () => abilityTip(g.self.type, i, g.self.lvl, g.self.ranks[i])); return { el, cd: q2(el, '.cd'), t: q2(el, '.cdt'), pips: q2(el, '.pips'), chg: q2(el, '.chg'), learn: E['learn-' + i] }; });
    for (let i = 0; i < 3; i++) E['learn-' + i].onclick = () => { if (g.order({ t: 'learn', i })) g.sfx('select'); };
    I.bindStick(E.stickzone, E.stick, E.knob); I.bindAttack(E.atk, 'hero'); I.bindAttack(E.atk2, 'creep');
    this.its = [...this.el.querySelectorAll('.it')];
    this.its.forEach((el, i) => { el.onclick = () => { if (!E.shop.hidden && g.self.items[i] !== undefined) this.shopPick(g.self.items[i], i); else g.useItem(i); }; this.tipOn(el, () => { const it = ITEMS[g.self.items[i]]; return it ? `<b>${it.name}</b><p>${it.text}</p>` : ''; }); });
    const click = (el, f) => { el.onclick = e => { e.stopPropagation(); f(e); if (e.detail) el.blur(); }; };
    click(E.recall, () => g.recall()); click(E.shopbtn, () => this.shop()); click(E.quick, () => g.quickBuy());
    click(E['h-menu'], () => this.app.pause()); click(E['h-scores'], () => this.scores(E.scores.hidden)); click(E['h-center'], () => g.center());
    click(E['h-ping'], () => { if (this.pingMode) this.setPing(0); else show(E.pingbar, E.pingbar.hidden); });
    for (const b of E.pingbar.children) click(b, () => { const k = +b.dataset.p; show(E.pingbar, false); if (k === 1 || k === 2) { const p = g.pos; g.ping(k, p.x, p.z); } else { this.setPing(k + 1); this.toast('Choose a spot on the board or minimap'); } });
    click(E['guide-x'], () => this.app.skipGuide());
    this.tipOn(E.recall, () => `<b>Recall</b><p>Channel for ${R.recallChannelSec}s to return to your fountain. Hero and tower damage interrupts it.</p>`);
    this.clks = ['clk-a', 'clk-b'].map((id, i) => { const el = E[id]; return { el, team: i ? 1 - g.team : g.team, d: q2(el, '.digits'), bar: q2(el, '.cbar i'), st: q2(el, '.cstate'), pops: q2(el, '.pops'), who: q2(el, '.who-c') }; });
    setText(this.clks[0].who, 'You'); setText(this.clks[1].who, g.rival ? g.rival.name : TEAMS[1 - g.team].short);
    this.flyers = [];
    this.tipOn(E.scorebox, () => `<b>Blitz ${control(v.base[g.team], v.inc)}</b><em>Reach 0:00 and you lose on time</em>${clockRules(v.inc)}`);
    this.tipOn(E['hero-card'], () => `<b>${d.passive.name}</b><em>Passive</em><p>${d.passive.text}</p>`);
    // minimap
    const mm = E.minimap; let drag = false;
    const at = e => { const r = mm.getBoundingClientRect(); let x = (e.clientX - r.left) / r.width * W, z = (e.clientY - r.top) / r.height * H; if (g.team) { x = W - x; z = H - z; } return { x: clamp(x, 0, W), z: clamp(z, 0, H) }; };
    mm.onpointerdown = e => { e.preventDefault(); e.stopPropagation(); const p = at(e);
      if (this.pingMode || e.altKey) { g.ping(this.pingMode ? this.pingMode - 1 : 0, p.x, p.z); this.setPing(0); return; }
      if (e.button === 2) { g.moveTo(p.x, p.z, e.shiftKey); return; }
      drag = true; try { mm.setPointerCapture(e.pointerId); } catch { /* ignore */ } g.lookAt(p.x, p.z); };
    mm.onpointermove = e => { if (drag) { const p = at(e); g.lookAt(p.x, p.z); } };
    mm.onpointerup = mm.onpointercancel = () => { drag = false; };
    mm.oncontextmenu = e => e.preventDefault();
    this.mapBg = this.drawMapBg();
    this.el.hidden = false; this.el.classList.remove('ended');
    this.update(0, true);
  }
  unmount() { this.g = null; this.el.hidden = true; this.el.innerHTML = ''; for (const k of Object.keys(this.el.dataset)) delete this.el.dataset[k]; this.cx.setTransform(1, 0, 0, 1, 0, 0); this.cx.clearRect(0, 0, this.ov.width, this.ov.height); }

  tipOn(el, fn) {
    el.addEventListener('pointerenter', e => { if (e.pointerType !== 'mouse') return; const h = fn(); if (!h) return; const t = this.$.tip; t.innerHTML = h; t.hidden = false; const r = el.getBoundingClientRect(), tr = t.getBoundingClientRect(); t.style.left = `${clamp(r.left + r.width / 2 - tr.width / 2, 8, innerWidth - tr.width - 8)}px`; t.style.top = `${r.top - tr.height - 10 < 8 ? r.bottom + 10 : r.top - tr.height - 10}px`; });
    el.addEventListener('pointerleave', () => { if (this.$) this.$.tip.hidden = true; });
  }
  setPing(n) { this.pingMode = n; if (this.g) tog(this.$['h-ping'], 'on', n); }
  closeTransient() { if (!this.g) return false; const E = this.$; let any = false; for (const k of ['shop', 'scores', 'pingbar']) if (!E[k].hidden) { E[k].hidden = true; any = true; } return any; }
  aiming(on, hot) { const c = this.$?.cancel; if (!c) return; show(c, on); tog(c, 'hot', hot); }
  overCancel(x, y) { const r = this.$.cancel.getBoundingClientRect(); return r.width > 0 && Math.hypot(x - r.left - r.width / 2, y - r.top - r.height / 2) < r.width * 0.75; }
  nudge(i) { const el = i === 5 ? this.$.recall : this.abs[i]?.el; if (!el) return; el.classList.remove('nope'); void el.offsetWidth; el.classList.add('nope'); }
  fired(i) { const el = this.abs[i]?.el; if (!el) return; el.classList.remove('fired'); void el.offsetWidth; el.classList.add('fired'); }
  retrig(el, c) { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }
  pulse(i) { if (this.g) this.retrig(this.clks[i].el, 'beat'); }
  // Show time won or lost beside a clock.
  clockPop(i, n, kind, from) {
    if (!this.g) return;
    const C = this.clks[i], land = () => {
      if (!this.g || !C.el.isConnected) return;
      const last = C.pops.lastElementChild;
      if (last && last._k === kind && last._t > F.clockPopSec - 0.6) { last._n += n; last.firstChild.textContent = signed(last._n); }
      else {
        const p = document.createElement('span'); p.className = 'pop' + (n < 0 ? ' neg' : ''); p._k = kind; p._n = n; p._t = F.clockPopSec;
        p.innerHTML = `<b>${signed(n)}</b><small>${WHY[kind] || ''}</small>`; C.pops.append(p);
        while (C.pops.children.length > 2) C.pops.firstChild.remove();
      }
      this.retrig(C.el, n < 0 ? 'lost' : 'gain');
    };
    const p = from && F.on.clockFly && this.app.prefs.shake > 0 ? this.g.sc.toScreen(from.x, 1.5, from.z) : null;
    if (!p || !p.vis || p.x < 0 || p.y < 0 || p.x > innerWidth || p.y > innerHeight) { land(); return; }
    const r = C.el.getBoundingClientRect(), el = document.createElement('i'); el.className = 'flyer'; this.$.flyers.append(el);
    this.flyers.push({ el, x: p.x, y: p.y, tx: r.left + r.width / 2, ty: r.top + r.height / 2, t: 0, land });
  }
  drawClocks(dt) {
    const g = this.g, v = g.v;
    if (this.flyers.length) this.flyers = this.flyers.filter(f => {
      f.t += dt / F.clockFlySec; const k = Math.min(1, f.t), e = k * k * (3 - 2 * k);
      const x = f.x + (f.tx - f.x) * e + Math.sin(k * Math.PI) * -60, y = f.y + (f.ty - f.y) * e;
      f.el.style.transform = `translate(${x}px, ${y}px) scale(${1.3 - k * 0.6})`;
      if (k >= 1) { f.el.remove(); f.land(); return false; } return true;
    });
    for (const C of this.clks) {
      const t = g.over ? v.clock[C.team] : g.shownClock[C.team], rate = drainOf(v, C.team);
      setText(C.d, face(t)); setW(C.bar, t / Math.max(1, v.base[C.team]));
      const held = v.ticking && rate === 0, fast = rate > 1;
      tog(C.el, 'held', held); tog(C.el, 'fast', fast); tog(C.el, 'low', t <= v.troubleSec); tog(C.el, 'crit', t <= F.clockTickSec && t > 0); tog(C.el, 'flagged', v.clock[C.team] <= 0);
      setText(C.st, v.clock[C.team] <= 0 ? 'Flagged' : held ? 'Tempo' : fast ? (this.app.touch ? `×${R.pressDrain}` : `×${R.pressDrain} fast`) : '');
      for (const p of [...C.pops.children]) { p._t -= dt; if (p._t < 0.3) p.classList.add('out'); if (p._t <= 0) p.remove(); }
    }
  }
  hurt() { const v = this.$.vignette; v.classList.remove('hit'); void v.offsetWidth; v.classList.add('hit'); }

  toast(msg, kind = '') {
    if (!this.g) return; const box = this.$.toasts, last = box.lastElementChild;
    if (last && last.textContent === msg) last.remove();
    const d = document.createElement('div'); d.className = 'toast ' + kind; d.textContent = msg; box.append(d);
    while (box.children.length > 3) box.firstChild.remove();
    (this.timers ||= []).push({ el: d, t: F.toastSec + (msg.length > 40 ? 1.5 : 0) });
  }
  caption(s) { if (!this.g || !this.app.prefs.captions) return; setText(this.$.caption, s); show(this.$.caption, true); this.capT = 3; }
  banner(t, s = '', kind = '', dur = F.bannerSec) {
    if (!this.g || this.g.over) return;
    const b = { t, s, kind, dur };
    if (kind === 'check' || this.bannerT <= 0) { this.showBanner(b); return; }
    this.banners.push(b); if (this.banners.length > 2) this.banners.shift();
    this.bannerT = Math.min(this.bannerT, 1.3);
  }
  showBanner(b) { const el = this.$.banner; el.className = ''; void el.offsetWidth; el.className = 'on ' + b.kind; el.firstChild.textContent = b.t; el.lastChild.textContent = b.s; this.bannerT = b.dur; }
  feed(k, t, other) {
    const g = this.g, li = document.createElement('li'); li.className = t.team === g.team ? 'loss' : 'win';
    const who = (h, txt) => { const s = document.createElement('span'); s.className = h ? (h.team === g.team ? 'a' : 'f') : ''; s.innerHTML = h ? icon(HEROES[h.type].key) : icon('tower'); s.append(h ? g.name(h) : txt); return s; };
    li.append(who(k, other)); li.insertAdjacentHTML('beforeend', icon('sword', 'x')); li.append(who(t));
    this.$.feed.prepend(li); while (this.$.feed.children.length > 4) this.$.feed.lastChild.remove();
    (this.timers ||= []).push({ el: li, t: F.feedSec });
  }
  ping(h, k, x, z) { this.pings.push({ k, x, z, t: 0 }); }
  finale(won, reason) {
    const E = this.$; this.closeTransient(); E.tip.hidden = true; this.el.classList.add('ended');
    const g = this.g, foe = g.rival ? g.rival.name : `The ${TEAMS[1 - g.team].name}`, left = face(g.v.clock[g.team]);
    E.finale.className = (won ? 'won' : 'lost') + (reason === 'time' ? ' flag' : '');
    E.finale.firstChild.textContent = reason === 'mate' ? 'Checkmate' : won ? 'Flagged!' : 'Out of time';
    E.finale.lastChild.textContent = reason === 'mate' ? (won ? `Victory with ${left} on the clock` : `${foe} prevails`) : won ? `${g.rival ? g.rival.name + '’s' : 'Their'} flag has fallen. You win on time` : 'Your flag has fallen';
    E.finale.hidden = false; this.drawClocks(0);
  }

  // ------------------------------------------------------------ shop
  shop(on = this.$.shop.hidden) {
    const el = this.$.shop; if (!this.g) return;
    show(el, on); this.$.tip.hidden = true; if (!on) return;
    this.$.scores.hidden = true; this.g.sfx('click');
    const rec = new Set(this.g.def.items);
    const card = it => `<button class="ware ${rec.has(it.id) ? 'rec' : ''}" id="buy-${it.id}" data-i="${it.i}" style="--tc:${TIER[it.tier]}">${icon(it.id)}<span>${it.name}</span><b>${it.cost}</b></button>`;
    el.innerHTML = `<header><h2>${icon('shop')} Royal Armoury</h2><span class="goldc">${icon('coin')}<b id="shop-gold"></b></span><button class="ib" id="shop-x" aria-label="Close shop">${icon('close')}</button></header>
      <div class="shop-body"><div class="wares scroll">${[['Recommended for ' + this.g.def.name, it => rec.has(it.id)], ['Provisions & basics', it => !rec.has(it.id) && it.tier <= 1], ['Greater works', it => !rec.has(it.id) && it.tier === 2], ['Masterworks', it => !rec.has(it.id) && it.tier === 3]].map(([n, f]) => `<h3>${n}</h3><div class="grid">${ITEMS.filter(f).map(card).join('')}</div>`).join('')}</div>
      <aside id="ware-info"></aside></div>
      <footer><label><input type="checkbox" id="autobuy" ${this.g.self.autoBuy ? 'checked' : ''}> Buy recommended items automatically</label><span class="fine">Delivered anywhere. ${this.app.touch ? '' : 'Double-click or right-click to buy at once.'}</span></footer>`;
    $(el, '#shop-x').onclick = () => this.shop(false);
    $(el, '#autobuy').onchange = e => { this.g.order({ t: 'autobuy', i: e.target.checked ? 1 : 0 }); this.app.prefs.autoBuy = e.target.checked; this.app.save(); };
    for (const b of el.querySelectorAll('.ware')) {
      b.onclick = () => this.shopPick(+b.dataset.i);
      b.ondblclick = () => this.purchase(+b.dataset.i);
      b.oncontextmenu = e => { e.preventDefault(); this.purchase(+b.dataset.i); };
    }
    const r = this.g.recommend(); this.shopPick(r >= 0 ? r : 0);
  }
  shopPick(i, slot) {
    const g = this.g, it = ITEMS[i], box = $(this.$.shop, '#ware-info'); if (!box) return;
    const at = g.self.items.indexOf(i);
    this.sel = i; this.selSlot = slot ?? (!it.consumable && at >= 0 ? at : undefined);
    const owned = this.selSlot !== undefined;
    for (const b of this.$.shop.querySelectorAll('.ware')) b.classList.toggle('sel', +b.dataset.i === i);
    box.style.setProperty('--tc', TIER[it.tier]);
    box.innerHTML = `<div class="big">${icon(it.id)}</div><h3>${it.name}</h3><p>${it.text}</p>${owned ? `<button class="btn" id="sell">Sell for ${Math.round(it.cost * R.sellRefund)}</button>` : ''}${!owned || it.consumable ? `<button class="btn primary" id="buy">Buy · ${it.cost}</button>` : ''}`;
    const b = $(box, '#buy'), s = $(box, '#sell');
    if (b) b.onclick = () => this.purchase(i);
    if (s) s.onclick = () => { if (g.order({ t: 'sell', i: this.selSlot })) { g.owned.delete(i); this.after = i; } };
    this.shopSync();
  }
  purchase(i) { const g = this.g; if (!g.buy(i)) return; const n = g.recommend(); this.after = ITEMS[i].consumable || n < 0 ? i : n; }
  shopSync() {
    const g = this.g, h = g.self, el = this.$.shop; if (el.hidden) return;
    setText($(el, '#shop-gold'), h.gold);
    for (const b of el.querySelectorAll('.ware')) { const it = ITEMS[+b.dataset.i], own = !it.consumable && h.items.includes(it.i); tog(b, 'own', own); tog(b, 'poor', !own && h.gold < it.cost); }
    const b = $(el, '#buy'); if (b) tog(b, 'poor', h.gold < ITEMS[this.sel].cost);
  }

  scores(on) {
    if (!this.g) return; const el = this.$.scores; show(el, on); if (on) { this.$.shop.hidden = true; this.drawScores(); }
  }
  drawScores() { const g = this.g, v = g.v, r = g.rival; this.$.scores.innerHTML = `<div class="sc-head"><b>${icon('bolt')} Blitz ${control(v.base[g.team], v.inc)}</b><span>${r ? `Rival ${r.i + 1} of 8 · ${r.name} (${r.rating}) · ${r.twist}: ${r.rule}` : `${clock(v.t)} played`}</span></div>` + scoreTable(g, this) + `<div class="sc-rules">${clockRules(v.inc)}</div>`; this.$.scores.onclick = () => this.scores(false); }

  // ------------------------------------------------------------ per frame
  update(dt, force) {
    const g = this.g; if (!g) return;
    const E = this.$, h = g.self, v = g.v;
    if (this.timers) this.timers = this.timers.filter(t => { t.t -= dt; if (t.t < 0.4) t.el.classList.add('out'); if (t.t <= 0) { t.el.remove(); return false; } return true; });
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) { const n = this.banners.shift(); if (n) this.showBanner(n); else E.banner.className = ''; } }
    if (this.capT > 0 && (this.capT -= dt) <= 0) show(E.caption, false);
    for (const p of this.pings) p.t += dt; this.pings = this.pings.filter(p => p.t < 3);
    // bars every frame
    const f = h.dead ? 0 : h.hp / h.max;
    if (f < this.lastHp - 0.002) this.lagT = F.barLagDelaySec; if (f > this.lag) this.lag = f; this.lastHp = f;
    if ((this.lagT -= dt) <= 0) this.lag = Math.max(f, this.lag - dt * F.barLagPerSec);
    setW(E.hp, f); setW(E['hp-lag'], this.lag); setW(E.mp, h.mana / h.maxMana);
    const sh = Math.min(h.shield / h.max, 1); setW(E['hp-sh'], sh); E['hp-sh'].style.left = `${Math.min(f, 1 - sh) * 100}%`;
    this.gold += (h.gold - this.gold) * damp(F.goldRollK, dt); if (Math.abs(h.gold - this.gold) < 1 || h.gold < this.gold) this.gold = h.gold;
    // cooldowns
    const d = g.def;
    for (let i = 0; i < 4; i++) {
      const A = this.abs[i], a = d.abilities[i], r = h.ranks[i], cd = h.cds[i], max = val(a.cd, r) * (1 - h.cdr);
      const p = r && cd > 0 ? Math.round(clamp(cd / max, 0, 1) * 200) / 2 : 0;
      if (A.p !== p) { A.p = p; A.cd.style.setProperty('--p', p + '%'); }
      setText(A.t, !r ? '' : cd > 0 ? (cd < 1 ? cd.toFixed(1) : Math.ceil(cd)) : '');
    }
    { const A = this.abs[4], p = h.charges < h.maxCharges ? Math.round((1 - h.charge) * 100) : 0; if (A.p !== p) { A.p = p; A.cd.style.setProperty('--p', p + '%'); } tog(A.el, 'part', h.charges > 0); }
    this.drawClocks(dt);
    this.mt -= dt; if (this.mt <= 0 || force) { this.mt = 1 / F.minimapHz; this.drawMap(); }
    this.t -= dt; if (this.t > 0 && !force) return; this.t = 1 / F.hudHz;

    setText(E['hp-t'], `${Math.ceil(h.hp)}${h.shield ? ' +' + h.shield : ''} / ${h.max}`); setText(E['mp-t'], `${h.mana} / ${h.maxMana}`);
    setText(E.gold, Math.round(this.gold)); setText(E.lvl, h.lvl); setText(E.kda, `${h.kills} / ${h.deaths} / ${h.assists} · ${h.lh} ${h.lh === 1 ? 'pawn' : 'pawns'}`);
    setW(E.xp, h.lvl >= R.maxLevel ? 1 : h.xp / xpToNext(h.lvl));
    setText(E['sc-a'], v.score[g.team]); setText(E['sc-b'], v.score[1 - g.team]);
    const ek = v.kings[1 - g.team], mk = v.kings[g.team];
    setText(E.phase.lastChild, v.sudden ? 'Sudden death' : v.trouble ? 'Time trouble' : control(v.base[g.team], v.inc));
    tog(E.scorebox, 'late', v.trouble || v.sudden);
    tog(E.hurry, 'on', !g.over && v.clock[g.team] <= F.clockWarnSec);
    for (const c of this.chips) { const o = v.heroes[c.s]; setW(c.hp, o.dead ? 0 : o.hp / o.max); tog(c.el, 'dead', o.dead); setText(c.rs, o.dead ? Math.ceil(o.respawn) : ''); tog(c.u, 'on', o.ranks[3] > 0 && o.cds[3] <= 0 && !o.dead); tog(c.el, 'human', !o.bot && o.slot !== g.me); }
    for (let i = 0; i < 4; i++) {
      const A = this.abs[i], a = d.abilities[i], r = h.ranks[i];
      tog(A.el, 'locked', !r); tog(A.el, 'cool', h.cds[i] > 0); tog(A.el, 'nomana', r > 0 && h.mana < val(a.mana, r)); tog(A.el, 'aiming', g.aim?.i === i);
      tog(A.el, 'ready', i === 3 && r > 0 && h.cds[i] <= 0);
      if (A.r !== r) { A.r = r; const n = i === 3 ? 2 : R.maxRank; A.pips.innerHTML = r || i < 3 ? Array.from({ length: n }, (_, k) => `<i class="${k < r ? 'on' : ''}"></i>`).join('') : `<em>Lv ${R.ultLevel}</em>`; }
      show(A.learn, !h.auto && canLearn(h, i));
    }
    { const A = this.abs[4]; setText(A.chg, h.charges); tog(A.el, 'cool', h.charges < 1); tog(A.el, 'aiming', g.aim?.i === 4); }
    // items
    const key = h.items.join();
    if (key !== this.itemKey || force) {
      this.itemKey = key; let n = 0;
      this.its.forEach((el, i) => { const it = ITEMS[h.items[i]]; el.className = 'it' + (it ? ' full' : '') + (it?.active ? ' act' : ''); el._c = null; el.style.setProperty('--tc', it ? TIER[it.tier] : 'transparent'); el.innerHTML = it ? `${icon(it.id)}<span class="cdt"></span>${it.active && n < 3 ? `<kbd>${keyName(keyFor(this.app.prefs, 'i' + n++))}</kbd>` : ''}` : ''; el.setAttribute('aria-label', it ? it.name : 'Empty slot'); });
      if (this.after !== undefined && !E.shop.hidden) { const a = this.after; this.after = undefined; this.shopPick(a); }
    }
    this.its.forEach((el, i) => { const c = el.querySelector('.cdt'); if (c) { setText(c, h.itemCd[i] > 0 ? h.itemCd[i] : ''); tog(el, 'cool', h.itemCd[i] > 0); } });
    tog(E.recall, 'cool', h.recallCd > 0); setText(E.recall.querySelector('span'), h.recall > 0 ? h.recall.toFixed(1) : h.recallCd > 0 ? Math.ceil(h.recallCd) + 's' : 'Recall');
    // quick buy
    const rec = g.recommend(), can = rec >= 0 && h.gold >= ITEMS[rec].cost && !h.autoBuy && !g.over;
    show(E.quick, can);
    if (can && E.quick._i !== rec) { E.quick._i = rec; const it = ITEMS[rec]; E.quick.style.setProperty('--tc', TIER[it.tier]); q2(E.quick, '.qi').innerHTML = icon(it.id); setText(q2(E.quick, 'b'), it.name); setText(q2(E.quick, '.qc'), it.cost); }
    // talents
    const tp = talentPending(h);
    show(E.talents, tp >= 0 && !g.over);
    if (tp >= 0 && E.talents._k !== tp + d.key) {
      E.talents._k = tp + d.key;
      E.talents.innerHTML = `<h3>Choose a talent</h3><div>${d.talents[tp].map((t, i) => `<button id="tal-${i}"><b>${t.name}</b><span>${t.text}</span></button>`).join('')}</div>`;
      [0, 1].forEach(i => { q2(E.talents, '#tal-' + i).onclick = () => { if (g.order({ t: 'talent', i })) { g.sfx('powerup'); E.talents.hidden = true; E.talents._done = this.g.clock; } }; });
    }
    if (tp >= 0 && g.clock - (E.talents._done ?? -9) < 1) E.talents.hidden = true;
    // death, low health
    show(E.death, h.dead && !g.over); if (h.dead) { setText(E['death-t'], `Returning in ${Math.ceil(h.respawn)}`); setText(E['death-s'], g.deathBy ? `Taken by ${g.deathBy}` : ''); }
    tog(this.el, 'dead', h.dead); tog(E.vignette, 'low', !h.dead && f < F.lowHpFrac);
    show(E['h-center'], !!g.free);
    // buffs
    const bf = [[S.promo, 'Promoted'], [S.fury, 'Fury'], [S.renew, 'Renewal'], [S.haste, 'Haste'], [S.aegis, 'Immortal Aegis'], [S.boss, 'Automaton core'], [S.immune, 'Unyielding'], [S.stun, 'Stunned'], [S.root, 'Pinned']].filter(([b]) => h.st & b).map(x => x[1]).join('|');
    if (bf !== E.buffs._k) { E.buffs._k = bf; E.buffs.innerHTML = bf ? bf.split('|').map(s => `<span class="${/Stun|Pin/.test(s) ? 'bad' : ''}">${s}</span>`).join('') : ''; }
    // siege meter
    const near = k => k.exposed && (k.check || k.net > 0 || Math.hypot(k.x - h.x, k.z - h.z) < 14);
    const sk = near(mk) && (mk.check || mk.net > 0) ? mk : near(ek) ? ek : near(mk) ? mk : null;
    show(E.siege, !!sk && !g.over);
    if (sk) {
      const mineK = sk === mk; tog(E.siege, 'mine', mineK); tog(E.siege, 'check', sk.check);
      setText(E['siege-t'], sk.net > 0.05 ? (mineK ? 'Your King is trapped' : 'Mating net') : sk.check ? (mineK ? 'Your King is in check' : 'Check!') : mineK ? 'Defend your King' : 'Besiege the King');
      setText(E['siege-s'], sk.check ? `${sk.escapes} escape${sk.escapes === 1 ? '' : 's'}` : mineK ? `${Math.ceil(sk.hp / sk.max * 100)}%` : 'Stand on a gold square to give check');
      setW(E['siege-hp'], sk.hp / sk.max); setW(E['siege-net'], sk.net);
    }
    // network
    const net = this.app.netStatus?.(g) || ''; show(E.net, !!net); setText(E.net, net);
    if (!E.shop.hidden) this.shopSync();
    if (!E.scores.hidden && (this.scT = (this.scT || 0) - 1) <= 0) { this.scT = 6; this.drawScores(); }
    // guide
    const gd = g.guide?.current();
    show(E.guide, !!gd && !g.over && E.shop.hidden); if (gd) { setText(E['guide-t'], gd.t); setText(E['guide-s'], gd.s); }
    // machine-readable state for automated checks
    const D = this.el.dataset, st = { t: Math.floor(v.t), hp: Math.ceil(h.hp), maxhp: h.max, mana: h.mana, gold: h.gold, lvl: h.lvl, items: h.items.length, charges: h.charges, moves: g.stats.moves, casts: g.stats.casts, gambits: g.stats.gambits, buys: g.stats.buys, attacks: g.stats.attacks, kills: v.score[0] + v.score[1], dead: h.dead ? 1 : 0, over: g.over ? 1 : 0, online: g.s.online ? 1 : 0, humans: v.heroes.filter(o => !o.bot).length, hero: h.type, team: g.team, talents: h.talents, x: g.pos.x.toFixed(1), z: g.pos.z.toFixed(1), ca: v.clock[g.team].toFixed(1), cb: v.clock[1 - g.team].toFixed(1), cap: Math.max(v.base[0], v.base[1]), stage: v.stage, banked: v.banked[g.team], tempo: v.tempo < 0 ? 0 : v.tempo === g.team ? 1 : 2 };
    for (const k in st) { const s = String(st[k]); if (D[k] !== s) D[k] = s; }
  }

  // ------------------------------------------------------------ minimap
  drawMapBg() {
    const c = document.createElement('canvas'), s = 6; c.width = W * s; c.height = H * s; const x = c.getContext('2d');
    const flip = this.g.team === 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = j * W + i, gk = MAP.ground[k], south = j > H / 2, chk = (i + j) & 1;
      let col;
      if (MAP.wall[k]) col = south ? '#1f3320' : '#241a2c';
      else if (gk === G.base || gk === G.fountain) col = south ? (chk ? '#6f6a5c' : '#7a7464') : (chk ? '#4a4458' : '#524c62');
      else if (gk === G.river) col = '#2c6a8a'; else if (gk === G.pit) col = '#8a6a3a';
      else if (gk === G.court) col = south ? (chk ? '#3d63b0' : '#c9d4ea') : (chk ? '#a8324a' : '#d8b8c0');
      else if (gk === G.lane || gk === G.base || gk === G.bridge || gk === G.fountain) col = south ? (chk ? '#8d8672' : '#a59d86') : (chk ? '#5d566c' : '#6e6780');
      else col = south ? '#4a6a38' : '#43364e';
      x.fillStyle = col; x.fillRect((flip ? W - 1 - i : i) * s, (flip ? H - 1 - j : j) * s, s, s);
    }
    x.filter = 'blur(1.5px)'; x.drawImage(c, 0, 0); x.filter = 'none';
    return c;
  }
  drawMap() {
    const g = this.g, cv = this.$.minimap, c = cv.getContext('2d'), s = cv.width / W, v = g.v, pal = g.sc.pal, flip = g.team === 1;
    const X = x => (flip ? W - x : x) * s, Y = z => (flip ? H - z : z) * s;
    c.drawImage(this.mapBg, 0, 0, cv.width, cv.height);
    if (g.sc.fogOn) { c.fillStyle = 'rgba(5,8,20,.38)'; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) if (!g.sc.visT[j * W + i]) c.fillRect(X(i + (flip ? 1 : 0)), Y(j + (flip ? 1 : 0)), s, s); }
    v.runes.forEach((k, i) => { if (k < 0) return; const r = MAP.runes[i]; c.fillStyle = RUNES[k].color; c.beginPath(); c.arc(X(r.x), Y(r.z), 6, 0, 7); c.fill(); c.strokeStyle = '#000'; c.lineWidth = 2; c.stroke(); });
    for (const u of v.creeps.values()) {
      if (u.type === UT.boss) { c.fillStyle = pal.neutral; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, r = i % 2 ? 7 : 10; c.lineTo(X(u.x) + Math.cos(a) * r, Y(u.z) + Math.sin(a) * r); } c.fill(); c.stroke(); continue; }
      if (u.team !== g.team && !g.sc.visible(u.x, u.z)) continue;
      c.fillStyle = u.team === 2 ? pal.neutral : u.team === g.team ? pal.ally : pal.foe;
      if (u.team === g.team || u.team === 2) { c.beginPath(); c.arc(X(u.x), Y(u.z), 2.6, 0, 7); c.fill(); } else c.fillRect(X(u.x) - 2.5, Y(u.z) - 2.5, 5, 5);
    }
    for (const t of v.towers) { if (t.dead) continue; const x = X(t.x), y = Y(t.z); c.fillStyle = t.team === g.team ? pal.ally : pal.foe; c.strokeStyle = '#0b0a10'; c.lineWidth = 2.5; c.beginPath(); if (t.team === g.team) c.rect(x - 5, y - 5, 10, 10); else { c.moveTo(x, y - 7); c.lineTo(x + 7, y); c.lineTo(x, y + 7); c.lineTo(x - 7, y); c.closePath(); } c.stroke(); c.fill(); }
    for (const k of v.kings) drawPiece(c, 'king', X(k.x), Y(k.z), 22, k.check && Math.floor(g.clock * 4) % 2 ? '#fff' : k.team === g.team ? pal.ally : pal.foe, '#000');
    for (const p of this.pings) { c.strokeStyle = [pal.foe, '#ffd34d', pal.ally, '#7dffa0'][p.k]; c.lineWidth = 3; c.beginPath(); c.arc(X(p.x), Y(p.z), 6 + (p.t * 20) % 18, 0, 7); c.stroke(); }
    const wp = g.guide?.current()?.at; if (wp) { c.strokeStyle = '#ffe08a'; c.lineWidth = 2.5; c.beginPath(); c.arc(X(wp.x), Y(wp.z), 8 + Math.sin(g.clock * 6) * 3, 0, 7); c.stroke(); }
    // view box
    const sc = g.sc, a = sc.toGround(0, innerHeight * 0.1), b = sc.toGround(innerWidth, innerHeight);
    c.strokeStyle = 'rgba(255,255,255,.75)'; c.lineWidth = 1.5; c.strokeRect(Math.min(X(a.x), X(b.x)), Math.min(Y(a.z), Y(b.z)), Math.abs(X(b.x) - X(a.x)), Math.abs(Y(b.z) - Y(a.z)));
    for (const h of [...v.heroes].sort((p, q) => (p.slot === g.me) - (q.slot === g.me))) {
      if (h.dead) continue; const e = sc.ents.get(h.id); if (h.team !== g.team && !(e ? sc.isSeen(e) : true)) continue;
      const me = h.slot === g.me, x = X(e ? e.x : h.x), y = Y(e ? e.z : h.z), r = me ? 11 : 9;
      c.fillStyle = '#14111c'; c.strokeStyle = me ? pal.self : h.team === g.team ? pal.ally : pal.foe; c.lineWidth = me ? 3.5 : 2.5;
      c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
      drawPiece(c, HEROES[h.type].key, x, y, r * 1.45, h.team ? '#ffb0b8' : '#fff6e0');
    }
  }

  // ------------------------------------------------------------ overlay
  clearOverlay() { this.cx.setTransform(1, 0, 0, 1, 0, 0); this.cx.clearRect(0, 0, this.ov.width, this.ov.height); }
  drawOverlay() {
    const g = this.g, c = this.cx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, this.ov.width, this.ov.height);
    if (!g || g.meta.clean) return;
    const sc = g.sc, pal = sc.pal, ui = (this.app.prefs.ui || 1) * clamp(Math.min(innerWidth, innerHeight) / 800, 0.8, 1.25), p = {};
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    if (g.over && g.endT > 0.5) return;
    const me = g.self, list = [];
    for (const e of sc.ents.values()) {
      if (e.o.dead || !e.seen || e.o.st & S.gone || e.top === undefined) continue;
      sc.toScreen(e.x, e.top + 0.35, e.z, p);
      if (!p.vis || p.x < -60 || p.y < -30 || p.x > innerWidth + 60 || p.y > innerHeight + 30) continue;
      list.push([e, p.x, p.y]);
    }
    list.sort((a, b) => (a[0].k === K.hero) - (b[0].k === K.hero) || a[2] - b[2]);
    const font = (w, s, f = 'Alegreya Sans, sans-serif') => { c.font = `${w} ${Math.round(s * ui)}px ${f}`; };
    const label = (s, x, y, col, lw = 3.5) => { c.lineWidth = lw; c.strokeStyle = 'rgba(10,8,14,.9)'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); };
    for (const [e, x, y] of list) {
      const o = e.o, ally = o.team === g.team, self = o === me, col = self ? pal.self : o.team === 2 ? pal.neutral : ally ? pal.ally : pal.foe;
      if (e.k === K.creep || (e.k === K.neutral && o.type !== UT.boss)) {
        const exec = !ally && e.k === K.creep && o.hp <= me.atk && !me.dead && Math.hypot(o.x - me.x, o.z - me.z) < 9;
        if (e.hp >= 0.999 && !exec && sc.ui.target !== o.id) continue;
        const w = 34 * ui, h = 4.5 * ui;
        c.fillStyle = 'rgba(10,8,14,.8)'; c.fillRect(x - w / 2 - 1, y - 1, w + 2, h + 2);
        c.fillStyle = exec ? '#ffe14a' : col; c.fillRect(x - w / 2, y, w * e.hp, h);
        if (exec) { c.beginPath(); c.moveTo(x, y - 3); c.lineTo(x - 5, y - 10); c.lineTo(x + 5, y - 10); c.fill(); }
        continue;
      }
      if (e.k >= K.tower || o.type === UT.boss) {
        if (o.ward && e.k === K.tower) continue;
        const w = (e.k === K.tower ? 70 : 110) * ui, h = 8 * ui;
        if (o.ward) { font(700, 12); label('WARDED', x, y, '#cfd6e6'); continue; }
        c.fillStyle = 'rgba(10,8,14,.85)'; c.fillRect(x - w / 2 - 2, y - 2, w + 4, h + 4);
        c.fillStyle = '#fff3'; c.fillRect(x - w / 2, y, w * e.lag, h); c.fillStyle = col; c.fillRect(x - w / 2, y, w * e.hp, h);
        c.fillStyle = '#0006'; for (let i = 1; i < 5; i++) c.fillRect(x - w / 2 + w * i / 5, y, 1, h);
        if (e.k !== K.tower) { font(700, 13, 'Cinzel, serif'); label(e.k === K.king ? (o.check ? 'CHECK' : `${TEAMS[o.team].short} King`) : 'The Automaton', x, y - 11 * ui, o.check ? '#ff6a5a' : '#f3e6c8'); }
        if (o.net > 0) { c.fillStyle = '#ffcf40'; c.fillRect(x - w / 2, y + h + 3, w * o.net, 4); }
        continue;
      }
      // hero plate
      const w = (self ? 78 : 68) * ui, h = (self ? 9 : 8) * ui, x0 = x - w / 2;
      c.fillStyle = 'rgba(12,10,18,.88)'; c.beginPath(); c.roundRect ? c.roundRect(x0 - 2, y - 2, w + 4, h + 9 * ui, 3) : c.rect(x0 - 2, y - 2, w + 4, h + 9); c.fill();
      c.fillStyle = 'rgba(255,240,220,.75)'; c.fillRect(x0, y, w * e.lag, h);
      const tot = Math.max(o.max, o.hp + o.shield), hw = w * o.hp / tot;
      c.fillStyle = col; c.fillRect(x0, y, hw, h);
      if (!ally) { c.fillStyle = 'rgba(0,0,0,.28)'; for (let i = 0; i < hw - 4; i += 8) c.fillRect(x0 + i, y, 3, h); } // hatched so foes read without colour
      if (o.shield > 0) { c.fillStyle = '#f4f4ff'; c.fillRect(x0 + hw, y, w * o.shield / tot, h); }
      c.fillStyle = 'rgba(0,0,0,.45)'; for (let i = 250; i < tot; i += 250) c.fillRect(x0 + w * i / tot, y, 1, i % 1000 ? h * 0.5 : h);
      c.fillStyle = '#5b8cff'; c.fillRect(x0, y + h + 1.5, w * o.mana / o.maxMana, 3 * ui);
      const bx = x0 - 9 * ui, by = y + h / 2 + 2;
      c.fillStyle = '#17131f'; c.strokeStyle = col; c.lineWidth = 2; c.beginPath();
      if (ally) c.arc(bx, by, 10 * ui, 0, 7); else { const r = 12 * ui; c.moveTo(bx, by - r); c.lineTo(bx + r, by); c.lineTo(bx, by + r); c.lineTo(bx - r, by); c.closePath(); }
      c.fill(); c.stroke();
      font(800, 12); c.fillStyle = '#fff'; c.fillText(o.lvl, bx, by + 1);
      if (!self) { font(700, 13); label(g.name(o), x, y - 10 * ui, !o.bot ? '#ffe08a' : ally ? '#d6ecff' : '#ffd6d6'); }
      const stt = o.st & S.stun ? 'STUNNED' : o.st & S.root ? 'PINNED' : o.recall > 0 ? 'RECALLING' : '';
      if (stt) { font(800, 11); label(stt, x, y - (self ? 10 : 24) * ui, '#ffd34d'); }
      if (self && o.recall > 0) { c.fillStyle = '#000a'; c.fillRect(x0, y + h + 10, w, 5); c.fillStyle = '#8fd0ff'; c.fillRect(x0, y + h + 10, w * (1 - o.recall / R.recallChannelSec), 5); }
    }
    // floating text
    for (const t of sc.texts) {
      if (t.kind === 'dmg' && !this.app.prefs.numbers) continue;
      const u = t.t / t.life; sc.toScreen(t.x, t.y, t.z, p); if (!p.vis) continue;
      const pop = t.t < 0.12 ? 1.5 - t.t / 0.12 * 0.5 : 1, rise = (1 - (1 - u) ** 2) * (t.kind === 'call' ? 18 : 38);
      c.globalAlpha = clamp((1 - u) * 3, 0, 1);
      if (t.kind === 'call') font(700, 17 * t.size * pop, 'Cinzel, serif'); else font(800, 17 * t.size * pop);
      if (t.kind === 'time') {
        const w = c.measureText(t.s).width, r = 6 * ui * t.size, x = p.x - w / 2 - r - 3, y = p.y - rise;
        c.beginPath(); c.arc(x, y, r, 0, 7); c.moveTo(x, y - r * 0.6); c.lineTo(x, y); c.lineTo(x + r * 0.5, y + r * 0.3);
        c.lineWidth = 5; c.strokeStyle = 'rgba(10,8,14,.9)'; c.stroke(); c.lineWidth = 2.2; c.strokeStyle = t.col; c.stroke();
      }
      label(t.kind === 'gold' ? '◆ ' + t.s : t.s, p.x, p.y - rise, t.col, 4);
    }
    c.globalAlpha = 1;
    // waypoint arrow toward the objective
    const wp = g.guide?.current()?.at;
    if (wp && !me.dead && Math.hypot(wp.x - me.x, wp.z - me.z) > 5) {
      sc.toScreen(wp.x, 0, wp.z, p);
      const m = 70, inside = p.vis && p.x > m && p.y > m + 40 && p.x < innerWidth - m && p.y < innerHeight - 170;
      if (inside) { const b = Math.sin(g.clock * 5) * 6; c.fillStyle = '#ffd86a'; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.moveTo(p.x, p.y - 20 + b); c.lineTo(p.x - 12, p.y - 40 + b); c.lineTo(p.x + 12, p.y - 40 + b); c.closePath(); c.stroke(); c.fill(); }
      else {
        const e = sc.ents.get(me.id); if (!e) return;
        const o = sc.toScreen(e.x, 0, e.z), n = sc.toScreen(e.x + (wp.x - e.x) * 0.05, 0, e.z + (wp.z - e.z) * 0.05);
        const a = Math.atan2(n.y - o.y, n.x - o.x), r = 95 * ui + Math.sin(g.clock * 5) * 5;
        c.save(); c.translate(o.x + Math.cos(a) * r, o.y + Math.sin(a) * r * 0.8); c.rotate(a);
        c.fillStyle = '#ffd86a'; c.strokeStyle = 'rgba(0,0,0,.8)'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, -12); c.lineTo(-3, 0); c.lineTo(-8, 12); c.closePath(); c.stroke(); c.fill(); c.restore();
      }
    }
  }
}
function q2(r, s) { return r.querySelector(s); }
const esc = s => String(s).replace(/[&<>"']/g, ch => `&#${ch.charCodeAt(0)};`);
export function scoreTable(g, hud) {
  const v = g.v, fin = v.final;
  const team = t => `<table class="st ${t === g.team ? 'ally' : 'foe'}"><thead><tr><th>${t !== g.team && g.rival ? g.rival.name + '’s court' : TEAMS[t].name} · ${v.score[t]}</th><th>Lv</th><th>K / D / A</th><th class="hm">Pawns</th><th class="hm">${fin ? 'Time won' : 'Gold'}</th><th>Items</th></tr></thead><tbody>${v.heroes.filter(h => h.team === t).map(h => `<tr class="${h.slot === g.me ? 'me' : ''}"><td><span class="who">${hud.face(h)}<span><b>${esc(g.name(h))}</b><small>${HEROES[h.type].name}${h.bot ? ' · bot' : ''}</small></span></span></td><td>${h.lvl}</td><td>${h.kills} / ${h.deaths} / ${h.assists}</td><td class="hm">${h.lh}</td><td class="hm">${fin ? `+${fin.st[h.slot][4] || 0}s` : h.earned.toLocaleString('en-US')}</td><td><span class="its">${h.items.map(i => `<i style="color:${TIER[ITEMS[i].tier]}" title="${ITEMS[i].name}">${icon(ITEMS[i].id)}</i>`).join('')}</span></td></tr>`).join('')}</tbody></table>`;
  return team(g.team) + team(1 - g.team);
}
