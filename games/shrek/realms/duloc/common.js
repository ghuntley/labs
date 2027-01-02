// Beats shared by the DuLoc chapters.
import { clamp, evade, flat, heading, mix3, offset, prop, safeCam, staged } from '../swamp/kit/index.js';

export const DULOC = {
  crawlSpeed: 0.45, dunkDepthM: 0.16, tableLiftM: 0.55,
  kegSlideM: 7, barrelMps: 10, barrelHits: 6,
  ratMps: 3, flightMps: 26, tossHeightM: 4.2,
};

export const mood = (g, m, id) => g.cue('crowd', { id, mood: m });
export const at = (x, z, yaw) => (yaw === undefined ? [x, 0, z] : [x, 0, z, yaw]);
export const cam = (g, from, look, fov = 45, o = {}) => g.cam.shot({ from, at: look, fov, ...o });

// A cue card held up for the crowd.
export function cueCard(g, a, texts) {
  const c = prop(g, 'card' + g.seq++, 'k_card', a.at(0, a.h + 0.1, 0.3), [1.5, 0.7, 0.05], { data: { texts }, visible: false });
  g.every(() => { c.pos = a.at(0, a.h + 0.1, 0.35); c.rot[1] = a.yaw; });
  c.say = (i, sound) => { c.visible = true; c.state = i; a.pose('hold_up'); if (sound) g.sound(sound); };
  c.hide = () => { c.visible = false; a.pose(null); };
  return c;
}

// Dragon, driven by script.
export function dragon(g, where, o = {}) { const D = g.add('dragon', where, { mode: 'fixed', solid: false, ...o }); if (o.look) D.look(o.look); return D; }
export function fly(g, D, to, o = {}) {
  const p = g.pos(to), a = [...D.pos], d = flat(a, p), dur = o.dur ?? Math.max(0.5, d / (o.speed || 12));
  D.turn(null); if (o.pose !== null) D.pose(o.pose || 'fly');
  const y0 = D.yaw, y1 = o.yaw ?? (d > 0.5 ? heading(a, p) : y0), dy = Math.atan2(Math.sin(y1 - y0), Math.cos(y1 - y0));
  return g.tween(dur, u => { D.pos = mix3(a, p, u); if (o.arc) D.pos[1] += Math.sin(u * Math.PI) * o.arc; D.yaw = y0 + dy * Math.min(1, u * 3); }, o.ease || 'inOut');
}
export function loom(g, D, a, gap = 3.5, up = 1.6) {
  const H = { gap, up }; D.look(a); D.data.wings = 0.1;
  const put = () => { const e = a.eye; D.data.head = offset(e, heading(e, D.pos), 0, H.up, H.gap + 1); };
  put(); const stop = g.every(put);
  H.stop = () => { stop(); delete D.data.head; delete D.data.wings; };
  return H;
}

// Keep a tiny hero on a tabletop.
export const pen = (g, a, [x0, z0, x1, z1]) => g.every(() => { if (a.mode === 'walk') { a.pos[0] = clamp(a.pos[0], x0, x1); a.pos[2] = clamp(a.pos[2], z0, z1); } });

// Two-shot from a chosen side, sized to fit both.
export function twoShot(g, a, b, o = {}) {
  const A = a.eye, B = b.eye, m = mix3(A, B, o.k ?? 0.5), span = Math.max(1, Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]));
  const yaw = o.yaw ?? heading(A, B) + (o.side ?? 1) * 1.57, d = o.d ?? span * 1.3 + 1.5;
  m[1] -= o.drop ?? 0.3;
  return g.cam.shot({ from: safeCam(g, m, offset(m, yaw, 0, o.up ?? 0.3, d)), at: m, fov: o.fov ?? 45, blend: o.blend ?? 0, on: [a, b], blur: 0.3 });
}

// A simple one-off shape in the world.
export const shape = (g, kind, where, size, data = {}, o = {}) => prop(g, 'shape' + g.seq++, 'k_shape', where, size, { ...o, data: { shape: kind, ...data } });
// Toss a prop from one point to another and remove it on landing.
export function toss(g, model, from, to, o = {}) {
  const p = prop(g, 'toss' + g.seq++, model, from, o.size || [0.2, 0.2, 0.2], { scale: o.scale || 1, data: o.data || {} });
  return g.arc(p, to, o.dur ?? 0.6, { height: o.h ?? 1 }).then(() => { if (!o.keep) g.removeProp(p); return p; });
}

// Sidestep telegraphed strikes without travelling. `strike(g, pos, st)` shows the blow; `warn(g, pos, st)` announces it.
export async function sidestep(g, o = {}) {
  const p = g.player, c = o.at ? g.pos(o.at) : [...p.pos], yaw = o.yaw ?? p.yaw, lane = o.lane ?? 1.4, mode = p.mode;
  const spot = l => offset(c, yaw, l * lane, 0, 0), marks = [];
  p.stop(); p.turn(null); p.yaw = yaw; p.mode = 'fixed';
  const r = await staged(g, o.cam || (() => cam(g, safeCam(g, p.chest, offset(c, yaw, 0, p.h * 1.3, -p.h * 2.6)), offset(c, yaw, 0, p.h * 0.7, 1.5), 52, { blend: 0.4 })), () => evade(g, {
    ...o, world: true,
    onMove: (g, l, s) => { p.play(o.move || 'dodge', { dur: 0.4 }); o.onMove?.(g, l, s); },
    onUpdate: (s, g, dt) => { p.pos = spot(s.x); for (const st of s.strikes) if (st.mark) { st.mark.state = clamp(st.t); st.mark.visible = st.t < 1; } o.onUpdate?.(s, g, dt); },
    onWarn: (g, st, s) => { st.pos = spot(st.lane); st.mark = prop(g, 'warn' + g.seq++, 'k_warn', st.pos, [lane * 0.9, 0.1, lane], { data: { color: o.color || '#ff5a28' } }); marks.push(st.mark); o.onWarn?.(g, st, s); },
    onHit: (g, st, s) => { p.play('hit', { dur: 0.4 }); o.strike?.(g, st.pos, st); o.onHit?.(g, st, s); },
    onDodge: (g, st, s) => { o.strike?.(g, st.pos, st); o.onDodge?.(g, st, s); },
  }));
  for (const m of marks) g.removeProp(m);
  p.mode = mode; return r;
}
