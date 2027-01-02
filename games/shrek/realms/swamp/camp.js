// The refugee camp in Shrek's yard: its troublemakers, the crowd before the door and the ways Shrek deals with them.
import { CAMP } from './sets/home.js';
import { SWAMP, clearAway, inPalm, lens, on, tall, tmp, tool } from './common.js';
import { viewFov } from '../../engine/layout.js';
import { toSegment, turn } from '../../engine/math.js';
import { TUNE } from '../../engine/tune.js';
import { alongPath, angle, award, banter, beat, clamp, draw, each, flat, follow, follow3, frameOn, gag, grip, ground, heading, lamp, makeWay, mix, mix3, offset, onBeat, pathLength, press, spline, staged, tick, toy } from './kit/index.js';

export const PI = Math.PI;
export const [MX, MZ] = CAMP.muster;
// A spot on the ground.
export const at = (g, x, z, yaw) => (yaw === undefined ? ground(g, x, z, 0) : [...ground(g, x, z, 0), yaw]);
export const FIRE = { preset: 'side', angle: 62, elevation: 14 };
export const lit = (side, o = {}) => ({ ...FIRE, side, ...o });
export const throng = (g, o) => g.cue('crowd', o);
const assist = (t, sec) => SWAMP.on.assist && t > sec;
const sec = (g, s) => (g.quick ? Math.min(s, 0.1) : s);

// An authored shot that stays put on tall screens and opens its lens to hold `fit` metres of width, because
// backing off here would put it behind Shrek or inside a tent. o.up = [from, at, fit] reframes it there.
export function frame(g, from, at, fov, o = {}) {
  const { up, fit, ...rest } = o;
  if (tall(g)) {
    const [f, a, w] = up || [from, at, fit || (o.wide || 3) * 0.75];
    const d = Math.hypot(f[0] - a[0], f[1] - a[1], f[2] - a[2]), want = Math.atan(w / 2 / d / g.aspect) * 114.6;
    return lens(g, f, a, fov, { ...rest, tall: [f, a, clamp(want / viewFov(1, g.aspect), fov, 52)] });
  }
  return lens(g, from, at, fov, rest);
}

// A troublemaker's pitch, in the frame its model was built in: +z faces the way in.
export function pitch(g, k) {
  const [x, z, yaw] = CAMP[k], y = g.world.base(x, z) ?? 0, c = Math.cos(yaw), s = Math.sin(yaw);
  const P = (lx, ly, lz) => [x + lx * c + lz * s, y + ly, z - lx * s + lz * c];
  P.g = (lx, lz, turnBy) => { const p = P(lx, 0, lz); return at(g, p[0], p[2], turnBy === undefined ? undefined : yaw + turnBy); };
  P.yaw = yaw; P.c = [x, y, z];
  P.cam = (from, look, fov = 36, o = {}) => frame(g, P(...from), P(...look), fov, { hold: false, wide: 3, back: 1.4, blur: 0.35, kind: 'medium', ...o, up: o.up && [P(...o.up[0]), P(...o.up[1]), o.up[2]] });
  return P;
}

// On phones, bystanders away from the lens and outside the shot's subject are drawn with less detail.
export function spare(g, list) {
  g.paint?.(V => {
    if ((V.R?.q?.level ?? 3) !== 2) return null;
    return (dt, g) => {
      const c = V.R.camera.position, who = g.cam.lit?.subject || [];
      for (const a of list) {
        const f = !a.gone && a.visible && V.figure(a); if (!f?.setDetail) continue;
        const far = Math.hypot(a.pos[0] - c.x, a.pos[2] - c.z), want = far > SWAMP.spareBeyondM && !who.includes(a) && !a.line ? 1 : null;
        if (f.forceDetail !== want) f.setDetail(want);
      }
    };
  });
}

// Stand a bystander at the edge of the shot just taken, as a dark foreground shape. side 1 is screen right.
export function edge(g, a, side, o = {}) {
  if (!a || a.gone || tall(g)) return;
  const c = g.cam.pos, l = g.cam.look, yaw = heading(c, l), z = flat(c, l) * (o.depth ?? 0.5), half = z * Math.tan(g.cam.fov / 114.6) * Math.min(g.aspect || 1.78, 1.78);
  const p = offset(c, yaw, side * (half + (o.out ?? 0.05)), 0, z);
  a.halt(); a.pose(null); a.place(at(g, p[0], p[2])); a.turn(o.face || l, true);
}

// ------------------------------------------------------------------ witches aloft
// Seat a witch on a broom. Returns { fly(points, sec), off() }.
export function broom(g, w, color = '#80ff90') {
  w.stop(); w.turn(null); w.hold(null); w.mode = 'fixed'; w.data.seat = 0.4; w.pose('ride'); w.data.still = true;
  const b = tmp(g, 'sv_mount', w.pos, [0.4, 0.4, 2.4], { state: 1, data: { model: 'hp_broom', on: w.id, at: [0, 0.36, 0], trail: { at: [0, 0.36, -1.2], color } } });
  const hold = () => { w.reach = { handR: w.at(0.03, 0.43, 0.5), handL: w.at(-0.03, 0.43, 0.36) }; };
  hold(); const stop = g.every(() => { if (!w.gone) hold(); });
  return {
    async fly(pts, dur, o = {}) {
      const P = [[...w.pos], ...pts]; let L = 0; for (let i = 1; i < P.length; i++) L += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]);
      let prev = w.yaw;
      // travel by distance, so a long last leg doesn't hold up the take-off
      const acc = [0]; for (let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1], P[i][2] - P[i - 1][2]));
      const U = u => { const m = u * L; let i = 1; while (i < P.length - 1 && acc[i] < m) i++; return (i - 1 + clamp((m - acc[i - 1]) / (acc[i] - acc[i - 1] || 1))) / (P.length - 1); };
      await g.tween(sec(g, dur || L / SWAMP.broomMps), u => {
        if (w.gone) return;
        const p = spline(P, U(u)), q = spline(P, U(Math.min(1, u + 0.02)));
        w.pos = p; b.pos = p;
        if (flat(p, q) > 0.01) { const y = heading(p, q); w.roll = follow(w.roll, clamp(-angle(y - prev) * 12, -0.5, 0.5), 0.2, 1); prev = y; w.yaw = y; w.pitch = clamp(-(q[1] - p[1]) / (flat(p, q) + 0.01), -0.4, 0.4) * 0.4; }
      }, o.ease || 'inOut');
      w.roll = w.pitch = 0;
    },
    off() { stop(); clearAway(g, b); if (!w.gone) { w.reach = {}; delete w.data.seat; delete w.data.still; w.pose(null); w.roll = w.pitch = 0; } },
  };
}
// A witch crosses the sky and is gone.
export function flyby(g, pts, o = {}) {
  const w = g.add('witch', [...pts[0], heading(pts[0], pts[1])], { id: 'fly' + g.seq++, mode: 'fixed', seed: o.seed || 31 });
  const B = broom(g, w, o.color);
  g.sound('whoosh_big', { vol: 0.5 });
  B.fly(pts.slice(1), o.dur, { ease: 'linear' }).then(() => { B.off(); w.remove(); });
  return w;
}

// ------------------------------------------------------------------ the troublemakers
// Send someone off into the camp and let them melt into the crowd.
function shoo(g, a, to, o = {}) {
  if (!a || a.gone) return;
  a.attach(null); a.halt(); a.turn(null); a.look(null); a.reach = {}; delete a.data.still; delete a.data.seat;
  a.mode = 'walk'; a.pos = at(g, a.pos[0], a.pos[2]); a.pose(o.pose || null); a.emote(o.face || 'fear');
  // out by the lane between the tents
  const path = [at(g, 0.6 + to[0] * 0.3, Math.max(a.pos[2] + 2, 8)), at(g, 0.3 + to[0] * 0.3, 16), at(g, to[0], to[1])];
  a.run(path, { speed: o.speed || 4.5, direct: true, max: 8 }).then(() => { if (!a.gone) { if (o.keep) { a.pose(null); a.emote('neutral'); a.turn(g.player); } else a.remove(); } });
}

export function squatters(g) {
  const S = pitch(g, 'straw'), C = pitch(g, 'cauldron'), D = pitch(g, 'dig'), M = pitch(g, 'piper');
  const T = { S, C, D, M };
  // the straw house
  T.wall = tmp(g, 'hp_strawwall', S(0, 0, 0), [1.9, 1.15, 1.9], { yaw: S.yaw, surface: 'straw' });
  T.roof = tmp(g, 'hp_strawroof', S(0, 1.1, 0), [2.6, 1.2, 2.6], { yaw: S.yaw, surface: 'straw' });
  T.chaff = tmp(g, 'sv_chaff', S(0, 0, 0), [2, 2, 2], { data: { n: 320, spread: [1.0, 2.0] } });
  T.pig = g.add('pig:straw', S.g(1.25, 1.0), { id: 'strawpig' }); T.pig.turn(S.c, true); T.pig.pose('work');
  // the cauldron
  T.brew = tmp(g, 'sv_brew', C(0, 1.035, 0), [1, 0.2, 1], { state: 1, data: { r: 0.47, color: '#58f048' } });
  T.glow = lamp(g, { at: C(0, 1.8, 0.2), color: '#70ff70', intensity: SWAMP.brewGlow, range: 6, flicker: 0.5, halo: 0.2, motive: false });
  T.lid = tmp(g, 'hp_lid', C(1.3, 0.52, -0.5), [1.1, 0.2, 1.1], { rot: [1.2, C.yaw + 1.9, 0] });
  T.witch = g.add('witch', C.g(-1.05, 0.2), { id: 'brewitch', seed: 4 }); T.witch.turn(C.c, true); T.witch.pose('stir');
  T.ladle = tool(g, 'hp_ladle', on(T.witch, 'handR'), C(0, 0.9, 0), { len: 0.9 });
  // the mine
  T.miner = g.add('dwarf', [...D(0, -0.2, 0.1), D.yaw], { id: 'miner', mode: 'fixed', seed: 3, held: { handR: 'hp_pick' }, pose: 'hammer' });
  T.mate = g.add('dwarf', D.g(-1.4, 0.6), { id: 'mate', seed: 5 }); T.mate.turn(D.c, true); T.mate.pose('dig');
  // the piper and his followers
  T.piper = g.add('piper', [...M(0, 0.45, 0), M.yaw], { id: 'piper', mode: 'fixed', held: { handR: 'pipe' }, pose: 'play_music' });
  const N = SWAMP.rats;
  T.rats = Array.from({ length: N }, (_, i) => g.add('critter:rat', M.g(Math.sin(i) * 1.2, Math.cos(i) * 1.2), { id: 'rat' + i, mode: 'fixed', h: SWAMP.ratM * (0.85 + (i % 3) * 0.12), solid: false }));
  let a0 = 0;
  T.circling = g.every(dt => {
    a0 += dt * SWAMP.ratMps;
    T.rats.forEach((r, i) => {
      if (r.gone || r.data.free) return;
      const ring = i % 2, a = (ring ? -a0 * 0.8 : a0) + i * 6.283 / N * 2 + ring, R = 1.15 + ring * 0.5 + Math.sin(a0 * 2 + i) * 0.08, p = M.g(Math.sin(a) * R, Math.cos(a) * R);
      r.pos = [p[0], p[1] + Math.abs(Math.sin(a0 * 7 + i)) * 0.03, p[2]]; r.yaw = M.yaw + a + (ring ? -PI / 2 : PI / 2); r.speed = 1.6;
    });
  });
  spare(g, [T.pig, T.witch, T.miner, T.mate, T.piper]);
  return T;
}

// Walk up to a pitch and cut to its own camera.
async function visit(g, s, P, spot0, cam, fn, o = {}) {
  const spot = P.g(spot0[0], spot0[1]);
  if (s.distTo(spot) > 0.4 && s.distTo(spot) < 6) { s.turn(null); let done = false; s.walk(spot, { speed: 3.4, avoid: false }).then(() => { done = true; }); await g.until(() => done, g.quick ? 0.1 : 0.8); }
  await staged(g, () => {
    s.place(spot); s.turn(o.face || P.c, true); s.data.still = true;
    throng(g, { clear: [[P.c[0], P.c[2], 2.9], [spot[0], spot[2], 2.0]] });
    cam();
  }, async () => { await fn(); s.reach = {}; s.look(null); s.emote('neutral'); delete s.data.still; s.pose(null); });
  throng(g, { clear: [] });
}

// Huff and puff until the straw house goes.
async function huff(g, s, T) {
  const { S, pig, wall, roof, chaff } = T;
  await visit(g, s, S, [-0.3, 2.6], () => S.cam([3.9, 1.7, 2.2], [0, 1.25, 1.1], 38, { subject: [s, pig], wide: 4.2, up: [[3.4, 2.6, 4.4], [-0.4, 1.1, 1.2], 3.6], light: lit('right', { angle: 55 }) }), async () => {
    pig.place(S.g(-1.6, 1.0)); pig.turn(s, true); pig.pose('nervous'); pig.look(s); s.look(S(0, 1.2, 0));
    const home = [...roof.pos], rounds = g.quick ? 1 : 2, dir = [Math.sin(s.yaw), 0.25, Math.cos(s.yaw)];
    const blow = (k, power) => { chaff.data.dir = dir; chaff.data.power = power; chaff.state += k; };
    let lean = 0, wob = 0;
    const sway = g.every(dt => {
      wob += dt; lean = follow(lean, 0, 2.5, dt);
      const k = lean * (0.7 + 0.3 * Math.sin(wob * 30));
      if (!wall.gone) wall.rot = [-k * 0.12, S.yaw, 0];
      if (!roof.gone && !roof.data.flying) { roof.rot = [-k * 0.2, S.yaw, Math.sin(wob * 22) * k * 0.05]; roof.pos = S(0, 1.1 + k * 0.08, -k * 0.2); }
    });
    const gust = k => {
      g.fx('breath_mist', { pos: s.at(0, 1.85, 0.5), dir: [dir[0], -0.25, dir[2]], scale: 1.6 * k }); blow(0.12 * k, 3 + 2 * k);
      g.sound('whoosh_big', { vol: 0.6 + 0.3 * k, rate: 0.8 });
    };
    await g.games.charge({ text: 'Hold {use} to draw breath, let go to blow', label: 'Breath', button: 'Blow', rounds: 2, zone: SWAMP.huffZone, rate: SWAMP.huffRatePerSec, sound: 'whoosh',
      onUpdate: st => { const v = st.on ? st.v : 0; s.fx('inflate', v * 0.7); if (v > 0.05) { s.emote('effort', 0.4 + v * 0.6); s.reach = { handR: s.at(0.55 + v * 0.15, 1.25, 0.35), handL: s.at(-0.55 - v * 0.15, 1.25, 0.35) }; } },
      onMiss: () => { s.reach = {}; s.fx('inflate', 0); s.play('blow', { dur: 0.7 }); gust(0.4); lean = 0.4; },
      onRound: (g, i) => {
        s.reach = {}; s.fx('inflate', 0); s.emote('angry'); s.play('blow', { dur: 0.9 }); gust(1 + i * 0.6); lean = 1.2; g.shake(0.15 + i * 0.2);
        pig.play('startle');
        if (i < rounds - 1) {
          // the first puff strips a few sheaves
          for (let k = 0; k < 3; k++) { const p = tmp(g, 'hp_sheaf', S((k - 1) * 0.6, 0.6, 0.3), [0.3, 0.8, 0.3]); p.to({ rot: [-1.5, k * 2, 0.4] }, 0.8); g.arc(p, S.g((k - 1) * 1.3, -2.2 - k * 0.4), 0.8, { height: 1.2 }); }
        }
      } });
    s.fx('inflate', 0); s.reach = {};
    // down it comes
    sway(); roof.data.flying = true;
    g.sound('whoosh_big'); g.sound('wood_crack', { rate: 1.4 }); g.shake(0.35);
    blow(0.5, 6); g.after(0.15, () => blow(0.3, 4));
    g.fx('dust', { pos: S(0, 0.1, -0.4), surface: 'dirt', color: '#6a5a40', scale: 1.3 });
    // the walls fold away downwind
    g.tween(0.3, u => { wall.rot = [-0.7 * u, S.yaw, 0.5 * u]; wall.pos = S(-0.8 * u, -0.6 * u, -0.8 * u); wall.scale = 1 - 0.6 * u; }, 'in').then(() => clearAway(g, wall));
    tmp(g, 'hp_strawheap', S(0, 0, -0.3), [2.4, 0.4, 2.2], { yaw: S.yaw });
    roof.pos = home; roof.to({ rot: [-2.6, S.yaw + 1, 0.8] }, 1.1); g.arc(roof, S(-2.2, 0.9, -2.8), 1.1, { height: 1.6 });
    for (let k = 0; k < 8; k++) { const p = tmp(g, 'hp_sheaf', S(Math.sin(k * 2.4) * 0.8, 0.3 + (k % 3) * 0.3, Math.cos(k * 2.4) * 0.8), [0.3, 0.8, 0.3]); p.to({ rot: [-1.57, k * 1.7, 0] }, 0.9); g.arc(p, S.g(((k % 4) - 2.2) * 0.9, -1.4 - (k >> 2) * 1.0 - (k % 3) * 0.3), 0.6 + k * 0.06, { height: 0.6 + (k % 3) * 0.4 }); }
    pig.pose(null); pig.emote('shock'); g.sound('squeak', { at: pig });
    pig.play('launched', { dur: 0.8 });
    await g.arc(pig, S.g(-2.2, -0.8), sec(g, 0.7), { height: 0.6, turn: false, walk: true });
    pig.play('get_up', { dur: 0.7 }); s.emote('smug'); s.play('brush_off', { dur: 1.1 });
    await beat(g, 0.7);
    shoo(g, pig, [-1, 24], { pose: 'scamper' });
    await beat(g, 0.4);
  });
}

// Haul a stubborn miner out of his hole by the shoulders.
async function pluck(g, s, T) {
  const { D, miner, mate } = T;
  await visit(g, s, D, [0.05, 1.1], () => D.cam([-3.4, 1.6, 0.5], [0, 1.15, 0.6], 40, { subject: [s, miner], wide: 3.0, up: [[-2.7, 1.9, -0.9], [-0.1, 1.2, 0.6], 2.3], light: lit('right', { angle: 55, elevation: 25 }) }), async () => {
    mate.place(D.g(1.6, 0.5)); mate.turn(s, true); mate.pose('nervous'); mate.look(s);
    const low = D(0, -0.15, 0.15);
    miner.pos = [...low]; miner.hold(null); miner.pose('struggle'); miner.turn(D.yaw + 0.6, true); miner.data.still = true;
    s.look(miner); s.emote('annoyed');
    s.touch('both', miner, 'shoulder', { grip: 1 });
    await beat(g, 0.3);
    let lift = 0;
    await toy(g, 'tug', { body: false, text: 'Tap {use} to haul the dwarf out of his hole' }, {
      buttons: ['use'], labels: { use: 'Haul' }, state: { goal: 0 },
      update(st, dt, g, i) {
        if (i.take('use') || i.take('hit') || i.take('jump')) { st.goal += 1 / SWAMP.pluckTaps; if (tick(st, 's', 0.3)) { g.sound('cloth', { rate: 0.9 + st.goal * 0.3 }); g.fx('dust', { pos: D(0, 0.2, 0), surface: 'dirt', color: '#5a4a38', scale: 0.5 }); } }
        if (i.held.use && i.assist) st.goal += dt * 0.5;
        st.goal = clamp(st.goal + (assist(st.t, SWAMP.pluckAssistSec) ? dt * 0.4 : -dt * SWAMP.pluckSlipPerSec));
        st.p = st.goal >= 1 ? 1 : follow(st.p, st.goal, 10, dt); lift = st.p;
        miner.pos = [low[0] + Math.sin(st.t * 25) * 0.015, low[1] + lift * 0.4, low[2]];
        s.emote(lift > 0.2 ? 'effort' : 'annoyed');
        if (st.p >= 1) { g.sound('pop', { rate: 0.6 }); return award(g, 1.5 - st.t / 6); }
      },
      bot(st, i) { if (tick(st, 'b', 0.22)) i.tap('use'); },
      draw: (c, w, h, st, g) => draw.hud(c, w, h, st, g, [{ label: 'Uprooted', v: st.p }]),
    });
    // up he comes, kicking
    g.fx('mud_splash', { pos: D(0, 0.2, 0), scale: 0.5 }); g.sound('pop'); g.shake(0.2);
    miner.pose('dangle'); miner.emote('fear'); s.emote('brow'); s.touch('handR', null);
    const hold = [-0.5, 0.65, 1.0], from = [...miner.pos], up = s.at(...hold), y0 = miner.yaw, dy = angle(s.yaw + PI / 2 - y0);
    miner.turn(null);
    await g.tween(sec(g, 0.45), u => { miner.pos = mix3(from, up, u); miner.yaw = y0 + dy * u; }, 'out');
    miner.attach(s, { at: hold, yaw: PI / 2, pose: 'dangle' });
    s.touch('handL', miner, 'shoulder', { grip: 1, lean: false });
    mate.emote('shock'); mate.pose(null); mate.play('gasp');
    await beat(g, 0.8);
    // set him down facing the way out
    const sy = s.yaw;
    await g.tween(sec(g, 0.45), u => { s.yaw = sy - 1.9 * u; miner.ride(); });
    miner.attach(null); s.touch('both', null); miner.pose(null); delete miner.data.still;
    const drop = s.at(-0.3, 0, 1.3);
    await g.arc(miner, at(g, drop[0], drop[2]), sec(g, 0.3), { height: 0.1, walk: true, turn: false });
    g.sound('land', { at: miner }); g.fx('dust', { pos: miner.pos, color: '#5a4a38', scale: 0.6 });
    s.play('dismiss'); shoo(g, miner, [1.5, 24], { pose: 'scamper' }); shoo(g, mate, [0.5, 25], { pose: 'scamper' });
    await beat(g, 0.5);
  });
}

// Put a lid on the witches' brew and keep it there.
async function lid(g, s, T) {
  const { C, witch, brew, glow, lid: L } = T;
  await visit(g, s, C, [0.85, 0.7], () => C.cam([-0.9, 2.05, 4.1], [0.05, 1.3, 0.3], 36, { subject: [s, witch], wide: 3.4, up: [[-2.6, 2.3, 3.6], [-0.1, 1.2, 0.4], 2.8], light: lit('left', { angle: 50, rimColor: '#90e090' }) }), async () => {
    clearAway(g, T.ladle);
    witch.place(C.g(-1.2, 0.45)); witch.turn(s, true); witch.look(s); witch.pose(null); witch.hold('wand'); witch.emote('angry');
    const top = C(0, 1.13, 0), lyaw = s.yaw;
    // snatch up the lid and clap it on
    s.look(top); s.emote('disgust');
    L.carry(s, 'both'); g.sound('wood_crack', { vol: 0.3, rate: 0.7 });
    await beat(g, 0.35);
    L.follow(); L.carry(null);
    await L.to({ pos: top, rot: [0, lyaw, 0] }, sec(g, 0.25), 'in');
    g.sound('thud'); g.sound('clang', { rate: 0.6, vol: 0.6 }); g.shake(0.2); brew.state = 0.1; glow.to(1.5, 0.2);
    g.fx('smoke_puff', { pos: C(-0.3, 1.2, -0.3), color: '#5a8a5a', scale: 0.5 });
    const palm = (side, k) => { const p = offset(top, lyaw, side * 0.24, 0.1 + k, -0.22); return p; };
    const H = [grip(g, s, palm(1, 0), { hand: 'handR', grip: 0.25 }), grip(g, s, palm(-1, 0), { hand: 'handL', grip: 0.25 })];
    const hands = k => { H[0].move(palm(1, k)); H[1].move(palm(-1, k)); };
    witch.pose('cast'); witch.emote('angry');
    await toy(g, 'hold', { body: false, text: 'Hold {use} to keep the lid on the brew' }, {
      buttons: ['use'], labels: { use: 'Hold down' }, state: { buck: 0, next: 0.8, down: 0 },
      update(st, dt, g, i) {
        const on_ = !!(i.held.use || i.held.hit || i.y > 0.3) || assist(st.t, SWAMP.lidAssistSec);
        if (i.take('use')) st.p = clamp(st.p + 0.06);
        st.down = follow(st.down, on_ ? 1 : 0, 12, dt);
        if ((st.next -= dt) <= 0) { st.next = SWAMP.lidBuckEverySec * (0.7 + g.rand() * 0.6); st.buck = 1; g.sound('thud', { vol: 0.6, rate: 0.9 + g.rand() * 0.3 }); g.fx('smoke_puff', { pos: C(-0.5, 1.15, -0.3), color: '#5a8a5a', scale: 0.35 }); g.fx('zap', { pos: witch.at(0.2, 1.3, 0.4), to: C(0, 1.2, 0), color: '#70ff70', scale: 0.4 }); g.shake(0.12); }
        st.buck = Math.max(0, st.buck - dt * 3);
        st.p = clamp(st.p + (on_ ? dt / SWAMP.lidHoldSec : -dt * 0.1));
        const k = (1 - st.down) * 0.12 + st.buck * (on_ ? 0.04 : 0.14) + Math.abs(Math.sin(st.t * 30)) * 0.012;
        L.pos = [top[0], top[1] + k, top[2]]; L.rot = [Math.sin(st.t * 23) * k * 0.8, lyaw, Math.cos(st.t * 19) * k * 0.8];
        hands(k); brew.state = 0.05 + (1 - st.down) * 0.5 + st.buck * 0.15; glow.intensity = 1 + brew.state * 4;
        s.emote(on_ ? 'effort' : 'annoyed');
        if (tick(st, 'bub', 0.5)) g.sound('bubble', { vol: 0.5, rate: 0.7 + st.p * 0.5 });
        if (st.p >= 1) { g.sound('prompt_hit'); return award(g, 1.5 - st.t / 7); }
      },
      bot(st, i) { i.press('use'); },
      draw: (c, w, h, st, g) => draw.hud(c, w, h, st, g, [{ label: 'Simmer down', v: st.p }]),
    });
    // the brew gives one last belch
    H.forEach(h => h.off()); s.reach = {}; brew.state = 1.4; glow.intensity = 7;
    g.sound('explosion_small', { vol: 0.7 }); g.sound('clang', { rate: 0.8 }); g.shake(0.4);
    g.fx('magic_burst', { pos: C(0, 1.4, 0), color: '#60ff60', scale: 0.4 }); g.fx('smoke_puff', { pos: C(0, 1.4, 0), color: '#4a7a4a', scale: 1.1 });
    L.to({ rot: [5, C.yaw, 2] }, 1); g.arc(L, C.g(1.5, -1.3), 1, { height: 3 }).then(() => { L.rot = [0, C.yaw, 0]; g.sound('thud', { pos: L.pos, vol: 0.5 }); });
    s.play('recoil'); s.fx('soot', 0.4); s.emote('disgust');
    g.tween(1.2, u => { brew.state = 1.4 * (1 - u); }); glow.to(0, 1.2);
    // and the witch takes to the air
    witch.pose(null); witch.emote('laugh');
    const B = broom(g, witch); g.sound('magic_swirl'); g.sound('whoosh_big', { vol: 0.6 });
    B.fly([C(-1.3, 0.8, 0.0), C(-1.8, 1.8, -1.8), C(-3.5, 4, -6), C(-8, 9, -16)], 2.6, { ease: 'in' }).then(() => { B.off(); witch.remove(); });
    g.tween(3, u => s.fx('soot', 0.4 * (1 - u)));
    await beat(g, 0.6);
    s.play('cough', { dur: 0.9 }); await beat(g, 0.7);
    glow.off(); clearAway(g, brew);
  });
}

// Stamp the piper's rats away and confiscate his pipe.
async function stamp(g, s, T) {
  const { M, piper, rats } = T;
  await visit(g, s, M, [0.1, 2.4], () => M.cam([3.6, 2.3, 1.8], [0, 1.1, 1.1], 42, { subject: [s, piper], wide: 3.8, up: [[2.6, 2.8, -2.8], [0, 1.2, 1.2], 3.0], light: lit('left', { angle: 55, elevation: 30 }) }), async () => {
    s.look(piper); s.emote('annoyed');
    const flee = r => {
      if (r.gone || r.data.free) return; r.data.free = true;
      const p = [...r.pos], y = heading(s.pos, p) + (g.rand() - 0.5) * 1.2, q = offset(p, y, 0, 0, 9); r.yaw = y; r.speed = 5;
      g.tween(1.6, u => { const m = mix3(p, q, u); r.pos = at(g, m[0], m[2]); }, 'linear').then(() => r.remove());
    };
    const left = () => rats.filter(r => !r.gone && !r.data.free);
    await g.games.rhythm({ ...onBeat(g, { music: 'whimsy' }), beats: SWAMP.stompBeats, actions: ['use'], labels: { use: 'Stomp' }, sound: 'step_heavy', text: 'Stomp on the beat with {use} to scatter the rats', fit: false,
      onBeat: (g, i, hit) => {
        if (hit) {
          s.play('stomp_once', { dur: 0.45 }); g.fx('dust', { pos: s.at(0.2, 0, 0.5), color: '#5a4a38', scale: 0.8 }); g.shake(0.12); g.sound('squeak', { rate: 1.3 + (i % 3) * 0.15, vol: 0.6 });
          const L = left().sort((p, q) => flat(p.pos, s.pos) - flat(q.pos, s.pos)), n = Math.ceil(L.length / Math.max(1, SWAMP.stompBeats - i));
          L.slice(0, n).forEach(flee);
        } else if (i % 2) g.fx('notes', { pos: piper.eye, scale: 0.6 });
      },
      onUpdate: st => { if (tick(st, 'n', 1.2)) { g.fx('notes', { pos: piper.at(0, 1.6, 0.4), scale: 0.5 }); g.sound('chime', { vol: 0.25, rate: 1 + (Math.floor(st.t) % 4) * 0.12 }); } } });
    left().forEach(flee); T.circling();
    // close in and take the pipe
    M.cam([3.1, 2.0, 0.1], [0, 1.7, 0.7], 36, { subject: [s, piper], wide: 2.6, up: [[2.4, 2.2, -1.6], [0, 1.7, 0.6], 1.9], light: lit('left', { angle: 55 }) });
    s.place(M.g(0.1, 1.15)); s.turn(piper, true);
    piper.data.still = true;
    await press(g, 'Confiscate the pipe', { window: 4 });
    s.touch('handR', piper, 'hand', { grip: 0.9 });
    await beat(g, 0.35);
    piper.hold(null); piper.pose(null); delete piper.data.still; s.touch('handR', null);
    g.sound('wood_crack', { vol: 0.5, rate: 1.6 }); piper.emote('shock'); piper.play('gasp');
    const flute = tool(g, 'hp_flute', inPalm(s, 'handR', [0, -0.25, 0]), inPalm(s, 'handR', [0, 1, 0.1]), { len: 0.7, k: 1.6 });
    const far = grip(g, s, s.at(0.3, 1.7, 0.7), { hand: 'handR', grip: 0.9, lean: false }); s.emote('smug');
    await beat(g, 0.4);
    // one dreadful note
    far.move(s.at(0, 1.7, 0.82)); const near = grip(g, s, s.at(-0.1, 1.75, 0.66), { hand: 'handL', grip: 0.8, lean: false });
    Object.assign(flute.data, { hand: on(s, 'mouth', [0, 0, -0.04]), tip: s.at(0, 1.78, 0.82) });
    s.emote('pucker');
    g.sound('trumpet', { rate: 1.7, vol: 0.6 }); g.sound('squeak', { rate: 0.6 }); g.fx('notes', { pos: s.at(0, 1.8, 0.9), scale: 0.8 });
    piper.play('cover_ears', { dur: 1.1 }); piper.emote('pain');
    throng(g, { zones: [{ at: M.c, r: 7, mood: 'cower' }] });
    await beat(g, 0.9);
    far.off(); near.off(); s.reach = {}; throng(g, { zones: [] });
    clearAway(g, flute); s.play('toss', { dur: 0.6 });
    const pipe = tmp(g, 'hp_flute', s.at(0.3, 1.8, 0.6), [0.1, 0.45, 0.1], { scale: 1.6 }); pipe.to({ rot: [6, 3, 0] }, 0.8); g.arc(pipe, M.g(-1, -3), 0.8, { height: 1.5 }).then(() => clearAway(g, pipe));
    await g.arc(piper, M.g(-0.9, -0.6), sec(g, 0.4), { height: 0.3, walk: true });
    shoo(g, piper, [0.5, 24], { face: 'sad' });
    await beat(g, 0.4);
  });
}

// The four jobs, in the order the autopilot takes them.
export function evictions(g, s, T) {
  const job = (P, label, fn) => ({ at: P.g(0, 1.8), label, r: 2.6, do: () => fn(g, s, T) });
  return {
    straw: job(T.S, 'Blow down the straw house', huff),
    cauldron: job(T.C, 'Put a lid on that brew', lid),
    dig: job(T.D, 'Pull the dwarf out of his mine', pluck),
    piper: job(T.M, 'Silence the piper', stamp),
  };
}

// ------------------------------------------------------------------ the front rank
// Named faces at the front of the crowd: [who, x, z, held, seed]. Seen from the house, +x is screen left.
const RANK = [
  ['dwarf', 2.3, 1.3, null, 5], ['dwarf', 2.95, 1.55, null, 1], ['witch', 1.5, 2.6, 'broom', 2], ['bear:papa', -2.3, 3.0, null, 0], ['peterpan', -1.5, 2.2, null, 0],
  ['fairy', -2.9, 1.9, 'wand', 2], ['dwarf', 0.2, 2.9, null, 0], ['witch', -0.6, 3.6, null, 1], ['cinderella', 3.3, 3.2, null, 0], ['dwarf', -3.4, 2.9, null, 2],
];
export function rank(g, o = {}) {
  const list = RANK.map(([who, x, z, held, seed], i) => g.add(who, at(g, x, z, PI), { id: i === 0 && o.dw ? 'dw1' : 'rank' + i, seed, ...(held ? { held: { handR: held } } : {}) }));
  each(list, a => { a.data.calm = true; a.data.ghost = true; a.turn([MX, 0, MZ], true); });
  spare(g, list);
  return list;
}
export function form(g, list, spots, face) { each(list, (a, i) => { const p = spots ? spots[i] : RANK[i].slice(1, 3); if (!p) return; a.halt(); a.place(at(g, p[0], p[1], PI)); a.turn(face || [MX, 0, MZ], true); }); }

// The crowd seen from beside Shrek.
export const onCrowd = (g, who, o = {}) => frame(g, o.from || [0.3, 1.55, -3.4], o.at || [0, 1.2, 2.5], o.fov || 30, { hold: false, up: o.up, on: o.on, subject: who, wide: o.wide || 3.6, back: 1.5, blur: 0.3, kind: 'full', push: o.push, dur: o.dur, light: o.light || lit('left', { angle: 55, elevation: 20, shadow: false }) });
// Shrek before his house, seen through the crowd.
export const throughCrowd = (g, s, o = {}) => {
  const from = o.from || [s.pos[0] + 0.9, 1.75, s.pos[2] + 8.2];
  throng(g, { sight: 0.4 });
  return frame(g, from, [s.pos[0] + (o.dx ?? 0.5), o.up ?? 1.9, s.pos[2]], o.fov || 32, { hold: false, up: [from, [s.pos[0], 1.5, s.pos[2]], 3.2], on: s, subject: s, wide: 4, back: 1.2, blur: 0.35, kind: 'full', push: o.push, dur: o.dur, light: o.light || lit('right', { angle: 60, elevation: 15, ev: 0.5 }) });
};
// A single on Shrek with the house behind him.
export function onShrek(g, s, size = 'bust', o = {}) {
  const { fore, side = 1, ...rest } = o;
  throng(g, { sight: null });
  frameOn(g, s, size, { ang: 0.4, fixed: true, light: lit((o.ang ?? 0.4) > 0 ? 'left' : 'right'), ...rest });
  if (fore) edge(g, fore, side, { depth: 0.6, face: s });
}

// ------------------------------------------------------------------ herding
// Wade into the crowd and drive the loiterers off. One of them bolts the wrong way.
export async function herd(g, s, list, talk) {
  const who = [list[0], list[4], list[6], list[1]];
  const spots = [[1.3, 0.6], [-1.3, 1.3], [0.4, 2.3], [-0.3, 0.5]];
  const T = who.map((a, i) => ({ a, i, gone: false, wrong: i === 3 }));
  each(who, (a, i) => { a.halt(); a.place(at(g, ...spots[i])); a.turn(s, true); a.pose(i % 2 ? 'nervous' : null); a.emote('worried'); a.look(s); });
  // one of them clutches his belongings
  const pack = tmp(g, 'hp_bundle', list[4].pos, [0.4, 0.45, 0.35]); list[4].pose(null); pack.carry(list[4], 'both');
  s.mode = 'fixed'; s.turn(null); s.place(at(g, 0.2, -2.2, 0)); s.data.still = true; s.emote('annoyed');
  // the rest look on from the edges
  form(g, list, [null, null, [-3.0, 2.6], [-2.6, 4.4], null, [3.0, 3.0], null, [2.2, 4.6], [-1.2, 4.8], [3.4, 1.2]], s);
  throng(g, { part: 1.3, clear: [], gather: { at: [0, -3.8], r: 13, k: 0.72, near: 3.2 }, mood: ['idle', 'gasp', 'idle', 'cower'] });
  let look = [0, 1.3, 0], n = 0, arms = 0, leg = 0;
  const zones = [];
  const shoot = k => {
    leg = k;
    g.cam.drive((c, dt, rdt) => {
      const want = k === 0 ? [s.pos[0] * 0.8 - 0.3, 1.3, s.pos[2] + 1.5] : [s.pos[0] * 0.8, 1.3, s.pos[2] - 0.8]; look = rdt ? follow3(look, want, 4, rdt) : want;
      // from the side and a little ahead, so his face, the scattering crowd and the tents beyond all show
      c.pos = k === 0 ? [look[0] + 4.4, 2.0, look[2] + 0.6] : [look[0] - 3.8, 2.2, Math.max(-7, look[2] - 2.2)]; c.look = look; c.fov = 38; c.roll = 0;
      if (tall(g)) {
        // swung round ahead of him, so that he and those he chases stack up in depth
        c.pos = k === 0 ? [look[0] + 2.4, 2.7, look[2] + 3.6] : [look[0] - 2.2, 2.7, Math.max(-7.5, look[2] - 3.8)]; c.look = [look[0], 1.1, look[2] + (k ? 0 : -0.5)]; c.fov = 42;
      }
    }, { subject: s, light: lit(k ? 'right' : 'left', { angle: 50, elevation: 20 }), blur: 0.25, kind: 'medium' });
  };
  const next = () => T.filter(t => !t.gone).sort((p, q) => (p.wrong - q.wrong) || flat(p.a.pos, s.pos) - flat(q.a.pos, s.pos))[0];
  const flap = () => { arms = 0.6; g.sound('whoosh', { vol: 0.5, rate: 0.8 + g.rand() * 0.3 }); };
  const drive = t => {
    const a = t.a; a.look(null); a.turn(null); a.pose('scamper'); a.emote('fear'); a.halt();
    if (t.wrong && !t.turned) {
      // straight for the house
      t.turned = true; t.busy = true; g.sound('squeak', { at: a });
      a.run([at(g, s.pos[0] - 1.3, s.pos[2]), at(g, 0.6, -5.6)], { speed: SWAMP.herdFleeMps, direct: true }).then(() => { t.busy = false; a.turn(s); a.pose('nervous'); });
      return;
    }
    t.gone = true; n++; g.score(40); g.counter('Moved along', n, T.length);
    g.sound(n % 2 ? 'gasp_crowd' : 'squeak', { at: a, vol: 0.5, rate: 1 + n * 0.1 });
    g.fx('dust', { pos: a.pos, color: '#5a4a38', scale: 0.7 });
    const side = t.i % 2 ? -1 : 1, home = t.wrong ? [[2.4, -3], [3.8, 4.2]] : [[a.pos[0] + side * 1.8, a.pos[2] + 2.2], [[1.4, 6.0], [-3.6, 5.6], [2.8, 6.4]][t.i]];
    a.run(home.map(p => at(g, ...p)), { speed: SWAMP.herdFleeMps, direct: true, max: 5 }).then(() => { if (!a.gone) { a.pose(null); a.turn(s); } });
    zones.push({ at: [...a.pos], r: 3.2, mood: 'gasp', away: [...s.pos], back: 1.2 });
    throng(g, { zones: zones.slice(-3) });
  };
  await staged(g, () => shoot(0), () => toy(g, 'herd', { body: false, text: 'Wade in with {move} and press {use} to shoo them off' }, {
    buttons: ['use'], labels: { use: 'Shoo' }, state: { vx: 0, vz: 0, cool: 0, idle: 0 },
    init() { g.counter('Moved along', 0, T.length); },
    update(st, dt, g, i) {
      g.cam.yaw = heading(g.cam.pos, g.cam.look);
      const [mx, , mz] = g.moveDir(), t = next();
      let wx = mx * SWAMP.herdMps, wz = mz * SWAMP.herdMps;
      st.idle = Math.hypot(mx, mz) > 0.2 ? 0 : st.idle + dt;
      const auto = t && !t.busy && assist(st.idle, SWAMP.herdAssistSec * 0.6);
      if (auto) { const d = flat(t.a.pos, s.pos) || 1; if (d > 1.6) { wx = (t.a.pos[0] - s.pos[0]) / d * SWAMP.herdMps; wz = (t.a.pos[2] - s.pos[2]) / d * SWAMP.herdMps; } }
      st.vx = follow(st.vx, wx, SWAMP.herdAccelPerSec, dt); st.vz = follow(st.vz, wz, SWAMP.herdAccelPerSec, dt);
      const x = clamp(s.pos[0] + st.vx * dt, -3.0, 3.2), z = clamp(s.pos[2] + st.vz * dt, -5.2, 3.5);
      s.pos = at(g, x, z); s.speed = Math.hypot(st.vx, st.vz);
      const face = t && flat(t.a.pos, s.pos) < 4 ? heading(s.pos, t.a.pos) : s.speed > 0.4 ? Math.atan2(st.vx, st.vz) : s.yaw;
      s.yaw = turn(s.yaw, face, 7 * dt);
      st.cool -= dt; arms -= dt;
      // both arms flapping them along
      const w = Math.sin(st.t * 14);
      s.reach = arms > 0 ? { handR: s.at(0.5 + w * 0.2, 1.35 + w * 0.15, 0.85 + w * 0.15), handL: s.at(-0.5 - w * 0.2, 1.35 - w * 0.15, 0.85 - w * 0.15) } : {};
      g.ui.mark = t ? { at: t.a } : null;
      if (t) s.look(t.a);
      const hit = i.take('use') || i.take('hit') || i.take('roar') || i.take('jump');
      const near = t && !t.busy && flat(t.a.pos, s.pos) < SWAMP.herdReachM;
      if (st.cool <= 0 && (hit || (auto && near))) {
        flap(); st.cool = 0.35;
        if (near) { drive(t); st.cool = Math.max(SWAMP.herdCoolSec, n < T.length && !g.quick ? Math.min(1.6, (talk.left - 1) / (T.length - n + 0.5)) : 0); }
      }
      st.p = n / T.length;
      if (leg === 0 && T[3].turned && !g.quick) shoot(1);
      if (n >= T.length && st.cool < 0.2 && (talk.done || g.quick || st.t > 14)) { g.sound('prompt_hit'); return award(g, 1.5 - st.t / 12); }
    },
    bot(st, i) {
      const t = next(); if (!t) { i.x = i.y = 0; return; }
      const d = flat(t.a.pos, s.pos);
      if (d > 1.8) g.steerTo((t.a.pos[0] - s.pos[0]) / d, (t.a.pos[2] - s.pos[2]) / d); else { i.x = i.y = 0; if (!t.busy && st.cool <= 0 && tick(st, 'b', 0.3)) i.tap('use'); }
    },
    draw: (c, w, h, st, g) => draw.hud(c, w, h, st, g, []),
    end() { g.counter(null); g.ui.mark = null; s.reach = {}; s.speed = 0; s.look(null); delete s.data.still; s.mode = 'walk'; s.emote('neutral'); },
  }));
  for (const t of T) if (!t.gone) { t.turned = true; drive(t); }
  g.counter(null); clearAway(g, pack);
  throng(g, { part: null, clear: [], zones: [], gather: null, mood: 'home' });
}

// ------------------------------------------------------------------ looking for a guide
// Sweep a hopeful look along the crowd. Everyone it lands on finds something else to do, and Donkey bounds after it.
const DODGE = [
  (g, a) => { a.play('whistle', { dur: 1.6 }); a.look(a.at(0.5, 4, 2)); g.sound('whistle', { at: a, vol: 0.5 }); },
  (g, a) => { a.turn(a.yaw + 2.4); a.pose('arms_crossed'); g.sound('cloth', { at: a }); },
  (g, a) => { a.play('fix_hair', { dur: 1.6 }); a.emote('smug'); g.fx('sparkle', { pos: a.at(0.3, 1.3, 0.3), scale: 0.5 }); g.sound('twinkle', { at: a, vol: 0.5 }); },
  (g, a) => { a.play('shake_head', { dur: 1.2 }); a.emote('worried'); g.after(0.6, () => { if (!a.gone) a.pose('cower'); }); g.sound('squeak', { at: a, vol: 0.5 }); },
];
export async function scan(g, s, d, cands, talk) {
  const C = [...s.pos], R = 4.6;
  const arc = [-0.62, -0.2, 0.22, 0.64];
  const T = cands.map((a, i) => { const p = offset(C, arc[i], 0, 0, R); a.halt(); a.pose(null); a.hold(a.held.handR === 'broom' ? null : a.held.handR); a.place(at(g, p[0], p[2])); a.turn(s, true); a.look(s); return { a, yaw: arc[i], done: false, i }; });
  s.turn(0, true); s.data.still = true;
  d.stop(); d.turn(null); d.mode = 'fixed'; d.pose('cheer'); d.look(s);
  let dy = 0, look = offset(C, 0, 0, 1.3, R), n = 0, leg = -1;
  const putD = () => { const p = offset(C, dy, 0, 0, R - 1.5); d.pos = at(g, p[0], p[2]); d.yaw = dy + PI; };
  putD();
  throng(g, { clear: T.map(t => [t.a.pos[0], t.a.pos[2], 0.9]), sight: 0.5 });
  const st0 = { yaw: 0 };
  const cam = (k = 0) => {
    leg = k;
    if (k === 0) {
      // Shrek's hopeful look travels along the crowd
      g.cam.drive((c, dt, rdt) => {
        const want = offset(C, st0.yaw * 0.5, -0.2, 1.8, 0.3); look = rdt ? follow3(look, want, 6, rdt) : want;
        c.pos = offset(C, 0.5, 0, 1.9, tall(g) ? 3.8 : 3.0); c.look = look; c.fov = 32; c.roll = 0;
      }, { subject: s, light: lit('left'), blur: 0.3, kind: 'medium' });
      return;
    }
    g.cam.drive((c, dt, rdt) => {
      const want = offset(C, st0.yaw, 0, 1.25, R); look = rdt ? follow3(look, want, 6, rdt) : want;
      // just past Shrek's shoulder
      c.pos = offset(C, st0.yaw * 0.6, tall(g) ? 0.3 : 1.5, tall(g) ? 2.0 : 2.15, tall(g) ? 0.9 : -1.6); c.look = look; c.fov = tall(g) ? 40 : 34; c.roll = 0;
    }, { subject: cands.slice(0, 3), light: lit('left', { angle: 50, elevation: 20, shadow: false }), blur: 0.3, kind: 'medium' });
  };
  const next = () => T.filter(t => !t.done).sort((p, q) => Math.abs(p.yaw - st0.yaw) - Math.abs(q.yaw - st0.yaw))[0];
  const refuse = t => {
    t.done = true; n++; t.a.look(null); DODGE[t.i % DODGE.length](g, t.a); g.score(30); g.counter('Asked', n, T.length);
    s.play('hands_out', { upper: true, dur: 0.9 });
    throng(g, { zones: T.filter(q => q.done).map(q => ({ at: [...q.a.pos], r: 1.8, away: [...C] })) });
  };
  await staged(g, () => cam(g.quick ? 1 : 0), () => toy(g, 'scan', { body: false, text: 'Look along the crowd with {move} for anyone but Donkey' }, {
    buttons: ['use'], labels: { use: 'Ask' }, state: { dwell: 0, cool: 0.6, idle: 0 },
    init() { g.counter('Asked', 0, T.length); },
    update(st, dt, g, i) {
      const t = next();
      if (leg === 0 && (st.t > SWAMP.scanOpenSec || (st.t > 0.8 && Math.abs(i.x) > 0.3 && !g.auto))) cam(1);
      let v = -i.x;   // screen right is -yaw
      st.idle = Math.abs(v) > 0.2 ? 0 : st.idle + dt;
      if (t && assist(st.idle, SWAMP.scanAssistSec * 0.4)) v = clamp((t.yaw - st0.yaw) * 4, -1, 1);
      st0.yaw = clamp(st0.yaw + v * SWAMP.scanRadPerSec * dt, -0.8, 0.8);
      s.look(offset(C, leg ? st0.yaw : Math.sin(st.t * 2.2) * 0.5, 0, leg ? 1.3 : 1.7, R)); s.yaw = turn(s.yaw, st0.yaw * 0.7, 4 * dt);
      // Donkey scrambles to stay in view
      const gap = st0.yaw + 0.16 - dy, step = clamp(gap * 3, -1.1, 1.1) * dt; dy += step; putD(); d.speed = Math.abs(step / Math.max(dt, 1e-3)) * 3;
      g.ui.mark = t && leg ? { at: t.a } : null;
      if (leg) g.cam.light(g.cam.lit.light, t ? t.a : d);
      st.cool -= dt;
      const on_ = leg && t && Math.abs(t.yaw - st0.yaw) < SWAMP.scanReachRad;
      st.dwell = on_ ? st.dwell + dt : 0;
      const hit = i.take('use') || i.take('hit') || i.take('jump');
      if (on_ && st.cool <= 0 && (hit || st.dwell > SWAMP.scanDwellSec)) { refuse(t); st.dwell = 0; st.cool = n < T.length && !g.quick ? clamp((talk.left - 1.2) / (T.length - n), 0.5, 2.2) : 0.6; }
      else if (hit && !on_ && st.cool <= 0) { st.cool = 0.5; d.play('hop'); g.sound('bray', { at: d, vol: 0.35 }); }
      st.p = n / T.length;
      if (n >= T.length && st.cool <= 0 && (talk.done || g.quick || st.t > 16)) return award(g, 1);
    },
    bot(st, i) { const t = next(); if (!t || !leg) { i.x = 0; return; } const e = t.yaw - st0.yaw; i.x = Math.abs(e) > 0.08 ? -clamp(e * 4, -1, 1) : 0; },
    draw: (c, w, h, st, g) => draw.hud(c, w, h, st, g, []),
    end() { g.counter(null); g.ui.mark = null; d.mode = 'walk'; d.speed = 0; d.pose(null); s.look(null); delete s.data.still; },
  }));
  throng(g, { clear: [], zones: [], sight: null });
}

// ------------------------------------------------------------------ laying down the law
// Stride out through the parting crowd, driving each point home. The crowd warms to it far more than intended.
export async function rally(g, s, list, talk, o = {}) {
  const z0 = s.pos[2], z1 = o.to ?? 5, len = Math.max(4, talk.len);
  s.mode = 'fixed'; s.turn(null); s.yaw = 0; s.data.still = true; s.emote('determined');
  throng(g, { part: 1.7, face: s, look: s, mood: 'idle', sight: 0.7 });
  const MOVES = ['point', 'hands_out', 'fist_pump', 'dismiss', 'point', 'present'];
  const shots = [
    // back through the crowd
    { off: [1.0, 1.8, 7.0], look: [0.4, 1.8, 0], fov: 30, light: lit('right', { ev: 0.5 }), sight: 0.4 },
    // close, the house behind
    { off: [1.5, 1.95, 3.0], look: [-0.25, 1.85, 0], fov: 32, light: lit('left') },
    // low on the other side
    { off: [-1.7, 1.5, 2.8], look: [0.3, 1.8, 0], fov: 32, light: lit('right') },
    // over his shoulder into the crowd
    { off: [-1.6, 2.3, -2.6], look: [0.7, 1.4, 4], fov: 36, light: lit('left', { shadow: false }), most: 2.2 },
    { off: [1.2, 1.7, 3.6], look: [-0.2, 1.7, 0], fov: 34, light: lit('left') },
  ];
  let k = -1, since = 0, base = [...s.pos], n = 0;
  const shoot = i => {
    k = i; since = 0; const S = shots[i % shots.length]; base = [...s.pos];
    throng(g, { sight: S.sight ?? 0.8 });
    g.cam.drive((c, dt, rdt) => {
      base = rdt ? follow3(base, s.pos, 5, rdt) : [...s.pos];
      const f = tall(g) ? 1.05 : 1, x = tall(g) ? 0.3 : 1;
      c.look = [base[0] + S.look[0] * x, base[1] + S.look[1] - (tall(g) ? 0.2 : 0), base[2] + S.look[2]];
      c.pos = [base[0] + S.off[0] * f, base[1] + S.off[1], base[2] + S.off[2] * f]; c.fov = S.fov; c.roll = 0;
    }, { subject: s, light: S.light, blur: 0.4, kind: i % shots.length === 0 || i % shots.length === 3 ? 'full' : 'medium' });
    makeWay(g, list, { keep: [s], width: S.sight ? 1.3 : 0.8, face: s });
  };
  const point = () => {
    const side = n % 2 ? 1 : -1, aim = s.at(side * 2.5, 1.2, 3);
    s.look(aim); s.play(MOVES[n % MOVES.length], { upper: true, dur: 1.1 }); n++;
    g.sound(n % 3 === 0 ? 'aww' : n % 2 ? 'gasp_crowd' : 'applause', { vol: 0.25 + Math.min(0.4, n * 0.05) }); g.score(20);
    const mood = n < 3 ? ['idle', 'gasp'] : n < 6 ? ['aww', 'idle', 'clap'] : ['clap', 'cheer', 'aww'];
    throng(g, { mood, zones: [{ at: aim, r: 3, mood: n < 3 ? 'gasp' : 'cheer', face: s }] });
    each(list, (a, i) => { if (i % 3 === n % 3 && !a.act) { a.turn(s); if (n < 3) a.play('gasp'); else a.pose(i % 2 ? 'clap' : 'cheer'); } });
  };
  await staged(g, () => shoot(0), () => toy(g, 'rally', { body: false, text: 'Stride on with {move} and press {use} to drive your point home' }, {
    buttons: ['use'], labels: { use: 'Lay it down' }, state: { v: 0, cool: 0, idle: 0 },
    update(st, dt, g, i) {
      since += dt; st.cool -= dt; st.idle += dt;
      const prog = g.quick ? 1 : talk.p, want = mix(z0, z1, prog);
      const push = i.y > 0.3 || i.held.use ? 1.6 : 0.5;
      // he keeps pace with his own speech
      const goal = s.pos[2] < want + (push > 1 ? 0.8 : -0.6) && s.pos[2] < z1 ? SWAMP.rallyMps * push * (s.pos[2] < want - 1.5 ? 1.8 : 1) : 0;
      st.v = follow(st.v, goal, 4, dt);
      s.pos = at(g, follow(s.pos[0], clamp(s.pos[0] - i.x * 0.8, -1, 1), 2, dt), Math.min(z1, s.pos[2] + st.v * dt)); s.speed = st.v;
      if (st.cool <= 0 && (i.take('use') || i.take('hit') || i.take('roar') || i.take('jump') || assist(st.idle, SWAMP.rallyAssistSec))) { point(); st.cool = SWAMP.rallyCoolSec; st.idle = 0; }
      if (st.idle > 1.2) s.look(null);
      const due = Math.floor(prog * shots.length);
      if (due > k && since > 2.2) shoot(due);
      else if (shots[k % shots.length].most && since > shots[k % shots.length].most) shoot(k + 1);
      st.p = prog;
      if (talk.done || st.t > len + 8) return award(g, 0.6 + n * 0.08);
    },
    bot(st, i) { i.y = 1; if (st.cool <= 0 && tick(st, 'b', 1.7)) i.tap('use'); },
    draw: (c, w, h, st, g) => draw.hud(c, w, h, st, g, []),
    end() { s.speed = 0; s.mode = 'walk'; s.look(null); delete s.data.still; s.halt(); },
  }));
  throng(g, { part: null, zones: [], sight: null });
}

// ------------------------------------------------------------------ the road out
// Carry a torch high. Returns a function that puts it away.
export function bearTorch(g, s) {
  const t = tool(g, 'hp_torch', inPalm(s, 'handL'), inPalm(s, 'handL', [-0.12, 1, 0.12]), { len: 0.68, k: 1.4, flame: SWAMP.torchScale * 1.3, carried: true }); t.state = 1;
  const glow = lamp(g, { actor: s, off: [-0.9, 2.7, 0.8], color: '#ffbc78', intensity: SWAMP.roadGlow, range: 11, flicker: 0.7, halo: 0.1, priority: 6 });
  let ph = 0;
  const fist = grip(g, s, s.at(-0.72, 1.8, 0.48), { hand: 'handL', grip: 1, lean: false });
  const stop = g.every(dt => { ph += dt * 5 * Math.min(1, s.speed); fist.move(s.at(-0.72, 1.8 + Math.sin(ph) * 0.03, 0.48)); });
  return () => { stop(); fist.off(); s.reach = {}; clearAway(g, t); glow.off(); };
}

// Walk out along a path with Donkey alongside, under authored coverage. Pushing forward follows the road.
// shots: { lineId: { off: [right, up, fwd], look: [right, up, fwd], fov, who, light, kind } } in the frame of the road.
export async function setOff(g, s, d, path, spec, o = {}) {
  const P = [[...s.pos], ...path.map(q => g.pos(q))], L = pathLength(P), end = P[P.length - 1];
  const along = p => { let best = 1e9, out = 0, acc = 0; for (let i = 1; i < P.length; i++) { const l = flat(P[i - 1], P[i]), q = toSegment(p[0], p[2], P[i - 1], P[i]); if (q.d < best) { best = q.d; out = acc + q.t * l; } acc += l; } return out; };
  let dist = 0, yaw = alongPath(P, 0).yaw, dd = 0.6, base = [...s.pos], cur = null, idle = 0;
  const shots = o.shots || {};
  const shoot = S => {
    if (!S || S === cur) return; cur = S;
    g.cam.drive((c, dt, rdt) => {
      base = rdt ? follow3(base, s.pos, 5, rdt) : [...s.pos];
      // on tall screens the lens swings round in front of them
      const T = tall(g), look = T ? offset(base, yaw, S.look[0], S.look[1] - 0.1, S.look[2]) : offset(base, yaw, ...S.look);
      const pos = T ? offset(base, yaw, S.look[0] + (S.off[0] - S.look[0]) * 0.5, S.off[1] + 0.1, S.off[2] * 1.1) : offset(base, yaw, ...S.off);
      const gy = g.world.base(pos[0], pos[2]) ?? 0; pos[1] = Math.max(pos[1], gy + Math.min(1.0, S.off[1]));
      c.pos = pos; c.look = look; c.fov = (S.fov || 34) + (T && !S.who ? 6 : 0); c.roll = 0;
    }, { subject: S.who || [s, d], light: S.light || lit('right', { angle: 70, elevation: 25 }), blur: 0.25, kind: S.kind || 'medium' });
  };
  const putD = () => { const r = alongPath(P, Math.min(L, dd)), e = offset(r.pos, r.yaw, o.gap ?? 1.7, 0, 0); d.pos = at(g, e[0], e[2]); };
  s.turn(null); s.yaw = yaw; d.stop(); d.turn(null); d.follow(null); d.mode = 'fixed'; putD(); d.yaw = yaw;
  const was = { walk: g.sys.walkOnly, mul: g.sys.speedMul }, top = TUNE.walkMps * 1.35 * s.pace;
  g.sys.walkOnly = true; g.control = 'walk';
  shoot(Object.values(shots)[0]);
  const hooks = {};
  for (const id of new Set([...Object.keys(shots), ...Object.keys(o.on || {})])) hooks[id] = () => { shoot(shots[id]); o.on?.[id]?.(); };
  const b = banter(g, spec, { on: hooks, hold: () => idle > SWAMP.roadWaitSec });
  g.goal(o.text || '', end);
  await g.job(dt => {
    dist = along(s.pos);
    const fore = alongPath(P, Math.min(L, dist + 4)).pos;
    if (flat(fore, s.pos) > 0.5) { g.cam.yaw = heading(s.pos, fore); yaw = turn(yaw, alongPath(P, Math.min(L - 0.1, dist + 1)).yaw, 1.2 * dt); }
    idle = s.speed > 0.3 ? 0 : idle + dt;
    const pace = b.done ? SWAMP.roadMaxMps * 1.5 : clamp((L - dist) / Math.max(1, b.left), SWAMP.roadMinMps, SWAMP.roadMaxMps);
    g.sys.speedMul = pace / top;
    const dv = clamp((dist + 0.8 + Math.sin(g.time * 0.7) * 0.3 - dd) * 2.5, 0, 5); dd += dv * dt;
    putD(); d.speed = dv;
    d.yaw = turn(d.yaw, dv > 0.4 ? yaw + 0.15 : heading(d.pos, s.pos), 4 * dt);
    return dist >= L - 2 || (b.done && dist > L * (o.least ?? 0.5));
  }, { kind: 'reach', bot: (i, j) => { if (g.quick && j.t > 1) s.place(end); i.x = 0; i.y = 1; }, end: () => { g.ui.goal = ''; g.ui.mark = null; } });
  g.sys.walkOnly = was.walk; g.sys.speedMul = was.mul;
  d.speed = 0; d.mode = 'walk';
  if (!b.done) { idle = 0; g.control = 'none'; d.turn(s); s.turn(yaw + 0.45); s.look(d); await b.wait(20); s.look(null); g.control = 'walk'; }
}

// ------------------------------------------------------------------ side business
export function extras(g, s) {
  g.secret('slipper', 'secret1', 'A lost glass slipper');
  // a witch minds her landing strip
  const strip = at(g, 2.6, 9.6);
  const w = g.add('witch', [...strip, 2.2], { id: 'witch', seed: 3, held: { handR: 'broom' } });
  gag(g, w, 'Cross the landing strip', async () => {
    w.turn(s); w.look(s);
    const said = banter(g, 'camp.1');
    await said.wait(10);
    if (w.gone) return;
    w.look(null);
    const B = broom(g, w), p = [...w.pos]; g.sound('whoosh_big', { vol: 0.6 });
    await B.fly([[p[0] - 2, 1.8, p[2] - 3], [p[0] - 6, 2.8, p[2] - 9], [p[0] - 1, 4, p[2] - 13], [p[0] + 4, 6, p[2] - 5], [p[0] + 10, 10, p[2] + 12]], 5, { ease: 'inOut' });
    B.off(); w.remove();
  }, { r: 2.4 });
  // a lost cub
  const baby = g.add('bear:baby', at(g, -1.6, 5.2, 2.6), { id: 'baby', pose: 'sad' });
  const mama = g.add('bear:mama', at(g, -1.6, 16.2, 2.6), { id: 'mama', pose: 'search' });
  gag(g, baby, 'Help the little bear', async () => {
    baby.pose(null); baby.turn(s); baby.look(s);
    if (baby.distTo(s) < 3) baby.touch('near', s, 'hand', { grip: 0.5 });
    await banter(g, 'camp.2').wait(10);
    baby.touch('both', null); baby.look(null);
    baby.follow(s, { gap: 1.3, side: 1.1 });
    await g.until(() => s.distTo(mama) < 4.5);
    baby.follow(null); mama.pose(null); mama.turn(baby, true);
    const to = offset(mama.pos, mama.yaw, 0, 0, 0.85);
    await baby.run(at(g, to[0], to[2]), { speed: 4, direct: true, max: 3 });
    baby.turn(mama, true); mama.emote('grin'); baby.emote('grin');
    mama.touch('both', baby, 'shoulder', { grip: 0.4 }); baby.play('cheer', { dur: 1.2 });
    g.sound('aww'); g.sound('sting_win', { vol: 0.6 }); g.fx('sparkle', { pos: baby.eye, scale: 0.6 }); g.score(150); g.toast('Reunited! Mama bear is grateful.');
    await beat(g, 2.5); mama.touch('both', null);
  }, { r: 2.4 });
}
