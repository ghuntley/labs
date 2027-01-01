// An autopilot that plays through the same inputs a person has. Used by
// tests, attract mode and capture.
import { T, FOES } from './tuning.js';
import { noInput } from './hero.js';
import { PH, usable, callKind } from './sim.js';
import { roomAt } from './levels.js';
import { toU, toV, clamp } from './util.js';
import { getU } from './physics.js';

export class Pilot {
  constructor(o = {}) { this.o = { fight: true, extras: false, skill: true, ...o }; this.reset(); }
  reset() { this.lvl = -1; this.i = 0; this.route = null; this.t = 0; this.pressT = 0; this.holdJump = 0; this.stuckT = 0; this.lastX = 0; this.lastY = 0; this.wait = 0; this.mode = ''; }

  build(L) {
    const r = [];
    L.route.forEach((s, i) => {
      for (const sd of L.side) if (sd.at === i && this.wantSide(sd)) r.push(...sd.steps.map(q => ({ ...q, side: sd.kind })));
      if (s.opt && !this.o.extras && L.objs[s.use]?.type === 'sabotage') return;
      r.push(s);
    });
    return r;
  }
  wantSide(sd) { return this.o.extras === true || (Array.isArray(this.o.extras) && this.o.extras.includes(sd.kind)) || (sd.kind === 'postern' && this.o.extras === true); }

  rejoin(g) {
    const h = g.hero; let best = 0, bd = 1e9;
    this.route.forEach((s, i) => { const d = Math.hypot(s.x - h.x, s.y - h.fy) + (s.x < h.x - 2 ? 6 : 0); if (!s.side && d < bd) { bd = d; best = i; } });
    // never skip an unfinished gate behind the chosen node
    this.i = best;
    for (let i = 0; i < best; i++) if (this.blocking(g, this.route[i])) { this.i = i; break; }
  }
  blocking(g, s) {
    const lv = g.W.levels[g.me.lvl]; if (!lv || g.inLimbo) return false;
    if (s.use !== undefined) { const o = lv.L.objs[s.use]; return o.type === 'seam' && !lv.isDone(o.id); }
    if (s.totem !== undefined || s.quake !== undefined) { const id = s.totem ?? s.quake; return lv.on(id) === lv.L.groups[id].init; }
    return false;
  }

  input(g, dt) {
    const I = noInput(), h = g.hero, W = g.W, b = h.b;
    this.t += dt; this.pressT -= dt; this.holdJump -= dt;
    I.jump = this.holdJump > 0;
    if (W.phase >= PH.WON || h.st === 'dead') return I;
    const press = (k, gap = 0.25) => { if (this.pressT > 0) return false; I[k] = true; this.pressT = gap; return true; };

    if (W.phase === PH.KICK) {
      const off = W.t - W.kick.at;
      if (!g.me.kick && off >= (this.o.kickOff ?? -0.01) && g.kickTried !== W.kick.n) I.useP = true;
      return I;
    }
    const key = g.inLimbo ? 'L' : W.phase === PH.ESCAPE ? 'E' + g.me.lvl : 'H' + g.me.lvl;
    if (key !== this.mode) {
      const first = this.mode === '' || this.mode[0] !== 'L';
      this.mode = key;
      const L = g.view.L;
      this.route = g.inLimbo ? L.route : W.phase === PH.ESCAPE ? (L.escape || []) : this.build(L);
      this.i = 0;
      if (!g.inLimbo && (Math.abs(h.x - L.start.x) > 12 || !first) && W.phase !== PH.ESCAPE) this.rejoin(g);
      if (W.phase === PH.ESCAPE && this.route.length && h.x > L.arena.x1) this.rejoin(g);
    }
    if (this.warpSeen !== g.warp) { if (this.warpSeen !== undefined && this.sameMode === this.mode && !g.inLimbo) this.rejoin(g); this.warpSeen = g.warp; }
    this.sameMode = this.mode;

    // ---- combat
    if (!g.inLimbo && this.o.fight && W.phase === PH.HEIST) {
      if (this.combat(g, I, dt, press)) { this.track(h, dt, true); return I; }
    }
    for (const z of g.zones) if (Math.abs(z.x - h.x) < z.r + 0.6 && z.wait - z.t < 0.5 && W.phase === PH.ESCAPE) { if (h.cd.dash <= 0) I.dashP = true; }

    const s = this.route[this.i];
    if (!s) return I;
    const lv = g.inLimbo ? null : W.levels[g.me.lvl];
    const next = () => { this.i++; this.stuckT = 0; this.wait = 0; };

    // gravity bookkeeping
    if (lv && s.upright !== undefined && lv.rooms[s.upright] !== 0 && roomAt(lv.L, h.x, h.y)?.id === s.upright) { if (lv.callCd <= 0 && press('callP', 0.8)) I.callG = 0; return I; }
    if (lv && s.g !== undefined && !s.exit && b.g !== s.g) {
      const r = roomAt(lv.L, h.x, h.y);
      if (r) { if (lv.callCd <= 0 && press('callP', 0.8)) I.callG = s.g; return I; }
    }
    if (lv && s.exit && b.g === 0 && h.x < s.x - 6 && h.fy < s.y - 3) { this.i = Math.max(0, this.i - 1); return I; }

    const du = toU(b.g, s.x - h.fx, s.y - h.fy), dv = toV(b.g, s.x - h.fx, s.y - h.fy);
    const tol = s.use !== undefined || s.roll !== undefined ? 1.0 : s.jump ? 0.5 : 0.9;
    let arrived = Math.abs(du) < tol && (Math.abs(dv) < 1.6 || s.exit || (!s.hop && s.use === undefined && Math.abs(dv) < 6));
    if (s.exit) arrived = b.g === 0 && h.x > s.x - 3.5;
    if (s.jump && du < 0.3 && b.ground) arrived = true;
    if (s.leap) arrived = false;

    if (arrived || (s.roll !== undefined && lv.rooms[s.roll !== undefined ? s.room : 0] === s.roll)) {
      if (s.roll !== undefined) {
        if (lv.rooms[s.room] === s.roll) { next(); return I; }
        if (lv.callCd <= 0 && b.ground && press('callP', 0.8)) I.callG = s.roll;
        return I;
      }
      if (s.use !== undefined) {
        const o = lv.L.objs[s.use];
        if (lv.isDone(o.id) && o.type !== 'drop') { next(); return I; }
        if (s.reveal && !lv.revealed) { if (h.cd.totem <= 0) press('totemP'); return I; }
        const u = usable(W, g.me, o);
        if (!u) { next(); return I; }
        if (!u.ok) { this.wait += dt; if (o.type === 'drop' && this.wait > 1) { this.seekWhisper(g); } return I; }
        if (Math.abs(getU(b)) < 1 && h.channel < 0 && b.ground) press('useP', 0.4);
        return I;
      }
      if (s.totem !== undefined) { if (!this.blocking(g, s)) next(); else if (h.cd.totem <= 0) press('totemP'); return I; }
      if (s.quake !== undefined) { if (!this.blocking(g, s)) next(); else if (lv.callCd <= 0) press('callP', 0.8); return I; }
      if (s.boss) { if (lv.boss === 2) next(); else if (lv.boss === 1) { I.x = 0; const f = W.foes.find(q => q.k === 'shade' && q.st !== 'dead'); if (f && Math.abs(f.x - h.x) > 6) I.x = Math.sign(f.x - h.x); } return I; }
      if (s.kick) return I;
      if (s.jump) { I.jumpP = I.jump = true; this.holdJump = 0.5; I.x = 1; this.air = true; next(); return I; }
      if (s.hop && !b.ground) return I;
      next(); return I;
    }

    // ---- travel
    I.x = Math.abs(du) < 0.15 ? 0 : clamp(du / 0.8, -1, 1);
    if (Math.abs(I.x) < 0.3 && I.x !== 0) I.x = Math.sign(I.x) * 0.3;
    if (s.exit && b.g !== 0) I.x = 1;
    const jump = () => { I.jumpP = I.jump = true; this.holdJump = 0.45; };
    if (b.ground) {
      this.air = false;
      if (b.wall && I.x) jump();
      else if (dv > 1.0 && Math.abs(du) < (s.hop ? 4.2 : 3.5)) jump();
      else if (I.x && b.g === 0 && dv > -1 && this.gapAhead(g, Math.sign(I.x))) jump();
    } else if (h.air > 0 && this.holdJump < 0.2 && ((b.wall && I.x) || (dv > 0.3 && b.vy < 2 && b.g === 0) || (this.falling(g) ))) jump();

    this.track(h, dt, false);
    if (this.stuckT > 1.2 && b.ground) { jump(); if (this.stuckT > 4) { this.stuckT = 0; if (!g.inLimbo) this.rejoin(g); } }
    return I;
  }
  falling(g) { const b = g.hero.b; return b.g === 0 && b.vy < -3 && g.view.L.pits.some(p => b.x > p.x0 && b.x < p.x1) && g.view.S.ray(b.x, b.y, 0, -1, 8) >= 8 && !g.view.S.query(b.x - 0.3, b.y - 6, b.x + 0.3, b.y).length; }
  gapAhead(g, dir) {
    const h = g.hero, x = h.x + dir * 0.7, S = g.view.S;
    return S.query(x - 0.05, h.fy - 5, x + 0.05, h.fy + 0.1).length === 0;
  }
  track(h, dt, fighting) {
    if (fighting || Math.hypot(h.x - this.lastX, h.y - this.lastY) > 0.5) { this.lastX = h.x; this.lastY = h.y; this.stuckT = 0; } else this.stuckT += dt;
  }
  seekWhisper(g) {
    const lv = g.W.levels[g.me.lvl];
    const i = this.route.findIndex(s => s.use !== undefined && lv.L.objs[s.use].type === 'whisper' && !lv.isDone(s.use));
    if (i >= 0) this.i = i;
    this.wait = 0;
  }

  combat(g, I, dt, press) {
    const h = g.hero, W = g.W, b = h.b, lv = W.levels[g.me.lvl];
    let tgt = null, td = 11;
    for (const f of W.foes) {
      if (f.lvl !== g.me.lvl || !f.aggro || f.st === 'dead' || f.st === 'hidden' || f.st === 'spawn') continue;
      const du = toU(b.g, f.x - b.x, f.y - b.y), dv = toV(b.g, f.x - b.x, f.y - b.y);
      const d = Math.hypot(du, dv * 2);
      if ((Math.abs(dv) < 2.2 || (FOES[f.k].boss) || (f.k === 'gunner' && Math.abs(dv) < 5 && Math.abs(du) < 8)) && d < (FOES[f.k].boss ? 40 : td) && (!tgt || d < td)) {
        if (!lv.S.clear(b.x, b.y, f.x, f.y) && Math.abs(dv) < 2) continue;
        td = d; tgt = f;
      }
    }
    // dodge
    const canDash = h.cd.dash <= 0 && (b.ground || h.airDash);
    for (const z of g.zones) if (Math.abs(z.x - h.x) < z.r + 0.5 && Math.abs(z.y - h.fy) < 3 && z.wait - z.t < 0.45) {
      I.x = h.x >= z.x ? 1 : -1; if (canDash && z.wait - z.t < 0.3) I.dashP = true; if (!this.o.sloppy) return true;
    }
    if (!this.o.sloppy) for (const p of g.bolts) {
      const dx = h.x - p.x, dy = h.y - p.y, along = dx * p.dx + dy * p.dy, off = Math.abs(dx * p.dy - dy * p.dx);
      if (along > 0 && along < p.v * 0.16 && off < 1.2 && canDash) { I.x = h.face; I.dashP = true; return true; }
    }
    if (!tgt) return false;
    const D = FOES[tgt.k], du = toU(b.g, tgt.x - b.x, tgt.y - b.y), dv = toV(b.g, tgt.x - b.x, tgt.y - b.y), ad = Math.abs(du), dir = du < 0 ? -1 : 1;
    for (const f of W.foes) {
      if (f.lvl !== g.me.lvl || f.st !== 'wind' || this.o.sloppy) continue;
      const FD = FOES[f.k], fu = toU(b.g, f.x - b.x, f.y - b.y);
      if (FD.ranged || f.mode === 'knives' || f.mode === 'rain' || f.mode === 'blink') continue;
      const left = (f.windT && FD.boss ? f.windT : FD.wind) - f.stT;
      if (left < 0.14 && Math.abs(fu) < (f.mode === 'lunge' ? 12 : FD.reach + 1.5) && canDash) { I.x = fu < 0 ? -1 : 1; I.dashP = true; return true; }
    }
    if (this.o.skill && h.cd.skill <= 0 && h.role !== 1 && ad < (h.role === 0 ? 7 : 3.5)) {
      const n = W.foes.filter(f => f.lvl === g.me.lvl && f.aggro && f.st !== 'dead' && Math.hypot(f.x - h.x, f.y - h.y) < 8).length;
      if (n >= 2 || D.boss || D.shield) { I.x = dir * 0.5; if (press('skillP')) return true; }
    }
    if (this.o.skill && g.me.lvl === 2 && lv.callCd <= 0 && ad < 8 && (D.shield || D.boss) && callKind(W, 2, h.x, h.y)) { if (press('callP', 0.5)) return true; }
    if (D.boss && h.cd.totem <= 0 && ad < 8 && tgt.st === 'wind') press('totemP');
    // flank shields
    if (D.shield && tgt.face === -dir && tgt.st !== 'stun' && tgt.st !== 'held' && tgt.st !== 'rec' && !(tgt.guardDown > 0) && ad < 3.5) {
      if (canDash && ad < 2.6) { I.x = dir; I.dashP = true; return true; }
      if (!canDash) { I.x = ad < 3 ? -dir : 0; return true; }
    }
    if (dv > 1.8 && b.ground && ad < 4) { I.jumpP = I.jump = true; this.holdJump = 0.45; }
    if (ad > 1.7) { I.x = dir; if (!b.ground || !this.gapAhead(g, dir) || b.g) return true; I.x = 0; return false; }
    if (h.face !== dir) I.x = dir * 0.4;
    if (Math.abs(dv) < 1.8) press('strikeP', this.o.sloppy ? 0.3 : 0.16);
    return true;
  }
}
export { T };
