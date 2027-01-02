// Beats shared by the wilds chapters: the rope bridge, Dragon, and roadside business.
import { span } from '../swamp/kit/build.js';
import { alongPath, breathe, clamp, flat, follow, follow3, heading, impact, mix3, offset, pathLength, rel, safeCam, shoulder, sub, unit, drop } from '../swamp/kit/index.js';

export const WILD = {
  dragonChaseMps: 5, dragonKeepM: 11, fireEverySec: 2.2, fireWarnSec: 1.3, fireRadiusM: 2.6,
  carrySpeed: 0.9, plankFallSec: 1.6,
};

// Point on the crater bridge, u 0 at the lip and 1 at the keep.
export function planks(g) {
  const B = g.set.layout.bridge, S = span({ from: [0, 0, B.z0], to: [0, 0, B.z1], sag: B.sag, width: B.w });
  const at = (u, x = 0) => { const p = S.at(clamp(u)); return [x, p[1], p[2]]; };
  at.path = (u0, u1, x = 0, n = 8) => Array.from({ length: n + 1 }, (_, i) => at(u0 + (u1 - u0) * i / n, x));
  at.u = p => clamp((p[2] - B.z0) / (B.z1 - B.z0));
  return at;
}

// A camera that glides alongside two actors on the bridge, out over the lava.
export function sideCam(g, a, b, o = {}) {
  let init = false;
  return g.cam.drive((c, dt, rdt) => {
    const m = mix3(a.pos, b.pos, 0.5), gap = Math.max(3, flat(a.pos, b.pos));
    const want = [m[0] + (o.side ?? 1) * ((o.d ?? 6) + gap * 0.6), m[1] + (o.up ?? 3), m[2] + (o.z ?? 2)], look = [m[0], m[1] + 1.2, m[2]];
    c.pos = init && rdt ? follow3(c.pos, want, 4, rdt) : want; c.look = init && rdt ? follow3(c.look, look, 8, rdt) : look; c.fov = o.fov ?? 48; c.roll = 0; init = true;
  }, { blend: o.blend ?? 0.5 });
}

// Dragon herself. She is driven by script, so she ignores colliders.
export function dragon(g, at, o = {}) {
  const D = g.add('dragon:chained', at, { mode: 'fixed', solid: false, ...o });
  D.look(o.look || null);
  return D;
}
export async function bellow(g, D, o = {}) {
  D.play('roar', { dur: o.dur ?? 2.2 }); D.data.wings = 1;
  await g.wait(0.4);
  g.sound('dragon_roar', { at: D }); g.shake(o.shake ?? 0.6); g.fx('roar_wave', { pos: D.eye, dir: unit(sub(g.player ? g.player.eye : D.at(0, 5, 20), D.eye)), scale: 3 });
  await g.wait((o.dur ?? 2.2) - 0.6);
  if (!o.open) delete D.data.wings;
}
// Walk or fly Dragon to a point, turning as she goes.
export function prowl(g, D, to, o = {}) {
  const p = g.pos(to), d = flat(D.pos, p), dur = o.dur ?? Math.max(0.5, d / (o.speed || 8));
  D.turn(null); D.pose(o.pose || 'idle');
  const a = [...D.pos], y0 = D.yaw, y1 = heading(a, p); let dy = y1 - y0; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
  return g.tween(dur, u => { D.pos = mix3(a, p, u); if (o.arc) D.pos[1] += Math.sin(u * Math.PI) * o.arc; if (d > 0.5) D.yaw = y0 + dy * Math.min(1, u * 3); D.speed = d / dur; }, o.ease || 'inOut')
    .then(() => { D.speed = 0; if (o.face != null) D.turn(o.face); });
}
// Dragon stalks the hero while they run, spitting fire at marked spots. Returns stop().
export function hunt(g, D, o = {}) {
  const keep = o.keep ?? WILD.dragonKeepM, v = o.speed ?? WILD.dragonChaseMps, bounds = o.bounds;
  D.look(g.player); D.pose(o.pose || 'idle');
  const move = g.every(dt => {
    const p = g.player; if (!p) return;
    const d = flat(D.pos, p.pos), yaw = heading(D.pos, p.pos); let dy = Math.atan2(Math.sin(yaw - D.yaw), Math.cos(yaw - D.yaw));
    D.yaw += dy * Math.min(1, dt * 3);
    const want = d > keep && g.free ? v * (d > keep + 10 ? 1.6 : 1) : 0;
    D.speed = follow(D.speed, want, 4, dt);
    const q = offset(D.pos, yaw, 0, 0, D.speed * dt);
    if (bounds) { q[0] = clamp(q[0], bounds[0], bounds[2]); q[2] = clamp(q[2], bounds[1], bounds[3]); }
    D.pos = q;
  });
  const fire = o.fire === false ? () => {} : g.games.hazard({ every: o.every ?? WILD.fireEverySec, warn: WILD.fireWarnSec, radius: WILD.fireRadiusM, lives: o.lives ?? 6, label: 'Nerve', failText: 'Dragon singed you one time too many.',
    onWarn: (g, h) => { D.look(h.pos); g.after(Math.max(0, h.dur - 0.6), () => { if (!D.gone) breathe(g, D, h.pos, 0.9); }); },
    onHit: () => { g.player.fx('soot', 0.5); g.after(3, () => g.player?.fx('soot', 0)); } });
  return () => { move(); fire(); D.speed = 0; };
}

// Keep companions running in single file behind the hero along a path.
export function convoy(g, path, list, o = {}) {
  const P3 = path.map(q => g.pos(q)), L = pathLength(P3), modes = list.map(a => a.mode);
  const where = p => { let best = 0, bd = 1e9; for (let d = 0; d <= L; d += 1) { const k = flat(alongPath(P3, d).pos, p); if (k < bd) { bd = k; best = d; } } return best; };
  const st = list.map((a, i) => { a.stop(); a.turn(null); a.mode = 'fixed'; return { a, d: where(a.pos), off: (o.gap ?? 2.5) * (i + 1), side: i % 2 ? 0.9 : -0.9 }; });
  let lead = 0;
  const stop = g.every(dt => {
    if (!g.player) return; lead = Math.max(lead, where(g.player.pos));
    for (const s of st) {
      const want = clamp(lead + (o.ahead ? s.off : -s.off), 0, L), step = clamp(want - s.d, -9 * dt, 12 * dt);
      s.d += step; const q = alongPath(P3, s.d); s.a.pos = follow3(s.a.pos, offset(q.pos, q.yaw, s.side, 0, 0), 10, dt);
      s.a.speed = follow(s.a.speed, Math.abs(step) / Math.max(dt, 1e-3), 8, dt); s.a.yaw = q.yaw;
    }
  });
  return () => { stop(); list.forEach((a, i) => { a.mode = modes[i]; a.speed = 0; }); };
}

export const thud = (g, a, k = 1.5) => impact(g, a, { sound: 'crash_body', fx: 'land', scale: k, shake: 0.4 });

export const ASH = [
  { label: 'Kick a scorched helmet', model: 'wd_helmet', scale: 1.3, anim: 'kick', sound: 'clang', fx: 'dust', gone: 'fly' },
  { label: 'Stamp out the embers', model: 'k_dust', data: { color: '#a04018' }, anim: 'stomp_once', sound: 'snuff', fx: 'embers_burst' },
  { label: 'Shove the cinders aside', model: 'k_rock', size: [0.8, 0.6, 0.8], data: { color: '#3a3436' }, anim: 'shove', sound: 'crumble', fx: 'debris', gone: 'smash' },
];
export const RUIN = [
  { label: 'Kick the old helmet', model: 'wd_helmet', scale: 1.3, anim: 'kick', sound: 'clang', fx: 'clang', gone: 'fly' },
  { label: 'Clear the rubble', model: 'wd_rubble', anim: 'shove', sound: 'crumble', fx: 'debris', gone: 'smash' },
  { label: 'Step over the bones', model: 'c_bone', anim: 'hop', sound: 'wood_crack', fx: 'dust', gone: 'fly' },
];
export const HOOVES = [
  { label: 'Nudge the helmet', model: 'wd_helmet', scale: 1.3, anim: 'kick', sound: 'clang', fx: 'dust', gone: 'fly' },
  { label: 'Sniff the rubble', model: 'wd_rubble', scale: 0.7, anim: 'sniff', sound: 'sniff', fx: 'dust', gone: 'keep' },
  { label: 'Kick the bones away', model: 'c_bone', anim: 'buck', sound: 'wood_crack', fx: 'dust', gone: 'fly' },
];

// Low over a small character's shoulder, with Dragon's face filling the frame.
export function faceOff(g, a, D, o = {}) {
  const yaw = heading(a.pos, D.pos), e = D.eye, k = o.side ?? 1;
  const from = safeCam(g, a.eye, offset(a.pos, yaw, k * (o.x ?? 3.4), o.up ?? 1.6, -(o.back ?? 2.8)));
  return g.cam.shot({ from, at: mix3(a.eye, e, o.bias ?? 0.5), fov: o.fov ?? 58, blend: o.blend ?? 0, on: [a, D], blur: 0.2 });
}
// Hold Dragon's head down close to someone. Returns a handle: { gap, up, stop() }.
export function loom(g, D, a, gap = 3.5, up = 1.6) {
  const H = { gap, up };
  D.look(a); D.data.wings = 0.1;
  const put = () => { const e = a.eye, yaw = heading(e, D.pos); D.data.head = offset(e, yaw, 0, H.up, H.gap + 1); };
  put(); const stop = g.every(put);
  H.stop = () => { stop(); delete D.data.head; delete D.data.wings; };
  return H;
}

// Both friends at once: Fiona over one shoulder, Donkey clinging to Shrek's back.
export function laden(s, f, d) {
  if (f) shoulder(s, f);
  if (d) shoulder(s, d, { at: [-0.35, 1.0, -0.75], pose: 'ride', hold: f ? 'carry_shoulder' : 'carry_walk' });
  return s;
}
export function unload(g, s, f, d) { if (f) drop(g, s, f, rel(g, s, 1.5, 0.5)); if (d) drop(g, s, d, rel(g, s, -1.6, 0.3)); }
