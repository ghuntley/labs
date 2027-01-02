// Strikes, targeting, reactions, defence and paired moves. Shared by heroes and AI.
import { clamp, dist2, yawTo, wrap, damp, lerp, smooth } from '../core/util.js';
import { TUNE, MOVES, STYLES, FOE_MOVES, PACE } from './tuning.js';
import { paceCap, windup, paced } from './pace.js';
import { live, isGun, dirTo, flat, setState, play, stopOwn, clipInfo, safeMove, slideMove, wallAhead, wallAround, safeGround, surfaceOf, isClip, clearSpot, authored, adaptive, keepsLift } from './body.js';
import { shapeKnock, rootScale } from './ring.js';

const M = TUNE.melee, D = TUNE.defend, F = TUNE.feel;

export function styleOf(c, a) {
  if (a.f.style && STYLES[a.f.style]) return STYLES[a.f.style];
  if (c.can(a, 'onehand')) return STYLES.one;
  if (STYLES[a.cast]) return STYLES[a.cast];
  if (['smith', 'brown', 'jones'].includes(a.cast)) return STYLES.agent;
  return STYLES.neo;
}
export const moveDef = id => MOVES[id] || { ...MOVES.cross, clip: id };

// ---------------------------------------------------------------- targeting
// Pick the foe the player most likely means. dir may be null.
export function pickTarget(c, a, dir, range, o = {}) {
  const f = a.f;
  if (live(f.lock) && dist2(a.pos, f.lock.pos) <= Math.max(range, o.lockRange || 0) && (!dir || o.stickLock || Math.abs(wrap(yawTo(a.pos, f.lock.pos) - Math.atan2(dir[0], dir[2]))) < 1.3)) return f.lock;
  let best = null, bs = Infinity;
  const want = dir ? Math.atan2(dir[0], dir[2]) : (o.yaw ?? a.yaw);
  for (const e of c.foes(a)) {
    if (!targetable(e) || e === o.skip) continue;
    const d = dist2(a.pos, e.pos); if (d > range || Math.abs(e.pos[1] - a.pos[1]) > (o.dy ?? 2.5)) continue;
    const off = Math.abs(wrap(yawTo(a.pos, e.pos) - want));
    if (dir && off > (o.cone ?? M.magnetConeRad) && d > 1.3) continue;
    let s = d + off * (dir ? 3.2 : 1.2);
    if (e === f.target) s -= 0.8;
    if (e.f.state === 'down' || e.f.state === 'getup') s += 3;
    if (e.f.yielded) s += 6;
    if (e.f.tele && e.f.tele.target === a) s -= 0.5;
    if (s < bs && (d < 1.5 || c.g.world.clear(a.chest, e.chest, 'walk'))) { bs = s; best = e; }
  }
  return best;
}
export const isDuelist = f => { const A = f?.arch; return !!A && (A.role === 'duelist' || A.role === 'agent' || A.role === 'boss' || !!A.boss); };
export const targetable = e => live(e) && e.f && e.visible && !e.f.untargetable && !e.f.hidden;

// ---------------------------------------------------------------- executing a move
// o: {target, contact, travel, speed, power, onHit, onEnd, air, chain}
export function startMove(c, a, id, o = {}) {
  const g = c.g, f = a.f, m = o.def || moveDef(id), info = clipInfo(g, m.clip);
  const hero = !!f.hero;
  let contact = o.contact ?? (hero ? (m.contact ?? (m.heavy ? M.heavyContactSec : m.tier === 'medium' ? M.lightContactSec * 1.35 : M.lightContactSec)) : info.hits[0]);
  const meta = info.meta, tgt = o.target || null;
  // honour spacing authored by the animation library when present
  const reach = (meta.pair?.dist > 0 && meta.pair.dist) || (meta.reach > 0.3 ? clamp(meta.reach + M.reachPadM, 0.7, 1.6) : m.reach || M.reachM);
  let travel = 0;
  if (tgt && hero && !o.still) {
    const gap = dist2(a.pos, tgt.pos) - reach;
    if (gap > 0.6) { travel = Math.min(o.maxTravel ?? M.flowMaxSec, gap / (o.travelMps || M.flowMps)); contact = Math.max(contact, travel + 0.04); }
  }
  let speed = o.speed || clamp(info.hits[0] / contact, M.minClipSpeed, hero ? M.maxClipSpeed : 1.6);
  if (o.synced) speed = info.hits[0] / contact;
  if (!hero && o.contact) speed = clamp(info.hits[0] / contact, 0.6, 2.4);
  let from = 0;
  if (o.fixed) from = Math.max(0, info.hits[0] - contact * speed);
  else if (info.hits[0] / speed > contact) from = info.hits[0] - contact * speed;
  else if (hero || o.contact) contact = Math.max(0.03, info.hits[0] / speed);
  // Authored clips play no faster than their arcs can be read. The rhythm of the fight stays as it was:
  // a wide strike may borrow a moment from its own recovery for the wind-up.
  const fit = TUNE.on.pacing && !!meta.limb && !o.synced && (hero || !!o.contact);
  let borrow = 0, rate = speed, keys = null;
  if (fit) {
    const cap = paceCap(m.clip, m);
    const may = hero && !o.contact && !o.speed && !o.path && !o.hover && !m.air && info.hits.length === 1 && (!m.contact || (m.counter && PACE[m.clip]));
    if (may && info.hits[0] / contact > cap) borrow = Math.min(info.hits[0] / cap - contact, m.heavy || m.counter ? M.paceBorrowSec : M.paceBorrowLightSec);
    contact += borrow;
    if (info.hits[0] / contact > cap) ({ from, rate, keys } = windup(m.clip, info.hits[0], contact, cap));
    else if (borrow) { rate = info.hits[0] / contact; from = 0; }
  }
  // later hits of multi-hit clips keep a brisk rhythm
  const hits = info.hits.map(h => contact + (h - info.hits[0]) / speed);
  const last = hits[hits.length - 1], tail = (info.dur - info.hits[info.hits.length - 1]) / speed;
  let end = o.end ?? last + Math.max(0.12, tail * (hero ? M.recoverFrac : 1)) + (o.recover || 0);
  let cancel = last + Math.min(tail * 0.6, m.heavy ? M.cancelAfterSec * 1.8 : M.cancelAfterSec);
  if (hero && meta.cancel > info.hits[info.hits.length - 1]) cancel = clamp(last + (meta.cancel - info.hits[info.hits.length - 1]) / speed, last + 0.06, last + 0.3);
  if (borrow) { cancel = Math.max(last + Math.min(M.paceCancelMinSec, cancel - last), cancel - borrow); end = Math.max(cancel + 0.04, end - borrow); }
  f.mv = { id, m, t: 0, hits, hi: 0, target: tgt, end, cancel, reach, from: [...a.pos], power: o.power || 1, o, landed: false, speed, clipFrom: from, air: (o.air ?? m.air ?? 0) * (meta.limb && (!adaptive(g) || keepsLift(g)) ? M.bakedLiftMul : 1), y0: a.pos[1], travelDur: contact };
  if (tgt) { f.target = tgt; if (!o.noFace) a.yaw = yawTo(a.pos, tgt.pos); }
  setState(a, 'attack', end);
  a.crouch = false;
  const act = play(a, m.clip, { speed: rate, from, fade: hero ? (from > 0.05 && fit ? 0.07 : 0.05) : 0.08, flip: o.flip, alt: m.alt || (m.oneAlt && c.can(a, 'onehand') ? m.oneAlt : undefined) });
  if (act && (fit || (o.synced && TUNE.on.pacing && meta.limb))) f.mv.pace = { act, keys, hit: info.hits[0], rate, after: Math.min(speed, m.kind === 'kick' || PACE[m.clip] ? M.wideRecoverClipSpeed : M.recoverClipSpeed) };
  c.sfx(m.heavy || m.tier === 'heavy' ? 'whoosh_heavy' : 'whoosh', a, { vol: hero ? 0.7 : 0.5 });
  c.emitAttack(a, id, tgt);
  return f.mv;
}

export function endMove(c, a, interrupted = false) {
  const f = a.f, mv = f.mv; if (!mv) return;
  f.mv = null; f.ghost = false;
  if (mv.lifted && a.mode === 'ground') { a.grounded = false; a.vel[1] = Math.min(a.vel[1], 0); }
  if (f.state === 'attack') setState(a, 'idle');
  dropPair(mv);
  if (mv.held) releaseHeld(c, mv.held);
  mv.o.onEnd?.(mv, interrupted);
}

export function updateMove(c, a, dt) {
  const g = c.g, f = a.f, mv = f.mv; if (!mv) return;
  mv.t += dt;
  let tgt = mv.target; if (tgt && !live(tgt)) tgt = mv.target = null;
  const W = mv.pace;
  if (W && a.act === W.act && mv.hi === 0 && (W.keys || W.rate !== mv.speed)) {
    // keep the clip on the clock of the move up to the first blow
    if (mv.t < mv.hits[0] - 1e-6) { if (W.keys) [W.act.t, W.act.speed] = paced(W.keys, mv.t); }
    else { W.act.t = Math.min(W.act.dur, W.hit + (mv.t - mv.hits[0]) * (mv.hits.length > 1 ? mv.speed : W.after)); W.act.speed = mv.hits.length > 1 ? mv.speed : W.after; }
  }
  const pre = mv.t <= mv.hits[0] + 1e-6 || mv.hi === 0;
  // approach
  if (mv.o.path) mv.o.path(mv, dt);
  else if (tgt && (pre || (mv.hits.length > 1 && mv.hi < mv.hits.length))) {
    const d = dist2(a.pos, tgt.pos), dir = dirTo(a.pos, tgt.pos);
    if (f.hero || mv.t < mv.hits[0] * TUNE.ai.trackUntilFrac || mv.o.track) a.yaw = yawTo(a.pos, tgt.pos);
    const gap = d - mv.reach;
    if (gap > 0.01 && (TUNE.on.magnetism || !f.hero) && !mv.o.still && !tgt.f?.clashNext) {
      const left = Math.max(dt, (mv.hits[mv.hi] ?? mv.t) - mv.t + dt);
      const cap = f.hero ? (mv.o.travelMps || M.flowMps) * 1.3 : (mv.o.lungeMps || 6);
      const allowed = f.hero ? gap : Math.min(gap, mv.o.lungeLeft ?? 0.6);
      const step = Math.min(allowed, Math.max(gap / left, 0) * dt, cap * dt);
      if (step > 0) { safeMove(g, a, dir[0] * step, dir[2] * step); if (mv.o.lungeLeft !== undefined) mv.o.lungeLeft -= step; }
      a.speed = step / dt; a.moveDir = dir;
    } else a.speed = 0;
  } else if (!tgt && f.hero && pre && !mv.o.still) {
    const s = M.whiffStepM / Math.max(0.08, mv.hits[0]) * dt; safeMove(g, a, Math.sin(a.yaw) * s, Math.cos(a.yaw) * s); a.speed = 0;
  } else a.speed = damp(a.speed, 0, 20, dt);

  if (mv.pair && !mv.pair.done && tgt === mv.pair.e) alignPair(g, a, mv, dt, mv.t >= mv.hits[mv.hits.length - 1] - 1e-6 && dist2(a.pos, tgt.pos) < mv.reach + M.pairSnapM * 3);

  // wire-fu lift
  if (mv.air && !mv.o.path && a.mode === 'ground' && (mv.travelDur > 0.22 || mv.m.special)) {
    const u = clamp(mv.t / (mv.hits[mv.hits.length - 1] + 0.12), 0, 1);
    const base = g.world.ground(a.pos[0], mv.y0 + 0.3, a.pos[2], 0.5)?.y ?? mv.y0;
    const lift = Math.sin(Math.PI * u) * mv.air * clamp(mv.travelDur / 0.4, 0.4, 1);
    if (u < 1) { a.pos[1] = Math.max(base, lerp(mv.y0, base, u)) + lift; a.grounded = false; a.vel[1] = 0; mv.lifted = true; }
    else if (mv.lifted) { a.pos[1] = base; a.grounded = true; mv.lifted = false; }
  }
  if (mv.o.hover && tgt) { a.pos[1] = damp(a.pos[1], Math.max(mv.o.floorY ?? -1e9, tgt.pos[1] - 0.1), 14, dt); a.vel[1] = 0; a.grounded = false; mv.lifted = true; }

  while (f.mv === mv && mv.hi < mv.hits.length && mv.t >= mv.hits[mv.hi] - 1e-6) {
    const i = mv.hi++, lastHit = i === mv.hits.length - 1;
    const m = lastHit && mv.m.last ? { ...mv.m, ...mv.m.last } : mv.m;
    if (mv.o.onHit) mv.o.onHit(mv, i, lastHit, m);
    else if (f.hero) heroContact(c, a, mv, m, lastHit);
    else foeContact(c, a, mv, m, lastHit);
  }
  // the follow-through settles at an easier pace
  if (W && mv.hi >= mv.hits.length && a.act === W.act && W.act.speed > W.after) W.act.speed = W.after;
  if (f.mv === mv && mv.t >= mv.end) endMove(c, a);
}

function inReach(a, e, mv, m) {
  const d = dist2(a.pos, e.pos), r = Math.max(m.reach || 0, mv.reach) + M.hitSlackM + (e.radius - 0.3);
  if (d > r || Math.abs(e.pos[1] - a.pos[1]) > 2.2) return false;
  return d < 0.7 || Math.abs(wrap(yawTo(a.pos, e.pos) - a.yaw)) < (m.arc || M.hitArcRad);
}

function heroContact(c, a, mv, m, lastHit) {
  const g = c.g;
  if (m.radius) {
    g.fx('shockwave', { pos: [...a.pos], scale: m.radius / 3 }); g.fx('ground_crack', { pos: [...a.pos], surface: surfaceOf(a.surface) }); g.fx('land_dust', { pos: [...a.pos], scale: 2 });
    c.shake(a, F.shakeHeavy); c.sfx('punch_heavy', a);
    for (const e of c.foes(a)) if (targetable(e) && dist2(a.pos, e.pos) < m.radius && Math.abs(e.pos[1] - a.pos[1]) < 2.5) { strike(c, a, e, { ...m, breaks: true }, mv); mv.landed = true; }
    c.blastProps(a.pos, m.radius, m.dmg);
    return;
  }
  let tgt = mv.target;
  if (!tgt || !inReach(a, tgt, mv, m)) tgt = c.foes(a).find(e => targetable(e) && inReach(a, e, mv, m)) || null;
  if (tgt) { if (strike(c, a, tgt, m, mv)) mv.landed = true; }
  else c.meleeProps(a, m);
  if (m.cleave) for (const e of c.foes(a)) if (e !== tgt && targetable(e) && inReach(a, e, mv, m)) strike(c, a, e, { ...m, dmg: m.dmg * 0.6 }, mv);
}

// ---------------------------------------------------------------- resolving a hero strike on a foe
// In a live duel the rival is a puppet. Reading its replayed animation lets counters and perfect dodges work.
export function puppetThreat(c, h) {
  for (const e of c.foes(h)) {
    if (!e.f?.puppet) continue;
    noteSwing(c, e);
    if (e.f.swingUntil > c.g.realTime && dist2(e.pos, h.pos) < D.pvpRangeM) return e;
  }
  return null;
}
// Replicated swings arrive late and may be overwritten by a flinch, so each one stays answerable for a while.
// A caller may lengthen act.hits for the same purpose; the longer allowance wins and the two never add up.
function noteSwing(c, e) {
  const act = e.act, f = e.f;
  if (!act?.hits?.length || act.seq === f.swingSeq || act.clip.startsWith('counter')) return;
  f.swingSeq = act.seq;
  const own = c.g.clip(act.clip)?.hits, end = act.hits[act.hits.length - 1], base = own?.length ? Math.min(end, own[own.length - 1]) : end;
  const until = Math.max(end, base + D.pvpGraceSec);
  f.swingUntil = c.g.realTime + Math.max(0, until - act.t) / Math.max(0.2, act.speed || 1);
}
// A counter or dodge pressed just before the rival's swing was replicated still counts.
export function watchPvp(c, h) {
  const f = h.f;
  for (const e of c.fighters) if (e.f?.puppet && e.alive) noteSwing(c, e);
  if (f.counterT < D.pvpEarlySec && c.can(h, 'counter') && !(f.pvpCool > c.g.time) && (f.state === 'idle' || f.state === 'attack') && !f.mv?.m.counter) {
    const rv = puppetThreat(c, h); if (rv) pvpCounter(c, h, rv);
  } else if (f.state === 'dodge' && !f.dodged) { const rv = puppetThreat(c, h); if (rv) perfectDodge(c, h, rv); }
}
function pvpCounter(c, h, rv) {
  const f = h.f;
  f.pvpCool = c.g.time + 1.2; c.interrupt(h); f.counterT = 9; f.blocking = false; f.ctrN = ((f.ctrN || 0) + 1) % 3;
  f.inv = Math.max(f.inv, D.pvpCounterInvSec); rv.f.swingUntil = 0;
  c.g.event('counter', { actor: h, target: rv, n: 1 }); c.sfx('parry', h); c.callout('Counter', 'good');
  if (h === c.g.player) c.count('counter');
  const id = ['counter_a', 'counter_b', 'counter_c'][f.ctrN];
  startMove(c, h, id, { target: rv, maxTravel: 0.2, force: true, def: { ...MOVES.counter_a, clip: id, dmg: D.counterDmg * 0.7 } });
  return true;
}

export function strike(c, a, e, m, mv = {}) {
  const g = c.g, ef = e.f, f = a.f;
  if (!live(e) || ef?.clashNext) return false;
  const dir = dirTo(a.pos, e.pos);
  let dmg = m.dmg * (mv.power || 1) * (f.perks?.melee || 1);
  const riposte = f.riposte > 0;
  if (riposte) dmg *= D.riposteMul;
  if (c.can(a, 'onehand') && !m.clip.startsWith('one')) dmg *= m.dmg >= 18 ? 1.3 : TUNE.one.dmgMul;
  dmg *= 1 + Math.min(M.varietyMax, f.variety?.length || 0) * M.varietyBonusMul;

  const forced = m.counter || m.paired || m.finisher || riposte || mv.o?.force || c.can(a, 'onehand');
  if (!ef.hero && !ef.puppet && !forced) {
    const r = c.aiDefend(e, a, m);
    if (r === 'evade') return false;
    if (r === 'block') { blocked(c, a, e, m, dir); return false; }
  }
  if (ef.hero) return hitHero(c, a, e, { ...m, mul: 1 }, dmg);
  if (riposte) f.riposte = 0;
  if (ef.state === 'broken') dmg *= 1.4;
  else if (ef.armor > 0 && !forced && isDuelist(ef)) dmg *= M.duelArmorMul;
  if (ef.def?.meleeTaken && !m.finisher) dmg *= ef.def.meleeTaken;
  if (c.can(a, 'onehand') && ef.arch?.boss && !m.finisher && !ef.puppet) {
    const O = TUNE.one; dmg *= O.bossTakenMul;
    ef.oneHits = (ef.oneHits || 0) + 1;
    const floor = mv.id === 'repel' || (ef.oneHits >= O.bossFloorEvery && (m.react === 'down' || m.react === 'spin'));
    if (floor) { ef.oneHits = 0; ef.armor = 0; }
    else m = { ...m, react: 'heavy', knock: Math.min(m.knock, O.bossStaggerMps), breaks: false };
  }
  if (!c.can(a, 'onehand') && !m.finisher && !ef.puppet) { const A = ef.arch; if (A?.boss) dmg *= M.bossTakenMul; else if (A && (A.role === 'agent' || A.role === 'duelist' || A.noLaunch)) dmg *= M.toughTakenMul; }
  const wasAir = ef.state === 'air';
  const dealt = c.damage(e, dmg, a, { kind: 'melee', move: mv.id || m.clip, tier: m.tier, dir, quiet: true });
  if (dealt <= 0 && e.alive && (e.invulnerable || ef.inv > 0)) { c.sfx('block', e); return false; }
  c.addCombo(a, m);
  const killed = !e.alive;
  impact(c, a, e, m, dir, killed);
  if (ef.puppet) return true;
  if (killed) { deathReact(c, e, a, m, dir); return true; }
  if (ef.guardMax && !forced && ef.state !== 'broken') { ef.guard -= (m.guard || m.dmg) * (isDuelist(ef) ? M.duelGuardChipMul : 0.35); ef.guardT = 0; if (ef.guard <= 0 && !m.radius) { guardBreak(c, e, a); return true; } }
  noteBlow(c, e, a, m, dir);
  react(c, e, a, wasAir && !m.spike && m.react !== 'down' ? { ...m, juggle: true } : m, dir, dealt);
  return true;
}

function contactPoint(a, e, m) {
  const L = a.g?.env.clips, alt = m.alt || (m.oneAlt && a.g?.combat?.can?.(a, 'onehand') ? m.oneAlt : null);
  const at = m.clip && !m.finisher && ((alt && L?.[alt]?.at) || L?.[m.clip]?.at);
  const h = at ? clamp(at[1] / 1.8, 0.1, 0.95) : m.react === 'gut' || m.react === 'body' ? 0.6 : m.react === 'sweep' ? 0.2 : m.kind === 'kick' ? 0.75 : 0.86;
  const d = dirTo(e.pos, a.pos);
  return [e.pos[0] + d[0] * 0.22, e.pos[1] + e.height * h, e.pos[2] + d[2] * 0.22];
}

const STOP = { flurry: 'stopFlurryMs', light: 'stopLightMs', medium: 'stopMediumMs', heavy: 'stopHeavyMs' };
const SHAKE = { flurry: 0.05, light: 'shakeLight', medium: 'shakeMedium', heavy: 'shakeHeavy' };

export function impact(c, a, e, m, dir, killed) {
  const g = c.g, tier = m.tier || 'light', big = tier === 'heavy';
  const p = contactPoint(a, e, m);
  const involvesHero = a === g.player || e === g.player;
  let stop = F[STOP[tier]] || 50; if (killed && tier !== 'flurry') stop = Math.max(stop, big ? F.stopKillMs : F.stopMediumMs * 1.4);
  if (involvesHero || a.f?.hero) c.hitStop(stop / 1000, a, e);
  g.fx(big || killed ? 'hit_heavy' : 'hit', { pos: p, dir, scale: big ? 1.2 : tier === 'flurry' ? 0.6 : 0.9, actor: e });
  if (big && m.knock >= 9) g.fx('sound_rings', { pos: p, dir, scale: 0.8 });
  if (big && TUNE.on.blood && !c.nonlethal(e) && g.rand() < 0.35) g.fx('blood_mist', { pos: p, dir, scale: 0.5 });
  const snd = m.kind === 'kick' ? (big ? 'kick_heavy' : 'kick') : (big ? 'punch_heavy' : 'punch');
  const streak = Math.min(F.comboPitchMax, (a.f?.combo || 0) * F.comboPitchStep * 0.5);
  c.sfx(snd, e, { vol: tier === 'flurry' ? 0.6 : tier === 'light' ? 0.8 : 1, rate: 1 + streak });
  if (big && killed) c.sfx('bone', e, { vol: 0.6 });
  if (!killed && tier !== 'flurry' && tier !== 'light' && g.rand() < 0.4) c.sfx('hurt', e, { vol: 0.6 });
  if (involvesHero) {
    const s = SHAKE[tier], v = typeof s === 'number' ? s : F[s]; c.shake(a === g.player ? a : e, killed ? Math.max(v + 0.1, big ? F.shakeKill : 0) : v);
    if (big) c.camKick(F.fovKickDeg);
  }
  c.flash(e, big ? 1 : 0.6);
}

function blocked(c, a, e, m, dir) {
  const g = c.g, ef = e.f;
  const cost = (m.guard || m.dmg) * (m.heavy ? 1.25 : 0.8);
  ef.guard -= cost; ef.guardT = 0; ef.blocks = (ef.blocks || 0) + 1;
  const p = contactPoint(a, e, m);
  g.event('block', { actor: e, src: a, move: m.clip });
  if ((ef.guard <= 0 && ef.guardMax > 0) || (m.breaks && !ef.arch?.boss)) { guardBreak(c, e, a); c.damage(e, m.dmg * 0.5, a, { kind: 'melee', move: m.clip, dir, quiet: true }); if (!e.alive) deathReact(c, e, a, m, dir); return; }
  e.yaw = yawTo(e.pos, a.pos);
  play(e, m.react === 'sweep' || m.clip === 'kick_low' ? 'block_low' : m.react === 'head' || m.clip === 'kick_high' ? 'block_high' : (g.rand() < 0.3 ? (g.rand() < 0.5 ? 'parry_l' : 'parry_r') : 'block_mid'), { fade: 0.04 });
  ef.kv = [dir[0] * 1.8, 0, dir[2] * 1.8]; shapeKnock(c, e);
  g.fx('hit', { pos: p, dir: [-dir[0], 0, -dir[2]], scale: 0.5, color: '#bcd7ff' });
  c.sfx('block', e); c.hitStop(0.035, a, e); c.shake(a, 0.08);
  c.noteBlocked(a, e);
}

export function guardBreak(c, e, src) {
  const ef = e.f; if (!live(e) || ef.puppet) return;
  c.interrupt(e);
  ef.guard = 0; setState(e, 'broken', M.breakStunSec * (ef.arch?.boss ? 0.8 : 1)); ef.poise = 0; ef.string = 0;
  play(e, 'guard_break', { fade: 0.05 });
  c.g.fx('hit_heavy', { pos: e.chest, scale: 1.3, color: '#ffe2a0' }); c.g.fx('sound_rings', { pos: e.chest, scale: 0.7 });
  c.sfx('parry', e); c.sfx('punch_heavy', e, { rate: 0.8 });
  c.hitStop(F.stopHeavyMs / 1000, src, e); c.shake(src, F.shakeHeavy);
  c.g.event('guardBreak', { actor: e, src });
  if (src === c.g.player) { c.count('guardBreak'); c.callout('Guard broken', 'break'); c.g.score(50, 'guardBreak'); }
}

// ---------------------------------------------------------------- reactions
export function react(c, e, src, m, dir, dealt = m.dmg) {
  const g = c.g, ef = e.f, A = ef.arch || {};
  if (ef.puppet || ef.noReact || e.mode === 'fixed') return;
  if (paired(c, e, src)) return;
  if (ef.pair && ef.state === 'held') return;   // bystanders cannot break a paired move
  const w = A.weight || 1;
  let r = m.react || 'head';
  const tough = A.boss || A.role === 'agent' || A.role === 'duelist' || A.noLaunch;
  // super armour
  if (ef.armor > 0 && !m.counter && !m.breaks) return;
  if (A.boss && src?.f?.hero && c.can(src, 'onehand') && r === 'heavy' && (ef.string || 0) >= 1) { ef.t = 0; c.dir.gap = 0; }
  if (A.relentless && !m.counter && !m.finisher) { if (m.heavy || m.tier === 'heavy') { c.interrupt(e); setState(e, 'hurt', 0.7); play(e, 'stagger'); ef.kv = [dir[0] * 4, 0, dir[2] * 4]; } return; }
  if (ef.state === 'broken' && !m.counter && r !== 'launch' && r !== 'thrown') {
    // keep them open; light flinch only
    if (m.tier !== 'flurry' || g.rand() < 0.3) play(e, r === 'gut' || r === 'body' ? 'hit_gut' : g.rand() < 0.5 ? 'hit_head_l' : 'hit_head_r', { fade: 0.04 });
    ef.kv = [dir[0] * 1.2, 0, dir[2] * 1.2]; shapeKnock(c, e);
    if (m.tier === 'heavy' && !A.noLaunch) { ef.guard = ef.guardMax; } else return;
    if (A.boss) r = 'heavy';
  } else if ((A.poise || 0) > 0 && ef.state !== 'air' && !m.counter && !m.breaks && r !== 'thrown') {
    ef.poise += dealt;
    const attacking = ef.state === 'windup' || ef.state === 'attack';
    if (ef.poise < A.poise * (attacking ? 1.5 : 1) && !(m.heavy && !A.noLaunch && !A.boss)) { if (!attacking && m.tier !== 'flurry') play(e, 'hit_body', { upper: true, speed: 1.4 }); return; }
    ef.poise = 0;
  }
  if (tough && !c.can(src, 'onehand')) {
    if (r === 'launch' && (A.noLaunch || A.boss || A.role === 'agent' || (ef.state !== 'broken' && !m.counter))) r = 'heavy';
    if ((r === 'down' || r === 'spin' || r === 'sweep') && (A.noLaunch || ((A.boss || A.role === 'agent' || A.role === 'duelist') && !m.counter && !m.breaks && e.hp > e.maxHp * 0.25))) r = 'heavy';
  }
  const wasBroken = ef.state === 'broken';
  c.interrupt(e);
  if (wasBroken) ef.guard = ef.guardMax;
  ef.string = (ef.string || 0) + 1; ef.stringT = 0;
  const k = (m.knock ?? 1.5) / w;

  if (ef.state === 'air' || (!e.grounded && ef.juggle > 0)) {
    ef.juggle++;
    if (m.spike || r === 'down' || r === 'spin' || ef.juggle > M.juggleMaxHits) { e.vel[1] = m.spike ? -16 : 2; ef.kv = [dir[0] * Math.max(k, 3), 0, dir[2] * Math.max(k, 3)]; ef.spiked = true; }
    else { e.vel[1] = M.jugglePopMps; ef.kv = [dir[0] * 0.8, 0, dir[2] * 0.8]; }
    setState(e, 'air', 3); return;
  }
  if (src && r !== 'sweep') e.yaw = yawTo(e.pos, src.pos);
  ef.kv = [dir[0] * k, 0, dir[2] * k]; ef.slamBy = k >= M.wallSlamMinMps * 0.8 ? src : null;
  if (r === 'heavy') ef.kv = [dir[0] * Math.min(k, 7), 0, dir[2] * Math.min(k, 7)];
  shapeKnock(c, e, m);
  switch (r) {
    case 'launch':
      e.vel[1] = M.launchMps; e.grounded = false; ef.juggle = 1; ef.spiked = false; e.pos[1] += 0.05;
      setState(e, 'air', 3); play(e, 'launched', { hold: true, speed: adaptive(g) ? 1.6 : 0.8 }); g.event('launch', { actor: e, src }); return;
    case 'down': case 'spin': case 'sweep':
      knockDown(c, e, r === 'sweep' ? 'knockdown' : 'knockdown', r === 'sweep' ? 0.6 : M.downSec);
      if (r !== 'sweep' && k > 5) { e.vel[1] = 3; e.grounded = false; }
      return;
    case 'thrown': knockDown(c, e, 'thrown', M.downSec); return;
    case 'heavy': setState(e, 'hurt', M.heavyStunSec * (A.boss ? 0.7 : 1)); play(e, k > 5 ? 'stagger' : 'hit_heavy', { fade: 0.04 }); return;
    case 'gut': setState(e, 'hurt', M.stunSec * 1.4); play(e, 'hit_gut', { fade: 0.04 }); return;
    case 'body': setState(e, 'hurt', M.stunSec); play(e, 'hit_body', { fade: 0.04 }); return;
    case 'shot': setState(e, 'hurt', 0.3); play(e, 'hit_shot', { fade: 0.04 }); return;
    default: {
      setState(e, 'hurt', m.tier === 'flurry' ? 0.3 : M.stunSec);
      ef.flip = !ef.flip;
      play(e, m.side ? (m.side > 0 ? 'hit_head_l' : 'hit_head_r') : m.tier === 'flurry' ? (ef.flip ? 'hit_head_l' : 'hit_body') : (ef.flip ? 'hit_face' : 'hit_head_r'), { fade: 0.04 });
    }
  }
}

export function knockDown(c, e, clip = 'knockdown', sec = M.downSec) {
  const ef = e.f; c.interrupt(e);
  setState(e, 'down', sec + 0.5); ef.juggle = 0; ef.thud = 0.35;
  play(e, clip, { hold: true, fade: 0.05 });
  c.g.event('knockdown', { actor: e });
}

export function deathReact(c, e, src, m, dir) {
  const ef = e.f; if (!ef || ef.puppet) return;
  if (paired(c, e, src)) return;
  if (ef.def?.deathClip) return;
  if (ef.wasDown) { ef.wasDown = false; ef.reacted = true; return; }
  const k = Math.max(m.knock ?? 2, m.tier === 'heavy' ? 7 : 3.5) / (ef.arch?.weight || 1);
  if (src?.pos) if (e.grounded && m.react !== 'thrown') e.yaw = yawTo(e.pos, src.pos);
  ef.kv = [dir[0] * k, 0, dir[2] * k]; ef.slamBy = k > 5 ? src : null; ef.deadT = 0;
  let clip = m.react === 'spin' || m.clip === 'kick_spin' ? 'death_spin' : m.kind === 'arc' ? 'death_knees' : m.react === 'gut' ? 'death_front' : m.react === 'thrown' ? 'thrown' : 'death_back';
  if (m.react === 'launch' || m.tier === 'heavy') { if (k > 6 || m.react === 'launch') { e.vel[1] = m.react === 'launch' ? 6 : 3.2; e.grounded = false; } }
  if (c.nonlethal(e)) clip = m.react === 'thrown' ? 'thrown' : 'knockdown';
  else if (clip === 'death_back' && k > 6 && authored(c.g)) clip = 'knockdown';   // hurled backward
  play(e, clip, { hold: true, fade: 0.05, speed: k > 6 ? 1.25 : 1 });
  ef.thud = 0.5; ef.reacted = true;
  if (m.kind !== 'arc' && k <= R.limitMps && (k >= R.minMps || m.react === 'launch' || ef.wasAir || m.kind === 'blast')) ragdoll(c, e, dir, Math.max(k, R.minMps), m.react === 'launch' || m.kind === 'blast' ? R.liftHighMps : ef.wasAir ? 0.5 : R.liftMps);
}
// Remember a blow that left a foe pinned at its floor, so a kill confirmed from outside still throws the body.
export function noteBlow(c, e, src, m, dir) { if (e.f && e.hpFloor > 0 && e.hp <= e.hpFloor + 0.5) e.f.blow = { src, m, dir, at: c.g.realTime }; }

const R = TUNE.ragdoll;
// Hand a violently killed body to physics. Bodies a script owns keep their authored fall.
export function ragdoll(c, e, dir, speed, lift = R.liftMps, delay = R.delaySec) {
  const g = c.g, ef = e.f, d = ef?.def || {};
  if (!TUNE.on.ragdoll || !authored(g) || !ef || ef.hero || ef.puppet || e.mode !== 'ground' || e.ragdoll) return false;
  if (d.ragdoll === false || e.data?.ragdoll === false || c.enc?.spec.ragdoll === false || (d.ragdoll !== true && (d.actor || d.id || d.deathClip || ef.arch?.boss || d.boss))) return false;
  if (c.nonlethal(e) || g.quick) return false;
  let busy = 0; for (const x of c.corpses) if (x !== e && !x.removed && (x.ragdoll || x.f?.rag) && (x.f?.deadT || 0) < R.busySec) busy++;
  if (busy >= R.maxActive) return false;
  const v = Math.min(R.maxMps, speed * R.impulseMul);
  // stay on solid ground: a body flung off a ledge would be lost from view
  const y0 = g.world.ground(e.pos[0], e.pos[1] + 0.3, e.pos[2], 0.5)?.y; if (y0 === undefined) return false;
  for (const s of [1.2, 2.4, Math.max(2.5, v * 0.6)]) {
    if (wallAhead(g, [e.pos[0], y0, e.pos[2]], dir, s, 0.8)) break;
    const gr = g.world.ground(e.pos[0] + dir[0] * s, y0 + 0.5, e.pos[2] + dir[2] * s, 0.5); if (!gr || y0 - gr.y > R.maxDropM) return false;
  }
  ef.rag = { at: delay, act: e.act, impulse: [dir[0] * v, lift, dir[2] * v] };
  // keep the simulated body near where the physical one will rest
  if (delay <= 0) { ef.kv = [dir[0] * v * 1.3, 0, dir[2] * v * 1.3]; startRagdoll(e); }
  return true;
}
export function startRagdoll(e) {
  const ef = e.f, r = ef.rag; ef.rag = null;
  if (r && e.act === r.act && e.visible) { e.ragdoll = ef.ragOwn = { impulse: r.impulse, t: 0, blend: R.blendSec }; ef.ragAct = e.act; ef.ragTp = e.teleported; }
}

// Environmental slam when a knocked body meets a wall.
export function wallSlam(c, e, hit) {
  const g = c.g, ef = e.f, src = ef.slamBy; ef.slamBy = null;
  if (!src || hit.speed < M.wallSlamMinMps * 0.6) return false;
  const p = [e.pos[0] - hit.normal[0] * e.radius, e.pos[1] + 1.2, e.pos[2] - hit.normal[2] * e.radius], surf = surfaceOf(hit.col?.mat);
  g.fx('debris', { pos: p, normal: hit.normal, dir: hit.normal, surface: surf, scale: 0.8 }); g.fx('dust', { pos: p, normal: hit.normal, surface: surf });
  c.sfx(surf === 'wood' ? 'wood_break' : surf === 'glass' ? 'glass_break' : 'wall_break', e, { vol: 0.7 }); c.sfx('body_fall', e);
  c.shake(src, F.shakeHeavy);
  const prop = c.propOf(hit.col); if (prop) c.damageProp(prop, M.propSlamDmg * 2, { point: p, dir: [-hit.normal[0], 0, -hit.normal[2]], force: 8 });
  g.event('wallSlam', { actor: e, src, pos: p });
  if (!e.alive) return true;
  if (src === g.player) { c.callout('Wall slam', 'slam'); g.score(40, 'slam'); c.addFocus(0.05); }
  c.damage(e, M.wallSlamDmg * (src.f?.perks?.melee || 1), src, { kind: 'slam', dir: hit.normal, quiet: true });
  e.yaw = Math.atan2(hit.normal[0], hit.normal[2]);
  if (!e.alive) { play(e, c.nonlethal(e) ? 'knockdown' : 'death_knees', { hold: true }); ef.rag = null; ragdoll(c, e, [hit.normal[0], 0, hit.normal[2]], 2.5, 0.5, 0.12); return true; }
  c.interrupt(e); setState(e, 'hurt', 1.0); play(e, 'wall_slam', { fade: 0.04 });
  return true;
}

// ---------------------------------------------------------------- enemy strike on its target
export function foeMove(id) {
  const base = MOVES[id] || MOVES.cross, x = FOE_MOVES[id] || {};
  const heavy = !!x.heavy;
  return { ...base, last: undefined, tier: heavy ? 'heavy' : 'light', react: heavy ? 'heavy' : (base.react === 'gut' || base.react === 'body' ? base.react : 'head'), knock: heavy ? 5 : 1.5, heavy, mul: 1, air: x.lunge > 4 ? 0.5 : 0, radius: 0, ...x };
}

function foeContact(c, a, mv, m, lastHit) {
  const g = c.g, f = a.f; f.tele = null;
  if (m.radius) {
    g.fx('shockwave', { pos: [...a.pos], scale: 1.2 }); g.fx('ground_crack', { pos: [...a.pos], surface: surfaceOf(a.surface) }); c.sfx('punch_heavy', a); c.g.shake(0.4);
  }
  const victims = m.radius ? c.foes(a) : [mv.target];
  for (const t of victims) {
    if (!live(t) || !t.f) continue;
    const d = dist2(a.pos, t.pos), reach = m.radius || Math.max(TUNE.ai.foeReachM, (m.reach || 1) + 0.45);
    const mm = lastHit && m.lastReact ? { ...m, react: m.lastReact, knock: 7, mul: 1.2 } : m;
    const dmg = (f.dmg || 7) * (mm.mul || 1) * (mv.power || 1);
    if (t.f.hero) {
      // a dodge that just started still counts as perfect even though the body has moved away
      if (t.f.state === 'dodge' && t.f.st <= D.perfectDodgeMs / 1000 * c.diff.windowMul + D.lateGraceMs / 1000 && (mv.aimedAt === t || d < reach + 2.5) && d < reach + D.dodgeM) { perfectDodge(c, t, a); continue; }
      if (d > reach || Math.abs(t.pos[1] - a.pos[1]) > 1.6) continue;
      if (!m.radius && d > 0.6 && Math.abs(wrap(yawTo(a.pos, t.pos) - a.yaw)) > TUNE.ai.foeArcRad) continue;
      if (hitHero(c, a, t, mm, dmg)) mv.landed = true;
    } else if (d <= reach + 0.3) {
      if (t.f.state === 'held' && t.f.heldBy?.f?.hero) continue;      // that one belongs to the hero's move
      if (!t.f.puppet && g.rand() < (t.f.arch?.block || 0.3)) { play(t, 'block_mid'); c.sfx('block', t, { vol: 0.5 }); continue; }
      const dir = dirTo(a.pos, t.pos), n = c.allyScale(a, t, dmg);
      c.damage(t, n, a, { kind: 'melee', move: mv.id, dir, quiet: true });
      impact(c, a, t, mm, dir, !t.alive);
      if (!t.alive) deathReact(c, t, a, mm, dir); else if (n > 0 || mm.heavy) react(c, t, a, { ...mm, knock: Math.min(mm.knock, 5) }, dir, Math.max(n, 5));
      mv.landed = true;
    }
    if (f.mv !== mv) return;
  }
}

// Returns true when the hit landed on the hero.
export function hitHero(c, src, h, m, dmg) {
  const g = c.g, f = h.f;
  if (!live(h)) return false;
  if (f.inv > 0 || f.state === 'finisher' || f.state === 'paired' || f.cineInv) { if (f.state === 'dodge') perfectDodge(c, h, src); return false; }
  const dir = dirTo(src.pos, h.pos);
  if (c.can(h, 'onehand') && !m.unblockableOne) { oneHandBlock(c, h, src); return false; }
  // early counter press
  if (!m.unblockable && f.counterT < D.counterEarlyMs / 1000 * c.diff.windowMul && c.can(h, 'counter')) { doCounter(c, h, [src], true); return false; }
  if (h === g.player && c.diff.autoCounter && TUNE.on.autoCounter && !m.unblockable && !g.auto && c.can(h, 'counter') && f.state !== 'hurt' && (f.autoCtr = (f.autoCtr || 0) + 1) % 3 === 0) { doCounter(c, h, [src], false); return false; }
  const facing = Math.abs(wrap(yawTo(h.pos, src.pos) - h.yaw)) < D.blockArcRad;
  if (f.blocking && facing) {
    if (m.unblockable) { f.blocking = false; c.callout('Unblockable: dodge it', 'warn'); }
    else {
      f.pguard = (f.pguard ?? D.playerGuardMax) - D.blockGuardCost * (m.heavy ? 2.5 : 1); f.pguardT = 0;
      if (f.pguard <= 0 && h.invulnerable) f.pguard = D.playerGuardMax;
      if (f.pguard <= 0) { f.pguard = D.playerGuardMax; f.blocking = false; c.interrupt(h); setState(h, 'hurt', 0.8); play(h, 'guard_break'); c.sfx('parry', h, { rate: 0.7 }); c.shake(h, 0.3); g.event('guardBreak', { actor: h, src }); return false; }
      h.yaw = yawTo(h.pos, src.pos);
      play(h, m.heavy ? 'block_high' : (f.flip = !f.flip) ? 'block_mid' : 'block_high', { fade: 0.04 });
      f.kv = [dir[0] * 2.5, 0, dir[2] * 2.5]; shapeKnock(c, h);
      g.fx('hit', { pos: contactPoint(src, h, m), dir, scale: 0.5, color: '#bcd7ff' }); c.sfx('block', h); c.hitStop(0.04, src, h); c.shake(h, 0.12);
      g.event('block', { actor: h, src, move: m.clip }); c.count('block', h);
      const chip = dmg * D.blockChipFrac; if (chip > 0 && h.hp - chip > 1) c.damage(h, chip, src, { kind: 'chip', quiet: true, dir });
      return false;
    }
  }
  if (f.mercy > 0 && !m.heavy) return false;
  if (h.invulnerable) return false;
  if (m.grab && !src.f.hero) { startGrab(c, src, h); return true; }
  const dealt = c.damage(h, dmg, src, { kind: 'melee', move: m.clip, tier: m.tier, dir, quiet: true });
  if (dealt <= 0 && h.alive && !(h.hpFloor > 0)) return false;
  impact(c, src, h, m, dir, !h.alive);
  if (!h.alive) return true;
  hurtHero(c, h, src, m, dir);
  return true;
}

export function hurtHero(c, h, src, m, dir) {
  const f = h.f; f.mercy = D.mercySec * (m.heavy ? 1.6 : 1);
  if (f.state === 'grabbed') return;
  c.interrupt(h); f.blocking = false; f.queue = null;
  const k = m.knock || 1.5; f.kv = [dir[0] * k, 0, dir[2] * k]; shapeKnock(c, h);
  if (m.react === 'down' && h.grounded) { if (k >= 10) { h.vel[1] = 3.5; h.grounded = false; } setState(h, 'down', 1.15); f.inv = 1.5; play(h, 'knockdown', { hold: true, speed: 1.5 }); f.getup = false; }
  else if (m.heavy) { setState(h, 'hurt', D.hurtHeavySec); play(h, 'hit_heavy', { speed: 1.2 }); }
  else { setState(h, 'hurt', D.hurtStunSec); play(h, m.react === 'body' || m.react === 'gut' ? 'hit_body' : (f.flip = !f.flip) ? 'hit_head_l' : 'hit_face', { speed: 1.3, fade: 0.04 }); }
}

// ---------------------------------------------------------------- counters and perfect dodges
// Foes currently threatening hero h, soonest impact first.
export function threats(c, h, range = D.counterRangeM) {
  const out = [];
  for (const e of c.fighters) {
    const t = e.f?.tele; if (!t || t.target !== h || !live(e) || t.kind === 'shot') continue;
    if (dist2(e.pos, h.pos) > Math.max(range, t.range || 0)) continue;
    out.push(e);
  }
  return out.sort((x, y) => x.f.tele.left - y.f.tele.left);
}

export function tryCounter(c, h) {
  const f = h.f; f.counterT = 0;
  const win = D.counterWindowMs / 1000 * c.diff.windowMul;
  const list = threats(c, h).filter(e => e.f.tele.left <= win);
  const ok = list.filter(e => !e.f.tele.unblockable);
  if (ok.length) {
    // others about to strike are swept into the same counter
    for (const e of threats(c, h)) if (!ok.includes(e) && !e.f.tele.unblockable && e.f.tele.left <= ok[0].f.tele.left + D.counterChainMs / 1000) ok.push(e);
    const perfect = ok[0].f.tele.left <= D.parryPerfectMs / 1000 * c.diff.windowMul;
    doCounter(c, h, ok.slice(0, D.multiCounter), perfect); return true;
  }
  if (list.length) { c.callout('Dodge that one', 'warn'); }
  const rv = puppetThreat(c, h);
  if (rv && !(f.pvpCool > c.g.time)) return pvpCounter(c, h, rv);
  // armed enemy close by and aiming: counter disarms
  const gunner = c.foes(h).find(e => targetable(e) && !e.f.puppet && !e.f.hero && isGun(e.weapon) && !e.f.arch?.bulletDodge && !e.f.arch?.relentless && !e.f.arch?.noLaunch && dist2(e.pos, h.pos) < M.disarmRangeM);
  if (gunner && c.can(h, 'melee')) { startDisarm(c, h, gunner); return true; }
  return false;
}

export function doCounter(c, h, list, perfect) {
  const g = c.g, f = h.f, e = list[0];
  c.interrupt(h); f.blocking = false; f.counterT = 9; f.queue = null;
  for (const x of list) { c.interrupt(x); hold(c, x, h, 1.2); x.yaw = yawTo(x.pos, h.pos); play(x, 'stagger', { speed: 1.3 }); }
  f.ctrN = ((f.ctrN || 0) + 1) % 3;
  const id = ['counter_a', 'counter_b', 'counter_c'][f.ctrN];
  const boss = e.f.arch?.boss || e.f.arch?.role === 'agent' || e.f.arch?.role === 'duelist';
  f.inv = Math.max(f.inv, 0.7);
  g.event(perfect ? 'parry' : 'counter', { actor: h, target: e, n: list.length });
  if (perfect) g.event('counter', { actor: h, target: e, n: list.length, perfect: true });
  c.sfx('parry', h); c.addFocus(TUNE.focus.perCounter * (perfect ? 1.5 : 1), h);
  if (h === g.player) {
    g.score(perfect ? 60 : 30, perfect ? 'parry' : 'counter'); if (perfect) g.stats.perfect++;
    c.callout(perfect ? 'Perfect parry' : list.length > 1 ? `${list.length}× counter` : 'Counter', perfect ? 'perfect' : 'good');
    c.count(perfect ? 'parry' : 'counter'); if (perfect) c.count('counter');
  }
  g.fx('flash', { pos: contactPoint(h, e, MOVES.jab), scale: 0.4 });
  c.hitStop((perfect ? F.stopParryMs : F.stopMediumMs) / 1000, h, e);
  if (perfect && h === g.player) c.slow(0.35, 0.35);
  const dmg = perfect ? D.parryDmg : D.counterDmg;
  // opponents who stay on their feet take the standing half when the library has one
  const stays = !!(boss || e.f.arch?.noLaunch), cost = perfect ? 55 : 30;
  const stand = stays && g.env.clips?.[pairOf(g, id)?.stand]?.kind === 'paired' && (boss ? e.f.guardMax > 0 : !c.can(h, 'onehand'));
  const floors = !stays || (!boss && c.can(h, 'onehand'));
  const pair = (floors || stand) && !e.f.arch?.relentless && dist2(h.pos, e.pos) < 2.5 ? pairTiming(g, id, h, e, stand ? M.pairStandSpeedMax : undefined) : {};
  const mv = startMove(c, h, id, {
    target: e, maxTravel: 0.2, force: true, ...pair,
    onHit: (mv, i, last, m) => {
      for (const x of list) {
        if (!live(x)) continue; releaseHeld(c, x);
        const tough = x.f.arch?.boss || x.f.arch?.role === 'agent' || x.f.arch?.role === 'duelist';
        if (tough && x.f.guardMax) {
          if (mv.pair?.e === x && x.f.guard - cost <= 0) dropPair(mv);      // the guard break has its own reaction
          strike(c, h, x, { ...m, dmg: dmg * 0.7, react: 'heavy', knock: 4 }, mv);
          if (live(x)) { x.f.guard -= cost; x.f.guardT = 0; if (x.f.guard <= 0) guardBreak(c, x, h); else { x.f.open = 1.0; x.f.string = 0; if (perfect) x.f.throwable = g.time + 1; } }
        } else strike(c, h, x, { ...m, dmg }, mv);
      }
      dropPair(mv);
      if (perfect) f.riposte = D.riposteSec;
    },
    onEnd: () => { for (const x of list) releaseHeld(c, x); },
  });
  if (pair.speed) pairWith(c, h, e, mv, { stand });
  mv.cancel = mv.hits[0] + (boss ? 0.15 : 0.22);
  f.countering = true;
  return mv;
}

export function perfectDodge(c, h, src) {
  const g = c.g, f = h.f; if (f.dodged) return; f.dodged = true;
  f.riposte = D.riposteSec; f.inv = Math.max(f.inv, 0.4);
  g.event('perfectDodge', { actor: h, src });
  c.addFocus(D.perfectFocus, h);
  if (src?.f && !src.f.hero && !src.f.puppet) { src.f.open = D.riposteSec; src.f.throwable = g.time + D.riposteSec; src.f.armor = 0; }
  if (h === g.player) {
    g.stats.perfect++; g.score(50, 'perfectDodge'); c.count('perfectDodge'); c.count('dodge');
    c.callout('Perfect dodge', 'perfect');
    if (!c.focusing) { c.slow(D.perfectSlowScale, D.perfectSlowSec, { hero: 2.2 }); c.sfx('slow_in', h, { vol: 0.6 }); }
  }
  h.effect('ghost', 0.6); f.ghostT = 0.5;
}

function oneHandBlock(c, h, src) {
  const f = h.f, g = c.g;
  f.flip = !f.flip;
  if (!f.mv) { h.yaw = yawTo(h.pos, src.pos); play(h, f.flip ? 'block_one_a' : 'block_one_b', { fade: 0.04 }); }
  c.sfx('block', h, { vol: 0.8 }); g.fx('hit', { pos: contactPoint(src, h, MOVES.jab), scale: 0.5 });
  g.event('block', { actor: h, src, oneHand: true }); c.hitStop(0.03, src, h);
  if (h === g.player) c.count('block');
  f.oneBlocks = (f.oneBlocks || 0) + 1;
  if (src.f && !src.f.hero && f.oneBlocks % 4 === 0) { c.interrupt(src); setState(src, 'hurt', 0.9); play(src, 'stagger'); const d = dirTo(h.pos, src.pos); src.f.kv = [d[0] * 5, 0, d[2] * 5]; }
}

// ---------------------------------------------------------------- paired moves
export function hold(c, e, by, sec = 2) { if (!live(e) || e.f.puppet) return; c.interrupt(e); setState(e, 'held', sec); e.f.heldBy = by; e.f.kv = [0, 0, 0]; e.speed = 0; }
export function releaseHeld(c, e) { if (e?.f && e.f.state === 'held') { setState(e, 'idle'); e.f.heldBy = null; e.f.ghost = false; e.f.t = Math.max(e.f.t, 0.6); } }

// Authored two-person moves: the victim plays the matching half on the same clock.
const pairOf = (g, clip) => { const pr = TUNE.on.paired && g.env.clips?.[clip]?.pair; return pr && g.env.clips[pr.clip]?.kind === 'paired' ? pr : null; };
const canPair = (h, e) => live(e) && e.f && !e.f.puppet && !e.f.hero && !e.f.noReact && !e.invulnerable && e.grounded && h.grounded && e.mode === 'ground' && h.mode === 'ground' && Math.abs(e.pos[1] - h.pos[1]) < 0.4;
// Timing that lets both halves of a pair read clearly.
function pairTiming(g, id, h, e, max = M.pairSpeedMax) {
  if (!pairOf(g, moveDef(id).clip) || !canPair(h, e)) return {};
  const clip = moveDef(id).clip, hit = clipInfo(g, clip).hits[0], speed = Math.min(max, (TUNE.on.pacing && PACE[clip]?.[0]) || max, hit / (moveDef(id).contact || hit));
  return { speed, contact: hit / speed, synced: true };
}
function pairWith(c, h, e, mv, o = {}) {
  const g = c.g, pr = pairOf(g, mv.m.clip); if (!pr || !canPair(h, e)) return null;
  const clip = o.stand ? pr.stand : pr.clip, meta = g.env.clips[clip];
  const act = play(e, clip, { speed: mv.speed, from: mv.clipFrom, hold: !!meta.hold, fade: 0.08, flip: o.flip });
  e.f.ghost = true; e.f.dur = Math.max(e.f.dur, mv.end * 4 + 0.5); e.f.root = null;
  mv.pair = { e, act, own: h.act, meta, pr, by: h, done: false, stand: !!o.stand, flip: !!o.flip, to: o.to, lead: o.lead || 0 };
  e.f.pair = mv.pair;
  return mv.pair;
}
function alignPair(g, h, mv, dt, snap) {
  const P = mv.pair, { e, pr } = P;
  if (e.act !== P.act) { mv.pair = null; e.f.pair = null; return; }
  if (h.act === P.own) { P.act.t = Math.min(P.act.dur, P.own.t); P.act.speed = P.own.speed * (h.timeScale || 1) / Math.max(0.05, e.timeScale || 1); }
  const x = (pr.x || 0) * (P.flip ? -1 : 1), z = pr.dist, cs = Math.cos(h.yaw), sn = Math.sin(h.yaw);
  const dx = h.pos[0] + x * cs + z * sn - e.pos[0], dz = h.pos[2] - x * sn + z * cs - e.pos[2];
  const k = snap ? 1 : Math.min(1, dt * M.pairAlignK), own = P.lead || 0;
  // `lead` is the share of the correction the attacker makes
  if (own) safeMove(g, h, -dx * k * own, -dz * k * own);
  safeMove(g, e, dx * k * (1 - own), dz * k * (1 - own));
  if (own && snap) { const ex = h.pos[0] + x * cs + z * sn - e.pos[0], ez = h.pos[2] - x * sn + z * cs - e.pos[2]; safeMove(g, e, ex, ez); }
  e.yaw = h.yaw + (pr.yaw ?? Math.PI);
}
function dropPair(mv) {
  const P = mv.pair; if (!P) return; mv.pair = null;
  if (P.e.f?.pair === P) P.e.f.pair = null;
  if (!P.done && P.e.act === P.act && P.e.alive) P.e.stopAnim();
}
// Called instead of a generic reaction while the victim is inside a paired move.
function paired(c, e, src) {
  const P = src?.f?.mv?.pair; if (!P || P.e !== e || P.done || e.act !== P.act) return false;
  const ef = e.f; if (e.alive && (ef.state === 'phase' || ef.yielded)) return false;
  if (P.stand && !e.alive) {
    // both halves agree up to the hit, so a killing counter carries on into the fall
    P.meta = c.g.env.clips[P.pr.clip]; P.stand = false;
    P.act = play(e, P.pr.clip, { speed: src.f.mv.speed, from: P.act.t, hold: true, fade: 0.05 });
  }
  P.done = true; ef.pair = null; P.act.speed = src.f.mv.speed;
  let left = Math.max(0, P.act.dur - P.act.t) / Math.max(0.1, P.act.speed);
  if (P.stand) {
    // fit the recovery to the usual stun and spacing, so duels keep their rhythm
    left = M.heavyStunSec * (ef.arch?.boss ? 0.7 : 1);
    // the last moments of the clip are nearly still, so they may run on past the stun
    P.act.speed = clamp((P.act.dur - P.act.t) / left, 0.8, !TUNE.on.pacing ? 2.4 : PACE[src.f.mv.m.clip] ? M.pairReelSpeedMax - 0.2 : M.pairReelSpeedMax);
    ef.reel = P.act;
    const back = Math.min(1, M.pairStandM / (ef.arch?.weight || 1) / Math.max(0.1, P.meta.move || 0));
    P.k = back * rootScale(c, e, [-Math.sin(e.yaw), 0, -Math.cos(e.yaw)], (P.meta.move || 0) * back);
  }
  else if (TUNE.on.pacing && P.meta.hold && P.act.speed > M.pairFallSpeedMax) P.act.speed = M.pairFallSpeedMax;
  ef.kv = [0, 0, 0]; ef.ghost = false; ef.heldBy = null; ef.juggle = 0; ef.spiked = false;
  const far = (P.meta.move || 0) * (P.k || 1);
  ef.root = P.meta.path ? { act: P.act, meta: P.meta, t: P.act.t, k: P.k || 1, slam: P.k && !P.stand ? M.wallSlamMinMps : 0, flip: P.flip, to: P.to } : null;
  ef.slamBy = far > 1.5 ? src : null;
  if (P.meta.hold) ef.thud = Math.max(0.1, Math.min(0.6, left * 0.6));
  if (!e.alive) { ef.reacted = true; ef.deadT = 0; return true; }
  if (ef.guardMax && ef.guard <= 0) ef.guard = ef.guardMax;
  if (P.meta.hold) { setState(e, 'down', left + M.pairDownSec); c.g.event('knockdown', { actor: e }); }
  else setState(e, 'hurt', P.stand ? left : Math.max(M.heavyStunSec, left));
  return true;
}

export const canThrow = e => targetable(e) && !e.f.puppet && !e.f.hero && !e.f.arch?.noLaunch && !e.f.arch?.relentless && e.grounded && !['air', 'down', 'held', 'getup'].includes(e.f.state)
  && (!isDuelist(e.f) || e.f.state === 'broken' || (e.f.open > 0 && e.f.throwable > e.g.time));

// The authored throw for a direction relative to the thrower's facing (positive to the left).
export function throwFor(g, rel, clip = 'throw_hip') {
  const L = g.env.clips, more = L?.[clip]?.throws; if (!more?.length) return null;
  let best = null;
  for (const n of [clip, ...more]) {
    const d = L[n]?.dir; if (d === undefined || !pairOf(g, n)) continue;
    for (const flip of [false, true]) {
      if (flip && Math.abs(Math.sin(d)) < 0.1) continue;
      const err = wrap(rel - (flip ? -d : d));
      if (!best || Math.abs(err) < Math.abs(best.err)) best = { clip: n, flip, err };
    }
  }
  return best;
}

// The way a thrown body really travels, relative to the thrower's facing.
function throwLine(g, pick) {
  const m = g.env.clips[pick.clip], v = g.env.clips[m.pair.clip]?.travel, d = pick.flip ? -m.dir : m.dir;
  if (!v || Math.hypot(v[0], v[2]) < 0.5) return d;
  const line = Math.atan2(pick.flip ? -v[0] : v[0], v[2]) + (m.pair.yaw ?? Math.PI);
  return Math.abs(wrap(line - d)) < 0.4 ? wrap(line) : d;
}

export function startThrow(c, h, e, dir) {
  const g = c.g, f = h.f; c.interrupt(h); hold(c, e, h, 2);
  // throw toward another foe, a wall, the stick, or past the hero
  const pair = pairTiming(g, 'throw_hip', h, e), y0 = yawTo(h.pos, e.pos);
  let to = dir;
  const other = c.foes(h).filter(x => x !== e && targetable(x) && dist2(x.pos, e.pos) < 6).sort((x, y) => dist2(x.pos, e.pos) - dist2(y.pos, e.pos))[0];
  const wall = wallAround(g, e.pos, M.wallSlamM + 1, 8, 1, w => !isClip(w.col));
  if (other && !dir) to = dirTo(e.pos, other.pos); else if (wall && (!dir || dir[0] * wall.dir[0] + dir[2] * wall.dir[2] > 0.3)) to = wall.dir; else if (!to) to = pair.speed ? dirTo(h.pos, e.pos) : dirTo(e.pos, h.pos);
  // The authored throw nearest the wanted direction. With only a forward throw, throws back over the shoulder stay free-form.
  const turn = wrap(Math.atan2(to[0], to[2]) - y0), pick = pair.speed ? throwFor(g, turn) : null, onward = pair.speed && (pick || Math.abs(turn) <= M.pairTurnMaxRad);
  // what is left over between the authored line and the wanted one is turned out while taking hold
  const twist = pick ? wrap(turn - throwLine(g, pick)) : 0;
  if (onward) { h.yaw = y0 + (pick ? 0 : turn); to = [Math.sin(y0 + turn), 0, Math.cos(y0 + turn)]; }
  f.inv = Math.max(f.inv, 0.9);
  g.event('throw', { actor: h, target: e });
  const mv0 = startMove(c, h, 'throw_hip', {
    target: e, maxTravel: 0.2, ...(onward ? { ...pair, noFace: true, path: mv => { h.speed = 0; if (pick && mv.hi === 0) h.yaw = y0 + twist * smooth(mv.t / M.pairTurnSec); } } : {}), ...(pick ? { def: { ...MOVES.throw_hip, clip: pick.clip }, flip: pick.flip } : {}),
    onHit: (mv, i, last, m) => {
      mv.held = null; if (!live(e)) return; releaseHeld(c, e);
      if (h === g.player) { c.count('throw'); c.callout('Throw', 'good'); }
      if (!mv.pair) e.yaw = Math.atan2(-to[0], -to[2]);
      c.damage(e, M.throwDmg * (c.can(h, 'onehand') ? 2 : 1) * (f.perks?.melee || 1), h, { kind: 'melee', move: 'throw_hip', dir: to, quiet: true });
      c.addCombo(h, m); impact(c, h, e, m, to, !e.alive);
      if (e.alive && e.f.guardMax) e.f.guard = e.f.guardMax;
      if (paired(c, e, h)) { e.f.thrownBy = h; e.f.slamBy = h; return; }
      dropPair(mv);
      if (e.alive && e.f.state === 'phase') return;
      e.yaw = Math.atan2(-to[0], -to[2]);
      const tv = M.throwDistM * 2.8; e.f.kv = [to[0] * tv, 0, to[2] * tv]; e.f.slamBy = h; e.f.thrownBy = h; e.vel[1] = 3.5; e.grounded = false; e.pos[1] += 0.05;
      if (e.alive) knockDown(c, e, 'thrown', M.downSec); else { play(e, 'thrown', { hold: true }); e.f.thud = 0.4; e.f.reacted = true; ragdoll(c, e, to, tv * 0.8, 3); }
    },
  });
  mv0.held = e;
  if (onward) { const P = pairWith(c, h, e, mv0, { flip: pick?.flip, to, lead: pick ? M.pairThrowPivot : 0 }); if (P) P.k = M.throwDistM / Math.max(1, P.meta.move || 2); }
  return mv0;
}

export function startDisarm(c, h, e) {
  const g = c.g, f = h.f, pair = e.f.state === 'down' || e.f.state === 'getup' ? {} : pairTiming(g, 'disarm', h, e); c.interrupt(h); hold(c, e, h, 1.5); f.inv = Math.max(f.inv, 0.8);
  e.yaw = yawTo(e.pos, h.pos);
  const mv = startMove(c, h, 'disarm', {
    target: e, maxTravel: 0.25, ...pair,
    onHit: (mv, i, last, m) => {
      mv.held = null; if (!live(e)) return; releaseHeld(c, e);
      const w = e.weapon; c.arm(e, 'fists'); e.f.disarmed = true;
      g.event('disarm', { actor: h, target: e, weapon: w }); c.sfx('cock', h); c.sfx('bone', e, { vol: 0.5 });
      if (h === g.player) { c.count('disarm'); c.callout('Disarmed', 'good'); g.score(50, 'disarm'); }
      if (isGun(w)) { if (c.can(h, 'guns') && !isGun(h.weapon) && c.enc?.spec.disarmTake !== false) c.give(h, w, undefined, { equip: c.enc?.spec.disarmEquip ?? false }); else c.drop(w, e.chest, dirTo(h.pos, e.pos)); }
      strike(c, h, e, { ...m, dmg: M.disarmDmg }, mv); dropPair(mv);
    },
  });
  mv.held = e; if (pair.speed) pairWith(c, h, e, mv); return mv;
}

export function canFinish(c, h, e) {
  if (!c.can(h, 'finisher') || !targetable(e) || e.f.puppet || e.f.hero || (e.hpFloor > 0 && !c.enc?.spec.arena) || e.invulnerable || e.f.arch?.relentless || e.f.def?.noFinish) return false;
  if (e.f.state === 'held' || e.f.state === 'air' || dist2(h.pos, e.pos) > M.finisherRangeM) return false;
  const frac = e.hp / e.maxHp, A = e.f.arch || {};
  if (A.boss || e.f.def?.boss) return frac < M.bossFinishFrac;
  if (A.role === 'agent' || A.role === 'duelist' || A.noLaunch) return frac < M.toughFinishFrac || (e.f.state === 'broken' && frac < M.toughFinishFrac * 1.6);
  return frac <= M.finisherHpFrac || e.f.state === 'broken' || ((h.f.combo || 0) >= M.finisherCombo && (h.f.combo || 0) - (h.f.lastFin || 0) >= M.finisherCombo);
}

export function startFinisher(c, h, e, id) {
  const g = c.g, f = h.f, standing = e.f.state !== 'down' && e.f.state !== 'getup'; c.interrupt(h); hold(c, e, h, 3);
  f.finN = ((f.finN ?? -1) + 1) % 3; f.lastFin = f.combo || 0;
  id = id || (styleOf(c, h).special && f.finN === 0 ? 'crane_kick' : ['finisher_a', 'finisher_b', 'finisher_c'][f.finN]);
  const def = { ...moveDef(id), finisher: true, paired: true };
  f.inv = 3; f.ghost = false; e.yaw = yawTo(e.pos, h.pos);
  const last = c.foes(h).length === 1;
  g.event('finisher', { actor: h, target: e, move: id });
  const mv = startMove(c, h, id, {
    def, target: e, maxTravel: 0.25, force: true, ...(standing ? pairTiming(g, id, h, e) : {}),
    onHit: (mv, i, lastHit, m) => {
      if (!live(e)) return; const dir = dirTo(h.pos, e.pos);
      if (!lastHit) { impact(c, h, e, { ...m, tier: 'medium' }, dir, false); if (!mv.pair) play(e, i % 2 ? 'hit_gut' : 'hit_head_l', { fade: 0.04 }); c.addCombo(h, m); return; }
      mv.held = null; releaseHeld(c, e);
      const big = { ...m, tier: 'heavy', react: i % 2 || id === 'finisher_b' ? 'spin' : 'down', knock: 9 };
      c.damage(e, e.hp * 4 + 100, h, { kind: 'finisher', move: id, dir, quiet: true, execute: true });
      if (e.alive && c.enc?.spec.arena) c.kill(e, h, { kind: 'finisher' });
      c.addCombo(h, big); impact(c, h, e, big, dir, true);
      if (!e.alive) deathReact(c, e, h, big, dir); else react(c, e, h, { ...big, breaks: true }, dir);
      dropPair(mv);
      c.addFocus(TUNE.focus.perFinisher, h);
      if (h === g.player) { c.count('finisher'); g.score(150, 'finisher'); c.callout('Finisher', 'perfect'); c.slow(0.3, 0.5); if (c.diff.regenPerSec > 0 || g.difficulty === 0) c.heal(h.maxHp * 0.08); }
    },
    onEnd: () => { f.inv = Math.min(f.inv, 0.3); f.finishing = false; },
  });
  mv.held = e; mv.cancel = mv.end = mv.hits[mv.hits.length - 1] + 0.35; f.finishing = true;
  if (mv.o.speed) pairWith(c, h, e, mv);
  if (h === g.player) c.cine(h, e, { dur: Math.min(TUNE.cam.cineSec + 0.4, mv.end + 0.3), force: last || id === 'crane_kick' });
  return mv;
}

// An opponent charging a mid-air clash can be met head on.
export function clashFrom(c, h) {
  for (const e of c.foes(h)) {
    const ef = e.f; if (!ef || ef.puppet) continue;
    const coming = (ef.state === 'windup' && ef.pending?.m.clash && ef.pending.t === h) || (ef.state === 'attack' && ef.mv?.m.clash && ef.mv.hi === 0 && ef.mv.target === h);
    if (coming && dist2(e.pos, h.pos) < M.clashRangeM) return e;
  }
  return null;
}
export function meetClash(c, h, e) {
  const g = c.g, f = h.f, ef = e.f, d = dist2(h.pos, e.pos), dir = dirTo(h.pos, e.pos), y0 = h.pos[1];
  const mid = [(h.pos[0] + e.pos[0]) / 2, y0, (h.pos[2] + e.pos[2]) / 2], T = clamp(d / 14, 0.25, 0.45), lift = M.clashLiftM;
  c.interrupt(e); hold(c, e, h, T + 1); ef.ghost = true;
  const h0 = [...h.pos], e0 = [...e.pos], gap = M.clashGapM / 2, h1 = [mid[0] - dir[0] * gap, y0 + lift, mid[2] - dir[2] * gap], e1 = [mid[0] + dir[0] * gap, y0 + lift, mid[2] + dir[2] * gap];
  e.yaw = yawTo(e.pos, h.pos); e.grounded = false;
  const info = clipInfo(g, 'flying_kick');
  play(e, 'flying_kick', { speed: clamp(info.hits[0] / T, 0.6, 2.2), from: Math.max(0, info.hits[0] - T * 2.2) });
  f.inv = Math.max(f.inv, T + 0.8); f.ghost = true;
  g.event('clash', { actor: e, target: h, met: true });
  let met = false;
  const mv = startMove(c, h, 'flying_kick', {
    target: e, contact: T, speed: clamp(info.hits[0] / T, 0.6, 2.2), fixed: true, force: true, end: T + 0.35,
    path: (mv, dt) => {
      if (!met) {
        const u = clamp(mv.t / mv.hits[0], 0, 1); a3(h.pos, h0, h1, u); a3(e.pos, e0, e1, u);
        h.grounded = false; h.vel[1] = 0; e.vel[1] = 0; mv.lifted = true;
      } else { h.vel[1] -= 14 * dt; h.pos[1] = Math.max(y0, h.pos[1] + h.vel[1] * dt); safeMove(g, h, -dir[0] * 4 * dt, -dir[2] * 4 * dt); if (h.pos[1] <= y0) { h.grounded = true; mv.lifted = false; } }
    },
    onHit: (mv, i, last, m) => {
      if (met) return; met = true; mv.held = null; f.ghost = false;
      const at = [mid[0], y0 + lift + 1.1, mid[2]];
      g.fx('sound_rings', { pos: at, dir, scale: 1.6 }); g.fx('shockwave', { pos: at, dir, scale: 1, kind: 'air' }); g.fx('hit_heavy', { pos: at, dir, scale: 1.6 });
      c.sfx('boom_low', h, { vol: 0.8 }); c.shake(h, 0.5); c.hitStop(F.stopHeavyMs / 1000, h, e);
      if (h === g.player) { c.callout('Clash', 'perfect'); c.count('clash'); g.score(100, 'clash'); g.stats.perfect++; c.addFocus(D.perfectFocus, h); c.slow(0.3, 0.6); }
      h.vel[1] = 2;
      if (!live(e)) return;
      releaseHeld(c, e); ef.armor = 0;
      strike(c, h, e, { ...m, dmg: M.clashDmg, tier: 'heavy', react: 'down', knock: 8, breaks: true, counter: true }, mv);
      if (live(e)) { ef.guard -= 40; ef.guardT = 0; ef.open = 1.5; if (ef.guardMax && ef.guard <= 0) { ef.guard = 1; } e.vel[1] = 3; e.grounded = false; }
    },
    onEnd: () => { if (!met && live(e)) { e.grounded = false; ef.ghost = false; } },
  });
  mv.held = e; mv.cancel = mv.end;
  if (h === g.player) c.cine(h, e, { dur: 1.2, wide: true });
  return mv;
}

// Wall kick: run up a nearby wall and launch off it at the target.
export function findWallKick(c, h, e) {
  if (!e || !c.can(h, 'wallrun')) return null;
  const w = wallAround(c.g, h.pos, M.wallKickM, 8, 1.2, x => !isClip(x.col) && x.col && x.col.y1 - h.pos[1] > 2.4);
  if (!w) return null;
  const d = dist2(w.pos, e.pos); return d < M.wallKickRangeM && d > 1.2 ? w : null;
}
export function startWallKick(c, h, e, w) {
  const g = c.g, f = h.f; c.interrupt(h);
  const p0 = [...h.pos], pw = [w.pos[0] + w.normal[0] * 0.4, h.pos[1] + 1.5, w.pos[2] + w.normal[2] * 0.4];
  const T1 = 0.22, T2 = 0.55; f.inv = Math.max(f.inv, 0.8); f.ghost = true;
  g.event('wallKick', { actor: h, target: e });
  let kicked = false;
  const mv = startMove(c, h, 'wall_kick', {
    target: e, contact: T2, speed: clamp(clipInfo(g, 'wall_kick').hits[0] / T2, 0.6, 2), fixed: true, force: true,
    path: (mv, dt) => {
      const t = mv.t;
      if (t < T1) { const u = t / T1; a3(h.pos, p0, pw, u); h.yaw = Math.atan2(-w.normal[0], -w.normal[2]); h.grounded = false; mv.lifted = true; }
      else if (t <= T2 + dt) {
        if (!kicked) { kicked = true; g.fx('dust', { pos: w.pos, normal: w.normal }); c.sfx('jump', h); }
        const tg = live(e) ? e.pos : pw, d = dirTo(pw, tg), end = [tg[0] - d[0] * 1.0, tg[1] + 0.3, tg[2] - d[2] * 1.0];
        const u = clamp((t - T1) / (T2 - T1), 0, 1); a3(h.pos, pw, end, u); h.pos[1] += Math.sin(u * Math.PI) * 0.4; h.yaw = Math.atan2(d[0], d[2]);
      } else if (mv.lifted) { mv.lifted = false; f.ghost = false; h.vel[1] = 0; }
    },
  });
  // keep our contact time regardless of clip fitting
  return mv;
}
function a3(o, a, b, u) { o[0] = lerp(a[0], b[0], u); o[1] = lerp(a[1], b[1], u); o[2] = lerp(a[2], b[2], u); }

// ---------------------------------------------------------------- being grabbed: mash to break free
export function startGrab(c, src, h) {
  const f = h.f; c.interrupt(h); c.interrupt(src);
  setState(h, 'grabbed', D.grabbedMaxSec); f.grabBy = src; f.mash = 0; f.blocking = false;
  setState(src, 'grabbing', D.grabbedMaxSec + 0.2); src.f.grabbing = h;
  src.base = 'choke'; f.prevBase = h.base; h.base = 'choked'; stopOwn(h); h.stopAnim(); src.stopAnim();
  c.g.event('grabbed', { actor: h, src }); c.sfx('punch_heavy', h); c.shake(h, 0.3);
}
export function updateGrabbed(c, h, dt, pressed) {
  const f = h.f, src = f.grabBy;
  if (!live(src) || src.f.state !== 'grabbing') return endGrab(c, h, false);
  const d = dirTo(src.pos, h.pos), want = [src.pos[0] + d[0] * 0.75, h.pos[1], src.pos[2] + d[2] * 0.75];
  safeMove(c.g, h, (want[0] - h.pos[0]) * Math.min(1, dt * 12), (want[2] - h.pos[2]) * Math.min(1, dt * 12));
  h.yaw = yawTo(h.pos, src.pos); src.yaw = yawTo(src.pos, h.pos);
  if (pressed) { f.mash++; c.shake(h, 0.08); c.sfx('cloth', h); }
  f.grabTick = (f.grabTick || 0) + dt;
  if (f.grabTick > 0.5) { f.grabTick = 0; if (h.hp > 8) c.damage(h, (src.f.dmg || 8) * 0.35, src, { kind: 'grab', quiet: true }); if (!h.alive || f.state !== 'grabbed') return; }
  const need = Math.max(2, Math.round(D.breakFreePresses / c.diff.windowMul));
  f.mashNeed = need;
  if (f.mash >= need) endGrab(c, h, true); else if (f.st >= f.dur) endGrab(c, h, false, true);
}
export function endGrab(c, h, escaped, punished) {
  const f = h.f, src = f.grabBy; f.grabBy = null; h.base = f.prevBase || 'fight_idle'; setState(h, 'idle');
  if (!src?.f) return;
  src.f.grabbing = null; if (src.f.state === 'grabbing') { setState(src, 'idle'); src.base = src.f.stance || 'fight_idle'; src.f.t = 1.2; }
  if (!live(src) || !h.alive) return;
  const dir = dirTo(src.pos, h.pos);
  c.g.event('breakFree', { actor: h, src, escaped });
  if (escaped) {
    play(h, 'shove', { speed: 1.4 }); f.inv = 0.6;
    if (h === c.g.player) { c.count('breakFree'); c.callout('Broke free', 'good'); }
    c.damage(src, 10, h, { kind: 'melee', move: 'shove', quiet: true });
    if (live(src)) { setState(src, 'hurt', 1.1); src.f.open = 1.4; src.f.throwable = c.g.time + 1.4; play(src, 'stagger'); src.f.kv = [-dir[0] * 6, 0, -dir[2] * 6]; shapeKnock(c, src); }
    c.sfx('punch_heavy', src);
  } else if (punished && !h.invulnerable) {
    play(src, 'charge_punch', { from: 0.4 });
    const m = { ...MOVES.charge_punch };
    c.damage(h, (src.f.dmg || 8) * 1.5, src, { kind: 'melee', move: 'charge_punch', dir, quiet: true });
    impact(c, src, h, m, dir, !h.alive); if (h.alive) hurtHero(c, h, src, m, dir);
  }
}
