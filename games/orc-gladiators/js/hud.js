// Frames, action bar, nameplates, combat text and the between-wave panels.
import { T } from './tuning.js';
import { CLASSES, BUFFS, SKILLS, FOES, WAVES, BOONS, RARITY, TRINKETS, SCROLLS, UPGRADES, MAX_RANK, TALENT_LEVELS, MAX_LEVEL, xpFor, tierOf } from './data.js';
import { needsTarget, SLOT } from './sim.js';
import { icon, iconImg } from './icons.js';
import { clamp, dist } from './util.js';

export const $ = id => document.getElementById(id);
export const fmt = n => Math.round(n).toLocaleString('en-US');
const short = n => n >= 100000 ? (n / 1000).toFixed(0) + 'k' : n >= 10000 ? (n / 1000).toFixed(1) + 'k' : String(Math.round(n));
export const esc = s => String(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const GRADES = ['S', 'A', 'B', 'C'];
export const gradeName = g => GRADES[g] ?? '–';
const RES = { rage: 'Rage', energy: 'Energy', focus: 'Focus', mana: 'Mana' };

const text = (el, s) => { s = String(s); if (el._t !== s) { el._t = s; el.textContent = s; } };
const html = (el, s) => { if (el._h !== s) { el._h = s; el.innerHTML = s; } };
const show = (el, on) => { if (el.hidden === !!on) el.hidden = !on; };
const cls = (el, c, on) => { if (el.classList.contains(c) !== !!on) el.classList.toggle(c, !!on); };
const val = (el, v, p = '--v') => { const r = Math.round(clamp(v, 0, 1) * 500) / 500; if (el[p] !== r) { el[p] = r; el.style.setProperty(p, r); } };
const data = (el, k, v) => { v = String(v); if (el.dataset[k] !== v) el.dataset[k] = v; };
function replay(el, c) { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }

class Bar {
  constructor(el) { this.el = el; this.fill = el.querySelector('.fill'); this.lag = el.querySelector('.lag'); this.sh = el.querySelector('.sh'); this.span = el.querySelector('span'); this.v = 1; this.l = 1; this.wait = 0; }
  set(v, dt, label, snap) {
    if (snap || v >= this.l) { this.l = v; this.wait = 0; }
    else if (v < this.v - 1e-4) this.wait = T.barLagMs / 1000;
    this.v = v;
    if (this.l > v) { this.wait -= dt; if (this.wait <= 0) this.l = Math.max(v, this.l - dt / T.barDrainS * 0.6); }
    val(this.fill, v); if (this.lag) val(this.lag, this.l);
    if (this.span && label !== undefined) text(this.span, label);
  }
}

export function abilityTip(a, C, h, level = 99) {
  const cost = a.cost > 0 ? `${a.cost} ${RES[C.res]}` : a.cost < 0 ? `Builds ${-a.cost} ${RES[C.res]}` : '';
  const range = needsTarget(a) || a.kind === 'heal' ? (a.range ?? C.range) < 6 ? 'Melee range' : `${a.range ?? C.range} m range` : '';
  let num = '';
  if (h) {
    if (a.dmg) num = a.finisher ? ` About ${fmt(h.s.power * a.dmg * (0.6 + 5 * 1.05))} damage at 5 points.` : ` About ${fmt(h.s.power * a.dmg)} damage${a.zone ? ' per pulse' : ''}.`;
    if (a.heal) num += ` Heals about ${fmt(h.s.power * a.heal)}${a.zone ? ' per second' : ''}.`;
  }
  let desc = a.desc, name = a.name;
  if (a.kind === 'scroll' && h) { const owned = SCROLLS.map((s, i) => h.scrolls[i] ? `${s.name} ×${h.scrolls[i]}: ${s.desc}` : '').filter(Boolean); desc = owned.join(' ') || 'None carried. The quartermaster sells them between waves.'; }
  if (a.kind === 'potion' && h) desc = `Restore ${T.potionHealPct + h.draught * 6}% of your health. Never runs out.`;
  return `<b>${name}</b><div class="meta"><span>${cost}</span><span>${range}</span></div><div class="meta"><span>${a.cast ? a.cast.toFixed(1) + ' sec cast' : 'Instant'}</span><span>${a.cd ? Math.round(a.cd * 10) / 10 + ' sec cooldown' : ''}</span></div><p>${desc}${num}</p>${level < a.lvl ? `<div class="req">Unlocks at level ${a.lvl}</div>` : ''}`;
}

export class Hud {
  constructor(hooks) {
    this.hooks = hooks; this.opts = { hints: true, captions: true, numbers: true, meter: true };
    this.root = $('hud');
    this.pHp = new Bar($('pf-hp')); this.pRes = new Bar($('pf-res')); this.tHp = new Bar($('tf-hp')); this.bHp = new Bar($('boss-hp'));
    this.plates = new Map(); this.texts = []; this.freeText = []; this.o = { x: 0, y: 0, z: 0 };
    this.taught = new Set(); this.tab = 'shop';
    this.slots = [];
    for (let i = 0; i < 10; i++) {
      const b = document.createElement('button'); b.className = 'slot' + (i === 6 ? ' gap' : ''); b.dataset.slot = i; b.id = 'slot' + i;
      b.innerHTML = '<img class="ic" alt="" draggable="false"><i class="cd"></i><span class="n"></span><kbd></kbd><span class="ct"></span>';
      b.addEventListener('pointerdown', e => { e.preventDefault(); b.classList.add('down'); setTimeout(() => b.classList.remove('down'), 110); hooks.use(i); });
      b.addEventListener('click', e => { if (e.detail === 0) hooks.use(i); }); // keyboard activation
      b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') this.tip(i); });
      b.addEventListener('pointerleave', () => show($('tip'), false));
      $('bar').append(b);
      this.slots.push({ b, img: b.children[0], cd: b.children[1], n: b.children[2], k: b.children[3], ct: b.children[4] });
    }
    $('b-shop').firstElementChild.outerHTML = iconImg('purse'); $('b-talents').firstElementChild.outerHTML = iconImg('talent'); $('b-emote').firstElementChild.outerHTML = iconImg('roar');
    $('party').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { hooks.ally(+b.dataset.i); b.blur(); } });
    $('cards').addEventListener('click', e => { const b = e.target.closest('button'); if (b && performance.now() - this.offerAt > 350) hooks.choose(+b.dataset.i); });
    for (const b of document.querySelectorAll('#panel .tabs button')) b.addEventListener('click', () => this.open(b.dataset.tab));
    $('panelclose').addEventListener('click', () => this.close());
    $('panelbody').addEventListener('click', e => {
      const b = e.target.closest('button[data-do]'); if (!b) return;
      const [k, x, y] = b.dataset.do.split(':');
      if (k === 'buy') hooks.buy(x, +y); else if (k === 'sell') hooks.sell(+x); else if (k === 'learn') hooks.learn(+x, +y);
      this.panelKey = '';
    });
  }

  reset(game) {
    this.game = game; const h = game.me, C = CLASSES[h.cls];
    for (const p of this.plates.values()) p.el.remove();
    this.plates.clear(); for (const t of this.texts) t.el.remove(); this.texts = [];
    this.mark?.remove(); this.mark = null;
    $('pf-ic').src = icon('c_' + C.id); $('pf-res').className = 'bar res ' + C.res; $('pf-name').style.color = C.color;
    this.slots.forEach((s, i) => { s.img.src = icon(h.kit[i].id); s.b.setAttribute('aria-label', h.kit[i].name); s.ic = h.kit[i].id; });
    show($('combo'), !!C.combo);
    $('party').replaceChildren(); this.partyKey = ''; this.tid = -1; this.bid = 0; this.offerKey = ''; this.panelKey = '';
    $('toasts').replaceChildren(); $('banner').className = ''; $('error').className = '';
    for (const id of ['offer', 'hint', 'caption', 'tip', 'fallen', 'prep', 'boss', 'tf']) show($(id), false);
    this.close(); this.gold = h.gold; this.shownGold = h.gold; this.hintT = 0; this.capT = 0; this.slowT = 0; this.idleT = 0; this.offerDelay = 0; this.hintQ = [];
    this.pHp.set(h.hp / h.maxHp, 0, '', true); this.level = game.sim.level; this.snapT = 0;
    this.paintKeys();
  }
  paintKeys() { if (!this.game) return; this.slots.forEach((s, i) => text(s.k, this.hooks.label('a' + i))); for (const k of document.querySelectorAll('#hud kbd[data-k]')) text(k, this.hooks.label(k.dataset.k)); }

  tip(i) {
    const g = this.game; if (!g) return; const h = g.me, el = $('tip');
    el.innerHTML = abilityTip(h.kit[i], CLASSES[h.cls], h, g.sim.level); show(el, true);
    const r = this.slots[i].b.getBoundingClientRect();
    el.style.left = clamp(r.left + r.width / 2 - 135, 8, innerWidth - 280) + 'px'; el.style.top = Math.max(8, r.top - el.offsetHeight - 14) + 'px';
  }

  // ------------------------------------------------------------ messages
  banner(kicker, title, sub = '', kind = '', d = T.bannerS) {
    const b = $('banner'); b.children[0].textContent = kicker; b.children[1].textContent = title; b.children[2].textContent = sub;
    b.className = kind; b.style.setProperty('--d', d + 's'); replay(b, 'on');
  }
  toast(msg, sub = '', c = '') {
    const box = $('toasts'), t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; if (c) t.style.setProperty('--c', c);
    if (sub) { const s = document.createElement('small'); s.textContent = sub; t.append(s); }
    box.prepend(t); while (box.children.length > 4) box.lastChild.remove();
    t.addEventListener('animationend', () => t.remove());
  }
  error(msg) { const e = $('error'); e.textContent = msg; replay(e, 'on'); }
  caption(who, line, d = 3.5) { if (!this.opts.captions) return; const c = $('caption'); c.innerHTML = (who ? `<b>${esc(who)}:</b> ` : '') + esc(line); show(c, true); this.capT = d; }
  hint(id, msg, d = 6) {
    if (!this.opts.hints || this.taught.has(id)) return;
    this.taught.add(id); this.hooks.taught?.(id);
    if (this.hintT > 0) { if (this.hintQ.length < 2) this.hintQ.push([msg, d]); return; }
    this.showHint(msg, d);
  }
  showHint(msg, d) { const k = a => `<kbd>${esc(this.hooks.label(a)) || '•'}</kbd>`; $('hint').innerHTML = msg.replace(/\{(\w+)\}/g, (_, a) => this.hooks.touch() ? `<b>${this.hooks.label(a)}</b>` : k(a)); show($('hint'), true); this.hintT = d; }
  unhint() { this.hintT = Math.min(this.hintT, 0.6); }

  float(x, y, z, str, kind = '') {
    if (!this.opts.numbers) return;
    if (this.texts.length > 40) { const t = this.texts.shift(); t.el.remove(); this.freeText.push(t.el); }
    const el = this.freeText.pop() || document.createElement('div');
    el.className = 'fct ' + kind; el.textContent = str; $('plates').append(el);
    this.lane = ((this.lane || 0) + 1) % 5;
    let stack = 0; for (const t of this.texts) if (t.t < 0.35 && Math.abs(t.x - x) + Math.abs(t.z - z) < 3) stack++;
    const crit = kind.includes('crit');
    this.texts.push({ el, x, y, z, t: 0, dx: (crit ? [0, -40, 40] : [0, -46, 46, -24, 24])[this.lane % (crit ? 3 : 5)], dy: (stack % 5) * 24, crit, side: kind === 'hurt' || kind === 'info' });
  }

  // ------------------------------------------------------------ events
  handle(events, view) {
    const g = this.game, sim = g.sim, me = g.me, C = CLASSES[me.cls];
    const over = (id, str, kind) => { const e = view.ents.get(id), u = sim.unit(id); if (!u && !e) return; const p = e || u; this.float(p.x, (e ? e.a.height : 2) + 0.3, p.z, str, kind); };
    for (const ev of events) {
      const mine = ev.s === me.id;
      switch (ev.e) {
        case 'hit': {
          const src = sim.unit(ev.s);
          if (mine || src?.master === me.id) over(ev.d, fmt(ev.n), ev.c ? 'crit' : ev.k === 1 ? 'auto' : '');
          else if (ev.d === me.id && ev.k !== 1) this.float(me.x, 1.6, me.z, '-' + fmt(ev.n), 'hurt');
          break;
        }
        case 'heal': if ((mine || ev.d === me.id) && ev.n >= 20) over(ev.d, '+' + fmt(ev.n), 'heal'); break;
        case 'miss': if (ev.d === me.id) this.float(me.x, 2, me.z, 'Dodge', 'info'); break;
        case 'refuse': if (ev.slot >= 0) replay(this.slots[ev.slot].b, 'no'); if (!ev.quiet && ev.why !== 'unknown') this.error(ev.why); break;
        case 'act': if (mine) { replay(this.slots[ev.slot].b, 'down'); setTimeout(() => this.slots[ev.slot].b.classList.remove('down'), 100); this.idleT = 0; if (ev.slot < 6) this.unhintFor('attack'); } break;
        case 'kicked': over(ev.d, 'Interrupted!', 'info'); if (mine) { this.toast('Interrupted!', 'The crowd approves', '#9df'); this.taught.add('kick'); } break;
        case 'dodge': if (mine) { if (ev.p) { this.toast('Perfect evade!', 'Second Wind: +25% damage and haste', '#8fc'); } else this.float(me.x, 2.4, me.z, 'Evaded', 'info'); } break;
        case 'streak': if (mine) this.toast(ev.n >= 9 ? 'Massacre!' : ev.n >= 6 ? 'Rampage!' : 'Killing spree!', `${ev.n} kills in a row`, '#ff9060'); break;
        case 'level': {
          const un = C.abilities.map((a, i) => [a, i]).filter(([a]) => a.lvl === ev.n);
          for (const [a, i] of un) { this.toast(`Level ${ev.n}: ${a.name}`, a.desc, '#ffd860'); replay(this.slots[i].b, 'new'); }
          if (!un.length) this.toast(`Level ${ev.n}`, TALENT_LEVELS.includes(ev.n) ? 'A new talent awaits' : 'Health and power restored', '#ffd860');
          if (TALENT_LEVELS.includes(ev.n)) this.hint('talent', 'You have earned a talent. Open talents with {talents}.');
          break;
        }
        case 'roar': this.banner('The stands erupt', 'Crowd’s Roar', '+30% damage, +20% haste, and gold for all', 'good', 2.6); break;
        case 'bored': if (mine) this.toast('The crowd grows bored', 'Keep moving to hold their favour', '#cba'); break;
        case 'wave': { const W = sim.waveDef(ev.n); this.close(true); this.hintQ = []; this.hintT = 0; show($('hint'), false); if (!W.boss) this.banner(`Wave ${ev.n + 1} of ${WAVES.length}`, W.name, 'The gates are opening'); else this.banner(`Wave ${ev.n + 1} of ${WAVES.length}`, 'A champion enters', '', 'boss', 2); this.hint('attack', this.hooks.touch() ? 'Tap an enemy or {tab}, then strike with your abilities.' : 'Press {tab} or click an enemy, then attack with {a0} and {a1}.', 8); break; }
        case 'boss': { const u = sim.unit(ev.d); if (u) this.banner(u.def.title, u.def.name, '', 'boss', 3.4); break; }
        case 'phase': { const u = sim.unit(ev.d); if (u) this.toast(ev.n === 3 ? `${u.def.name} makes a last stand!` : ev.n === 2 ? `${u.def.name} is enraged!` : `${u.def.name} calls for aid!`, ev.n === 3 ? 'Warded for 6 seconds. Cut down the guard.' : '', '#ff8060'); break; }
        case 'clear': {
          this.hintQ = []; this.hintT = 0; show($('hint'), false);
          if (ev.n < WAVES.length - 1) this.banner(`Wave ${ev.n + 1} cleared`, ['Flawless', 'Glorious', 'Hard won', 'Survived'][ev.g], `Grade ${gradeName(ev.g)} · +${ev.gold} gold`, 'good', 2.6);
          this.offerDelay = g.sim.quick ? 0.1 : 2.2; break;
        }
        case 'die': { const u = sim.unit(ev.d); if (u?.hero && u !== me) { this.toast(`${u.name} has fallen`, 'Stand over them to raise them', '#ff7060'); this.hint('revive', 'Stand still beside a fallen ally to raise them.'); } break; }
        case 'rebirth': { const u = sim.unit(ev.d); if (u) this.toast(u === me ? 'You rise again!' : `${u.name} rises again!`, '', '#8f8'); break; }
        case 'windup': {
          const S = SKILLS[ev.k], u = sim.unit(ev.s); if (!S || !u) break;
          if (S.kick) this.hint('kick', 'A gold cast bar can be interrupted. Use Chain Lash with {a6}!', 5);
          else if (S.shape === 'soak') this.hint('soak', 'Stack inside the gold circle to share the blow!', 5);
          else if (S.shape === 'ring') this.hint('ring', 'Get close to the boss! The ground outside the ring is death.', 5);
          else if (ev.d === me.id) this.hint('dodge', 'Red ground means pain. Step out, or evade with {a7}.', 5);
          break;
        }
        case 'scroll': { const u = sim.unit(ev.s), s = SCROLLS.find(s => s.id === ev.k); if (u && s) this.toast(s.name, `Read by ${u === me ? 'you' : u.name}`, '#cde'); break; }
        case 'buy': if (mine) { this.panelKey = ''; if ((ev.k === 'weapon' && tierOf(me.weapon) !== tierOf(me.weapon - 1)) || (ev.k === 'armor' && tierOf(me.armorR) !== tierOf(me.armorR - 1))) this.toast(ev.k === 'weapon' ? 'New steel in hand' : 'New armour fitted', '', '#ffd860'); } break;
      }
    }
  }
  unhintFor(id) { if (this.taught.has(id) && this.hintT > 1 && this.curHint !== id) { this.curHint = id; this.hintT = Math.min(this.hintT, 2.5); } }

  // ------------------------------------------------------------ panels
  get panelOpen() { return !$('panel').hidden; }
  open(tab) { this.tab = tab; this.panelKey = ''; show($('panel'), true); for (const b of document.querySelectorAll('#panel .tabs button')) b.setAttribute('aria-selected', b.dataset.tab === tab); $('panelbody').scrollTop = 0; show($('panelfoot'), this.game.sim.phase === 'prep'); this.paintPanel(); this.hooks.sound?.('open'); }
  toggle(tab) { if (this.panelOpen && this.tab === tab) this.close(); else this.open(tab); }
  close(onlyShop) { if (onlyShop && this.tab !== 'shop') return; if (this.panelOpen) { show($('panel'), false); document.activeElement?.blur?.(); } }
  paintPanel() {
    const g = this.game, sim = g.sim, h = g.me, C = CLASSES[h.cls];
    const key = [this.tab, h.gold, h.weapon, h.armorR, h.draught, h.trinkets, h.talents, h.scrolls, h.boons.length, sim.level, sim.phase].join('|');
    if (key === this.panelKey) return; this.panelKey = key;
    const focus = document.activeElement?.dataset?.do;
    let s = '';
    if (this.tab === 'shop') {
      const open = sim.phase === 'prep';
      const btn = (kind, i, blocked) => { const p = sim.price(h, kind, i); return `<button class="btn" data-do="buy:${kind}:${i}" ${!open || blocked || !(h.gold >= p) ? 'disabled' : ''}>${blocked || (p === Infinity ? 'Max' : p + 'g')}</button>`; };
      s += `<p class="note">${open ? `“Coin for steel, friend. Steel for freedom.” You carry <b style="color:#ffd34a">${h.gold} gold</b>.` : 'Grizzik trades only between waves.'}</p><h3>Forge</h3>`;
      for (const [k, U] of Object.entries(UPGRADES)) {
        const r = k === 'armor' ? h.armorR : h[k], max = U.max || MAX_RANK;
        s += `<div class="ware">${iconImg(k)}<div><b>${U.name}</b> <span class="pips" aria-label="Rank ${r} of ${max}">${'◆'.repeat(r)}${'◇'.repeat(max - r)}</span><div>${U.desc}</div></div>${btn(k, 0)}</div>`;
      }
      s += `<h3>War scrolls</h3>`;
      SCROLLS.forEach((S, i) => { s += `<div class="ware">${iconImg(S.id)}<div><b>${S.name}</b> <span class="note">×${h.scrolls[i]}</span><div>${S.desc}</div></div>${btn('scroll', i, h.scrolls[i] >= 3 ? 'Full' : '')}</div>`; });
      s += `<h3>Trinkets (${h.trinkets.length}/3)</h3>`;
      for (const i of h.trinkets) { const t = TRINKETS[i]; s += `<div class="ware" style="--c:${RARITY[t.rarity][1]}">${iconImg(t.id)}<div><b>${t.name}</b><div>${t.desc}</div></div><button class="btn" data-do="sell:${i}" ${open ? '' : 'disabled'}>Sell ${Math.round(t.cost * 0.6)}g</button></div>`; }
      TRINKETS.map((t, i) => [t, i]).filter(([, i]) => !h.trinkets.includes(i)).sort((a, b) => a[0].cost - b[0].cost).forEach(([t, i]) => {
        s += `<div class="ware" style="--c:${RARITY[t.rarity][1]}">${iconImg(t.id)}<div><b>${t.name}</b> <span class="note">${RARITY[t.rarity][0]}</span><div>${t.desc}</div></div>${btn('trinket', i, h.trinkets.length >= 3 ? 'Full' : '')}</div>`;
      });
    } else if (this.tab === 'talents') {
      s += `<p class="note">Choose one talent in each row. You may change your mind between waves.</p>`;
      C.talents.forEach((row, r) => {
        const open = sim.level >= TALENT_LEVELS[r], can = open && (h.talents[r] < 0 || sim.phase === 'prep');
        s += `<h3>Level ${TALENT_LEVELS[r]}${open ? '' : ' · locked'}</h3><div class="trow ${open && h.talents[r] < 0 ? 'open' : ''}">${row.map((t, c) => `<button data-do="learn:${r}:${c}" class="${h.talents[r] === c ? 'on' : ''}" ${can ? '' : 'disabled'}><b>${t.name}</b>${t.desc}</button>`).join('')}</div>`;
      });
    } else {
      const pct = v => Math.round(v * 100) + '%', S = h.s;
      const rows = [['Level', sim.level], ['Health', fmt(h.maxHp)], ['Power', fmt(S.power)], ['Armour', pct(S.armor)], ['Critical strike', pct(S.crit)], ['Haste', pct(S.haste)], ['Cooldown reduction', pct(S.cdr)], ['Life steal', pct(S.leech)], ['Damage done', fmt(h.meter.dmg)], ['Healing done', fmt(h.meter.heal)], ['Kills', h.meter.kills]];
      s += `<h3>${C.title} · ${C.name}</h3><dl class="stats">${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl><h3>Boons</h3><div class="chips">${h.boons.map(b => `<span style="--c:${RARITY[BOONS[b].rarity][1]}" title="${BOONS[b].desc}">${iconImg(BOONS[b].id)}${BOONS[b].name}</span>`).join('') || '<p class="note">Clear a wave to earn your first boon.</p>'}</div><h3>Abilities</h3>`;
      s += h.kit.slice(0, 9).map((a, i) => `<div class="ware">${iconImg(a.id)}<div><b>${a.name}</b> <kbd>${esc(this.hooks.label('a' + i))}</kbd>${sim.level < a.lvl ? ` <span class="note">Level ${a.lvl}</span>` : ''}<div>${a.desc}</div></div></div>`).join('');
    }
    $('panelbody').innerHTML = s;
    if (focus) $('panelbody').querySelector(`[data-do="${focus}"]:not(:disabled)`)?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ frame
  buffs(el, u) {
    const list = u.buffs.filter(b => b.id !== 'taunt' || !u.hero).slice(0, 8);
    html(el, list.map(b => `<div class="${BUFFS[b.id].bad ? 'bad' : ''}" title="${BUFFS[b.id].name}">${iconImg(BUFFS[b.id].icon)}<b>${b.t < 100 ? Math.ceil(b.t) : ''}</b></div>`).join(''));
  }
  castBar(el, u) {
    show(el, !!u?.cast); if (!u?.cast) return;
    const c = u.cast; val(el.firstElementChild, c.t / c.dur);
    if (u.hero) { text(el.children[1], u.kit[c.slot].name); if (el.children[2]) text(el.children[2], Math.max(0, c.dur - c.t).toFixed(1)); return; }
    cls(el, 'kick', c.kick); cls(el, 'locked', !c.kick);
    text(el.children[1], (c.kick ? '⚡ ' : '◆ ') + SKILLS[c.id].name);
  }

  update(dt, view, net) {
    const g = this.game, sim = g.sim, h = g.me, C = CLASSES[h.cls], root = this.root;
    this.slowT -= dt; const slow = this.slowT <= 0; if (slow) this.slowT = 0.1;

    // player
    text($('pf-name'), h.name); text($('pf-lvl'), sim.level);
    this.pHp.set(h.hp / h.maxHp, dt, `${fmt(Math.ceil(h.hp))} / ${fmt(h.maxHp)}`); val(this.pHp.sh, h.shield / h.maxHp);
    this.pRes.set(h.res / 100, dt, `${Math.floor(h.res)} ${RES[C.res]}`, true);
    if (slow) this.buffs($('pf-buffs'), h);
    this.castBar($('cast'), h);

    // target
    const t = g.target; show($('tf'), !!t);
    if (t) {
      const fresh = t.id !== this.tid;
      if (fresh) {
        this.tid = t.id; const tf = $('tf');
        tf.classList.toggle('foe', t.team === 1); tf.classList.toggle('elite', !!(t.def?.elite || t.def?.boss));
        $('tf-ic').src = icon(t.hero ? 'c_' + CLASSES[t.cls].id : t.def.boss ? 'f_boss' : 'f_' + t.def.model);
        text($('tf-name'), t.hero ? t.name : t.def.name); text($('tf-lvl'), t.def?.boss ? '☠' : t.def?.elite ? '★' : sim.wave + 1);
      }
      this.tHp.set(t.hp / t.maxHp, dt, `${short(Math.ceil(t.hp))} · ${Math.ceil(t.hp / t.maxHp * 100)}%`, fresh);
      if (slow || fresh) {
        const tt = sim.unit(t.target); text($('tf-tot'), t.hero ? CLASSES[t.cls].title : tt ? (tt === h ? '▶ Attacking you' : `Attacking ${tt.name || tt.def?.name}`) : ''); cls($('tf-tot'), 'me', tt === h);
        this.buffs($('tf-buffs'), t);
      }
      this.castBar($('tf-cast'), t);
      if (C.combo) [...$('combo').children].forEach((p, i) => cls(p, 'on', i < h.cp));
    } else this.tid = -1;

    // party
    const party = sim.heroes.filter(o => o !== h);
    const pk = party.map(o => o.id + o.name).join();
    if (pk !== this.partyKey) {
      this.partyKey = pk;
      $('party').innerHTML = party.map((o, i) => `<button data-i="${i + 1}" style="--c:${CLASSES[o.cls].color}"><div class="pn"><span>${esc(o.name)}</span><small></small></div><div class="bar hp"><i class="lag"></i><i class="fill"></i></div></button>`).join('');
      this.prow = [...$('party').children].map(b => ({ b, bar: new Bar(b.querySelector('.bar')), s: b.querySelector('small') }));
    }
    party.forEach((o, i) => {
      const r = this.prow[i], f = o.hp / o.maxHp; r.bar.set(f, dt);
      if (slow) { cls(r.b, 'dead', o.dead); cls(r.b, 'low', !o.dead && f < 0.35); cls(r.b, 'sel', h.target === o.id); const ag = sim.units.some(u => u.team === 1 && !u.dead && u.target === o.id && (u.def.boss || u.def.elite)); cls(r.b, 'aggro', ag); text(r.s, o.dead ? 'Fallen' : sim.phase === 'prep' && o.ready ? '✓ Ready' : ag ? '⚔ ' + Math.ceil(f * 100) + '%' : (o.bot ? '' : '● ') + Math.ceil(f * 100) + '%'); }
    });

    // top
    const W = sim.waveDef(), left = sim.phase === 'fight' ? sim.queue.length + sim.foes.length : 0;
    text($('wavenum'), `Wave ${sim.wave + 1}/${WAVES.length}`); text($('wavename'), W.name); text($('waveleft'), sim.phase === 'fight' ? `${left} left` : '');
    const boss = sim.boss ? sim.unit(sim.boss) : null; show($('boss'), !!boss && !boss.dead);
    if (boss && !boss.dead) {
      const fresh = boss.id !== this.bid; if (fresh) { this.bid = boss.id; text($('boss-name'), boss.def.name); text($('boss-title'), boss.def.title); }
      this.bHp.set(boss.hp / boss.maxHp, dt, `${fmt(Math.ceil(boss.hp))} · ${(boss.hp / boss.maxHp * 100).toFixed(1)}%`, fresh); this.castBar($('boss-cast'), boss);
    }
    show($('favour'), sim.phase === 'fight'); val($('favfill'), sim.buff(h, 'roar') ? sim.buff(h, 'roar').t / T.roarS : sim.favour / 100); cls($('favour'), 'hot', sim.favour > 75 || !!sim.buff(h, 'roar'));
    text($('favour').firstElementChild, sim.buff(h, 'roar') ? 'Roaring!' : 'Crowd');
    if (slow) {
      let w = '', bad = false;
      if (sim.phase === 'fight' && !h.dead) {
        const soak = sim.teles.find(q => q.shape === 'soak'), ring = sim.teles.find(q => q.shape === 'ring');
        if (soak) w = dist(h, soak) < soak.r ? 'Hold together!' : 'Stack in the gold circle!';
        else if (ring && dist(h, ring) > ring.inner) { w = 'Get inside the ring!'; bad = true; }
        else if (boss?.cast?.kick) w = `Interrupt ${SKILLS[boss.cast.id].name}!`;
        else if (boss?.cast && SKILLS[boss.cast.id].radius >= 10 && SKILLS[boss.cast.id].at === 'self' && !SKILLS[boss.cast.id].shape) { w = 'Run from the blast!'; bad = true; }
        else if (sim.buff(h, 'web')) { w = 'Rooted! Evade to break free'; bad = true; }
        else { const f = sim.heroes.find(o => o.dead && o !== h); if (f && dist(h, f) < T.reviveRangeM) w = h.moving ? 'Stand still to revive' : `Raising ${f.name}… ${Math.round(f.revive * 100)}%`; }
      }
      text($('warn'), w); cls($('warn'), 'on', !!w); cls($('warn'), 'bad', bad);
    }

    // purse
    if (h.gold !== this.gold) { if (h.gold > this.gold + 5) replay($('gold'), 'bump'); if (h.gold < this.gold) this.shownGold = h.gold; this.gold = h.gold; }
    this.shownGold = Math.min(h.gold, this.shownGold + Math.max(dt * 60, (h.gold - this.shownGold) * dt * 5));
    text($('gold'), Math.round(this.shownGold)); text($('score'), fmt(sim.finalScore()));
    text($('net'), net); cls($('net'), 'live', net.startsWith('LIVE'));

    // action bar
    const gcdMax = h.gcdMax || T.gcdS / sim.hasteOf(h) * (h.cls === 1 ? 0.85 : 1);
    for (let i = 0; i < 10; i++) {
      const s = this.slots[i], a = h.kit[i], locked = sim.level < a.lvl;
      let p = -1, n = '';
      if (locked) n = 'Lv ' + a.lvl;
      else {
        const cd = h.cds[i], gcd = a.gcd !== false ? h.gcd : 0;
        if (cd > 0.05 && cd >= gcd) { const max = a.cd * (i > 6 ? 1 : 1 - h.s.cdr) || cd; p = 1 - cd / Math.max(max, cd); n = cd >= 1 ? Math.ceil(cd) : cd > 0.3 && a.cd > 2 ? cd.toFixed(1) : ''; }
        else if (gcd > 0) p = 1 - gcd / gcdMax;
      }
      cls(s.b, 'cooling', p >= 0); if (p >= 0) val(s.cd, p, '--p');
      text(s.n, n);
      if (!slow) continue;
      cls(s.b, 'locked', locked);
      const why = locked ? '' : sim.check(h, i, g.aim(a, view.cam.yaw), 0.5);
      cls(s.b, 'poor', why.startsWith('Not enough')); cls(s.b, 'far', why === 'Out of range');
      cls(s.b, 'off', !!why && !why.startsWith('Not') && why !== 'Out of range' && why !== 'No target');
      cls(s.b, 'queued', g.queue?.slot === i);
      let proc = false;
      if (!why && !locked && sim.phase === 'fight') {
        if (i === SLOT.lash) proc = !!sim.unit(g.aim(a, 0))?.cast?.kick;
        else if (a.finisher) proc = h.cp >= 4;
        else if (i === SLOT.potion) proc = h.hp < h.maxHp * 0.4;
        else if (a.kind === 'strike') proc = !!sim.buff(h, 'ambush');
        else if (a.kind === 'heal') { const w = sim.weakest(h, 30); proc = !!w && w.hp < w.maxHp * 0.5; }
        else if (i === 5) proc = !!boss;
      }
      cls(s.b, 'proc', proc);
      if (i === SLOT.scroll) { const k = sim.pickScroll(h), id = k >= 0 ? SCROLLS[k].id : 'scroll'; if (s.ic !== id) { s.ic = id; s.img.src = icon(id); } const c = h.scrolls.reduce((x, y) => x + y, 0); text(s.ct, c || ''); }
    }
    val($('xpfill'), sim.level >= MAX_LEVEL ? 1 : sim.xp / xpFor(sim.level));

    // fallen
    const fallen = h.dead && sim.phase === 'fight'; show($('fallen'), fallen);
    if (fallen) { text($('fallentext'), (h.lastHurt ? `Slain by ${h.lastHurt}. ` : '') + (h.revive > 0 ? 'An ally is raising you…' : 'An ally standing over you can raise you. You return when the wave ends.')); val($('revfill'), h.revive); }

    // prep & offers
    this.offerDelay -= dt;
    const offer = sim.phase === 'prep' && h.offer && this.offerDelay <= 0 && g.handsOn;
    show($('offer'), !!offer);
    if (offer) {
      const k = h.offer.join() + sim.wave;
      if (k !== this.offerKey) { this.offerKey = k; this.offerAt = performance.now(); $('cards').innerHTML = h.offer.map((b, i) => { const B = BOONS[b], [rn, rc] = RARITY[B.rarity]; return `<button class="card" id="card${i}" data-i="${i}" style="--c:${rc}">${iconImg(B.id)}<small>${rn}</small><b>${B.name}</b><span>${B.desc}</span><kbd>${esc(this.hooks.label('a' + i))}</kbd></button>`; }).join(''); }
    }
    const prep = sim.phase === 'prep' && !offer && !(h.offer && g.handsOn);
    show($('prep'), prep);
    if (prep && (slow || !this.wasPrep)) {
      const humans = sim.heroes.filter(o => !o.bot), rdy = humans.filter(o => o.ready).length;
      const foes = W.boss ? `<b style="color:#ff8060">☠ ${FOES[W.boss].name}</b>, ${FOES[W.boss].title}` : W.foes.map(([f]) => FOES[f].name).join(', ');
      html($('preptext'), `Next: ${foes}<br>Gates open in <b>${Math.ceil(sim.phaseT)}</b>${humans.length > 1 ? ` · ${rdy}/${humans.length} ready` : ''}`);
      html($('ready'), `${h.ready ? 'Waiting…' : 'Ready'} <kbd>${esc(this.hooks.label('use'))}</kbd>`);
      if (sim.wave > 0 && h.gold >= 70) this.hint('shop', 'Spend your gold at the quartermaster with {shop}, then ready up with {use}.');
    }
    this.wasPrep = prep;
    if (this.panelOpen) { show($('panelfoot'), sim.phase === 'prep'); if (sim.phase === 'prep') { text($('paneltime'), `Wave ${sim.wave + 1} in ${Math.ceil(sim.phaseT)} s`); text($('ready2'), h.ready ? 'Waiting…' : 'Ready for battle'); } }
    if (slow) {
      cls($('b-talents'), 'glow', sim.talentOpen(h) >= 0); cls($('b-shop'), 'glow', sim.phase === 'prep' && h.gold >= Math.min(sim.price(h, 'weapon'), sim.price(h, 'armor')));
      if (this.panelOpen) this.paintPanel();
      // meter
      if (this.opts.meter && (sim.phase === 'fight' || sim.wave > 0)) {
        const heal = h.cls === 3, key = heal ? 'heal' : 'dmg', rows = sim.heroes.slice().sort((a, b) => b.meter[key] - a.meter[key]), top = Math.max(1, rows[0]?.meter[key] || 1);
        html($('meter'), rows[0]?.meter[key] ? `<div class="mrow" style="color:#b3a48a">${heal ? 'Healing' : 'Damage'} done</div>` + rows.map(o => `<div class="mrow" style="--c:${CLASSES[o.cls].color};--v:${(o.meter[key] / top).toFixed(2)}"><i></i><span>${esc(o === h ? 'You' : o.name)}</span><span>${short(o.meter[key])}</span></div>`).join('') : '');
      } else html($('meter'), '');
      // late hints
      if (sim.phase === 'fight' && !h.dead && !g.pilot) {
        this.idleT += 0.1;
        if (h.hp < h.maxHp * 0.4 && h.cds[8] <= 0) this.hint('potion', 'Badly hurt! Drink your draught with {a8}. It refills every wave.', 5);
        if (this.idleT > T.hintAfterS + 4 && sim.foes.length) { this.idleT = 0; this.taught.delete('idle'); this.hint('idle', 'Your abilities are waiting. Use {a0} to attack.', 4); }
        if (sim.fightT > 14 && sim.wave >= 1) this.hint('favour', 'Fight inside the golden sigil to win the crowd’s favour.', 5);
      }
    }
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) { const n = this.hintQ.shift(); if (n) this.showHint(...n); else show($('hint'), false); }
    if (this.capT > 0 && (this.capT -= dt) <= 0) show($('caption'), false);

    this.drawPlates(dt, view);

    // machine-readable state for tests
    data(root, 'phase', sim.phase); data(root, 'wave', sim.wave); data(root, 'level', sim.level); data(root, 'hp', Math.ceil(h.hp)); data(root, 'maxhp', h.maxHp);
    data(root, 'res', Math.floor(h.res)); data(root, 'gold', h.gold); data(root, 'score', sim.finalScore()); data(root, 'foes', left); data(root, 'party', party.length);
    data(root, 'target', t ? t.id : 0); data(root, 'boss', boss && !boss.dead ? boss.type : ''); data(root, 'x', h.x.toFixed(2)); data(root, 'z', h.z.toFixed(2));
    data(root, 'casts', g.stats.casts); data(root, 'kills', sim.stats.kills); data(root, 'shared', g.remote ? 1 : 0); data(root, 'humans', sim.heroes.filter(o => !o.bot || o.pilot).length);
    data(root, 'cls', C.id); data(root, 'dead', h.dead ? 1 : 0); data(root, 'boons', h.boons.length); data(root, 'weapon', h.weapon);
  }

  drawPlates(dt, view) {
    const g = this.game, sim = g.sim, h = g.me, o = this.o;
    let nEdge = 0; this.edges ||= [];
    for (const [id, p] of this.plates) if (!view.ents.has(id)) { p.el.remove(); this.plates.delete(id); }
    for (const [id, e] of view.ents) {
      const u = e.u; if (u === h || (!u.hero && u.team === 0)) continue;
      let p = this.plates.get(id);
      if (!p) {
        const el = document.createElement('div'); el.className = 'plate' + (u.hero ? ' ally' : u.def.elite ? ' elite' : '');
        if (u.hero) el.style.setProperty('--c', CLASSES[u.cls].color);
        el.innerHTML = `<div><div class="pk"></div><div class="pn">${esc(u.hero ? u.name : (u.def.elite ? '★ ' : '') + u.def.name)}</div><div class="pb"><i></i></div><span class="ag">◆</span><div class="pc"><i></i></div></div>`;
        $('plates').append(el); const d = el.firstChild;
        p = { el, pk: d.children[0], pb: d.children[2].firstChild, pc: d.children[4].firstChild }; this.plates.set(id, p);
      }
      const front = view.project(e.x, e.y + e.a.height + 0.35, e.z, o), onScr = front && o.x > -60 && o.x < view.stage.w + 60 && o.y > 0 && o.y < view.stage.h + 40;
      const vis = !(u.def?.boss && !u.cast) && onScr;
      if (!onScr && !u.hero && (u.target === h.id || u.def.boss) && nEdge < 6) {
        const el = this.edges[nEdge] ||= $('plates').appendChild(Object.assign(document.createElement('div'), { className: 'edge' })); nEdge++;
        const rel = Math.atan2(e.x - h.x, e.z - h.z) - view.cam.yaw, W = view.stage.w, H = view.stage.h, R = Math.min(W, H) * 0.36;
        el.style.transform = `translate(${(W / 2 - Math.sin(rel) * R * 1.3).toFixed(1)}px,${(H / 2 - Math.cos(rel) * R).toFixed(1)}px) rotate(${(-rel).toFixed(3)}rad)`;
        show(el, true);
      }
      show(p.el, vis); if (!vis) continue;
      const d = Math.hypot(e.x - view.camera.position.x, e.z - view.camera.position.z), s = clamp(1.25 - d / 45, 0.65, 1.1);
      p.el.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px) scale(${s.toFixed(2)})`;
      p.el.style.zIndex = h.target === id ? 100 : 90 - Math.min(89, d | 0);
      val(p.pb, u.hp / u.maxHp);
      cls(p.el, 'sel', h.target === id);
      if (u.hero) { cls(p.el, 'full', u.hp >= u.maxHp); continue; }
      cls(p.el, 'aggro', u.target === h.id);
      const c = u.cast; cls(p.el, 'casting', !!c); cls(p.el, 'kick', !!c?.kick);
      if (c) { val(p.pc, c.t / c.dur); if (c.kick) text(p.pk, '⚡ ' + SKILLS[c.id].name); }
    }
    for (let i = nEdge; i < this.edges.length; i++) show(this.edges[i], false);
    // quartermaster marker
    if (!this.mark) { this.mark = document.createElement('div'); this.mark.className = 'plate mark'; this.mark.innerHTML = '<div><div class="pn" style="font-size:26px">!</div><div class="pn">Grizzik · Quartermaster</div><div class="pb"></div></div>'; $('plates').append(this.mark); }
    const m = view.world.merchant, mv = sim.phase === 'prep' && view.project(m.x, 2.7, m.z, o);
    show(this.mark, mv); if (mv) this.mark.style.transform = `translate(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px)`;

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i]; t.t += dt; const life = T.combatTextS * (t.crit ? 1.25 : 1), k = t.t / life;
      if (k >= 1) { t.el.remove(); this.freeText.push(t.el); this.texts.splice(i, 1); continue; }
      if (!view.project(t.x, t.y, t.z, o)) { t.el.style.opacity = 0; continue; }
      const rise = t.crit ? 20 * k : 70 * (1 - (1 - k) ** 2), pop = t.crit ? (k < 0.12 ? 1.9 - k / 0.12 * 0.9 : 1) : (k < 0.1 ? 1.3 - k * 3 : 1);
      const dx = t.side ? -90 - k * 20 : t.dx;
      t.el.style.transform = `translate(${(o.x + dx).toFixed(1)}px,${(o.y - rise - t.dy - (t.crit ? 20 : 0)).toFixed(1)}px) translate(-50%,-50%) scale(${pop.toFixed(2)})`;
      t.el.style.opacity = k > 0.65 ? ((1 - k) / 0.35).toFixed(2) : 1; t.el.style.zIndex = 200;
    }
  }
}
