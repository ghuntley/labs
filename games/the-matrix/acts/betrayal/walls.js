// Chapter 19: Inside the Walls (4878–5108 s).
import lines from './lines/walls.js';
import { TUNE, heard, talk, SHED, SHIP, castOf, chapter, hero, npc, crew, seat, walk, run, up, sec, pause, scene, shot, drift, frame, say, cut, sfx, impact, slow, award, collapse, deck, tankShot, revive, ease, lastStand, eyeOf, bend, unbend, hasClip, isTall, halfWide, openTo, lit, cover } from './lib.js';
import { wreck } from './wreck.js';
import { descend, stifle, wallFire, slideDown, haul, held } from './play.js';
import { BATH_Y as B, BARS, SHAFT } from './sets/walls.js';
import { damp, clamp, dist, local, mix3 } from '../../core/util.js';

const HANG = { mode: 'fixed', base: 'idle', solid: false, glasses: false, fx: { wet: 0.7, sweat: 0.7 } };
/** Soot and plaster dust picked up inside the wall. */
const soil = (a, k = 0.8) => { a.data.grime = k; return a; };
const FWD = 0, BACK = Math.PI, X = 0.14;   // climbers face along the shaft, centred in its clear width
// Stances in the shaft, seen from the plaster side where the lens usually sits. `turn` swings the body
// toward the pipe bank. Holds are [toward the plaster, up, along the facing, cross]
// for a 1.8 m body: one for the hand on the plaster side, one for the hand on the pipe side. Each holds
// its own riser, or a cross pipe overhead, at unlike heights so the stance never reads as a surrender.
const GRIPS = [
  { turn: -0.4, near: [0.3, 1.5, 0.3], far: [-0.36, 1.96, 0.08], lean: 0.12 },
  { turn: -0.5, near: [0.3, 1.45, 0.3], far: [-0.32, 1.9, 0.16, 1], lean: 0.15 },
  { turn: -0.5, near: [0.3, 1.4, 0.28], far: [-0.3, 1.78, 0.28], lean: 0.25 },
  { turn: -0.3, near: [0.34, 1.45, 0.24], far: [-0.34, 1.88, 0.18, 1], lean: 0.12 },
];
/** Hunch the shoulders forward, as bodies squeezed into the cavity do. */
function hunch(a, rad) { a.aim = rad ? { yaw: 0, pitch: -rad, w: 1, rel: true } : null; a.data.hunch = rad; return a; }
/** Wedge an actor between the walls of the cavity. `i` picks a variation. */
function brace(g, a, at, i = 0) {
  if (at) { a.place(at); a.data.dir = 0; }
  a.mode = 'fixed'; a.stopAnim(); a.pose('idle'); a.data.gestures = false; a.data.glance = false; a.data.fidget = false; a.data.shift = false;
  const G = GRIPS[i % GRIPS.length], k = a.height / 1.8, dir = a.data.dir ||= Math.cos(a.yaw) > 0 ? 1 : -1;
  a.yaw = (dir > 0 ? FWD : BACK) + G.turn * dir;
  const hold = o => [clamp(a.pos[0] + o[0], -0.28, 0.6), a.pos[1] + o[1] * k, clamp(a.pos[2] + dir * o[2], -1.8, 1.8), ...(o[3] ? [1] : [])];
  const n = hold(G.near), f = hold(G.far), [r, l] = dir > 0 ? [f, n] : [n, f];
  (g.prop('plaster').data.risers ||= {})[a.id] = [r, l];
  a.ik = { handR: r, handL: l };
  a.hands = { L: 'grip', R: 'grip' }; hunch(a, G.lean); a.data.style = { breath: 1.8 };
  // Knees drawn up against the pipework.
  a.ik.footL = a.at(-0.12, 0.28 * k, 0.22); a.ik.footR = a.at(0.14, 0.06, -0.05);
  a.data.near = r[1] < l[1] ? 'handR' : 'handL'; a.data.far = a.data.near === 'handR' ? 'handL' : 'handR';
  return a;
}
function letGo(a, pose = 'fall') { hunch(a, 0); a.ik = {}; a.hands = { L: null, R: null }; a.data.dir = 0; a.look(null); a.pose(pose); return a; }
/** Move one hand off its grip, or free it with `to` null. */
function hand(a, h, to, pose = 'grip') {
  const ik = { ...a.ik }; if (to) ik[h] = to; else delete ik[h]; a.ik = ik;
  a.hands = { ...a.hands, [h === 'handR' ? 'R' : 'L']: to ? pose : null }; return a;
}
/** Pistol in the right hand, the left still holding on. */
function arm(g, a) { hunch(a, 0); a.hold('pistol'); hand(a, 'handR', null); g.prop('plaster').data.risers[a.id][0] = null; }
const trooper = (g, id, at, o = {}) => npc(g, id, 'cop:tactical', at, { held: { handR: 'smg' }, base: 'rifle_aim', team: 'foe', ...o, data: { torch: 1, ...(o.data || {}) } });
const SPOTS = { neo: [X, B + 0.1, 0, FWD], trinity: [X, B - 2.4, -0.9, FWD], apoc: [X, B - 4.6, 0.8, BACK], morpheus: [X, B + 2.6, 0.9, BACK], cypher: [X, B + 5, -0.9, FWD], switch: [X, B - 7, -0.6, FWD] };
/** Neo and the crew wedged in the shaft. `at` overrides spots; a null spot leaves that member out. */
function shaft(g, at = {}) {
  const S = { ...SPOTS, ...at }, neo = brace(g, soil(hero(g, SHED.neo, S.neo, { ...HANG, control: 'none', data: {} })), null, 0), A = {};
  delete S.neo; let i = 1;
  for (const id in S) if (S[id]) A[id] = brace(g, soil(npc(g, id, SHED[id], S[id], { ...HANG, team: 'hero', data: {} }), id === 'trinity' ? 1 : 0.8), null, i++);
  return { neo, A };
}
/** Close-up inside the narrow shaft, from in front of the subject along its length. */
function tight(g, a, o = {}) {
  const hn = a.data.hunch || 0, e = hn ? local(eyeOf(a), a.yaw, 0.04, -0.04 - hn * 0.12, 0.17 + hn * 0.3) : eyeOf(a), look = up(e, o.dy ?? -0.06), fx = Math.sin(a.yaw);
  const risers = Object.values(g.prop('plaster').data.risers || {}).flat().filter(Boolean);
  let best = null, bs = -1e9;
  const D = o.d || 1.1, U0 = o.u ?? 0.06, dir = a.data.dir || Math.sign(Math.cos(a.yaw)) || 1;
  // Prefer the plaster side, which the body is turned away from, for a three-quarter view.
  for (const s of [1, -1]) for (const [off, d, u] of [[0.36, D, U0], [0.2, D, U0], [0.5, D, U0], [0.05, D, U0], [0.34, D * 0.8, U0 + 0.1], [0.2, D * 1.2, U0 + 0.2], [0.3, D * 0.8, -0.2]]) {
    const p = [clamp(e[0] + off * s, -0.2, 0.54), e[1] + u, clamp(e[2] + dir * d, -1.72, 1.72)], L = dist(p, look);
    if (L < 0.4) continue;
    let sc = -Math.abs(L - D) * 2 + (s > 0 ? 0.6 : 0) - Math.abs(u - U0);
    for (const b of g.actors.values()) {
      if (b === a || !b.visible || b.pos[0] > 0.8) continue;
      for (const t of [0, 0.3, 0.6]) { const q = mix3(p, look, t); if (q[1] > b.pos[1] - 0.1 && q[1] < b.pos[1] + 2.1 && Math.hypot(q[0] - b.pos[0], q[2] - b.pos[2]) < 0.45) sc -= 4; }
    }
    for (const r of risers) {
      if (!r[3] && Math.abs(r[1] - look[1]) > 1.8) continue;
      for (const t of [0.1, 0.3, 0.5, 0.7, 0.85]) { const q = mix3(p, look, t); if (Math.hypot(r[3] ? q[1] - r[1] : q[0] - r[0], q[2] - r[2]) < 0.2) { sc -= 4; break; } }
    }
    if (sc > bs) { bs = sc; best = p; }
  }
  best ||= [0.3, e[1] + 0.3, clamp(e[2] + dir * 0.7, -1.7, 1.7)];
  const L = dist(best, look), fov = clamp((o.fov || 40) * 0.66 * 1.1 / L, 20, 60);
  // Eyes pass just beside the lens.
  if (a.data.dir) a.look([best[0] + fx * 0.9, best[1] + 0.08, best[2] + dir]);
  const { d: _d, u: _u, dy: _y, ...rest } = o;
  return squeeze(g, best, look, { push: 0.06, aperture: 0.55, focus: L, subject: a, ...rest, fov });
}
/** A close-up in the shaft, with pipework and lath drawn in at the edges of frame to narrow the cavity. */
function squeeze(g, pos, look, o) {
  const { back = 0.75, ...cam } = o, p = drift(g, pos, look, cam), W = g.prop('plaster');
  const dx = look[0] - pos[0], dz = look[2] - pos[2], L = Math.hypot(dx, dz) || 1, fx = dx / L, fz = dz / L;
  const half = isTall(g) ? halfWide(g, o.fov || 40) * 1.15 : Math.tan((o.fov || 40) * Math.PI / 360) * 16 / 9, yaw = Math.atan2(fx, fz);
  // Screen right is (-fz, fx). Each piece faces +X and trails away from the lens.
  const at = (side, t, k, r) => { const D = L * t, w = half * D * k + r; return [pos[0] + fx * D - fz * w * side, look[1], pos[2] + fz * D + fx * w * side, side > 0 ? yaw : yaw + Math.PI]; };
  // Keep the pipes on the pipe-bank side of the shaft.
  const s = -fz < 0 ? 1 : -1, open = W.state > 0.8 && look[1] > B - 0.6;
  // Lath and studs close behind the subject, turned a little toward the pipe bank.
  const by = yaw + Math.PI + s * 0.35;
  W.data.fg = { cut: g.cam.cuts, pipes: at(s, 0.45, 0.92, 0.06), wall: open ? null : at(-s, 0.5, 1.0, 0.04), back: back && !open ? [look[0] + fx * back, look[1], look[2] + fz * back, by - Math.PI / 2] : null };
  return p;
}
/** Morpheus kneeling astride Smith, hands at his throat. Returns where Smith's eyes are. */
function pin(g, M, S, x, z) {
  seat(S, [x, B, z, -Math.PI / 2], 'lie', 0);
  // Head positions measured on the drawn bodies.
  const h = [x + 0.83, B + 0.29, z], clip = hasClip(g, 'ride', 'kneel');
  seat(M, [x + 0.06, B, z, Math.PI / 2], clip, clip === 'ride' ? 0.15 : undefined);
  bend(M, 0.9); M.data.bend = [0.67, 0.56]; M.data.glance = S.data.glance = false;
  M.ik = { handR: [h[0] - 0.21, B + 0.2, z + 0.08], handL: [h[0] - 0.21, B + 0.2, z - 0.08] };
  S.ik = { handL: [h[0] - 0.28, B + 0.3, z + 0.12], handR: [h[0] - 0.28, B + 0.3, z - 0.12] };
  M.look([h[0] + 0.47, B + 0.35, z - 0.25]); S.look([h[0] - 0.08, B + 1.2, z - 0.35]);
  M.emote('angry', 0.7); S.emote('smirk', 0.6);
  return h;
}
// Up past Smith's head at Morpheus.
const onPinner = (g, h, M, o = {}) => drift(g, [h[0] + 0.7, h[1] - 0.1, h[2] - 0.3], up(eyeOf(M), -0.1), { fov: 38, ...o });
/**
 * Smith pinned upright against the tiled wall with Morpheus's hands at his throat, for the close
 * exchange. Returns the two over-the-shoulder angles.
 */
function pinWall(g, M, S, x = 6.1, z = -3.5) {
  const at = (r, u, f) => local([x, B, z], FWD, r, u, f);
  seat(S, [x, B, z, FWD], 'idle'); seat(M, [...at(0, 0, 0.68), BACK], 'idle');
  // Head and neck positions measured on the drawn bodies.
  bend(M, 0.25); M.data.bend = [1.65, 0.26]; M.data.glance = S.data.glance = false;
  const h = at(0, 1.73, 0.08), m = eyeOf(M), n = (r, u, f) => at(r, 1.51 + u, f - 0.06);
  M.ik = { handR: n(-0.11, 0, 0.12), handL: n(0.11, 0, 0.12) }; S.ik = { handL: n(-0.2, -0.05, 0.25), handR: n(0.2, -0.05, 0.25) };
  M.hands = { L: 'grip', R: 'grip' }; S.hands = { L: 'grip', R: 'grip' };
  g.prop('plaster').data.hold = { by: M.id, on: S.id };   // the view closes the hands on throat and wrists
  M.look(at(0.15, 1.78, 0.08)); S.look(m); M.emote('angry', 0.7); S.emote('smirk', 0.6);
  // Hard window light from the side and above, catching the spray behind them.
  const hard = { key: '#fff2dc', rim: '#fff4e4', spec: 0.6, rspec: 1.2, track: false, pool: 2.2, poolW: 1.3, poolAng: 60, poolC: '#f0f0e0' };
  // He bears down on Smith in one angle and draws himself up to answer in the other.
  const press = on => { M.place([...at(0, 0, on ? 0.75 : 0.68), BACK]); bend(M, on ? 0.45 : 0.25); M.data.bend = on ? [1.59, 0.34] : [1.65, 0.26]; };
  return {
    smith: (o = {}) => { press(true); const s = drift(g, at(-1.0, 1.8, 1.25), at(-0.06, 1.68, 0.13), { fov: 20, aperture: 0.3, push: 0.06, focus: 1.5, subject: S, tall: { look: at(-0.03, 1.63, 0.13) }, ...o }); lit(g, { ...hard, who: S.id, side: -1, k: 1.5, ang: 70, el: 35, r: 2.2, rang: 60, rel: 50, cone: 0.3, poolX: -0.5 }); return s; },
    morpheus: (o = {}) => { press(false); const s = drift(g, at(-0.5, 1.76, -0.02), up(m, -0.01), { fov: 34, aperture: 0.6, push: 0.06, ...o }); lit(g, { ...hard, who: M.id, side: 1, k: 1.5, ang: 55, el: 35, r: 2.2, rang: 50, rel: 40, cone: 0.35 }); return s; },
  };
}
/** The long look down the cavity lies along the long side of the screen. */
const downRoll = g => (isTall(g) ? 0 : Math.PI / 2);
/** The film's cross-section: the near end of the shaft is removed. */
function cutaway(g, on) { g.prop('cutaway').show(!on); g.btr.cutaway = on; }
function holes(g, n, seed = 1) { const w = g.prop('plaster'); w.data.holes ||= []; for (let i = 0; i < n; i++) { const k = i * 12.9898 + seed * 78.233, r1 = Math.abs(Math.sin(k) * 43758.5453) % 1, r2 = Math.abs(Math.sin(k * 1.7) * 24634.6345) % 1; w.data.holes.push([(r1 - 0.5) * 3.4, 0.6 + r2 * 1.9]); } }
// The plaster view puffs its own dust: full-size effects would fill the narrow shaft.
function punch(g, p) { const w = g.prop('plaster'); (w.data.holes ||= []).push([p[2], p[1] - B]); if (w.data.holes.length > TUNE.wallMaxHoles) w.data.holes.shift(); w.data.rev = (w.data.rev || 0) + 1; (w.data.puffs ||= []).push([p[2], p[1] - B]); if (w.data.puffs.length > 12) w.data.puffs.shift(); }
const breach = g => { g.prop('plaster').set({ state: 1 }); g.world.enable('plaster', false); };
/** Tiles that break off the walls of bathroom 608. `old` leaves the damage of earlier rounds and blows. */
function tiles(g, old = 0) {
  const W = wreck(g, { floor: B, owner: 'walls', lift: 0.02, seed: 29, kind: () => 'tile',
    ok: ({ pos: [x, y, z], col }) => (col.mat === 'tile' || col.mat === 'brick') && x > 0.8 && x < 8.45 && y > B + 0.4 && y < B + 3.1 });
  for (let i = 0; i < old; i++) {
    const a = W.r() * 6.283, h = g.world.raycast([4.6, B + W.r.range(0.7, 2.4), 0], [Math.sin(a), 0, Math.cos(a)], 8, 'shot');
    if (h?.col && (h.col.mat === 'tile' || h.col.mat === 'brick') && h.pos[0] < 8.45) W.hit(h.pos, h.normal, W.r.range(0.6, 1.8), 'tile', { old: true });
  }
  return W;
}
/** A body driven into the tiles. */
function smash(g, W, p, n, k = 2) {
  W.hit(p, n, k, 'tile');
  for (let i = 0; i < 3; i++) W.hit([p[0] + (n[0] ? 0 : W.r.range(-0.6, 0.6)), p[1] + W.r.range(-0.6, 0.6), p[2] + (n[2] ? 0 : W.r.range(-0.6, 0.6))], n, W.r.range(0.7, 1.4), 'tile');
  g.fx('dust', { pos: [p[0] + n[0] * 0.4, p[1], p[2] + n[2] * 0.4], dir: n, surface: 'plaster', scale: 1.2, opacity: 0.35, dur: 2 });
  g.fx('splash', { pos: [p[0] + n[0] * 0.6, B, p[2] + n[2] * 0.6], scale: 1.2 });
}

export default chapter({
  id: 'walls', lines, sets: ['btr-eighth', 'btr-walls', 'neb-core', 'btr-streets'],
  cast: [...castOf(SHED, ['neo', 'morpheus', 'trinity', 'cypher', 'apoc', 'switch']), 'smith', 'brown', 'cop:tactical', SHIP.tank],
  clips: ['hang', 'climb', 'choke', 'choked', 'struggle', 'wall_slam', 'pistol_fire'], fx: ['debris', 'dust', 'muzzle', 'splash', 'blood'],
  beats: [
    { id: 'search', title: 'Empty rooms', film: [4878, 4889], set: 'btr-eighth', async run(g) {
      g.prop('hole').set({ state: 1 }); g.prop('coats').show(true); g.prop('drape').set({ state: 1 });
      const S = hero(g, 'smith', [-3.4, 0, -12.3, -1.57], { walkOnly: true }), Br = npc(g, 'brown', 'brown', [-2.8, 0, -11.4, -1.57]);
      // Troopers sweep across the background, their beams crossing behind the Agents.
      trooper(g, 't0', [-2.4, 0, -10.2, 0.3], { data: { sweep: 0.4 } }); trooper(g, 't1', [-2.6, 0, -13.6, 2.6], { data: { sweep: -0.3 } });
      g.music('dread', { level: 0.4 });
      await scene(g, async () => {
        walk(g, S, 'agent1', { speed: 1.1 }); walk(g, Br, 'agent2', { speed: 1.1 });
        await shot(g, [-8.4, 1.45, -12.6], [-4.5, 1.55, -11.8], { fov: 34, to: { pos: [-7.8, 1.5, -12.5] }, dur: 2.6, fit: [S] });
        S.stop(); Br.stop(); S.turn(Br, true); Br.turn(S, true);
        frame(g, Br, 'medium', { from: S }); await say(g, 'search.1', { to: S });
        S.turn(null); Br.turn(null);
      });
      g.banner('Agent Smith', '', 2);
      Br.follow(S, { gap: 1.6 });
      await g.interact('coats_at', 'Examine the coats', { text: 'Search the room', r: 2 });
      await scene(g, async () => {
        S.look([-7.2, 0, -13.2]); frame(g, S, 'close', { angle: 0.5 }); await pause(g, 1.2);
        const t = trooper(g, 't2', [-11, 0, -10.6, Math.PI]); walk(g, t, [-12.8, 0, -13.2], { speed: 1.3 });
        await shot(g, [-11.5, 0.2, -13.3], [-13.9, 0.5, -12], { fov: 50, to: { pos: [-11.8, 0.2, -13.0] }, dur: 2.4 });
      }, { keepCamera: true });
    } },

    { id: 'descend', title: 'Down the wet wall', film: [4889, 4925], set: 'btr-walls', async run(g) {
      const top = 21.6, { neo, A } = shaft(g, { neo: [X, top, -0.5, FWD], morpheus: [X, top + 1.2, 1.0, BACK], trinity: [X, top - 2.6, 0.9, BACK], switch: [X, top - 4.2, -0.8, FWD], apoc: [X, top - 5.6, 0.6, BACK], cypher: [X, top - 7.2, -0.4, FWD] });
      g.music('stealth', { level: 0.3 });
      await scene(g, async () => {
        // The film's long look down the cavity, turned on its side.
        await shot(g, [0.3, 26.4, -0.6], [0.1, 12, 0.1], { fov: 58, roll: downRoll(g), to: { pos: [0.28, 25.6, -0.5] }, dur: 2.4, aperture: 0.1 });
        brace(g, A.morpheus, null, 1); tight(g, A.morpheus, { fov: 38 }); await say(g, 'search.2');
      }, { keepCamera: true });
      // Cross-section: everyone turns to the pipe wall and climbs.
      cutaway(g, true); g.prop('plaster').data.risers = {};
      const rel = { apoc: [-4.8, -2.6], switch: [-3.6, -1.6], trinity: [-2.1, -2.4], morpheus: [2.0, -2.5], cypher: [3.8, -1.7] };
      const climber = (a, y, z) => { letGo(a, 'hang'); a.place([0.12, y, z, -Math.PI / 2 - 0.45]); };
      climber(neo, top, -3.2); for (const id in A) climber(A[id], top + rel[id][0], rel[id][1]);
      let cy = neo.pos[1] + 1;
      g.cam.drive((c, dt) => { cy = dt ? damp(cy, neo.pos[1] + 1.1, 4, dt) : neo.pos[1] + 1.1; c.pos = [0.1, cy + 0.2, -11]; c.look = [0, cy, -3]; c.fov = isTall(g) ? openTo(g, 30, 0.16) : 20; c.aperture = 0; c.roll = 0; });
      const W = g.prop('plaster');
      let warned = false;
      const r = await descend(g, neo, {
        len: top - (B + 0.1),
        onPhase: (ph, s) => { W.data.sweep = ph === 'go' ? 0 : ph === 'warn' ? 0.4 : 1; W.data.sweepY = neo.pos[1]; if (ph === 'warn' && !warned) { warned = true; g.say('search.3', { wait: false }); } if (ph === 'hold') { sfx(g, 'step'); g.after(0.8, () => sfx(g, 'step')); g.after(1.6, () => sfx(g, 'step')); } },
        tick: (s, dt) => { for (const id in A) { const a = A[id]; a.pos[1] = damp(a.pos[1], neo.pos[1] + rel[id][0], 3, dt); a.base = Math.abs(a.pos[1] - neo.pos[1] - rel[id][0]) > 0.15 ? 'climb' : 'hang'; } },
      });
      W.data.sweep = 0; cutaway(g, false);
      if (r.t < 22) award(g, TUNE.scoreClean, 'Silent descent');
    } },

    { id: 'dust', title: 'Dust', film: [4925, 4947], set: 'btr-walls', async run(g) {
      const { A } = shaft(g, { neo: [X, B - 2.2, 0.6, BACK], cypher: [X, B + 0.05, -0.7, FWD], morpheus: [X, B + 2.8, 0.8, BACK], trinity: [X, B - 4.4, -0.8, FWD], apoc: [X, B - 6.4, 0.7, BACK], switch: null });
      const C = A.cypher;
      g.music('dread', { level: 0.5 });
      const cop = trooper(g, 'cop0', 'b_door');
      await scene(g, async () => {
        g.cam.handheld = 1.2; brace(g, C, null, 2); tight(g, C);
        // He slides down his risers and catches himself.
        C.pos[1] += 0.35;
        g.leap(C, up(C.pos, -0.35), 0.25, { face: false, stay: true }); sfx(g, 'impact_metal', { vol: 0.5 }); g.shake(0.3);
        g.fx('dust', { pos: up(C.pos, 2.2), scale: 0.8, opacity: 0.5 });
        await say(g, 'slip.1');
        brace(g, A.morpheus, null, 0); tight(g, A.morpheus, { fov: 38 }); await say(g, 'slip.2');
      }, { keepCamera: true });
      g.emit('dust_motes', { pos: up(C.pos, 1.5), size: [1.0, 2, 2], count: 140, intensity: 0.45 }); g.prop('plaster').data.dust = 2;
      // The player takes Cypher's side of the struggle.
      hero(g, SHED.cypher, null, { control: 'none' }); C.mode = 'fixed';
      hunch(C, 0.3); tight(g, C, { dur: 12, fov: 40, dy: -0.08, u: 0.0 }); C.emote('effort'); C.look([0.5, C.pos[1] + C.height * 0.8, C.pos[2] + 1.5]); lit(g, { who: 'cypher', side: 1, ang: 75, el: 45, k: 0.6 });
      g.say('cough.1', { wait: false });
      walk(g, cop, 'b_cop', { speed: 0.8 });
      // His free hand goes to his mouth whenever the player holds the cough down.
      const grip = C.ik[C.data.far], mouth = () => C.at(C.data.far === 'handR' ? -0.02 : 0.02, C.height * 0.86, 0.2);
      let covered = false;
      const r = await stifle(g, {
        title: 'Cypher: stifle the cough',
        onSpike: () => { g.fx('dust', { pos: up(C.eye, 0.7), scale: 0.25, opacity: 0.3, dur: 1 }); C.anim('gasp', { upper: true }); },
        tick: s => { const on = held(g.input); if (on !== covered) { covered = on; hand(C, C.data.far, on ? mouth() : grip, on ? 'fist' : 'grip'); } if (C.aim) C.aim.pitch = -(0.2 + s.v * 0.2 + (on ? 0.06 : 0)); },
      });
      hand(C, C.data.far, mouth(), 'fist'); C.look(null); hunch(C, 0.3);
      if (r.clean) award(g, TUNE.scoreClean, 'Held it in');
      await scene(g, async () => {
        cop.place('b_cop');
        cop.data.sweep = -0.7; drift(g, [1.2, B + 1.5, -1.2], up(cop.eye, -0.2), { fov: 36 }); await pause(g, 1);
        tight(g, C, { fov: 38 }); g.cam.handheld = 1.5;
        hand(C, C.data.far, grip);
        await say(g, 'cough.2'); g.fx('dust', { pos: C.eye });
        const S = npc(g, 'smith', 'smith', 'b_door');
        cover(g, S, { size: 'mcu', mm: 70, ang: 0.3, max: 3 }); await say(g, 'found.1');
        g.music('action', { level: 0.9 });
        cop.turn(S, true); cop.data.torch = 0; cop.pose('rifle_idle'); frame(g, cop, 'medium', { from: S }); await say(g, 'found.2', { actor: 'cop0' });
      }, { keepCamera: true });
    } },

    { id: 'fire', title: 'Through the plaster', film: [4947, 4962], set: 'btr-walls', async run(g) {
      const { neo, A } = shaft(g, { neo: [X, B + 0.1, -0.6, FWD], trinity: [X, B - 2.3, 0.8, BACK], apoc: [X, B - 4.5, -0.6, FWD], morpheus: [X, B + 2.6, 0.9, BACK], cypher: null, switch: null });
      brace(g, neo, null, 2); brace(g, A.trinity, null, 0); arm(g, neo);
      g.music('action', { level: 0.9 });
      const camP = [-0.3, B + 1.55, 0], fov = 80, d = SHAFT.wallX - camP[0], th = Math.tan(fov * Math.PI / 360) * d;
      const toWorld = (x, y) => [SHAFT.wallX, camP[1] + y * th, x * th * 16 / 9];
      await scene(g, async () => {
        g.cam.handheld = 1.5;
        tight(g, neo, { fov: 44 });
        for (let i = 0; i < 8; i++) { punch(g, [0.7, B + g.rand.range(0.8, 2.4), g.rand.range(-1.6, 1.6)]); sfx(g, 'smg', { vol: 0.7 }); g.shake(0.3); await g.wait(g.quick ? 0.02 : 0.09); }
        neo.anim('recoil');
        tight(g, A.trinity);
        await say(g, 'fire.1');
      }, { keepCamera: true });
      holes(g, 10);
      // Neo's own arms hold the pistol in the lower right of the frame.
      const narrow = isTall(g) ? Math.min(1, halfWide(g, fov) / 1.49) : 1;
      neo.place([camP[0] - 0.04, camP[1] - 1.86, 0.22 * narrow, Math.PI / 2]); letGo(neo, 'pistol_aim'); neo.data.glance = false;
      const W = g.prop('plaster'); W.data.shadows = []; W.data.gun = true; W.data.eye = camP; W.data.risers = {}; g.btr.rig = false;
      g.look(g.lookId, { fill: { key: 0.3, rim: 0.6 }, key: 0.05, ev: [-2, 1], gradeTrim: { tint: '#c0f0e0', sat: 0.8, ev: -0.5 } });
      let kick = 0;
      g.cam.drive((c, dt) => { kick = damp(kick, 0, 14, dt); c.pos = camP; c.look = [SHAFT.wallX, camP[1] + kick * 0.03, 0]; c.fov = fov; c.aperture = 0; c.roll = 0; });
      g.after(sec(g, 5), () => g.say('fire.2', { wait: false }));
      const r = await wallFire(g, {
        toWorld,
        onSpawn: f => { f.a = trooper(g, 'w' + f.id, [1.7, B, 0, -Math.PI / 2], { mode: 'fixed', solid: false, data: { torch: 0, vary: false } }); f.sh = { z: 0, y: 0, k: 0, t: 0, hit: 0, flip: f.id % 2 === 1, size: narrow < 1 ? 0.75 : 1, at: f.a.pos }; W.data.shadows.push(f.sh); },
        onMove: f => {
          const p = toWorld(f.x, f.y); f.sh.z = p[2]; f.sh.y = p[1] - B; f.sh.k = f.tele; f.sh.t = f.t; f.sh.hit = Math.max(0, f.sh.hit - 0.08);
          // The man himself stands on the line of sight through the target, his chest behind it.
          const k = (narrow < 1 ? 2.4 : 1.85) / d, a = f.a;
          a.pos[0] = camP[0] + d * k + 0.12; a.pos[1] = camP[1] + (p[1] - camP[1]) * k - 1.15; a.pos[2] = p[2] * k;
          a.yaw = Math.atan2(camP[0] - a.pos[0], -a.pos[2]) + (f.sh.flip ? 0.35 : -0.35) * (f.tele > 0 ? 0.3 : 1);
        },
        onShot: (p, hit) => { sfx(g, 'pistol'); W.data.shots = (W.data.shots || 0) + 1; neo.anim('pistol_fire', { upper: true, fade: 0.03 }); punch(g, p); g.shake(0.1); kick = 1; if (hit) { hit.sh.hit = 1; sfx(g, 'impact_flesh', { pos: p }); if (hit.alive) hit.a.anim('hit_shot'); } },
        tick: s => { const p = toWorld(s.x * 0.45 + 0.12 * narrow, s.y * 0.4 - 0.32); neo.aim = { to: p, w: 1 }; },
        onKill: f => { f.sh.dead = true; f.sh.k = 0; f.sh.hit = 1; collapse(g, f.a, 'death_back'); sfx(g, 'ko', { pos: f.a.pos }); g.after(0.5, () => { W.data.shadows = W.data.shadows.filter(s => s !== f.sh); f.a.show(false); }); },
        onIncoming: (f, hit) => { const p = toWorld(f.x, f.y); for (let i = 0; i < 4; i++) g.after(i * 0.07, () => { punch(g, [0.7, p[1] + g.rand.range(-0.4, 0.4), clamp(p[2] + g.rand.range(-0.5, 0.5), -1.9, 1.9)]); sfx(g, 'smg', { vol: 0.6 }); }); sfx(g, 'bullet_by'); g.shake(hit ? 0.4 : 0.15); },
      });
      W.data.gun = false; W.data.shadows = []; g.btr.rig = 1;
      if (r.acc > 0.6) award(g, TUNE.scoreClean, 'Dead eye');
    } },

    { id: 'grab', title: 'An Agent', film: [4962, 4989], set: 'btr-walls', async run(g) {
      const { neo, A } = shaft(g, { neo: [X, B + 0.1, 0, FWD], morpheus: [X, B + 0.5, 1.35, BACK], cypher: [X, B + 3.6, -0.8, FWD], trinity: [X, B - 2.3, -0.8, FWD], apoc: [X, B - 4.6, 0.8, BACK], switch: null });
      holes(g, 40, 3); brace(g, neo, null, 2); brace(g, A.cypher, null, 2); brace(g, A.trinity, null, 1); arm(g, neo);
      const S = npc(g, 'smith', 'smith', [4, B, 0.4, -Math.PI / 2], { team: 'foe' });
      g.music('dread', { level: 0.7 });
      await scene(g, async () => {
        walk(g, S, [1.5, B, 0.1, -Math.PI / 2], { speed: 1.6 });
        await shot(g, [1.1, B + 0.15, -0.9], [2.6, B + 0.25, 0.3], { fov: 40, dur: 1.8 });
        tight(g, neo, { fov: 46, dy: -0.12 }); neo.look(neo.at(0.1, neo.height * 0.5, 0.6)); neo.anim('reload', { upper: true }); g.sfx('reload'); await pause(g, 1);
        S.place([1.15, B, 0, -Math.PI / 2]);
        g.prop('plaster').set({ state: 0.4 }); g.fx('debris', { pos: [0.7, B + 1.5, 0], dir: [-1, 0, 0], surface: 'plaster', scale: 0.5, count: 8 });
        g.sfx('wall_break'); impact(g, true);
        delete g.prop('plaster').data.risers.neo;
        neo.hold(null); neo.place([0.4, B + 0.05, 0, Math.PI / 2]); letGo(neo, 'choked'); S.pose('choke');
        g.music('action_big', { level: 1 });
        tight(g, A.cypher); await say(g, 'grab.1');
      }, { keepCamera: true });
      g.cam.handheld = 1.5; drift(g, [-0.05, B + 1.75, -1.05], [0.42, B + 1.6, 0], { fov: 46, push: 0.08 });
      g.say('grab.2', { wait: false }); g.grade({ vignette: 0.8, desat: 0.4 });
      await g.qte({ kind: 'mash', action: 'attack', label: 'Struggle', count: 10, window: 2.5, retry: false });
      await heard(g);
      await scene(g, async () => {
        g.grade({ vignette: 0, desat: 0 });
        tight(g, A.trinity); await say(g, 'go.1');
        // Morpheus goes through the wall.
        shot(g, [4.5, B + 3.4, 0.6], [2.5, B, 0], { fov: 65, aperture: 0.1 });
        breach(g); S.ik = {}; brace(g, neo, [0.1, B + 0.1, -0.5, FWD], 2);
        g.fx('debris', { pos: [1.2, B + 1.5, 0.5], dir: [1, 0.2, 0], surface: 'plaster', scale: 1.2, size: [0.2, 2.5, 3] }); g.fx('dust', { pos: [1.8, B + 1.2, 0.5], scale: 1.2, opacity: 0.35, dur: 1.5 });
        g.sfx('wall_break'); g.sfx('boom_low'); impact(g, true); slow(g, 1.2, 0.3);
        delete g.prop('plaster').data.risers.morpheus;
        letGo(A.morpheus, 'idle'); A.morpheus.anim('dive', { hold: true }); S.pose('idle'); S.anim('knockdown', { hold: true });
        g.leap(S, [3.6, B, 0.2], 0.6, { face: false, stay: true, arc: 0.2 });
        await g.leap(A.morpheus, [3.0, B, 0.5], 0.6, { stay: true, arc: 0.3 });
        g.sfx('body_fall'); g.shake(0.5);
        const h = pin(g, A.morpheus, S, 3.4, 0.2);
        drift(g, [h[0] + 0.6, B + 0.5, h[2] - 1.4], [h[0] - 0.3, B + 0.48, h[2]], { fov: 44, fit: 1.3 });
        A.morpheus.look([h[0] + 0.2, B + 1.0, h[2] - 2]);
        await say(g, 'go.2', { to: A.trinity });
        tight(g, neo); await say(g, 'go.3');
        A.morpheus.look([h[0] + 0.47, B + 0.35, h[2] - 0.25]); onPinner(g, h, A.morpheus, { fov: 42 }); await say(g, 'go.4');
      }, { keepCamera: true });
    } },

    { id: 'escape', title: 'Let go', film: [4989, 5003], set: 'btr-walls', async run(g) {
      const { neo, A } = shaft(g, { neo: [X, B - 0.5, 0.75, BACK], trinity: [X, B - 0.7, -0.75, FWD], morpheus: null, apoc: [X, B - 3.2, 0.6, BACK], switch: [X, B - 5, -0.6, FWD], cypher: [X, B - 6.8, 0.4, BACK] });
      breach(g); brace(g, neo, null, 3); brace(g, A.trinity, null, 0); hunch(neo, 0); hunch(A.trinity, 0);
      g.music('chase', { level: 0.8 });
      // Each looks past the other, so the lens sits beside the listener's shoulder.
      const onT = (o = {}) => { const e = eyeOf(A.trinity); return squeeze(g, [0.5, e[1] + 0.04, 0.25], up(e, -0.07), { fov: 32, push: 0.06, aperture: 0.5, ...o }); };
      const onN = (o = {}) => { const e = eyeOf(neo); return squeeze(g, [0.5, e[1] + 0.04, -0.25], up(e, -0.07), { fov: 32, push: 0.06, aperture: 0.5, ...o }); };
      await scene(g, async () => {
        A.trinity.look([0.2, A.trinity.pos[1] + 1.5, 2]); onT(); await say(g, 'go.5');
        g.prop('plaster').data.risers = {}; neo.show(false); A.trinity.show(false);
        shot(g, [0.3, B - 0.6, 0.3], [0.1, 2, 0], { fov: 60, roll: downRoll(g), aperture: 0.1 });
        for (const id of ['apoc', 'switch', 'cypher']) { letGo(A[id]); g.leap(A[id], [0, 0.5, A[id].pos[2]], 2.2, { face: false, stay: true, ease: t => t * t }).then(() => { A[id].show(false); g.sfx('splash', { vol: 0.5 }); }); }
        await pause(g, 1.4);
        neo.show(true); A.trinity.show(true); brace(g, neo, null, 3); brace(g, A.trinity, null, 0); hunch(neo, 0); hunch(A.trinity, 0);
        neo.look(A.trinity); A.trinity.look(neo);
        onN(); await say(g, 'go.6');
        onT({ fov: 29 }); await say(g, 'go.7');
      }, { keepCamera: true });
      for (const id of ['apoc', 'switch', 'cypher']) A[id].remove();
      neo.look(null); A.trinity.look(null);
      await g.interact(null, 'Let go');
      g.prop('plaster').data.risers = {};
      letGo(neo); neo.yaw = -Math.PI / 2; letGo(A.trinity); A.trinity.yaw = -Math.PI / 2; g.sfx('whoosh_heavy');
      A.trinity.show(false);
      // Looking down from the plaster side, screen right is -Z.
      g.cam.drive(c => { c.pos = [0.5, neo.pos[1] + 4.2, neo.pos[2] * 0.5]; c.look = [-0.1, neo.pos[1] - 2, neo.pos[2] * 0.5]; c.roll = 0; c.fov = (isTall(g) ? 44 : 60) + 12 * clamp(1 - neo.pos[1] / 14, 0, 1); c.aperture = 0; });
      const r = await slideDown(g, neo, { floor: 0.3, bars: BARS, flip: -1 });
      if (!r.hits) award(g, TUNE.scoreClean, 'Clean drop');
      g.fx('splash', { pos: [0, 0.1, neo.pos[2]], scale: 2 }); g.sfx('splash'); g.sfx('land_hard'); g.shake(0.6);
      await g.fadeOut(sec(g, 0.25));
    } },

    { id: 'basement', title: 'The drain', film: [5003, 5024], set: 'btr-walls', async run(g) {
      const neo = hero(g, SHED.neo, 'land', { kit: 'fighter', weapon: 'pistol', ammo: 200, hp: 150, cam: { dist: 2.8, shoulder: 0.5 } });
      neo.effect('wet', 0.7); soil(neo, 0.7);
      const A = crew(g, SHED, { trinity: 'land1', apoc: 'land2', switch: 'land3', cypher: 'land4' }, { fx: { wet: 0.7 }, glasses: false });
      for (const id in A) { A[id].hold('pistol'); soil(A[id], 0.7); }
      g.music('action', { level: 0.9 }); g.look(g.lookId, { exposure: 0.6, ev: [-1, 3] });
      await scene(g, async () => {
        neo.anim('land_hard'); g.fx('splash', { pos: neo.pos, scale: 1.5 }); g.sfx('splash');
        shot(g, [3.0, 0.9, -1.2], [0, 1.1, 0.1], { fov: 50 }); await pause(g, 1.2);
        const t = [trooper(g, 'p0', [12.4, 0, -4.4, -Math.PI / 2], { data: { sweep: 0.7, pitch: -0.25 } }), trooper(g, 'p1', [13.8, 0, -3.5, -Math.PI / 2], { data: { sweep: 0.3, pitch: -0.3 } })]; run(g, t[0], [9.6, 0, -4.3], { speed: 3 }); run(g, t[1], [10.8, 0, -3.5], { speed: 3 });
        shot(g, [6.5, 1.4, -5.5], [10.5, 1.3, -3.8], { fov: 50, aperture: 0.2 }); await pause(g, 1.3);
        t.forEach(a => a.remove());
      });
      run(g, A.trinity, 'drain_at2').then(() => { A.trinity.hold(null); A.trinity.pose('kneel'); });
      run(g, A.cypher, 'lost');
      const K = TUNE;
      await lastStand(g, { sec: K.basementSurviveSec, hp: K.basementHp, weapon: 'pistol', text: 'Cover Trinity while she finds a way out', meter: 'Trinity searching', spots: ['f1', 'f2', 'f3', 'f4'], max: K.basementFoesMax, every: K.basementSpawnSec, prefix: 'b',
        spec: { rangedTokens: K.basementShooters[g.difficulty] ?? 3 },
        update: enc => { enc.spec.damageTaken = K.on.mercy && neo.hp < neo.maxHp * K.basementEaseBelow ? K.basementEaseMul : 1; },
        allies: [{ type: 'ally_gunner', actor: 'apoc', weapon: 'pistol' }, { type: 'ally_gunner', actor: 'switch', weapon: 'pistol' }],
        foe: i => ({ type: i % 3 === 2 ? 'cop' : 'swat', cast: 'cop:tactical', hp: K.basementFoeHp, dmgMul: K.basementFoeDmgMul[g.difficulty] ?? 2 }) }).then(r => { if (r.down) return g.fail('The troopers overran the basement.'); });
      g.arm(neo, 'fists');
      const gas = trooper(g, 'gas0', 'f3', { data: { torch: 0 } });
      await scene(g, async () => {
        frame(g, gas, 'medium'); gas.anim('throw'); await say(g, 'base.1', { actor: 'gas0' });
        g.sfx('impact_metal', { pos: [3, 0, 0] });
        g.emit('smoke', { pos: [6.5, 0.3, -1.5], scale: 1.6, color: '#a8d8d0', opacity: 0.3, prewarm: false }); g.emit('fog', { pos: [3, 1, 0], size: [12, 2, 12], color: '#a8d8d0', density: 0.35 });
        g.fx('smoke_puff', { pos: [6.5, 0.5, -1.5], scale: 2, color: '#cfeee8', opacity: 0.6 });
        shot(g, [1.0, 1.6, 2.4], [6.5, 0.9, -1.5], { fov: 50 }); await pause(g, 1.3);
      });
      gas.remove();
      A.trinity.place('drain_at2'); A.trinity.pose('kneel');
      run(g, A.apoc, [-5.2, 0, 6.6]); run(g, A.switch, [-7.8, 0, 6.4]);
      g.say('base.2', { wait: false });
      const stopT = g.countdown(g.quick ? 10 : 25 * ease(g), () => g.fail('The gas overcame you.'), 'Gas');
      await g.interact('drain_at', 'Lift the grate', { text: 'Help Trinity with the drain', r: 2 });
      stopT(); g.control('none'); neo.place('drain_at'); neo.pose('kneel');
      const grate = g.prop('grate');
      shot(g, [-6.5, 2.9, 3.0], [-6.5, 0.5, 5.3], { fov: 52, tall: { pos: [-8.4, 3.2, 2.6], look: [-6.5, 0.6, 5.0] }, fit: [neo, A.trinity] });
      await haul(g, { text: 'Haul the grate open', sub: 'Lift together', label: 'Lift', sec: 1.6, col: '#8fd3ff', sfx: 'impact_metal', tick: s => { grate.state = s.v * 0.3; } });
      await scene(g, async () => {
        g.sfx('impact_metal'); await grate.to({ state: 1 }, sec(g, 0.5));
        neo.pose('idle'); A.trinity.pose('idle');
        drift(g, [-3.6, 2.4, 6.6], [-6.5, 0.5, 5.5], { fov: 50 });
        for (const a of [A.apoc, A.switch]) { a.hold(null); g.leap(a, [-6.5, -2, 5.5], 0.7, { arc: 0.5, stay: true }).then(() => a.show(false)); await pause(g, 0.5); }
        A.trinity.turn(A.cypher); frame(g, A.trinity, 'close', { from: A.cypher }); await say(g, 'base.4');
        g.leap(neo, [-6.5, -2, 5.5], 0.7, { arc: 0.5, stay: true }); await pause(g, 0.5);
        await g.fadeOut(sec(g, 0.3));
      }, { keepCamera: true });
    } },

    { id: 'meet', title: 'Introductions', film: [5024, 5040], set: 'btr-walls', async run(g) {
      breach(g);
      const M = hero(g, SHED.morpheus, [3.4, B, 0.6, -2.4], { control: 'none', glasses: false }), S = npc(g, 'smith', 'smith', [3.8, B, 0, -Math.PI / 2], { team: 'foe' });
      const on = pinWall(g, M, S);
      soil(M, 0.6); M.effect('wet', 0.7); S.effect('wet', 0.7); g.prop('plaster').data.spray = 1; g.prop('plaster').data.burst = true;
      const W = tiles(g, 10);
      g.music('duel', { level: 0.4 });
      await scene(g, async () => {
        g.flash(0.3); g.fx('debris', { pos: [6.1, B + 1.5, -3.6], surface: 'tile', scale: 0.6 });
        on.smith({ dur: 8 }); await say(g, 'meet.1');
        on.morpheus(); await say(g, 'meet.2');
        on.smith({ fov: 17 }); await say(g, 'meet.3');
        on.morpheus({ fov: 30 }); await say(g, 'meet.4');
      }, { keepCamera: true });
      g.banner('Morpheus', 'Buy them time', 2);
      await g.qte({ kind: 'mash', action: 'attack', label: 'Keep your grip', count: 10, window: 2.2, retry: false });
      await scene(g, async () => {
        M.ik = {}; impact(g, true); g.sfx('punch_heavy'); g.prop('plaster').data.burst = false; g.prop('plaster').data.hold = null;
        for (const a of [M, S]) { unbend(a); a.ik = {}; a.hands = { L: null, R: null }; a.stopAnim(); a.mode = 'ground'; a.solid = true; delete a.data.seat; a.pose('fight_idle'); a.look(null); a.emote('neutral'); }
        S.glasses = false; M.place('b_morph'); S.place('b_smith'); S.pose('fight_idle_agent'); M.anim('stagger');
        shot(g, [4.4, B + 1.4, -3.0], [4.4, B + 1.2, 0], { fov: 55, tall: { pos: [7.6, B + 2.0, -2.2], look: [4.6, B + 1.0, 0], fov: 50 }, fit: [M, S] }); await pause(g, 1);
      }, { keepCamera: true });
    } },

    { id: 'duel', title: 'Morpheus against Smith', film: [5040, 5082], set: 'btr-walls', async run(g) {
      breach(g); g.world.enable('plaster', true);
      const M = hero(g, SHED.morpheus, 'b_morph', { glasses: false, kit: ['melee', 'block', 'dodge', 'counter', 'focus'], hp: TUNE.duelHp, style: 'morpheus', cam: { dist: 3, shoulder: 0.4 } });
      const S = npc(g, 'smith', 'smith', 'b_smith', { team: 'foe', base: 'fight_idle_agent', glasses: false });
      M.pose('fight_idle'); M.data.gestures = S.data.gestures = false;
      soil(M, 0.6); M.effect('wet', 0.8); S.effect('wet', 0.6); g.prop('plaster').data.spray = 1.5;
      await scene(g, async () => {
        await talk(g, ['duel.1', 'duel.2'], { cover: { 'duel.1': { size: 'mcu', mm: 75, ang: 0.45, max: 3 }, 'duel.2': { size: 'mcu', mm: 75, ang: 0.45, el: -0.1 } } });
      });
      const phase = g.quick ? 1 : TUNE.duelSurviveSec / 3;
      const slams = [['tiles1', [3.5, B, 2.75, Math.PI], [3.5, B, 1.7, 0]], ['tiles2', [2.5, B, -2.75, 0], [2.5, B, -1.7, Math.PI]]];
      const W = tiles(g, 12); let lastSmash = 0, blows = 0;
      // Every few blows one of them is driven into the tiles, and water flies off the floor.
      const batter = e => {
        if (g.quick || !e.target?.pos) return;
        const t = e.target, n = ++blows;
        if (n % 2 === 0) g.fx('splash', { pos: [t.pos[0], B, t.pos[2]], scale: 0.6 + W.r() * 0.6 });
        if (g.time - lastSmash < 1.6) return;
        const h = W.near(up(t.pos, W.r.range(1.0, 1.7)), 2.6) || (n % 3 === 0 ? W.inView(0.8, 2.2) : null);
        if (!h) return;
        lastSmash = g.time; smash(g, W, h.pos, h.normal, W.r.range(1.3, 2.0)); sfx(g, 'impact_glass', { pos: h.pos, vol: 0.4 });
      };
      let landed = 0; g.on('hit', e => { batter(e); if (e.src === M && e.target === S) { landed++; S.effect('blood', Math.min(0.35, landed * 0.02)); } if (e.target === M) M.effect('blood', clamp((1 - M.hp / M.maxHp) * 0.5, 0, 0.4)); });
      for (let i = 0; i < 3; i++) {
        let down = false; const offK = g.on('kill', e => { if (e.target === M) down = true; });
        const hp = M.hp;
        await g.fight({ text: i === 2 ? 'Hold on a little longer' : 'Keep Smith busy', music: 'duel', noFail: true, keep: true, duel: true, barks: false, drops: false, camDist: -0.7,
          foes: [{ type: 'agent_boss', actor: 'smith', weapon: 'fists', style: 'melee', hp: TUNE.smithHp, floor: 0.5, boss: true, name: 'Agent Smith', phases: false, dmgMul: 0.8 + i * 0.25, heavies: ['charge_punch', 'kick_side', 'grab'], noFinish: true }],
          until: (g, enc) => down || !M.alive || enc.t >= phase,
          update: (g, enc) => { g.meter('Crew escaping', (i + Math.min(1, enc.t / phase)) / 3); if (i === 2 && enc.t > phase * 0.6) M.hp = Math.max(1, M.hp - M.maxHp * 0.12 * (g.dt || 0.016)); } });
        offK(); g.meter(null);
        const left = down ? 0 : M.hp; revive(g, M); M.hp = Math.max(M.maxHp * 0.45, Math.min(hp, left || hp));
        g.control('none'); S.ctrl = null; S.stop(); S.mode = 'ground'; S.effect('flash', 0);
        if (i < 2) {
          const [tile, at, from] = slams[i];
          await scene(g, async () => {
            M.stopAnim(); S.stopAnim(); M.place(from); S.place([from[0], B, from[2] - Math.sign(at[2]) * 1.0, from[3]]);
            shot(g, [at[0] + 2.6, B + 1.3, at[2] * 0.35], [at[0], B + 1.3, at[2] * 0.8], { fov: 50 });
            S.anim('charge_punch', { speed: 1.6 }); await pause(g, 0.3);
            g.sfx('punch_heavy'); slow(g, 1.3, 0.3);
            M.anim('hit_heavy'); await g.leap(M, at, 0.25, { face: false }); M.anim('wall_slam');
            g.prop(tile).destroy({ dir: [0, 0.3, -Math.sign(at[2])], force: 6 });
            g.prop(i ? 'sink2' : 'sink1').destroy({ force: 5 }); if (!i) g.prop('mirror1').destroy({ force: 4 });
            g.fx('debris', { pos: up(at, 1.4), dir: [0, 0.2, -Math.sign(at[2])], surface: 'tile', scale: 2 });
            smash(g, W, [at[0], B + 1.4, Math.sign(at[2]) * 3.2], [0, 0, -Math.sign(at[2])], 2.2); g.prop('plaster').data.spray = 2;
            g.sfx('wall_break'); impact(g, true, M.chest); M.effect('blood', 0.15 + i * 0.15);
            await pause(g, 0.7);
            if (i === 0) { cover(g, S, { size: 'cu', mm: 80, from: M, ang: 0.4, el: -0.15, max: 3 }); await say(g, 'duel.3', { to: M }); }
          }, { keepCamera: true });
          await g.qte({ kind: 'press', action: 'dodge', label: 'Get off the wall', window: 1.6 });
          M.anim('roll'); g.sfx('roll');
        }
        g.control('walk'); g.cam.follow({ dist: 3, shoulder: 0.4, blend: 0.4 });
      }
      g.vars.landed = landed; if (landed >= 15) award(g, TUNE.scoreClean, 'Went down swinging');
      g.control('none');
      await scene(g, async () => {
        M.stopAnim(); S.stopAnim(); M.place([4.2, B, 0, Math.PI / 2]); S.place([5.1, B, 0, -Math.PI / 2]);
        shot(g, [4.6, B + 1.5, -2.2], [4.6, B + 1.4, 0], { fov: 45, tall: { pos: [6.6, B + 1.6, -1.3] }, fit: [M, S] }); g.cam.handheld = 1.2;
        for (const [c, h] of [['cross', 'hit_face'], ['hook', 'hit_head_l'], ['uppercut', 'hit_heavy']]) { S.anim(c); await g.wait(0.18); M.anim(h); sfx(g, 'punch_heavy'); g.fx('blood', { actor: M }); impact(g, false, M.eye); await g.wait(0.2); }
        slow(g, 1, 0.35); collapse(g, M, 'knockdown'); await pause(g, 1.2);
      }, { keepCamera: true });
    } },

    { id: 'taken', title: 'Taken', film: [5082, 5108], set: 'btr-walls', async run(g) {
      breach(g); for (const id of ['tiles1', 'tiles2', 'sink1', 'sink2', 'mirror1']) g.prop(id).show(false);
      tiles(g, 26); g.prop('plaster').data.spray = 1.5;
      const M = seat(hero(g, SHED.morpheus, [4.3, B, 0.2, 1.2], { control: 'none', glasses: false }), [4.3, B, 0.2, 1.2], 'down'); M.effect('blood', 0.35); M.emote('pain'); soil(M, 0.6); M.effect('wet', 0.6);
      const S = npc(g, 'smith', 'smith', [5.6, B, -0.4, -1.3], { glasses: false }); S.effect('blood', 0.2);
      const T = ['b_out', 'b_out2', 'b_out3', 'b_out4'].map((p, i) => trooper(g, 'k' + i, p, { held: { handR: 'baton' }, base: 'idle', data: { torch: 0 } }));
      g.music('sorrow', { level: 0.5 });
      await scene(g, async () => { drift(g, M.at(0.8, 1.3, 0.3), M.at(0, 0.25, -0.45), { fov: 42, tall: { pos: M.at(0.25, 1.6, 0.9), look: M.at(0, 0.25, -0.5) } }); await pause(g, 1.8); }, { keepCamera: true });
      const r = await g.qte({ kind: 'mash', action: 'interact', label: 'Try to rise', count: 14, window: 1.6, retry: false });
      await scene(g, async () => {
        M.anim('get_up', { speed: 0.5 }); await pause(g, r === 'miss' ? 0.6 : 1); M.stopAnim(); g.sfx('body_fall', { vol: 0.6 });
        S.anim('wipe_blood'); S.turn('b_door');
        S.place([5.8, B, -0.2, Math.PI / 2]);
        shot(g, [3.6, B + 1.3, -0.6], [8.4, B + 1.4, 0], { fov: 45 });
        await pause(g, 0.8); await say(g, 'take.1');
        walk(g, S, [7.2, B, 1.8]);
        g.world.enable('bathgate', false);
        shot(g, [4.3, B + 3.45, 0.3], [4.3, B, 0.2], { fov: 72, aperture: 0.15 }); lit(g, false); g.prop('plaster').data.above = g.cam.cuts;   // seen from above, the room's own light does the work
        T.forEach((t, i) => { const a = i * 1.57 + 0.6; g.after(i * 0.3, () => run(g, t, [[7.6, B, (i % 2 ? 0.3 : -0.3)], [4.3 + Math.sin(a), B, 0.2 + Math.cos(a), a + Math.PI]])); });
        await pause(g, 2.2);
        for (let i = 0; i < 6; i++) { T[i % 4].anim(i % 2 ? 'hammer' : 'kick_low'); sfx(g, 'punch', { vol: 0.6 }); await pause(g, 0.25); }
        await cut(g, 'neb-core');
        const D = deck(g, { dead: ['mouse'] }); D.morpheus.anim('spasm');
        tankShot(g, D, { fov: 24 }); g.shake(0.4); await say(g, 'take.2');
        await cut(g, 'btr-streets');
        // Ground level, looking down the street after the truck that has just passed over.
        // Cypher climbs up inside the shaft and takes hold of the rim. His eyes sit 0.14 m ahead of his feet.
        const C = npc(g, 'cypher', SHED.cypher, [1.72, -2.1, 1.5, Math.PI / 2], { mode: 'fixed', glasses: false, solid: false, data: { vary: false, gestures: false, glance: false, fidget: false } }), peek = 0.26 - (C.eye[1] - C.pos[1]);
        C.look([6, 0.25, 1.5]); C.effect('wet', 0.3);
        const tr = g.prop('truck'); tr.set({ visible: true, pos: [-12, 0, 0.6], yaw: -Math.PI / 2 }); tr.to({ pos: [-45, 0, 0.6] }, 4, t => t); g.sfx('car_pass');
        shot(g, [4.2, 0.4, 1.7], [2, 0.2, 1.5], { fov: 28, aperture: 0.3, fit: 1.1 });
        g.prop('manhole').to({ state: 0.5 }, 0.8); await pause(g, 0.4); g.leap(C, [1.72, peek, 1.5], 0.9, { face: false, stay: true });
        await pause(g, 0.6); C.ik = { handL: [2.08, 0.05, 1.18], handR: [2.08, 0.05, 1.82] }; C.hands = { L: 'grip', R: 'grip' };
        await pause(g, 1.4);
      }, { keepCamera: true });
    } },
  ],
});
