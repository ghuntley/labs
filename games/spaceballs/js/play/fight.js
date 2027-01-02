// Fights on foot: blasters, returned fire and slapstick brawling. See README.md.
import { clamp, lerp, turn, wrap, vadd, vsub, vnorm, vdist, v3 } from '../core/util.js';
import { FEEL, SWITCH, K, hpBar, healthBar, activity, damage, health, done, fire, use, want, actor, dressed, sweep, say, has, cue, later, win, stop, slowmo, refuse, toast, quip, crowd, hint, flub, bonus, bag, foeBark, strike, windUp, release, mood, clearTo, shove, knock, moving, stickDir, fwd, yawTo, flat, open, onScreen, nav, keep, restore, gate, streakRate, isTouch } from './util.js';

const S = FEEL.shoot, B = FEEL.brawl;
const GREEN = 0x50ff70, RED = 0xff3020;

// ------------------------------------------------------------ shared fight machinery
const ROLES = {
  grunt: {},
  rusher: { hpK: 0.7, keep: 5, mps: 4.6, gapK: 0.8, spreadK: 1.5 },
  heavy: { hpK: 1.8, keep: 13, mps: 2, burst: 3, gapK: 1.4, cast: 'trooper2', windK: 1.3 },
  clumsy: { hpK: 0.8, spreadK: 2.2, trip: true },
  sniper: { hpK: 0.8, keep: 18, windK: 1.8, gapK: 1.5, spreadK: 0.2, dmgK: 1.5 },
};
const GAGS = ['bonk', 'spin', 'flip', 'sit', 'hop', 'timber', 'dizzy'];
const QUIPS = ['He’s having a lie down.', 'Guard down. Dignity too.', 'Somebody fetch the understudy.', 'That one skipped rehearsal.', 'Filed under “napping”.'];

function spawnFoes(g, s, wave, D) {
  wave.forEach((w, i) => {
    const f = w && w.isActor ? { actor: w } : typeof w === 'object' && !Array.isArray(w) ? w : typeof w === 'string' && g.actors.has(w) ? { actor: w } : { at: w };
    const n = s.spawned = (s.spawned || 0) + 1;
    let role = f.role || 'grunt';
    if (!f.role && SWITCH.roles && s.o.roles !== false && s.kind === 'shoot' && !f.actor && s.total >= 4) role = ['grunt', 'grunt', 'clumsy', 'rusher', 'grunt', 'heavy'][(n - 1) % 6];
    if (!f.role && SWITCH.roles && s.o.roles !== false && s.kind === 'brawl' && !f.actor && s.total >= 3) role = ['grunt', 'clumsy', 'grunt', 'heavy'][(n - 1) % 4];
    const R = ROLES[role] || {};
    const cast = f.cast || (R.cast && !s.o.cast ? R.cast : null) || (Array.isArray(s.o.cast) ? s.o.cast[n % s.o.cast.length] : s.o.cast) || 'trooper';
    const base = f.hp || s.o.foeHp || D.foeHp, hp = f.hp ? f.hp : Math.round(base * (R.hpK || 1));
    let a;
    if (f.actor) { a = g.thing(f.actor); a.stop(); a.leader = null; if (['sit', 'lie', 'faint', 'sleep'].includes(a.loop)) a.pose('idle'); }
    else a = actor(g, s, 'foe', cast, open(g, f.at ?? g.player.rel(0, 0, 8), 0.35), { hp, team: 'foe', held: f.held ?? s.o.foeHeld ?? D.held ?? null, extra: true, name: f.name });
    if (f.actor && (f.held ?? s.o.foeHeld)) a.hold(f.held ?? s.o.foeHeld);
    a.hp = a.maxHp = f.actor && !f.hp && !s.o.foeHp ? a.hp : hp; a.team = 'foe'; a.alive = true;
    const F = { a, cd: (s.kind === 'shoot' ? g.rand.range(0.5, 1.3) : g.rand.range(0.6, 1.6)) + i * 0.35, wind: 0, stun: 0, seen: 0, re: 0, side: n % 2 ? 1 : -1, R, shots: 0, lost: 0, born: s.t, ...f, role };
    F.a = a; s.foes.push(F);
    if (!f.actor) { a.face(g.player, true); if (s.waveN > 0 || i === 0) a.do(i % 2 ? 'point' : 'startle'); }
  });
}
function waves(g, s, o, D) {
  s.D = D; s.waves = (o.waves || [o.foes || []]).slice(); s.foes = []; s.kills = 0; s.waveN = 0; s.waveT = 0; s.drops = []; s.fired = 0; s.combo = 0; s.comboT = 0;
  s.total = s.waves.reduce((n, w) => n + w.length, 0); s.nWaves = s.waves.length;
  spawnFoes(g, s, s.waves.shift() || [], D);
  if (s.total) later(s, 0.3, () => foeBark(g, s, '_foeSpot', 0.8));
}
function nextWave(g, s, dt) {
  for (const f of s.foes) if (f.a.alive && f.a.gone) { f.a.alive = false; s.kills++; }
  if (s.foes.some(f => f.a.alive)) return false;
  if (!s.waves.length) return true;
  if (!s.waveT) { s.waveT = g.quick ? 0.01 : S.waveGapS; g.sfx('alarm', { vol: 0.25 }); if (!has(s, 'wave')) toast(g, s, s.waves.length === 1 && s.nWaves > 2 ? 'Here comes the last lot!' : 'Reinforcements!', true); }
  if ((s.waveT -= dt) > 0) return false;
  s.waveT = 0; s.waveN++;
  s.foes = s.foes.filter(f => { if (f.actor || s.o.keepBodies || s.foes.length < 8) return true; f.a.remove(); return false; });
  spawnFoes(g, s, s.waves.shift(), s.D); say(g, s, 'wave');
  return false;
}
const alive = s => s.foes.filter(f => f.a.alive);

// A comic exit.
function pratfall(g, s, f, from, big) {
  const a = f.a, gag = f.gag || (SWITCH.pratfalls && s.o.gags !== false && !f.actor ? bag(g, s, GAGS) : 'plain');
  f.gag = gag; mood(a, 'surprise', 2, 3);
  const push = (big ? 1.8 : 1.1) * (f.role === 'heavy' ? 0.6 : 1);
  const land = (t, snd = 'thud') => later(s, t, () => { if (a.gone) return; g.sfx(snd, { vol: 0.5, at: a }); g.fx('dust', { at: a, feet: true, scale: 0.8 }); g.fx('stars', { at: v3(a.x, a.y + 0.6, a.z), scale: 0.8 }); });
  // these run on the game clock so bodies settle even after the fight
  const after = (t, fn) => g.after(g.quick ? 0.01 : t, () => { if (!a.gone) fn(); });
  if (a.held.R && gag !== 'plain' && !f.actor) { cue(s, 'drop', { at: a.rel(0.2, 1.2, 0.3), item: a.held.R, from: { x: from.x, z: from.z } }); a.hold(null); }
  a.pose('idle');
  switch (gag) {
    case 'spin': a.do('spin', { speed: 1.6 }); g.sfx('boing', { vol: 0.4, at: a }); knock(g, s, a, from, push, 0.45); after(0.45, () => a.do('fall', { speed: 1.4 })); land(0.9); break;
    case 'flip': a.do('knock'); knock(g, s, a, from, push * 1.5, 0.55, 0.9); g.sfx('slideUp', { vol: 0.3, at: a }); land(0.55); break;
    case 'sit': a.do('bump', { speed: 1.3 }); knock(g, s, a, from, push * 0.6, 0.25); after(0.4, () => a.do('fall')); land(1.0); break;
    case 'hop': a.do('groin', { speed: 1.8 }); g.sfx('squeak', { vol: 0.5, at: a }); after(0.7, () => a.do('trip', { speed: 1.3 })); land(1.2); break;
    case 'timber': a.pose('attention'); g.sfx('creak', { vol: 0.5, at: a }); f.timber = s.t; after(0.35, () => { a.pose('idle'); a.do('fall', { speed: 1.2 }); }); land(0.95, 'crash'); break;
    case 'dizzy': a.pose('stagger'); g.fx('stars', { at: a.head }); g.sfx('slideDown', { vol: 0.3, at: a }); after(0.7, () => { a.pose('idle'); a.do('knock'); }); land(1.1); break;
    case 'bonk': a.do('knock'); g.fx('bonk', { at: a.head }); g.sfx('bonk', { vol: 0.6, at: a }); knock(g, s, a, from, push, 0.35, 0.3); land(0.45); break;
    default: a.do(g.rand() < 0.5 ? 'knock' : 'fall');
  }
}

function hurtFoe(g, s, f, n, o = {}) {
  const a = f.a; if (!a.alive) return;
  a.hp -= n; f.hurtT = s.t; cue(s, 'foeHit', { a, k: n / a.maxHp });
  const from = o.from || g.player;
  if (a.hp <= 0) {
    a.alive = false; a.stop(); a.solid = false; f.wind = 0; f.burst = 0; s.kills++; s.last = a;
    s.combo = s.comboT > 0 ? s.combo + 1 : 1; s.comboT = 3;
    g.award(150 + (s.combo - 1) * 50, 'foe');
    const final = !s.waves.length && !s.foes.some(q => q.a.alive);
    pratfall(g, s, f, from, final || o.big);
    stop(g, final ? FEEL.stopHeavyS : s.rampage ? 0.02 : FEEL.stopMidS);
    g.shake(final ? FEEL.shakeMidK : FEEL.shakeLightK);
    if (final && s.total > 1) slowmo(g, s, FEEL.slowK, 0.6);
    if (s.combo >= 3 && s.combo % 3 === 0) { g.emit('rate', { r: 'perfect', streak: g.streak }); g.sfx('chime', { vol: 0.35, rate: streakRate(s.combo / 3) }); }
    cue(s, 'ko', { a, final });
    if (!has(s, 'kill')) { if (g.rand() < 0.6) foeBark(g, s, '_foeDown', 0.7); else if (s.kills % 3 === 0) quip(g, s, QUIPS); }
    if (final || s.kills % 4 === 0) crowd(g, s, 'laugh', 0.35);
    if (SWITCH.pickups && s.o.pickups !== false && !final && (s.kills % S.healEvery === 0 || s.hp < s.maxHp * 0.4) && s.drops.length < 2 && s.hp < s.maxHp) {
      const q = open(g, a, 0.4); s.drops.push({ p: dressed(g, s, 'snack', { at: [q.x, q.y, q.z], size: [0.5, 0.5, 0.5] }), t: 0 });
    }
    say(g, s, 'kill'); s.o.onKill?.(g, s, a);
    return true;
  }
  // heavies shrug off light hits mid wind-up
  f.juggle = (s.t - (f.jT ?? -9) < 1.2 ? (f.juggle || 0) + 1 : 1); f.jT = s.t;
  const shrug = s.kind === 'brawl' && !(f.open > 0) && (f.wind > 0 ? f.wind < f.wind0 * 0.8 || f.role === 'heavy' : f.juggle > 2);
  if (shrug && f.wind <= 0) { f.cd = Math.min(f.cd, 0); f.juggle = 0; f.stun = 0; }
  // blaster fire only breaks a trooper's aim now and then
  const steady = s.kind === 'shoot' && !o.big && (f.burst > 0 || (f.wind > 0 ? (f.poise = (f.poise || 0) + 1) % 3 !== 0 : s.t - (f.stunAt ?? -9) < 1.2));
  if (steady && f.wind <= 0 && !f.burst && !a.act) a.do('hit', { speed: 1.6, upper: true });
  if (!steady && !shrug && !(f.role === 'heavy' && f.wind > 0 && !o.big)) { f.stunAt = s.t; f.wind = 0; a.do(o.react || 'hit', { speed: 1.3 }); f.stun = o.stun ?? S.stunS; if (a.path && s.kind === 'brawl') a.stop(); }
  mood(a, 'pain', 0.6);
  if (o.push) knock(g, s, a, from, o.push);
  return false;
}
function drops(g, s, dt) {
  const p = g.player;
  s.drops = s.drops.filter(d => {
    d.t += dt; const m = flat(d.p, p);
    if (m < S.pickupRM * 2.2) { const k = Math.min(1, dt * 10); d.p.x = lerp(d.p.x, p.x, k); d.p.z = lerp(d.p.z, p.z, k); }
    if (m < 0.7) { s.hp = Math.min(s.maxHp, s.hp + S.healHp); g.sfx('munch', { vol: 0.6 }); g.sfx('powerUp', { vol: 0.3 }); g.fx('glitter', { at: p, color: 0x60ff80, scale: 0.6 }); if (!s.toldSnack) { s.toldSnack = 1; toast(g, s, 'Craft services! Health restored.'); } cue(s, 'heal'); d.p.remove(); say(g, s, 'heal'); return false; }
    return true;
  });
}
function nearest(s, p, max = 1e9) { let b = null, bd = max; for (const f of s.foes) if (f.a.alive) { const d = f.a.dist(p); if (d < bd) { bd = d; b = f; } } return b; }
function hurtHero(g, s, n, o = {}) {
  const p = g.player;
  if (s.mercy > 0 && SWITCH.mercy) return false;
  s.combo = 0;
  if (!o.quiet) p.do(o.act || 'hit', { speed: 1.4, upper: s.kind === 'shoot' });
  mood(p, 'pain', 0.8);
  say(g, s, 'hurt');
  return damage(g, s, n, o);
}
// A dash along the stick, or the given fallback.
function dash(g, s, I, dist, dur, fallback, act = 'roll') {
  const p = g.player; let d = stickDir(g, I) || fallback;
  let to = clearTo(g, p, d.x, d.z, dist);
  if (flat(to, p) < dist * 0.4) for (const a of [1.2, -1.2, 2, -2, 3.14]) { const c = Math.cos(a), n = Math.sin(a), q = clearTo(g, p, d.x * c - d.z * n, d.x * n + d.z * c, dist); if (flat(q, p) > flat(to, p) + 0.5) { to = q; break; } }
  if (act === 'roll' && flat(to, p) > 0.3) { p.yaw = yawTo(p, to); p.strafe = false; }
  shove(g, s, p, to, dur);
  p.do(act, { speed: act === 'roll' ? 1.7 : 1.3 });
  g.sfx('whoosh', { vol: 0.55 }); g.fx('dust', { at: p, feet: true, scale: 0.6 });
  cue(s, 'dash');
}
function tokens(g, s, base) { if (!SWITCH.tokens) return 99; let n = s.o.tokens || base + (g.diffI > 1 ? 1 : 0) - (g.diffI < 1 ? 1 : 0); if (s.hp < s.maxHp * 0.35) n--; return Math.max(1, n); }
function finale(g, s) {
  const p = g.player, k = health(s) - 0.05 * Math.min(3, s.wounds) + 0.05 + Math.min(0.2, (s.style || 0) * 0.05);
  return done(g, s, s.total ? k : 1, { t: s.total ? 1.3 : 0, fn: () => { if (s.total) later(s, 0.45, () => { p.pose('idle'); p.do(k > 0.55 ? (s.rampage ? 'twirl' : 'cheerOnce') : 'wipe'); mood(p, 'triumph'); }); } });
}
function fightCam(g, s, o, D) {
  if (o.keepCam) return;
  const base = { ...(g.heroCam || {}) }, tight = g.set.room && base.dist && base.dist < 3.5;
  s.camO = { ...base, dist: tight ? base.dist + 0.6 : D.dist, pitch: tight ? base.pitch ?? 0.2 : D.pitch, fov: base.fov || D.fov, ...(o.cam || {}), blend: 0.5 };
  if (!base.fixed && !base.yawRange && o.cam?.yaw === undefined) delete s.camO.yaw;
  g.cam.follow(s.camO);
}
// Ease the camera round to keep the fight in view.
function frameFight(g, s, dt, t) {
  const C = g.cam; if (!s.camO || C.mode !== 'follow' || C.opt.fixed || C.opt.yawRange || s.o.autoCam === false || !t) return;
  if (C.userT < 2) return;
  const p = g.player; let x = 0, z = 0;
  for (const f of s.foes) if (f.a.alive) { const d = flat(f.a, p) || 1, w = (f === t ? 3 : 1) / (1 + d * 0.1); x += (f.a.x - p.x) / d * w; z += (f.a.z - p.z) / d * w; }
  if (Math.hypot(x, z) < 0.3) return;
  const want = Math.atan2(x, z), off = wrap(want - C.yaw);
  // hold still while the player strafes hard across the view, unless the target is lost
  const I = s.I, vis = onScreen(g, t.a.chest, 0.8);
  if (vis && Math.abs(off) < 0.5) return;
  if (I.y < -0.5 && vis) return;
  C.yaw = turn(C.yaw, want, S.camTurnPerS * (vis ? 0.6 : 1.4) * (Math.abs(I.x) > 0.5 ? 0.6 : 1), dt);
}

// ------------------------------------------------------------ shoot
const SHOOT = {
  rampage: { rampage: true, weapon: 'blaster', dual: true },
  pipe: { reflect: true },
  ambush: { tokens: 2 },
};
export const shoot = activity({
  id: 'shoot', control: 'walk', buttons: { a: 'Fire', b: 'Roll' }, stick: true, hint: 'Hold fire to blast the nearest trooper. Roll to dodge.', presets: SHOOT,
  init(g, s, o) {
    const p = g.player; Object.assign(s, { hp: o.hp || K.heroHp, cool: 0, roll: -1, bolts: [], held: p.held.R, loop: p.loop, guard: 0, guardAt: -9, hand: 0, rampage: !!o.rampage, tgt: null, lockT: 0 });
    s.kept = keep(p);
    s.color = o.color || GREEN; s.foeColor = o.foeColor || RED;
    if (o.reflect) {
      if (o.weapon) p.hold(o.weapon); else if (o.weapon !== null) p.hold(null);
      s.pipe = o.pipe ?? !o.weapon;
      g.activity.buttons = { a: o.label || 'Deflect', b: 'Roll' };
      if (!o.hint) g.hint('Raise the pipe as a bolt arrives to send it straight back.', 6);
    } else {
      if (o.weapon !== null) p.hold(o.weapon || 'rifle');
      if (o.dual || (s.rampage && o.dual !== false)) { s.dual = true; p.hold(o.weapon || 'blaster', 'L'); if (!o.weapon) p.hold('blaster'); }
      if (s.rampage && !o.hint) g.hint('Nobody touches the hair. Hold fire!', 5);
    }
    if (s.rampage) { mood(p, 'anger', 30, 3); g.speedK = 1.15; }
    waves(g, s, o, { foeHp: S.foeHp, held: 'rifle' });
    s.allies = (o.allies || []).map(a => g.thing(a, true)).filter(Boolean);
    for (const a of s.allies) { a.data.cd = g.rand.range(0.6, 1.4); if (!a.held.R && o.armAllies !== false) { a.hold('blaster'); a.data.armed = true; } }
    fightCam(g, s, o, { dist: S.camDistM, pitch: S.camPitchRad, fov: S.camFovDeg });
  },
  pick(g, s) {
    const p = g.player, max = s.o.range || S.rangeM, cy = g.camYaw(); let best = null, bs = 1e9;
    const I = s.I, dir = stickDir(g, I);
    for (const f of s.foes) {
      if (!f.a.alive) continue; const d = flat(f.a, p); if (d > max) continue;
      f.vis = g.world.sees(v3(p.x, p.y + p.h * 0.72, p.z), f.a.chest);
      let sc = d + (f.vis ? 0 : 60) + Math.abs(wrap(yawTo(p, f.a) - cy)) * 5;
      if (dir && !fire(I)) sc += Math.abs(wrap(yawTo(p, f.a) - Math.atan2(dir.x, dir.z))) * 2;
      if (f === s.tgt) sc -= 4; if (f.wind > 0) sc -= 2;
      if (sc < bs) { bs = sc; best = f; }
    }
    return best;
  },
  muzzle(a, left) { return a.rel(left ? -0.25 : 0.25, a.h * 0.72, 0.6); },
  bolt(s, from, to, o) { const b = { p: { ...from }, o: { ...from }, dir: vnorm(vsub(to, from)), t: 2.5, v: S.foeBoltMps, len: 0, ...o }; s.bolts.push(b); return b; },

  update(g, s, dt, I) {
    const p = g.player, o = s.o;
    s.cool -= dt; s.roll -= dt; s.comboT -= dt; s.guard -= dt;
    // roll
    if (use(I, 'b', s.roll < -S.rollCoolS, 0.15)) {
      s.roll = S.rollS; s.rollAt = s.t;
      const incoming = s.bolts.find(b => !b.mine && !b.back && vdist(b.p, p.chest) < b.v * S.perfectDodgeS + 0.5);
      const side = p.rel(s.hand ? 1 : -1, 0, 0);
      dash(g, s, I, S.rollM, S.rollS * 0.9, incoming ? { x: -incoming.dir.z, z: incoming.dir.x } : s.tgt ? { x: side.x - p.x, z: side.z - p.z } : fwd(p));
      if (incoming) { s.style = (s.style || 0) + 1; bonus(g, s, 100, 'dodge', 'good'); say(g, s, 'dodge'); s.cool = 0; }
    } else if (I.hit.b && s.roll < 0) refuse(g, s);

    const t = s.tgt = this.pick(g, s);
    const aiming = !!t && s.roll <= 0;
    p.strafe = aiming && (fire(I) || s.cool > -0.6 || o.reflect || flat(t.a, p) < 14);
    if (p.strafe) p.yaw = turn(p.yaw, yawTo(p, t.a), 16, dt);
    if (!o.reflect && o.aimPose !== false && !moving(s, p)) { const want = p.strafe && p.held.R ? 'aim' : s.loop; if (p.loop !== want && (p.loop === 'aim' || p.loop === s.loop)) p.pose(want); }

    if (o.reflect) {
      s.dry = s.bolts.some(b => !b.mine) ? 0 : (s.dry || 0) + dt;
      if (I.take('a', 0.1)) {
        s.guardAt = s.t; s.guard = S.reflectHoldS * win(g); strike(p, 'parry', 0.05, { upper: true, len: 0.4 }); g.sfx('whoosh', { vol: 0.35, rate: 1.2 }); cue(s, 'guard');
        // up close the pipe is also a club
        if (t && flat(t.a, p) < 2.6 && s.cool <= 0) { s.cool = 0.45; g.sfx('clang', { vol: 0.6 }); g.fx('bonk', { at: t.a.head }); hurtFoe(g, s, t, o.dmg || 20, { push: 0.5 }); }
      }
      s.guarding = s.guard > 0 || I.down.a || g.assist;
    } else if ((fire(I) || want(I, 'a', 0.15)) && s.cool <= 0 && s.roll <= 0.08) {
      I.take('a', 0.15);
      s.cool = o.gap || (s.rampage ? S.rampageGapS : S.gapS); s.hand ^= 1;
      if (t) p.yaw = turn(p.yaw, yawTo(p, t.a), 40, 0.05);
      p.do('shoot', { upper: true, speed: s.rampage ? 2 : 1.3 });
      g.sfx(o.sfx || 'laser', { vol: s.rampage ? 0.4 : 0.55, rate: s.dual ? (s.hand ? 1.1 : 1) : 1 });
      const from = this.muzzle(p, s.dual && s.hand);
      const dmg = o.dmg || (s.rampage ? S.rampageDmg : S.dmg);
      let tgt = t && t.vis ? t : null;
      if (s.rampage && tgt && s.hand) { const alt = alive(s).filter(f => f.vis && f !== t && flat(f.a, p) < 25); if (alt.length && g.rand() < 0.4) tgt = alt[0]; }
      if (tgt) this.bolt(s, from, tgt.a.chest, { mine: true, f: tgt, v: S.boltMps, dmg, t: 1 });
      else { const to = p.rel(0, p.h * 0.72, 30), c = g.world.cast(from, to, 'shot'); this.bolt(s, from, to, { mine: true, v: S.boltMps, t: Math.max(0.02, 30 * c / S.boltMps), wall: c < 1 }); }
      cue(s, 'muzzle', { at: from, c: s.color }); g.shake(s.rampage ? 0.04 : 0.06);
      say(g, s, 'fire');
    }

    // foes
    let busy = s.foes.filter(f => f.a.alive && (f.wind > 0 || f.burst > 0)).length;
    const cap = tokens(g, s, o.reflect ? 1 : S.tokens) + (s.rampage ? 1 : 0);
    for (const f of s.foes) {
      if (!f.a.alive) continue;
      const a = f.a, d = flat(a, p), R = f.R;
      if (moving(s, a)) continue;
      a.face(p); a.strafe = d < 20;
      const sees = g.world.sees(a.chest, p.chest);
      f.seen = onScreen(g, a.chest, 1.05) ? f.seen + dt : 0;
      if ((f.stun -= dt) > 0) { f.cd -= dt * 0.7; continue; }
      // footwork
      const keepD = f.keep || R.keep || o.keep || S.foeKeepM;
      f.lost = sees ? 0 : f.lost + dt; f.re -= dt;
      if (!f.still && f.wind <= 0 && !f.burst) {
        if ((d > keepD + 2 || f.lost > 0.8) && (!a.path || f.re <= 0)) { f.re = 0.8; a.strafe = false; a.go(p, { near: sees ? Math.max(3, keepD * 0.7) : 2.5, speed: (R.mps || S.foeMps) * (d > 20 ? 1.3 : 1) }); if (a.loop === 'aim') a.pose('idle'); }
        else if (sees && !a.path && f.re <= 0 && o.strafe !== false) {
          f.re = g.rand.range(1.5, 3.2);
          if (R.trip && g.rand() < 0.3 && s.t - f.born > 2) { a.do('bump'); f.stun = 1; g.fx('sweat', { at: a.head }); g.sfx('squeak', { vol: 0.3, at: a }); continue; }
          const ang = yawTo(p, a) + f.side * g.rand.range(0.2, 0.45), r = clamp(d, Math.min(keepD, 5), keepD);
          const q = { x: p.x + Math.sin(ang) * r, y: a.y, z: p.z + Math.cos(ang) * r };
          if (!g.world.blocked(q.x, q.z, 0.4, a.y) && g.world.clearWalk(a, q)) a.go([q.x, q.z], { speed: 1.8, direct: true }); else f.side = -f.side;
        }
        if (a.path && d > keepD + 2) a.strafe = false;
        // a foe that cannot find a way in gets nudged, so no fight stalls
        if (f.lost > S.stuckFoeS) { f.lost = 0; const q = open(g, clearTo(g, p, a.x - p.x, a.z - p.z, Math.min(d, 6)), 0.4); g.fx('poof', { at: a }); a.place([q.x, q.y, q.z]); }
      } else if (f.still && f.lost > S.stuckFoeS * 2 && g.auto) { f.still = false; }
      if (f.burst > 0) { if ((f.bt -= dt) <= 0) { f.burst--; f.bt = 0.16; this.foeShot(g, s, f); } continue; }
      if (f.wind > 0) {
        f.wind -= dt;
        if (f.wind > 0.2) f.aimAt = v3(p.x + p.vx * 0.25, p.chest.y, p.z + p.vz * 0.25);
        if (f.wind <= 0) { this.foeShot(g, s, f); if (R.burst) { f.burst = R.burst - 1; f.bt = 0.16; } busy--; }
        continue;
      }
      if ((f.cd -= dt * g.diff.foe * (o.reflect ? 1.5 : 1)) <= 0) {
        if (!sees || d > 35) { f.cd = 0.3; continue; }
        if (busy >= cap) { f.cd = 0.25 + g.rand() * 0.3; continue; }
        f.wind = f.wind0 = (o.wind || S.foeWindS) * (R.windK || 1) * Math.max(0.8, win(g));
        f.cd = (o.every || S.foeGapS) * (R.gapK || 1) * g.rand.range(0.75, 1.4);
        f.aimAt = p.chest; busy++;
        if (a.path) a.stop();
        a.pose('aim'); g.sfx('beep', { vol: 0.22, rate: 1.5, at: a }); cue(s, 'charge', { a });
      }
    }
    // allies lend a hand
    for (const a of s.allies) {
      if (a.gone) continue; a.data.cd -= dt;
      const f = nearest(s, a, 30);
      if (f && a.data.cd <= 0 && g.world.sees(a.chest, f.a.chest)) {
        a.data.cd = S.allyGapS * g.rand.range(0.8, 1.3); a.face(f.a); a.do('shoot', { upper: true });
        // allies soften foes up and leave the finish to the player, mostly
        const dmg = f.a.hp - S.allyDmg <= 0 && !o.allyKills && s.idle < 8 && alive(s).length < 3 ? 0 : S.allyDmg;
        this.bolt(s, this.muzzle(a), f.a.chest, { mine: true, f, v: S.boltMps, dmg, t: 1, ally: a });
        g.sfx('laser', { vol: 0.25, rate: 1.15, at: a });
      }
    }
    if (this.stepBolts(g, s, dt)) return;
    drops(g, s, dt);
    frameFight(g, s, dt, t);
    if (s.idle > FEEL.idleHintS && gate(s, 'idle', 12)) hint(g, s, o.reflect ? 'Press Deflect when a red bolt gets close.' : 'Hold Fire. Your aim finds the nearest trooper.');

    s.marks = [];
    for (const f of s.foes) if (f.a.alive) s.marks.push({ at: f.a, kind: f.wind > 0 ? 'warn' : f === t ? 'target' : 'foe', edge: true });
    s.bars = [healthBar(o.hpLabel || p.name, s.hp / s.maxHp)]; s.count = `${s.kills}/${s.total}`;
    if (nextWave(g, s, dt)) { s.bolts = s.bolts.filter(b => b.mine); return finale(g, s); }
  },
  foeShot(g, s, f) {
    const a = f.a, p = g.player, o = s.o, R = f.R;
    a.do('shoot', { upper: true }); g.sfx('laser', { vol: 0.4, rate: 0.8, at: a });
    const from = this.muzzle(a); s.fired++; f.shots++;
    let to = { ...(f.aimAt || p.chest) };
    const free = SWITCH.firstMiss && s.fired <= S.freeMisses && !o.reflect;
    const spread = o.reflect ? 0.1 : S.spreadM * (R.spreadK || 1) * (g.assist ? 1.5 : 1) / Math.max(0.7, g.diff.foe);
    if (free || (!o.reflect && f.seen < S.seenS && g.diffI < 2 && !g.auto)) {
      // a warning shot past the shoulder, on the side the camera can see
      const dx = to.x - from.x, dz = to.z - from.z, l = Math.hypot(dx, dz) || 1, sd = (s.fired % 2 ? 1 : -1) * 1.3;
      to = v3(p.x - dz / l * sd, p.y + 1.5, p.z + dx / l * sd);
      this.bolt(s, from, to, { f, dud: true, v: (o.boltSpeed || S.foeBoltMps) });
    } else {
      if (o.reflect) to = p.chest;
      to = v3(to.x + g.rand.range(-spread, spread), to.y + g.rand.range(-0.2, 0.2), to.z + g.rand.range(-spread, spread));
      this.bolt(s, from, to, { f, v: (o.boltSpeed || S.foeBoltMps) * (o.reflect ? 0.8 : 1) * clamp(g.diff.foe, 0.8, 1.2), dmg: (o.foeDmg || S.foeDmg) * (R.dmgK || 1) * (s.rampage ? S.rampageHurtK : 1) });
    }
    cue(s, 'muzzle', { at: from, c: s.foeColor });
  },
  stepBolts(g, s, dt) {
    const p = g.player, o = s.o;
    for (const b of s.bolts) {
      b.t -= dt;
      if ((b.mine || b.back) && b.f) {
        if (!b.f.a.alive) { if (b.back) { const n = nearest(s, b.p, 30); if (n) b.f = n; else { b.dead = true; continue; } } else b.f = null; }
        if (b.f) {
          const c = b.f.a.chest, d = vdist(b.p, c), st = b.v * dt;
          b.dir = vnorm(vsub(c, b.p));
          if (d <= st + 0.3) {
            b.dead = true; cue(s, 'impact', { at: c, c: s.color, dir: b.dir });
            g.fx('sparks', { at: c, scale: 0.7, color: s.color });
            if (b.back) { g.fx('explode', { at: c, scale: 0.35 }); hurtFoe(g, s, b.f, 999, { big: true, from: p }); }
            else if (b.dmg > 0) hurtFoe(g, s, b.f, b.dmg, { from: b.ally || p });
            continue;
          }
        }
      }
      const q = vadd(b.p, b.dir, b.v * dt); b.len += b.v * dt;
      if (!b.mine && !b.back) {
        // closest approach this step
        const c = p.chest, seg = vsub(q, b.p), L2 = seg.x ** 2 + seg.y ** 2 + seg.z ** 2 || 1;
        const u = clamp(((c.x - b.p.x) * seg.x + (c.y - b.p.y) * seg.y + (c.z - b.p.z) * seg.z) / L2, 0, 1), m = vdist(vadd(b.p, seg, u), c);
        if (o.reflect) {
          b.dir = vnorm(vadd(b.dir, vnorm(vsub(c, b.p)), 0.08));
          if (m < S.reflectRM && s.guarding && s.roll <= 0) {
            const perfect = s.t - s.guardAt < S.reflectPerfectS * win(g) + 0.1;
            Object.assign(b, { back: true, t: 3, v: 40, len: 0, p: this.muzzle(p) });
            if (!b.f.a.alive) b.f = nearest(s, p) || b.f;
            g.sfx('ricochet', { vol: 0.8 }); g.sfx('clang', { vol: 0.4, rate: 1.4 });
            strike(p, 'shove', 0.04, { upper: true, len: 0.35 }); stop(g, perfect ? FEEL.stopMidS : FEEL.stopLightS); g.shake(0.15);
            g.rate(perfect ? 'perfect' : 'good', 0.3); if (perfect) s.style = (s.style || 0) + 1;
            cue(s, 'deflect', { at: b.p, perfect }); say(g, s, 'reflect'); s.guard = Math.max(s.guard, 0.15);
            continue;
          }
        }
        if (!b.dud && m < S.hitRM + (o.reflect ? 0.2 : 0)) {
          if (s.roll > 0) { b.dud = true; }
          else {
            b.dead = true; cue(s, 'impact', { at: c, c: s.foeColor, dir: b.dir }); g.fx('sparks', { at: c, scale: 0.6 });
            if (o.reflect) flub(g, s, 'Hold Deflect to keep the pipe up.'); else flub(g, s, 'Roll sideways when a trooper takes aim.');
            if (hurtHero(g, s, b.dmg || S.foeDmg)) return true;
            continue;
          }
        }
        if (g.world.cast(b.p, q, 'shot') < 1 || (g.world.base !== null && q.y < g.world.ground(q.x, q.z, q.y))) { b.dead = true; cue(s, 'impact', { at: q, c: s.foeColor, dir: b.dir, wall: true }); if (gate(s, 'scorch', 0.3)) g.fx('sparks', { at: q, scale: 0.5 }); continue; }
      }
      b.p = q;
      if (b.t <= 0) { b.dead = true; if (b.wall) { cue(s, 'impact', { at: q, c: s.color, dir: b.dir, wall: true }); g.fx('sparks', { at: q, scale: 0.5 }); } }
    }
    s.bolts = s.bolts.filter(b => !b.dead);
    return false;
  },
  coast(g, s, dt) { this.stepBolts(g, s, dt); },
  bot(g, s, I, dt) {
    const p = g.player, t = s.tgt || nearest(s, p); if (!t) return;
    const d = flat(t.a, p);
    if (s.o.reflect) {
      const b = s.bolts.find(b => !b.mine && !b.back && vdist(b.p, p.chest) < S.reflectRM + b.v * 0.12);
      if (b && s.t - s.guardAt > 0.3) I.press('a');
      if (s.dry > 6 && d < 2.5 && s.cool <= 0) I.press('a');
    } else if (t.vis !== false) I.down.a = true;
    const inc = !s.o.reflect && s.bolts.find(b => !b.mine && !b.dud && vdist(b.p, p.chest) < 4);
    if (inc && s.roll < -S.rollCoolS && (s.hp < s.maxHp * 0.7 || s.fired % 3 === 0)) { I.x = s.hand ? 1 : -1; I.press('b'); return; }
    const snack = s.hp < s.maxHp * 0.6 && s.drops[0];
    if (snack && flat(snack.p, p) < 12) { nav(g, s, snack.p, dt); return; }
    if (d > (s.o.reflect ? (s.dry > 6 ? 2 : 10) : 14) || !g.world.sees(p.chest, t.a.chest)) nav(g, s, t.a, dt);
  },
  end(g, s) {
    const p = g.player; if (p) { p.hold(s.held); if (s.kept) p.hold(s.kept.heldL, 'L'); p.pose(s.loop); if (s.rampage) p.feel(p.o.mood || null); }
    g.speedK = 1;
    for (const a of s.allies || []) if (a.data.armed) { a.hold(null); a.data.armed = false; }
    tidy(g, s);
  },
});
function tidy(g, s) {
  for (const f of s.foes) { f.a.strafe = false; if (f.a.alive) { f.a.stop(); if (f.actor) f.a.pose('idle'); } else if ((f.actor || s.o.keepBodies) && !f.a.gone && !f.a.act?.down && !['faint', 'lie'].includes(f.a.loop)) { f.a.pose('idle'); f.a.do('knock'); } }
  sweep(s, s.o.keepBodies);
}

// ------------------------------------------------------------ brawl
const MOVE_SFX = { slap: 'slap', punch: 'punch', kick: 'thump', shove: 'thud', bonk: 'bonk' };
export const brawl = activity({
  id: 'brawl', control: 'walk', buttons: { a: 'Bop', b: 'Dodge' }, stick: true, hint: 'Bop them. Dodge when they wind up, then bop back.',
  init(g, s, o) {
    Object.assign(s, { hp: o.hp || K.heroHp, cool: 0, roll: -1, chain: 0, chainT: 0, meter: 0, counter: 0, swing: 0 });
    s.kept = keep(g.player); s.moveset = o.moves || ['punch', 'slap', 'kick'];
    if (o.weapon) g.player.hold(o.weapon);
    waves(g, s, o, { foeHp: B.foeHp, held: null });
    fightCam(g, s, o, { dist: 5.4, pitch: 0.36, fov: 55 });
  },
  pick(g, s, I) {
    const p = g.player, dir = stickDir(g, I) || fwd(p), yaw = Math.atan2(dir.x, dir.z); let best = null, bs = 1e9;
    for (const f of s.foes) {
      if (!f.a.alive) continue; const d = flat(f.a, p); if (d > B.magnetM * (isTouch(I) ? 1.15 : 1)) continue;
      const sc = d + Math.abs(wrap(yawTo(p, f.a) - yaw)) * 1.5 - (f.open > 0 ? 2 : 0);
      if (sc < bs) { bs = sc; best = f; }
    }
    return best;
  },
  update(g, s, dt, I) {
    const p = g.player, o = s.o;
    s.cool -= dt; s.roll -= dt; s.chainT -= dt; s.counter -= dt; s.comboT -= dt; s.swing -= dt;
    if (s.chainT <= 0) s.chain = 0;
    const ready = s.meter >= B.specialNeed && o.special !== false;
    const wantC = ready ? (o.specialLabel || 'Haymaker') : undefined;
    if (g.activity.buttons.c !== wantC && !o.buttons?.c) { const b = { ...g.activity.buttons }; if (wantC) b.c = wantC; else delete b.c; g.activity.buttons = b; }

    if (use(I, 'b', s.roll < -B.dodgeCoolS, 0.15)) {
      s.roll = B.dodgeS; s.cool = Math.min(s.cool, 0.15); s.cancel = (s.cancel || 0) + 1;
      const threat = s.foes.find(f => f.a.alive && f.wind > 0 && flat(f.a, p) < 3.5);
      const back = threat ? { x: -(threat.a.z - p.z), z: threat.a.x - p.x } : { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) };
      dash(g, s, I, B.dodgeM, B.dodgeS * 0.75, back, 'dodge');
      if (threat && threat.wind < 0.45) { s.counter = B.counterS; threat.whiff = true; }
    }
    if (ready && use(I, 'c')) {
      s.meter = 0; s.cool = 0.5; strike(p, 'spin', 0.1, { len: 0.5 }); g.sfx('whoosh');
      later(s, 0.15, () => {
        g.fx('shockwave', { at: p, feet: true, scale: 0.6, color: 0xffc040 }); g.sfx('gong', { vol: 0.5 }); g.shake(FEEL.shakeHeavyK); stop(g, FEEL.stopHeavyS); cue(s, 'quake', { at: { x: p.x, y: p.y, z: p.z } });
        for (const f of alive(s)) if (flat(f.a, p) < B.specialRM) hurtFoe(g, s, f, (o.dmg || B.dmg) * 3, { big: true, push: 2, stun: 1.2 });
        s.style = (s.style || 0) + 2; say(g, s, 'special'); crowd(g, s, 'cheer', 0.4);
      });
    }
    if ((want(I, 'a', 0.25) || (I.down.a && s.cool < -0.12)) && s.cool <= 0 && s.roll <= 0.1) {
      I.take('a', 0.25);
      const t = this.pick(g, s, I), n = s.moveset.length, idx = s.chain % n, fin = n > 1 && idx === n - 1, mv = s.moveset[idx];
      const counter = s.counter > 0 && t;
      s.chain++; s.chainT = 0.9; s.cool = (o.gap || B.swingS) * (fin ? 1.35 : 1); s.swing = s.cool;
      strike(p, mv, B.hitAtS, { len: s.cool + 0.08 }); g.sfx('whoosh', { vol: 0.35, rate: 1 + idx * 0.1 });
      if (t) {
        p.face(t.a, true); const d = flat(t.a, p), gap = 1.05 + (t.a.r - 0.32);
        if (d > gap + 0.1 && SWITCH.magnetism) shove(g, s, p, clearTo(g, p, t.a.x - p.x, t.a.z - p.z, d - gap), B.hitAtS);
        const id = s.cancel;
        later(s, B.hitAtS, () => {
          if (!t.a.alive || id !== s.cancel) return;
          const big = fin || counter;
          g.sfx(MOVE_SFX[mv] || 'punch', { vol: 0.8, rate: big ? 0.85 : 1 + idx * 0.06 });
          g.fx('bonk', { at: t.a.head, scale: big ? 1.3 : 0.8 }); g.shake(big ? FEEL.shakeMidK : FEEL.shakeLightK); stop(g, big ? FEEL.stopMidS : FEEL.stopLightS);
          cue(s, 'bop', { at: t.a.chest, big, dir: vnorm(vsub(t.a.chest, p.chest)) });
          s.meter++; if (s.meter === B.specialNeed && o.special !== false) { g.sfx('powerUp', { vol: 0.4 }); if (!s.toldSp) { s.toldSp = 1; hint(g, s, 'Haymaker ready! Let it fly.', 3); } }
          if (counter) { s.counter = 0; s.style = (s.style || 0) + 1; g.rate('perfect', 0.3); say(g, s, 'counter'); }
          const dmg = (o.dmg || B.dmg) * (counter ? 1.8 : fin ? B.finishK : 1);
          if (!hurtFoe(g, s, t, dmg, { big, push: big ? 1.6 : 0.35, stun: big ? 0.9 : B.stunS, react: big ? 'bump' : 'hit' }) && big) { t.open = 0; g.fx('stars', { at: t.a.head, scale: 0.7 }); }
          say(g, s, 'hit');
        });
      } else { const d = stickDir(g, I) || fwd(p); shove(g, s, p, clearTo(g, p, d.x, d.z, 0.5), 0.1); }
    }

    let busy = s.foes.filter(f => f.a.alive && f.wind > 0).length; const cap = tokens(g, s, alive(s).length > 3 ? 2 : 1);
    let slot = 0; const count = alive(s).length;
    for (const f of s.foes) {
      if (!f.a.alive) continue;
      const a = f.a, d = flat(a, p); slot++; f.open = (f.open || 0) - dt; f.re -= dt;
      if (moving(s, a)) continue;
      if ((f.stun -= dt) > 0) { if (!(f.open > 0)) f.cd -= dt; continue; }
      if (a.loop === 'stagger') a.pose('idle');
      if (f.wind > 0) {
        f.wind -= dt; if (f.wind > 0.2) a.face(p);
        if (f.wind <= 0) {
          release(a, f.mv || 'punch'); busy--;
          shove(g, s, a, clearTo(g, a, Math.sin(a.yaw), Math.cos(a.yaw), 0.5), 0.12);
          if (d < B.reachM && s.roll <= 0 && !f.whiff) {
            g.sfx('punch'); g.fx('bonk', { at: p.head, scale: 0.8 }); knock(g, s, p, a, 0.6); s.chain = 0;
            flub(g, s, 'Dodge when the warning ring closes.');
            if (hurtHero(g, s, (o.foeDmg || B.foeDmg) * (f.role === 'heavy' ? 1.4 : 1))) return;
          } else {
            // overextended: a free opening, or a pratfall for the clumsy
            f.stun = f.whiff ? 1.1 : 0.6; f.open = f.stun;
            if (f.whiff || s.roll > -0.2) { s.counter = B.counterS; bonus(g, s, 75, 'dodge', 'good'); say(g, s, 'dodge'); g.fx('sweat', { at: a.head }); }
            if (f.R.trip) { a.do('bump'); g.sfx('boing', { vol: 0.4, at: a }); f.stun = f.open = 1.4; }
            else later(s, 0.25, () => { if (a.alive && f.stun > 0) a.pose('stagger'); });
          }
          f.whiff = false;
        }
        continue;
      }
      f.cd -= dt * g.diff.foe;
      const eager = f.cd <= 0.6 && busy < cap;
      if (f.still) { a.face(p); }
      else if (eager || count === 1) {
        if (d > 1.7) { a.strafe = false; if (!a.path || f.re <= 0) { f.re = 0.4; a.go(p, { near: 1.3, speed: (o.foeSpeed || B.foeMps) * g.diff.foe * (f.role === 'heavy' ? 0.8 : 1) }); } f.lost += dt; if (f.lost > 8) { f.lost = 0; const q = open(g, clearTo(g, p, a.x - p.x, a.z - p.z, 2.5)); a.place([q.x, q.y, q.z]); } }
        else { f.lost = 0; if (a.path) a.stop(); }
      } else {
        // wait for a turn, circling and heckling
        a.strafe = true; a.face(p);
        if (f.re <= 0) {
          f.re = g.rand.range(1, 1.8);
          const ang = yawTo(p, a) + f.side * 0.5, r = B.circleM + (slot % 2) * 0.8, q = { x: p.x + Math.sin(ang) * r, y: a.y, z: p.z + Math.cos(ang) * r };
          if (d > 7) { a.strafe = false; a.go(p, { near: B.circleM, speed: B.foeMps }); }
          else if (!g.world.blocked(q.x, q.z, 0.4, a.y) && g.world.clearWalk(a, q)) a.go([q.x, q.z], { speed: 1.6, direct: true });
          else f.side = -f.side;
          if (g.rand() < 0.25 && !a.act) a.do(g.rand.pick(['taunt', 'flex', 'point']), { upper: true });
        }
      }
      if (d < 2.3 && f.cd <= 0 && s.foes.filter(q => q.a.alive && q.wind > 0).length < cap) {
        if (a.path) a.stop(); a.face(p);
        f.wind = f.wind0 = (o.wind || B.foeWindS) * Math.max(0.8, win(g)) * (f.role === 'heavy' ? 1.25 : 1); f.cd = B.foeGapS * g.rand.range(0.7, 1.4); busy++;
        f.mv = f.role === 'heavy' ? 'kick' : g.rand.pick(o.foeMoves || ['punch', 'slap', 'shove']);
        windUp(a, f.mv, f.wind); mood(a, 'anger', 1);
        g.sfx('squeak', { vol: 0.25, rate: 0.7, at: a }); cue(s, 'charge', { a });
      }
    }
    drops(g, s, dt);
    const t = s.tgt = nearest(s, p);
    p.lookAt = t && flat(t.a, p) < 6 ? t.a : s.kept.look;
    s.marks = s.foes.filter(f => f.a.alive && (f.wind > 0 || !onScreen(g, f.a.chest))).map(f => ({ at: f.a, kind: f.wind > 0 ? 'warn' : 'foe', edge: true }));
    s.bars = [healthBar(o.hpLabel || p.name, s.hp / s.maxHp)];
    if (o.special !== false && s.total > 1) s.bars.push(hpBar(o.specialLabel || 'Haymaker', s.meter / B.specialNeed, '#ffc040'));
    s.count = `${s.kills}/${s.total}`;
    if (nextWave(g, s, dt)) return finale(g, s);
  },
  bot(g, s, I, dt) {
    const p = g.player, t = nearest(s, p); if (!t) return;
    const th = s.foes.find(f => f.a.alive && f.wind > 0 && f.wind < 0.25 && flat(f.a, p) < 3);
    if (th && s.roll < -B.dodgeCoolS) { I.press('b'); return; }
    if (s.meter >= B.specialNeed && flat(t.a, p) < 3) { I.press('c'); return; }
    if (flat(t.a, p) > 2.6) nav(g, s, t.a, dt); else if (s.cool <= 0) I.press('a');
  },
  end(g, s) { restore(s.kept, { loop: false }); tidy(g, s); },
});
