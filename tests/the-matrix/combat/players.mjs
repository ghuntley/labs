// Simulated players with human limits, for measuring balance. They press the same buttons a person
// does and get none of the autopilot's protection.
import { Game, flush } from '../../../games/the-matrix/core/game.js';
import { makeEnv } from '../../../games/the-matrix/core/headless.js';
import { loadChapter } from '../../../games/the-matrix/core/registry.js';
import { dist, dist2, yawTo, dampAngle, rng, norm, sub } from '../../../games/the-matrix/core/util.js';
import { WEAPONS } from '../../../games/the-matrix/core/vocab.js';
import { threats, canFinish, clashFrom } from '../../../games/the-matrix/combat/melee.js';
import { specialFor, touchCover } from '../../../games/the-matrix/combat/player.js';
import { touchPads, touchFor } from '../../../games/the-matrix/combat/touch.js';
import { live, isGun, dirTo } from '../../../games/the-matrix/combat/body.js';
import { coverAllowed, findCover, takeCover, eyeFrom, shields } from '../../../games/the-matrix/combat/cover.js';

// defend: chance of answering a telegraph. react: seconds before impact at which they answer, ± jitter.
// gap: seconds between presses. aim: angular error in radians. acquire: seconds to settle on a new target.
// lapse: chance per moment of losing the target. arms: 'mix' | 'guns' | 'melee'.
const BASE = { defend: 0.65, react: 0.2, jitter: 0.12, gap: 0.24, heavy: 0.25, special: 0.5, focus: 0.4, aim: 0.035, acquire: 0.35, lapse: 0.15, arms: 'mix', patience: 0.3, cover: 0, kite: 5, dive: 0.1, evade: 0.3, block: 0, mash: 0.18, strafe: 1, throw: 0.05, loadout: 0 };
export const PERSONAS = {
  average: { ...BASE },
  expert: { ...BASE, defend: 0.9, react: 0.15, jitter: 0.06, gap: 0.18, special: 0.9, focus: 0.8, aim: 0.015, acquire: 0.18, lapse: 0.05, patience: 0.6, cover: 0.5, dive: 0.3, evade: 0.8, mash: 0.12, throw: 0.1 },
  cautious: { ...BASE, acquire: 0.4, lapse: 0.15, defend: 0.8, gap: 0.32, patience: 0.9, cover: 1, kite: 9, block: 0.3, evade: 0.6, special: 0.6 },
  aggressive: { ...BASE, acquire: 0.25, lapse: 0.3, defend: 0.5, gap: 0.16, heavy: 0.35, patience: 0, kite: 2, dive: 0.6, special: 0.8, focus: 0.7, strafe: 0.5 },
  guns: { ...BASE, acquire: 0.28, lapse: 0.12, arms: 'guns', cover: 0.4, kite: 7, dive: 0.3 },
  melee: { ...BASE, arms: 'melee', loadout: 2, throw: 0.1 },
  // a first-time player: slow hands, loose aim, few answers to telegraphs
  novice: { ...BASE, defend: 0.3, react: 0.3, jitter: 0.25, gap: 0.3, heavy: 0.12, special: 0.15, focus: 0.1, aim: 0.07, acquire: 0.55, lapse: 0.3, patience: 0, kite: 3, dive: 0, evade: 0, block: 0.2, mash: 0.3, strafe: 0.3, throw: 0 },
  // the same hands on a touch screen: only the buttons shown, assisted aim, and a camera they rarely drag
  touch: { ...BASE, touch: true, gap: 0.28 },
  touchNovice: { ...BASE, touch: true, defend: 0.3, react: 0.3, jitter: 0.25, gap: 0.34, heavy: 0.12, special: 0.15, focus: 0.1, acquire: 0.55, lapse: 0.3, patience: 0, kite: 3, dive: 0, evade: 0, block: 0.2, mash: 0.3, strafe: 0.3, throw: 0 },
  touchCover: { ...BASE, touch: true, gap: 0.28, arms: 'guns', cover: 1, dive: 0.3 },
  // single-minded players that probe for exploits
  masher: { ...BASE, defend: 0, gap: 0.12, heavy: 0, special: 0, focus: 0, patience: 0, arms: 'melee', throw: 0, loadout: 2, mash: 0.12 },
  heavies: { ...BASE, defend: 0, gap: 0.2, heavy: 1, special: 0, focus: 0, patience: 0, arms: 'melee', throw: 0, loadout: 2 },
  turtle: { ...BASE, patience: 1, only: 'counter', arms: 'melee', loadout: 2 },
  thrower: { ...BASE, defend: 0.3, throw: 1, arms: 'melee', loadout: 2, special: 0 },
  hider: { ...BASE, arms: 'guns', cover: 1 }, exposed: { ...BASE, arms: 'guns', cover: 0 },
  idle: { ...BASE, idle: true },      // stands still, to measure how hard a fight presses
  turret: { ...BASE, defend: 0, arms: 'guns', strafe: 0, kite: 0, dive: 0, focus: 0 },
};

export function makePlayer(g, persona, seed = 1) {
  const P = typeof persona === 'string' ? PERSONAS[persona] : { ...BASE, ...persona }, R = rng(seed * 7919 + 13);
  const S = { t: 0, cd: 0, seen: new Map(), n: 0, side: 1, sideT: 0, err: [0, 0, 0], errT: 0, burst: 0, rest: 0, coverT: 0, hide: 0, think: 0 };
  const inp = g.input, T = !!P.touch;
  // On touch only the buttons on screen can be pressed.
  // a swap made outside the step leaves the HUD one step behind
  const pads = () => { const armed = isGun(g.player.weapon) && g.can('guns'), h = g.combat.hud; return g.ui.touch || (h?.armed === armed && h.touch) || touchPads(g.combat, armed); };
  const press = (k, kind) => {
    if (!T) { inp.tap(k); return true; }
    const L = pads(), b = L.includes(k) || g.ui.prompt?.action === k ? k : touchFor(g.combat, k, kind, L);
    if (b) inp.tap(b); else { const m = g.missed ||= {}; m[k] = (m[k] || 0) + 1; }
    return !!b;
  };
  const tap = (k, cd = P.gap, kind) => { if (S.cd > 0) return false; press(k, kind); S.cd = cd * R.range(0.8, 1.25); S.n++; return true; };
  const run = () => { if (!T) inp.press('sprint'); };
  const move = (x, z, k = 1) => { const l = Math.hypot(x, z) || 1; g.setMove(x / l * k, z / l * k); };
  const walkTo = (p, pos, dt) => {
    S.rp = (S.rp || 0) - dt;
    if (!S.wp || S.rp <= 0) { S.wp = g.world.path(p.pos, pos, p.radius); S.rp = 0.6; }
    while (S.wp.length > 1 && dist2(p.pos, S.wp[0]) < 0.5) S.wp.shift();
    const d = dirTo(p.pos, S.wp.length > 1 ? S.wp[0] : pos); move(d[0], d[2]);
    S.mv = (S.mv || 0) + dt;
    if (S.mv > 1.5) { if (S.lp && dist(S.lp, p.pos) < 0.7) press('jump'); S.lp = [...p.pos]; S.mv = 0; }
  };

  return function step(dt) {
    const c = g.combat, p = g.player;
    inp.mx = inp.my = 0; for (const k of ['attack', 'sprint']) if (inp.down[k]) inp.release(k);
    const guard = T ? 'counter' : 'aim';
    if (inp.down[guard] && !S.hold) inp.release(guard); S.hold = false;
    if (T) { inp.device = 'touch'; inp.assist = true; g.opts.autoMash = true; }
    if (!p?.f?.hero || !live(p) || !g.free || !c.enc || P.idle) return;
    const f = p.f; S.t += dt; S.cd -= dt; S.sideT -= dt; S.errT -= dt; S.rest -= dt; S.coverT -= dt; S.think -= dt;
    if (f.state === 'grabbed') { if (T) inp.press('attack'); else tap('attack', P.mash); return; }
    const foes = c.foes(p).filter(e => !e.f?.untargetable && e.visible);
    if (!foes.length) { f.aimDir = null; return; }
    const armed = isGun(p.weapon) && g.can('guns');
    let e = null, bs = Infinity;
    for (const x of foes) {
      let s = dist(x.pos, p.pos); if (x === S.e) s -= 2; if (x.hpFloor > 0 && x.hp <= x.hpFloor + 0.5) s += 30;
      if (x.f?.state === 'down') s += 2; if (x.invulnerable) s += 20; if (armed && !g.world.clear(eyeFrom(p), x.chest)) s += 12;
      if (s < bs) { bs = s; e = x; }
    }
    S.e = e;
    const d = dist2(p.pos, e.pos), to = dirTo(p.pos, e.pos), A = e.f?.arch || {};
    if (T) {
      // drag the view round only after losing sight of the target for a while
      S.lost = c.onScreen(e, true) ? 0 : (S.lost || 0) + dt;
      if (S.lost > 2.5 && g.cam.mode === 'follow' && !live(f.lock)) { const off = Math.atan2(Math.sin(yawTo(p.pos, e.pos) - g.cam.yaw), Math.cos(yawTo(p.pos, e.pos) - g.cam.yaw)); inp.lookX -= Math.max(-2.5 * dt, Math.min(2.5 * dt, off)); }
    } else if (g.cam.mode === 'follow' && (armed || !live(f.lock))) g.cam.yaw = dampAngle(g.cam.yaw, yawTo(p.pos, e.pos), 5, dt);
    if (S.sideT <= 0) { S.sideT = R.range(0.8, 2); S.side = R() < P.strafe ? (R() < 0.5 ? -1 : 1) : 0; }

    // what a story fight asks for
    const enc = c.enc, w = enc.waves[enc.wave] || {}, goal = w.goal || enc.spec.goal || {}, asked = [].concat(w.bot || enc.spec.bot || []);
    const need = k => (goal[k] || 0) > (enc.counts[k] || 0) - (w.goal ? enc.counts0?.[k] || 0 : 0) || asked.includes(k);
    const first = asked.find(k => ['counter', 'parry', 'block', 'perfectDodge', 'dodge'].includes(k));
    const lead = k => (first && !goal[k] ? first === k || (k === 'counter' && first === 'parry') : need(k));
    const holdOff = ['counter', 'parry', 'block', 'perfectDodge', 'dodge', 'breakFree'].some(need) && !['light', 'heavy', 'kill', 'hits'].some(need);
    if (g.ui.prompt && S.t > (S.promptT || 0)) { S.promptT = S.t + 1.5; if (R() < P.special + 0.2) { inp.tap(g.ui.prompt.action); return; } }

    // defence
    const th = threats(c, p, 8)[0];
    if (th && !g.can('onehand')) {
      const t = th.f.tele; let r = S.seen.get(t);
      if (!r) { r = { go: R() < (holdOff ? Math.max(P.defend, 0.5) : P.defend) && !(need('breakFree') && t.kind === 'grab'), at: Math.max(0.02, P.react + (R() - 0.5) * 2 * P.jitter), block: (lead('block') ? R() < 0.8 : R() < P.block) && !t.unblockable }; S.seen.clear(); S.seen.set(t, r); }
      if (r.block && g.can('block') && !armed) { inp.press(guard); S.hold = true; return; }
      if (r.go && t.move === 'clash' && !armed && clashFrom(c, p)) { r.go = false; S.cd = 0; tap('attack'); return; }
      if (r.go && t.left <= r.at) {
        r.go = false; S.cd = 0;
        if (t.unblockable || !g.can('counter') || lead('perfectDodge') || lead('dodge')) { if (g.can('dodge')) { move(-to[2] * (S.side || 1), to[0] * (S.side || 1)); tap('dodge'); return; } }
        else { tap('counter'); return; }
      }
      if (r.go && P.patience > 0.5 && !armed) return;      // hold off and wait for it
    }
    if (g.can('bullettime') && !(f.btCool > 0) && !f.shelter) {
      const s = c.aimer(p);
      if (s && S.ev !== s.f.tele) { S.ev = s.f.tele; if (need('bulletTime') || (s.f.arch?.role === 'agent' || !armed) && R() < P.evade) { S.cd = 0; tap('dodge'); return; } }
    }
    if (g.tasks.some(t => t.kind === 'reach' || t.kind === 'interact')) return;      // a movement objective runs alongside
    if ((A.role === 'chaser' || enc.spec.bot === 'flee') && (enc.spec.survive || enc.spec.until || enc.spec.bot === 'flee')) {
      S.fleeA = (S.fleeA ?? Math.atan2(-to[0], -to[2])) + dt * 0.3; let best = null;
      for (let i = 0; i < 8; i++) { const an = S.fleeA + i * 0.785, q = [p.pos[0] + Math.sin(an) * 4, p.pos[1], p.pos[2] + Math.cos(an) * 4]; if (g.world.walkable(p.pos, q)) { const s = dist2(q, e.pos); if (!best || s > best.s) best = { an, s }; } }
      if (best) { S.fleeA = best.an; move(Math.sin(best.an), Math.cos(best.an)); run(); }
      return;
    }
    if ((need('focus') || need('nearMiss')) && !c.focusing && c.focus > 0.3) { tap('focus'); return; }
    if ((need('stopped') || need('stop')) && c.incoming(p)) { tap('special'); return; }
    if (g.can('absorb') || g.can('stopbullets')) { const s = specialFor(c, p, null); if (s && (s.kind === 'absorb' || s.kind === 'stop') && tap('special', P.gap, s.kind)) return; }

    // arms
    const slot = g.can('guns') && f.slots.find(s => (s.weapon === p.weapon ? f.ammo + f.reserve : s.ammo + s.reserve) > 0);
    const wantsMelee = ['light', 'heavy', 'counter', 'parry', 'throw', 'disarm', 'finisher', 'guardBreak', 'block', 'special', 'breakFree', 'perfectDodge'].some(need);
    const wantGun = wantsMelee ? false : P.arms === 'guns' ? true : P.arms === 'melee' ? false : !(A.bulletDodge && e.f.def.style !== 'gun' && d < 6 && !(e.f.tired > 0));
    if (g.can('melee') && S.t > (S.swapT || 0)) {
      if (armed && !wantGun) { if (T) { press('swap'); S.swapT = S.t + 0.4; return; } c.equip(p, 'fists'); S.swapT = S.t + 3; return; }
      if (!armed && wantGun && slot) { if (T) press('swap'); else c.equip(p, slot.weapon); S.swapT = S.t + 3; return; }
    }
    if (g.can('focus') && S.think <= 0) {
      S.think = 1;
      if (!c.focusing && c.focus > 0.6 && (foes.length > 1 || A.boss || p.hp < p.maxHp * 0.5) && R() < P.focus * 0.5) press('focus');
      else if (c.focusing && c.focus < 0.15) press('focus');
    }

    if (armed) {
      const sees = g.world.clear(eyeFrom(p), e.chest), W = WEAPONS[p.weapon], far = p.weapon === 'shotgun' ? 9 : 30;
      if (S.on !== e) { S.on = e; S.settle = P.acquire * R.range(0.6, 1.4) * (c.onScreen(e, T) ? 1 : 1.8); }
      if (sees) S.settle -= dt;
      if (S.errT <= 0) {
        S.errT = 0.3; const k = P.aim * (c.focusing ? 0.7 : 1); S.err = [(R() - 0.5) * 2 * k, (R() - 0.5) * 1.4 * k, (R() - 0.5) * 2 * k];
        // hip fire forgives small errors, so a lapse shows as a pause to find the target again
        S.wide = R() < P.lapse * (c.focusing ? 0.6 : 1);
      }
      const v = norm(sub(e.chest, p.eye)); f.aimDir = T ? null : norm([v[0] + S.err[0], v[1] + S.err[1], v[2] + S.err[2]]);
      const fire = () => { if (S.settle > 0 || S.wide) return; if (W.auto || T) inp.press('attack'); else if (S.t >= (S.shotT || 0)) { inp.tap('attack'); S.shotT = S.t + Math.max(60 / W.rpm, P.gap * 0.6); } };

      // cover
      if (f.shelter) {
        S.hide += dt; const C = f.shelter; S.blind = sees ? 0 : (S.blind || 0) + dt;
        if (d < 3.5 || S.hide > 12 || S.blind > 1.5 || (C.flank && S.hide > 2 && !shields(p, e.pos))) { press('crouch'); S.coverT = 1.5; S.blind = 0; return; }
        const ph = S.hide % 2.6;
        if (f.reload > 0 || ph < 0.9) { if (f.ammo < W.mag * 0.4 && !(f.reload > 0)) press('reload'); return; }
        if (sees) fire(); return;
      }
      if (P.cover && S.coverT <= 0 && isGun(e.weapon) && d > 6 && f.state === 'idle' && coverAllowed(c, p)) {
        S.coverT = 1.5;
        if (R() < P.cover) {
          const F = T ? touchCover(c, p, null) : findCover(c, p, { shield: true });
          if (F && shields({ f: { shelter: { ...F, enter: 0 } } }, e.pos)) { if (T) press('dodge'); else takeCover(c, p, F); S.hide = 0; S.goal = null; return; }
          const pt = c.dir.coverPoints().filter(q => q.low && dist2(q.pos, p.pos) < 8 && -(dirTo(q.pos, e.pos)[0] * q.n[0] + dirTo(q.pos, e.pos)[2] * q.n[2]) > 0.6).sort((a, b) => dist2(a.pos, p.pos) - dist2(b.pos, p.pos))[0];
          if (pt) { S.goal = pt.pos; S.goalT = 3; S.coverT = 0.3; }
        }
      }
      if (S.goal && (S.goalT -= dt) > 0 && dist2(S.goal, p.pos) > (T ? 0.6 : 1.2)) { walkTo(p, S.goal, dt); if (sees && d < far) fire(); return; }
      S.goal = null;
      if (P.arms !== 'melee') { const k = c.pickups.find(q => q.auto && dist2(q.pos, p.pos) < 14); if (k) { walkTo(p, k.pos, dt); if (sees && d < far) fire(); return; } }
      if (!sees || d > far) { walkTo(p, e.pos, dt); if (d > 10) run(); return; }
      if (P.dive && S.t - (S.diveT || -9) > 5 && d < 14 && c.focus > 0.2 && R() < P.dive * dt * 2) { S.diveT = S.t; if (!T) inp.press('attack'); move(-to[2], to[0]); S.cd = 0; tap('dodge'); return; }
      const back = d < P.kite ? -1 : d > 18 ? 0.6 : 0;
      if (back || S.side) {
        const mx = to[0] * back - to[2] * S.side, mz = to[2] * back + to[0] * S.side, l = Math.hypot(mx, mz) || 1;
        if (g.world.walkable(p.pos, [p.pos[0] + mx / l * 1.5, p.pos[1], p.pos[2] + mz / l * 1.5])) move(mx, mz, 0.9); else S.side = -S.side || 1;
      }
      if (d < 1.8 && P.arms === 'mix' && R() < 0.05) tap('heavy');
      fire(); return;
    }
    f.aimDir = null;
    if (!g.can('melee')) return;

    // melee
    if (holdOff) { if (d > 2.6) walkTo(p, e.pos, dt); else if (d < 1.2) move(-to[0], -to[2], 0.5); if (lead('dodge') && !need('perfectDodge') && S.t % 2 < dt) tap('dodge'); return; }
    const tough = A.role === 'duelist' || A.role === 'agent' || A.boss || A.noLaunch;
    if (P.only === 'counter') {
      if (e.f.state === 'broken' || e.f.state === 'hurt' && f.combo < 3) { if (d < 3) { move(to[0], to[2], 0.4); tap('attack'); return; } }
      if (d > 2.4) walkTo(p, e.pos, dt);
      if ((S.idle = (S.idle || 0) + dt) > 6 && d < 3) { tap('heavy'); if (S.idle > 7) S.idle = 0; }
      return;
    }
    if (d > 4 || Math.abs(e.pos[1] - p.pos[1]) > 1.5 || (d > 2 && !g.world.clear(p.chest, e.chest, 'walk'))) { walkTo(p, e.pos, dt); if (d > 7) run(); return; }
    if (e.f.state === 'phase') { if (d < 3) move(-to[0], -to[2], 0.7); return; }
    const open = e.f.open > 0 || ['hurt', 'broken', 'recover', 'air'].includes(e.f.state);
    if (tough && P.patience && !open && S.rest > 0) { move(-to[2] * (S.side || 1) - to[0] * (d < 2 ? 0.8 : 0), to[0] * (S.side || 1) - to[2] * (d < 2 ? 0.8 : 0), 0.6); return; }
    if (f.state !== 'idle' && !(f.state === 'attack' && f.mv && f.mv.t >= f.mv.cancel - 0.05)) return;
    if (S.cd > 0) return;
    if (e.f.state === 'down' && foes.length === 1 && P.defend > 0) return;
    move(to[0], to[2], 0.4);
    const hurl = kind => { if (!T) return tap('interact'); if (pads().includes('special')) return tap('special', P.gap, kind); if (kind === 'throw') move(-to[0], -to[2], 0.6); return tap('heavy'); };
    if (need('disarm') || need('throw')) { if (d > 1.8) move(to[0], to[2]); else if (R() < 0.7) hurl(need('disarm') ? 'disarm' : 'throw'); else tap('heavy'); return; }
    if (R() < P.special || need('finisher') || need('special')) {
      if (canFinish(c, p, e)) { tap('special', P.gap, 'finisher'); return; }
      const s = specialFor(c, p, null); if (s && (s.kind === 'super' || s.kind === 'disarm' || s.kind === 'push') && (R() < 0.3 || need('special'))) { tap('special', P.gap, s.kind); return; }
    }
    if (d < (T ? 1.8 : 2.4) && R() < P.throw) { hurl('throw'); return; }
    if (P.throw >= 1) { if (d > 1.8) move(to[0], to[2]); else tap('heavy'); return; }
    const heavy = R() < (need('heavy') || need('guardBreak') ? 0.6 : need('light') ? 0.05 : P.heavy + (tough && P.defend > 0.4 ? 0.15 : 0));
    tap(heavy ? 'heavy' : 'attack', heavy ? P.gap * 1.6 : P.gap);
    if (tough && P.patience && ++S.burst >= 3 + (P.patience < 0.5 ? 2 : 0)) { S.burst = 0; S.rest = P.patience * R.range(0.8, 1.8); }
  };
}

// Run a chapter with a simulated player. o: {difficulty, seed, beat, single, limit, pick, onEvent, each, until, story}
// With `story` the autopilot walks the chapter and skips scenes, and hands every fight to the simulated player.
export async function play(id, persona, o = {}) {
  const ch = typeof id === 'string' ? await loadChapter(id) : id;
  const g = new Game(makeEnv(o.env), { headless: true, quiet: true, seed: o.seed ?? 1, difficulty: o.difficulty ?? 1, waves: o.waves, vars: o.vars, auto: !!o.story, autoSkip: !!o.story, aspect: o.aspect });
  const P = typeof persona === 'string' ? PERSONAS[persona] : persona, R = rng((o.seed ?? 1) + 99), step = makePlayer(g, persona, o.seed ?? 1);
  const out = { fights: [], moves: {}, hurt: {}, kills: {}, g };
  let cur = null, low = 1, downs = 0;
  const rec = (e, won) => { out.fights.push({ beat: ch.beats[g.beat].id, t: e.t, taken: e.taken, dealt: e.dealt, won, downs, low, counts: e.counts, best: e.best, hp: g.player ? g.player.hp / g.player.maxHp : 0, text: e.spec.text || '' }); low = 1; downs = 0; };
  g.tap = ev => {
    if (ev.type === 'hit' && ev.dmg > 0) {
      if (ev.src === g.player && ev.target !== g.player) { const k = ev.move || ev.weapon || ev.kind || '?'; const m = out.moves[k] ||= { n: 0, dmg: 0 }; m.n++; m.dmg += ev.dmg; }
      if (ev.target === g.player && ev.src && ev.src !== g.player) { const k = `${ev.src.type}:${ev.move || ev.weapon || ev.kind}`; const m = out.hurt[k] ||= { n: 0, dmg: 0 }; m.n++; m.dmg += ev.dmg; }
    }
    if (ev.type === 'checkpointRetry') downs++;
    if (ev.type === 'fightEnd') rec(ev.enc, !!g.player?.alive);
    if (ev.type === 'fail') { if (g.combat.enc || cur) rec(g.combat.enc || cur, false); else out.failed = ev.reason || g.failReason || true; }
    o.onEvent?.(ev, g);
  };
  await g.start(ch, o.beat || 0);
  const dt = 1 / 30, b0 = g.beat, limit = o.limit ?? 1500; let picks = 0;
  while (g.state === 'play' && g.realTime < limit) {
    if (!o.story && g.ui.choices?.t > 0.3) g.input.choice = picks++ === 0 ? (o.pick ?? P.loadout ?? 0) : Math.floor(R() * g.ui.choices.items.length);
    if (g.combat.enc) { cur = g.combat.enc; if (g.player) low = Math.min(low, g.player.hp / g.player.maxHp); }
    if (o.story) {
      g.auto = !g.combat.enc;
      if (!g.auto) { step(dt); for (const t of [...g.tasks]) if (t.bot && t.kind !== 'fight') t.bot(g.input, t); if (g.cine) g.skip(); }
    } else step(dt);
    g.step(dt); await flush(); o.each?.(g);
    if (o.single && g.beat !== b0) break;
    if (o.until?.(g, out)) break;
  }
  if (g.state === 'play' && g.beat === b0 && g.combat.enc) { rec(g.combat.enc, false); out.fights.at(-1).stuck = true; }
  out.missed = g.missed || {}; out.state = g.state; out.time = g.realTime; out.won = g.state === 'done' ? g.vars.result?.won ?? true : g.beat !== b0;
  if (g.error) throw g.error;
  return out;
}
