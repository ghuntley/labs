// The lobby gunfight: progressive destruction and contextual stunts layered over g.fight.
import { TUNE as T } from './tuning.js';
import { LOBBY as L } from './layout.js';
import { clamp, lerp, mix3, dist2, yawTo, sub, norm, madd, smooth, easeOut } from '../../core/util.js';
import { shoot, slay, safeCam, release, stop, handBack } from './common.js';
import { drawStunt } from './hud.js';

const PILLARS = L.pillarZ.flatMap((z, i) => ['pw' + i, 'pe' + i]);
const PANELS = [0, 1, 2].flatMap(i => ['ww' + i, 'we' + i]);

// Destruction state lives in prop.state (0..1) so the view can rebuild it at any time.
export function wear(g, id, v) { const p = g.props.get(id); if (p && v > p.state) p.set({ state: Math.min(1, v) }); }
export function preWreck(g, level, ids = []) {
  g.prop('wreck').set({ state: level });
  PILLARS.forEach((id, i) => { const row = i >> 1; wear(g, id, clamp(level * 1.7 - row * 0.2, 0, 1)); });
  PANELS.forEach((id, i) => wear(g, id, clamp(level * 1.5 - (2 - (i >> 1)) * 0.3, 0, 1)));
  for (const id of ids) wear(g, id, 1);
}
function chip(g, p, amount, from) {
  const h = g.rand.range(0.7, 2.6);
  let pt, n;
  if (p.kind === 'pillar') {
    const d = norm([from[0] - p.pos[0], 0, from[2] - p.pos[2]]);
    n = Math.abs(d[0]) > Math.abs(d[2]) ? [Math.sign(d[0]), 0, 0] : [0, 0, Math.sign(d[2])];
    const o = g.rand.range(-0.55, 0.55), r = L.pillarS / 2;
    pt = [p.pos[0] + n[0] * r + (n[0] ? 0 : o), h, p.pos[2] + n[2] * r + (n[2] ? 0 : o)];
  } else { n = [-Math.sign(p.pos[0]), 0, 0]; pt = [p.pos[0] + n[0] * 0.06, h, p.pos[2] + g.rand.range(-1.3, 1.3)]; }
  const before = p.state; wear(g, p.id, before + amount * T.chipWearK);
  g.fx('impact', { pos: pt, normal: n, dir: [-n[0], 0, -n[2]], surface: 'stone', scale: T.chipImpactScale });
  g.fx('debris', { pos: pt, normal: n, dir: n, surface: 'stone', scale: T.chipDebrisScale });
  if (g.rand() < 0.4) g.fx('dust', { pos: pt, normal: n, surface: 'stone', scale: T.chipDustScale });
  if (g.rand() < 0.5) g.sfx('impact_concrete', { pos: pt, vol: 0.5, rate: 0.9 + g.rand() * 0.2 });
  if (Math.floor(before * 3) !== Math.floor(p.state * 3)) {
    g.fx('debris', { pos: pt, normal: n, dir: n, surface: 'stone', scale: 1 }); g.fx('dust', { pos: [pt[0], 0.3, pt[2]], surface: 'stone', scale: 1.2 });
    g.sfx(p.state >= 1 ? 'wall_break' : 'debris', { pos: pt, vol: 0.8 });
  }
  return pt;
}

const STUNTS = {
  wallrun: { label: 'Wall run', call: 'WALL RUN', dur: 1.5 },
  cartwheel: { label: 'Cartwheel', call: 'CARTWHEEL', dur: 1.0 },
  slide: { label: 'Slide and fire', call: 'SLIDE', dur: 1.1 },
  dive: { label: 'Dive', call: 'DIVE', dur: 1.1 },
  kick: { label: 'Flying kick', call: 'FLYING KICK', dur: 0.9 },
};

const inHall = p => p[2] < L.gate - 1.5 && p[2] > L.z0 + 0.8 && Math.abs(p[0]) < L.x - 0.4;
const clearAt = (g, p) => inHall(p) && !g.world.collide([...p], 0.45);
function landing(g, from, to) {
  for (let k = 1; k > 0.3; k -= 0.15) { const p = mix3(from, to, k); p[1] = 0; if (clearAt(g, p) && g.world.clear([from[0], 1, from[2]], [p[0], 1, p[2]], 'walk')) return p; }
  return null;
}

// Pick the stunt that suits where the hero stands.
export function pickStunt(g, a, target, n = 0) {
  const p = [a.pos[0], 0, a.pos[2]], d = dist2(p, target.pos), dir = norm([target.pos[0] - p[0], 0, target.pos[2] - p[2]]);
  const side = [-dir[2], 0, dir[0]];
  if (d < 6.5 && d > 2) { const to = madd(target.pos, dir, -1.1); to[1] = 0; if (clearAt(g, to) && g.world.clear([p[0], 1, p[2]], [to[0], 1, to[2]], 'walk')) return { kind: 'kick', to }; }
  const ws = Math.sign(p[0]) || 1;
  if (Math.abs(p[0]) > L.pillarX + 1 && Math.abs(dir[2]) > 0.5) {
    const z1 = clamp(p[2] + Math.sign(dir[2]) * 6, L.z0 + 1.5, L.gate - 2), to = [ws * (L.x - 2.2), 0, z1];
    if (Math.abs(z1 - p[2]) > 3.5 && clearAt(g, to)) return { kind: 'wallrun', to, wall: ws };
  }
  const order = ['dive', 'cartwheel', 'slide', 'cartwheel'];
  for (let i = 0; i < 4; i++) {
    const kind = order[(n + i) % 4];
    for (const s of [n % 2 ? 1 : -1, n % 2 ? -1 : 1]) {
      const v = kind === 'cartwheel' ? madd(madd([0, 0, 0], side, s * 3.4), dir, 0.8) : kind === 'slide' ? madd(madd([0, 0, 0], dir, Math.min(4.5, d - 2)), side, s * 1.2) : madd(madd([0, 0, 0], side, s * 3), dir, 2.2);
      const to = landing(g, p, madd(p, v, 1));
      if (to && dist2(p, to) > 2) return { kind, to };
    }
  }
  return null;
}

// Perform a stunt. Resolves when control returns.
export async function stunt(g, a, target, plan, o = {}) {
  const S = STUNTS[plan.kind], from = [a.pos[0], 0, a.pos[2]], to = plan.to, dur = S.dur;
  const foes = (g.combat.enemies || []).filter(f => f !== target && dist2(f.pos, to) < T.stuntRangeM).sort((x, y) => dist2(x.pos, to) - dist2(y.pos, to));
  const victims = [target, ...foes].slice(0, plan.kind === 'kick' ? 1 : o.kills ?? T.stuntKills);
  const camSave = { ...(g.cam.followOpts || {}), yaw: g.cam.yaw, pitch: g.cam.pitch };
  const travel = yawTo(from, to), aimYaw = yawTo(from, target.pos);
  g.combat.interrupt?.(a);
  g.control('none'); a.mode = 'fixed'; a.crouch = false; a.invulnerable = true; if (a.f) a.f.inv = dur + 0.6;
  g.sfx('whoosh_heavy', { pos: from }); g.sfx('slow_in', { vol: 0.6 });
  const scale = g.quick ? 1 : T.stuntSlow + 0.15;
  if (!g.quick) g.slowmo(scale, 0, { now: true });
  const clip = { wallrun: null, cartwheel: 'cartwheel', slide: 'slide', dive: 'dive_shoot', kick: 'flying_kick' }[plan.kind];
  let side = 1;
  if (plan.kind === 'wallrun') {
    // Wall on the actor's left when travelling north along the west wall.
    const left = (plan.wall < 0) === (to[2] < from[2]);
    a.yaw = to[2] < from[2] ? Math.PI : 0; a.anim(left ? 'wall_run_l' : 'wall_run_r', { dur: dur * 0.7, root: false, hold: true });
  } else {
    a.yaw = plan.kind === 'cartwheel' || plan.kind === 'kick' ? travel : aimYaw;
    a.anim(clip, { dur: plan.kind === 'kick' ? dur * 1.4 : dur, root: false, hold: plan.kind !== 'kick' });
  }
  // Choose the open side for the camera.
  const mid = mix3(from, to, 0.5), perp = [Math.cos(travel), 0, -Math.sin(travel)];
  const room = s => g.world.raycast([mid[0], 1, mid[2]], [perp[0] * s, 0, perp[2] * s], 6, 'cam')?.t ?? 6;
  side = room(1) >= room(-1) ? 1 : -1;
  const fwd = [Math.sin(travel), 0, Math.cos(travel)];
  let u = 0;
  g.cam.drive((c) => {
    const look = [a.pos[0], a.pos[1] + (plan.kind === 'cartwheel' ? T.cartwheelLookM : 1.0), a.pos[2]];
    // A longer lens from further off, low to the floor; where a pillar is in the way it opens up to hold the same frame.
    const along = lerp(-0.6, 2.2, u), r = 5.2;
    let pos = [look[0] + perp[0] * side * r + fwd[0] * along, plan.kind === 'wallrun' ? 0.5 : plan.kind === 'slide' ? 0.35 : 0.75, look[2] + perp[2] * side * r + fwd[2] * along];
    if (plan.kind === 'wallrun') pos = [to[0] - plan.wall * 1.2, 0.4, to[2] + fwd[2] * 4.5];
    c.pos = safeCam(g, look, pos); c.look = look;
    const d = Math.hypot(c.pos[0] - look[0], c.pos[1] - look[1], c.pos[2] - look[2]);
    c.fov = clamp(2 * Math.atan(T.stuntFrameM / 2 / Math.max(0.5, d)) * 180 / Math.PI, 30, 58); c.roll = plan.kind === 'cartwheel' ? 0.08 * side * Math.sin(u * Math.PI) : 0;
  }, { blend: 0, subject: a });
  g.cam.aperture = 0.3; g.cam.focusOverride = undefined; g.cam.custom.rescue = { ride: true, keep: [a] };
  // A burst of stone around the take-off.
  const near = PILLARS.map(id => g.props.get(id)).filter(Boolean).sort((x, y) => dist2(x.pos, from) - dist2(y.pos, from))[0];
  if (near && dist2(near.pos, from) < 7) { chip(g, near, 0.12, from); chip(g, near, 0.08, to); }

  let shotT = 0.1, killed = 0, flipped = false;
  const hitAt = victims.map((_, i) => (plan.kind === 'kick' ? 0.95 : 0.45 + i * 0.3));
  await g.task((dt) => {
    u = Math.min(1, u + dt / (g.quick ? 0.1 : dur));
    const e = plan.kind === 'slide' ? easeOut(u) : u;
    const p = mix3(from, to, e);
    if (plan.kind === 'dive') p[1] = 0.7 * Math.sin(Math.PI * u);
    else if (plan.kind === 'kick') p[1] = 0.8 * Math.sin(Math.PI * Math.min(1, u * 0.8));
    else if (plan.kind === 'wallrun') {
      const wx = plan.wall * (L.x - 0.5);
      if (u < 0.7) { const k = u / 0.7; p[0] = lerp(from[0], wx, smooth(k * 4)); p[2] = lerp(from[2], to[2] - fwd[2] * 1.2, k); p[1] = 1.5 * Math.sin(Math.PI * Math.min(0.75, k * 0.75) ); }
      else {
        if (!flipped) { flipped = true; a.anim('backflip', { dur: dur * 0.3, root: false }); g.sfx('whoosh', { pos: p }); }
        const k = (u - 0.7) / 0.3; p[0] = lerp(wx, to[0], k); p[2] = lerp(to[2] - fwd[2] * 1.2, to[2], k); p[1] = 1.06 * (1 - k) + 0.8 * Math.sin(Math.PI * k);
      }
    }
    a.pos = p;
    if (plan.kind === 'slide' || plan.kind === 'dive') a.yaw = yawTo(p, (victims[Math.min(killed, victims.length - 1)] || target).pos) + (plan.kind === 'slide' ? (1 - easeOut(u * 2)) * Math.PI * 2 : 0);
    shotT -= dt;
    const v = victims[Math.min(killed, victims.length - 1)];
    if (plan.kind !== 'kick' && shotT <= 0 && v && a.held.handR) { shotT = 0.11; shoot(g, a, v.chest, { anim: false, up: plan.kind === 'slide' ? 0.6 : 1.1 }); }
    while (killed < victims.length && u >= hitAt[killed]) {
      const t = victims[killed++];
      if (t.alive) {
        g.fx(plan.kind === 'kick' ? 'hit_heavy' : 'blood_mist', { pos: t.chest, dir: norm(sub(t.chest, a.chest)) });
        if (plan.kind === 'kick') { g.sfx('kick_heavy', { pos: t.pos }); stop(g, T.hitStopHeavyMs); g.shake(T.shakeHeavy); }
        else { stop(g, T.hitStopLightMs); g.shake(T.shakeLight); }
        if (t.maxHp > 150 * T.foeHpMul && t.hp > T.stuntDamage * T.foeHpMul) g.combat.damage(t, T.stuntDamage * T.foeHpMul, a, { kind: 'bullet', execute: true });
        else slay(g, t, a, plan.kind === 'kick' ? 'launched' : killed % 2 ? 'death_spin' : 'death_back');
      }
    }
    return u >= 1;
  });
  a.pos = [...to]; a.mode = 'ground'; a.grounded = true; a.vel = [0, 0, 0]; a.speed = 0;
  a.stopAnim(); a.invulnerable = false; if (a.f) a.f.inv = 0.5;
  const next = g.combat.nearest?.(a, 30);
  a.yaw = next ? yawTo(a.pos, next.pos) : aimYaw;
  if (plan.kind === 'wallrun' || plan.kind === 'kick') { a.anim('land', { root: false }); g.fx('land_dust', { pos: a.pos }); g.sfx('land', { pos: a.pos }); }
  g.slowmo(1); g.sfx('slow_out', { vol: 0.5 });
  g.score(200 + killed * 50, 'stunt');
  g.control('walk');
  handBack(g, { ...camSave, target: undefined, yaw: a.yaw, pitch: -0.12 }, 0.35);
  return killed;
}

// Trinity's cartwheel along the wall, the film's demonstration.
export async function allyCartwheel(g, t) {
  if (!t || !g.combat.enc) return;
  const s = t.pos[0] < 0 ? -1 : 1, z = clamp(t.pos[2], L.z0 + 8, L.gate - 3), from = [s * (L.x - 1.6), 0, z], to = [s * (L.x - 1.6), 0, z - 4];
  if (t.f) { g.combat.interrupt?.(t); t.f.passive = true; }
  t.place(from, Math.PI); t.mode = 'fixed';
  t.anim('cartwheel', { dur: 0.9, root: false }); g.sfx('whoosh', { pos: from });
  const foe = g.combat.nearest?.(t, 30);
  let fired = 0;
  await g.tween(0.9, u => {
    t.pos = mix3(from, to, u);
    if (u > fired * 0.25) { fired++; const pt = [s * L.x, 1 + fired * 0.3, t.pos[2] + 1.2]; g.fx('debris', { pos: pt, normal: [-s, 0, 0], dir: [-s, 0, 0], surface: 'stone', scale: 0.6 }); g.fx('impact', { pos: pt, normal: [-s, 0, 0], surface: 'stone' }); }
  }, x => x);
  t.mode = 'ground';
  if (foe?.alive) { t.turn(foe, true); for (let i = 0; i < 4; i++) { shoot(g, t, foe.chest); await g.wait(0.1); } if (foe.alive && foe.maxHp < 150 * T.foeHpMul) slay(g, foe, t, 'death_spin'); }
  t.turn(null); if (t.f) t.f.passive = false;
}

// Keep the partner on a flank, level with or ahead of the hero, so she stays out of the camera lane.
function flank(g, a, t, st, dt) {
  const f = t?.f; if (!f || f.passive || !t.alive || !inHall(a.pos)) return;
  f.cover = null; f.coverT = 1;
  const yaw = g.cam.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), rx = -fz, rz = fx;
  const dx = t.pos[0] - a.pos[0], dz = t.pos[2] - a.pos[2], ahead = dx * fx + dz * fz, side = dx * rx + dz * rz;
  const crowded = Math.hypot(dx, dz) < 1.8 || (ahead < 0.5 && ahead > -6 && Math.abs(side) < 2) || Math.hypot(dx, dz) > 12;
  if ((st.t -= dt) > 0 && !(crowded && st.t < 1.5)) return;
  st.t = 2.5;
  if (!crowded && f.spot !== undefined && st.ok) { f.spot = null; return; }
  const s0 = side < 0 ? -1 : 1;
  for (const [s, w, d] of [[s0, 3.5, 1.5], [-s0, 3.5, 1.5], [s0, 2.5, 3], [-s0, 2.5, 3], [s0, 5, 0], [-s0, 5, 0]]) {
    const p = [a.pos[0] + rx * s * w + fx * d, 0, a.pos[2] + rz * s * w + fz * d];
    if (clearAt(g, p) && g.world.clear([t.pos[0], 1, t.pos[2]], [p[0], 1, p[2]], 'walk')) { f.spot = p; st.ok = true; return; }
  }
}

// Run a lobby fight with destruction and stunts.
export async function assault(g, spec, o = {}) {
  const a = g.player, wreck = g.prop('wreck'), lo = o.lo ?? 0, hi = o.hi ?? 1;
  const total = spec.waves.reduce((n, w) => n + w.foes.length, 0) || 1;
  const hud = g.screen({ kind: 'stunt', paint: drawStunt, ready: false, flash: 0, flashText: '', at: null, label: '', charge: 0 });
  const cool = T.stuntCooldownSec * (o.stunt ?? 1);
  let kills = 0, chipT = 0.5, cd = g.quick ? 0 : 2.5, busy = null, plan = null, target = null, n = o.seed || 0, scan = 0, taught = !!g.vars.stunts, prompt = null;
  const lane = { t: 0, ok: false };
  const offHit = g.on('propHit', e => { if (e.prop && (e.prop.kind === 'pillar' || e.prop.kind === 'panel')) { wear(g, e.prop.id, e.prop.state + (e.dmg || 10) / 900); if (g.rand() < 0.3 && e.point) g.fx('debris', { pos: e.point, dir: (e.dir || [0, 0, 1]).map(v => -v), surface: 'stone', scale: 0.4 }); } });
  const offKill = g.on('kill', e => {
    if (e.target === a || e.target.team !== 'foe') return;
    kills++;
    if (e.target.f?.def?.actor) e.target.f.def = { ...e.target.f.def, actor: undefined };   // let combat cull scripted extras too
    if (g.combat.pickups?.length > T.maxDrops) g.combat.pickups.splice(0, g.combat.pickups.length - T.maxDrops).forEach(p => { p.gone = true; });
    wreck.set({ state: Math.max(wreck.state, lerp(lo, hi, kills / total)) });
    g.fx('brass_rain', { pos: [a.pos[0], 0.4, a.pos[2]], scale: 0.4 });
    cd -= T.stuntKillRefundSec;
  });
  const clear = () => { hud.ready = false; plan = target = null; if (prompt && g.ui.prompt === prompt) g.ui.prompt = null; prompt = null; };
  // On touch the stunt button stays in the layout for the whole fight: adding it with the prompt
  // would rebuild the buttons and drop a held trigger.
  let pads = null, named = null;
  const unpin = () => { if (pads && g.ui.touch === pads) g.ui.touch = null; if (named && g.ui.labels === named) g.ui.labels = null; pads = named = null; };
  const pinPads = () => {
    if (o.noStunts) return;
    if (!named || g.ui.labels !== named) named = g.ui.labels = { special: 'Stunt' };
    if (g.input.device !== 'touch') { if (pads && g.ui.touch === pads) g.ui.touch = null; pads = null; return; }
    const base = g.combat.hud?.touch; if (!base || (pads && g.ui.touch === pads)) return;
    const list = base.filter(k => k !== 'special');
    // Heavy stays: with a gun in hand it also counters and finishes.
    for (const k of ['aim', 'jump', 'counter', 'reload']) if (list.length > 7) { const i = list.indexOf(k); if (i >= 0) list.splice(i, 1); }
    list.splice(Math.min(2, list.length), 0, 'special');
    pads = g.ui.touch = list.slice(0, 8);
  };
  // An armed gamepad player toggles bullet time with the special button, so stunts move to the stick click.
  const stuntKey = () => (g.input.device === 'pad' && g.combat.hud?.armed && g.can('focus') ? 'lock' : 'special');
  const tick = g.every((dt, rdt) => {
    hud.flash = Math.max(0, hud.flash - rdt);
    if (g.combat.enc) pinPads();
    if (!g.combat.enc || busy) return;
    const foes = g.combat.enemies;
    for (const al of spec.allies || []) flank(g, a, g.actor(al.actor), lane, dt);
    // Stray fire chews the stone around the fighters.
    chipT -= dt;
    if (chipT <= 0 && foes.length) {
      chipT = T.chipEverySec * g.rand.range(0.6, 1.5);
      const f = g.rand.pick(foes), around = g.rand() < 0.55 ? a : f, src = around === a ? f : a;
      const cands = [...PILLARS, ...PANELS].map(id => g.props.get(id)).filter(p => p && dist2(p.pos, around.pos) < 6.5);
      if (cands.length) chip(g, g.rand.pick(cands), T.chipDamage / 260, src.pos);
      if (g.rand() < 0.15) g.fx('brass_rain', { pos: [around.pos[0], 1, around.pos[2]], scale: 0.3 });
    }
    if (o.noStunts || !g.free || !a.alive) { clear(); return; }
    cd -= dt; hud.charge = clamp(1 - cd / cool, 0, 1);
    if (cd > 0) return;
    scan -= rdt;
    if (scan <= 0 || (target && !target.alive)) {
      scan = 0.25;
      const c = foes.filter(f => dist2(f.pos, a.pos) < T.stuntRangeM && g.world.clear(a.eye, f.chest)).sort((x, y) => dist2(x.pos, a.pos) - dist2(y.pos, a.pos))[0];
      const pl = c && a.grounded && inHall(a.pos) ? pickStunt(g, a, c, n) : null;
      if (!pl) { clear(); return; }
      plan = pl; target = c;
      if (!prompt || prompt.label !== STUNTS[pl.kind].label || prompt.action !== stuntKey()) { prompt = { action: stuntKey(), label: STUNTS[pl.kind].label }; g.ui.prompt = prompt; }
      hud.ready = true; hud.label = prompt.label;
      if (!taught) { taught = true; g.hint(`Press {${prompt.action}} for a stunt. Each one clears nearby soldiers and keeps you untouchable.`, 6); }
    }
    if (target) hud.at = target.chest;
    if (plan && (g.input.consume(prompt?.action || 'special') || (g.auto && scan > 0.2))) {
      const pl = plan, tg = target; clear(); n++; g.vars.stunts = (g.vars.stunts || 0) + 1;
      hud.flash = 1.2; hud.flashText = STUNTS[pl.kind].call;
      busy = stunt(g, a, tg, pl).then(() => { busy = null; cd = cool; });
    }
  });
  const harden = f => {
    const acc = T.foeAccuracy[f.type];
    return acc ? { acc, gap: T.foeBurstGapSec, cover: T.foeCover, wait: T.foeFirstShotSec, ...(f.type === 'heavy' ? { dmgMul: T.heavyDamageMul } : {}), ...f } : { dmgMul: 1.4, ...f };
  };
  const waves = spec.waves.map(w => ({ ...w, foes: w.foes.map(harden) }));
  await g.fight({ checkpoint: true, healOnWave: T.healPerWave, alliesKill: true, foeHp: T.foeHpMul, damageTaken: (T.foeDamageMul[g.difficulty] ?? 1.5) * (o.heat ?? 1), rangedTokens: T.foeShooters[g.difficulty] ?? 3, maxCorpses: 8, ...spec, waves });
  tick(); offHit(); offKill(); clear();
  unpin();
  if (busy) await busy;
  g.screen(null); wreck.set({ state: hi });
  for (const al of spec.allies || []) release(g, g.actor(al.actor));
}
