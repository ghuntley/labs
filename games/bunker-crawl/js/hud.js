// In-play interface: vitals, action bar, minimap, floating numbers and nameplates.
import { $, text, h, ic, fmt, short } from './dom.js';
import { icon } from './icons.js';
import { T, xpFor } from './tuning.js';
import { clamp } from './util.js';
import { ELEMENTS, STATUS } from './stats.js';
import { CLASSES } from './classes.js';
import { RARITY, item, gemInfo } from './loot.js';
import { SHRINES, floorName, stratumOf } from './bestiary.js';
import { IMPLANTS } from './content.js';
import { nearestUse, progressOf } from './sim.js';
import { compare, attrFree, skillFree } from './hero.js';
import { flowField, flowDir } from './level.js';
import { caption } from './sfx.js';

const FONT = 'Barlow, system-ui, sans-serif';
const STREAKS = { 5: 'Scuffle', 10: 'Disturbance', 15: 'Riot', 20: 'Uprising', 30: 'Revolution', 40: 'Regime change' };
const REFUSE = { moxie: 'Not enough Moxie', empty: 'Nothing there', full: 'Already at full health', charge: 'Not charged yet' };
const USE = { chest: c => ['Pry open crate', 'Crack strongbox', 'Plunder vault chest'][c.tier], shrine: s => SHRINES[s.kind].name, note: () => 'Read document', item: () => 'Pick up', exit: (o, g) => (g.open ? 'Take the lift down' : 'Lift locked') };

class Lag {
  constructor() { this.v = 1; this.lag = 1; this.hold = 0; }
  set(v, dt) {
    if (v < this.v - 1e-4) this.hold = T.feel.barHoldSec;
    this.v = v;
    if (this.lag < v) this.lag = v;
    else if ((this.hold -= dt) <= 0) this.lag = Math.max(v, this.lag - dt / T.feel.barDrainSec * 0.6);
    return this;
  }
  reset(v = 1) { this.v = this.lag = v; this.hold = 0; }
}

export class Hud {
  constructor() {
    this.root = $('hud'); this.over = $('over'); this.ctx = this.over.getContext('2d');
    this.mm = $('minimap'); this.mctx = this.mm.getContext('2d');
    this.ab = {};
    for (const b of document.querySelectorAll('#pad .ab')) this.ab[b.dataset.a] = { b, g: b.querySelector('.g'), cd: b.querySelector('.cd'), n: b.querySelector('.n'), key: '', last: '' };
    this.hp = new Lag(); this.tl = new Lag(); this.p3 = [0, 0, 0];
    this.opts = { numbers: true, chatter: true, captions: false, hints: true, guide: true, scale: 1 };
    this.big = false;
  }
  resize() {
    const d = Math.min(devicePixelRatio || 1, 2); this.dpr = d; this.w = innerWidth; this.h = innerHeight;
    this.over.width = Math.round(this.w * d); this.over.height = Math.round(this.h * d);
  }
  reset(g) {
    this.g = g; this.nums = []; this.barks = []; this.hp.reset(1); this.target = null; this.tT = 0; this.slowT = 0; this.bannerT = 0; this.hintT = 0; this.noteT = 0; this.capT = 0; this.comboT = 0; this.queue = []; this.quick = null; this.guideF = null; this.guideT = 0; this.crewKey = this.buffKey = '';
    for (const id of ['banner', 'hint', 'caption', 'combo']) $(id).classList.remove('show');
    $('feed').replaceChildren(); $('note').hidden = true; $('target').hidden = true; $('quickEquip').hidden = true; $('abUse').hidden = true;
    text('floorName', `B${g.floor} · ${floorName(g.floor)}`);
    $('where').style.setProperty('--c', stratumOf(g.floor).color);
    // static map layer
    const N = g.lv.N, c = this.mapC || (this.mapC = document.createElement('canvas')); c.width = c.height = N;
    this.mapImg = c.getContext('2d').createImageData(N, N); this.mapN = -1;
    for (const k in this.ab) { this.ab[k].key = ''; this.ab[k].last = ''; }
    this.resize(); this.slow(g);
  }

  banner(kick, title, sub = '', dur = 2.6, tone = '') {
    const b = $('banner');
    if (this.bannerT > 0.6 && tone !== 'now' && this.queue.length < 3) { this.queue.push([kick, title, sub, dur, tone]); return; }
    text('bKick', kick); text('bTitle', title); text('bSub', sub);
    b.dataset.tone = tone; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); this.bannerT = dur;
  }
  hint(s, dur = 4, force) { if (!this.opts.hints && !force) return; text('hint', s); $('hint').classList.add('show'); this.hintT = dur; }
  feed(s, color = '#e8dcc8', i) {
    const f = $('feed'), e = h('div', { style: `color:${color}` }, i ? ic(i) : null, s); f.prepend(e);
    while (f.children.length > 5) f.lastChild.remove();
    setTimeout(() => e.remove(), 4200);
  }
  num(x, y, z, s, color, size = 1, o = {}) {
    if (this.nums.length > 60) this.nums.shift();
    this.nums.push({ x: x + (Math.random() - 0.5) * 0.8, y, z, s: String(s), color, size, t: 0, life: o.life || 0.85, vx: (Math.random() - 0.5) * 30, ...o });
  }
  refuse(a) { const A = this.ab[a]; if (!A) return; A.b.classList.remove('no'); void A.b.offsetWidth; A.b.classList.add('no'); }
  flash(a) { const A = this.ab[a]; if (!A) return; A.b.classList.remove('hit'); void A.b.offsetWidth; A.b.classList.add('hit'); }

  event(e, g) {
    const P = g.p;
    if (this.opts.captions) { const c = caption(e); if (c) { let dir = ''; if (e.x !== undefined) { const sx = (e.x - P.x) - (e.z - P.z); dir = sx > 3 ? ' →' : sx < -3 ? '← ' : ''; } text('caption', dir.startsWith('←') ? dir + `[${c}]` : `[${c}]` + dir); $('caption').classList.add('show'); this.capT = 2.2; } }
    switch (e.type) {
      case 'hit': {
        if (e.mine) { const f = g.foes.find(f => f.uid === e.uid); if (f && !f.boss) { if (this.target !== f) this.tl.reset(clamp((f.hp + e.n) / f.maxHp)); this.target = f; this.tT = 3; } }
        if (!this.opts.numbers || (!e.mine && !e.crit && Math.random() < 0.6)) break;
        if (e.dot && this.nums.length > 24) break;
        // Rapid ticks on one target fold into a single running number.
        const prev = !e.crit && !e.blocked && this.nums.find(n => n.uid === e.uid && !n.crit && n.t < 0.35);
        if (prev) { prev.v += e.n; prev.s = short(prev.v); break; }
        if (this.nums.length > 36 && !e.crit) break;
        this.num(e.x, e.boss ? 3.4 : 2.1, e.z, (e.blocked ? 'Blocked ' : '') + short(e.n) + (e.crit ? '!' : ''), e.crit ? '#ffd34d' : e.blocked ? '#9aa' : ELEMENTS[e.el]?.color || '#fff', (e.crit ? 1.4 : e.heavy ? 1.15 : 1) * (e.dot || !e.mine ? 0.75 : 1), { uid: e.blocked ? -1 : e.uid, v: e.n, crit: e.crit });
        break;
      }
      case 'hurt': if (this.opts.numbers && !e.dot) this.num(e.x, 2.3, e.z, '−' + short(e.n), '#ff5a4a', 1.1); break;
      case 'heal': if (this.opts.numbers) this.num(e.x, 2.3, e.z, '+' + short(e.n), '#6fe08a', 1.1); break;
      case 'evade': this.num(e.x, 2.3, e.z, 'Evaded', '#cfe', 0.9); break;
      case 'perfect': this.num(e.x, 2.8, e.z, 'Perfect dodge!', '#8fd0ff', 1.4, { life: 1.2 }); break;
      case 'proc': this.num(P.x, 2.8, P.z, e.text, '#ffcf70', 1.1, { life: 1.3 }); break;
      case 'status': if (e.k === 'freeze' || e.k === 'stun') { if (this.nums.length < 20 && Math.random() < 0.4) this.num(e.x, 2.6, e.z, STATUS[e.k].name, STATUS[e.k].color, 0.75); } break;
      case 'cast': if (!e.basic) this.flash(e.slot); break;
      case 'refuse': this.refuse(e.a); if (REFUSE[e.why] && e.a !== 'use' && !(e.a === 'rampage') && (this.refT || 0) <= 0) { this.refT = 1.5; this.num(P.x, 2.7, P.z, e.a === 'flask' && e.why === 'empty' ? 'Flask empty' : REFUSE[e.why], '#aab4c8', 0.9); } break;
      case 'chain': this.combo(`×${e.n + 1}`, 'Chain'); break;
      case 'streak': this.combo(String(e.n), STREAKS[e.n] || 'Streak'); break;
      case 'bark': if (this.opts.chatter) this.bark(e.uid, e.text); break;
      case 'emote': this.bark(e.me ? 'me' : e.uid, e.text, '#8fd8ff'); if (!e.me) this.feed(`${e.name}: ${e.text}`, '#8fd8ff', 'chat'); break;
      case 'crew': this.feed(e.text, '#8fd8ff', 'crew'); break;
      case 'rally': this.feed(e.name === 'You' ? 'You rallied the crew' : `${e.name} rallied the crew`, '#ffd34d', 'rally'); break;
      case 'allydown': this.feed(`${e.name} is down! Stand close to revive`, '#ff8a7a', 'skull'); break;
      case 'allyup': this.feed(`${e.name} is back up`, '#6fe08a', 'crew'); break;
      case 'boss': this.banner(e.title, e.name, `“${e.line}”`, 3.4, 'boss'); break;
      case 'phase': this.bark(g.boss?.uid, e.line, '#ff9a8a', 3); this.banner('', e.n === 3 ? 'Final notice' : 'Escalation', '', 1.6, 'boss'); break;
      case 'bossdead': this.queue.length = 0; this.bannerT = 0; this.banner('Liquidated', e.name, `“${e.line}”`, 4.5, 'gold'); break;
      case 'levelup': this.banner('Moving up in the world', `Level ${e.lv}`, 'New attribute and skill points', 2.6, 'gold'); this.slowT = 0; break;
      case 'rampageReady': this.feed('Rampage ready!', '#ff9a4a', 'rampage'); break;
      case 'rampage': this.banner('', 'Rampage!', 'Faster, harder, unstoppable', 1.5, 'now'); break;
      case 'cleared': this.banner('Access granted', 'The lift is open', 'Follow the marker down', 3, 'green'); this.guideT = 0; break;
      case 'locked': this.hint(`Lift locked. ${e.need}.`, 2.5, true); break;
      case 'lift': this.hint('Waiting for the crew…', 3, true); break;
      case 'shrine': this.banner('Amenity liberated', e.name, e.desc, 2.6); break;
      case 'note': text('noteT', e.title); text('noteB', e.text); $('note').hidden = false; this.noteT = 9; break;
      case 'implant': this.feed(`Implant salvaged: ${IMPLANTS[e.i].name}`, '#7fe0ff', 'chip'); break;
      case 'full': this.hint('Your bag is full. Open Gear to salvage something.', 3, true); break;
      case 'pickup':
        if (e.k === 'item') {
          const it = item(e.code);
          if (e.salvaged) { this.num(e.x, 2.4, e.z, '+scrap', '#aab', 0.7); break; }
          this.feed(`${RARITY[it.r].mark} ${it.name}${e.up ? ' ▲' : ''}`, RARITY[it.r].color, it.slot);
          if (e.up && (!this.quick || it.r >= this.quick[2])) this.offer(e.code);
          this.slowT = 0;
        } else if (e.k === 'scrip') { this.coin = (this.coinT > 0 ? this.coin : 0) + e.n; this.coinT = 1; this.nums = this.nums.filter(n => !n.coin); this.num(e.x, 1.6, e.z, `+${this.coin}`, '#e8c060', 0.8, { coin: 1, vx: 40 }); }
        else if (e.k === 'gilt') this.feed(`+${e.n} gilt`, '#ffb040', 'gilt');
        else if (e.k === 'gem') this.feed(gemInfo(e.id).name, gemInfo(e.id).color, 'gem');
        else if (e.k === 'cache') this.feed(`Recovered ${fmt(e.n)} scrip`, '#e8c060', 'coin');
        break;
    }
  }
  offer(code) {
    const it = item(code), b = $('quickEquip'); this.quick = code; this.quickT = 8;
    b.style.setProperty('--c', RARITY[it.r].color);
    b.replaceChildren(ic(it.slot), h('span', h('small', '▲ Upgrade · tap to equip'), h('b', it.name)));
    b.hidden = false;
  }
  combo(n, l) { text('comboN', n); text('comboL', l); const c = $('combo'); c.classList.remove('show'); void c.offsetWidth; c.classList.add('show'); this.comboT = 1.8; }
  bark(uid, s, color = '#f0e6d8', life = 2.6) { this.barks = this.barks.filter(b => b.uid !== uid).slice(-2); this.barks.push({ uid, s, color, t: 0, life }); }

  // Things that only need checking a few times a second.
  slow(g) {
    const hero = g.hero, p = g.p, pts = attrFree(hero) + skillFree(hero), ups = hero.bag.reduce((n, c) => n + (compare(hero, c) > 0 ? 1 : 0), 0);
    $('ptsBadge').hidden = !pts; text('ptsBadge', pts); $('gearBadge').hidden = !ups; text('gearBadge', ups);
    const pr = progressOf(g);
    let goal, fill;
    if (g.open) { goal = g.waiting ? 'Waiting for the crew' : 'Take the lift down'; fill = 1; }
    else if (g.lv.boss) { goal = `Defeat ${g.boss.name}`; fill = 1 - g.boss.hp / g.boss.maxHp; }
    else { goal = `Clear the floor · ${Math.floor(pr * 100)}% / ${Math.round(T.coop.clearRatio * 100)}%`; fill = pr / T.coop.clearRatio; }
    text('goal', goal); $('goalFill').style.transform = `scaleX(${clamp(fill)})`; $('where').classList.toggle('open', g.open);
    text('lvText', hero.lv); $('xpFill').style.transform = `scaleX(${hero.lv >= T.hero.maxLevel ? 1 : clamp(hero.xp / xpFor(hero.lv))})`;
    Object.assign(this.root.dataset, { kills: g.stats.kills, floor: g.floor, lv: hero.lv, open: g.open ? 1 : 0, allies: g.allies.length });
    // crew
    const ck = g.allies.map(a => `${a.uid}${a.name}${a.dead ? 'd' : ''}${a.away ? 'a' : ''}${Math.ceil(a.hp / a.maxHp * 20)}`).join();
    if (ck !== this.crewKey) {
      this.crewKey = ck;
      $('crewList').replaceChildren(...g.allies.map(a => h('li' + (a.dead ? '.down' : ''), { style: `--c:${CLASSES[a.cls].color}`, data: { remote: a.remote ? 1 : 0 } }, ic(CLASSES[a.cls].id), h('span', a.name, h('small', a.dead ? ' · down' : a.away ? ' · in lift' : a.remote ? '' : ' · AI')), h('div.meter', h('i', { style: `transform:scaleX(${clamp(a.hp / a.maxHp)})` })))));
    }
    const bk = p.buffs.map(b => b.id + Math.ceil(b.t)).join() + (p.rampageT > 0 ? Math.ceil(p.rampageT) : '');
    if (bk !== this.buffKey) { this.buffKey = bk; $('buffs').replaceChildren(...[...(p.rampageT > 0 ? [{ name: 'Rampage', t: p.rampageT }] : []), ...p.buffs].slice(0, 5).map(b => h('span', `${b.name} ${Math.ceil(b.t)}`))); }
    if (this.quick && (!hero.bag.includes(this.quick) || compare(hero, this.quick) <= 0)) { this.quick = null; $('quickEquip').hidden = true; }
    // skills
    const set = (k, sk) => { const A = this.ab[k], key = sk ? sk.id + sk.el : '-'; if (A.key === key) return; A.key = key; A.g.innerHTML = sk ? icon(sk.icon) : ''; A.b.style.setProperty('--c', sk ? ELEMENTS[sk.el].color : '#555'); A.b.classList.toggle('empty', !sk); A.b.setAttribute('aria-label', sk ? sk.name : 'Empty skill slot'); };
    set('attack', p.s.basicSkill); for (let i = 0; i < 4; i++) set(i, p.s.skills[i]);
  }

  cd(k, frac, label, off, on) {
    const A = this.ab[k], q = Math.round(clamp(frac) * 60), key = `${q}|${label}|${off}|${on}`;
    if (A.last === key) return; A.last = key;
    if (A.cd) A.cd.style.setProperty('--p', q / 60);
    if (A.n) A.n.textContent = label;
    A.b.classList.toggle('off', !!off); A.b.classList.toggle('cool', q > 0); A.b.classList.toggle('ready', !!on);
  }

  update(g, view, dt, crew) {
    const p = g.p, s = p.s;
    if ((this.slowT -= dt) <= 0) { this.slowT = 0.2; this.slow(g); this.drawMap(g); }
    for (const [k, id] of [['hintT', 'hint'], ['capT', 'caption'], ['comboT', 'combo']]) if (this[k] > 0 && (this[k] -= dt) <= 0) $(id).classList.remove('show');
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) { $('banner').classList.remove('show'); if (this.queue.length) this.banner(...this.queue.shift()); }
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) $('note').hidden = true;
    if (this.quick && (this.quickT -= dt) <= 0) { this.quick = null; $('quickEquip').hidden = true; }
    this.refT = (this.refT || 0) - dt; this.coinT = (this.coinT || 0) - dt;

    const hp = clamp(p.hp / s.maxHp); this.hp.set(hp, dt);
    $('hpFill').style.setProperty('--v', hp.toFixed(3)); $('hpLag').style.setProperty('--v', this.hp.lag.toFixed(3)); $('hpBar').style.setProperty('--v', clamp(p.barrier / s.maxHp).toFixed(3));
    $('mxFill').style.setProperty('--v', clamp(p.moxie / s.maxMoxie).toFixed(3));
    text('hpText', Math.ceil(p.hp)); text('mxText', Math.floor(p.moxie));
    this.root.dataset.hp = Math.ceil(p.hp); this.root.dataset.maxhp = s.maxHp;
    this.root.classList.toggle('low', hp < 0.35 && !p.dead);

    for (let i = 0; i < 4; i++) { const sk = s.skills[i]; if (!sk) { this.cd(i, 0, '', true); continue; } const c = p.cds[i]; this.cd(i, c / p.cdMax[i], c > 0 ? (c < 1 ? c.toFixed(1) : Math.ceil(c)) : '', c <= 0 && p.moxie < sk.cost * (1 - s.thrift)); }
    this.cd('dodge', p.dodgeN < 1 ? 1 - p.dodgeT / T.dodge.rechargeSec : 0, p.dodgeN, p.dodgeN < 1);
    this.cd('flask', 0, p.flasks, p.flasks < 1, hp < 0.4 && p.flasks > 0);
    this.cd('rampage', p.rampageT > 0 ? 0 : 1 - p.rampage, '', p.rampage < 1 && p.rampageT <= 0, p.rampage >= 1 || p.rampageT > 0);
    if (crew) { const r = crew.rallyLeft(); this.cd('rally', r / T.coop.rallyCooldownSec, '', r > 0); }

    const u = !p.dead && !g.waiting && nearestUse(g);
    const ub = $('abUse'); if (ub.hidden !== !u) ub.hidden = !u;
    if (u) { text('useLbl', USE[u.k](u.o, g)); ub.classList.toggle('locked', u.k === 'exit' && !g.open); }

    // target frame
    this.tT -= dt;
    let t = g.boss && g.boss.awake && !g.boss.dead ? g.boss : this.tT > 0 && this.target && this.target.hp > 0 ? this.target : null;
    const tf = $('target'); if (tf.hidden !== !t) tf.hidden = !t;
    if (t) {
      if (this.shown !== t) { this.shown = t; if (t.boss) this.tl.reset(t.hp / t.maxHp); text('tName', t.name); tf.classList.toggle('boss', t.boss); tf.classList.toggle('elite', t.elite); }
      this.tl.set(clamp(t.hp / t.maxHp), dt);
      $('tFill').style.transform = `scaleX(${this.tl.v})`; $('tLag').style.transform = `scaleX(${this.tl.lag})`;
      text('tMods', [t.boss ? `${t.d.title} · phase ${t.phase}/3` : t.warden ? 'Floor warden' : '', ...t.mods.map(m => m.name), ...Object.keys(t.st).slice(0, 3).map(k => STATUS[k].name)].filter(Boolean).join(' · '));
    }
    this.drawOver(g, view, dt);
  }

  // Direction to the objective along walkable floor.
  guide(g, dt) {
    if ((this.guideT -= dt) <= 0) {
      this.guideT = 1;
      let goal = g.open ? g.lv.exit : null;
      if (!goal) { let bd = 1e9; for (const f of g.foes) if (f.hp > 0 && f.i >= 0) { const d = Math.hypot(f.x - g.p.x, f.z - g.p.z) - (f.boss ? 1000 : 0); if (d < bd) { bd = d; goal = f; } } }
      this.goal = goal;
      if (goal) this.guideF = flowField(g.lv, goal.x, goal.z, this.guideF, 400);
    }
    if (!this.goal || !this.guideF) return null;
    let x = g.p.x, z = g.p.z;
    for (let i = 0; i < 5; i++) { const d = flowDir(g.lv, this.guideF, x, z); if (!d) break; x += d[0]; z += d[1]; }
    return Math.hypot(x - g.p.x, z - g.p.z) < 0.5 ? null : { x, z };
  }

  drawOver(g, view, dt) {
    const c = this.ctx, r = view.r, W = this.w, H = this.h, S = this.opts.scale * clamp(Math.min(W, H) / 600, 0.85, 1.3), P = this.p3;
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0); c.clearRect(0, 0, W, H);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const label = (s, x, y, size, col, wt = 700) => { c.font = `${wt} ${Math.round(size * S)}px ${FONT}`; c.lineWidth = 3.5; c.strokeStyle = 'rgba(0,0,0,.85)'; c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); };
    const on = (x, y, z) => { r.project(x, y, z, P); return P[2] > 0 && P[0] > -50 && P[0] < W + 50 && P[1] > -50 && P[1] < H + 50; };
    const bar = (x, y, w, v, col, hh = 5) => { c.fillStyle = 'rgba(0,0,0,.75)'; c.fillRect(x - w / 2 - 1, y - 1, w + 2, hh + 2); c.fillStyle = col; c.fillRect(x - w / 2, y, w * clamp(v), hh); };

    // loot labels, nudged apart
    const placed = [];
    for (const d of g.drops) {
      if (d.k !== 'item' || d.fly || d.t < 0.4 || !on(d.x, 0.8, d.z)) continue;
      const it = item(d.code); if (it.r === 0 && placed.length > 6) continue;
      const s = (RARITY[it.r].mark ? RARITY[it.r].mark + ' ' : '') + it.name; c.font = `700 ${Math.round(13 * S)}px ${FONT}`;
      const w = c.measureText(s).width + 12, hh = 19 * S; let y = P[1];
      for (let k = 0; k < 8 && placed.some(q => Math.abs(q[0] - P[0]) < (q[2] + w) / 2 && Math.abs(q[1] - y) < hh); k++) y -= hh + 1;
      placed.push([P[0], y, w]);
      c.fillStyle = 'rgba(8,6,5,.78)'; c.fillRect(P[0] - w / 2, y - hh / 2, w, hh); c.fillStyle = RARITY[it.r].color; c.fillRect(P[0] - w / 2, y + hh / 2 - 1.5, w, 1.5); c.fillText(s, P[0], y + 1);
      if (placed.length > 14) break;
    }
    for (const f of g.foes) {
      if (f.hp <= 0 || f.boss || !f.awake || (f.hp >= f.maxHp && !f.elite)) continue;
      const a = view.actors.get(f.uid); if (!on(f.x, (a?.h || 2) + 0.35, f.z)) continue;
      bar(P[0], P[1], (f.elite ? 64 : 40) * S, f.hp / f.maxHp, f.elite ? '#f0a030' : '#e0402e', f.elite ? 6 : 4);
      if (f.elite) label('◆ ' + f.name, P[0], P[1] - 10 * S, 12, '#ffc860');
    }
    for (const a of g.allies) {
      if (a.hidden || !on(a.x, a.dead ? 1 : 2.5, a.z)) continue;
      label(a.dead ? `✚ Revive ${a.name}` : a.name, P[0], P[1] - 9 * S, 13, a.dead ? '#7dffa0' : '#9fdcff');
      if (!a.dead) bar(P[0], P[1], 40 * S, a.hp / a.maxHp, '#58c890', 4);
    }
    if (g.lost && on(g.lost.x, 1.5, g.lost.z)) label(`${g.lost.n} scrip`, P[0], P[1], 13, '#ffd060');

    // objective pointer
    const fighting = g.foes.some(f => f.awake && f.hp > 0 && Math.abs(f.x - g.p.x) < 12 && Math.abs(f.z - g.p.z) < 12);
    if (this.opts.guide && !g.p.dead && !g.waiting && (g.open || !fighting)) {
      const q = this.guide(g, dt);
      if (q && Math.hypot(this.goal.x - g.p.x, this.goal.z - g.p.z) > 5) {
        r.project(g.p.x, 0, g.p.z, P); const ox = P[0], oy = P[1]; r.project(q.x, 0, q.z, P);
        const an = Math.atan2(P[1] - oy, P[0] - ox), R = (g.open ? 78 : 64) * S + Math.sin(view.time * 5) * 4;
        c.save(); c.translate(ox + Math.cos(an) * R, oy + Math.sin(an) * R * 0.8); c.rotate(an); c.scale(S, S);
        c.globalAlpha = g.open ? 0.95 : 0.5; c.beginPath(); c.moveTo(12, 0); c.lineTo(-6, -10); c.lineTo(-2, 0); c.lineTo(-6, 10); c.closePath();
        c.fillStyle = g.open ? '#5dffa0' : '#e8c890'; c.strokeStyle = '#000'; c.lineWidth = 2.5; c.stroke(); c.fill(); c.restore();
      }
    }
    for (const b of this.barks) {
      b.t += dt;
      const o = b.uid === 'me' ? g.p : g.foes.find(f => f.uid === b.uid && f.hp > 0) || g.allies.find(a => a.uid === b.uid);
      if (!o) { b.t = b.life; continue; }
      if (!on(o.x, (view.actors.get(o.uid)?.h || 2.2) + 1.1, o.z)) continue;
      c.globalAlpha = clamp(Math.min(b.t * 6, (b.life - b.t) * 3));
      c.font = `italic 600 ${Math.round(14 * S)}px ${FONT}`; const w = c.measureText(b.s).width + 16, x = clamp(P[0], w / 2 + 6, W - w / 2 - 6);
      c.fillStyle = 'rgba(10,8,6,.8)'; c.beginPath(); c.roundRect ? c.roundRect(x - w / 2, P[1] - 13 * S, w, 26 * S, 6) : c.rect(x - w / 2, P[1] - 13 * S, w, 26 * S); c.fill();
      c.fillStyle = b.color; c.fillText(b.s, x, P[1] + 1); c.globalAlpha = 1;
    }
    this.barks = this.barks.filter(b => b.t < b.life);
    for (const n of this.nums) {
      n.t += dt; const u = n.t / n.life; if (u >= 1 || !on(n.x, n.y, n.z)) continue;
      const pop = u < 0.12 ? 1 + (0.12 - u) * 5 : 1;
      c.globalAlpha = clamp((1 - u) * 3);
      label(n.s, P[0] + n.vx * u, P[1] - (1 - (1 - u) ** 2) * 46 * S, 17 * n.size * pop, n.color, 800);
    }
    c.globalAlpha = 1;
    this.nums = this.nums.filter(n => n.t < n.life);
  }

  drawMap(g) {
    const N = g.lv.N, c = this.mctx, size = this.big ? 420 : 160;
    if (this.mm.width !== size) this.mm.width = this.mm.height = size;
    let n = 0; for (let i = 0; i < N * N; i++) n += g.explored[i];
    if (n !== this.mapN) {
      this.mapN = n; const d = this.mapImg.data, G = g.lv.grid;
      for (let i = 0; i < N * N; i++) {
        const seen = g.explored[i], wall = !G[i] && (G[i - 1] || G[i + 1] || G[i - N] || G[i + N]);
        const v = !seen ? 0 : G[i] ? 1 : wall ? 2 : 0;
        d[i * 4] = v === 2 ? 200 : 120; d[i * 4 + 1] = v === 2 ? 170 : 105; d[i * 4 + 2] = v === 2 ? 130 : 90; d[i * 4 + 3] = v === 2 ? 230 : v ? 110 : 0;
      }
      this.mapC.getContext('2d').putImageData(this.mapImg, 0, 0);
    }
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, size, size);
    const k = this.big ? size / (N * 2) * 1.25 : 3.2, cx = this.big ? N : g.p.x, cz = this.big ? N : g.p.z;
    // Rotate to match the camera, which looks toward -x,-z.
    c.translate(size / 2, size / 2); c.rotate(Math.PI / 4); c.scale(k, k); c.translate(-cx, -cz);
    c.imageSmoothingEnabled = false; c.drawImage(this.mapC, 0, 0, N * 2, N * 2);
    const seen = o => g.explored[Math.floor(o.z / 2) * N + Math.floor(o.x / 2)];
    const dot = (o, r, col, sq) => { c.fillStyle = col; c.beginPath(); if (sq) c.rect(o.x - r, o.z - r, r * 2, r * 2); else c.arc(o.x, o.z, r, 0, 7); c.fill(); };
    const u = 3.2 / k;
    for (const o of g.chests) if (!o.open && seen(o)) dot(o, 0.9 * u, '#e8c060', 1);
    for (const o of g.shrines) if (!o.used && seen(o)) dot(o, 1.1 * u, SHRINES[o.kind].color);
    for (const o of g.notes) if (!o.read && seen(o)) dot(o, 0.7 * u, '#fff', 1);
    for (const f of g.foes) if (f.hp > 0 && (f.awake || seen(f))) dot(f, (f.boss ? 1.8 : f.elite ? 1.2 : 0.7) * u, f.elite ? '#ffa030' : '#ff4030');
    if (g.open || seen(g.lv.exit)) { const e = g.lv.exit; c.strokeStyle = g.open ? '#5dffa0' : '#ff5040'; c.lineWidth = 0.8 * u; c.strokeRect(e.x - 1.6 * u, e.z - 1.6 * u, 3.2 * u, 3.2 * u); if (g.open) dot(e, u, '#5dffa0', 1); }
    if (g.lost) dot(g.lost, 1.3 * u, '#ffe080');
    for (const a of g.allies) dot(a, 1.1 * u, a.dead ? '#7dffa0' : '#58b8ff');
    c.save(); c.translate(g.p.x, g.p.z); c.rotate(-g.p.face); c.scale(u * 1.3, u * 1.3);
    c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 0.4; c.beginPath(); c.moveTo(0, 2); c.lineTo(1.4, -1.4); c.lineTo(0, -0.6); c.lineTo(-1.4, -1.4); c.closePath(); c.fill(); c.stroke(); c.restore();
  }
}
