// Hero controller: locomotion, traversal, and the mapping from buttons to combat verbs.
import { WEAPONS } from '../core/vocab.js';
import { clamp, damp, dampAngle, dist2, yawTo, wrap, approach, turnTo, lerp, smooth } from '../core/util.js';
import { TUNE, MOVES, STYLES } from './tuning.js';
import { live, isGun, gunOf, dirTo, flat, setState, play, stopOwn, ownAct, safeMove, slideMove, knockback, wallAhead, wallAround, safeGround, isClip, surfaceOf, clearSpot, authored } from './body.js';
import * as ML from './melee.js';
import { bestWay } from './ring.js';
import { onTouch, asked } from './touch.js';
import { coverAllowed, findCover, takeCover, leaveCover, toggleCover, coverTrigger, updateCover } from './cover.js';
import { updateTrigger, startReload, aimClip, idleClip, nearestPickup, assistTarget } from './guns.js';

const V = TUNE.move, M = TUNE.melee, D = TUNE.defend, G = TUNE.gun, TT = TUNE.touch;
const grav = () => 2 * V.jumpHeightM / (V.jumpApexSec ** 2);

export function initHero(f) {
  Object.assign(f, { hero: true, coyote: 0, jbuf: 0, queue: null, chain: 0, chainT: 9, alt: 0, combo: 0, comboT: 0, counterT: 9, riposte: 0, mercy: 0, slots: f.slots || [], variety: [], dodges: 0, dodgeT: 9, airT: 0, pguard: D.playerGuardMax, pguardT: 9, lock: null, blocking: false, aiming: false, aimHold: 0, reload: 0, bloom: 0, idleT: 0, repeat: 0 });
  return f;
}

function readMove(c, a, inp) {
  const yaw = a === c.g.player ? c.g.cam.yaw : (a.f.viewYaw ?? a.yaw);
  let mx = inp.mx || 0, my = inp.my || 0; const l = Math.hypot(mx, my);
  if (l < (inp.device === 'keys' ? V.stickDeadzone : 0.02)) return { dir: null, mag: 0 };
  if (l > 1) { mx /= l; my /= l; }
  const x = Math.sin(yaw) * my - Math.cos(yaw) * mx, z = Math.cos(yaw) * my + Math.sin(yaw) * mx;
  return { dir: flat(x, z), mag: Math.min(1, l) };
}
// Reads a press without consuming it, unless a scripted prompt or QTE is waiting for that button.
let claimed = null, claimed2 = null;
const has = (inp, k) => !!inp.hit[k] && k !== claimed && k !== claimed2;
const take = has;

export function controlHero(c, a, dt) {
  const g = c.g, f = a.f, inp = f.input || g.input, main = a === g.player;
  if (!a.alive) { c.updateDead(a, dt); return true; }
  claimed = main ? g.ui.prompt?.action || null : null; claimed2 = main ? g.ui.qte?.action || null : null;
  if (a.goal || a.mode === 'fixed') { if (f.state !== 'idle') c.interrupt(a); f.queue = null; f.jbuf = 0; return false; }
  const free = main ? g.free : (g.state === 'play' && !g.cine && !f.frozenInput);
  if (!free) {
    if (f.state === 'cine' || f.state === 'absorb') return true;
    if (f.state !== 'idle') c.interrupt(a);
    f.queue = null; f.jbuf = 0; f.blocking = false; f.aiming = false; if (!TUNE.opts.toggleSprint) f.sprintT = false;
    a.speed = approach(a.speed, 0, 30 * dt); a.vel[0] = a.vel[2] = 0;
    if (a.mode === 'ground') a.settle(dt);
    return !(a.faceTarget !== null);
  }
  if (f.stop > 0) { bufferInput(c, a, inp); return true; }

  const { dir, mag } = readMove(c, a, inp);
  f.dirIn = dir; f.magIn = mag;
  f.st += dt;
  for (const k of ['inv', 'riposte', 'mercy', 'whiff', 'wallCool', 'slideCool', 'dodgeCool', 'aimHold', 'btCool', 'specCool', 'coverCool']) if (f[k] > 0) f[k] -= dt;
  f.counterT += dt; f.chainT += dt; f.dodgeT += dt; f.pguardT += dt; f.comboT += dt; f.hurtT += dt;
  if (f.pguardT > 1.2) f.pguard = Math.min(D.playerGuardMax, f.pguard + 30 * dt);
  if (f.comboT > M.comboDropSec && f.combo) c.dropCombo(a);
  if (f.queue && (f.queue.t -= g.rdt || dt) <= 0) f.queue = null;
  if (f.lock && (!live(f.lock) || !f.lock.visible || dist2(a.pos, f.lock.pos) > TUNE.cam.lockBreakM)) setLock(c, a, live(f.lock) || !f.autoLock ? null : c.nearest(a, 12));

  const fighting = c.engaged(a);
  const armed = isGun(a.weapon) && c.can(a, 'guns');
  if (!armed) { f.aiming = false; if (!TUNE.opts.toggleAim) f.aimToggle = false; f.reload = 0; f.coverFire = false; if (f.shelter?.peek) coverTrigger(c, a, false, 9); }

  // ---- verbs
  if (f.state === 'grabbed') {
    let mash = take(inp, 'attack') | take(inp, 'heavy') | take(inp, 'counter') | take(inp, 'dodge') | take(inp, 'jump') | take(inp, 'interact');
    // the shell's assist lets players hold instead of tapping
    if (!mash && g.opts.autoMash && (inp.down.attack || inp.down.counter || inp.down.dodge) && (f.holdMash = (f.holdMash || 0) + dt) > D.holdMashSec) { f.holdMash = 0; mash = 1; }
    ML.updateGrabbed(c, a, dt, mash); return true;
  }
  handleVerbs(c, a, inp, dt, dir, mag, armed, fighting);
  if (c.enc?.spec.pvp && a.f) ML.watchPvp(c, a);
  if (!a.alive || !a.f) return true;

  // ---- state motion
  knockback(g, a, dt);
  let loco = false;
  switch (f.state) {
    case 'idle': loco = true; break;
    case 'attack': {
      const mv = f.mv; ML.updateMove(c, a, dt);
      if (f.mv && f.mv === mv) {
        if (!mv.lifted && !mv.o.path) gravity(c, a, dt);
        else if (mv.o.path && !mv.lifted) gravity(c, a, dt);
        if (mv.t >= mv.cancel) {
          if (f.queue) runQueue(c, a, dir);
          else if (dir && mv.t > mv.cancel + 0.12 && !f.finishing) { ML.endMove(c, a); stopOwn(a); }
        }
      } else if (!f.mv) { f.countering = false; if (f.state === 'attack') setState(a, 'idle'); if (f.queue) runQueue(c, a, dir); }
      a.vel[0] = a.vel[2] = 0; break;
    }
    case 'dodge': updateDodge(c, a, dt, dir); break;
    case 'dive': updateDive(c, a, dt, inp); break;
    case 'hurt': a.speed = 0; gravity(c, a, dt); if (f.st >= f.dur) { setState(a, 'idle'); if (f.queue) runQueue(c, a, dir); } break;
    case 'down': a.speed = 0; gravity(c, a, dt);
      if (f.st > 0.6 && !f.getup) { f.getup = true; play(a, 'kip_up', { dur: 0.55 }); }
      if (f.st >= f.dur) setState(a, 'idle'); break;
    case 'land': a.speed = approach(a.speed, 0, 40 * dt); a.vel[0] = a.vel[2] = 0; if (f.st >= f.dur || (f.st > f.dur * 0.6 && (dir || f.queue))) { setState(a, 'idle'); if (f.queue) runQueue(c, a, dir); } break;
    case 'vault': updateVault(c, a, dt); break;
    case 'slide': updateSlide(c, a, dt, dir); break;
    case 'wallrun': updateWallrun(c, a, dt, inp, dir); break;
    case 'matrix': c.updateMatrix(a, dt); break;
    case 'absorb': if (!f.ab?.driven) c.updateAbsorb(a, dt); break;
    case 'stopping': c.updateStopping(a, dt, inp, dir); break;
    case 'recover': a.speed = 0; gravity(c, a, dt); if (f.st >= f.dur) { setState(a, 'idle'); if (f.queue) runQueue(c, a, dir); } break;
    default: setState(a, 'idle'); loco = true;
  }
  if (f.shelter && f.state !== 'idle') leaveCover(c, a, 'broken');
  if (loco && f.state === 'idle') {
    if (f.queue) runQueue(c, a, dir);
    if (f.state === 'idle' && f.shelter && f.jbuf > 0) {
      // jump in cover vaults over it, or hops away
      const C = f.shelter, into = [-C.n[0], 0, -C.n[2]], ob = C.low && c.can(a, 'vault') ? findVault(c, a, into, true) : null;
      leaveCover(c, a, 'jump');
      if (ob) { f.jbuf = 0; startVault(c, a, ob); }
    }
    if (f.state === 'idle' && !(f.shelter && updateCover(c, a, inp, dt, dir, mag, armed))) (a.mode === 'fly' ? fly : walk)(c, a, inp, dt, dir, mag, armed, fighting);
  }
  if (a.pos[1] < g.world.killY && !f.fell) { f.fell = true; g.event('fell', { actor: a }); if (main && c.enc?.spec.fallKills !== false && !f.noFallKill) g.fail('You fell.'); }
  else if (a.pos[1] >= g.world.killY) f.fell = false;

  // stance and gaze
  if (f.state === 'idle' || f.state === 'attack') stance(c, a, dt, armed, fighting);
  if (main) { c.coyote = f.coyote; c.buffer = f.jbuf; c.cool = f.cool; }
  return true;
}

function stance(c, a, dt, armed, fighting) {
  const f = a.f;
  let want = null;
  if (a.mode === 'fly') want = c.can(a, 'fly') ? (a.speed > 6 ? 'fly' : 'fly_hover') : null;
  else if (f.shelter && !f.shelter.peek) want = f.shelter.low ? (armed ? 'cover_idle' : 'crouch_idle') : armed ? idleClip(a.weapon, a) : ML.styleOf(c, a).stance;
  else if (f.shelter && armed) want = aimClip(a.weapon, a);
  else if (armed) want = f.aiming || f.aimHold > 0 ? aimClip(a.weapon, a) : fighting ? idleClip(a.weapon, a) : null;
  else if (f.blocking) want = c.can(a, 'onehand') ? 'guard_one' : 'guard';
  else if (fighting && c.can(a, 'melee')) want = ML.styleOf(c, a).stance;
  if (want) { if (a.base !== want) { if (f.ownBase !== a.base) f.scriptBase = a.base; a.base = f.ownBase = want; } }
  else if (f.ownBase) { if (a.base === f.ownBase) a.base = f.scriptBase || 'idle'; f.ownBase = null; }
  const look = fighting ? (f.lock || (live(f.target) && dist2(a.pos, f.target.pos) < 8 ? f.target : null)) : null;
  if (look !== f.ownLook) { if (look || a.lookAt === f.ownLook) a.lookAt = look; f.ownLook = look; }
  if (armed && (f.aiming || f.aimHold > 0) && !(f.shelter && !f.shelter.peek)) { if (f.aiming || !a.aim) { const v = c.viewRay(a).d; a.aim = { yaw: Math.atan2(v[0], v[2]), pitch: Math.asin(clamp(v[1], -1, 1)), w: 1 }; } }
  else if (a.aim && f.state !== 'dive') a.aim = null;
}

// ---------------------------------------------------------------- input → verbs
function bufferInput(c, a, inp) {
  for (const k of ['dodge', 'counter', 'special', 'heavy', 'attack']) if (has(inp, k)) {
    if (k === 'attack' && isGun(a.weapon) && c.can(a, 'guns')) { a.f.trigBuf = G.semiBufferMs / 1000; continue; }
    a.f.queue = { k, t: M.bufferMs / 1000 }; break;
  }
}
function queue(a, k) { a.f.queue = { k, t: M.bufferMs / 1000 }; }
function runQueue(c, a, dir) { const q = a.f.queue; a.f.queue = null; if (q) verb(c, a, q.k, dir); }

const canAct = f => f.state === 'idle' || f.state === 'slide' || (f.state === 'attack' && f.mv && f.mv.t >= f.mv.cancel && !f.finishing) || (f.state === 'dodge' && f.st > f.dur * 0.55) || (f.state === 'land' && f.st > 0.15);
const canDefend = f => !f.finishing && (['idle', 'attack', 'slide', 'land', 'recover', 'wallrun'].includes(f.state) || (f.state === 'hurt' && f.st > 0.12) || (f.state === 'dodge' && f.st > 0.15));

function handleVerbs(c, a, inp, dt, dir, mag, armed, fighting) {
  const g = c.g, f = a.f, main = a === g.player, can = k => c.can(a, k);
  if (take(inp, 'lock')) toggleLock(c, a, dir);
  if (main && has(inp, 'focus') && can('focus')) { take(inp, 'focus'); c.setFocus(!c.focusing); }

  // aim / guard
  let aimHeld = !!inp.down.aim;
  const touch = onTouch(c, a);
  if (TUNE.opts.toggleAim || (touch && armed)) { if (take(inp, 'aim')) f.aimToggle = !f.aimToggle; aimHeld = !!f.aimToggle; }
  f.aiming = armed && aimHeld && ['idle', 'dive', 'slide'].includes(f.state);
  const guardHeld = can('block') && ((!armed && aimHeld) || (inp.down.counter && (inp.held.counter || 0) * 1000 > D.blockHoldMs) || (inp.down.counter && f.guardLatch));
  if (!inp.down.counter) f.guardLatch = false;
  f.blocking = !!guardHeld && f.state === 'idle' && a.grounded;

  if (take(inp, 'counter')) {
    if (can('counter') && canDefend(f)) {
      if (!ML.tryCounter(c, a)) {
        if (c.can(a, 'stopbullets') && c.incoming(a)) c.startStop(a);
        else if (fighting || c.foes(a).length) { f.guardLatch = true; if (f.state === 'idle' && !inp.down.counter) { play(a, 'parry_r', { speed: 1.3 }); f.whiff = D.counterWhiffSec; } else if (f.state === 'attack' && f.mv && !f.mv.m.counter) { /* hold guard after the swing */ f.counterT = 0; } }
      }
    } else if (can('counter')) queue(a, 'counter');
  }
  if (take(inp, 'dodge')) {
    if (can('dodge') || can('slide')) { if (canDefend(f) && !(f.dodgeCool > 0)) verb(c, a, 'dodge', dir); else if (f.state !== 'dive') queue(a, 'dodge'); }
  }
  // on a gamepad the right trigger fires while armed, so an otherwise idle special press toggles bullet time
  let sp = has(inp, 'special');
  if (sp && padFocus(c, a) && (c.focusing || !PAD_SPECIAL.includes(specialFor(c, a, dir)?.kind))) { take(inp, 'special'); c.setFocus(!c.focusing); sp = false; }
  if (sp && (can('melee') || can('stopbullets'))) { take(inp, 'special'); if (canAct(f) || ((canDefend(f) || f.state === 'stopping') && can('stopbullets'))) verb(c, a, 'special', dir); else queue(a, 'special'); }

  if (armed) {
    if (take(inp, 'reload') && !startReload(c, a) && f.ammo < WEAPONS[a.weapon].mag && f.reserve <= 0) c.sfx('dry_fire', a);
    if (f.autoReload > 0 && (f.autoReload -= dt) <= 0) startReload(c, a);
    const pressed = take(inp, 'attack');
    if (f.shelter && !coverTrigger(c, a, f.aiming || pressed || !!inp.down.attack || f.trigBuf > 0 || f.coverFire, dt)) {
      if (pressed) f.coverFire = true; f.cool = Math.max(0, f.cool - dt);
    } else if (['idle', 'dive', 'slide', 'wallrun'].includes(f.state)) {
      const held = f.coverFire; f.coverFire = false;
      updateTrigger(c, a, dt, pressed || !!held, !!inp.down.attack);
    } else f.cool -= dt;
  } else {
    f.cool -= dt;
    if (can('melee')) {
      if (take(inp, 'attack')) { if (canAct(f)) verb(c, a, 'attack', dir); else queue(a, 'attack'); }
      else if (inp.down.attack && (TUNE.opts.holdToCombo || inp.device === 'touch') && (inp.held.attack || 0) > M.chainHoldSec && canAct(f)) verb(c, a, 'attack', dir);
    }
  }
  if (can('melee') || (armed && can('guns'))) {
    if (take(inp, 'heavy')) {
      // armed on touch, heavy is the one close-quarters button: it counters, finishes or strikes
      if (touch && armed && can('counter') && canDefend(f) && (ML.threats(c, a).some(e => !e.f.tele.unblockable) || (c.enc?.spec.pvp && ML.puppetThreat(c, a))) && ML.tryCounter(c, a)) { /* countered */ }
      else if (canAct(f)) verb(c, a, 'heavy', dir); else queue(a, 'heavy');
    }
  }
  if (has(inp, 'swap') && main && inp.device === 'touch' && can('guns') && (f.state === 'idle' || canAct(f)) && nearestPickup(c, a)) c.take(a, nearestPickup(c, a));   // touch has no spare button
  else if (has(inp, 'swap') && (f.slots.length || isGun(a.weapon))) { take(inp, 'swap'); if (canAct(f)) c.swap(a); }
  const freeUse = has(inp, 'interact') && !(main && (g.ui.prompt || g.tasks.some(t => t.kind === 'interact')));
  if (freeUse && f.state !== 'idle' && fighting && can('melee') && (f.state === 'attack' || f.state === 'dodge') && !f.finishing) {
    // a throw or disarm pressed mid-string waits for the cancel window like any strike
    if (canAct(f)) verb(c, a, 'interact', dir); else queue(a, 'interact');
  } else if (freeUse && f.state === 'idle') {
    const p = can('guns') ? nearestPickup(c, a) : null;
    if (p) { take(inp, 'interact'); c.take(a, p); }
    else {
      const e = fighting && can('melee') ? ML.pickTarget(c, a, dir, M.disarmRangeM) : null;
      if (!(e && contextual(c, a, e, dir)) && (armed || f.shelter)) toggleCover(c, a, dir);
    }
  }
  if (has(inp, 'jump')) {
    if (f.walkOnly) { /* ignored, as before */ }
    else { take(inp, 'jump'); f.jbuf = V.jumpBufferMs / 1000; f.jumpHeldAtPress = true; if (f.state === 'attack' && canAct(f) && a.grounded) { ML.endMove(c, a); stopOwn(a); } if (f.state === 'slide' && f.st > 0.15) endSlide(c, a, true); }
  } else f.jbuf -= dt;
  if (take(inp, 'crouch')) {
    if (f.state === 'idle' && a.grounded) {
      const slide = can('slide') && a.speed >= V.slideMinMps && !(f.slideCool > 0);
      // crouching takes cover when some is near; at a sprint only cover straight ahead beats a slide
      if (f.shelter) leaveCover(c, a);
      else if (!a.crouch && toggleCover(c, a, dir, slide ? { strict: true, reach: 2.2 } : {})) { /* taken */ }
      else if (slide) startSlide(c, a);
      else if (a.mode === 'ground') a.crouch = !a.crouch;
    }
  }
}

// Whether the special button doubles as bullet time. Only these moves outrank it.
export const PAD_SPECIAL = ['finisher', 'absorb', 'stop'];
export const padFocus = (c, a) => a === c.g.player && (a.f?.input || c.g.input).device === 'pad' && isGun(a.weapon) && c.can(a, 'guns') && c.can(a, 'focus');

function contextual(c, a, e, dir) {
  if (isGun(e.weapon) && !e.f.holstered && !e.f.puppet && !e.f.arch?.bulletDodge && !e.f.arch?.noLaunch && hurdle(c, a, e, 'interact')) return true;
  if (isGun(e.weapon) && !e.f.holstered && !e.f.puppet && !e.f.hero && !e.f.arch?.bulletDodge && !e.f.arch?.relentless && !e.f.arch?.noLaunch && e.f.arch?.role !== 'boss') { ML.startDisarm(c, a, e); return true; }
  if (dist2(a.pos, e.pos) <= M.throwRangeM + 0.6 && ML.canThrow(e)) { ML.startThrow(c, a, e, dir); return true; }
  return false;
}

export function setLock(c, a, e) { if (a.f.lock === e) return; a.f.lock = e || null; if (a === c.g.player) { c.g.cam.frameOn = a.f.lock; c.g.event('lock', { target: a.f.lock }); } }
function toggleLock(c, a, dir) {
  const f = a.f; if (f.lock) { f.noAutoLock = true; setLock(c, a, null); return; }
  const yaw = a === c.g.player ? c.g.cam.yaw : a.yaw;
  const e = ML.pickTarget(c, a, null, TUNE.cam.lockRangeM, { yaw: dir ? Math.atan2(dir[0], dir[2]) : yaw, dy: 8 });
  if (e) { f.noAutoLock = false; setLock(c, a, e); c.sfx('ui_move', a, { vol: 0.5 }); } else c.sfx('ui_error', a, { vol: 0.3 });
}

export function verb(c, a, k, dir) {
  const f = a.f;
  switch (k) {
    case 'attack': return attack(c, a, dir, false);
    case 'heavy': return attack(c, a, dir, true);
    case 'dodge': return dodge(c, a, dir);
    case 'counter': return ML.tryCounter(c, a);
    case 'special': return special(c, a, dir);
    case 'interact': { const e = ML.pickTarget(c, a, dir, M.disarmRangeM); if (e) contextual(c, a, e, dir); return; }
  }
}

// ---------------------------------------------------------------- attacking
function attack(c, a, dir, heavy) {
  const g = c.g, f = a.f, S = ML.styleOf(c, a), armed = isGun(a.weapon) && c.can(a, 'guns');
  const touch = onTouch(c, a);
  if (touch && heavy && armed && a.grounded && c.can(a, 'melee')) {
    const s = offered(c, a, dir);
    if (s?.kind === 'finisher') { f.chain = 0; f.full = false; return ML.startFinisher(c, a, s.e); }
    if (s?.kind === 'disarm' && s.e.f.arch?.role !== 'boss' && (asked(c, 'disarm') || ((f.chain === 0 || f.chainT > M.comboResetSec) && dist2(a.pos, s.e.pos) < TT.throwReachM))) { f.chain = 0; f.full = false; return ML.startDisarm(c, a, s.e); }
  }
  const duel = c.isDuel(a), flow = c.can(a, 'sprint') || c.can(a, 'leap') || c.can(a, 'finisher') ? M.flowM : M.flowM * 0.6;
  const range = armed ? 3.5 : duel ? (heavy || f.chain === 0 ? M.gapCloseM * 0.75 : M.duelMagnetM + 1.5) : heavy ? M.gapCloseM : flow;
  if (f.chainT > M.comboResetSec) { f.chain = 0; f.full = false; }
  const depth = f.full ? S.light.length : f.chain;
  const wasSlide = f.state === 'slide', wasDodge = f.state === 'dodge' || f.sinceDodge > g.time - 0.25;
  let e = ML.pickTarget(c, a, dir, range, { lockRange: range + 2 });
  if (touch && heavy && !armed && dir && a.grounded && (!e || !isAway(a, e, dir, TT.throwDot))) {
    // pulling away on a stick reaches a little further for someone to throw
    const back = ML.pickTarget(c, a, [-dir[0], 0, -dir[2]], TT.throwReachM);
    if (back && ML.canThrow(back) && isAway(a, back, dir, TT.throwDot) && (!e || dist2(a.pos, e.pos) > M.flowMinM)) { if (f.state === 'slide') endSlide(c, a, false); if (f.mv) ML.endMove(c, a); f.blocking = false; a.crouch = false; f.chain = 0; f.full = false; return ML.startThrow(c, a, back, dir); }
  }
  if (!e && dir && !duel) e = ML.pickTarget(c, a, null, 2.2);
  if (f.state === 'slide') endSlide(c, a, false);
  if (f.mv) ML.endMove(c, a);
  f.blocking = false; a.crouch = false;
  if (!e && dir) a.yaw = Math.atan2(dir[0], dir[2]);
  const d = e ? dist2(a.pos, e.pos) : 0;
  let id, o = { target: e };
  if (!armed && a.grounded) { const k = ML.clashFrom(c, a); if (k) { f.chain = 0; f.full = false; if (a === g.player) c.count(heavy ? 'heavy' : 'light'); return ML.meetClash(c, a, k); } }
  if (e && hurdle(c, a, e, heavy ? 'heavy' : 'attack')) return;

  // follow a launched foe into the air
  if (e && e.f.state === 'air' && !e.f.spiked) {
    id = heavy || e.f.juggle >= M.juggleMaxHits - 1 ? 'air_spike' : (f.chain % 2 ? 'air_knee' : 'air_kick');
    o = { target: e, hover: true, floorY: g.world.ground(a.pos[0], a.pos[1], a.pos[2])?.y ?? a.pos[1], air: 0, contact: 0.14 };
    if (a.grounded) c.sfx('jump', a);
  } else if (!a.grounded && a.mode === 'ground' && f.airT > 0.12) {
    id = heavy ? 'ground_pound' : 'jump_kick';
    if (heavy) { const y0 = a.pos[1]; o = { target: e, path: (mv, dt) => { if (mv.hi === 0) { const left = Math.max(dt, mv.hits[0] - mv.t); const gy = g.world.ground(a.pos[0], a.pos[1], a.pos[2])?.y ?? y0; a.pos[1] -= (a.pos[1] - gy) * Math.min(1, dt / left); if (live(e)) { const dd = dirTo(a.pos, e.pos), s = Math.max(0, dist2(a.pos, e.pos) - 1) * Math.min(1, dt / left); slideMove(g, a, dd[0] * s, dd[2] * s); } } else gravity(c, a, dt); } }; a.vel[1] = 0; }
    else o = { target: e, air: 0.01 };
  } else if (armed) {
    id = e && isGun(e.weapon) && !e.f.arch?.bulletDodge && f.chain % 3 === 2 ? 'kick_front' : ['pistol_whip', 'kick_front', 'kick_round'][f.chain % 3];
  } else if (wasSlide) id = 'slide_kick';
  else if (e && d > M.flowMinM + (duel ? 0.6 : 0)) {
    const big = d > 4.5 || heavy;
    if (big) { f.closeN = ((f.closeN ?? -1) + 1) % S.close.length; id = heavy && c.can(a, 'leap') ? 'flying_kick' : S.close[f.closeN]; o = { target: e, travelMps: heavy ? M.gapCloseMps : M.flowMps, maxTravel: 0.55 }; if (duel && !heavy) id = S.close.includes('dash_palm') || f.closeN % 2 ? 'dash_palm' : id; }
    else id = nextInString(f, S, heavy);
    if (!heavy && !big) o.maxTravel = 0.3;
  } else if (heavy && e && ((dir && isAway(a, e, dir, touch ? TT.throwDot : -0.5)) || (touch && !c.can(a, 'finisher') && asked(c, 'throw') && d < M.throwRangeM + 0.6)) && ML.canThrow(e)) { f.chain = 0; f.full = false; return ML.startThrow(c, a, e, dir); }
  else if (heavy && e && isGun(e.weapon) && !e.f.holstered && d < M.disarmRangeM && depth === 0 && !e.f.arch?.bulletDodge && !e.f.arch?.noLaunch && !e.f.puppet && !e.f.hero && !e.f.arch?.relentless) { f.chainT = 0; f.chain = 1; return ML.startDisarm(c, a, e); }
  else if (heavy && e && depth === 0 && (f.wkCool || 0) < g.time && !duel) {
    const w = (f.combo >= 3 || d > 2) && g.rand() < 0.5 ? ML.findWallKick(c, a, e) : null;
    if (w) { f.wkCool = g.time + 6; f.chainT = 0; c.count('wallKick', a); return ML.startWallKick(c, a, e, w); }
    id = nextInString(f, S, heavy);
  } else if (!heavy && e && wasDodge && f.riposte > 0) { id = (f.ripN = (f.ripN || 0) + 1) % 2 ? 'elbow' : 'knee'; }
  else id = nextInString(f, S, heavy);

  const m = ML.moveDef(id);
  f.repeat = f.lastId === id && f.chainT < 2.5 ? f.repeat + 1 : 0; f.lastId = id;
  const strung = heavy && !armed && !o.hover && S !== STYLES.one && S.heavy.includes(id) && a.grounded;
  if (strung) {
    if (depth === 0 && !(f.riposte > 0)) { o.power = M.openerMul * (f.repeat >= M.repeatReadAt ? M.repeatMul : 1); o.opener = true; }
    else if (depth > 0) o.power = 1 + Math.min(depth, 4) * M.stringBonusMul;
  }
  // the last light of a string may itself be a heavy blow; a heavy pressed after it still earns the final ender
  const closes = !heavy && f.chain === S.light.length - 1 && (f.alt ? S.alt : S.light)[f.chain] === id;
  if (heavy || (m.heavy && !closes)) { f.chain = 0; f.full = false; f.alt = (f.alt + 1) % 2; } else { f.chain = (f.chain + 1) % S.light.length; f.full = f.chain === 0; }
  if (!heavy && f.chain === 0) f.alt = (f.alt + 1) % 2;
  f.chainT = -(0.4);
  if (f.riposte > 0 && !o.hover) o.power = (o.power || 1) * 1.1;
  const mv = ML.startMove(c, a, id, o);
  if (o.opener) { mv.cancel += M.openerRecoverSec; mv.end = Math.max(mv.end, mv.cancel + 0.05); f.dur = mv.end; }
  if (a === g.player) c.count(heavy ? 'heavy' : 'light');
  return mv;
}
const isAway = (a, e, dir, k = -0.5) => { const t = dirTo(a.pos, e.pos); return t[0] * dir[0] + t[2] * dir[2] < k; };
function nextInString(f, S, heavy) {
  if (heavy) return S.heavy[Math.min(f.full ? S.light.length : f.chain, S.heavy.length - 1)];
  const L = f.alt ? S.alt : S.light; return L[f.chain % L.length];
}

export function specialFor(c, a, dir) {
  const f = a.f, can = k => c.can(a, k);
  if (can('absorb')) { const e = c.absorbTarget(a, dir); if (e) return { kind: 'absorb', e, label: 'Enter' }; }
  if (can('stopbullets') && c.incoming(a, true)) return { kind: 'stop', label: 'Stop bullets' };
  if (!can('melee')) return null;
  let e = ML.pickTarget(c, a, dir, M.finisherRangeM);
  if (e && !ML.canFinish(c, a, e)) e = c.foes(a).filter(x => ML.canFinish(c, a, x)).sort((x, y) => dist2(a.pos, x.pos) - dist2(a.pos, y.pos))[0] || null;
  if (e) return { kind: 'finisher', e, label: 'Finish' };
  if (can('onehand')) return f.specCool > 0 ? null : { kind: 'push', label: 'Repel' };
  const t = ML.pickTarget(c, a, dir, 6);
  if (!t) return null;
  if (isGun(t.weapon) && !t.f.holstered && !t.f.puppet && !t.f.hero && !t.f.arch?.bulletDodge && !t.f.arch?.relentless && !t.f.arch?.noLaunch && dist2(a.pos, t.pos) < M.disarmRangeM) return { kind: 'disarm', e: t, label: 'Disarm' };
  const ready = can('focus') ? c.focusOf(a) >= M.specialCostFrac : (f.combo >= 5 || !(f.specCool > 0));
  if (can('finisher') && ready && !(f.specCool > 0) && !t.f.hero) return { kind: 'super', e: t, label: ML.styleOf(c, a).special ? 'Crane kick' : 'Flurry' };
  if (ML.canThrow(t) && dist2(a.pos, t.pos) < M.throwRangeM + 0.6) return { kind: 'throw', e: t, label: 'Throw' };
  return null;
}

// What the special button does. A fight that asks for throws or disarms gets them first.
export function offered(c, a, dir) {
  const s = specialFor(c, a, dir);
  if (!c.can(a, 'melee') || (s && PAD_SPECIAL.includes(s.kind))) return s;
  if (asked(c, 'throw') || asked(c, 'disarm')) {
    const t = ML.pickTarget(c, a, dir, M.disarmRangeM);
    if (t && asked(c, 'disarm') && isGun(t.weapon) && !t.f.holstered && !t.f.puppet && !t.f.hero && !t.f.arch?.bulletDodge && !t.f.arch?.relentless && !t.f.arch?.noLaunch) return { kind: 'disarm', e: t, label: 'Disarm' };
    if (t && asked(c, 'throw') && ML.canThrow(t) && dist2(a.pos, t.pos) < M.throwRangeM + 0.6) return { kind: 'throw', e: t, label: 'Throw' };
  }
  return s;
}
function special(c, a, dir) {
  const f = a.f, s = offered(c, a, dir), g = c.g;
  if (!s) { if (a === g.player && c.throttle('nope', 0.4)) { c.sfx('ui_error', a, { vol: 0.25 }); g.event('refused', { actor: a, action: 'special' }); } return; }
  if (f.state === 'slide') endSlide(c, a, false);
  if (s.e && s.kind !== 'absorb' && hurdle(c, a, s.e, 'special')) return;
  switch (s.kind) {
    case 'absorb': return c.startAbsorb(a, s.e);
    case 'stop': return c.startStop(a);
    case 'finisher': return ML.startFinisher(c, a, s.e);
    case 'push': f.specCool = TUNE.one.pushCoolSec; return c.repel(a);
    case 'disarm': return ML.startDisarm(c, a, s.e);
    case 'throw': return ML.startThrow(c, a, s.e, dir);
    case 'super': {
      c.interrupt(a); c.addFocus(-M.specialCostFrac, a, true); f.specCool = M.specialCoolSec; f.inv = 1.3;
      const id = ML.styleOf(c, a).special || (c.foes(a).filter(x => dist2(x.pos, a.pos) < M.specialRadiusM).length >= 3 ? 'ground_pound' : 'flurry');
      g.event('special', { actor: a, target: s.e, move: id }); c.count('special', a);
      if (a === g.player) { c.slow(0.5, 0.4); if (id === 'crane_kick') c.cine(a, s.e, { dur: 1.0 }); }
      const mv = ML.startMove(c, a, id, { target: s.e, force: true, power: id === 'crane_kick' ? M.signaturePowerMul : M.specialPowerMul, def: { ...MOVES[id], breaks: id !== 'flurry', ...(id === 'ground_pound' ? { radius: M.specialRadiusM, dmg: M.specialDmg } : {}) } });
      mv.cancel = mv.hits[mv.hits.length - 1] + 0.15; return mv;
    }
  }
}

// ---------------------------------------------------------------- dodging
function dodge(c, a, dir) {
  const g = c.g, f = a.f, armed = isGun(a.weapon) && c.can(a, 'guns');
  if (a.mode === 'fly') return;
  if (!c.can(a, 'dodge')) { if (c.can(a, 'slide') && a.grounded && a.speed > V.slideMinMps) startSlide(c, a); return; }
  if (f.shelter && !dir) { leaveCover(c, a); f.dodgeCool = 0.2; return; }
  const touch = (f.input || g.input).device === 'touch';
  if (touch) { const F = touchCover(c, a, dir); if (F && takeCover(c, a, F)) { f.dodgeCool = 0.25; return; } }
  // signature evasion of incoming fire
  if (a === g.player && c.can(a, 'bullettime') && !dir && c.tryMatrix(a)) return;
  if (a === g.player && c.can(a, 'bullettime') && dir && !armed && c.tryMatrix(a, true)) return;
  // one thumb works both buttons on touch, so a dive may follow a moment after firing stops
  if (armed && a.grounded && (f.aiming || c.focusing || (f.input || g.input).down.attack || f.aimHold > (touch ? G.aimHoldSec - TT.diveGraceSec : 0.6)) && c.can(a, 'guns')) return startDive(c, a, dir);
  // touch has no crouch button: dodging onward at a full sprint slides
  if (touch && dir && f.sprinting && f.state === 'idle' && a.grounded && c.can(a, 'slide') && a.speed >= V.slideMinMps && !(f.slideCool > 0) && dir[0] * a.moveDir[0] + dir[2] * a.moveDir[2] > 0.7 && !ML.threats(c, a, 6).length) { startSlide(c, a); return; }
  if (!a.grounded && f.airDodged) return;
  if (f.state === 'slide') endSlide(c, a, false);
  c.interrupt(a); f.blocking = false; a.crouch = false;

  const threat = ML.threats(c, a, 6)[0];
  const ref = threat || f.lock || (live(f.target) && dist2(a.pos, f.target.pos) < 5 ? f.target : null);
  let d = dir || (ref ? dirTo(ref.pos, a.pos) : [-Math.sin(a.yaw), 0, -Math.cos(a.yaw)]);
  if (ref && c.ring?.on) {
    // with no direction given, step toward open floor; a step straight into a wall is turned aside
    const b = dirTo(ref.pos, a.pos), l = [-b[2], 0, b[0]], r = [b[2], 0, -b[0]];
    if (!dir) d = bestWay(c, a, [d, l, r], D.evadeM, 0.6);
    else if (wallAhead(g, a.pos, dir, 1.0)) d = bestWay(c, a, [d, l, r, b].filter(w => w === d || w[0] * dir[0] + w[2] * dir[2] > -0.3), D.evadeM, 0.3);
  }
  if (f.dodgeT > D.dodgeChainResetSec) f.dodges = 0;
  f.dodges++; f.dodgeT = 0;
  const tiredK = f.dodges > D.dodgeChainMax ? 0.7 : 1;
  const tight = !!ref && dist2(a.pos, ref.pos) < 4.5;
  let clip, dist = D.dodgeM * tiredK, dur = D.dodgeSec;
  // vault over an enemy when dodging straight through them in a crowd
  const through = tight && dir && ref && (() => { const t = dirTo(a.pos, ref.pos); return t[0] * dir[0] + t[2] * dir[2] > 0.8 && dist2(a.pos, ref.pos) < 2.6; })() ? ref : null;
  if (through && !c.isDuel(a) && c.can(a, 'vault')) {
    const far = dist2(a.pos, through.pos) + 1.4, end = [a.pos[0] + d[0] * far, a.pos[1], a.pos[2] + d[2] * far];
    if (safeGround(g, end[0], end[1], end[2]) && g.world.clear(a.chest, [end[0], end[1] + 1.2, end[2]], 'walk')) {
      return startVault(c, a, { to: end, top: a.pos[1] + 1.3, dur: 0.5, clip: 'vault', over: through });
    }
  }
  if (tight || !dir) {
    if (ref) a.yaw = yawTo(a.pos, ref.pos);
    const fw = Math.sin(a.yaw) * d[0] + Math.cos(a.yaw) * d[2], rt = -Math.cos(a.yaw) * d[0] + Math.sin(a.yaw) * d[2];
    clip = Math.abs(rt) > Math.abs(fw) ? (rt > 0 ? 'dodge_r' : 'dodge_l') : fw < 0 ? (c.can(a, 'leap') && f.dodges === 2 && !dir ? 'backflip' : 'dodge_back') : 'duck';
    dist = (clip === 'duck' ? 1.2 : clip === 'backflip' ? 3 : D.evadeM) * tiredK; dur = clip === 'backflip' ? 0.5 : D.evadeSec;
  } else {
    a.yaw = Math.atan2(d[0], d[2]);
    clip = c.can(a, 'leap') && f.dodges % 3 === 0 && !armed ? 'cartwheel' : 'dodge_roll'; dur = clip === 'cartwheel' ? 0.5 : D.dodgeSec + 0.06;
  }
  if (!a.grounded) f.airDodged = true;
  setState(a, 'dodge', dur); f.ddir = d; f.ddist = dist; f.dodged = false; f.moved = 0;
  f.inv = Math.max(f.inv, D.dodgeInvulnSec * (g.difficulty === 0 ? 1.3 : 1));
  f.dodgeCool = D.dodgeCoolSec + dur * 0.5;
  play(a, clip, { dur: dur + 0.12, fade: 0.05 });
  c.sfx(clip === 'dodge_roll' ? 'roll' : 'whoosh', a, { vol: 0.7 }); c.sfx('cloth', a, { vol: 0.5 });
  g.event('dodge', { actor: a, dir: d }); c.emitAttack(a, 'dodge:' + clip, null, d);
  if (a === g.player) c.count('dodge');
  // perfect timing against a telegraphed strike or a round about to land
  const win = D.perfectDodgeMs / 1000 * c.diff.windowMul;
  if (threat && threat.f.tele.left <= win) ML.perfectDodge(c, a, threat);
  else if (c.enc?.spec.pvp && ML.puppetThreat(c, a)) ML.perfectDodge(c, a, ML.puppetThreat(c, a));
  else { const b = c.bulletThreat(a, win + 0.1); if (b) { b.miss = true; ML.perfectDodge(c, a, b.src); } }
}

// Cover that dodge takes on touch: toward it while armed, or in place beside it.
export function touchCover(c, a, dir) {
  const f = a.f, g = c.g, armed = isGun(a.weapon) && c.can(a, 'guns');
  if (f.shelter || !a.grounded || f.coverCool > 0 || f.aiming || !c.can(a, 'dodge') || !coverAllowed(c, a) || ML.threats(c, a, 6).length) return null;
  if (a === g.player && !dir && c.can(a, 'bullettime') && !(f.btCool > 0) && !c.noSlow) { const s = c.aimer(a); if (s && (s.f.arch?.role === 'agent' || s.weapon === 'deagle')) return null; }
  // bare hands keep their dodges for fighting, unless cover is the point or nobody is close
  if (!armed && c.enc?.spec.cover !== true && (dir || c.nearest(a, 5) || !c.foes(a).some(e => isGun(e.weapon)))) return null;
  return findCover(c, a, dir ? { dir, strict: true, shield: true } : { shield: true, reach: TT.coverReachM });
}

function updateDodge(c, a, dt, dir) {
  const f = a.f, u = clamp(f.st / f.dur, 0, 1), want = f.ddist * (1 - (1 - u) ** 2), s = want - f.moved; f.moved = want;
  safeMove(c.g, a, f.ddir[0] * s, f.ddir[2] * s);
  a.moveDir = f.ddir; a.speed = s / Math.max(dt, 1e-4);
  if (!a.grounded) gravity(c, a, dt);
  if (f.queue && u > 0.55 && f.queue.k !== 'dodge') { f.sinceDodge = c.g.time; setState(a, 'idle'); runQueue(c, a, dir); return; }
  if (u >= 1) { f.sinceDodge = c.g.time; setState(a, 'idle'); a.speed = dir ? Math.min(a.speed, V.jogMps) : 0; a.vel[0] = f.ddir[0] * a.speed; a.vel[2] = f.ddir[2] * a.speed; if (f.ddist > D.evadeM) settle(c, a); }
}

function startDive(c, a, dir) {
  const g = c.g, f = a.f; c.interrupt(a);
  const d = dir || [-Math.cos(a.yaw), 0, Math.sin(a.yaw)];
  setState(a, 'dive', G.diveSec); f.ddir = d; f.dodged = false; f.diveLanded = false;
  a.vel = [d[0] * G.diveMps, G.diveUpMps, d[2] * G.diveMps]; a.grounded = false; a.crouch = false; a.pos[1] += 0.05;
  f.inv = Math.max(f.inv, 0.25);
  // the body travels one way while the guns stay on the target
  const tgt = live(f.aimAt) ? f.aimAt : live(f.lock) ? f.lock : null;
  if (tgt) a.yaw = yawTo(a.pos, tgt.pos); else if (a === g.player && !g.auto && g.cam.mode === 'follow') a.yaw = g.cam.yaw;
  const fw = Math.sin(a.yaw) * d[0] + Math.cos(a.yaw) * d[2], rt = -Math.cos(a.yaw) * d[0] + Math.sin(a.yaw) * d[2];
  const airT = 2 * G.diveUpMps / (grav() * G.diveGravityMul);
  play(a, 'dive_shoot', { dur: authored(g) ? Math.min(airT, G.diveSec + 0.3) : G.diveSec + 0.3, hold: true, fade: 0.06, mirror: rt < -0.3,
    alt: Math.abs(fw) > Math.abs(rt) * 1.2 ? (fw > 0 ? 'dive_shoot_f' : 'dive_shoot_b') : undefined });
  c.sfx('whoosh_heavy', a); c.sfx('jump', a);
  g.event('dive', { actor: a, dir: d }); c.emitAttack(a, 'dive', null, d);
  if (a === g.player) {
    c.count('dive');
    if (c.can(a, 'focus') && !c.focusing) { c.addFocus(-G.diveCost, a, true); c.slow(G.diveScale, G.diveSec / G.diveScale * 0.55, { hero: 1.6 }); c.sfx('slow_in', a, { vol: 0.6 }); }
  }
}
function updateDive(c, a, dt, inp) {
  const g = c.g, f = a.f;
  if (!f.diveLanded) {
    const k = f.st > f.dur ? 0.5 : 1;
    const hit = slideMove(g, a, a.vel[0] * dt * k, a.vel[2] * dt * k, 1.0); if (hit) { a.vel[0] *= 0.5; a.vel[2] *= 0.5; }
    a.speed = Math.hypot(a.vel[0], a.vel[2]); a.moveDir = f.ddir;
    a.vel[1] -= grav() * G.diveGravityMul * dt * (f.st > f.dur ? 2.5 : 1); a.pos[1] += a.vel[1] * dt;
    const gr = g.world.ground(a.pos[0], a.pos[1] + 0.2, a.pos[2], 0.4);
    if (gr && a.pos[1] <= gr.y && a.vel[1] < 0) {
      a.pos[1] = gr.y; a.grounded = true; a.vel[1] = 0; f.diveLanded = true; f.st = 0;
      c.sfx('body_fall', a, { vol: 0.7 }); c.sfx('roll', a); g.fx('land_dust', { pos: [...a.pos], scale: 0.8 }); c.shake(a, 0.15);
      play(a, 'kip_up', { dur: G.diveRecoverSec + 0.1 });
    }
    return;
  }
  const s = Math.max(0, 1 - f.st / 0.25) * 4; safeMove(g, a, f.ddir[0] * s * dt, f.ddir[2] * s * dt); a.speed = s;
  if (f.st >= G.diveRecoverSec) { setState(a, 'idle'); a.vel = [0, 0, 0]; a.speed = 0; f.dodgeCool = 0.2; settle(c, a); }
}

// ---------------------------------------------------------------- walking, running, jumping
function walk(c, a, inp, dt, dir, mag, armed, fighting) {
  const g = c.g, f = a.f, can = k => c.can(a, k);
  let sprint = !!inp.down.sprint;
  if (TUNE.opts.toggleSprint) { if (has(inp, 'sprint')) f.sprintT = !f.sprintT; if (!dir) f.sprintT = false; sprint = !!f.sprintT; }
  else if (inp.device === 'pad' && !g.auto) {
    // a clicked stick keeps sprinting until the stick is let go or the hero aims
    if (has(inp, 'sprint')) f.sprintT = !f.sprintT;
    if (!dir || f.aiming || f.blocking || (f.aimHold > 0 && armed)) f.sprintT = false;
    sprint = !!f.sprintT || sprint;
  }
  if (onTouch(c, a) && can('sprint') && !f.walkOnly && !g.ui.activity) {
    // holding the stick at full tilt breaks into a run
    const free = mag > TT.runTilt && !f.blocking && !f.aiming && !(armed && f.aimHold > 0) && !a.crouch && (!fighting || (!live(f.lock) && !c.nearest(a, TT.runClearM)));
    f.runT = free ? (f.runT || 0) + dt : mag > 0.6 && f.runT > 0 && !f.blocking && !f.aiming && !(armed && f.aimHold > 0) && (!fighting || !c.nearest(a, TT.runClearM * 0.6)) ? f.runT : 0;
    if (f.runT > (fighting ? TT.runFightAfterSec : TT.runAfterSec)) sprint = true;
  }
  if (sprint && a.crouch && dir) a.crouch = false;
  const lockOn = live(f.lock) && !sprint;
  const strafing = (armed && (f.aiming || f.aimHold > 0)) || lockOn || f.blocking;
  let top = a.crouch ? V.crouchMps : f.walkOnly ? V.walkMps * V.walkOnlyMul : sprint ? (can('sprint') ? V.sprintMps : V.runMps) : fighting && !f.walkOnly ? V.fightJogMps : V.jogMps;
  if (f.blocking) top = V.guardMps; else if (f.aiming) top = V.aimMps; else if (lockOn && !armed) top = Math.min(top, dist2(a.pos, f.lock.pos) < 4 ? V.strafeMps : V.fightJogMps);
  if (armed && gunOf(a.weapon).cls === 'heavy') top *= V.heavyGunMul;
  top *= (f.speedMul || 1) * mag * (f.slowMul || 1);
  f.sprinting = sprint && !!dir && top > V.jogMps;

  // velocity-based acceleration keeps direction changes crisp
  let vx = a.vel[0], vz = a.vel[2]; const cur = Math.hypot(vx, vz);
  const tx = dir ? dir[0] * top : 0, tz = dir ? dir[2] * top : 0;
  if (a.grounded) {
    const turning = dir && cur > 0.5 && (vx * dir[0] + vz * dir[2]) / cur < 0.3;
    let rate = (Math.max(top, cur, 3) / (dir ? V.accelSec : V.decelSec)) * (turning ? V.turnAccelMul : 1);
    if (dir && cur > top + 0.5 && !turning && top > 3) rate = (cur - top) / V.carryDecaySec + 2;      // carried speed bleeds off
    const dx = tx - vx, dz = tz - vz, dl = Math.hypot(dx, dz), st = rate * dt;
    if (dl <= st) { vx = tx; vz = tz; } else { vx += dx / dl * st; vz += dz / dl * st; }
  } else if (dir) {
    const ctl = (f.leaping ? V.leapAirControlFrac : V.airControlFrac) * 40 * dt, want = Math.max(top, f.leaping ? cur : Math.min(cur, V.sprintMps));
    const wx = dir[0] * want, wz = dir[2] * want, dx = wx - vx, dz = wz - vz, dl = Math.hypot(dx, dz);
    if (f.leaping) { const sp = cur; vx += dx / (dl || 1) * Math.min(dl, ctl); vz += dz / (dl || 1) * Math.min(dl, ctl); const n = Math.hypot(vx, vz) || 1; vx *= sp / n; vz *= sp / n; }
    else if (dl <= ctl) { vx = wx; vz = wz; } else { vx += dx / dl * ctl; vz += dz / dl * ctl; }
  }
  a.vel[0] = vx; a.vel[2] = vz; a.speed = Math.hypot(vx, vz);
  if (a.speed > 0.05) a.moveDir = [vx / a.speed, 0, vz / a.speed];

  // facing
  if (strafing && a.grounded || (strafing && armed)) {
    let yaw = a.yaw;
    if (armed && (f.aiming || f.aimHold > 0)) yaw = f.aiming || !live(f.aimAt) ? (a === g.player && !g.auto ? g.cam.yaw : live(f.aimAt) ? yawTo(a.pos, f.aimAt.pos) : a.yaw) : yawTo(a.pos, f.aimAt.pos);
    else { const t = f.lock || c.nearest(a, 6); if (t) yaw = yawTo(a.pos, t.pos); }
    a.yaw = f.aiming ? dampAngle(a.yaw, yaw, 30, dt) : turnTo(a.yaw, yaw, V.fightTurnRadPerSec * dt);
  } else if (dir) a.yaw = turnTo(a.yaw, Math.atan2(dir[0], dir[2]), (fighting ? V.fightTurnRadPerSec : V.turnRadPerSec) * dt * (f.leaping ? 0.3 : 1));
  if (dir && a.faceTarget !== null && a.faceTarget !== undefined) a.faceTarget = null;

  // jumping
  f.coyote = a.grounded ? (TUNE.on.coyote ? V.coyoteMs / 1000 : 1e-4) : f.coyote - dt;
  if (f.jbuf > 0 && !f.walkOnly) {
    const fw = dir || [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
    if (f.coyote > 0) {
      const ob = can('vault') ? findVault(c, a, fw, true) : null;
      if (ob) { f.jbuf = 0; return startVault(c, a, ob); }
      jump(c, a, inp, dir);
    } else if (can('fly') && f.airT > 0.15) { f.jbuf = 0; return takeoff(c, a); }
    else if (can('wallrun') && f.wallGrace > 0 && f.lastWall) { f.jbuf = 0; wallJump(c, a, f.lastWall); }
    else if (can('leap') && !f.airJumped && f.airT > 0.1 && c.enc?.spec.doubleJump) { f.airJumped = true; f.jbuf = 0; a.vel[1] = 7; play(a, 'backflip', { dur: 0.6 }); }
  }
  if (f.wallGrace > 0) f.wallGrace -= dt;
  // hold jump to fly for the One
  if (can('fly') && !a.grounded && inp.down.jump && f.airT > 0.28 && a.vel[1] < 3) return takeoff(c, a);

  // automatic vault while sprinting
  if (a.grounded && dir && TUNE.on.autoVault && can('vault') && f.sprinting && a.speed > 5 && !(a === g.player && g.auto && !c.enc)) {
    const ob = findVault(c, a, dir, false); if (ob) return startVault(c, a, ob);
  }

  const px = a.pos[0], pz = a.pos[2];
  const hit = slideMove(g, a, vx * dt, vz * dt, a.crouch ? 1.2 : a.height);
  if (hit && dt > 0) {
    // keep velocity consistent with the wall slide
    const rvx = (a.pos[0] - px) / dt, rvz = (a.pos[2] - pz) / dt;
    if (Math.hypot(rvx, rvz) < a.speed) { a.vel[0] = rvx; a.vel[2] = rvz; if (a.grounded) a.speed = Math.hypot(rvx, rvz); }
    if (!a.grounded && can('vault') && a.vel[1] < 4 && dir) { const ob = findVault(c, a, dir, true, true); if (ob) return startVault(c, a, ob); }
  }
  if (!a.grounded && can('wallrun') && dir && !(f.wallCool > 0) && f.airT > 0.08 && (f.jumping || f.wallUsed)) { if (tryWallrun(c, a, dir, Math.max(a.speed, cur), sprint || f.wallChain)) return; }

  // variable height
  if (!a.grounded && f.jumping && a.vel[1] > 0 && !inp.down.jump && f.airT > V.minHopSec && !f.cut && !f.leaping && f.variable) { a.vel[1] *= V.shortHopCut; f.cut = true; }
  gravity(c, a, dt, inp);
  if (a.grounded) {
    f.idleT = dir || f.mv ? 0 : f.idleT + dt;
    if (fighting && f.idleT > 6 && !a.act && !armed && can('melee') && !can('onehand')) { f.idleT = 0; play(a, a.cast === 'neo' || a.cast === 'morpheus' ? 'come_on' : 'beckon', { upper: false }); }
    if (dir && ownAct(a) && ['come_on', 'beckon', 'land', 'land_hard', 'land_hero'].includes(a.act.clip)) stopOwn(a);
  }
}

function jump(c, a, inp, dir) {
  const g = c.g, f = a.f;
  f.coyote = 0; f.jbuf = 0; f.cut = false; f.jumping = true; f.airT = 0; f.leaping = false; a.crouch = false;
  f.variable = !!inp.down.jump;       // taps from the autopilot or touch keep the full hop
  const superhuman = c.can(a, 'leap') && dir && f.leapMode !== false && (gapAhead(c, a, dir) || leapTargetAhead(c, a, dir) ||
    (f.sprinting && a.speed > V.sprintMps * 0.8 && (f.leapMode === 'always' || (!c.engaged(a) && !g.setDef?.env?.interior && !(a === g.player && g.auto)))));
  if (superhuman) {
    const gl = 2 * V.leapHeightM / V.leapApexSec ** 2;
    a.vel[1] = gl * V.leapApexSec; f.leaping = true; f.grav = gl;
    let sp = Math.max(a.speed, V.leapMps) * (f.speedMul || 1);
    const land = findLanding(c, a, dir);
    if (land) { // match the arc to the far ledge
      const T = V.leapApexSec + Math.sqrt(2 * Math.max(0.5, V.leapHeightM - (land[1] - a.pos[1])) / (gl * V.leapFallMul));
      sp = clamp(dist2(a.pos, land) / T, 6, 24); const dd = dirTo(a.pos, land); dir = dd;
    }
    a.vel[0] = dir[0] * sp; a.vel[2] = dir[2] * sp; a.yaw = Math.atan2(dir[0], dir[2]);
    play(a, 'leap', { dur: V.leapApexSec * 1.9, fade: 0.08 });
    g.fx('land_dust', { pos: [...a.pos], scale: 1.2 }); c.sfx('whoosh_heavy', a); g.event('leap', { actor: a });
  } else {
    a.vel[1] = 2 * V.jumpHeightM / V.jumpApexSec; f.grav = grav();
    play(a, 'jump_start', { fade: 0.06, speed: 1.3 });
  }
  a.grounded = false; c.sfx('jump', a); g.event('jump', { actor: a, leap: f.leaping });
}
function gapAhead(c, a, dir) {
  for (const k of [1.2, V.leapGapProbeM]) { const x = a.pos[0] + dir[0] * k, z = a.pos[2] + dir[2] * k, gr = c.g.world.ground(x, a.pos[1], z, 0.5); if (!gr || a.pos[1] - gr.y > 4) return true; }
  return false;
}
function leapTargetAhead(c, a, dir) {
  let best = null;
  for (const p of c.leapTargets()) { const d = dist2(a.pos, p); if (d < 4 || d > V.leapMaxGapM * 1.5) continue; const t = dirTo(a.pos, p); if (t[0] * dir[0] + t[2] * dir[2] > 0.8 && (!best || d < best.d)) best = { p, d }; }
  return best?.p || null;
}
function findLanding(c, a, dir) {
  const w = c.g.world, tgt = leapTargetAhead(c, a, dir);   // anchors named leap* win
  if (tgt) return tgt;
  if (!gapAhead(c, a, dir)) return null;
  for (let k = 4; k <= V.leapMaxGapM; k += 1) {
    const x = a.pos[0] + dir[0] * k, z = a.pos[2] + dir[2] * k, gr = w.ground(x, a.pos[1] + 2.5, z, 0.3);
    if (gr && gr.y > a.pos[1] - 6) { const x2 = x + dir[0] * 1.5, z2 = z + dir[2] * 1.5, g2 = w.ground(x2, gr.y, z2, 0.5); return g2 ? [x2, g2.y, z2] : [x, gr.y, z]; }
  }
  return null;
}

export function gravity(c, a, dt, inp) {
  const g = c.g, f = a.f, gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], V.stepUpM);
  if (a.grounded && gr && a.pos[1] - gr.y < V.snapDownM && a.vel[1] <= 0) { a.pos[1] = gr.y; a.surface = gr.mat; a.vel[1] = 0; f.airT = 0; return; }
  if (a.grounded) { a.grounded = false; f.airT = 0; f.grav = grav(); f.jumping = false; }
  f.airT += dt;
  let G_ = (f.grav || grav()) * (a.vel[1] < 0 ? (f.leaping ? V.leapFallMul : V.fallGravityMul) : 1);
  if (f.jumping && !f.leaping && inp?.down.jump && Math.abs(a.vel[1]) < V.apexHangFrac * 6) G_ *= V.apexGravityMul;
  a.vel[1] = Math.max(-V.maxFallMps, a.vel[1] - G_ * dt);
  let ny = a.pos[1] + a.vel[1] * dt;
  if (a.vel[1] > 0) { const ceil = g.world.ceiling(a.pos[0], a.pos[1] + 1, a.pos[2]); if (ny + a.height > ceil) { ny = Math.max(a.pos[1], ceil - a.height); a.vel[1] = 0; } }
  const g2 = g.world.ground(a.pos[0], Math.max(a.pos[1], ny), a.pos[2], a.vel[1] > 0 ? 0.05 : V.stepUpM);
  a.pos[1] = ny;
  if (g2 && ny <= g2.y && a.vel[1] <= 0) {
    const v = -a.vel[1]; a.pos[1] = g2.y; a.vel[1] = 0; a.grounded = true; a.surface = g2.mat;
    land(c, a, v, inp);
  }
}

function land(c, a, v, inp) {
  const g = c.g, f = a.f, wasLeap = f.leaping; f.leaping = false; f.jumping = false; f.airJumped = f.airDodged = f.wallUsed = f.wallChain = false; f.grav = grav();
  const air = f.airT; f.airT = 0;
  g.event('land', { actor: a, speed: v });
  if (f.state !== 'idle') return;
  const heroic = c.can(a, 'leap');
  if (v > (heroic ? V.landHeroMps : V.landHardMps) || (wasLeap && v > 9 && !f.dirIn)) {
    g.fx('land_dust', { pos: [...a.pos], scale: heroic ? 2 : 1.2, surface: surfaceOf(a.surface) }); c.sfx('land_hard', a); c.shake(a, heroic ? 0.4 : 0.3);
    if (heroic && v > V.landHardMps) { g.fx('ground_crack', { pos: [...a.pos], surface: surfaceOf(a.surface) }); g.fx('shockwave', { pos: [...a.pos], scale: 0.6 }); }
    if (f.jbuf > 0) return;
    if (f.dirIn && a.speed > 5 && !heroic) { setState(a, 'dodge', 0.45); f.ddir = f.dirIn; f.ddist = 3; f.moved = 0; f.dodged = true; play(a, 'roll', { dur: 0.55 }); c.sfx('roll', a); return; }
    if (f.dirIn && wasLeap && v < V.landHardMps * 1.3) { play(a, 'land', { speed: 1.4 }); a.vel[0] *= V.landRollKeepFrac; a.vel[2] *= V.landRollKeepFrac; return; }
    setState(a, 'land', heroic ? V.landHeroSec : V.landHardSec); a.vel[0] = a.vel[2] = 0; a.speed = 0;
    play(a, heroic ? 'land_hero' : 'land_hard', { dur: heroic ? 0.9 : 0.7, fade: 0.04 });
    return;
  }
  if (v > V.landSoftMps || air > 0.5) { c.sfx('land', a); if (v > 9) g.fx('land_dust', { pos: [...a.pos], scale: 0.6 }); if (!f.dirIn || a.speed < 2) play(a, 'land', { speed: 1.3, fade: 0.05 }); else if (ownAct(a)) stopOwn(a); }
  else if (ownAct(a) && (a.act.clip === 'jump_start' || a.act.clip === 'leap')) stopOwn(a);
}

// ---------------------------------------------------------------- vault and mantle
// Low cover between the hero and the foe they strike at is vaulted, and the strike follows on landing.
function hurdle(c, a, e, k) {
  const g = c.g, f = a.f;
  if (!TUNE.on.hurdle || !TUNE.on.magnetism || !a.grounded || a.mode !== 'ground' || !c.can(a, 'vault') || e.f?.hero || e.f?.puppet || e.f?.state === 'air' || c.enc?.spec.pvp) return false;
  const d = dist2(a.pos, e.pos); if (d < M.hurdleMinM || d > M.hurdleMaxM || Math.abs(e.pos[1] - a.pos[1]) > 0.6) return false;
  const dir = dirTo(a.pos, e.pos);
  if (g.world.walkable(a.pos, e.pos, a.radius * 0.8)) return false;
  const ob = findVault(c, a, dir, false, false, d - 0.5); if (!ob || ob.mantle) return false;
  let along = dist2(a.pos, ob.to);
  if (along > d - 0.7) {
    // the foe stands just behind it: come down beside them
    let to = null;
    for (const s of [0.8, -0.8, 1.1, -1.1]) {
      const q = [ob.to[0] - dir[2] * s, ob.to[1], ob.to[2] + dir[0] * s], gr = safeGround(g, q[0], q[1], q[2], 0.4); if (!gr) continue; q[1] = gr.y;
      if (!g.world.collide([...q], a.radius, 1.6) && g.world.walkable(q, e.pos, 0.2)) { to = q; break; }
    }
    if (!to) return false;
    ob.to = to; along = dist2(a.pos, to);
  } else if (Math.abs(ob.to[1] - e.pos[1]) > 0.6 || !g.world.walkable(ob.to, e.pos, 0.2)) return false;
  f.blocking = false; f.target = e;
  startVault(c, a, { ...ob, dur: M.hurdleSec + along * M.hurdleSecPerM, then: { k, e } });
  f.vault.keep = 0; f.inv = Math.max(f.inv, f.vault.dur);
  return true;
}

export function findVault(c, a, dir, manual, air = false, far = 0) {
  const g = c.g, w = g.world, y = a.pos[1];
  const reach = far || a.radius + V.vaultReachM + (manual ? 0 : 0.3);
  let hit = wallAhead(g, a.pos, dir, reach, air ? 0.2 : 0.5) || wallAhead(g, a.pos, dir, reach, air ? 0.6 : 0.9);
  if (!hit || !hit.col || isClip(hit.col) || hit.col.type === 'ramp') return null;
  const col = hit.col; if (col.tag === 'novault' || col.src?.vault === false) return null;
  if (-(hit.normal[0] * dir[0] + hit.normal[2] * dir[2]) < (far ? 0.3 : 0.5)) return null;
  const h = col.y1 - y, tagged = col.tag === 'vault' || col.tag === 'climb';
  const maxH = !manual ? (tagged ? V.mantleMaxM : V.vaultMaxM) : air ? 1.9 : (c.can(a, 'leap') || col.tag === 'climb') ? V.mantleLeapMaxM : V.mantleMaxM;
  if (h < (air ? 0.1 : V.vaultMinM) || h > maxH) return null;
  const into = [hit.pos[0] + dir[0] * 0.25, col.y1, hit.pos[2] + dir[2] * 0.25];
  if (w.ceiling(into[0], col.y1 + 0.01, into[2]) < col.y1 + 1.0) return null;
  const topG = w.ground(into[0], col.y1, into[2], 0.1); if (!topG || Math.abs(topG.y - col.y1) > 0.15) return null;
  // look for floor on the far side
  if (h <= V.vaultMaxM + (tagged ? 0.5 : 0)) {
    for (let k = 0.3; k <= V.vaultMaxDepthM + 0.3; k += 0.15) {
      const x = hit.pos[0] + dir[0] * k, z = hit.pos[2] + dir[2] * k, gg = w.ground(x, col.y1, z, 0.1);
      if (!gg || gg.y < col.y1 - 0.4) {
        const ex = x + dir[0] * 0.55, ez = z + dir[2] * 0.55, eg = w.ground(ex, col.y1, ez, 0.1);
        if (!eg || col.y1 - eg.y > 3.5) break;
        const to = [ex, eg.y, ez]; if (w.collide([...to], a.radius, 1.6)) break;
        return { to, top: col.y1, dur: V.vaultSec * (a.speed > 5 ? 0.85 : 1.1), clip: 'vault', mid: [(hit.pos[0] + x) / 2, col.y1, (hit.pos[2] + z) / 2] };
      }
    }
  }
  if (!manual && !tagged) return null;
  const to = [hit.pos[0] + dir[0] * 0.5, col.y1, hit.pos[2] + dir[2] * 0.5];
  const tg = w.ground(to[0], col.y1, to[2], 0.1); if (!tg || Math.abs(tg.y - col.y1) > 0.15) { to[0] = into[0]; to[2] = into[2]; }
  if (w.collide([...to], a.radius * 0.8, 1.7) || w.ceiling(to[0], col.y1 + 0.1, to[2]) < col.y1 + 1.7) return null;
  return { to, top: col.y1, dur: V.mantleSec * clamp(0.6 + h * 0.3, 0.7, 1.4), clip: h > 1.2 ? 'climb_up' : 'vault', mantle: true };
}
function startVault(c, a, ob) {
  const f = a.f; c.interrupt(a);
  setState(a, 'vault', ob.dur); f.vault = { ...ob, from: [...a.pos], keep: Math.min(a.speed, V.sprintMps) }; f.ghost = !!ob.over;
  if (ob.over) f.inv = Math.max(f.inv, ob.dur);
  a.yaw = yawTo(a.pos, ob.to); a.grounded = false; a.crouch = false; a.vel[1] = 0; f.leaping = false;
  play(a, ob.clip, { dur: ob.dur + 0.1, fade: 0.06 }); c.sfx('cloth', a); c.sfx('jump', a, { vol: 0.6 });
  c.g.event('vault', { actor: a, mantle: !!ob.mantle });
}
function updateVault(c, a, dt) {
  const f = a.f, o = f.vault, u = clamp(f.st / o.dur, 0, 1), top = o.top + V.vaultClearM;
  if (o.mantle) {
    const up = smooth(u / 0.65), fw = smooth((u - 0.4) / 0.6);
    a.pos[0] = lerp(o.from[0], o.to[0], fw); a.pos[2] = lerp(o.from[2], o.to[2], fw); a.pos[1] = lerp(o.from[1], o.to[1], up);
  } else {
    a.pos[0] = lerp(o.from[0], o.to[0], u); a.pos[2] = lerp(o.from[2], o.to[2], u);
    const base = lerp(o.from[1], o.to[1], u); a.pos[1] = base + (Math.max(top, base) - base + 0.1) * Math.sin(Math.PI * Math.min(1, u)) ** 0.7;
  }
  a.speed = o.keep;
  if (u >= 1) {
    a.pos[1] = o.to[1]; a.grounded = true; f.ghost = false; f.vault = null; f.airT = 0; setState(a, 'idle');
    const k = o.mantle ? o.keep * 0.4 : o.keep; a.vel = [Math.sin(a.yaw) * k, 0, Math.cos(a.yaw) * k];
    if (o.over && live(o.over)) { a.yaw = yawTo(a.pos, o.over.pos); a.vel = [0, 0, 0]; f.target = o.over; }
    c.sfx('land', a, { vol: 0.5 });
    if (o.then && live(o.then.e)) {
      const k = f.queue && f.queue.k !== 'attack' ? f.queue.k : o.then.k;
      f.queue = null; f.target = o.then.e; a.yaw = yawTo(a.pos, o.then.e.pos); a.vel = [0, 0, 0]; f.chainT = Math.min(f.chainT, 0);
      if (c.g.world.walkable(a.pos, o.then.e.pos, a.radius * 0.8) || dist2(a.pos, o.then.e.pos) < M.hurdleMinM) verb(c, a, k, k === 'dodge' ? null : dirTo(a.pos, o.then.e.pos));
    }
  }
}

// ---------------------------------------------------------------- slide
function startSlide(c, a) {
  const f = a.f, d = a.speed > 0.5 ? [...a.moveDir] : [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
  setState(a, 'slide', V.slideSec); f.ddir = d; f.slideV = Math.max(V.slideMps, a.speed); f.slideHit = new Set(); a.yaw = Math.atan2(d[0], d[2]); a.crouch = false;
  play(a, 'slide', { dur: V.slideSec + 0.1, fade: 0.06 }); c.sfx('roll', a); c.g.fx('dust', { pos: [...a.pos], scale: 0.6 });
  c.g.event('slide', { actor: a });
}
function updateSlide(c, a, dt, dir) {
  const g = c.g, f = a.f, u = clamp(f.st / f.dur, 0, 1);
  if (dir) { const y = turnTo(Math.atan2(f.ddir[0], f.ddir[2]), Math.atan2(dir[0], dir[2]), 1.5 * dt); f.ddir = [Math.sin(y), 0, Math.cos(y)]; a.yaw = y; }
  const s = lerp(f.slideV, V.slideEndMps, u * u);
  const hit = slideMove(g, a, f.ddir[0] * s * dt, f.ddir[2] * s * dt, V.slideHeightM);
  a.vel[0] = f.ddir[0] * s; a.vel[2] = f.ddir[2] * s; a.speed = s; a.moveDir = f.ddir;
  gravity(c, a, dt);
  if (c.can(a, 'melee')) for (const e of c.foes(a)) if (!f.slideHit.has(e) && ML.targetable(e) && dist2(a.pos, e.pos) < 1.1) { f.slideHit.add(e); ML.strike(c, a, e, { ...MOVES.slide_kick, dmg: V.slideHitDmg }, { id: 'slide_kick', o: {} }); }
  const blocked = hit && (hit.normal[0] * f.ddir[0] + hit.normal[2] * f.ddir[2]) < -0.6;
  if (u >= 1 || blocked || !a.grounded) {
    if (u >= 1 && g.world.ceiling(a.pos[0], a.pos[1] + 0.5, a.pos[2]) < a.pos[1] + a.height && f.st < 2) { f.dur += 0.1; return; }
    endSlide(c, a, false); if (blocked) { a.vel[0] = a.vel[2] = 0; a.speed = 0; } settle(c, a);
  }
}
// A roll, slide or dive that ends against cover settles in behind it.
function settle(c, a) {
  if (a === c.g.player && c.g.auto) return;
  if (!isGun(a.weapon) || !a.grounded || !coverAllowed(c, a)) return;
  const F = findCover(c, a, { dir: a.f.ddir, strict: true, shield: true, reach: TUNE.cover.settleM });
  if (F) takeCover(c, a, F);
}
function endSlide(c, a, keep) { const f = a.f; setState(a, 'idle'); f.slideCool = V.slideCoolSec; if (!keep) stopOwn(a); }

// ---------------------------------------------------------------- wall run
function tryWallrun(c, a, dir, speed, fast) {
  const g = c.g, f = a.f; if (speed < V.wallMinMps) return false;
  const gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2]); if (gr && a.pos[1] - gr.y < 0.25 && a.vel[1] < 0) return false;
  const side = [-dir[2], 0, dir[0]];
  for (const s of [1, -1]) {
    const pd = [side[0] * s, 0, side[2] * s], h = wallAhead(g, a.pos, pd, a.radius + V.wallProbeM, 1.0);
    if (!h || !h.col || isClip(h.col) || h.col.type !== 'box' || h.col.tag === 'nowallrun') continue;
    if (!fast && h.col.tag !== 'wallrun') continue;
    if (h.col.y1 - a.pos[1] < 1.2 || (h.col.y1 - h.col.y0 < V.wallMinHeightM && h.col.tag !== 'wallrun')) continue;
    if (Math.max(h.col.hx, h.col.hz) < 1.5 && h.col.tag !== 'wallrun') continue;
    const n = h.normal, into = -(n[0] * dir[0] + n[2] * dir[2]); if (into > V.wallMaxAngleDot || into < -0.5) continue;
    if (f.lastWallCol === h.col && f.wallUsed) continue;
    let t = [n[2], 0, -n[0]]; if (t[0] * dir[0] + t[2] * dir[2] < 0) t = [-t[0], 0, -t[2]];
    setState(a, 'wallrun', V.wallRunSec * (h.col.tag === 'wallrun' ? 1.5 : 1));
    a.yaw = Math.atan2(t[0], t[2]);
    const right = -Math.cos(a.yaw) * -n[0] + Math.sin(a.yaw) * -n[2];   // >0: wall on the right
    f.wall = { n, t, col: h.col, side: right > 0 ? 'r' : 'l', v: Math.max(V.wallRunMps, Math.min(speed, 12)) };
    f.lastWallCol = h.col; f.wallUsed = true; f.wallChain = true; f.leaping = false; f.grav = grav();
    a.vel[1] = Math.max(a.vel[1] * 0.5, V.wallLiftMps);
    play(a, right > 0 ? 'wall_run_r' : 'wall_run_l', { loop: true, fade: 0.1 });
    c.sfx('step_run', a); g.event('wallrun', { actor: a, side: f.wall.side });
    return true;
  }
  return false;
}
function updateWallrun(c, a, dt, inp, dir) {
  const g = c.g, f = a.f, w = f.wall;
  if (f.jbuf > 0 && f.st > 0.08) { f.jbuf = 0; return wallJump(c, a, w); }
  const h = wallAhead(g, a.pos, [-w.n[0], 0, -w.n[2]], a.radius + V.wallProbeM + 0.3, 1.0);
  const away = dir && dir[0] * w.n[0] + dir[2] * w.n[2] > 0.7;
  a.vel[1] -= grav() * V.wallGravityMul * (f.st > f.dur * 0.6 ? 2.5 : 1) * dt;
  const pull = h ? (h.t - V.wallGapM) * 10 : 0;
  a.vel[0] = w.t[0] * w.v - w.n[0] * pull; a.vel[2] = w.t[2] * w.v - w.n[2] * pull;
  const hit = slideMove(g, a, a.vel[0] * dt, a.vel[2] * dt); a.pos[1] += a.vel[1] * dt;
  a.speed = w.v; a.moveDir = w.t;
  if ((f.stepT = (f.stepT || 0) - dt) <= 0) { f.stepT = 0.22; c.sfx('step_run', a, { vol: 0.5 }); }
  const gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], 0.2);
  const front = hit && Math.abs(hit.normal[0] * w.t[0] + hit.normal[2] * w.t[2]) > 0.7;
  if (!h || f.st > f.dur || away || front || (gr && a.pos[1] <= gr.y + 0.05) || has(inp, 'crouch')) {
    f.lastWall = w; f.wallGrace = V.wallCoyoteMs / 1000; f.wall = null; f.wallCool = V.wallRegrabSec; setState(a, 'idle'); stopOwn(a);
    a.vel[0] = w.t[0] * w.v * 0.9 + w.n[0]; a.vel[2] = w.t[2] * w.v * 0.9 + w.n[2]; f.airT = 0.2; f.jumping = false;
  }
}
function wallJump(c, a, w) {
  const f = a.f; setState(a, 'idle'); f.wall = null; f.wallGrace = 0; f.wallCool = V.wallRegrabSec; f.wallUsed = true; f.lastWallCol = null;
  a.vel = [w.t[0] * w.v * 0.75 + w.n[0] * V.wallJumpOutMps, V.wallJumpUpMps, w.t[2] * w.v * 0.75 + w.n[2] * V.wallJumpOutMps];
  a.yaw = Math.atan2(a.vel[0], a.vel[2]); f.airT = 0; f.jumping = true; f.cut = true; f.grav = grav();
  play(a, 'jump_start', { speed: 1.2 }); c.sfx('jump', a); c.sfx('whoosh', a); c.g.event('walljump', { actor: a });
}

// ---------------------------------------------------------------- flight
export function takeoff(c, a) {
  const f = a.f, airborne = !a.grounded; c.interrupt(a); a.mode = 'fly'; a.grounded = false; f.leaping = false; f.flyT = 0; f.boomed = false;
  a.vel[1] = Math.max(a.vel[1], V.flyTakeoffMps);
  play(a, 'takeoff', { dur: 0.7, alt: airborne ? 'takeoff_air' : undefined }); c.sfx('takeoff', a); c.g.fx('land_dust', { pos: [...a.pos], scale: 2 }); c.g.fx('shockwave', { pos: [...a.pos], scale: 0.8 });
  c.shake(a, 0.3); c.g.event('takeoff', { actor: a });
}
export function endFlight(c, a) { a.mode = 'ground'; a.pitch = a.roll = 0; a.grounded = false; a.f.grav = grav(); a.f.airT = 0.3; a.f.jumping = false; }
function fly(c, a, inp, dt, dir, mag) {
  const g = c.g, f = a.f, main = a === g.player; f.flyT = (f.flyT || 0) + dt;
  if (!c.can(a, 'fly')) {   // scripted free movement without the flight ability keeps the plain behaviour
    const top = (inp.down.sprint ? (c.can(a, 'sprint') ? V.sprintMps : V.runMps) : V.jogMps) * (f.speedMul || 1) * mag;
    a.speed = approach(a.speed, top, 30 * dt);
    if (dir) { a.moveDir = dir; a.yaw = turnTo(a.yaw, Math.atan2(dir[0], dir[2]), V.turnRadPerSec * dt); }
    a.vel = [a.moveDir[0] * a.speed, ((inp.down.jump ? 1 : 0) - (inp.down.dodge ? 1 : 0)) * 8, a.moveDir[2] * a.speed];
    for (let i = 0; i < 3; i++) a.pos[i] += a.vel[i] * dt; return;
  }
  const boost = !!inp.down.sprint || (inp.device === 'touch' && mag > 0.95 && f.flyT > 1);
  const sp = (boost ? V.flyBoostMps : V.flyMps) * (f.speedMul || 1);
  let want = [0, 0, 0];
  if (dir) {
    // flying forward follows the camera pitch
    const pitch = main && !g.auto ? clamp(g.cam.pitch + 0.15, -1, 1.1) : 0, fw = Math.max(0, inp.my || 0);
    const lift = Math.sin(pitch) * fw * (f.flyLevel ? 0 : 1);
    want = [dir[0] * sp * mag, lift * sp * mag, dir[2] * sp * mag];
  }
  const up = (inp.down.jump ? 1 : 0) - (inp.down.dodge || inp.down.crouch || inp.down.counter ? 1 : 0);
  want[1] += up * V.flyClimbMps * (boost ? 1.6 : 1);
  if (f.flyT < 0.4) want[1] = Math.max(want[1], V.flyTakeoffMps * 0.6);
  const k = V.flyAccelK * (dir || up ? 1 : 0.8);
  for (let i = 0; i < 3; i++) a.vel[i] = damp(a.vel[i], want[i], k, dt);
  const before = a.yaw;
  slideMove(g, a, a.vel[0] * dt, a.vel[2] * dt);
  a.pos[1] += a.vel[1] * dt;
  if (f.flyCeil !== undefined && a.pos[1] > f.flyCeil) { a.pos[1] = f.flyCeil; a.vel[1] = Math.min(0, a.vel[1]); }
  const roof = g.world.ceiling(a.pos[0], a.pos[1], a.pos[2]); if (roof < a.pos[1] + a.height) { a.pos[1] = roof - a.height; a.vel[1] = Math.min(0, a.vel[1]); }
  const hs = Math.hypot(a.vel[0], a.vel[2]); a.speed = Math.hypot(hs, a.vel[1]);
  if (hs > 0.5) { a.moveDir = [a.vel[0] / hs, 0, a.vel[2] / hs]; a.yaw = dampAngle(a.yaw, Math.atan2(a.vel[0], a.vel[2]), 6, dt); }
  const turn = wrap(a.yaw - before) / Math.max(dt, 1e-3);
  f.bank = damp(f.bank || 0, clamp(-turn * 0.25, -V.flyBankRad, V.flyBankRad) * clamp(hs / 15, 0, 1), 5, dt);
  a.roll = f.bank;
  if (a.speed > V.flyBoomMps && !f.boomed) { f.boomed = true; g.fx('sonic_boom', { pos: a.chest, dir: [...a.moveDir] }); c.sfx('boom_low', a); c.shake(a, 0.35); g.event('sonicBoom', { actor: a }); }
  if (a.speed < V.flyBoomMps * 0.7) f.boomed = false;
  const gr = g.world.ground(a.pos[0], a.pos[1], a.pos[2], 0.5);
  if (gr && a.pos[1] <= gr.y + V.flyLandM && f.flyT > 0.6 && (up < 0 || a.vel[1] < -2)) {
    if (!c.can(a, 'fly') && !f.canLand) { a.pos[1] = Math.max(a.pos[1], gr.y); return; }
    a.pos[1] = gr.y; const v = a.speed; endFlight(c, a); a.grounded = true; a.vel = [0, 0, 0]; land(c, a, Math.max(v, 14), inp);
  } else if (gr && a.pos[1] < gr.y) a.pos[1] = gr.y;
}
