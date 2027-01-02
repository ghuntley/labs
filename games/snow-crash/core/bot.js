// A scripted player. Drives attract mode, tests and trailer capture.
import { emptyInput } from './sim.js';
import { navDir } from './levels.js';
import { clamp, wrap } from './util.js';

export class Bot {
  constructor(skill = 1) { this.I = emptyInput(); this.t = 0; this.cool = 0; this.skill = skill; this.holdB = 0; this.lane = null; }
  press(k) { this.I['p' + k] = true; this.I[k] = true; }
  read(g, dt) {
    const I = this.I = emptyInput(); this.t += dt; this.cool -= dt;
    if (g.over) return I;
    const f = this[g.track ? 'ride' : { explore: 'walk', hound: 'walk', duel: 'duel', shoot: 'shoot', talk: 'talk', research: 'talk', puzzle: 'puzzle' }[g.mode]];
    f.call(this, g, I, dt);
    return I;
  }
  tap(k = 'a', gap = 0.25) { if (this.cool <= 0) { this.press(k); this.cool = gap; return true; } return false; }

  ride(g, I, dt) {
    const me = g.me, tr = g.track;
    if (g.kind === 'fly') {
      const r = g.rings.find(r => !r.done) || { x: 0, y: 40 };
      I.x = clamp((r.x - me.x) / 8, -1, 1); I.y = clamp((r.y - me.y) / 6, -1, 1); I.a = g.boost > 0.5; return;
    }
    const look = Math.max(30, me.v * 1.6), sk = g.kind === 'skate';
    let goal = this.goalX ?? me.x;
    if (g.rival && (g.p.joust || g.rival.jet)) goal = g.rival.x + (g.rival.jet ? 0 : (me.x < g.rival.x ? -2.4 : 2.4));
    else if (sk && g.tow && g.tow !== g.gunship) goal = g.tow.x + clamp(me.x - g.tow.x, -2.5, 2.5);
    else if (sk && g.target && g.target !== g.gunship) goal = g.target.x;
    else { const k = g.picks.find(k => !k.got && k.s > me.s + 5 && k.s < me.s + 60); if (k) goal = k.x; }
    // score candidate offsets
    let best = me.x, bs = 1e9; const lim = tr.half - me.hw;
    const things = [];
    for (const c of g.cars) { const d = c.s - me.s; if (d > -c.hl - me.hl && d < look + c.hl && c !== g.tow) things.push(c); }
    for (const o of g.obs) { const d = o.s - me.s; if (!o.gone && !o.ramp && !o.wire && d > -2 && d < look && !(o.soft && !sk) && !g.C.plow) things.push(o); }
    for (let x = -lim; x <= lim + 0.01; x += Math.max(0.8, lim / 10)) {
      let s = Math.abs(x - goal) * 0.5 + Math.abs(x - me.x) * 0.35 + (this.goalX !== undefined ? Math.abs(x - this.goalX) * 0.3 : 0);
      for (const c of things) {
        const gap = Math.abs(c.x - x) - c.hw - me.hw, d = Math.max(0, c.s - me.s);
        const rel = c.v !== undefined ? Math.max(me.v, g.top * 0.8) - c.v : me.v; if (rel < 1 && d > c.hl + 2) continue;
        if (gap < 0.9) s += (60 + (gap < 0.2 ? 60 : 0)) * (1.5 - d / (look + 10));
        // crossing penalty
        if (d < c.hl + me.hl + 1 && (c.x - me.x) * (c.x - x) < 0) s += 40;
      }
      for (const h of g.haz) if (!h.done && Math.abs(h.x - x) < h.r + 1) s += 80;
      for (const c of g.chasers) if ((c.st === 'ram' || (c.st === 'warn' && c.t < 0.5)) && Math.abs(x - me.x) < 3) s += 30;
      if (s < bs) { bs = s; best = x; }
    }
    this.goalX = best;
    I.x = clamp((best - me.x) / 2.5, -1, 1);
    if (sk) {
      if (!g.tow && g.target) this.tap('a', 0.4);
      else if (!g.tow && g.free) this.tap('a', 0.8);
      if (g.tow) { I.c = true; if (g.tow !== g.gunship && g.rope <= 6 && (this.towT = (this.towT || 0) + dt) > 3) { this.towT = 0; this.tap('a'); } }
      const o = g.obs.find(o => !o.gone && !o.ramp && o.s > me.s && o.s - me.s < me.v * 0.3 && Math.abs(o.x - me.x) < o.hw + 0.6);
      if (o && !me.air) { this.press('b'); this.holdB = 0.4; }
    } else {
      I.y = 1;
      if (g.boost > 0.6 || (g.boosting && g.boost > 0.1) || g.chasers.some(c => c.st === 'ram')) I.a = g.boost > 0.15 || g.boosting;
      if (g.C.jump) { const o = g.obs.find(o => !o.gone && !o.ramp && o.s > me.s && o.s - me.s < me.v * 0.25 && Math.abs(o.x - me.x) < o.hw + 0.6); if (o && !me.air) { this.press('b'); this.holdB = 0.4; } }
      else if (g.p.joust) { if (Math.abs(g.rival.s - me.s) < 4.5) this.tap('b', 0.3); }
      else if (g.C.verb === 'Duck') I.b = g.obs.some(o => o.wire && !o.gone && o.s - me.s < 15 && o.s > me.s - 2);
      else if (g.cd <= 0 && things.some(c => c.v !== undefined && Math.abs(c.x - me.x) < 2 && c.s - me.s < 50)) this.tap('b');
    }
    if (this.holdB > 0) { this.holdB -= dt; I.b = true; }
  }

  toward(g, I, tx, tz, dt, k = 1) {
    const [dx, dz] = navDir(g.L, g.me, tx, tz, dt), s = Math.sin(g.camYaw), c = Math.cos(g.camYaw);
    I.x = (dx * c - dz * s) * k; I.y = (-dx * s - dz * c) * k;
  }
  walk(g, I, dt) {
    if (g.roam) { // amble about while listening
      if (!this.amble || g.dist(this.amble) < 1.5 || (this.ambleT -= dt) < 0) { this.amble = g.L.spot(0.3 + ((this.t * 0.37) % 0.6), this.amble && this.amble.x > 0 ? -1 : 1); this.ambleT = 8; }
      this.toward(g, I, this.amble.x, this.amble.z, dt, 0.5); return;
    }
    const t = g.target(); if (!t) return;
    const d = g.dist(t);
    if (g.hound) { this.toward(g, I, t.x, t.z, dt); if (d < 16 && g.heat < 0.75) this.tap('a', 0.5); return; }
    const threat = g.foes.find(f => f.st !== 'down' && f.stun <= 0 && g.dist(f) < 3);
    if (g.goal === 'infiltrate' && g.special >= 1 && g.foes.some(f => g.dist(f) < 14)) this.tap('c');
    if (threat && g.goal !== 'infiltrate') {
      if (g.special >= 1 && g.foes.filter(f => f.st !== 'down' && g.dist(f) < 5).length > 1) this.tap('c');
      else if (threat.st === 'wind' && threat.t < 0.2 && g.me.dashCd <= 0) { this.toward(g, I, t.x, t.z, dt); this.press('b'); return; }
      else if (g.hp > 30 || g.goal === 'struggle') this.tap('a', 0.35);
    }
    if (t === g.guide) { const keep = g.goal === 'tail' ? 10 : 3.5; if (d > keep) this.toward(g, I, t.x, t.z, dt, d > keep + 4 ? 1 : 0.6); return; }
    if ((g.items.includes(t) || t === g.cargo) && d < 2) { this.tap('a', 0.3); return; }
    this.toward(g, I, t.x, t.z, dt);
  }

  duel(g, I, dt) {
    const me = g.me, t = g.target(); if (!t) return;
    const s = Math.sin(g.camYaw), c = Math.cos(g.camYaw);
    const go = (dx, dz) => { const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; I.x = dx * c - dz * s; I.y = -dx * s - dz * c; };
    const sp = g.spears.find(p => !p.dead && Math.hypot(p.x - me.x, p.z - me.z) < 4.5);
    if (sp) { this.press('c'); return; }
    const w = g.foes.find(f => f.st === 'wind' && Math.hypot(f.x - me.x, f.z - me.z) < f.move.reach + 1.5);
    if (w) {
      if (w.move.red) { if (w.t < 0.18) { go(-(w.z - me.z) - me.x * 0.2, (w.x - me.x) - me.z * 0.2); this.press('b'); } return; }
      if (w.t < 0.12) { this.press('c'); return; }
      if (w.t < 0.35) return;
    }
    if (g.foes.some(f => f.st === 'act' && f.move.lunge)) { go(1, 0); this.press('b'); return; }
    if (t.K.ranged) { if (Math.hypot(me.x, me.z) > 2) go(-me.x, -me.z); return; }
    const d = Math.hypot(t.x - me.x, t.z - me.z);
    if (d > 2) go(t.x - me.x, t.z - me.z);
    if (d < 3.2) { if (this.heavy > 0) { this.heavy -= dt; I.a = true; } else if (this.tap('a', 0.3) && t.K.guard && Math.floor(this.t) % 4 === 0) this.heavy = 0.7; }
  }

  shoot(g, I) {
    const live = g.foes.filter(f => f.st !== 'down'); if (!live.length) return;
    const f = live.find(f => f.st === 'aim') || live.sort((a, b) => g.err(a)[0] - g.err(b)[0])[0];
    const [e, r, y, p] = g.err(f);
    I.x = clamp((y - g.yaw) * 8, -1, 1); I.y = clamp((p - g.pitch) * 10, -1, 1);
    if (g.heat > 0.85) this.rest = true; if (g.heat < 0.3) this.rest = false;
    I.a = e < r * 1.2 && !this.rest;
    if (live.some(o => o.st === 'aim' && o.t < 0.3 && o.hp > 60) && g.coverCd <= 0) this.press('b');
  }

  talk(g, I) {
    const gap = g.quick ? 0.02 : this.gap ?? 1.5;
    if (g.topics && !g.open) {
      if (g.kind === 'earth') { const t = g.choices[0], dl = wrap((t.lon - g.lon) * Math.PI / 180) * 57.3; I.x = clamp(dl / 10, -1, 1); I.y = clamp((t.lat - g.lat) / 8, -1, 1); if (g.quick) I.pick = 0; else if (g.near) this.tap('a', 0.5); return; }
      if (this.cool <= 0 && g.age > Math.min(gap, 0.6)) { I.pick = 0; this.cool = gap; } return;
    }
    if (g.narr && g.cur ? g.age > 0.3 && g.narr.cur === g.cur && g.narr.ready : g.age >= gap) this.tap('a', 0.05);
  }

  puzzle(g, I) {
    const gap = g.quick ? 0.1 : 0.7;
    switch (g.type) {
      case 'timing': if (Math.abs(g.pos - g.zone) < g.zw * 0.3 && g.cool <= 0) this.press('a'); break;
      case 'sort': if (this.cool <= 0) { I.pick = g.ans; this.cool = gap; } break;
      case 'memo':
        if (this.cool > 0) break; this.cool = g.quick ? 0.05 : 1.5;
        if (g.page === 1 && !g.reread) I.pick = 1; else if (g.page < 3) I.pick = 0; else if (g.mins >= g.lo + 0.1) I.pick = 2; break;
      case 'calm': I.a = g.v + g.vel * 0.25 < g.band; break;
      case 'code': if (this.cool <= 0) { I.key = g.target[g.typed]; this.cool = g.quick ? 0.03 : 0.18; } break;
      case 'tiles': if (this.cool <= 0) { I.pick = g.tiles.findIndex(t => t % 4); this.cool = gap * 0.4; } break;
    }
  }
}
