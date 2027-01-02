// Autopilot. Plays through the same inputs as a person, with safety nets so a scripted fight always ends.
import { clamp, dampAngle, dist, dist2, yawTo, wrap } from '../core/util.js';
import { TUNE } from './tuning.js';
import { live, isGun, dirTo, clearSpot } from './body.js';
import { threats, canFinish, canThrow } from './melee.js';
import { specialFor, setLock } from './player.js';

export function bot(c, inp) {
  const g = c.g, p = g.player, enc = c.enc; inp.down.attack = false; inp.down.counter = false; inp.down.aim = false;
  if (!p?.f || !live(p) || !g.free) return;
  const f = p.f, S = c.botS, dt = g.rdt || 1 / 60, spec = enc?.spec || {}, w = enc?.waves[enc.wave] || {};
  S.t = (S.t || 0) + dt; S.cd = (S.cd || 0) - dt; S.n ||= 0;
  const tap = k => { if (S.cd > 0) return false; inp.tap(k); S.cd = 0.12; S.n++; return true; };
  const move = (x, z, k = 1) => { const l = Math.hypot(x, z) || 1; g.setMove(x / l * k, z / l * k); };

  if (f.state === 'grabbed') { tap('attack'); return; }
  const goal = w.goal || spec.goal || {}, hint = [].concat(w.bot || spec.bot || []);
  const need = k => !!enc && ((goal[k] || 0) > (enc.counts[k] || 0) - (w.goal ? enc.counts0?.[k] || 0 : 0) || hint.includes(k));
  // with several acceptable answers, favour the first one named
  const first = hint.find(k => ['counter', 'parry', 'block', 'perfectDodge', 'dodge'].includes(k));
  const lead = k => (first && !goal[k] ? (first === k || (k === 'counter' && first === 'parry')) : need(k));
  const scripted = !!(spec.until || w.until || spec.goal || w.goal);

  // progress watchdog
  const foes = c.foes(p).filter(e => !e.f?.untargetable && e.visible);
  const total = foes.reduce((n, e) => n + e.hp, 0);
  if (S.total === undefined || total < S.total - 0.5 || foes.length !== S.nf) { S.stall = 0; } else S.stall = (S.stall || 0) + dt;
  S.total = total; S.nf = foes.length; S.encT = (S.encT || 0) + dt;
  if (enc && S.wave !== enc.wave) { S.wave = enc.wave; S.waveT = 0; S.stall = 0; } S.waveT = (S.waveT || 0) + dt;

  if (enc && !spec.external && !spec.survive && !w.survive && spec.botForce !== false) {
    const limit = spec.botMax ?? TUNE.flow.botMaxSec;
    if (S.stall > TUNE.flow.botStallSec && foes.length) {
      S.stall = TUNE.flow.botStallSec * 0.6; const e = foes[0];
      if (e.f && !e.f.puppet) {
        if (dist(e.pos, p.pos) > 4) p.place(clearSpot(g, e.at(0, 0, 1.5)));
        e.f.inv = 0; e.f.phases = null; if (e.hpFloor > 0 && e.hp <= e.hpFloor + 0.5) { if (!scripted) c.yieldFoe(e); }
        else { S.forced = (S.forced || 0) + 1; if (S.forced > 2 && !scripted) e.invulnerable = false; c.damage(e, e.maxHp * 0.34 + 1, p, { execute: true }); }
      }
    }
    if (S.waveT > limit) {
      S.waveT = limit * 0.5;
      if (scripted) { for (const k of Object.keys(goal)) enc.counts[k] = (enc.counts[k] || 0) + goal[k]; if (S.over) { S.over = false; if (w.until || w.goal) S.skip = true; else { enc.end('done'); return; } } else S.over = true; for (const e of foes) if (!e.f?.puppet) { e.invulnerable = false; e.hpFloor = 0; c.kill(e, p); } }
      else for (const e of foes) if (!e.f?.puppet) { e.hpFloor = 0; c.kill(e, p); }
    }
  }

  // a movement objective running alongside the fight wins
  const walking = g.tasks.some(t => t.kind === 'reach' || t.kind === 'interact');
  let e = live(f.lock) ? f.lock : null;
  const armed = isGun(p.weapon) && g.can('guns');
  if (!e || !armed && dist2(e.pos, p.pos) > 6) {
    let bs = Infinity; e = null;
    for (const x of foes) { let s = dist(x.pos, p.pos); if (x.hpFloor > 0 && x.hp <= x.hpFloor + 0.5 && !x.f?.def?.absorb) s += 30; if (x === S.e) s -= 1.5; if (x.invulnerable) s += 20; if (s < bs) { bs = s; e = x; } }
  }
  S.e = e;
  if (walking) { if (e && armed && dist(e.pos, p.pos) < 40 && g.world.clear(p.eye, e.chest)) inp.down.attack = true; defend(c, p, inp, tap, need); return; }
  if (!e) return;
  const d = dist2(p.pos, e.pos), to = dirTo(p.pos, e.pos), A = e.f?.arch || {};

  // camera
  if (g.cam.mode === 'follow' && (armed || !live(f.lock))) { g.cam.yaw = dampAngle(g.cam.yaw, yawTo(p.pos, e.pos), armed ? 8 : 4, dt); if (armed) g.cam.pitch = dampAngle(g.cam.pitch, clamp(Math.atan2(e.pos[1] - p.pos[1], Math.max(d, 2)) - 0.08, -0.6, 0.5), 5, dt); }

  // fleeing chasers
  if ((A.role === 'chaser' || spec.bot === 'flee') && (spec.survive || spec.until || spec.bot === 'flee')) {
    S.fleeA = (S.fleeA ?? Math.atan2(-to[0], -to[2])) + dt * 0.3;
    let best = null;
    for (let i = 0; i < 8; i++) { const an = S.fleeA + i * 0.785, q = [p.pos[0] + Math.sin(an) * 4, p.pos[1], p.pos[2] + Math.cos(an) * 4]; if (g.world.walkable(p.pos, q)) { const s = dist2(q, e.pos); if (!best || s > best.s) best = { an, s }; } }
    if (best) { S.fleeA = best.an; move(Math.sin(best.an), Math.cos(best.an)); inp.down.sprint = true; }
    defend(c, p, inp, tap, need); return;
  }

  if (defend(c, p, inp, tap, lead, scripted)) return;

  // the One
  if (g.can('absorb') || g.can('stopbullets')) { const s = specialFor(c, p, null); if (s && (s.kind === 'absorb' || s.kind === 'stop') && tap('special')) return; }
  if (need('focus') || need('nearMiss')) { if (!c.focusing && c.focus > 0.3) { tap('focus'); return; } if (need('nearMiss') && c.focusing) { move(-to[2], to[0]); return; } }
  if (need('stopped') || need('stop')) { if (c.incoming(p)) tap('special'); if (d < 6) move(-to[0], -to[2]); return; }

  const wantsMelee = ['light', 'heavy', 'counter', 'parry', 'throw', 'disarm', 'finisher', 'guardBreak', 'block', 'special', 'breakFree', 'perfectDodge'].some(need);
  const passive = ['counter', 'parry', 'block', 'perfectDodge', 'dodge', 'breakFree'].some(need) && !['light', 'heavy', 'kill', 'hits'].some(need);

  // choose arms
  if (g.can('guns') && f.slots.length) {
    const slot = f.slots.find(s => s.ammo + s.reserve > 0 || s.weapon === p.weapon && f.ammo + f.reserve > 0);
    const gunDuel = e.f?.def?.style === 'gun';
    const agentClose = !gunDuel && A.bulletDodge && d < 5 && !(e.f.tired > 0) && g.can('melee');
    if (armed && g.can('melee') && (wantsMelee || agentClose || (!gunDuel && A.bulletDodge && (S.shotT || 0) > 5 && !(e.f.tired > 0)))) { if (tap('swap')) { S.meleeUntil = S.t + 8; if (f.slots.length > 1) c.equip(p, 'fists'); } return; }
    if (!armed && slot && !wantsMelee && (S.meleeUntil || 0) < S.t && (!A.bulletDodge || d > 8)) { if (tap('swap')) S.shotT = 0; return; }
  }

  if (armed) {
    const sees = g.world.clear(p.eye, e.chest);
    f.aimAt = e;
    if (!sees || d > 35 || (p.weapon === 'shotgun' && d > 10)) { walkTo(c, p, e.pos, S, dt); if (sees) inp.down.attack = true; return; }
    if (need('dive') && c.focus > 0.2) { inp.down.attack = true; move(-to[2], to[0]); tap('dodge'); return; }
    if (!c.focusing && g.can('focus') && c.focus > 0.7 && foes.length > 1 && S.t % 12 < 0.1) tap('focus');
    if (c.focusing && c.focus < 0.2) tap('focus');
    if (g.can('focus') && S.n % 7 === 3 && S.t - (S.diveT || 0) > 9 && d < 14 && f.state === 'idle') { S.diveT = S.t; inp.down.attack = true; move(-to[2], to[0]); tap('dodge'); return; }
    // strafe gently
    const sg = Math.floor(S.t / 1.7) % 3 - 1;
    if (d < 4 && !A.bulletDodge) move(-to[0] - to[2] * sg * 0.5, -to[2] + to[0] * sg * 0.5, 0.8); else if (sg && f.state === 'idle') { const q = [p.pos[0] - to[2] * sg, p.pos[1], p.pos[2] + to[0] * sg]; if (g.world.walkable(p.pos, q)) move(-to[2] * sg, to[0] * sg, 0.6); }
    if (A.bulletDodge) { S.shotT = (S.shotT || 0) + dt; if (d > (e.f.def.style === 'gun' ? 10 : 6)) move(to[0], to[2]); }
    inp.down.attack = true; if (S.cd <= 0) { S.cd = 0.25; S.n++; }
    return;
  }
  if (!g.can('melee')) { if (d < 6) move(-to[0], -to[2]); return; }

  // melee
  if (d > (passive ? 2.6 : 4.5) || Math.abs(e.pos[1] - p.pos[1]) > 1.5 || (d > 2 && !g.world.clear(p.chest, e.chest, 'walk'))) { walkTo(c, p, e.pos, S, dt); if (d > 7) inp.down.sprint = true; return; }
  if (passive) { if (lead('block')) inp.down.counter = inp.down.aim = true; if (lead('dodge') && !need('perfectDodge') && S.t % 2 < 0.05) tap('dodge'); if (d < 1.2) move(-to[0], -to[2], 0.5); return; }
  if (e.f?.state === 'phase') { if (d < 3) move(-to[0], -to[2], 0.7); return; }
  if (f.state !== 'idle' && !(f.state === 'attack' && f.mv && f.mv.t >= f.mv.cancel - 0.05)) return;
  move(to[0], to[2], 0.4);
  if (need('disarm') || need('throw')) { if (d > 1.8) { move(to[0], to[2]); return; } if (need('throw') && !canThrow(e)) { tap('heavy'); return; } if (tap('interact')) return; }
  if (canFinish(c, p, e) && (need('finisher') || S.n % 3 === 0 || A.boss)) { if (tap('special')) return; }
  if (need('special')) { c.focus = Math.max(c.focus, 0.5); const s = specialFor(c, p, null); if (s && tap('special')) return; }
  if (!scripted && S.n % 11 === 7 && c.focus > 0.6) { const s = specialFor(c, p, null); if (s && tap('special')) return; }
  if (e.f?.state === 'down' && foes.length === 1) { g.input.mx = g.input.my = 0; return; }
  const tough = e.f?.guardMax > 0 && e.f.state !== 'broken';
  const pat = need('heavy') || need('guardBreak') ? 'hlh' : need('light') ? 'l' : tough ? 'llhlh' : 'lllh';
  const k = pat[S.n % pat.length];
  if (tap(k === 'h' ? 'heavy' : 'attack')) S.cd = k === 'h' ? 0.3 : 0.16;
}

function defend(c, p, inp, tap, need, scripted) {
  const g = c.g, S = c.botS, th = threats(c, p, 8)[0];
  if (!th) {
    if (g.can('bullettime') && !(p.f.btCool > 0) && (need('bulletTime') || need('perfectDodge') || S.t % 10 < 3)) { const s = c.aimer(p); if (s && s.f.tele?.left < 0.3 && (need('bulletTime') || s.f.arch?.role === 'agent')) { inp.mx = inp.my = 0; return tap('dodge'); } }
    return false;
  }
  const t = th.f.tele;
  if (g.can('onehand')) return false;
  if (need('breakFree') && t.kind === 'grab') return true;
  if (need('block') && !t.unblockable) { inp.down.aim = true; inp.down.counter = true; return true; }
  // let the occasional blow through so fights look contested
  if (S.seen !== t) { S.seen = t; S.skipIt = !scripted && !need('counter') && g.rand() < 0.15; }
  if (S.skipIt) return false;
  if (t.left > 0.16) return false;
  S.cd = 0;
  if (t.unblockable || !g.can('counter') || need('perfectDodge') || need('dodge')) {
    if (!g.can('dodge')) return false;
    const to = dirTo(p.pos, th.pos); g.setMove(-to[2], to[0]); return tap('dodge');
  }
  return tap('counter');
}

function walkTo(c, p, pos, S, dt) {
  const g = c.g; S.rp = (S.rp || 0) - dt;
  if (!S.wp || S.rp <= 0) { S.wp = g.world.path(p.pos, pos, p.radius); S.rp = 0.7; }
  while (S.wp.length > 1 && dist2(p.pos, S.wp[0]) < 0.4) S.wp.shift();
  const w = S.wp.length > 1 ? S.wp[0] : pos, d = dirTo(p.pos, w);
  g.setMove(d[0], d[2]);
  S.mv = (S.mv || 0) + dt;
  if (S.mv > 1.5) { if (S.lp && dist(S.lp, p.pos) < 0.6) { S.stuck = (S.stuck || 0) + 1; g.input.tap('jump'); if (S.stuck > 1) { const k = dirTo(pos, p.pos); p.place(clearSpot(g, [pos[0] + k[0] * 1.6, pos[1], pos[2] + k[2] * 1.6])); S.stuck = 0; } } else S.stuck = 0; S.lp = [...p.pos]; S.mv = 0; }
}
