// Autopilot used by tests, ?demo and trailer capture. Drives the same inputs a player has.
import { press, moveTo, nearestFoe, foesIn, respawn, finishFloor } from './sim.js';
import { inTele } from './ai.js';
import { dist } from './util.js';
import { walkable } from './level.js';

export const createBot = (o = {}) => ({ t: 0, skill: o.skill ?? 0.8, loot: o.loot ?? true, wait: 0, stuck: 0, lx: 0, lz: 0, deaths: 0, noExit: !!o.noExit, react: o.react ?? 0.3 });

export function drive(b, g, dt = 1 / 60) {
  const p = g.p, I = g.input;
  I.attack = false;
  if (g.done || g.waiting) { I.mx = I.mz = 0; return; }
  if (p.dead) { I.mx = I.mz = 0; if (p.downT > 1.5 && (!g.allies.length || p.downT > 12)) { b.deaths++; respawn(g); } return; }
  b.t -= dt;
  // Reflexes run every few ticks.
  if (b.t > 0) { if (b.hold) I.attack = true; return; }
  b.t = 0.1; b.hold = false; I.mx = I.mz = 0;

  if (p.hp < p.s.maxHp * 0.5 && p.flasks > 0 && !p.hot.length) press(g, 'flask');
  if (p.rampage >= 1 && foesIn(g, p.x, p.z, 7).length >= 3) press(g, 'rampage');

  // Evade telegraphs.
  const danger = g.teles.find(t => (!t.harmless || (!t.aim && t.heavy)) && t.t > b.react * (1.3 - b.skill) + 0.1 && (t.heavy || t.uid % 3 === 0 || p.hp < p.s.maxHp * 0.5) && inTele(t, p.x, p.z, 0.4));
  const pool = g.zones.find(z => z.foe && Math.hypot(z.x - p.x, z.z - p.z) < z.r);
  if ((danger || pool) && b.skill > 0.2) {
    const t = danger || { shape: 'circle', x: pool.x, z: pool.z, r: pool.r };
    let best = null, bs = -1e9;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      for (const r of [2.5, 4.5]) {
        const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
        if (!walkable(g.lv, x, z, 0.4) || !walkable(g.lv, (x + p.x) / 2, (z + p.z) / 2, 0.3)) continue;
        let sc = -r * 0.2;
        for (const o of g.teles) if (!o.aim && inTele(o, x, z, 0.5)) sc -= 10;
        for (const o of g.zones) if (o.foe && Math.hypot(o.x - x, o.z - z) < o.r + 0.3) sc -= 5;
        if (sc > bs) { bs = sc; best = a; }
      }
    }
    if (best !== null) {
      I.mx = Math.sin(best); I.mz = Math.cos(best); p.path = null;
      if (danger && danger.dur - danger.t < 0.4 && p.dodgeN > 0) press(g, 'dodge');
      return;
    }
  }

  const tgt = nearestFoe(g, p.x, p.z, 13, null, true);
  const fighting = tgt && (tgt.awake || !g.open || dist(tgt, p) < 6);
  if (fighting && !(g.open && !b.noExit && b.leave)) {
    const sk = p.s.basicSkill, melee = sk.kind === 'arc', d = dist(tgt, p) - tgt.r;
    const near = foesIn(g, p.x, p.z, 6).length;
    for (let i = 0; i < 4; i++) {
      const s = p.s.skills[i]; if (!s || p.cds[i] > 0 || p.moxie < s.cost) continue;
      let ok;
      switch (s.kind) {
        case 'nova': case 'whirl': case 'orbit': ok = s.at === 'target' ? d < s.range : d < (s.radius || 3) + 0.5; break;
        case 'buff': ok = d < 8 && (near >= 2 || tgt.elite || tgt.boss || p.hp < p.s.maxHp * 0.6); break;
        case 'summon': ok = d < 12; break;
        case 'arc': ok = d < s.range + 1; break;
        case 'cone': ok = d < s.range - 1; break;
        case 'zone': ok = s.at === 'self' ? d < 3 : d < s.range; break;
        case 'dash': ok = d < s.range && d > 1.5; break;
        default: ok = d < (s.range || 9);
      }
      if (ok && press(g, i, { x: tgt.x, z: tgt.z, e: tgt })) return;
    }
    const reach = melee ? sk.range * 0.8 : 7.5;
    if (d <= reach + (melee ? 0.6 : 0)) {
      p.path = null; I.aim = { x: tgt.x, z: tgt.z, e: tgt }; I.attack = b.hold = true;
      if (!melee && d < 2.5 && !p.act && b.skill > 0.5 && (g.t % 3) < 1) { const a = Math.atan2(p.x - tgt.x, p.z - tgt.z); I.mx = Math.sin(a); I.mz = Math.cos(a); I.attack = b.hold = false; }
      return;
    }
    I.aim = null;
    seek(b, g, tgt.x, tgt.z);
    return;
  }
  I.aim = null;
  if (b.loot) {
    let goal = null, gd = g.open ? 14 : 40;
    for (const c of g.chests) if (!c.open) { const d = dist(c, p); if (d < gd) { gd = d; goal = c; } }
    for (const c of g.shrines) if (!c.used) { const d = dist(c, p); if (d < gd) { gd = d; goal = c; } }
    for (const c of g.drops) if (c.k !== 'orb' && !(c.wait > 0) && (c.k !== 'item' || g.hero.bag.length < 24)) { const d = dist(c, p) * 0.7; if (d < gd && d < 20) { gd = d; goal = c; } }
    if (goal && (!g.open || (b.lootT = (b.lootT || 0) + 0.1) < 25)) {
      if (dist(goal, p) < 2 && goal.k === undefined) { press(g, 'use'); return; }
      seek(b, g, goal.x, goal.z); return;
    }
  }
  if (g.open) {
    if (b.noExit) return;
    if (dist(g.lv.exit, p) < 2.5) { if (g.net?.live) g.net.descend(); else finishFloor(g); return; }
    seek(b, g, g.lv.exit.x, g.lv.exit.z); return;
  }
  let far = null, fd = 1e9;
  const warden = g.foes.find(f => (f.warden || f.boss) && f.hp > 0);
  for (const f of g.foes) if (f.hp > 0 && f.i >= 0) { const d = dist(f, p); if (d < fd) { fd = d; far = f; } }
  if (warden && (g.killed / g.total > 0.45)) far = warden;
  if (far) seek(b, g, far.x, far.z);
}

function seek(b, g, x, z) {
  const p = g.p;
  if (Math.hypot(p.x - b.lx, p.z - b.lz) < 0.05) b.stuck += 0.1; else b.stuck = 0;
  b.lx = p.x; b.lz = p.z;
  if (b.stuck > 1) { const a = g.t * 7; g.input.mx = Math.sin(a); g.input.mz = Math.cos(a); if (b.stuck > 1.6) b.stuck = 0; b.re = 0; return; }
  b.re = (b.re || 0) - 0.1;
  if (!p.path || b.re <= 0) { moveTo(g, x, z); b.re = 0.8; }
}
