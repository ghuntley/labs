// Turn-based tactics on a grid. Pure rules: the view replays the events this produces.
import { T, DIFFICULTY, FEEL } from './tuning.js';
import { ABIL, STATUS, CLASSES, ANCESTRY, FOES, ALLIES, GUIDES, COMPANIONS, FOREWARNED } from './data.js';
import { boons, member, fighters, maxHp, kitOf, prof, gainXp, healAll, test } from './rules.js';
import { rng, clamp } from './util.js';

const GOOD = new Set(['ward', 'fury', 'bless', 'guard']);
export const dist = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
const heroDmg = L => 7 + 2.8 * (L - 1), baseHp = L => 22 + 9 * (L - 1);

export function allyFor(S) {
  const order = ['lukanu', 'vorn', 'artus', 'orvex'];
  return order.find(a => S.allies.includes(a)) || GUIDES[S.guide]?.ally || null;
}

export class Battle {
  // o: { lvl, diff, seed, losses, blocks: [[x,y]], aid: {name, cls}, guest }
  constructor(S, foes, o = {}) {
    this.S = S; this.o = o; this.r = rng(o.seed || S.seed + S.rolls * 31 + 7); this.W = T.gridW; this.H = T.gridH;
    this.events = []; this.units = []; this.dooms = []; this.round = 0; this.turn = -1; this.over = null; this.pot = S.pot; this.kills = 0; this.dealt = 0;
    const D = DIFFICULTY[o.diff] || DIFFICULTY.normal, B = this.B = boons(S);
    const L = this.lvl = clamp(o.lvl || S.lvl, Math.max(1, S.lvl - 1), S.lvl + 1);
    const ease = FEEL.assist ? 1 - Math.min(T.maxAssist, (o.losses || 0) * T.assistPerLoss) : 1;
    this.blocks = new Set((o.blocks || this.scatter()).map(([x, y]) => x + y * this.W));

    const team = fighters(S);
    team.forEach((id, i) => {
      const m = member(S, id), c = CLASSES[m.cls], a = ANCESTRY[m.race], max = maxHp(S, id, B);
      this.add({ id, side: 0, name: m.name, cls: m.cls, max, hp: Math.max(1, Math.round(max * Math.max(0.3, S.hp[id] ?? 1))), ac: c.ac + B.ac + (a.ac || 0),
        mv: c.mv + B.mv + (a.mv || 0), hit: 4 + prof(S.lvl) + Math.floor(S.lvl / 4), dmg: heroDmg(S.lvl) * (1 + B.dmg + (a.dmg || 0)), kit: kitOf(S, id, B), init: c.mods[1], ctl: true }, i);
    });
    const ally = o.aid ? 'aid' : allyFor(S);
    if (ally) {
      const A = o.aid ? { name: o.aid.name, kit: CLASSES[o.aid.cls]?.kit.slice(0, 3) || ['slash'], hp: 1, dmg: 1, ac: CLASSES[o.aid.cls]?.ac || 15, mv: 4 } : ALLIES[ally];
      this.add({ id: ally, side: 0, name: A.name, cls: o.aid?.cls, max: Math.round(baseHp(S.lvl) * A.hp), ac: A.ac + Math.floor(S.lvl / 5), mv: A.mv, hit: 3 + prof(S.lvl), dmg: heroDmg(S.lvl) * 0.8 * A.dmg, kit: A.kit, init: 1, ally: true, aid: !!o.aid }, 4);
    }

    // Strength is shared out by weight, so one great beast and a pack both make a fair fight.
    const list = foes.filter(f => FOES[f]), total = list.reduce((s, f) => s + FOES[f].w, 0) || 1;
    const budget = clamp(0.8 + total * 0.08, 0.9, 1.2) * (ally ? 1.12 : 1) * (L <= 1 ? 0.8 : L <= 2 ? 0.9 : 1);
    const hpPool = heroDmg(L) * (11 + Math.min(L, 7) * 0.5) * budget * D.hp * ease * T.enemyHpScale * (1 + T.enemyHpPerLevel * Math.min(L - 1, 8)), dmgPool = baseHp(L) * (1.6 + Math.min(L, 6) * 0.06) * budget * D.dmg * ease * T.enemyDmgScale * (1 + T.enemyDmgPerLevel * Math.min(L - 1, 8));
    const great = list.some(f => FOES[f].boss);
    const hitters = list.reduce((s, f) => s + (FOES[f].still ? 0 : FOES[f].w), 0) || 1;
    list.forEach((f, i) => {
      const F = FOES[f], share = F.w / hitters, acts = F.still ? 1 : Math.max(F.acts || 1, share > 0.8 ? 3 : share > 0.45 ? 2 : 1);
      this.add({ id: f, side: 1, name: F.name, max: Math.max(4, Math.round(hpPool * F.w / total * F.hp)), ac: F.ac + Math.floor(L / 4), mv: F.mv, hit: 6 + Math.floor(L * 0.5),
        dmg: dmgPool * share * F.dmg / (acts === 3 ? 2.5 : acts === 2 ? 1.75 : 1) * (ABIL[F.kit[0]].r <= 2 ? T.meleeFoeScale : 1) * (great ? 1 : T.packDmgScale), kit: F.kit, init: F.mv - 3, acts, boss: !!F.boss, big: !!F.big, undead: !!F.undead, still: !!F.still }, i);
    });
    if (S.flags.godswrath && list.includes('atropal')) for (const u of this.units) if (u.side === 0) { u.max = Math.round(u.max * 1.25); u.hp = u.max; }
    this.edges = [];
    for (const [cond, foe, st, n, note] of FOREWARNED) {
      const hit = this.units.filter(u => u.side === 1 && u.id === foe);
      if (!hit.length || !test(S, cond) || (cond === 'salidaspied' && S.guide !== 'salida')) continue;
      for (const u of hit) u.st[st] = n;
      this.edges.push(note);
    }
    this.order = this.units.map(u => ({ u, v: this.d(20) + u.init + (u.side === 0 ? 2 : 0) })).sort((a, b) => b.v - a.v).map(q => q.u);
    this.next();
  }
  d(n) { return 1 + Math.floor(this.r() * n); }
  scatter() {
    const out = [];
    for (let i = 0; i < 4; i++) out.push([this.r.int(4, 6), this.r.int(0, this.H - 1)]);
    return out;
  }
  add(u, i) {
    u.uid = this.units.length; u.hp ??= u.max; u.st = {}; u.cd = {}; u.miss = 0; u.acts ||= 1; u.down = 0;
    const rows = [3, 5, 2, 6, 4, 1, 7];
    u.y = clamp(rows[i % rows.length], 0, this.H - 1);
    const ranged = ABIL[u.kit[0]].r > 2;
    u.x = u.side === 0 ? (ranged ? 1 : 2) + (u.ally ? 1 : 0) : u.still ? 9 : ranged ? 8 : 7;
    if (u.big) u.y = 3 + (i % 2 ? 2 : 0);
    while (this.at(u.x, u.y) || this.blocked(u.x, u.y)) { u.y = (u.y + 1) % this.H; if (u.y === 0) u.x += u.side ? -1 : 1; }
    this.units.push(u); return u;
  }
  emit(type, o = {}) { this.events.push({ type, ...o }); }
  inside(x, y) { return x >= 0 && y >= 0 && x < this.W && y < this.H; }
  blocked(x, y) { return this.blocks.has(x + y * this.W); }
  at(x, y) { return this.units.find(u => u.x === x && u.y === y && !u.dead); }
  free(x, y) { return this.inside(x, y) && !this.blocked(x, y) && !this.at(x, y); }
  alive(side) { return this.units.filter(u => u.side === side && !u.dead && u.hp > 0); }
  foesOf(u) { return this.alive(1 - u.side); }
  get cur() { return this.order[this.turn]; }

  // ---------------------------------------------------------------- turns
  next() {
    for (let guard = 0; guard < 200 && !this.over; guard++) {
      this.turn++;
      if (this.turn >= this.order.length) this.turn = 0;
      if (this.turn === 0) { this.round++; this.emit('round', { n: this.round }); }
      const u = this.cur;
      if (u.dead) continue;
      if (u.hp <= 0) { u.down++; if (u.down > T.downedRounds && !u.out) { u.out = true; this.emit('out', { u }); } continue; }
      for (const k in u.cd) if (u.cd[k] > 0 && u.cd[k] < 90) u.cd[k]--;
      delete u.st.guard;
      for (const k of ['poison', 'burn']) if (u.st[k]) this.hurt(u, Math.max(1, Math.round(u.max * (u.boss ? 0.03 : 0.07))), null, k);
      if (this.check()) return;
      if (u.dead || u.hp <= 0) continue;
      // telegraphed blows land now
      for (const dm of this.dooms.filter(q => q.u === u)) this.land(dm);
      this.dooms = this.dooms.filter(q => q.u !== u);
      if (this.check()) return;
      u.left = u.st.root ? 0 : u.mv; u.act = u.acts; u.bonus = 1; u.moved = false;
      const stunned = u.st.stun;
      for (const k in u.st) if (--u.st[k] <= 0) delete u.st[k];
      if (stunned) { this.emit('skip', { u }); continue; }
      this.emit('turn', { u });
      return;
    }
  }
  end() { if (!this.over) this.next(); }
  check() {
    if (this.over) return true;
    const foes = this.alive(1);
    // felling the atropal brings the Soulmonger down with it
    if (this.units.some(u => u.id === 'atropal' && u.dead)) for (const f of foes) { f.hp = 0; f.dead = true; this.emit('die', { u: f }); }
    if (!this.alive(1).length) { this.over = 'won'; this.emit('over', { won: true }); }
    else if (!this.alive(0).some(u => !u.ally)) { this.over = 'lost'; this.emit('over', { won: false }); }
    return !!this.over;
  }

  // ---------------------------------------------------------------- movement
  reach(u = this.cur) {
    const seen = new Map([[u.x + u.y * this.W, { x: u.x, y: u.y, c: 0, p: null }]]), q = [seen.values().next().value];
    for (let i = 0; i < q.length; i++) {
      const n = q[i]; if (n.c >= u.left) continue;
      for (const [dx, dy] of DIRS) {
        const x = n.x + dx, y = n.y + dy, k = x + y * this.W;
        if (!this.inside(x, y) || seen.has(k) || this.blocked(x, y)) continue;
        if (dx && dy && (this.blocked(n.x + dx, n.y) || this.blocked(n.x, n.y + dy))) continue;
        const o = this.at(x, y); if (o && (o.side !== u.side || o.hp <= 0)) continue;
        const m = { x, y, c: n.c + 1, p: n }; seen.set(k, m); q.push(m);
      }
    }
    for (const [k, n] of seen) if (n.c && this.at(n.x, n.y)) seen.delete(k);
    return seen;
  }
  path(n) { const p = []; while (n && n.c) { p.unshift({ x: n.x, y: n.y }); n = n.p; } return p; }
  move(x, y) {
    const u = this.cur, n = this.reach(u).get(x + y * this.W);
    if (this.over || !n || !n.c) return false;
    u.x = x; u.y = y; u.left -= n.c; u.moved = true;
    this.emit('move', { u, path: this.path(n) });
    return true;
  }

  // ---------------------------------------------------------------- abilities
  kit(u = this.cur) { return u.ctl ? [...u.kit, 'potion', 'guard', 'dash'] : u.kit; }
  ready(u, id) {
    const a = ABIL[id];
    if (!a || u.cd[id] > 0) return false;
    if (a.k === 'potion' && this.pot <= 0) return false;
    if (a.k === 'doom' && this.dooms.some(d => d.u === u)) return false;
    return a.b ? u.bonus > 0 : u.act > 0;
  }
  flanked(u, t) { return this.alive(u.side).some(o => o !== u && dist(o, t) === 1); }
  odds(u, id, t) {
    const a = ABIL[id];
    if (a.k !== 'hit' || a.sure) return 1;
    return clamp((21 - (this.acOf(t) - this.hitOf(u, t))) / 20, 0.05, 0.95);
  }
  acOf(t) { return t.ac + (t.st.guard ? T.guardAc : 0); }
  hitOf(u, t) { return u.hit + (u.st.bless ? 2 : 0) + (dist(u, t) === 1 && this.flanked(u, t) ? T.flankBonus : 0) + (t.st.stun || t.st.root ? 2 : 0) + (FEEL.pity && u.side === 0 ? Math.min(T.maxPity, u.miss * T.pityPerMiss) : 0); }
  power(u, id, t) {
    const a = ABIL[id]; let p = u.dmg * a.p;
    if (a.sneak && t && (this.flanked(u, t) || t.st.stun || t.st.root || t.st.mark)) p *= 1.6;
    if (a.holy && t?.undead) p *= 1.4;
    if (u.st.fury) p *= 1.3; if (u.st.weak) p *= 0.7;
    if (t?.st.mark) p *= 1.3; if (t?.st.ward) p *= 0.65; if (t?.st.fury && t.cls === 'barbarian') p *= 0.75;
    return p;
  }
  range(u, id, t) { const p = this.power(u, id, t); return [Math.max(1, Math.round(p * 0.75)), Math.max(1, Math.round(p * 1.25))]; }
  // Can `u` aim ability `id` at cell (x, y)?
  can(u, id, x, y, from = u) {
    const a = ABIL[id]; if (!a || !this.inside(x, y)) return false;
    const t = this.at(x, y), d = dist(from, { x, y }), self = x === from.x && y === from.y;
    switch (a.k) {
      case 'hit': case 'hex': return !!t && t.side !== u.side && t.hp > 0 && d <= a.r && (a.k === 'hit' || !t.st[a.st]);
      case 'blast': case 'doom': return a.r === 0 ? self : d <= a.r && !this.blocked(x, y);
      case 'heal': return a.r === 0 ? self && u.hp < u.max : !!t && t.side === u.side && d <= a.r && (t.hp < t.max || !!a.a);
      case 'potion': return !!t && t.side === u.side && d <= 1 && t.hp < t.max;
      case 'buff': return a.r === 0 ? self : !!t && t.side === u.side && t.hp > 0 && d <= a.r;
      case 'blink': return d > 0 && d <= a.r && this.free(x, y);
      case 'guard': case 'wait': case 'dash': return self;
      case 'mend': return !!t && t !== u && t.side === u.side && t.hp > 0 && t.hp < t.max;
    }
    return false;
  }
  area(id, x, y) {
    const a = ABIL[id], r = a.a ?? (a.sweep ? 1 : 0), out = [];
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (this.inside(x + i, y + j)) out.push({ x: x + i, y: y + j });
    return out;
  }
  targets(u, id) { return this.units.filter(t => !t.dead && this.can(u, id, t.x, t.y)); }

  use(id, x, y) {
    const u = this.cur, a = ABIL[id];
    if (this.over || !this.ready(u, id)) return false;
    if (x === undefined) { x = u.x; y = u.y; }
    if (!this.can(u, id, x, y)) return false;
    // a great foe winds up its heavy blow without giving up its turn
    if (a.b) u.bonus--; else if (!(a.k === 'doom' && u.boss)) u.act--;
    if (a.cd) u.cd[id] = a.cd;
    const t = this.at(x, y);
    if (a.leap && dist(u, t) > 1) {
      const spot = DIRS.map(([i, j]) => ({ x: t.x + i, y: t.y + j })).filter(c => this.free(c.x, c.y)).sort((p, q) => dist(p, u) - dist(q, u))[0];
      if (spot) { u.x = spot.x; u.y = spot.y; this.emit('leap', { u, x: u.x, y: u.y }); }
    }
    this.emit('act', { u, id, x, y, t });
    switch (a.k) {
      case 'hit': for (const v of a.sweep ? this.foesOf(u).filter(f => dist(f, u) === 1) : [t]) this.strike(u, id, v); break;
      case 'hex': this.afflict(t, a.st); break;
      case 'blast': for (const v of this.foesOf(u).filter(f => dist(f, { x, y }) <= a.a)) { this.hurt(v, this.vary(this.power(u, id, v)), u, a.fx); if (a.st && v.hp > 0) this.afflict(v, a.st); } break;
      case 'doom': this.dooms.push({ u, id, x, y, cells: this.area(id, x, y) }); this.emit('doom', { u, id, x, y }); break;
      case 'heal': case 'mend': {
        const amt = (u.side === 0 ? heroDmg(this.S.lvl) * 1.5 : heroDmg(this.lvl)) * a.p * (a.k === 'mend' ? 2.2 : 1);
        for (const v of a.a ? this.units.filter(o => o.side === u.side && !o.dead && dist(o, t) <= a.a) : [t]) this.heal(v, this.vary(amt));
        break;
      }
      case 'potion': this.pot--; this.heal(t, Math.round(t.max * (T.potionFrac + (this.S.bond.bram >= T.bondAssistAt ? 0.15 : 0)))); break;
      case 'buff': for (const v of a.a ? this.alive(u.side).filter(o => dist(o, u) <= a.a) : [t]) this.afflict(v, a.st); break;
      case 'guard': u.st.guard = 1; this.emit('status', { u, st: 'guard' }); break;
      case 'dash': if (!u.st.root) u.left += u.mv; break;
      case 'blink': u.x = x; u.y = y; this.emit('leap', { u, x, y, blink: true }); break;
    }
    this.check();
    return true;
  }
  vary(p) { return Math.max(1, Math.round(p * (0.75 + this.r() * 0.5))); }
  strike(u, id, t) {
    const a = ABIL[id], die = this.d(20), crit = die === 20 || (die === 19 && u.side === 0 && u.st.fury);
    const hit = a.sure || crit || (die !== 1 && die + this.hitOf(u, t) >= this.acOf(t));
    if (!hit) { u.miss++; this.emit('miss', { u, t, die }); return; }
    u.miss = 0;
    const n = this.hurt(t, Math.round(this.vary(this.power(u, id, t)) * (crit && !a.sure ? 1.75 : 1)), u, a.fx, crit && !a.sure);
    if (a.drain) this.heal(u, Math.ceil(n / 2));
    if (t.hp > 0) {
      if (a.st && !(u.side === 1 && a.st === 'stun' && this.r() < 0.4)) this.afflict(t, a.st);
      if ((a.push || a.pull) && !t.big && !t.still) {
        const s = a.push ? 1 : -1; if (a.pull && dist(u, t) < 2) return;
        const x = t.x + Math.sign(t.x - u.x) * s, y = t.y + Math.sign(t.y - u.y) * s;
        if (this.free(x, y)) { t.x = x; t.y = y; this.emit('shove', { u: t, x, y }); }
      }
    }
  }
  afflict(t, st) {
    if (t.still && !GOOD.has(st) && st !== 'mark') return;
    if (st === 'stun' && t.boss) { if (t.stunned) st = 'weak'; t.stunned = true; }
    if (st === 'root' && t.boss) st = 'weak';
    // Statuses tick down as the bearer's turn begins, after lingering harm is dealt.
    const n = STATUS[st][1];
    t.st[st] = st === 'stun' || st === 'poison' || st === 'burn' ? n : n + 1;
    this.emit('status', { u: t, st });
  }
  hurt(t, n, by, fx, crit) {
    // once a fight, a killing blow from good health leaves a hero clinging on
    if (FEEL.mercy && t.ctl && !t.saved && n >= t.hp && t.hp > t.max * T.mercyFrac) { n = t.hp - 1; t.saved = true; }
    n = Math.max(0, n); t.hp = Math.max(0, t.hp - n);
    if (by?.side === 0) this.dealt += n;
    this.emit('hurt', { u: t, by, n, fx, crit: !!crit, hp: t.hp });
    if (t.hp <= 0) {
      t.st = {}; this.dooms = this.dooms.filter(d => d.u !== t);
      if (t.side === 1 || t.ally) { t.dead = true; if (t.side === 1) this.kills++; this.emit('die', { u: t, by }); }
      else { t.down = 0; this.emit('down', { u: t, by }); }
    }
    return n;
  }
  heal(t, n) {
    if (t.dead) return;
    const was = t.hp; t.hp = Math.min(t.max, t.hp + n);
    if (was <= 0 && t.hp > 0) { t.down = 0; t.out = false; this.emit('rise', { u: t }); }
    this.emit('heal', { u: t, n: t.hp - was, hp: t.hp });
  }
  land(dm) {
    const a = ABIL[dm.id]; this.emit('land', { u: dm.u, id: dm.id, x: dm.x, y: dm.y });
    for (const v of this.foesOf(dm.u)) if (dist(v, dm) <= a.a) this.hurt(v, this.vary(this.power(dm.u, dm.id, v)), dm.u, a.fx);
  }
  danger(x, y) { return this.dooms.some(d => dist(d, { x, y }) <= ABIL[d.id].a); }
  // Help arriving from another expedition.
  aid(frac = 0.25) { for (const u of this.units) if (u.side === 0 && !u.dead && u.hp < u.max) this.heal(u, Math.round(u.max * frac)); }

  // ---------------------------------------------------------------- the other side, and the autopilot
  score(u, id, x, y, from) {
    const a = ABIL[id], t = this.at(x, y);
    const val = v => { const p = Math.min(v.hp, this.power(u, id, v)); return p * this.odds(u, id, v) + (p >= v.hp ? 6 : 0) + (a.st && !v.st[a.st] ? 3 : 0) + (v.still && this.S.flags.mongerfirst ? 4 : 0) - (v.ally ? u.dmg * 0.5 : 0); };
    switch (a.k) {
      case 'hit': return a.sweep ? this.foesOf(u).filter(f => dist(f, from) === 1).reduce((s, f) => s + val(f), 0) : val(t) + (a.drain && u.hp < u.max * 0.7 ? 3 : 0);
      case 'hex': return a.st === 'stun' ? t.dmg * 1.3 : t.hp > u.dmg * 2 ? u.dmg * 0.9 : 0;
      case 'blast': return this.foesOf(u).filter(f => dist(f, { x, y }) <= a.a).reduce((s, f) => s + val(f), 0) * 0.95;
      case 'doom': { const n = this.foesOf(u).filter(f => dist(f, { x, y }) <= a.a).length; return n ? u.dmg * (1.6 + n * 0.5) : 0; }
      case 'heal': case 'mend': {
        const list = a.a ? this.units.filter(o => o.side === u.side && !o.dead && dist(o, t) <= a.a) : [t];
        return list.reduce((s, v) => s + (v.hp <= 0 ? 30 : v.hp < v.max * 0.55 || a.k === 'mend' ? Math.min(v.max - v.hp, u.dmg * 2.2) * 1.1 : 0), 0);
      }
      case 'potion': return t.ally ? 0 : t.hp <= 0 ? 25 : t.hp < t.max * 0.3 && this.o.potions !== false ? 10 : 0;
      case 'buff': { if (this.round > 3 && a.cd > 50) return 0; const n = a.a ? this.alive(u.side).filter(o => dist(o, from) <= a.a && !o.st[a.st]).length : t.st[a.st] ? 0 : 1; return n * 2; }
      default: return 0;
    }
  }
  best(u, from, bonus) {
    let top = null;
    for (const id of this.kit(u)) {
      const a = ABIL[id]; if (!!a.b !== bonus || !this.ready(u, id)) continue;
      const cells = a.r === 0 ? [from] : this.units.filter(t => !t.dead);
      for (const c of cells) {
        const x = c === u ? from.x : c.x, y = c === u ? from.y : c.y;
        if (!this.can(u, id, x, y, from)) continue;
        const s = this.score(u, id, x, y, from) + (u.side ? this.r() * 2 : 0);
        if (s > 0 && (!top || s > top.s)) top = { id, x, y, s };
      }
    }
    return top;
  }
  // Plays the current unit's whole turn.
  auto() {
    const u = this.cur; if (this.over) return;
    const ox = u.x, oy = u.y, cells = [...this.reach(u).values()];
    const foes = this.foesOf(u), main = ABIL[u.kit[0]], ranged = main.r > 2;
    const near = c => Math.min(...foes.map(f => dist(c, f)));
    // rooted plants creep toward prey so a fight cannot stall
    if (u.side === 1 && u.mv === 0 && !u.still && near(u) > main.r && !u.st.root) { u.left = 3; return this.auto2(u); }
    let pick = null, top = -1e9;
    const place = (c, b) => {
      let s = (b ? b.s : 0) - c.c * 0.05;
      if (u.side === 0 && this.danger(c.x, c.y)) s -= u.dmg * 2.5;
      if (!b) s -= near(c) * 2;
      else if (ranged && near(c) <= 1) s -= 2;
      return s;
    };
    for (const c of cells) {
      u.x = c.x; u.y = c.y;
      const b = this.best(u, c, false), s = place(c, b);
      if (s > top) { top = s; pick = c; }
    }
    u.x = ox; u.y = oy;
    if (pick?.c) this.move(pick.x, pick.y);
    if (top < 0 && u.act > 0 && u.mv > 0 && !u.st.root && near(u) > main.r && !(u.side === 0 && this.dooms.length)) {
      // nothing in reach: press forward
      u.act--; u.left += Math.ceil(u.mv * (u.side ? 0.5 : 1)); this.emit('act', { u, id: 'dash', x: u.x, y: u.y, t: u });
      const c = [...this.reach(u).values()].sort((p, q) => near(p) - near(q))[0];
      if (c?.c) this.move(c.x, c.y);
    }
    this.actOut(u);
  }
  auto2(u) { const mv = u.mv; u.mv = 3; this.auto(); u.mv = mv; }
  actOut(u) {
    for (let i = 0; i < 5 && !this.over && u.hp > 0; i++) {
      const b = this.best(u, u, true) || this.best(u, u, false);
      if (!b) break;
      this.use(b.id, b.x, b.y);
    }
    if (!this.over && u.ctl && u.act > 0) this.use('guard');
    this.end();
  }
  run(limit = 400) { for (let i = 0; i < limit && !this.over; i++) { this.auto(); this.events.length = 0; } return this.over; }

  // Carry the outcome back to the campaign.
  settle() {
    const S = this.S, out = [];
    if (this.over !== 'won') { S.stats.losses++; return out; }
    S.pot = this.pot; S.stats.fights++; S.stats.kills += this.kills; S.rolls++;
    for (const u of this.units) if (u.ctl) S.hp[u.id] = Math.max(0.25, u.hp / u.max);
    healAll(S, 0.25);
    const boss = this.units.some(u => u.boss), xp = Math.round((40 + 45 * this.lvl) * (boss ? 1.8 : 1)), gold = Math.round((8 + 5 * this.lvl) * (boss ? 2.5 : 1) * (1 + this.B.gold));
    S.gold += gold; out.push({ k: 'xp', t: `+${xp} XP` }, { k: 'gold', t: `+${gold} gold` });
    if (this.r() < 0.25) { S.pot++; out.push({ k: 'item', t: 'Found a healing potion' }); }
    gainXp(S, xp, out);
    return out;
  }
}
export const isGood = st => GOOD.has(st);
export const speaker = u => (COMPANIONS[u.id] ? u.id : null);
