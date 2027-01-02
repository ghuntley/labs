// Shared staging helpers for the rescue chapters. Pure simulation code.
import { clamp, damp, dist, dist2, lerp, mix3, local, yawTo, norm, sub, add, madd, smooth, easeOut, easeInOut, wrap } from '../../core/util.js';
import { TUNE } from './tuning.js';
import { B212 } from './layout.js';
import * as FR from './framing.js';
import { GRIP, OVER, INJECT } from './pairs.js';
import { lightHint, lightFor } from './coverage.js';
import { VISITS } from './looks.js';
export { single, two, insert, place, track, converse, eyesOf, lightFor } from './coverage.js';

export const narrow = FR.narrow;
export { clamp, damp, dist, dist2, lerp, mix3, local, yawTo, norm, sub, add, madd, smooth, easeOut, easeInOut, wrap, TUNE };

// ------------------------------------------------------------ loadout
export const LOADOUTS = {
  dual_smg: { weapon: 'dual_smg', ammo: 640, label: 'Twin machine pistols', blurb: 'A storm of fire. Shreds stone and crowds.' },
  rifle: { weapon: 'rifle', ammo: 360, perks: { gun: 1.1, reload: 0.85 }, label: 'Assault rifle', blurb: 'Reach and punch down the length of the hall.' },
  shotgun: { weapon: 'shotgun', ammo: 96, perks: { gun: 1.3, reload: 0.8 }, label: 'Combat shotgun', blurb: 'Brutal up close. Fight from pillar to pillar.' },
};
export const EDGES = {
  vest: { label: 'Layered vest', blurb: '+40% health', hp: 140 },
  focus: { label: 'Clear mind', blurb: 'Stunts recharge twice as fast', stunt: 0.5 },
  boots: { label: 'Light rig', blurb: 'Move 12% faster', speed: 1.12 },
};
// Facts that travel from one chapter to the next ride in g.carry.rescue. g.vars mirrors them
// within a chapter, and every reader supplies a default for cold starts.
export function remember(g, key, value) {
  g.vars[key] = value;
  if (g.carry) g.carry.rescue = { ...(g.carry.rescue || {}), [key]: value };
  return value;
}
export const recall = (g, key, fallback = null) => g.vars[key] ?? g.carry?.rescue?.[key] ?? fallback;
export function forget(g) { if (g.carry) delete g.carry.rescue; }

export function setLoadout(g, loadout, edge) {
  if (loadout) remember(g, 'loadout', loadout);
  if (edge) remember(g, 'edge', edge);
}
export const hasLoadout = g => !!LOADOUTS[recall(g, 'loadout')];
export function loadout(g) {
  const id = hasLoadout(g) ? recall(g, 'loadout') : 'dual_smg', l = LOADOUTS[id];
  const eid = EDGES[recall(g, 'edge')] ? recall(g, 'edge') : 'vest', e = EDGES[eid];
  return { ...l, id, edgeId: eid, edge: e, hp: e.hp || 100, speed: e.speed || 1, stunt: e.stunt || 1 };
}

// ------------------------------------------------------------ flow helpers
export const q = (g, s) => (g.quick ? Math.min(s, 0.1) : s);
export const pause = (g, s) => g.wait(q(g, s));
export const forgive = g => TUNE.difficultyScale[g.difficulty] ?? 1;

// Cutscene that hands back the gameplay framing in use when it ends (a hero spawned mid-scene included).
export async function scene(g, fn, o = {}) {
  await g.scene(fn, { keepCamera: true });
  g.cam.handheld = 0;
  if (o.keepCamera) return;
  if (!g.player) return;
  handBack(g, { ...(g.cam.followOpts || {}), target: undefined, ...(o.cam || {}) }, o.blend ?? TUNE.camBlendSec);
}
// Return to the follow camera. Blending across the subject sweeps the lens through their head, so cut instead.
export function handBack(g, fo, blend = TUNE.camBlendSec) {
  const a = g.player, yaw = fo.yaw ?? a.yaw, to = local(a.pos, yaw, fo.shoulder ?? 0.4, fo.height ?? 1.6, -(fo.dist ?? 3.2));
  const from = g.cam.pos, seg = sub(to, from), l2 = seg[0] ** 2 + seg[1] ** 2 + seg[2] ** 2 || 1, c = sub(a.chest, from);
  const u = clamp((c[0] * seg[0] + c[1] * seg[1] + c[2] * seg[2]) / l2, 0, 1), near = Math.hypot(c[0] - seg[0] * u, c[2] - seg[2] * u);
  g.cam.follow({ ...fo, blend: near < 1.1 || l2 > 64 ? 0 : blend });
}

// Voiced lines can run longer than their estimate. Let whatever is being said finish before cutting away,
// less `spare` seconds that the action in between will cover anyway.
const pending = new WeakMap();
const speaking = g => (g.line && g.lines[g.line.id] ? g.line : null);
const queued = g => { const p = pending.get(g); return p && p.gen === g.gen && !p.over ? p : null; };
export const unheard = g => { const L = speaking(g); return L ? Math.max(0, L.dur - L.t) : 0; };
export async function heard(g, spare = 0) {
  if (g.skipping || g.quick) return;
  const busy = () => !g.skipping && (queued(g) || unheard(g) > spare);
  if (busy()) await g.until(() => !busy(), TUNE.heardMaxSec);
}

// Hard cut to another set, as the film intercuts.
export async function cut(g, set, o = {}) {
  await heard(g);
  if (o.fade) await g.fadeOut(o.fade);
  g.endLine();
  g.shotLight = null; g.gradeTrim = null;
  await g.stage(set, { fadeIn: o.fade || 0.2, ...o });
  arrive(g);
}
// Light and grade for the set just entered.
function arrive(g) { lightFor(g, null); g.gradeTrim = VISITS[g.setId]?.grade || null; operator(g); }
// View-side help for composed shots. Hooks end with the beat and with each change of set.
let crewView = null;
function operator(g) {
  if (!g.keepEvents) return;
  g.view(V => {
    let run = crewView?.(V);
    if (!run) { const p = import('./view/operator.js').then(m => { crewView = m.operate; run = crewView(V); }).catch(e => console.error(e)).finally(() => V.pending.delete(p)); V.pending.add(p); }
    return (dt, rdt, g2) => run?.(dt, rdt, g2);
  });
}
// Every beat of a rescue chapter starts with framing that adapts to the screen.
export function chapter(def) {
  return { ...def, beats: def.beats.map(b => ({ ...b, async run(g) { FR.install(g, headOf); arrive(g); await b.run(g); await heard(g); } })) };
}
// Pick the portrait version of a value on tall screens.
export const tallOr = (g, tall, wide) => (FR.narrow(g) > 0.4 ? tall : wide);
const note = (g, o) => {
  if (!o.keep && !o.fixed && o.focus === undefined && o.lens === undefined && !o.ride) return;
  FR.mark(g, { keep: o.keep, fixed: o.fixed, focus: o.focus, lens: o.lens, ride: o.ride, on: o.on });
  g.cam.rescuePull?.();   // the shot was set before it was marked
};
// Whom a shot is about, for the renderer's shot lighting.
const subjectOf = o => o.subject ?? (o.focus?.pos && o.focus.cast ? o.focus : o.keep?.find?.(k => k?.cast));

// A shot that starts moving and does not block.
export const cam = (g, pos, look, o = {}) => { const { keep, fixed, focus, lens, on, ...rest } = o; const p = g.cam.shot({ pos, look, fov: 40, ...rest, light: lightHint(g, o.light), subject: subjectOf(o) }); note(g, { keep, fixed, focus, lens, on }); return p; };
// Slow push toward the subject.
export function push(g, pos, look, o = {}) {
  const L = g.cam.pt(look), k = o.k ?? 0.12;
  g.cam.shot({ pos, look: o.track ? look : L, fov: o.fov ?? 38, dur: o.dur ?? 5, linear: true, to: { pos: o.to || mix3(pos, L, k), look: o.look2, fov: o.fov2, roll: o.roll2 }, aperture: o.aperture ?? 0.5, roll: o.roll, light: lightHint(g, o.light), subject: subjectOf(o) });
  note(g, o);
}

// Speak lines with hand-picked coverage: [[id, fn?], ...]
export async function cover(g, list, o = {}) {
  for (const it of list) {
    if (typeof it === 'function') { await it(g); continue; }
    if (typeof it === 'number') { await pause(g, it); continue; }
    const [id, f, so] = Array.isArray(it) ? it : [it];
    if (f) await f(g);
    await g.say(id, { gap: g.quick ? 0 : o.gap ?? 0.2, ...(so || {}) });
  }
}

// ------------------------------------------------------------ actors
export function seat(g, id, cast, at, pose = 'sit', o = {}) {
  const a = g.spawn(id, cast, at, { mode: 'fixed', base: pose, ...o });
  return a;
}
export const captive = (g, o = {}) => {
  const m = seat(g, 'morpheus', 'morpheus:captive', 'chair', 'sit_bound', o);
  m.effect('sweat', 0.8); m.emote('pain', 0.5); return m;
};

// Lean the torso forward. The animator has no lean of its own; an unarmed aim bends the spine.
export function lean(a, rad) {
  if (rad) { a.aim = { yaw: 0, pitch: -rad, w: 1, rel: true }; a.data.gestures = a.data.fidget = false; }
  else { a.aim = null; delete a.data.gestures; delete a.data.fidget; }
  return a;
}
// Smith on his feet over the seated prisoner, both hands on his head (posed in view/pairs.js). `gripHead(a)` lets go.
export function gripHead(a, m) {
  if (!m) {
    if (a.data.pair?.kind === 'grip') { delete a.data.pair; a.mode = 'ground'; lean(a, 0); }
    return a;
  }
  const p = m.at(...GRIP.stand);
  a.mode = 'fixed'; a.place([p[0], p[1], p[2], yawTo(p, m.pos)]); a.pose('idle');
  lean(a, 0.9);   // seen only where the posed grip cannot run
  a.data.pair = { kind: 'grip', with: m.id, t: 0, clock: true };
  return a;
}

// Other posed moments at the prisoner's chair: 'over' (speaking beside his ear) and 'inject'. `attend(a)` lets go.
export function attend(a, kind, m) {
  if (!m) { if (a.data.pair) { delete a.data.pair; a.mode = 'ground'; lean(a, 0); } return a; }
  const p = m.at(...(kind === 'over' ? OVER : INJECT).stand);
  a.mode = 'fixed'; a.stop(); a.place([p[0], p[1], p[2], kind === 'over' ? yawTo(p, m.at(...OVER.look)) : yawTo(p, m.at(...INJECT.neck))]); a.pose('idle');
  lean(a, 0.7);
  a.data.pair = { kind, with: m.id, t: 0, clock: true };
  return a;
}

// Head position for an actor in any pose, measured from the animation library.
const HEADS = { sit_brace: [0.86, -0.18], sit_floor: [0.85, 0.03], kneel: [1.3, 0.12], kneel_both: [1.19, 0.13], sit_bound: [1.3, 0.12], sit: [1.3, -0.03], sit_drive: [1.3, 0.02],
  operate: [1.68, 0.16], crouch_idle: [1.24, 0.3], down: [0.24, -0.74], dead_back: [0.24, -0.74], dead_front: [0.22, 0.72], hang: [1.72, 0] };
export function headOf(a) {
  if (a.data.pair?.kind === 'grip') { const m = a.g?.actor?.(a.data.pair.with); if (m) return m.at(...GRIP.smith); }
  if (a.data.pair?.kind === 'over') { const m = a.g?.actor?.(a.data.pair.with); if (m) return m.at(...OVER.smith); }
  if (a.act?.hold && a.act.t > a.act.dur * 0.6 && /death|knockdown|collapse|launched/.test(a.act.clip)) return a.at(0, 0.25, a.act.clip === 'death_front' ? 0.7 : -0.7);
  const k = a.height / 1.8;
  if (a.base === 'lie_chair') return a.at(0, (a.data.seat ?? 0.6) + 0.48 * k, -0.66 * k);
  const h = HEADS[a.base] || (a.crouch ? HEADS.crouch_idle : a.base.startsWith('sit') ? HEADS.sit : null);
  if (h) return a.at(0, h[0] * k + (a.base.startsWith('sit') && a.data.seat ? a.data.seat - 0.45 : 0), h[1] * k);
  return a.eye;
}
// Close framing that respects seated and lying poses. ang is relative to the actor's facing.
// When a wall crowds the lens the camera swings to the nearest clear angle.
export function face(g, a, o = {}) {
  const h = headOf(a), d = o.d ?? 1.1, base = o.yaw ?? a.yaw, ang = o.ang ?? 0.35, up = o.up ?? 0.03;
  const look = [h[0], h[1] + (o.dy ?? -0.05), h[2]];
  const at = yaw => [h[0] + Math.sin(yaw) * d, h[1] + up, h[2] + Math.cos(yaw) * d];
  const room = yaw => { const dir = sub(at(yaw), look), l = Math.hypot(...dir), hit = g.world.raycast(look, norm(dir), l + 0.1, 'cam'); return hit ? Math.max(0, hit.t - 0.15) / l : 1; };
  let yaw = base + ang, k = 1;
  if (!o.noclip && (k = room(yaw)) < 0.85) {
    for (const t of [-ang, ang * 0.4, -ang * 0.4, ang + 0.5, -ang - 0.5, ang + 1, -ang - 1, 1.6, -1.6, 2.2, -2.2]) {
      const r = room(base + t); if (r > k + 0.05) { k = r; yaw = base + t; } if (r >= 0.95) break;
    }
  }
  const pos = k < 1 ? mix3(look, at(yaw), Math.max(k, 0.5 / d)) : at(yaw);
  // Choices stack along the bottom edge, so lift the face clear of them.
  if (o.lift) look[1] -= o.lift * d * (1 + FR.narrow(g) * 0.6);
  push(g, pos, look, { fov: (o.fov ?? 32) / Math.max(0.75, Math.min(1, k * 1.1)), k: o.k ?? 0.08, dur: o.dur ?? 5, aperture: o.aperture ?? 0.6, roll: o.roll });
}
// Three-quarter view of someone lying in a jack chair, from the foot side so the face reads upright.
export function reclined(g, a, o = {}) {
  const h = headOf(a), s = o.side ?? 1, d = o.d ?? 1;
  push(g, local(h, a.yaw, s * 0.55 * d, 0.62 * d, 0.85 * d), local(h, a.yaw, 0, -0.06, 0.08 * d), { fov: o.fov ?? 32, k: o.k ?? 0.08, dur: o.dur ?? 4, aperture: 0.6 });
}

export function fall(g, a, clip = 'death_back') {
  a.stop(); a.alive = false; a.hp = 0; a.look(null); a.aim = null;
  if (a.mode === 'fixed') a.mode = 'ground';
  a.pose('idle'); a.anim(clip, { hold: true });
  g.after(0.7, () => g.sfx('body_fall', { pos: a.pos }));
}
export function corpse(g, id, cast, at, o = {}) {
  const a = g.spawn(id, cast, at, { base: o.front ? 'dead_front' : 'dead_back', solid: false, ...o });
  a.alive = false; a.hp = 0; return a;
}

// Scripted gunfire from an actor toward a point.
export function shoot(g, a, to, o = {}) {
  const w = o.weapon || a.held.handR || 'pistol';
  const from = a.at(0.2, o.up ?? 1.42, 0.55), tgt = Array.isArray(to) ? to : g.actor(to).chest, dir = norm(sub(tgt, from));
  g.fx('muzzle', { pos: from, dir, weapon: w });
  g.fx('tracer', { pos: from, to: tgt, weapon: w });
  if (o.shell !== false) g.fx('shell', { pos: from, dir: a.at(1, 0.5, 0).map((v, i) => v - a.pos[i]), weapon: w });
  g.sfx(['pistol', 'deagle', 'smg', 'rifle', 'shotgun', 'minigun'].includes(w) ? w : 'pistol', { pos: from, vol: o.vol ?? 0.8, rate: 0.95 + g.rand() * 0.1 });
  if (o.anim !== false) a.anim(w === 'rifle' || w === 'shotgun' ? 'rifle_fire' : w === 'smg' ? 'smg_fire' : a.held.handL ? 'dual_fire' : 'pistol_fire', { upper: true, fade: 0.05 });
  if (o.impact) g.fx('impact', { pos: tgt, normal: dir.map(v => -v), dir, surface: o.impact });
}
export async function burst(g, a, to, n = 5, gap = 0.1, o = {}) {
  for (let i = 0; i < n; i++) {
    if (a.removed || !a.alive) return;
    const t = Array.isArray(to) ? to : [...g.actor(to).chest];
    const s = o.spread ?? 0.4;
    shoot(g, a, [t[0] + g.rand.range(-s, s), t[1] + g.rand.range(-s, s), t[2] + g.rand.range(-s, s)], o);
    await g.wait(gap);
  }
}
export function arm(a, w) {
  a.weapon = w; a.hold(null, 'handR'); a.hold(null, 'handL');
  if (!w || w === 'fists') return a;
  const m = w.replace('dual_', ''); a.hold(m, 'handR'); if (w.startsWith('dual_')) a.hold(m, 'handL');
  return a;
}

// A bystander becomes an Agent (or back). Returns the new actor.
export async function morph(g, from, id, cast, o = {}) {
  const pos = [...from.pos], yaw = from.yaw, dur = q(g, o.dur ?? 1.2);
  g.fx('agent_morph', { actor: from, pos: [...from.chest], dur }); g.sfx('morph', { pos });
  const base = from.base, mode = from.mode;
  await g.tween(dur * 0.5, u => from.effect('morph', u));
  from.remove();
  const a = g.spawn(id, cast, [...pos, yaw], { mode, base, ...(o.spawn || {}) });
  a.effect('morph', 1);
  await g.tween(dur * 0.5, u => a.effect('morph', 1 - u));
  a.effect('morph', 0);
  return a;
}

// ------------------------------------------------------------ the ship
export const TANK = 'tank:burned';
export const SHROUDS = [[-3.3, -6.9, 1.57], [-3.5, -6.0, 1.62], [-5.9, -5.6, 0.78]];
export function ship(g, o = {}) {
  const out = {};
  out.morpheus = seat(g, 'morpheus', 'morpheus:ship', 'chair1', 'lie_chair');
  out.morpheus.emote('pain', 0.6).effect('sweat', 1);
  if (o.jacked) {
    out.neo = seat(g, 'neo', 'neo:ship', 'chair0', 'lie_chair'); out.neo.emote('sleep');
    out.trinity = seat(g, 'trinity', 'trinity:ship', 'chair2', 'lie_chair'); out.trinity.emote('sleep');
  }
  // Sheet-covered crew.
  SHROUDS.forEach(([x, z, yaw], i) => g.addProp('shroud' + i, { kind: 'shroud', model: 'rescue-kit', pos: [x, 0, z], yaw, size: [0.7, 0.3, 1.9], data: { i } }));
  return out;
}
// Spot beside a jack chair: r metres to its right, f forward.
export function beside(g, chair, r, f, lookAt = true) {
  const c = g.anchor(chair), p = local(c, c[3], r, 0, f);
  return [p[0], 0, p[2], lookAt ? yawTo(p, local(c, c[3], 0, 0, -0.4)) : c[3]];
}
export const SHIPCAM = { dist: 2.6, shoulder: 0.4, height: 1.5 };

// ------------------------------------------------------------ helicopter rig
// Transform a point in the helicopter's frame to world space (YXZ order, as the view applies it).
export function heliPoint(h, p) {
  const [rx, ry, rz] = h.rot;
  let [x, y, z] = p;
  let c = Math.cos(rz), s = Math.sin(rz); [x, y] = [x * c - y * s, x * s + y * c];
  c = Math.cos(rx); s = Math.sin(rx); [y, z] = [y * c - z * s, y * s + z * c];
  c = Math.cos(ry); s = Math.sin(ry); [x, z] = [x * c + z * s, -x * s + z * c];
  return [h.pos[0] + x, h.pos[1] + y, h.pos[2] + z];
}
// Keep an actor attached to a seat or station on the helicopter. hands() may return IK targets in its frame.
export function mount(g, a, h, p, yaw = 0, hands) {
  a.mode = 'fixed'; a.stop();
  const f = () => {
    a.pos = heliPoint(h, p); a.yaw = h.rot[1] + yaw; a.pitch = h.rot[0] * Math.cos(yaw) + h.rot[2] * Math.sin(yaw); a.roll = h.rot[2] * Math.cos(yaw) - h.rot[0] * Math.sin(yaw);
    if (hands) { const k = hands(); a.ik = k ? { handL: heliPoint(h, k[0]), handR: heliPoint(h, k[1]) } : {}; }
  };
  f(); const off = g.every(f), riders = (h.riders ||= new Set()); riders.add(f);
  return () => { off(); riders.delete(f); if (hands) a.ik = {}; };
}
// An extra clip from the animation library when it exists.
export const clipOr = (g, extra, fallback) => (g.env?.clips?.[extra] ? extra : fallback);
export const pilotHands = (p = B212.pilot) => () => [[p[0] + 0.3, p[1] + 0.53, p[2] + 0.23], [p[0], p[1] + 0.7, p[2] + 0.4]];
export function seatPilot(g, a, h) { a.data.seat = B212.seat; a.data.gestures = false; a.hands = { L: 'grip', R: 'grip' }; return mount(g, a, h, B212.pilot, 0, pilotHands()); }
// Point in the door gun's frame (x left, y up, z along the barrels) to the aircraft frame.
export function gunPoint(h, p) {
  const y = h.data.gunYaw || 0, t = h.data.gunPitch || 0;
  const py = p[1] * Math.cos(t) + p[2] * Math.sin(t), pz = p[2] * Math.cos(t) - p[1] * Math.sin(t);
  // gun forward is -X at yaw 0; gun left is +Z
  const fx = -Math.cos(y), fz = Math.sin(y), lx = fz, lz = -fx;
  return [B212.gun[0] + lx * p[0] + fx * pz, B212.gun[1] + py, B212.gun[2] + lz * p[0] + fz * pz];
}
export function crew(g, h, o = {}) {
  const t = seat(g, 'trinity', 'trinity:assault', h.pos, 'sit_drive');
  t.glasses = false;
  seatPilot(g, t, h);
  let n = null;
  if (o.neo !== false) {
    n = g.hero('neo:black', h.pos, { control: 'none', mode: 'fixed' });
    n.mode = 'fixed'; n.glasses = false; n.pose('sit'); n.data.seat = B212.seat; n.data.gestures = false; n.data.onGun = true;
    n.hands = { L: 'grip', R: 'grip' };
    const [w, up, back] = B212.grip;
    n.data.unmount = mount(g, n, h, B212.gunner, -Math.PI / 2, () => (n.data.onGun ? [gunPoint(h, [w, up, -back]), gunPoint(h, [-w, up, -back])] : null));
  }
  return { trinity: t, neo: n };
}

// ------------------------------------------------------------ input helpers for activities
export const FIRE = ['attack', 'jump', 'interact'];
export const pressed = (inp, list = FIRE) => { let hit = false; for (const a of list) if (inp.consume(a)) hit = true; return hit; };
export const held = (inp, list = FIRE) => list.some(a => inp.down[a]);
// Bot helper: tap at a steady rate.
export function botTap(s, inp, a = 'interact', hz = 8) { const k = Math.floor(s.t * hz); if (k !== s._tap) { s._tap = k; inp.tap(a); } }

// Background chatter that never blocks play.
export function chatter(g, ids, gap = 0.3) {
  const p = { gen: g.gen, over: false }; pending.set(g, p);
  g.bg(async () => {
    for (const id of ids) { if (typeof id === 'number') await pause(g, id); else { if (id === ids.at(-1)) p.over = true; await g.say(id, { gap: g.quick ? 0 : gap }); } }
    p.over = true;
  });
}

// Optional examinations available while another objective runs.
export function examine(g, map) {
  const left = { ...map }; let busy = false, shown = null;
  const stop = g.every(() => {
    if (!g.free || busy) return;
    let best = null, bd = 2.2;
    for (const k in left) { const d = dist2(g.player.pos, g.where(left[k].at).pos); if (d < (left[k].r || bd) && d <= bd + 1) { bd = d; best = k; } }
    if (best && (!g.ui.prompt || g.ui.prompt === shown)) {
      shown = g.ui.prompt = { action: 'interact', label: left[best].label };
      if (g.input.consume('interact')) {
        const it = left[best]; delete left[best]; busy = true; g.ui.prompt = shown = null; g.sfx('ui_ok');
        g.stats.secrets++; g.score(50, 'examine');
        g.bg(async () => { await it.run(g); busy = false; });
      }
    } else if (!best && shown && g.ui.prompt === shown) g.ui.prompt = shown = null;
  });
  return () => { stop(); if (shown && g.ui.prompt === shown) g.ui.prompt = null; };
}

// ------------------------------------------------------------ combat glue
// Hand an actor back from combat to scripting.
export function release(g, a) {
  if (!a) return a;
  if (g.combat?.dismiss && a !== g.player) g.combat.dismiss(a);
  else if (a !== g.player) { a.ctrl = null; if (g.combat?.fighters) g.combat.fighters = g.combat.fighters.filter(f => f !== a); }
  a.aim = null; a.crouch = false; a.timeScale = 1; return a;
}
// Scripted kill that still counts for combat when the target is a fighter.
export function slay(g, a, src, clip) {
  if (!a || !a.alive) return;
  a.hpFloor = 0; if (a.f) a.f.inv = 0;
  if (a.f && g.combat) { g.combat.kill(a, src, { kind: 'bullet', clip, execute: true }); if (clip && a.act?.clip !== clip) a.anim(clip, { hold: true }); }
  else fall(g, a, clip);
}
export function hurt(g, v = 0.5) { g.post.damage = Math.max(g.post.damage, v); g.postTarget.damage = 0; g.shake(TUNE.shakeLight + v * 0.3); }
export const slow = (g, scale, sec) => { if (!g.quick) g.slowmo(scale, sec); };
export const stop = (g, ms) => { if (!g.quick && !g.skipping) g.freeze(ms / 1000); };
// One foe per anchor.
export const squad = (type, at, o = {}) => at.map(a => ({ type, at: a, ...o }));

// Keep a driven camera out of walls.
export function safeCam(g, look, pos, pad = 0.2) {
  const d = sub(pos, look), l = Math.hypot(...d); if (l < 1e-3) return pos;
  const n = [d[0] / l, d[1] / l, d[2] / l], hit = g.world.raycast(look, n, l + pad, 'cam');
  return hit ? madd(look, n, Math.max(0.4, hit.t - pad)) : pos;
}
// Camera that rides with a moving subject. fn() -> {pos, look, fov, roll}
export function ride(g, fn, o = {}) {
  let sm = null;
  g.cam.aperture = o.aperture ?? 0.2; g.cam.focusOverride = undefined;
  g.cam.drive((c, dt, rdt) => {
    const s = fn();
    if (!sm || !o.k || !rdt) sm = { pos: s.pos, look: s.look, fov: s.fov ?? 45 };
    else { const k = 1 - Math.exp(-o.k * rdt); sm = { pos: mix3(sm.pos, s.pos, k), look: mix3(sm.look, s.look, k), fov: lerp(sm.fov, s.fov ?? 45, k) }; }
    c.pos = sm.pos; c.look = sm.look; c.fov = sm.fov; c.roll = s.roll || 0;
  }, { ...o, light: lightHint(g, o.light), subject: subjectOf(o) });
  note(g, { ...o, ride: true });
  return g.cam;
}
// Scripted motion along a path in real or sim time.
export function glide(g, a, fn, dur, ease = t => t) {
  const mode = a.mode; a.stop(); a.mode = 'fixed';
  return g.tween(q(g, dur), (u, t) => fn(u, t ?? u), ease).then(() => { a.mode = mode === 'fixed' ? 'fixed' : 'ground'; a.vel = [0, 0, 0]; a.grounded = true; });
}

// Reset per-beat data on a persistent prop (core keeps prop.data across beats).
export function fresh(g, id, data = {}) { const p = g.prop(id); p.data = { ...(g.setDef.props[id]?.data || {}), ...data }; return p; }

// Speak a line and cut to another shot partway through it. `at` is a share of the line.
export async function sayCut(g, id, at, fn, o = {}) {
  const d = g.lineDur(g.lineDef(id));
  let live = true;
  if (!g.quick && !g.skipping) g.after(d * at, () => { if (live && !g.skipping) fn(); });
  await g.say(id, o);
  live = false;
}
