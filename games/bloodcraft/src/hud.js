// Frames, nameplates, action bar, dialogs and panels.
import { T } from './tuning.js';
import * as R from './realm.js';
import * as H from './hero.js';
import { CLASSES, QUESTS, NPCS, RARITY, SLOTS, INFUSIONS, PACT, DODGE, FLASK, CAST_NAMES, EMOTES, itemName, itemFlavor, heroName } from './data.js';
import { icon, itemIcon } from './icons.js';
import { keyName } from './input.js';
import { height, WATER_Y, props } from './world.js';

export const $ = (id) => document.getElementById(id);
export const el = (tag, cls, text, kids) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; if (kids) e.append(...kids.filter(Boolean)); return e; };
const img = (src) => { const i = new Image(); i.src = src; i.alt = ''; i.draggable = false; return i; };
const txt = (e, s) => { s = String(s); if (e._t !== s) { e._t = s; e.textContent = s; } };
const show = (e, v) => { if (e.hidden === !!v) e.hidden = !v; };
const sx = (e, v) => { v = Math.round(R.clamp(v, 0, 1) * 500) / 500; if (e._s !== v) { e._s = v; e.style.transform = `scaleX(${v})`; } };
const btn = (label, fn, cls = 'ghost', id) => { const b = el('button', cls, label); b.type = 'button'; b.onclick = fn; if (id) b.id = id; return b; };
export const CLASS_ICON = ['axe', 'lance', 'fangs', 'sun'];
const MOB_ICON = { wolf: ['fangs', 20], husk: ['heart', 25], stag: ['skull', 15], leech: ['drop', 320], maw: ['skull', 90], acolyte: ['siphon', 150], seer: ['siphon', 275], revenant: ['shield', 220], golem: ['ward', 350], twins: ['whirl', 280], shard: ['burst', 350], boss: ['skull', 355], dummy: ['ward', 35] };
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const stars = (r) => '◆'.repeat(r + 1);

class Bar {
  constructor(root) { this.root = root; this.fill = root.querySelector('.fill'); this.lag = root.querySelector('.lag'); this.span = root.querySelector('span'); this.ward = root.querySelector('.ward'); this.v = 1; this.l = 1; this.wait = 0; }
  set(v, dt, text) {
    v = R.clamp(v, 0, 1);
    if (v < this.v - 0.001) this.wait = T.barLagSec;
    if (v >= this.l) this.l = v; else if ((this.wait -= dt) < 0) this.l = Math.max(v, this.l - dt * T.barDrainPerSec * Math.max(0.3, (this.l - v) * 3));
    this.v = v; sx(this.fill, v); if (this.lag) sx(this.lag, this.l); if (text !== undefined && this.span) txt(this.span, text);
  }
  snap(v) { this.v = this.l = v; }
}

// ------------------------------------------------------------ map image
let mapImg = null;
const MAP = { x0: -125, z0: -165, w: 255, h: 305 };
function worldMap() {
  if (mapImg) return mapImg;
  const S = 1.5, c = document.createElement('canvas'); c.width = MAP.w * S; c.height = MAP.h * S;
  const x = c.getContext('2d'), im = x.createImageData(c.width, c.height);
  const tint = { town: [150, 120, 100], wood: [140, 70, 50], fen: [60, 100, 90], reach: [100, 90, 135], sanctum: [130, 50, 60], hollow: [60, 130, 100] };
  for (let j = 0; j < c.height; j++) for (let i = 0; i < c.width; i++) {
    const wx = MAP.x0 + i / S, wz = MAP.z0 + j / S, o = R.openness(wx, wz), k = (j * c.width + i) * 4;
    let col;
    if (o < 0) { const d = Math.max(0.25, 1 + o / 30); col = [52 * d, 36 * d, 44 * d]; }
    else {
      const a = R.areaAt(wx, wz), base = a ? tint[a.id] : [120, 100, 76], h = height(wx, wz), sh = R.clamp(1 + (height(wx - 1.5, wz - 1.5) - h) * -0.25, 0.6, 1.4) * (0.75 + Math.min(1, o / 10) * 0.25);
      col = h < WATER_Y ? [40, 80, 90] : base.map((v) => v * sh);
      if (R.roadDist(wx, wz) < 1.8) col = [205, 180, 140];
    }
    im.data[k] = col[0] * 0.8; im.data[k + 1] = col[1] * 0.8; im.data[k + 2] = col[2] * 0.8; im.data[k + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  x.fillStyle = '#2a1a20';
  for (const p of props) if (p.type === 'house' || p.type === 'heartTree' || p.type === 'ruinTower') { x.beginPath(); x.arc((p.x - MAP.x0) * S, (p.z - MAP.z0) * S, 5, 0, 7); x.fill(); }
  x.fillStyle = '#4a4458'; x.strokeStyle = '#c8a060'; x.lineWidth = 2; x.beginPath(); x.arc((R.ARENA.x - MAP.x0) * S, (R.ARENA.z - MAP.z0) * S, R.ARENA.r * S, 0, 7); x.fill(); x.stroke();
  x.beginPath(); x.arc((R.ARENA.x - MAP.x0) * S, (R.ARENA.z - MAP.z0) * S, 15 * S, 0, 7); x.stroke();
  return (mapImg = c);
}

export class Hud {
  constructor(app) {
    this.app = app; this.plates = new Map(); this.floats = []; this.o = {};
    const f = (id) => { const r = $(id); return { r, img: r.querySelector('img'), lvl: r.querySelector('.lvl'), name: r.querySelector('.fname'), hp: new Bar(r.querySelector('.hp')) }; };
    this.me = f('meFrame'); this.me.ess = new Bar($('meFrame').querySelector('.ess'));
    this.tf = f('tgtFrame'); this.tf.cast = $('tgtFrame').querySelector('.cast'); this.tf.th = $('tgtFrame').querySelector('.threat');
    this.boss = { r: $('bossBar'), hp: new Bar($('bossBar').querySelector('.hp')), cast: $('bossBar').querySelector('.cast'), em: $('bossBar').querySelector('em') };
    this.mm = $('minimap').getContext('2d');
    $('dialog').querySelector('.x').onclick = () => this.g.closeDialog();
    $('dlgOk').onclick = () => this.g.confirmDialog();
    $('sheet').querySelector('.x').onclick = () => this.close();
    $('btnChar').onclick = () => this.toggle('char'); $('btnParty').onclick = () => this.toggle('party'); $('mapBtn').onclick = () => this.toggle('map');
    $('rise').onclick = () => this.g.respawn();
    $('prompt').onclick = () => this.g.interact();
    $('invYes').onclick = () => { if (this.inv) this.g.joinParty(this.inv.id); this.inv = null; show($('invite'), false); };
    $('invNo').onclick = () => { if (this.inv) this.declined.add(this.inv.id); this.inv = null; show($('invite'), false); };
    this.declined = new Set(); this.timers = [];
  }

  bind(g) {
    this.g = g; this.close(); this.floats.forEach((f) => f.e.remove()); this.floats = [];
    for (const p of this.plates.values()) p.e.remove(); this.plates.clear();
    for (const id of ['toasts', 'feed', 'party', 'tracker', 'buffs']) $(id).replaceChildren();
    $('caption').textContent = ''; $('banner').className = ''; this.timers = []; this.bq = [];
    show($('death'), false); show($('dialog'), false); show($('invite'), false);
    this.me.img.src = icon(CLASS_ICON[g.hero.cls]); txt(this.me.name, heroName(g.hero.cls, g.hero.name));
    this.me.hp.snap(1); this.sig = {}; this.lastT = -1; this.slowT = 0;
    this.buildBar(); worldMap();
  }
  later(s, fn) { this.timers.push({ t: s, fn }); }

  // ------------------------------------------------------------ action bar
  buildBar() {
    const g = this.g, bar = $('bar'); bar.replaceChildren();
    const defs = [...g.cls.abilities.map((a, i) => ({ a, act: 'a' + (i + 1) })), { a: PACT, act: 'pact' }, { a: DODGE, act: 'dodge' }, { a: FLASK, act: 'flask' }];
    this.slots = defs.map((d, i) => {
      const b = el('button', 'slot' + (i === 5 ? ' gap' : '')); b.type = 'button'; b.id = 'slot' + i; b.setAttribute('aria-label', d.a.name);
      const cd = el('i', 'cd'), sec = el('span', 'sec'), k = el('kbd');
      b.append(img(icon(d.a.icon)), cd, sec, k);
      const cost = el('span', 'cost' + (d.a.price || d.act === 'pact' ? ' hp' : ''), d.a.cost || (d.a.price ? Math.round(d.a.price * 100) + '%' : d.act === 'pact' ? '15%' : ''));
      b.append(cost);
      this.app.input.pad(b, () => this.app.press(d.act));
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') this.tip(d.a, b); });
      b.addEventListener('pointerleave', () => show($('tip'), false));
      bar.append(b);
      return { ...d, b, cd, sec, k, cost, i };
    });
    this.keys();
  }
  keys() { if (!this.slots) return; for (const s of this.slots) s.k.textContent = keyName(this.app.settings.keys[s.act]); txt($('prompt').firstElementChild, keyName(this.app.settings.keys.interact)); }
  meta(a) {
    const m = [];
    if (a.cost) m.push(`${a.cost} essence`); if (a.price) m.push(`${Math.round(a.price * 100)}% health`); if (a.gain) m.push(`+${a.gain} essence`);
    const r = []; if (a.range) r.push(a.range > 6 ? `${a.range} m` : 'Melee'); if (a.lvl) r.push(a.cast ? `${a.cast}s cast` : 'Instant'); if (a.cd) r.push(`${a.cd}s cooldown`);
    if (a === PACT) { m.push('15% health'); r.push(`${R.PACT_CD}s cooldown`); } if (a === DODGE) r.push(`${T.dodgeCdSec}s cooldown`); if (a === FLASK) r.push(`${T.flaskCharges} charges`);
    return [m.join(' · '), r.join(' · ')];
  }
  tip(a, anchor) {
    const t = $('tip'), [m, r] = this.meta(a);
    t.replaceChildren(el('b', '', a.name), el('div', 'meta', null, [el('span', '', m), el('span', '', r)]), el('p', '', a.text + (a.dmg ? ` (${fmt(a.dmg * this.g.st.power)} damage)` : '')),
      a.lvl > this.g.hero.lvl ? el('p', 'minus', `Requires level ${a.lvl}`) : '', el('code', '', a.sig));
    show(t, true);
    const b = anchor.getBoundingClientRect(), z = t.getBoundingClientRect().width / t.offsetWidth || 1; t.style.left = R.clamp((b.left + b.width / 2) / z - 135, 8, innerWidth / z - 280) + 'px'; t.style.top = Math.max(8, b.top / z - t.offsetHeight - 14) + 'px';
  }
  slotFor(act) { return this.slots.find((s) => s.act === act); }

  // ------------------------------------------------------------ messages
  toast(text, cls = '', d = T.toastSec) {
    if (!text) return;
    const box = $('toasts'), last = box.lastElementChild;
    if (last && last.textContent === text) last.remove();
    const e = el('div', 'toast ' + cls, text); e.style.setProperty('--d', d + 's'); box.append(e);
    while (box.children.length > 3) box.firstElementChild.remove();
    this.later(d, () => e.remove());
  }
  banner(title, sub = '', cls = '', d = T.bannerSec) {
    if (this.bT > 0 && cls === 'small') { if (this.bq.length < 2) this.bq.push([title, sub, cls, d]); return; }
    const b = $('banner'); b.firstElementChild.textContent = title; b.lastElementChild.textContent = sub;
    b.className = ''; void b.offsetWidth; b.style.setProperty('--d', d + 's'); b.className = 'on ' + cls; this.bT = d * (cls === 'small' ? 0.6 : 0.75); this.bEnd = d;
  }
  caption(text) { if (!this.app.settings.captions) return; txt($('caption'), text); this.capT = 2.5; }
  float(o, text, cls = '', h = 2.4) {
    if (this.floats.length > 28) this.floats.shift().e.remove();
    const e = el('div', 'float ' + cls, text); $('floats').append(e);
    const n = (this.fn = ((this.fn || 0) + 1) % 5);
    this.floats.push({ e, x: o.x, y: (o.y ?? height(o.x, o.z)) + h, z: o.z, t: 0, dx: (n - 2) * 16 + (cls === 'hurt' ? -50 : cls === 'heal' ? 50 : 0), big: cls === 'crit' });
  }
  feed(it, note) {
    const r = RARITY[it.rarity], e = el('div', 'lootline', null, [img(itemIcon(it, this.g.hero.cls)), el('span', '', itemName(it, this.g.hero.cls), [note ? el('small', '', note) : null])]);
    e.style.setProperty('--c', r.color); $('feed').append(e);
    while ($('feed').children.length > 4) $('feed').firstElementChild.remove();
    this.later(5, () => e.remove());
  }

  event(type, d) {
    const g = this.g, p = g.p, mh = (m) => Math.min(5, (this.app.mobH[m.kind] || 2) + 0.2);
    switch (type) {
      case 'hit': { const m = d.m, k = m.k.r > 1.5 ? Math.min(1, m.k.r / (R.dist(m, p) || 1)) : 0; this.float({ x: m.x + (p.x - m.x) * k, y: m.y, z: m.z + (p.z - m.z) * k }, fmt(d.n) + (d.crit ? '!' : ''), d.crit ? 'crit' : d.a.dotTick || d.a.id === 'auto' ? 'small' : '', mh(m) * 0.8); break; }
      case 'hurt': this.float(p, '-' + fmt(d.n), 'hurt', 2.2); break;
      case 'absorb': if (d.n > 0) this.float(p, `${d.n} absorbed`, 'small info', 2.6); break;
      case 'heal': this.float(p, '+' + fmt(d.n), 'heal', 2.2); break;
      case 'price': this.float(p, '-' + d.n, 'hurt small', 1.8); break;
      case 'xp': this.float(p, `+${d} XP`, 'xp', 3); break;
      case 'ichor': this.float(p, `+${d} ichor`, 'ichor', 1.6); break;
      case 'refuse': {
        if (d.text) this.toast(d.text, 'err', 1.4);
        const s = this.slots[d.slot]; if (s) { s.b.classList.remove('no'); void s.b.offsetWidth; s.b.classList.add('no'); }
        break;
      }
      case 'toast': this.toast(d); break;
      case 'kicked': this.float(d.m, 'Interrupted!', 'info', mh(d.m)); break;
      case 'area': if (!g.view.boss.phase || d.id !== 'sanctum') this.banner(d.name, d.sub, 'small', 3); break;
      case 'discover': this.toast(`Waystone found: ${d.name}. Travel there from the map.`, 'good'); break;
      case 'levelUp': this.banner(`Level ${d.lvl}`, d.learned.length ? `New ability: ${d.learned.map((a) => a.name).join(', ')}` : 'Your blood runs stronger', '', 3.6); break;
      case 'questAccept': this.toast(`Quest accepted: ${d.q.title}`); this.slowT = 0; break;
      case 'questProgress': this.toast(d.done ? `${d.q.title} complete` : `${d.q.goal.text}: ${d.n}/${d.q.goal.n}`, d.done ? 'good' : '', 2.2); this.bump = d.i; this.slowT = 0; break;
      case 'questDone': this.banner(d.q.title, `Quest complete · +${d.q.xp} XP · +${d.q.ichor} ichor`, 'small', 3); this.slowT = 0; break;
      case 'loot': this.feed(d.it, d.how === 'equip' ? 'Equipped' : d.how === 'salvage' ? 'Salvaged' : d.up ? '▲ Upgrade' : ''); if (d.it.rarity >= 3) this.toast(`${RARITY[d.it.rarity].name}: ${itemName(d.it, g.hero.cls)}`, 'good'); if (this.panel === 'char') this.render(); break;
      case 'recovered': this.toast(`Recovered ${d} ichor`, 'good'); break;
      case 'pact': this.banner('Blood Pact', 'One vein. One wound. One victory.', 'red small', 2.4); break;
      case 'partyJoin': this.toast('You are now in a party', 'good'); if (this.panel === 'party') this.render(); break;
      case 'partyLeave': this.toast('You left the party'); if (this.panel === 'party') this.render(); break;
      case 'bark': { const pl = this.plates.get('o' + d.e.id); d.e.say = d.text; d.e.sayT = g.t + 3.5; if (pl) pl.sayT = 0; break; }
      case 'mobCast': if (d.k.boss) { const c = CAST_NAMES[d.cast.kind]; this.caption(`[Valdris casts ${c[0]}]`); } else if (d.cast.interrupt && d.target === g.link.id) this.caption(`[${d.k.name} begins a chant]`); break;
      case 'bossStart': this.banner('Valdris', 'The Unhandled King', 'red', 3.2); this.caption('[A terrible roar shakes the cathedral]'); break;
      case 'bossPhase': this.banner(d === 2 ? 'Forked Echoes' : 'Unbounded Recursion', d === 2 ? 'Destroy the echoes to break his ward' : 'Valdris fights without limits', 'red small', 3); break;
      case 'bossReset': this.toast('Valdris returns to his throne. Gather yourselves and try again.'); break;
      case 'victory': this.banner('Victory', `Valdris has been handled in ${Math.floor(d.secs / 60)}:${String(Math.floor(d.secs % 60)).padStart(2, '0')}${d.record ? ' · New best!' : ''}`, '', 6); break;
      case 'died': this.close(); txt($('cause'), `Slain by ${d.cause}.`); txt($('causeHint'), d.hint + (d.lost ? ` ${d.lost} ichor lies where you fell.` : '')); show($('death'), true); break;
      case 'respawn': show($('death'), false); this.me.hp.snap(1); break;
      case 'dialog': this.dialog(d); break;
      case 'stride': break;
    }
  }

  // ------------------------------------------------------------ dialog
  dialog(d) {
    const box = $('dialog'), g = this.g; show(box, !!d);
    if (!d) return;
    this.close();
    const q = (s) => box.querySelector(s);
    q('h2').textContent = d.npc.name; q('header span').textContent = d.npc.title;
    const e = d.pick, opts = q('.opts'), goal = q('.goal'), rew = q('.reward');
    opts.replaceChildren(); goal.replaceChildren(); rew.replaceChildren();
    if (e) {
      q('h3').textContent = e.q.title;
      q('.say').textContent = e.s === 'open' ? e.q.offer : e.s === 'ready' ? e.q.done : e.q.progress;
      if (e.s !== 'ready') goal.textContent = e.q.goal.n > 1 ? `${e.q.goal.text}: ${e.s === 'open' ? e.q.goal.n : `${H.qCount(g.hero, e.i)}/${e.q.goal.n}`}` : e.q.goal.text;
      const it = g.rewardFor(e.i), r = el('div', 'ritem', null, [img(itemIcon(it, g.hero.cls)), el('span', '', itemName(it, g.hero.cls))]);
      r.style.setProperty('--c', RARITY[it.rarity].color);
      rew.append(el('div', '', `${fmt(e.q.xp)} experience · ${e.q.ichor} ichor`), r);
    } else {
      q('h3').textContent = ''; q('.say').textContent = d.text;
      for (const o of d.list) opts.append(btn(`${o.s === 'ready' ? '?' : o.s === 'open' ? '!' : '…'} ${o.q.title}`, () => { d.pick = o; this.dialog(d); }, ''));
    }
    $('dlgOk').textContent = !e ? 'Farewell' : e.s === 'open' ? 'Accept' : e.s === 'ready' ? 'Complete quest' : 'Farewell';
    const alt = $('dlgAlt'); let a = null;
    if (d.npc.forge || (e?.q.goal.infuse && e.s === 'active')) a = ['Open pack', () => { g.closeDialog(); this.open('char'); }];
    else if ((d.npc.muster || e?.q.goal.pact) && g.allies().length < 3 && e?.s !== 'ready') a = ['Muster companions', () => { if (e?.s === 'open') g.accept(e.i); g.muster(); g.closeDialog(); }];
    show(alt, !!a); if (a) { alt.textContent = a[0]; alt.onclick = a[1]; }
    q('.scroll').scrollTop = 0;
  }

  // ------------------------------------------------------------ panels
  toggle(n) { if (this.panel === n) this.close(); else this.open(n); }
  open(n) { if (!this.g?.p.alive) return; this.g.closeDialog(); this.panel = n; this.app.sound.play('open'); show($('sheet'), true); $('sheet').dataset.panel = n; this.render(); $('sheetBody').scrollTop = 0; }
  close() { if (!this.panel) return; this.panel = null; show($('sheet'), false); show($('tip'), false); document.activeElement?.blur?.(); }
  render() {
    const body = $('sheetBody'), top = body.scrollTop;
    const [title, kids] = this['p_' + this.panel]();
    $('sheet').querySelector('h2').textContent = title; $('sheet').setAttribute('aria-label', title);
    body.replaceChildren(...kids.filter(Boolean)); body.scrollTop = top;
  }
  p_char() {
    const g = this.g, h = g.hero, st = g.st;
    let sel = this.selItem;
    const where = (it) => (h.gear.includes(it) ? 'gear' : h.bag.includes(it) ? 'bag' : null);
    if (!sel || !where(sel)) sel = this.selItem = h.bag.find((b) => H.itemScore(b) > H.itemScore(h.gear[b.slot])) || h.gear[0] || h.gear.find(Boolean);
    const cell = (it, i, kind) => {
      if (!it) return el('div', 'it', kind === 'gear' ? SLOTS[i].name : '');
      const b = btn(null, () => { this.selItem = it; this.app.sound.play('ui'); this.render(); }, `it r${it.rarity}${it === sel ? ' sel' : ''}`);
      b.style.setProperty('--c', RARITY[it.rarity].color); b.setAttribute('aria-label', itemName(it, h.cls)); b.dataset.kind = kind;
      b.append(img(itemIcon(it, h.cls)));
      if (kind === 'bag') { b.ondblclick = () => { g.equip(h.bag.indexOf(it)); this.render(); }; if (H.itemScore(it) > H.itemScore(h.gear[it.slot])) b.append(el('span', 'up', '▲')); }
      if (it.inf) b.append(el('span', 'inf', '+'.repeat(it.rank)));
      return b;
    };
    const stat = (k, v, c) => el('span', '', k + ' ', [el('b', c, v)]);
    const left = el('div', '', null, [el('h3', '', 'Equipped'), el('div', 'gear', null, h.gear.map((it, i) => cell(it, i, 'gear'))), el('h3', '', `Pack ${h.bag.length}/${H.BAG_MAX}`),
      el('div', 'bag', null, Array.from({ length: H.BAG_MAX }, (_, i) => cell(h.bag[i], i, 'bag')))]);
    const ups = h.bag.filter((b) => H.itemScore(b) > H.itemScore(h.gear[b.slot]));
    const junk = h.bag.filter((b) => !ups.includes(b) && !b.inf);
    const tools = el('div', 'row'); tools.style.marginTop = '10px';
    if (ups.length) tools.append(btn('Equip upgrades', () => { for (let i = 0; i < 12; i++) { const k = h.bag.findIndex((b) => H.itemScore(b) > H.itemScore(h.gear[b.slot])); if (k < 0) break; g.equip(k); } this.render(); }, 'prime small', 'equipAll'));
    if (junk.length) tools.append(btn(`Salvage ${junk.length} weaker (+${junk.reduce((s, b) => s + H.salvageValue(b), 0)})`, () => { for (const b of junk) g.salvage(h.bag.indexOf(b)); this.render(); }));
    if (tools.children.length) left.append(tools);

    const det = el('div', 'detail');
    if (sel) {
      const s = H.itemStats(sel), w = where(sel), cur = w === 'bag' ? H.itemStats(h.gear[sel.slot]) : null, r = RARITY[sel.rarity];
      det.style.setProperty('--c', r.color);
      const line = (k, v, o) => el('p', '', `${v} ${k} `, [cur && v !== o ? el('span', v > o ? 'plus' : 'minus', `(${v > o ? '▲ +' : '▼ '}${v - o})`) : null]);
      det.append(el('h4', '', itemName(sel, h.cls)), el('div', 'sub', `${stars(sel.rarity)} ${r.name} ${SLOTS[sel.slot].name} · Item level ${sel.ilvl}`), line('Power', s.pow, cur?.pow), line('Health', s.hp, cur?.hp));
      if (sel.inf) { const f = INFUSIONS[sel.inf], p = el('p', '', `${f.name} ${'I'.repeat(sel.rank)}: ${f.text(sel.rank)}`); p.style.color = f.color; det.append(p); }
      if (itemFlavor(sel, h.cls)) det.append(el('p', 'fl', itemFlavor(sel, h.cls)));
      if (w === 'bag') det.append(el('div', 'row', null, [btn('Equip', () => { g.equip(h.bag.indexOf(sel)); this.render(); }, 'prime small', 'equipBtn'), btn(`Salvage +${H.salvageValue(sel)}`, () => { g.salvage(h.bag.indexOf(sel)); this.render(); })]));
      const cost = H.infuseCost(sel);
      det.append(el('h3', '', sel.rank >= 3 ? 'Infusion (mastered)' : `Infuse with blood · rank ${sel.rank + 1}`));
      det.append(el('div', 'infuse', null, [1, 2, 3].map((k) => {
        const f = INFUSIONS[k], nr = Math.min(3, sel.rank + 1), maxed = sel.rank >= 3 && sel.inf === k;
        const b = btn(null, () => { if (g.infuse(sel, k)) this.render(); }, 'ghost', 'inf' + k); b.style.setProperty('--c', f.color); b.disabled = maxed || h.ichor < cost;
        b.append(el('span', '', null, [el('b', '', f.name), document.createTextNode(' — ' + f.text(nr))]), el('span', 'ichor', maxed ? '✓' : `${cost}`));
        return b;
      })));
    }
    const abil = el('details', '', null, [el('summary', '', 'Abilities'), ...[...g.cls.abilities, PACT, DODGE, FLASK].map((a) => el('div', 'abil', null, [img(icon(a.icon)), el('div', '', null, [el('b', '', a.name), el('span', 'muted', '  ' + [this.meta(a).filter(Boolean).join(' · '), a.lvl > h.lvl ? `Level ${a.lvl}` : ''].filter(Boolean).join(' · ')), el('div', '', a.text), el('code', '', a.sig)])]))]);
    return [`${heroName(h.cls, h.name)} · ${g.cls.name} ${h.lvl}`, [
      el('div', 'stats', null, [stat('Health', fmt(st.maxHp)), stat('Power', fmt(st.power)), stat('Armour', Math.round(st.armor * 100) + '%'), stat('Critical', Math.round(st.crit * 100) + '%'), stat('Lifesteal', Math.round(st.leech * 100) + '%'), stat('Ichor', '♦ ' + fmt(h.ichor), 'ichor')]),
      el('div', 'cols', null, [left, det]), abil]];
  }
  p_party() {
    const g = this.g, al = g.allies(), out = [];
    const row = (o, sub, b) => el('div', 'li', null, [img(icon(CLASS_ICON[o.cls])), el('div', '', null, [el('b', '', o.name), el('small', '', sub)]), b]);
    const role = (o) => `Level ${o.lvl} ${CLASSES[o.cls].name} · ${CLASSES[o.cls].role}`;
    out.push(el('p', 'muted', 'Parties hold four. Members share kills and quest credit. A Blood Pact binds your health and fury together for 12 seconds.'));
    out.push(el('h3', '', 'Your party'));
    out.push(el('div', 'list', null, [row({ cls: g.hero.cls, name: heroName(g.hero.cls, g.hero.name) + ' (you)' }, role(g.hero)), ...al.map((o) => row(o, role(o) + (o.bot ? ' · Companion' : ' · Player')))]));
    const r = el('div', 'row'); r.style.margin = '10px 0';
    if (al.length < 3) r.append(btn('Muster companions', () => { g.muster(); this.later(0.4, () => this.panel === 'party' && this.render()); this.render(); }, 'prime small', 'muster'));
    if (al.length) r.append(btn('Leave party', () => { g.leaveParty(); this.later(0.4, () => this.panel === 'party' && this.render()); this.render(); }, 'ghost', 'leaveParty'));
    out.push(r);
    const peers = [...g.others.values()].filter((o) => !o.bot && !al.includes(o));
    out.push(el('h3', '', 'Heroes in this realm'));
    if (!g.link.live) out.push(el('p', 'muted', this.app.settings.online ? 'You are playing offline right now. Companions will fight beside you.' : 'Online play is switched off in Settings.'));
    else if (!peers.length) out.push(el('p', 'muted', 'No other heroes are abroad. Invite a friend by sending them this page’s address.'));
    else out.push(el('div', 'list', null, peers.map((o) => row(o, role(o) + (o.party ? ' · In a party' : ''), el('span', 'row', null, [btn('Invite', () => g.invite(o.id)), btn('Join', () => { g.joinParty(o.id); this.later(0.5, () => this.panel === 'party' && this.render()); })])))));
    out.push(el('h3', '', 'Call out'));
    out.push(el('div', 'row', null, EMOTES.map((t, i) => btn(t, () => { this.app.emote(i); this.close(); }))));
    return ['Party', out];
  }
  p_map() {
    const g = this.g, c = el('canvas'); c.id = 'bigmap'; const m = worldMap(); c.width = m.width; c.height = m.height;
    const x = c.getContext('2d'), S = 1.5, P = (wx, wz) => [(wx - MAP.x0) * S, (wz - MAP.z0) * S];
    x.drawImage(m, 0, 0);
    x.textAlign = 'center'; x.lineJoin = 'round';
    const label = (t, wx, wz, col = '#f6dc9c', f = '700 15px Cinzel, serif') => { const [a, b] = P(wx, wz); x.font = f; x.lineWidth = 4; x.strokeStyle = '#000'; x.strokeText(t, R.clamp(a, 70, c.width - 70), b); x.fillStyle = col; x.fillText(t, R.clamp(a, 70, c.width - 70), b); };
    for (const a of R.AREAS) if (a.id !== 'hollow' || g.hero.quests[QUESTS.length - 1] || g.area === a) { label(a.name, a.x, a.z - (a.id === 'town' ? -22 : a.r * 0.55)); }
    for (const q of g.active()) if (q.s === 'active' && !q.q.goal.talk && !q.q.goal.infuse && !q.q.goal.pact) { const [a, b] = P(...q.q.where); x.fillStyle = '#ffc04033'; x.strokeStyle = '#ffc040'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, q.q.goal.n > 1 ? 30 : 12, 0, 7); x.fill(); x.stroke(); }
    this.marks(x, P, 1.5);
    const [a, b] = P(g.p.x, g.p.z); this.arrow(x, a, b, Math.PI - g.p.yaw, 1.6);
    const travel = el('div', 'row', null, R.CAMPS.map((cp, i) => { const known = (g.hero.seen >> i) & 1; const bt = btn(known ? cp.name : '???', () => { if (g.travel(i)) this.close(); else this.toast('You can’t travel during combat', 'err'); }); bt.disabled = !known; return bt; }));
    const log = g.active().map((q) => el('div', 'li', null, [el('div', '', null, [el('b', '', q.q.title + (q.q.side ? ' (optional)' : '')), el('small', '', this.qtext(q))]), btn(g.tracked === q.i ? 'Tracking' : 'Track', () => { g.tracked = q.i; this.slowT = 0; this.render(); })]));
    const side = [el('h3', '', 'Travel by waystone'), travel, el('h3', '', 'Quest log'), log.length ? el('div', 'list', null, log) : el('p', 'muted', g.objective()?.text || 'Every thread in the Vale has been tied off. Valdris will return for those who seek a faster victory.')];
    return ['The Vale of Carmora', [el('div', 'cols', null, [c, el('div', '', null, side)])]];
  }
  qtext(q) { const end = NPCS.find((n) => n.id === q.q.end).name; return q.s === 'ready' ? `Return to ${end}` : q.q.goal.n > 1 ? `${q.q.goal.text}: ${q.n}/${q.q.goal.n}` : q.q.goal.text; }
  arrow(x, a, b, rot, s = 1) { x.save(); x.translate(a, b); x.rotate(rot); x.scale(s, s); x.beginPath(); x.moveTo(0, -8); x.lineTo(6, 6); x.lineTo(0, 3); x.lineTo(-6, 6); x.closePath(); x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 2; x.stroke(); x.fill(); x.restore(); }
  marks(x, P, s = 1) {
    const g = this.g;
    R.CAMPS.forEach((c, i) => { if (!((g.hero.seen >> i) & 1)) return; const [a, b] = P(c.x, c.z); x.fillStyle = '#ff5070'; x.strokeStyle = '#000'; x.lineWidth = 1.5; x.beginPath(); x.arc(a, b, 3.5 * s, 0, 7); x.fill(); x.stroke(); });
    for (const n of g.nodes()) { const [a, b] = P(n.x, n.z); x.fillStyle = '#ffe060'; x.fillRect(a - 2.5 * s, b - 2.5 * s, 5 * s, 5 * s); }
    for (const n of NPCS) { const m = g.marker(n.id); if (m !== 'open' && m !== 'ready') continue; const [a, b] = P(n.x, n.z); x.font = `900 ${16 * s}px Georgia`; x.textAlign = 'center'; x.lineWidth = 3; x.strokeStyle = '#000'; x.fillStyle = '#ffd030'; const ch = m === 'open' ? '!' : '?'; x.strokeText(ch, a, b + 5); x.fillText(ch, a, b + 5); }
    if (g.corpse) { const [a, b] = P(g.corpse.x, g.corpse.z); x.fillStyle = '#f33'; x.font = `900 ${14 * s}px serif`; x.fillText('✝', a, b); }
  }
  minimap() {
    const g = this.g, x = this.mm, p = g.p, m = worldMap(), S = 1.5, Z = 1.7, yaw = this.app.view.camYaw;
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#0d090b'; x.fillRect(0, 0, 200, 200);
    // rotate so that camera-forward is up
    const rot = yaw - Math.PI, cs = Math.cos(rot), sn = Math.sin(rot);
    x.translate(100, 100); x.rotate(rot); x.scale(Z / S, Z / S); x.drawImage(m, -(p.x - MAP.x0) * S, -(p.z - MAP.z0) * S);
    x.setTransform(1, 0, 0, 1, 0, 0);
    const P = (wx, wz) => { const dx = (wx - p.x) * Z, dz = (wz - p.z) * Z; return [100 + dx * cs - dz * sn, 100 + dx * sn + dz * cs]; };
    const want = new Set(g.active().filter((q) => q.s === 'active').flatMap((q) => q.q.goal.kill || []));
    for (const mb of g.mobs) { if (!g.valid(mb) || mb.k.dummy || Math.abs(mb.x - p.x) > 60 || Math.abs(mb.z - p.z) > 60) continue; const [a, b] = P(mb.x, mb.z); x.fillStyle = want.has(mb.kind) ? '#ffd040' : '#ff4030'; x.strokeStyle = '#000'; x.lineWidth = 1; x.beginPath(); x.arc(a, b, mb.k.elite || mb.k.boss ? 5.5 : 3.2, 0, 7); x.fill(); x.stroke(); }
    for (const o of g.others.values()) { if (o.roam) continue; const [a, b] = P(o.x, o.z); x.fillStyle = o.party && o.party === g.me?.party ? '#60f080' : '#60b0ff'; x.beginPath(); x.arc(a, b, 3.5, 0, 7); x.fill(); }
    this.marks(x, P, 1.1);
    const ob = this.ob;
    if (ob?.x !== undefined) { let [a, b] = P(ob.x, ob.z); const d = Math.hypot(a - 100, b - 100); if (d > 88) { a = 100 + ((a - 100) / d) * 88; b = 100 + ((b - 100) / d) * 88; x.fillStyle = '#ffd040'; x.strokeStyle = '#000'; x.lineWidth = 2; x.beginPath(); x.arc(a, b, 6, 0, 7); x.fill(); x.stroke(); } }
    const [na, nb] = [100 + 86 * sn, 100 - 86 * cs]; x.font = '700 15px Cinzel, serif'; x.textAlign = 'center'; x.fillStyle = '#f6dc9c'; x.strokeStyle = '#000'; x.lineWidth = 3; x.strokeText('N', na, nb + 5); x.fillText('N', na, nb + 5);
    this.arrow(x, 100, 100, Math.PI - p.yaw + rot, 1.2);
  }

  // ------------------------------------------------------------ per frame
  castBar(e, m) {
    show(e, !!m?.cast); if (!m?.cast) return;
    const left = Math.max(0, m.castEnd - this.g.t);
    sx(e.firstElementChild, 1 - left / m.cast.dur);
    e.classList.toggle('kick', m.cast.interrupt); e.classList.toggle('lock', !m.cast.interrupt);
    txt(e.lastElementChild, (m.cast.interrupt ? '⚡ ' : '') + CAST_NAMES[m.cast.kind][0]);
  }
  update(dt) {
    const g = this.g, p = g.p, h = g.hero, v = this.app.view;
    for (let i = this.timers.length - 1; i >= 0; i--) { const t = this.timers[i]; if (t && (t.t -= dt) <= 0) { this.timers.splice(i, 1); t.fn(); } }
    if (this.bT > 0 && (this.bT -= dt) <= 0 && this.bq.length) this.banner(...this.bq.shift());
    if (this.bEnd > 0 && (this.bEnd -= dt) <= 0) $('banner').className = '';
    if (this.capT > 0 && (this.capT -= dt) <= 0) txt($('caption'), '');

    txt(this.me.lvl, h.lvl);
    this.me.hp.set(p.hp / g.st.maxHp, dt, `${fmt(Math.ceil(p.hp))} / ${fmt(g.st.maxHp)}`); sx(this.me.hp.ward, p.ward / g.st.maxHp);
    this.me.ess.set(p.ess / T.essenceMax, dt, `${Math.floor(p.ess)} essence`);

    // boss
    const bm = g.mobs[R.BOSS], bs = g.view.boss, inBoss = bs.phase > 0 && Math.hypot(p.x - R.ARENA.x, p.z - R.ARENA.z) < 50;
    show(this.boss.r, inBoss); document.body.classList.toggle('boss', inBoss);
    if (inBoss) { const f = Math.max(0, bm.hp - bm.pred) / bm.max; this.boss.hp.set(f, dt, bs.shield ? 'Warded · slay the echoes' : `${(f * 100).toFixed(1)}%${bm.exposed ? ' · Exposed!' : ''}`); this.boss.hp.root.classList.toggle('shield', bs.shield); const tank = bm.target === g.link.id ? 'you' : g.others.get(bm.target)?.name?.split(' ')[0];
      txt(this.boss.em, (tank ? (bm.target === g.link.id ? '⚔ On you · ' : `Tank: ${tank} · ${g.me?.threat || 0}% threat · `) : '') + `Phase ${bs.phase} · ${Math.floor(bs.time / 60)}:${String(Math.floor(bs.time % 60)).padStart(2, '0')}`); this.castBar(this.boss.cast, bm); }

    // target
    const t = g.tgt, tv = !!t && g.valid(t);
    show(this.tf.r, tv && !(inBoss && t.k.boss)); document.body.classList.toggle('notgt', this.tf.r.hidden);
    if (tv) {
      const hp = Math.max(1, t.hp - t.pred);
      if (this.lastT !== t.i) { this.lastT = t.i; this.tf.hp.snap(hp / t.max); this.tf.img.src = icon(...MOB_ICON[t.kind]); this.tf.r.classList.toggle('elite', !!(t.k.elite || t.k.boss)); txt(this.tf.name, t.k.name); txt(this.tf.lvl, t.k.boss ? '☠' : t.lvl); }
      this.tf.hp.set(hp / t.max, dt, `${fmt(hp)} · ${Math.ceil((hp / t.max) * 100)}%`);
      this.castBar(this.tf.cast, t);
      const th = g.me?.threat || 0, mine = t.target === g.link.id, fighting = t.state === 'fight' && !t.k.dummy;
      const who = mine ? 'you' : g.others.get(t.target)?.name?.split(' ')[0] || '—';
      txt(this.tf.th.firstElementChild, fighting ? (mine ? '⚔ Attacking you' : `Tanking: ${who}`) : t.k.elite ? '★ Elite' : t.k.dummy ? 'Practice' : `Level ${t.lvl}`);
      this.tf.th.classList.toggle('aggro', fighting && mine); sx(this.tf.th.querySelector('i'), fighting ? (mine ? 1 : th / 100) : 0);
    } else this.lastT = -1;

    // warnings
    let warn = '', gold = false;
    if (p.alive) for (const tl of g.teles) {
      if (g.t - tl.start > tl.dur) continue;
      if (tl.shape === 'soak') { if (inBoss && !R.inShape(tl, p.x, p.z)) { warn = CAST_NAMES.burden[1]; gold = true; } }
      else if (R.inShape(tl, p.x, p.z, 0.3)) { warn = CAST_NAMES[tl.kind]?.[1] || 'Move!'; gold = false; break; }
    }
    if (!warn && p.alive) { const c = inBoss && bm.cast?.interrupt ? bm : tv && t.cast?.interrupt ? t : null; if (c) { const k = g.cls.abilities.findIndex((a) => (a.kick || a.hit === R.HIT.KICK || a.hit === R.HIT.STUN) && a.lvl <= h.lvl); warn = k >= 0 ? `Interrupt! Use ${g.cls.abilities[k].name}` : 'Interrupt!'; gold = true; this.kickHint = k; } else this.kickHint = -1; } else this.kickHint = -1;
    const w = $('warn'); if (warn) txt(w, warn); w.classList.toggle('on', !!warn); w.classList.toggle('gold', gold);

    // cast bar
    const cb = $('castBar'); let cf = -1, cn = '';
    if (p.cast) { cf = p.cast.t / p.cast.dur; cn = g.ability(p.cast.i).name; } else if (p.gather) { cf = p.gather.t / T.gatherSec; cn = p.gather.n.name; } else if (p.recall) { cf = 1 - p.recall / T.recallSec; cn = 'Recalling to Providence'; }
    show(cb, cf >= 0); if (cf >= 0) { sx(cb.firstElementChild, cf); txt(cb.lastElementChild, cn); }

    // action bar
    const party = g.party, since = g.t - g.viewT;
    for (const s of this.slots) {
      let cd = 0, max = 1, poor = false, far = false, locked = false, label = '', proc = false;
      if (s.i < 5) {
        const a = s.a; locked = h.lvl < a.lvl; cd = p.cds[s.i]; max = a.cd || 1;
        poor = (a.cost && p.ess < a.cost) || (a.price && p.hp <= a.price * g.st.maxHp);
        far = tv && a.target === 'enemy' && R.dist(p, t) > g.reach(a, t) + 1;
        if (!locked && !a.offGcd && p.gcd > cd) { cd = p.gcd; max = p.gcdMax; }
        label = locked ? `Lv ${a.lvl}` : p.cds[s.i] > 0.05 ? (p.cds[s.i] < 1 ? p.cds[s.i].toFixed(1) : Math.ceil(p.cds[s.i])) : '';
        proc = !locked && !poor && cd <= 0.3 && (this.kickHint === s.i || (a.cost >= 40 && !a.heal) || (a.heal && !a.price && p.hp < g.st.maxHp * 0.5));
        if (locked) cd = 0;
      } else if (s.act === 'pact') { cd = party ? Math.max(0, party.cd - since) : 0; max = R.PACT_CD; label = cd > 0 ? Math.ceil(cd) : ''; proc = this.ob?.kind === 'pact' && cd <= 0; }
      else if (s.act === 'dodge') { cd = p.dodgeCd; max = T.dodgeCdSec; label = cd > 0 ? Math.ceil(cd) : ''; }
      else { cd = p.flaskCd; max = T.flaskCdSec; poor = !p.flasks; label = cd > 0 ? Math.ceil(cd) : ''; txt(s.cost, '×' + p.flasks); proc = p.hp < g.st.maxHp * 0.35 && !poor && cd <= 0; }
      const pc = cd > 0 ? Math.round((cd / max) * 100) : 0;
      if (s.pc !== pc) { s.pc = pc; s.cd.style.setProperty('--p', pc + '%'); }
      txt(s.sec, label);
      const cl = (locked ? 1 : 0) | (poor ? 2 : 0) | (far ? 4 : 0) | (proc ? 8 : 0) | (p.queue?.i === s.i ? 16 : 0);
      if (s.cl !== cl) { s.cl = cl; const c = s.b.classList; c.toggle('locked', locked); c.toggle('poor', !!poor && !locked); c.toggle('far', !!far && !poor); c.toggle('ready', !!proc); c.toggle('queued', !!(cl & 16)); }
    }

    // slow refresh
    if ((this.slowT -= dt) <= 0) { this.slowT = 0.2; this.slow(); }
    for (const r of this.prow || []) { const o = g.others.get(r.id); if (o) { r.bar.set(o.hp / 1000, dt); r.e.classList.toggle('dead', o.hp <= 0); } }

    if (!p.alive) { const b = $('rise'), wt = T.respawnDelaySec - p.deadT; b.disabled = wt > 0; txt(b, wt > 0 ? `Rise again (${Math.ceil(wt)})` : 'Rise again'); }
    this.drawPlates(v); this.drawFloats(v, dt); this.drawGuide(v);
  }

  slow() {
    const g = this.g, h = g.hero, p = g.p, d = $('hud').dataset;
    this.ob = g.objective();
    const need = H.xpNeed(h.lvl); sx($('xp').firstElementChild, need ? h.xp / need : 1); txt($('xp').lastElementChild, need ? `${fmt(h.xp)} / ${fmt(need)} XP` : 'Level 10 · Champion of Carmora');
    txt($('zone'), g.area?.name || 'Vale of Carmora');
    // tracker
    const act = g.active().sort((a, b) => (b.i === this.ob?.i) - (a.i === this.ob?.i) || (b.s === 'ready') - (a.s === 'ready')).slice(0, 4);
    const sig = JSON.stringify([act.map((a) => [a.i, a.n, a.s]), this.ob?.i, this.ob?.kind === 'npc' && this.ob.text]);
    if (sig !== this.sig.q) {
      this.sig.q = sig;
      const rows = act.map((a) => { const b = btn(null, () => { g.tracked = a.i; this.slowT = 0; if (a.q.goal.infuse && a.s === 'active') this.open('char'); else if (a.q.goal.pact && a.s === 'active') this.open('party'); }, `tq ${a.s}${a.i === this.ob?.i ? ' cur' : ''}${a.i === this.bump ? ' bump' : ''}`); b.append(el('b', '', a.q.title), el('span', '', this.qtext(a))); return b; });
      if (this.ob?.kind === 'npc') rows.unshift(el('div', 'tq cur', null, [el('b', '', 'Next quest'), el('span', '', this.ob.text)]));
      $('tracker').replaceChildren(...rows); this.bump = -1;
    }
    // party
    const al = g.allies(), ps = al.map((a) => a.id + a.name).join() + g.ally;
    if (ps !== this.sig.p) {
      this.sig.p = ps;
      this.prow = al.map((o) => { const bar = el('div', 'bar', null, [el('i', 'lag'), el('i', 'fill')]); const e = btn(null, () => { g.ally = g.ally === o.id ? 0 : o.id; this.slowT = 0; }, 'pm' + (g.ally === o.id ? ' sel' : '')); e.style.setProperty('--c', CLASSES[o.cls].color); e.append(img(icon(CLASS_ICON[o.cls])), el('div', 'bars2', null, [el('div', 'n', null, [el('span', '', o.name), el('em', '', CLASSES[o.cls].role)]), bar])); return { id: o.id, e, bar: new Bar(bar) }; });
      $('party').replaceChildren(...this.prow.map((r) => r.e));
      if (this.panel === 'party') this.render();
    }
    $('party').classList.toggle('pact', g.pactOn);
    // buffs
    const bf = p.buffs.map((b) => [b.icon, b.t, b.name]); if (g.pactOn) bf.push(['pact', g.party.pact - (g.t - g.viewT), 'Blood Pact']); if (p.ward > 0) bf.push(['shield', p.wardT, 'Ward']); if (p.striding) bf.push(['dodge', 0, 'Quickened stride']);
    const bsig = bf.map((b) => b[0]).join();
    if (bsig !== this.sig.b) { this.sig.b = bsig; $('buffs').replaceChildren(...bf.map((b) => { const e = el('div', 'buff', null, [img(icon(b[0])), el('b')]); e.title = b[2]; return e; })); }
    bf.forEach((b, i) => txt($('buffs').children[i].lastChild, b[1] ? Math.ceil(b[1]) : ''));
    // prompt
    const n = !g.dialog && !p.gather && !this.panel ? g.nearby() : null;
    show($('prompt'), !!n); show($('tAct'), !!n);
    if (n) { txt($('prompt').lastElementChild, n.label); txt($('tAct'), n.verb); }
    show($('btnChar').querySelector('.dot'), this.ob?.kind === 'infuse' || h.bag.some((b) => H.itemScore(b) > H.itemScore(h.gear[b.slot]) * 1.05));
    // invites
    const inv = g.invites.find((o) => !this.declined.has(o.id));
    if (!g.invites.length) this.declined.clear();
    if (inv !== this.inv) { this.inv = inv || null; show($('invite'), !!inv); if (inv) { $('invite').firstElementChild.textContent = `${inv.name} invites you to their party.`; this.app.sound.play('quest'); } }
    // net
    const peers = [...g.others.values()].filter((o) => !o.bot).length, st = this.app.net.status;
    $('net').dataset.s = st; txt($('net').lastElementChild, st === 'online' ? `Online · ${peers + 1} ${peers ? 'heroes' : 'hero'} in the Vale` : st === 'connecting' ? 'Connecting…' : 'Offline · solo realm');
    this.minimap();
    // machine-readable state for tests
    Object.assign(d, { cls: h.cls, lvl: h.lvl, xp: h.xp, hp: Math.ceil(p.hp), maxhp: g.st.maxHp, ess: Math.floor(p.ess), ichor: h.ichor, x: p.x.toFixed(1), z: p.z.toFixed(1), target: g.target, thp: g.tgt ? Math.ceil(g.tgt.hp) : 0, quests: g.active().length,
      done: h.quests.filter((q) => q === H.DONE).length, party: al.length + (g.party ? 1 : 0), peers, online: g.link.live ? 1 : 0, alive: p.alive ? 1 : 0, ...g.counts, moving: p.speed > 1 ? 1 : 0 });
    this.teach();
    // late hint
    if (this.app.settings.hints && g.t - g.lastProgress > T.hintAfterSec && !g.inCombat && this.ob && g.t - (this.hintT || -99) > 60) { this.hintT = g.t; this.toast(`Tip: ${this.ob.text}${this.ob.x !== undefined ? '. Follow the golden marker.' : '.'}`, '', 5); }
  }

  // One-time nudges, each shown at the moment it matters.
  teach() {
    const g = this.g, p = g.p, s = this.app.settings;
    if (!s.hints || !p.alive || g.hero.lvl > 4 || g.dialog) return;
    const seen = (this.taught ||= new Set()), touch = document.body.classList.contains('touch'), K = (a) => keyName(s.keys[a]);
    const once = (id, text) => { if (seen.has(id) || g.t < (this.teachT || 0)) return; seen.add(id); this.teachT = g.t + 7; this.toast(text, 'tip', 6); };
    const ab = g.cls.abilities, sp = ab.findIndex((a) => a.cost && a.dmg);
    if (!g.counts.casts && g.hero.kills === 0 && g.mobs.some((m) => g.valid(m) && !m.k.dummy && R.dist(m, p) < 22)) once('fight', touch ? 'Tap the large button to strike the nearest foe' : `Press ${K('target')} to target a foe, then ${K('a1')} to attack`);
    else if (sp >= 0 && p.ess >= ab[sp].cost && g.inCombat) once('spend', touch ? `Essence ready: tap the glowing ${ab[sp].name}` : `Essence ready: press ${K('a' + (sp + 1))} to unleash ${ab[sp].name}`);
    else if (g.inCombat && p.hp < g.st.maxHp * 0.5) once('flask', touch ? 'Health is low. Drink a flask!' : `Health is low. Press ${K('flask')} to drink a flask`);
    else if (g.teles.some((t) => t.shape !== 'soak' && R.inShape(t, p.x, p.z))) once('dodge', touch ? 'Leave the red ground, or Sidestep through it' : `Leave the red ground! ${K('dodge')} sidesteps through danger`);
    else if (!g.inCombat && g.hero.bag.some((b) => H.itemScore(b) > H.itemScore(g.hero.gear[b.slot]) * 1.05)) once('gear', touch ? 'You found better gear. Open your character panel to equip it' : `You found better gear. Press ${K('char')} to equip it`);
  }

  plate(key, make) { let p = this.plates.get(key); if (!p) { const e = el('div', 'plate'); p = { e, ...make(e) }; $('plates').append(e); this.plates.set(key, p); } p.seen = this.pf; return p; }
  place(p, x, y, z) { const o = this.app.view.project(x, y, z, this.o); if (!o.vis) { if (!p.hid) { p.e.style.display = 'none'; p.hid = true; } return false; } if (p.hid) { p.e.style.display = ''; p.hid = false; } p.e.style.transform = `translate3d(${o.x.toFixed(1)}px,${o.y.toFixed(1)}px,0)`; return true; }
  drawPlates() {
    const g = this.g, me = g.p; this.pf = (this.pf || 0) + 1;
    if (this.pf % 20 === 1) this.want = new Set(g.active().filter((q) => q.s === 'active').flatMap((q) => q.q.goal.kill || []));
    const mk = (e) => { const n = el('span'), q = el('span', 'q'), f = el('i'), c = el('i'), pc = el('div', 'pc', null, [c]); e.append(n, q, el('div', 'pb', null, [f]), pc); return { n, q, f, c, pc }; };
    for (const m of g.mobs) {
      if (!g.valid(m) || m.k.boss) continue;
      const d = Math.hypot(m.x - me.x, m.z - me.z), sel = m.i === g.target;
      if (!sel && (d > (m.state === 'fight' ? 40 : 26))) continue;
      const p = this.plate('m' + m.i, mk);
      if (!this.place(p, m.x, m.y + this.app.mobH[m.kind] + 0.3, m.z)) continue;
      const cls = `plate ${m.state === 'fight' ? 'foe' : 'idle'}${sel ? ' sel' : ''}`; if (p.cls !== cls) { p.cls = cls; p.e.className = cls; }
      txt(p.n, sel || d < 16 || m.k.elite ? `${m.k.elite ? '★ ' : ''}${m.k.name} ${m.lvl}` : ''); txt(p.q, this.want.has(m.kind) ? '◆' : '');
      const w = Math.round((Math.max(0, m.hp - m.pred) / m.max) * 100); if (p.w !== w) { p.w = w; p.f.style.width = w + '%'; }
      show(p.pc, !!m.cast); if (m.cast) p.c.style.width = (1 - Math.max(0, m.castEnd - g.t) / m.cast.dur) * 100 + '%';
    }
    const simple = (e) => { const n = el('span'), s = el('small'), f = el('i'), b = el('div', 'pb', null, [f]); e.append(n, s, b); return { n, s, f, b }; };
    for (const o of g.others.values()) {
      const d = Math.hypot(o.x - me.x, o.z - me.z), ally = o.party && o.party === g.me?.party, talking = o.sayT > g.t;
      if (d > (o.bot && !ally ? 22 : 45)) continue;
      const p = this.plate('o' + o.id, simple);
      if (!this.place(p, o.x, o.y + 2.9, o.z)) continue;
      const cls = 'plate ' + (ally ? 'ally' : 'peer'); if (p.cls !== cls) { p.cls = cls; p.e.className = cls; }
      txt(p.n, o.name); show(p.b, !!ally); show(p.s, !o.bot); if (!o.bot) txt(p.s, `${CLASSES[o.cls].name} ${o.lvl}`);
      if (ally) p.f.style.width = o.hp / 10 + '%';
      if (talking && p.said !== o.sayT) { p.said = o.sayT; p.bub?.remove(); p.bub = el('div', 'say', o.say); p.e.append(p.bub); } else if (!talking && p.bub) { p.bub.remove(); p.bub = null; }
    }
    if (this.mySay && this.mySay.t > g.t) { const p = this.plate('me', (e) => { e.append(el('div', 'say')); return {}; }); txt(p.e.firstChild, this.mySay.text); this.place(p, me.x, me.y + 3, me.z); }
    for (const n of NPCS) {
      const d = Math.hypot(n.x - me.x, n.z - me.z); if (d > 24) continue;
      const p = this.plate('n' + n.id, (e) => { e.className = 'plate npc'; const a = el('span', '', n.name), b = el('small', '', `<${n.title}>`); e.append(a, b); return {}; });
      this.place(p, n.x, (n.y ??= height(n.x, n.z)) + (n.look === 'checker' ? 4.6 : 3.0), n.z);
    }
    for (const [k, p] of this.plates) if (p.seen !== this.pf) { p.e.remove(); this.plates.delete(k); }
  }
  drawFloats(v, dt) {
    for (let i = this.floats.length - 1; i >= 0; i--) {
      const f = this.floats[i]; f.t += dt; const u = f.t / (T.floatTextSec * (f.big ? 1.25 : 1));
      if (u >= 1) { f.e.remove(); this.floats.splice(i, 1); continue; }
      const o = v.project(f.x, f.y, f.z, this.o);
      const s = f.t < 0.12 ? 1.7 - (f.t / 0.12) * 0.7 : 1, rise = (1 - (1 - u) ** 2) * 60;
      f.e.style.transform = `translate3d(${(o.x + f.dx).toFixed(1)}px,${(o.y - rise).toFixed(1)}px,0) translate(-50%,-50%) scale(${o.vis ? s : 0})`;
      f.e.style.opacity = u > 0.65 ? (1 - u) / 0.35 : 1;
    }
  }
  drawGuide(v) {
    const e = $('guide'), ob = this.ob, g = this.g;
    const on = ob && ob.x !== undefined && g.p.alive && !g.dialog && this.app.settings.guide && !(g.inCombat && ob.kind === 'goal');
    const d = on ? Math.hypot(ob.x - g.p.x, ob.z - g.p.z) : 0;
    show(e, on && d > 7); if (!on || d <= 7) return;
    const o = v.project(ob.x, height(ob.x, ob.z) + 4.5, ob.z, this.o), W = v.w, Hh = v.h, m = 60;
    let x = o.x, y = o.y; const edge = o.behind || x < m || x > W - m || y < m + 40 || y > Hh - 150;
    if (edge) {
      const a = R.wrap(Math.atan2(ob.x - g.p.x, ob.z - g.p.z) - v.camYaw), ang = -a; // screen angle, 0 = up, clockwise
      x = W / 2 + Math.sin(ang) * W * 0.36; y = Hh * 0.48 - Math.cos(ang) * Hh * 0.3;
      e.style.setProperty('--a', ang + 'rad');
    }
    e.classList.toggle('edge', edge);
    e.style.transform = `translate3d(${x.toFixed(0)}px,${y.toFixed(0)}px,0) translate(-50%,-50%)`;
    txt(e.lastElementChild, Math.round(d) + ' m');
  }
}
