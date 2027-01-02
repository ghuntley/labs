// Firearms, projectiles, pickups and damage to props.
import { WEAPONS } from '../core/vocab.js';
import { clamp, dist, dist2, norm, sub, madd, dot, len, yawTo, wrap } from '../core/util.js';
import { TUNE, GUNS } from './tuning.js';
import { live, isGun, gunOf, play, dirTo, surfaceOf, impactSfx, setState, clearSpot, authored } from './body.js';
import { eyeFrom, shields, strikePoint } from './cover.js';
import { asked } from './touch.js';
import { react, deathReact, noteBlow, hurtHero, perfectDodge, targetable } from './melee.js';

const G = TUNE.gun;

export const fireClip = w => { const k = gunOf(w).cls; return k === 'dual' ? 'dual_fire' : k === 'smg' ? 'smg_fire' : k === 'pistol' ? 'pistol_fire' : 'rifle_fire'; };
// Agents fire one-handed, arm locked out.
const oneHanded = (w, a) => !!a && gunOf(w).cls === 'pistol' && (a.cast === 'smith' || a.cast === 'brown' || a.cast === 'jones') && !a.f?.hero && authored(a.g);
export const aimClip = (w, a) => { const k = gunOf(w).cls; return k === 'dual' ? 'dual_aim' : k === 'smg' ? 'smg_aim' : k === 'pistol' ? (oneHanded(w, a) ? 'aim_hold' : 'pistol_aim') : 'rifle_aim'; };
// `idle` lets the animator choose the carry pose made for that weapon.
export const idleClip = (w, a) => { const k = gunOf(w).cls; if (a && authored(a.g) && (k === 'dual' || k === 'smg' || k === 'heavy')) return 'idle'; return k === 'rifle' || k === 'heavy' ? 'rifle_idle' : 'pistol_idle'; };
export function reloadClip(a, dur) {
  const k = gunOf(a.weapon).cls;
  return play(a, k === 'rifle' || k === 'heavy' ? 'rifle_reload' : 'reload', { dur, upper: true, alt: k === 'dual' ? 'dual_reload' : undefined });
}
function fireAnim(a, w, fade) {
  const k = gunOf(w).cls;
  if (k === 'heavy' && authored(a.g)) { if (a.act?.clip !== 'minigun_fire') play(a, 'minigun_fire', { upper: true, fade: 0.08 }); return; }
  const alt = oneHanded(w, a) ? 'aim_hold_fire' : w === 'deagle' ? 'deagle_fire' : w === 'shotgun' || w === 'lightning_rifle' ? 'shotgun_fire' : k === 'dual' && a.f.hand ? 'dual_fire2' : undefined;
  play(a, fireClip(w), { upper: true, fade, alt });
}

// Grip position in the authored aim poses: [right, up, forward].
const GRIP = { pistol: [0.06, 1.5, 0.55], dual: [0.2, 1.5, 0.55], smg: [0.1, 1.48, 0.36], rifle: [0.12, 1.53, 0.25], heavy: [0.18, 1.03, 0.15] };
export function muzzle(a, hand = 0) {
  const W = gunOf(a.weapon), k = a.height / 1.8, [r, u, z] = GRIP[W.cls] || GRIP.pistol;
  return a.at((hand ? -r : r) * k, (a.crouch && W.cls !== 'heavy' ? u - 0.45 : u) * k, z * k + W.muzzleM);
}

// Body hit test. Returns {t, head} or null. Segment o + d*max.
export function rayBody(a, o, d, max, r) {
  const f = a.f, low = f && (f.state === 'down' || f.state === 'slide' || f.state === 'dive' || f.state === 'matrix');
  const h = a.height * (low ? 0.5 : a.crouch ? 0.68 : 1);
  // closest approach in xz, then check height
  const ox = a.pos[0] - o[0], oz = a.pos[2] - o[2], hl = d[0] * d[0] + d[2] * d[2];
  let t;
  if (hl < 1e-8) { if (Math.hypot(ox, oz) > r) return null; t = (a.pos[1] + h - o[1]) / d[1]; }
  else t = (ox * d[0] + oz * d[2]) / hl;
  if (t < -r || t > max + r) return null;
  const tc = clamp(t, 0, max), px = o[0] + d[0] * tc - a.pos[0], pz = o[2] + d[2] * tc - a.pos[2], py = o[1] + d[1] * tc - a.pos[1];
  const off = Math.hypot(px, pz);
  if (off > r || py < -0.1 || py > h + 0.12) return null;
  const head = !low && py > h - 0.3 && off < Math.max(G.headM, r * 0.6);
  return { t: Math.max(0, tc - Math.sqrt(Math.max(0, r * r - off * off)) * 0.5), head, off };
}

function spreadDir(g, d, s) {
  if (s <= 0) return d;
  const an = g.rand() * Math.PI * 2, r = Math.sqrt(g.rand()) * s;
  const up = Math.abs(d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0];
  const x = norm([d[1] * up[2] - d[2] * up[1], d[2] * up[0] - d[0] * up[2], d[0] * up[1] - d[1] * up[0]]);
  const y = [d[1] * x[2] - d[2] * x[1], d[2] * x[0] - d[0] * x[2], d[0] * x[1] - d[1] * x[0]];
  const cx = Math.cos(an) * r, cy = Math.sin(an) * r;
  return norm([d[0] + x[0] * cx + y[0] * cy, d[1] + x[1] * cx + y[1] * cy, d[2] + x[2] * cx + y[2] * cy]);
}

// ---------------------------------------------------------------- hero shooting
export function assistTarget(c, a, o, d, cone, range = G.assistRangeM) {
  let best = null, bs = Infinity;
  for (const e of c.foes(a)) {
    if (!targetable(e)) continue;
    const p = e.chest, v = sub(p, o), l = len(v); if (l > range || l < 0.1) continue;
    const ang = Math.acos(clamp(dot(v, d) / l, -1, 1));
    const allow = cone + Math.atan(0.4 / l) * 0.5;
    if (ang > allow) continue;
    const s = ang * 10 + l * 0.08 + (e.f.yielded ? 5 : 0) - (e === a.f.lock ? 3 : 0) - (e === a.f.aimAt ? 0.3 : 0);
    if (s < bs && c.g.world.clear(o, p)) { bs = s; best = e; }
  }
  return best;
}

export function currentSpread(c, a) {
  const W = gunOf(a.weapon), f = a.f;
  let s = W.spreadRad + (f.bloom || 0);
  if (f.aiming) s *= G.aimSpreadMul;
  if (a.speed > 2) s *= WEAPONS[a.weapon]?.pellets ? 1.1 : G.moveSpreadMul;
  if (!a.grounded && f.state !== 'dive') s *= G.airSpreadMul;
  if (c.focusing) s *= G.focusSpreadMul;
  if (f.shelter) s *= TUNE.cover.spreadMul;
  return s;
}

// Where the hero's shot goes: {o, d, target}
export function aimSolution(c, a) {
  const g = c.g, f = a.f, from = f.shelter ? eyeFrom(a) : muzzle(a, f.hand || 0);
  const view = c.viewRay(a);
  const inp = f.input || g.input, dev = inp.device || 'keys', padLike = dev === 'touch' || dev === 'pad';
  const helped = padLike && (inp.assist ?? g.opts.assist ?? true);
  const loose = helped || (a === g.player && g.auto) || f.botAim;
  const assist = TUNE.on.aimAssist && g.opts.assist !== false ? TUNE.opts.aimAssistMul * c.diff.assistMul : 0;
  let target = null;
  if (live(f.lock) && (f.botAim || !f.aiming || loose)) target = f.lock;
  if (!target && a === g.player && g.auto) target = c.nearestVisible(a, G.assistRangeM) || null;
  if (!target && TUNE.on.autoTarget && assist > 0) {
    const cone = f.aiming ? (loose ? G.padAssistRad : G.aimAssistRad) * assist : (dev === 'touch' ? G.autoAssistRad * 1.6 : loose ? G.autoAssistRad : G.hipAssistRad) * Math.min(1.3, assist);
    target = assistTarget(c, a, f.aiming ? view.o : f.shelter ? from : a.chest, view.d, cone);
    if (!target && !f.aiming && ((dev === 'touch' && helped) || c.enc?.spec.autoAim)) target = c.nearestVisible(a, 40);
  }
  if (!view.cam && !target && !f.aimDir) target = c.nearestVisible(a, G.assistRangeM);
  f.aimAt = target;
  if (target) {
    let p = target.f.state === 'down' ? [target.pos[0], target.pos[1] + 0.3, target.pos[2]] : target.chest;
    // assisted fire on touch has no way to pick the head, so it goes there when a fight asks for headshots
    if (dev === 'touch' && a === g.player && target.f.state !== 'down' && asked(c, 'headshot')) p = [target.pos[0], target.pos[1] + target.height * (target.crouch ? 0.68 : 1) - 0.14, target.pos[2]];
    if (f.aiming && !loose) {
      // keep the player's own point on the body when the ray already touches it
      const hit = rayBody(target, view.o, view.d, G.rangeM, 0.3);
      if (hit) p = madd(view.o, view.d, hit.t + 0.1);
    }
    return { o: from, d: norm(sub(p, from)), target, p };
  }
  // free aim: converge on what the crosshair covers
  let far = G.rangeM; const wh = g.world.raycast(view.o, view.d, far, 'shot'); if (wh) far = wh.t;
  for (const e of c.foes(a)) { const h = rayBody(e, view.o, view.d, far, G.foeHurtM); if (h) far = h.t; }
  const p = madd(view.o, view.d, Math.max(far, 2));
  return { o: from, d: norm(sub(p, from)), target: null, p };
}

export function startReload(c, a) {
  const f = a.f, W = WEAPONS[a.weapon]; if (!isGun(a.weapon) || f.reload > 0 || f.ammo >= W.mag) return false;
  if (f.reserve <= 0) return false;
  const H = gunOf(a.weapon); f.reload = f.reloadDur = H.reloadSec * (f.perks?.reload || 1) * (f.shelter ? TUNE.cover.reloadMul : 1);
  if (!f.mv && f.state !== 'dive') reloadClip(a, f.reloadDur);
  c.sfx('reload', a); c.g.event('reload', { actor: a, weapon: a.weapon });
  return true;
}
export function finishReload(c, a) {
  const f = a.f, W = WEAPONS[a.weapon]; f.reload = 0; if (!W?.mag) return;
  const n = Math.min(W.mag - f.ammo, f.reserve); f.ammo += n; if (f.reserve !== Infinity) f.reserve -= n;
  c.sfx('cock', a, { vol: 0.6 });
}

// Per-step trigger handling for a hero. pressed / held come from input.
export function updateTrigger(c, a, dt, pressed, held) {
  const g = c.g, f = a.f, w = a.weapon, W = WEAPONS[w], H = gunOf(w);
  f.cool -= dt; f.bloom = Math.max(0, (f.bloom || 0) - G.bloomDecayK * 0.01 * dt * (held ? 0.3 : 1));
  if (pressed) f.trigBuf = G.semiBufferMs / 1000; else f.trigBuf = (f.trigBuf || 0) - dt;
  if (f.reload > 0) { f.reload -= dt; if (f.reload <= 0) finishReload(c, a); else return; }
  if (f.ammo <= 0) {
    if (startReload(c, a)) return;
    if (pressed) { c.sfx('dry_fire', a); g.event('empty', { actor: a, weapon: w }); }
    c.outOfAmmo(a, dt); return;
  }
  const inp = f.input || g.input, auto = W.auto || (a === g.player && g.auto) || inp.device === 'touch' || TUNE.opts.holdToCombo;
  const want = f.trigBuf > 0 || (held && auto);
  if (H.spinUp) {
    if (want && !(f.spin > 0)) c.sfx('minigun_spin', a);
    f.spin = clamp((f.spin || 0) + (want ? dt : -dt) / G.spinUpSec, 0, 1);
    if (want && f.spin < 1) { f.aimHold = G.aimHoldSec; return; }
  }
  if (!want || f.cool > 0) { if (f.cool < 0) f.cool = Math.max(f.cool, -dt); return; }
  const gap = 60 / (W.rpm * (H.rateMul || 1)) * (!W.auto && f.trigBuf <= 0 ? G.holdSemiMul * 0.8 : 1);
  let n = 0;
  do { fireHero(c, a); f.cool += gap; n++; } while (f.cool <= 0 && f.ammo > 0 && n < 3 && W.auto);
  if (f.cool < 0) f.cool = 0;
  f.trigBuf = 0;
  if (f.ammo <= 0 && f.reserve > 0) f.autoReload = 0.25;
}

export function fireHero(c, a) {
  const g = c.g, f = a.f, w = a.weapon, W = WEAPONS[w], H = gunOf(w);
  const sol = aimSolution(c, a);
  if (f.state !== 'dive') a.yaw = Math.atan2(sol.d[0], sol.d[2]);
  f.hand = H.cls === 'dual' ? 1 - (f.hand || 0) : 0;
  let from = muzzle(a, f.hand);
  if (f.shelter?.low) from[1] = Math.max(from[1], a.pos[1] + f.shelter.h + 0.15);   // clear the lip of the cover
  const d = norm(sub(sol.p, from));
  // muzzle inside a wall: fire from the chest instead
  const chest = f.shelter ? [a.pos[0], Math.max(a.chest[1], from[1]), a.pos[2]] : a.chest;
  const o = g.world.clear(chest, from) ? from : chest;
  f.ammo--; f.aimHold = G.aimHoldSec; f.shots = (f.shots || 0) + 1;
  a.aim = { yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(clamp(d[1], -1, 1)), w: 1 };
  const spread = currentSpread(c, a) * (sol.target && !f.aiming && !W.pellets ? 0.6 : 1);
  const pellets = W.pellets || 1, dmg = W.dmg * G.playerDmgMul * (H.dmgMul || 1) * (f.perks?.gun || 1) / pellets;
  const slow = g.scale < 0.7 && !H.arc;
  shotFx(c, a, o, d, H, f.shots);
  const acc = new Map();
  for (let i = 0; i < pellets; i++) {
    const di = spreadDir(g, d, i === 0 && sol.target && !W.pellets ? spread * 0.3 : spread);
    if (slow && (i < 3)) {
      c.fireBullet(o, madd(o, di, 10), { speed: G.bulletMps * 0.6, hostile: false, src: a, team: a.team, dmg: pellets > 1 ? dmg * pellets / 3 : dmg, weapon: w, live: true, life: 1.5 });
    } else if (!slow) hitscan(c, a, o, di, dmg, w, acc, i < 3);
  }
  for (const [e, r] of acc) bulletHit(c, e, r.dmg, a, { ...r, weapon: w, dir: d });
  f.bloom = Math.min(H.bloomMaxRad, (f.bloom || 0) + H.bloomRad);
  if (a === g.player) { c.recoil(H.recoilRad * (f.aiming ? 1 : 0.5)); c.shake(a, H.shake); }
  if (H.heavy && a.grounded && f.state === 'idle' && !f.shelter) f.kv = [-d[0] * 1.2, 0, -d[2] * 1.2];
  if (f.state !== 'dive' && f.state !== 'slide' && (!W.auto || f.shots % 3 === 1 || !a.act)) fireAnim(a, w, 0.03);
  g.event('shot', { actor: a, weapon: w, pos: o, dir: d, hand: f.hand, target: sol.target });
  c.emitAttack(a, 'fire:' + w, sol.target, d);
  c.alarm(a.pos);
}

function shotFx(c, a, o, d, H, n) {
  const g = c.g, heavyRoar = H.cls === 'heavy';
  if (H.arc) { g.fx('electric', { pos: o, dir: d, kind: 'rifle', weapon: a.weapon, shooter: a, hand: 0 }); c.sfx('zap', a); c.sfx('emp', a, { vol: 0.4, rate: 1.4 }); return; }
  if (!heavyRoar || n % 2 === 0) g.fx(H.heavy || heavyRoar ? 'muzzle_big' : 'muzzle', { pos: o, dir: d, actor: a, weapon: a.weapon, scale: heavyRoar ? 0.8 : 1, shooter: a, hand: a.f.hand || 0 });
  if (!heavyRoar || n % 4 === 0) c.sfx(H.sfx, a, { vol: a === g.player ? 0.9 : 0.7 });
  if (n % (WEAPONS[a.weapon]?.auto ? 2 : 1) === 0 || !WEAPONS[a.weapon]?.auto) g.fx('shell', { pos: madd(o, d, -H.muzzleM), dir: [-Math.cos(a.yaw), 0.5, Math.sin(a.yaw)], weapon: a.weapon, shooter: a, hand: a.f.hand || 0 });
}

function hitscan(c, a, o, d, dmg, w, acc, tracer) {
  const g = c.g, H = gunOf(w);
  const wh = g.world.raycast(o, d, G.rangeM, 'shot'); let far = wh ? wh.t : G.rangeM, hit = null, who = null;
  for (const e of c.fighters) {
    if (e === a || !live(e) || !e.f || e.team === a.team || !e.visible || e.f.hidden) continue;
    if (e.team === 'neutral' && !e.f.shootable) continue;
    const r = rayBody(e, o, d, far, G.foeHurtM); if (r && r.t < far) { far = r.t; hit = r; who = e; }
  }
  const soft = c.softProp(o, d, far);
  if (soft) { c.damageProp(soft.prop, dmg * (H.shred || 1), { point: soft.pos, dir: d, force: 3 }); }
  const end = madd(o, d, far);
  if (H.arc) g.fx('lightning', { pos: o, to: end, dir: d, weapon: w, shooter: a, hand: 0 });
  else if (tracer && (a.f.shots || 0) % G.tracerEvery === 0) g.fx('tracer', { pos: o, to: end, dir: d, weapon: w, shooter: a, hand: a.f.hand || 0 });
  if (who) {
    const fall = clamp(1 - (far - H.rangeM * G.falloffStartFrac) / H.rangeM, G.falloffMinMul, 1);
    const r = acc.get(who) || { dmg: 0, head: false, point: end }; r.dmg += dmg * fall * (hit.head ? G.headMul : 1); r.head ||= hit.head; acc.set(who, r);
  } else if (wh) surfaceHit(c, wh, d, dmg * (H.shred || 1), tracer);
}

export function surfaceHit(c, wh, d, dmg, fx = true) {
  const g = c.g, s = surfaceOf(wh.mat);
  const prop = c.propOf(wh.col); if (prop) c.damageProp(prop, dmg * G.propDmgMul, { point: wh.pos, dir: d, force: 2 + dmg * 0.1 });
  if (!fx) return;
  g.fx('impact', { pos: wh.pos, normal: wh.normal, dir: d, surface: s, ...(prop ? { prop: prop.id } : {}) });
  if (c.throttle('hole', 0.05)) g.fx('bullet_hole', { pos: wh.pos, normal: wh.normal, surface: s });
  if (s === 'metal' && c.throttle('spark', 0.08)) g.fx('sparks', { pos: wh.pos, normal: wh.normal });
  if (c.throttle('imp' + s, 0.07)) c.sfx(s === 'metal' && g.rand() < 0.3 ? 'ricochet' : impactSfx(s), wh.pos, { vol: 0.5 });
}

// A round reaches a fighter.
export function bulletHit(c, e, dmg, src, r = {}) {
  const g = c.g, ef = e.f, H = gunOf(r.weapon), dir = r.dir || (src ? dirTo(src.pos, e.pos) : [0, 0, 1]), d2 = norm([dir[0], 0, dir[2]]);
  if (!live(e) || !ef) return 0;
  const point = r.point || e.chest;
  if (ef.hero) {
    if (ef.inv > 0 || ef.cineInv) { if (ef.state === 'dodge' && src) perfectDodge(c, e, src); return 0; }
    const n = c.damage(e, dmg, src, { kind: 'bullet', weapon: r.weapon, dir, point });
    if (n > 0 && e.alive && H.heavy && r.weapon === 'shotgun' && !ef.mv && !ef.shelter) hurtHero(c, e, src, { heavy: false, react: 'body', knock: 3 }, d2);
    return n;
  }
  if (!ef.puppet && src && c.aiDodgeBullet(e, src, r)) return 0;
  let n = dmg; if (src && !src.f?.hero) n = c.allyScale(src, e, dmg * G.allyDmgMul);
  else if (ef.arch) {
    if (ef.arch.bulletDodge || ef.arch.role === 'duelist' || ef.arch.noLaunch) n *= ef.arch.noLaunch ? 0.8 : G.toughGunMul;
    else if (e.team === 'foe' && !H.spinUp && !H.arc && (ef.arch.role === 'gunner' || ef.arch.role === 'brawler')) n *= G.gruntGunMul;
    if (ef.def?.gunTaken) n *= ef.def.gunTaken;
  }
  const dealt = c.damage(e, n, src, { kind: H.arc ? 'shock' : 'bullet', weapon: r.weapon, head: !!r.head, dir, point, quiet: true });
  const hero = src === g.player;
  if (TUNE.on.blood && !c.nonlethal(e) && !H.arc) { if (c.throttle('blood' + e.uid, 0.08)) g.fx(H.heavy ? 'blood_mist' : 'blood', { pos: point, dir, scale: H.heavy ? 0.8 : 0.6 }); }
  else if (c.throttle('blood' + e.uid, 0.08)) g.fx(H.arc ? 'electric' : 'hit', { pos: point, dir, actor: e });
  if (c.throttle('flesh', 0.05)) c.sfx('impact_flesh', e, { vol: 0.6 });
  c.flash(e, 0.5);
  if (hero) {
    c.hitMark = { t: 0.18, kill: !e.alive, head: !!r.head };
    if (r.head && !e.alive) { c.addFocus(TUNE.focus.perHeadshot); g.score(25, 'headshot'); c.callout('Headshot', 'good'); c.count('headshot'); }
    if (!e.alive || H.heavy) c.addCombo(src, { clip: r.weapon });
  }
  if (H.arc && !r.chained) {
    g.fx('electric', { pos: e.chest, actor: e, kind: 'body' });
    let k = 0; for (const x of c.foes(src || e)) if (x !== e && k < 2 && dist(x.pos, e.pos) < G.chainM) { k++; g.fx('lightning', { pos: e.chest, to: x.chest }); bulletHit(c, x, dmg * G.chainFrac, src, { weapon: r.weapon, chained: true, dir: dirTo(e.pos, x.pos) }); }
  }
  if (ef.puppet) return dealt;
  const m = { tier: H.heavy ? 'heavy' : 'light', knock: H.knockMps, react: H.heavy && r.weapon === 'shotgun' ? 'down' : 'shot', kind: H.arc ? 'arc' : 'shot', clip: r.weapon };
  if (!e.alive) { deathReact(c, e, src, r.head && !H.heavy ? { ...m, react: 'gut' } : m, d2); if (H.heavy && hero) c.hitStop(0.05, e); return dealt; }
  if (dealt <= 0 && !(e.hpFloor > 0)) return dealt;
  noteBlow(c, e, src, m, d2);
  if (ef.pair && ef.state === 'held') return dealt;
  if (H.arc) { c.interrupt(e); setState(e, 'hurt', 1.2); play(e, 'electrocute'); return dealt; }
  // sustained fire should not stun-lock: flinch at intervals
  e.flinch = { dir: [...dir], k: H.heavy ? 1 : 0.5, seq: (e.flinch?.seq || 0) + 1 };
  const trading = ef.arch?.role === 'gunner' && src?.f?.hero;
  if (trading && !H.heavy && (ef.state === 'burst' || (ef.state === 'aim' && ef.st > ef.dur * 0.4))) return dealt;   // committed fire carries on
  if (H.heavy || (ef.flinchT || 0) <= 0) {
    ef.flinchT = trading ? TUNE.firefight.flinchGapSec : ef.arch?.role === 'gunner' ? 0.7 : 1.1;
    if (ef.arch?.bulletDodge || ef.arch?.boss) { if (H.heavy || g.rand() < 0.3) react(c, e, src, { ...m, react: 'shot' }, d2, dealt); }
    else react(c, e, src, m, d2, dealt);
  }
  return dealt;
}

// ---------------------------------------------------------------- enemy and ally fire
export function fireAt(c, a, t, o = {}) {
  const g = c.g, f = a.f, w = isGun(a.weapon) ? a.weapon : 'pistol', W = WEAPONS[w], H = gunOf(w);
  f.hand = H.cls === 'dual' ? 1 - (f.hand || 0) : 0; f.shots = (f.shots || 0) + 1;
  let from = muzzle(a, f.hand); if (!g.world.clear(a.chest, from)) from = a.chest;
  const aimP = [t.pos[0], t.pos[1] + t.height * (t.crouch ? 0.5 : 0.68), t.pos[2]];
  let hit = o.hit;
  const shielded = t.f?.shelter && shields(t, a.pos);
  if (hit === undefined) {
    let p = (f.acc ?? 0.4) * (t.f?.hero ? c.diff.accuracyMul * c.pressure : 1);
    const d = dist(a.pos, t.pos); p *= clamp(1.25 - d / 40, 0.45, 1.15);
    if (t.speed > 5) p *= G.sprintAccMul; else if (t.speed > 1.5 && t.f?.hero) p *= G.moveAccMul; if (t.crouch) p *= 0.8; if (c.focusing && t === g.player) p *= 0.8;
    if (t.f?.state === 'dive' || t.f?.state === 'slide') p *= 0.3;
    if (shielded) p *= TUNE.cover.peekAccMul;
    hit = g.rand() < p;
    if (t === g.player && TUNE.on.firstShotMiss && (f.volley || 0) < 1) hit = false;
    if (t === g.player && TUNE.on.offscreenMercy && !c.onScreen(a) && g.difficulty < 2) hit = hit && g.rand() < 0.4;
  }
  f.volley = (f.volley || 0) + 1;
  let to = aimP, cover = false;
  // Aimed rounds lead a moving hero, so walking sideways helps without granting immunity. Turning back still slips them.
  if (t.f?.hero && t.speed > 0.5 && t.vel && g.scale > 0.7) {
    const fly = Math.min(0.6, dist(from, aimP) / G.foeBulletMps) * G.leadFrac;
    to = [aimP[0] + t.vel[0] * fly, aimP[1], aimP[2] + t.vel[2] * fly];
  }
  const led = to;
  if (shielded && (!t.f.shelter.peek || (!hit && g.rand() < 0.6))) { hit = false; cover = true; to = strikePoint(c, t, from); }
  else if (!hit) {
    const d = dirTo(a.pos, t.pos), s = (g.rand() < 0.5 ? -1 : 1) * g.rand.range(0.55, 1.2);
    to = [led[0] - d[2] * s, led[1] + g.rand.range(-0.5, 0.7), led[2] + d[0] * s];
  }
  const d = norm(sub(to, from));
  a.aim = { yaw: Math.atan2(d[0], d[2]), pitch: Math.asin(clamp(d[1], -1, 1)), w: 1 };
  shotFx(c, a, from, d, H, f.shots);
  if (!f.mv && (!W.auto || f.shots % 3 === 1)) fireAnim(a, w, 0.04);
  g.event('shot', { actor: a, weapon: w, pos: from, dir: d, hand: f.hand, target: t });
  const pellets = W.pellets ? 3 : 1;
  const base = W.dmg * (W.pellets ? 0.6 : 1) * (W.auto ? 0.75 : 1);
  if (t.f?.hero) {
    const dmg = Math.min(base * G.foeDmgMul * (H.foeMul || 1), 16) * (f.def.dmgMul || 1) * (o.mul || 1);
    for (let i = 0; i < pellets; i++) {
      const di = i ? spreadDir(g, d, 0.04) : d;
      const b = c.fireBullet(from, madd(from, di, 10), { speed: G.foeBulletMps, hostile: a.team !== 'hero', src: a, team: a.team, dmg: dmg / pellets, weapon: w, live: true, target: t, miss: !hit, aimed: hit, ...(cover ? { onCover: t } : {}) });
      if (g.scale < 0.7 && i === 0 && c.throttle('bslow', 0.3)) c.sfx('bullet_slow', b.pos, { vol: 0.7 });
    }
  } else {
    const end = hit ? aimP : madd(from, d, 40), wh = hit ? null : g.world.raycast(from, d, 40);
    g.fx(H.arc ? 'lightning' : 'tracer', { pos: from, to: wh ? wh.pos : end, dir: d, weapon: w, shooter: a, hand: f.hand });
    if (hit) bulletHit(c, t, base, a, { weapon: w, dir: d, point: aimP }); else if (wh) surfaceHit(c, wh, d, 5);
  }
}

// ---------------------------------------------------------------- projectiles
export function updateBullets(c, dt) {
  const g = c.g; if (!c.bullets.length) return;
  for (const b of c.bullets) {
    if (!b.alive) continue;
    if (b.frozen) { if (b.stop) updateStopped(c, b, dt); continue; }
    if (b.dropped) { updateDropped(c, b, dt); continue; }
    let bdt = dt * (b.rate || 1);
    if (b.live && b.hostile && g.scale < 0.7) bdt *= G.slowBulletMps / G.foeBulletMps;   // readable in bullet time
    b.t += bdt;
    const sp = len(b.vel); if (sp < 1e-6) { if (b.t > (b.life || G.bulletLifeSec)) b.alive = false; continue; }
    const d = [b.vel[0] / sp, b.vel[1] / sp, b.vel[2] / sp], step = sp * bdt;
    if (b.live || (b.dmg && !b.harmless)) {
      if (stepLive(c, b, d, step)) continue;
    } else if (b.collide) { const wh = g.world.raycast(b.pos, d, step); if (wh) { surfaceHit(c, wh, d, 0); b.alive = false; continue; } }
    b.pos = madd(b.pos, b.vel, bdt);
    if (b.t > (b.life || G.bulletLifeSec)) b.alive = false;
  }
  if (c.bullets.some(b => !b.alive)) c.bullets = c.bullets.filter(b => b.alive);
}

function stepLive(c, b, d, step) {
  const g = c.g, wh = g.world.raycast(b.pos, d, step); let far = wh ? wh.t : step, who = null, hit = null;
  const team = b.team ?? (b.hostile ? 'foe' : 'hero');
  const cands = c.fighters.includes(g.player) || !g.player ? c.fighters : [...c.fighters, g.player];
  for (const e of cands) {
    if (!live(e) || !e.f || e === b.src || e.team === team || !e.visible || e.f.hidden || (e.team === 'neutral' && !e.f.shootable)) continue;
    if (e.f.hero) {
      if (c.can(e, 'stopbullets') && c.tryStop(e, b)) return true;
      // near miss accounting
      const cx = e.pos[0] - b.pos[0], cy = e.pos[1] + 1.2 - b.pos[1], cz = e.pos[2] - b.pos[2], al = cx * d[0] + cy * d[1] + cz * d[2];
      if (!b.passed && al < step && al > -1) {
        const off = Math.hypot(cx - d[0] * al, cy - d[1] * al, cz - d[2] * al);
        if (al <= step) { b.passed = true; b.near = off < G.nearMissM ? e : null; }
      }
      if (b.miss) continue;
      // ducking behind cover while a round is in flight still saves you
      if (e.f.shelter && !e.f.shelter.peek && al < Math.max(1.5, step + 0.6) && shields(e, b.from || b.src?.pos)) { b.miss = true; b.onCover = e; continue; }
    }
    const r = rayBody(e, b.pos, d, far, e.f.hero ? (b.aimed && e === b.target && g.scale > 0.7 ? G.aimedHurtM : G.playerHurtM) : G.foeHurtM);
    if (r && r.t <= far) { far = r.t; who = e; hit = r; }
  }
  if (who) {
    const n = b.dmg * (hit.head && !who.f.hero ? G.headMul : 1);
    const src = b.src || null;
    if (who.f.inv > 0 && who.f.hero) { if (who.f.state === 'dodge') perfectDodge(c, who, src); b.miss = true; }
    else { bulletHit(c, who, n, src, { weapon: b.weapon, head: hit.head, dir: d, point: madd(b.pos, d, far) }); b.alive = false; return true; }
  }
  if (b.near) { nearMiss(c, b.near, b); b.near = null; }
  if (wh) {
    surfaceHit(c, wh, d, b.dmg || 5); b.pos = wh.pos; b.alive = false;
    const h = b.onCover; if (h?.f?.shelter) { h.f.shelter.blocked++; c.addFocus(TUNE.cover.focusPerRound, h); if (h === g.player) c.count('sheltered'); g.event('coverHit', { actor: h, pos: wh.pos }); }
    return true;
  }
  return false;
}

function nearMiss(c, h, b) {
  if (h !== c.g.player || !c.throttle('near', G.nearMissGapSec)) return;
  const slow = c.g.scale < 0.7;
  c.sfx(slow ? 'bullet_slow' : 'bullet_by', b.pos, { vol: 0.8 });
  c.g.event('nearMiss', { actor: h, b, slow });
  if (slow || h.f.state === 'dodge' || h.f.state === 'dive') { c.addFocus(TUNE.focus.perNearMiss, h, true); c.count('nearMiss'); c.g.score(10, 'nearMiss'); }
  else c.addFocus(TUNE.focus.perNearMiss * 0.25, h);
}

// ---------------------------------------------------------------- stopped rounds (the One)
function updateStopped(c, b, dt) {
  const s = b.stop; s.t += dt;
  const k = 1 - Math.exp(-TUNE.one.stopDecelK * dt);
  for (let i = 0; i < 3; i++) b.pos[i] += (s.to[i] - b.pos[i]) * k;
  b.pos[1] += Math.sin(s.t * 3 + s.ph) * 0.0006;
}
export function dropBullet(c, b) {
  b.frozen = false; b.stop = null; b.dropped = b.falling = true; b.harmless = true; b.live = false; b.t = 0;
  b.vel = [(c.g.rand() - 0.5) * 0.3, 0, (c.g.rand() - 0.5) * 0.3];
  b.floor = c.g.world.ground(b.pos[0], b.pos[1], b.pos[2])?.y ?? b.pos[1] - 1.5;
}
function updateDropped(c, b, dt) {
  b.t += dt;
  if (!b.rest) {
    b.vel[1] -= TUNE.one.dropGravity * dt; b.pos = madd(b.pos, b.vel, dt);
    if (b.pos[1] <= b.floor + 0.01) {
      b.pos[1] = b.floor + 0.01;
      if (c.throttle('tink', 0.04)) c.sfx('shell', b.pos, { vol: 0.7, rate: 1.2 });
      if (Math.abs(b.vel[1]) > 1.5) b.vel = [b.vel[0] * 1.5, -b.vel[1] * 0.3, b.vel[2] * 1.5]; else { b.rest = true; b.vel = [0, 0, 0]; }
    }
  }
  if (b.t > TUNE.one.dropLifeSec + 2) b.alive = false;
}

// ---------------------------------------------------------------- pickups
export function updatePickups(c, dt) {
  const g = c.g;
  for (const p of c.pickups) {
    p.t += dt;
    if (!p.rest) {
      p.vel[1] -= 14 * dt; const n = madd(p.pos, p.vel, dt);
      if (g.world.collide(n, 0.1, 0.2, 0.1)) { p.vel[0] *= -0.3; p.vel[2] *= -0.3; }
      const gr = g.world.ground(n[0], p.pos[1], n[2], 0.3); p.pos = n; p.spin += dt * 12;
      if (gr && n[1] <= gr.y + 0.03) { n[1] = gr.y + 0.03; if (p.vel[1] < -3) { p.vel = [p.vel[0] * 0.4, -p.vel[1] * 0.25, p.vel[2] * 0.4]; c.sfx('impact_metal', n, { vol: 0.3, rate: 1.5 }); } else { p.rest = true; p.vel = [0, 0, 0]; } }
      if (n[1] < g.world.killY) p.gone = true;
    }
    for (const h of c.heroes()) {
      if (p.gone || !live(h) || !c.can(h, 'guns') || p.t < 0.5) continue;
      const d = dist2(h.pos, p.pos); if (d > G.autoPickupM || Math.abs(h.pos[1] - p.pos[1]) > 1.5) continue;
      const slot = c.slotFor(h, p.weapon);
      if (slot) { // same weapon: take the ammunition
        if (slot.weapon === h.weapon) h.f.reserve += p.ammo; else slot.reserve += p.ammo;
        p.gone = true; c.sfx('cock', h, { vol: 0.6 }); g.event('pickup', { actor: h, weapon: p.weapon, ammo: p.ammo });
        if (h === g.player) c.callout(`+${p.ammo} ${gunOf(p.weapon).label}`, 'info');
      } else if (p.auto || (!isGun(h.weapon) && h.f.slots.length === 0 && c.enc?.spec.autoPickup)) c.take(h, p);
    }
  }
  if (c.pickups.some(p => p.gone)) c.pickups = c.pickups.filter(p => !p.gone);
}
export function nearestPickup(c, h) {
  let best = null, bd = G.pickupM;
  for (const p of c.pickups) { const d = dist2(h.pos, p.pos); if (d < bd && Math.abs(h.pos[1] - p.pos[1]) < 1.6 && !p.gone) { bd = d; best = p; } }
  return best;
}
